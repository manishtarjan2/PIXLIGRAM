import Redis from 'ioredis';

type RedisMode = 'upstash-rest' | 'redis-tcp' | 'l1-memory';

interface L1Entry {
  value: string | Buffer;
  mime?: string;
  expiresAt: number;
  byteSize: number;
}

const MAX_L1_ENTRIES = 350;
const MAX_L1_BYTES = 32 * 1024 * 1024; // 32 MB L1 RAM budget per container
const MAX_MEDIA_CACHE_BYTES = 512 * 1024; // Cache thumbnails & small previews up to 512 KB
const REDIS_TIMEOUT_MS = 1200;
const NAMESPACE_L1_TTL_MS = 3000;

const l1Store = new Map<string, L1Entry>();
const namespaceVersions = new Map<string, number>();
const namespaceFetchedAt = new Map<string, number>();
let l1TotalBytes = 0;

let stats = {
  l1Hits: 0,
  redisHits: 0,
  misses: 0,
  redisErrors: 0
};

const UPSTASH_URL = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/+$/, '');
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const TCP_REDIS_URL = process.env.REDIS_URL || '';

let tcpClient: Redis | null = null;
let tcpConnected = false;

function getRedisMode(): RedisMode {
  if (UPSTASH_URL && UPSTASH_TOKEN) return 'upstash-rest';
  if (TCP_REDIS_URL) return 'redis-tcp';
  return 'l1-memory';
}

function getTcpClient(): Redis | null {
  if (!TCP_REDIS_URL) return null;
  if (tcpClient) return tcpClient;
  try {
    tcpClient = new Redis(TCP_REDIS_URL, {
      lazyConnect: true,
      connectTimeout: REDIS_TIMEOUT_MS,
      commandTimeout: REDIS_TIMEOUT_MS,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null
    });
    tcpClient.on('ready', () => {
      tcpConnected = true;
    });
    tcpClient.on('close', () => {
      tcpConnected = false;
    });
    tcpClient.on('error', () => {
      tcpConnected = false;
      stats.redisErrors += 1;
    });
    tcpClient.connect().catch(() => {
      tcpConnected = false;
    });
  } catch {
    tcpClient = null;
  }
  return tcpClient;
}

if (TCP_REDIS_URL) {
  getTcpClient();
}

async function upstashCommand(args: Array<string | number>): Promise<any> {
  if (!UPSTASH_URL || !UPSTASH_TOKEN) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);
  try {
    const res = await fetch(UPSTASH_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${UPSTASH_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(args),
      signal: controller.signal
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: any; error?: string };
    if (json?.error) return null;
    return json?.result ?? null;
  } catch {
    stats.redisErrors += 1;
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function redisGetRaw(key: string): Promise<string | null> {
  const mode = getRedisMode();
  if (mode === 'upstash-rest') {
    const val = await upstashCommand(['GET', key]);
    return typeof val === 'string' ? val : null;
  }
  if (mode === 'redis-tcp') {
    const client = getTcpClient();
    if (!client) return null;
    try {
      if (!tcpConnected && client.status === 'wait') {
        await Promise.race([
          client.connect(),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), REDIS_TIMEOUT_MS))
        ]);
      }
      if (!tcpConnected) return null;
      return await client.get(key);
    } catch {
      stats.redisErrors += 1;
      return null;
    }
  }
  return null;
}

async function redisSetRaw(key: string, val: string, ttlSeconds: number): Promise<void> {
  const mode = getRedisMode();
  if (mode === 'upstash-rest') {
    await upstashCommand(['SET', key, val, 'EX', Math.max(1, Math.round(ttlSeconds))]);
    return;
  }
  if (mode === 'redis-tcp') {
    const client = getTcpClient();
    if (!client || !tcpConnected) return;
    try {
      await client.set(key, val, 'EX', Math.max(1, Math.round(ttlSeconds)));
    } catch {
      stats.redisErrors += 1;
    }
  }
}

async function redisIncr(key: string): Promise<number | null> {
  const mode = getRedisMode();
  if (mode === 'upstash-rest') {
    const val = await upstashCommand(['INCR', key]);
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  }
  if (mode === 'redis-tcp') {
    const client = getTcpClient();
    if (!client || !tcpConnected) return null;
    try {
      return await client.incr(key);
    } catch {
      stats.redisErrors += 1;
      return null;
    }
  }
  return null;
}

function l1Delete(key: string) {
  const prev = l1Store.get(key);
  if (prev) {
    l1TotalBytes = Math.max(0, l1TotalBytes - prev.byteSize);
    l1Store.delete(key);
  }
}

function l1Set(key: string, value: string | Buffer, ttlSeconds: number, mime?: string) {
  const byteSize = Buffer.isBuffer(value) ? value.length : Buffer.byteLength(value, 'utf8');
  if (byteSize > 4 * 1024 * 1024) return; // Don't let single huge payload evict L1
  l1Delete(key);

  while ((l1Store.size >= MAX_L1_ENTRIES || l1TotalBytes + byteSize > MAX_L1_BYTES) && l1Store.size > 0) {
    const oldestKey = l1Store.keys().next().value;
    if (!oldestKey) break;
    l1Delete(oldestKey);
  }

  l1Store.set(key, {
    value,
    mime,
    expiresAt: Date.now() + Math.max(1, ttlSeconds) * 1000,
    byteSize
  });
  l1TotalBytes += byteSize;
}

function l1Get(key: string): L1Entry | null {
  const hit = l1Store.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    l1Delete(key);
    return null;
  }
  // Refresh LRU order
  l1Store.delete(key);
  l1Store.set(key, hit);
  return hit;
}

export async function getNamespaceVersion(namespace: string): Promise<number> {
  const nsKey = `pix:ns:${namespace}`;
  const localVer = namespaceVersions.get(namespace) || 1;
  const now = Date.now();
  const lastFetched = namespaceFetchedAt.get(namespace) || 0;
  if (now - lastFetched < NAMESPACE_L1_TTL_MS) {
    return localVer;
  }
  const mode = getRedisMode();
  if (mode !== 'l1-memory') {
    namespaceFetchedAt.set(namespace, now);
    const remoteRaw = await redisGetRaw(nsKey);
    const remoteNum = Number(remoteRaw);
    if (Number.isFinite(remoteNum) && remoteNum >= 1) {
      namespaceVersions.set(namespace, remoteNum);
      return remoteNum;
    }
  }
  return localVer;
}

export async function bumpNamespaceVersion(namespace: string): Promise<number> {
  const nextLocal = (namespaceVersions.get(namespace) || 1) + 1;
  namespaceVersions.set(namespace, nextLocal);
  namespaceFetchedAt.set(namespace, Date.now());
  const nsKey = `pix:ns:${namespace}`;
  const remoteNext = await redisIncr(nsKey);
  const effective = remoteNext && remoteNext > nextLocal ? remoteNext : nextLocal;
  namespaceVersions.set(namespace, effective);
  return effective;
}

export async function cacheGetString(key: string): Promise<{ value: string; source: 'l1' | 'redis' } | null> {
  const l1 = l1Get(key);
  if (l1 && typeof l1.value === 'string') {
    stats.l1Hits += 1;
    return { value: l1.value, source: 'l1' };
  }
  const remote = await redisGetRaw(key);
  if (remote !== null) {
    stats.redisHits += 1;
    l1Set(key, remote, 30);
    return { value: remote, source: 'redis' };
  }
  stats.misses += 1;
  return null;
}

export async function cacheSetString(key: string, value: string, ttlSeconds: number): Promise<void> {
  l1Set(key, value, ttlSeconds);
  await redisSetRaw(key, value, ttlSeconds);
}

export async function cacheGetJson<T = any>(key: string): Promise<{ data: T; source: 'l1' | 'redis' } | null> {
  const hit = await cacheGetString(key);
  if (!hit) return null;
  try {
    return { data: JSON.parse(hit.value) as T, source: hit.source };
  } catch {
    l1Delete(key);
    return null;
  }
}

export async function cacheSetJson(key: string, data: any, ttlSeconds: number): Promise<void> {
  const serialized = JSON.stringify(data);
  await cacheSetString(key, serialized, ttlSeconds);
}

export async function cacheGetMediaBuffer(key: string): Promise<{ buffer: Buffer; mime: string; source: 'l1' | 'redis' } | null> {
  const l1 = l1Get(key);
  if (l1 && Buffer.isBuffer(l1.value)) {
    stats.l1Hits += 1;
    return { buffer: l1.value, mime: l1.mime || 'image/jpeg', source: 'l1' };
  }
  const remote = await redisGetRaw(key);
  if (remote) {
    try {
      const parsed = JSON.parse(remote) as { b64?: string; mime?: string };
      if (parsed?.b64) {
        const buf = Buffer.from(parsed.b64, 'base64');
        const mime = parsed.mime || 'image/jpeg';
        l1Set(key, buf, 3600, mime);
        stats.redisHits += 1;
        return { buffer: buf, mime, source: 'redis' };
      }
    } catch { }
  }
  stats.misses += 1;
  return null;
}

export async function cacheSetMediaBuffer(key: string, buffer: Buffer, mime: string, ttlSeconds = 3600): Promise<void> {
  if (!buffer || buffer.length === 0 || buffer.length > MAX_MEDIA_CACHE_BYTES) return;
  l1Set(key, buffer, ttlSeconds, mime);
  const mode = getRedisMode();
  if (mode !== 'l1-memory') {
    const payload = JSON.stringify({ mime, b64: buffer.toString('base64') });
    await redisSetRaw(key, payload, ttlSeconds);
  }
}

export async function cacheDeleteKey(key: string): Promise<void> {
  l1Delete(key);
  const mode = getRedisMode();
  if (mode === 'upstash-rest') {
    await upstashCommand(['DEL', key]);
  } else if (mode === 'redis-tcp' && tcpClient && tcpConnected) {
    await tcpClient.del(key).catch(() => {});
  }
}

export async function flushAllCaches(): Promise<void> {
  l1Store.clear();
  l1TotalBytes = 0;
  for (const ns of ['social', 'packages', 'settings', 'events', 'guest', 'profile']) {
    await bumpNamespaceVersion(ns);
  }
}

export function getCacheHealth() {
  const mode = getRedisMode();
  const totalReq = stats.l1Hits + stats.redisHits + stats.misses;
  const hitRatePct = totalReq > 0 ? Number((((stats.l1Hits + stats.redisHits) / totalReq) * 100).toFixed(1)) : 0;
  return {
    mode,
    redisConfigured: mode !== 'l1-memory',
    redisConnected: mode === 'upstash-rest' ? Boolean(UPSTASH_URL && UPSTASH_TOKEN) : mode === 'redis-tcp' ? tcpConnected : false,
    l1Entries: l1Store.size,
    l1MemoryMB: Number((l1TotalBytes / (1024 * 1024)).toFixed(2)),
    l1Hits: stats.l1Hits,
    redisHits: stats.redisHits,
    misses: stats.misses,
    redisErrors: stats.redisErrors,
    hitRatePct
  };
}
