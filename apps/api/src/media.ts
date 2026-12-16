import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { Request, Response } from 'express';
import {
  connectMongoDB,
  getMediaChunkMetaFromMongo,
  isMongoConnected,
  loadMediaBlobFromMongo,
  loadMediaChunkFromMongo,
  saveMediaBlobToMongo,
  saveMediaBlobsBulk,
  saveMediaChunkToMongo
} from './mongooseDb';

// Resolve bundled ffmpeg binary safely (optional fallback if missing)
let FFMPEG_BIN: string | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const resolved = require('ffmpeg-static');
  if (typeof resolved === 'string' && fs.existsSync(resolved)) {
    FFMPEG_BIN = resolved;
  }
} catch {
  FFMPEG_BIN = null;
}

// Serialize background video preview transcoding so multi-video uploads stay responsive
let videoTranscodeQueue: Promise<void> = Promise.resolve();

// Tune Sharp for maximum multi-core CPU throughput and low memory footprint
sharp.concurrency(0);
sharp.cache(false);

// Resolve unified uploads folder (writable /tmp on Vercel serverless, d:\PixLix\uploads locally)
export const UPLOAD_ROOT = process.env.VERCEL
  ? '/tmp/pixlix-uploads'
  : path.resolve(__dirname, '../../../uploads');

export type MediaScope = 'events' | 'social';
export type StorageBucket = 'tmp' | 'originals' | 'thumbnails' | 'previews';

function buildScopedDirs(rootDir: string): Record<StorageBucket, string> {
  return {
    tmp: path.join(rootDir, 'tmp'),
    originals: path.join(rootDir, 'originals'),
    thumbnails: path.join(rootDir, 'thumbnails'),
    previews: path.join(rootDir, 'previews')
  };
}

export const MEDIA_SCOPE_DIRS: Record<MediaScope, Record<StorageBucket, string>> = {
  events: buildScopedDirs(path.join(UPLOAD_ROOT, 'events')),
  social: buildScopedDirs(path.join(UPLOAD_ROOT, 'social'))
};

// Legacy flat directories kept as fallback read paths + shared multer staging tmp
export const STORAGE_DIRS: Record<StorageBucket, string> = buildScopedDirs(UPLOAD_ROOT);

// Ensure separated events & social directories + shared tmp exist immediately
[
  ...Object.values(MEDIA_SCOPE_DIRS.events),
  ...Object.values(MEDIA_SCOPE_DIRS.social),
  STORAGE_DIRS.tmp
].forEach(dir => {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch (err) {
    console.warn('media dir init warning:', err);
  }
});

export function getScopedFilePath(
  bucket: StorageBucket,
  key: string,
  scope: MediaScope = 'events'
): string {
  return path.join(MEDIA_SCOPE_DIRS[scope][bucket], key);
}

export function resolveStorageFile(
  bucket: StorageBucket,
  key?: string | null,
  preferredScope?: MediaScope
): string | null {
  if (!key) return null;
  const cleanKey = path.basename(String(key));
  if (!cleanKey) return null;

  const scopes: MediaScope[] = preferredScope === 'social'
    ? ['social', 'events']
    : ['events', 'social'];

  for (const sc of scopes) {
    const candidate = path.join(MEDIA_SCOPE_DIRS[sc][bucket], cleanKey);
    if (fs.existsSync(candidate)) return candidate;
  }

  const legacyCandidate = path.join(STORAGE_DIRS[bucket], cleanKey);
  if (fs.existsSync(legacyCandidate)) return legacyCandidate;

  return null;
}

export function resolveStorageFileOrDefault(
  bucket: StorageBucket,
  key: string,
  preferredScope: MediaScope = 'events'
): string {
  return resolveStorageFile(bucket, key, preferredScope) || path.join(MEDIA_SCOPE_DIRS[preferredScope][bucket], key);
}

export async function ensureStorageFile(
  bucket: StorageBucket,
  key?: string | null,
  preferredScope: MediaScope = 'events'
): Promise<string | null> {
  const existing = resolveStorageFile(bucket, key, preferredScope);
  if (existing) return existing;
  if (!key) return null;
  if (!isMongoConnected()) {
    await connectMongoDB();
  }
  if (!isMongoConnected()) return null;

  const cleanKey = path.basename(String(key));
  const blob = await loadMediaBlobFromMongo(bucket, cleanKey, preferredScope);
  if (!blob) return null;

  const targetScope: MediaScope = blob.scope === 'social' ? 'social' : 'events';
  const targetDir = MEDIA_SCOPE_DIRS[targetScope][bucket];
  try {
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
    const targetPath = path.join(targetDir, cleanKey);
    await fs.promises.writeFile(targetPath, blob.data);
    return targetPath;
  } catch (err) {
    console.warn('ensureStorageFile write warning:', err);
    return null;
  }
}

export interface PendingMongoBlob {
  scope: MediaScope;
  bucket: StorageBucket;
  key: string;
  buffer: Buffer;
  contentType: string;
}

export function buildWatermarkSvg(imgWidth: number, imgHeight: number): Buffer {
  const maxW = Math.max(1, Math.floor(imgWidth));
  const maxH = Math.max(1, Math.floor(imgHeight));
  const desiredW = Math.min(maxW, Math.max(80, Math.floor(maxW * 0.56)));
  const desiredH = Math.min(maxH, Math.max(20, Math.floor(desiredW * (44 / 184))));
  const boxW = Math.min(maxW, Math.max(1, Math.round(desiredH * (184 / 44))));
  const boxH = Math.min(maxH, Math.max(1, Math.round(boxW * (44 / 184))));

  // Pure SVG vector paths (zero font dependency, completely transparent background)
  const glyphs = [
    { d: 'M 1 13 V 1 H 6 C 8.2 1 8.2 7 6 7 H 1', adv: 12.5 },                        // P
    { d: 'M 1 1 H 5 M 3 1 V 13 M 1 13 H 5', adv: 9.5 },                              // I
    { d: 'M 1 1 L 7 13 M 7 1 L 1 13', adv: 12.5 },                                   // X
    { d: 'M 1 1 V 13 H 7.2', adv: 11.5 },                                            // L
    { d: 'M 1 1 H 5 M 3 1 V 13 M 1 13 H 5', adv: 9.5 },                              // I
    { d: 'M 8 3.3 C 7 1.4 5.5 1 4.2 1 C 2 1 1 3.4 1 7 C 1 10.6 2 13 4.4 13 C 6.8 13 8.2 11.4 8.2 8.4 V 7.4 H 5', adv: 13 }, // G
    { d: 'M 1 13 V 1 H 5.8 C 8 1 8 7 5.8 7 H 1 M 4.4 7 L 7.6 13', adv: 12.5 },      // R
    { d: 'M 1 13 L 4.5 1 L 8 13 M 2.4 9 H 6.6', adv: 13 },                         // A
    { d: 'M 1 13 V 1 L 5 8.2 L 9 1 V 13', adv: 11 }                                  // M
  ];

  let curX = 50;
  const glyphPaths = glyphs.map(g => {
    const el = `<path d="${g.d}" transform="translate(${curX}, 15)" />`;
    curX += g.adv;
    return el;
  }).join('');

  return Buffer.from(`
    <svg width="${boxW}" height="${boxH}" viewBox="0 0 184 44" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="wm_pxg_grad" x1="18" y1="12" x2="106" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#22d3ee" />
          <stop offset="35%" stop-color="#6366f1" />
          <stop offset="70%" stop-color="#ec4899" />
          <stop offset="100%" stop-color="#f59e0b" />
        </linearGradient>
      </defs>
      <!-- Transparent Pixligram Emblem -->
      <g transform="translate(8, 5) scale(0.285)" opacity="0.5">
        <rect x="16" y="20" width="12" height="12" rx="3.2" fill="#67e8f9" />
        <rect x="6" y="37" width="10" height="10" rx="2.8" fill="#a855f7" />
        <rect x="19" y="42" width="14" height="14" rx="3.8" fill="#f472b6" />
        <rect x="7" y="59" width="8.5" height="8.5" rx="2.5" fill="#fbbf24" />
        <rect x="20" y="62" width="11" height="11" rx="3" fill="#ec4899" />
        <path d="M48 16H71C93.5 16 109 31.5 109 53C109 74.5 93.5 90 71 90H57.5L43.5 104.5C40.2 107.9 35 105.5 35 100.8V29C35 21.8 40.8 16 48 16Z" fill="url(#wm_pxg_grad)" />
        <circle cx="91" cy="31" r="4.2" fill="#ffffff" />
        <circle cx="71" cy="53" r="22" fill="none" stroke="#ffffff" stroke-width="3.8" />
        <circle cx="71" cy="53" r="8.5" fill="#ffffff" />
        <path d="M71 31L79 46M89 41L77 52M89 65L74 60M71 75L63 60M53 65L65 54M53 41L68 46" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" />
      </g>
      <!-- Dual-stroke translucent PIXLIGRAM wordmark (legible on both dark & bright areas, no box) -->
      <g fill="none" stroke="rgba(15,23,42,0.32)" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round">
        ${glyphPaths}
      </g>
      <g fill="none" stroke="rgba(255,255,255,0.58)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
        ${glyphPaths}
      </g>
    </svg>
  `);
}

export async function collectMongoBlob(
  scope: MediaScope,
  bucket: StorageBucket,
  key: string,
  filePath: string,
  mime?: string
): Promise<PendingMongoBlob | null> {
  try {
    const stat = await fs.promises.stat(filePath);
    const maxBytes = 4.5 * 1024 * 1024;
    if (stat.size > 0 && stat.size <= maxBytes) {
      const buffer = await fs.promises.readFile(filePath);
      return {
        scope,
        bucket,
        key,
        buffer,
        contentType: mime || MediaService.getMimeType(filePath)
      };
    }
  } catch { }
  return null;
}

export async function syncFileToMongo(scope: MediaScope, bucket: StorageBucket, key: string, filePath: string, mime?: string) {
  if (!isMongoConnected()) {
    await connectMongoDB();
  }
  if (!isMongoConnected()) return;
  const blob = await collectMongoBlob(scope, bucket, key, filePath, mime);
  if (blob) {
    await saveMediaBlobToMongo(blob.scope, blob.bucket, blob.key, blob.buffer, blob.contentType);
    return;
  }
  try {
    const stat = await fs.promises.stat(filePath);
    if (stat.size > 4.5 * 1024 * 1024 && (mime === 'video/mp4' || key.toLowerCase().endsWith('.mp4'))) {
      await MediaService.syncVideoVariantToMongo(scope, bucket, key, filePath);
    }
  } catch { }
}

const MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.mp3': 'audio/mpeg',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.3gp': 'video/3gpp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic'
};

function escapeXml(str: string): string {
  return str.replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c] || c));
}

function formatDurationBadge(seconds: number): string {
  if (!seconds || seconds <= 0) return 'HD VIDEO';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export class MediaService {
  static getMimeType(filenameOrPath: string, fallbackMime = 'application/octet-stream'): string {
    const ext = path.extname(filenameOrPath).toLowerCase();
    return MIME_MAP[ext] || fallbackMime;
  }

  static async moveFileSafe(src: string, dest: string) {
    try {
      await fs.promises.rename(src, dest);
    } catch {
      await fs.promises.copyFile(src, dest);
      await fs.promises.unlink(src).catch(() => {});
    }
  }

  static async processImage(
    filePath: string,
    originalName: string,
    options: { watermark?: boolean; scope?: MediaScope; deferMongoSync?: boolean } = {}
  ) {
    const scope: MediaScope = options.scope || 'events';
    const dirs = MEDIA_SCOPE_DIRS[scope];
    const ext = path.extname(originalName).toLowerCase() || '.jpg';
    const hash = crypto.randomBytes(16).toString('hex');
    const baseKey = `${Date.now()}_${hash}`;
    const origKey = `${baseKey}_orig${ext}`;
    const thumbKey = `${baseKey}_thumb.webp`;
    const previewKey = `${baseKey}_preview.webp`;

    const destOrig = path.join(dirs.originals, origKey);
    const destThumb = path.join(dirs.thumbnails, thumbKey);
    const destPreview = path.join(dirs.previews, previewKey);

    // 1. Preserve 100% untouched original master photo (zero quality loss, exact camera bytes & EXIF)
    await this.moveFileSafe(filePath, destOrig);

    // 2. Read into buffer once for high-speed parallel preview & thumbnail generation
    const fileBuffer = await fs.promises.readFile(destOrig);
    const baseImage = sharp(fileBuffer, { failOnError: false }).rotate();
    let width = 1920;
    let height = 1080;
    try {
      const metadata = await baseImage.metadata();
      width = metadata.width || 1920;
      height = metadata.height || 1080;
    } catch {}

    // 3. Ultra-fast parallel generation (effort: 0 cuts WebP encode CPU time ~3-4x)
    const applyWatermark = options.watermark !== false;

    const thumbPromise = baseImage.clone()
      .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 0 })
      .toFile(destThumb)
      .catch(async () => {
        // Fallback if input image codec (e.g. HEIC/RAW) cannot be decoded by Sharp directly
        const safeName = escapeXml(path.basename(originalName, ext).slice(0, 26));
        const fallbackImgSvg = `<svg width="600" height="450" xmlns="http://www.w3.org/2000/svg"><rect width="600" height="450" fill="#0f172a"/><text x="300" y="215" text-anchor="middle" fill="#22d3ee" font-family="sans-serif" font-size="22" font-weight="700">📷 ${safeName}</text><text x="300" y="250" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="14">Original stored safely</text></svg>`;
        await sharp(Buffer.from(fallbackImgSvg)).webp({ quality: 80, effort: 0 }).toFile(destThumb);
      });

    const previewPromise = (async () => {
      try {
        const resized = await baseImage.clone()
          .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
          .toBuffer({ resolveWithObject: true });

        if (applyWatermark) {
          const wmBuf = buildWatermarkSvg(resized.info.width || width, resized.info.height || height);
          await sharp(resized.data)
            .composite([{ input: wmBuf, gravity: 'center' }])
            .webp({ quality: 88, effort: 0 })
            .toFile(destPreview);
        } else {
          await sharp(resized.data)
            .webp({ quality: 88, effort: 0 })
            .toFile(destPreview);
        }
      } catch {
        try {
          await baseImage.clone()
            .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 88, effort: 0 })
            .toFile(destPreview);
        } catch {
          await fs.promises.copyFile(destThumb, destPreview).catch(() => {});
        }
      }
    })();

    await Promise.all([thumbPromise, previewPromise]);

    const [origStat, thumbStat, previewStat] = await Promise.all([
      fs.promises.stat(destOrig),
      fs.promises.stat(destThumb),
      fs.promises.stat(destPreview)
    ]);

    const collectOriginalPhotoBlob = async (): Promise<PendingMongoBlob | null> => {
      const direct = await collectMongoBlob(scope, 'originals', origKey, destOrig);
      if (direct) return direct;
      if (scope === 'events') {
        try {
          let q = 90;
          let outBuf = await baseImage.clone()
            .resize({ width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: q })
            .toBuffer();
          while (outBuf.length > 4.2 * 1024 * 1024 && q > 65) {
            q -= 8;
            outBuf = await baseImage.clone()
              .resize({ width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true })
              .jpeg({ quality: q })
              .toBuffer();
          }
          if (outBuf.length <= 4.5 * 1024 * 1024) {
            return {
              scope,
              bucket: 'originals',
              key: origKey,
              buffer: outBuf,
              contentType: 'image/jpeg'
            };
          }
        } catch { }
      }
      return null;
    };

    const pendingBlobs: PendingMongoBlob[] = [];
    if (options.deferMongoSync) {
      const collected = await Promise.all([
        collectOriginalPhotoBlob(),
        collectMongoBlob(scope, 'thumbnails', thumbKey, destThumb, 'image/webp'),
        collectMongoBlob(scope, 'previews', previewKey, destPreview, 'image/webp')
      ]);
      for (const b of collected) if (b) pendingBlobs.push(b);
    } else if (isMongoConnected()) {
      const collected = await Promise.all([
        collectOriginalPhotoBlob(),
        collectMongoBlob(scope, 'thumbnails', thumbKey, destThumb, 'image/webp'),
        collectMongoBlob(scope, 'previews', previewKey, destPreview, 'image/webp')
      ]);
      await saveMediaBlobsBulk(collected.filter((b): b is PendingMongoBlob => Boolean(b)));
    }

    return {
      objectKey: origKey,
      thumbnailKey: thumbKey,
      previewKey: previewKey,
      width,
      height,
      duration: 0,
      originalSize: origStat.size,
      compressedPreviewSize: previewStat.size,
      thumbnailSize: thumbStat.size,
      pendingBlobs
    };
  }

  /**
   * Extract a single video frame as PNG Buffer using bundled ffmpeg (used when client poster is absent)
   */
  private static extractVideoFrameBuffer(videoPath: string): Promise<Buffer | null> {
    if (!FFMPEG_BIN) return Promise.resolve(null);
    return new Promise((resolve) => {
      const attempt = (seekSeconds: string, fallback: boolean) => {
        execFile(
          FFMPEG_BIN!,
          ['-ss', seekSeconds, '-i', videoPath, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', 'pipe:1'],
          { encoding: 'buffer', maxBuffer: 15 * 1024 * 1024, timeout: 25000 },
          (err, stdout) => {
            if (!err && stdout && stdout.length > 0) {
              return resolve(stdout);
            }
            if (fallback) {
              return attempt('0', false);
            }
            return resolve(null);
          }
        );
      };
      attempt('1', true);
    });
  }

  /**
   * Persist a generated video file to MongoDB (media_blobs if <=4.5MB, else chunked media_chunks)
   */
  static async syncVideoVariantToMongo(scope: MediaScope, bucket: StorageBucket, key: string, filePath: string): Promise<void> {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      if (!isMongoConnected() || !fs.existsSync(filePath)) return;
      const stat = await fs.promises.stat(filePath);
      if (stat.size <= 4.5 * 1024 * 1024) {
        await syncFileToMongo(scope, bucket, key, filePath, 'video/mp4');
      } else {
        const buf = await fs.promises.readFile(filePath);
        const chunkSize = 2 * 1024 * 1024;
        const totalChunks = Math.ceil(buf.length / chunkSize);
        for (let ci = 0; ci < totalChunks; ci++) {
          await saveMediaChunkToMongo({
            scope,
            key,
            chunkIndex: ci,
            totalChunks,
            chunkSize,
            totalSize: buf.length,
            contentType: 'video/mp4',
            buffer: buf.subarray(ci * chunkSize, Math.min(buf.length, (ci + 1) * chunkSize))
          });
        }
      }
    } catch (err) {
      console.warn('syncVideoVariantToMongo warning:', err);
    }
  }

  /**
   * Generate adaptive multi-resolution H.264 / H.265 MP4 variants (1080p max, 720p, 480p)
   * while keeping the original uploaded video untouched in originals.
   */
  static enqueueAdaptiveVideoVariants(
    origPath: string,
    baseKey: string,
    origWidth: number,
    origHeight: number,
    onVariantReady?: (label: '1080p' | '720p' | '480p', key: string, allVariants: Record<string, string>) => void,
    scope: MediaScope = 'social',
    codec: 'h264' | 'h265' = 'h264'
  ) {
    if (!FFMPEG_BIN) return;
    const dirs = MEDIA_SCOPE_DIRS[scope];
    const shortEdge = Math.min(origWidth || 1080, origHeight || 1920);
    const tiers: Array<{ label: '1080p' | '720p' | '480p'; targetShort: number; crf264: string; crf265: string; audioBitrate: string }> = [
      ...(shortEdge >= 900 ? [{ label: '1080p' as const, targetShort: 1080, crf264: '21', crf265: '25', audioBitrate: '160k' }] : []),
      ...(shortEdge >= 600 ? [{ label: '720p' as const, targetShort: 720, crf264: '22', crf265: '26', audioBitrate: '128k' }] : []),
      { label: '480p' as const, targetShort: 480, crf264: '24', crf265: '28', audioBitrate: '96k' }
    ];
    const variantsMap: Record<string, string> = {};

    for (const tier of tiers) {
      const variantKey = `${baseKey}_${tier.label}.mp4`;
      const finalPath = path.join(dirs.previews, variantKey);
      const tmpPath = path.join(dirs.tmp, `${variantKey}.tmp.mp4`);
      const vf = `scale=w='if(lt(iw,ih),min(${tier.targetShort},iw),-2)':h='if(lt(iw,ih),-2,min(${tier.targetShort},ih))',pad=ceil(iw/2)*2:ceil(ih/2)*2`;
      const codecArgs = codec === 'h265'
        ? ['-c:v', 'libx265', '-preset', 'veryfast', '-crf', tier.crf265, '-tag:v', 'hvc1']
        : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', tier.crf264, '-pix_fmt', 'yuv420p'];

      videoTranscodeQueue = videoTranscodeQueue
        .then(() => new Promise<void>((resolve) => {
          if (!fs.existsSync(origPath)) return resolve();
          execFile(
            FFMPEG_BIN!,
            [
              '-y',
              '-i', origPath,
              '-vf', vf,
              ...codecArgs,
              '-c:a', 'aac',
              '-b:a', tier.audioBitrate,
              '-movflags', '+faststart',
              tmpPath
            ],
            { timeout: 10 * 60 * 1000, maxBuffer: 4 * 1024 * 1024 },
            async (err) => {
              try {
                if (!err && fs.existsSync(tmpPath)) {
                  const stat = await fs.promises.stat(tmpPath);
                  if (stat.size > 0) {
                    await this.moveFileSafe(tmpPath, finalPath);
                    await this.syncVideoVariantToMongo(scope, 'previews', variantKey, finalPath);
                    variantsMap[tier.label] = variantKey;
                    onVariantReady?.(tier.label, variantKey, { ...variantsMap });
                    return;
                  }
                }
                await fs.promises.unlink(tmpPath).catch(() => {});
              } catch (e) {
                console.warn(`Adaptive ${tier.label} generation warning:`, e);
                await fs.promises.unlink(tmpPath).catch(() => {});
              } finally {
                resolve();
              }
            }
          );
        }))
        .catch(() => {});
    }
  }

  /**
   * Enqueue a background H.264/AAC compressed web-streaming MP4 preview (<= 1080p max, faststart).
   * The original master video in MEDIA_SCOPE_DIRS[scope].originals stays 100% untouched for lossless original downloads.
   */
  static enqueueVideoPreviewCompression(
    origPath: string,
    streamPreviewKey: string,
    onCompressedReady?: (streamPreviewKey: string) => void,
    scope: MediaScope = 'events'
  ) {
    if (!FFMPEG_BIN) return;
    const dirs = MEDIA_SCOPE_DIRS[scope];
    const finalPath = path.join(dirs.previews, streamPreviewKey);
    const tmpPath = path.join(dirs.tmp, `${streamPreviewKey}.tmp.mp4`);

    videoTranscodeQueue = videoTranscodeQueue
      .then(() => new Promise<void>((resolve) => {
        execFile(
          FFMPEG_BIN!,
          [
            '-y',
            '-i', origPath,
            '-vf', "scale=w='if(lt(iw,ih),min(1080,iw),-2)':h='if(lt(iw,ih),-2,min(1080,ih))',pad=ceil(iw/2)*2:ceil(ih/2)*2",
            '-c:v', 'libx264',
            '-preset', 'veryfast',
            '-crf', '21',
            '-pix_fmt', 'yuv420p',
            '-c:a', 'aac',
            '-b:a', '160k',
            '-movflags', '+faststart',
            tmpPath
          ],
          { timeout: 10 * 60 * 1000, maxBuffer: 4 * 1024 * 1024 },
          async (err) => {
            try {
              if (!err && fs.existsSync(tmpPath)) {
                const stat = await fs.promises.stat(tmpPath);
                if (stat.size > 0) {
                  await this.moveFileSafe(tmpPath, finalPath);
                  await syncFileToMongo(scope, 'previews', streamPreviewKey, finalPath, 'video/mp4');
                  onCompressedReady?.(streamPreviewKey);
                } else {
                  await fs.promises.unlink(tmpPath).catch(() => {});
                }
              } else {
                if (err) console.warn('Video compression preview skipped:', err.message);
                await fs.promises.unlink(tmpPath).catch(() => {});
              }
            } catch (moveErr) {
              console.warn('Failed to finalize compressed video preview:', moveErr);
              await fs.promises.unlink(tmpPath).catch(() => {});
            } finally {
              resolve();
            }
          }
        );
      }))
      .catch(() => {});
  }

  static async processVideo(
    filePath: string,
    originalName: string,
    posterPath?: string | null,
    meta?: { width?: number; height?: number; duration?: number },
    onCompressedReady?: (streamPreviewKey: string) => void,
    scope: MediaScope = 'events',
    options: {
      deferMongoSync?: boolean;
      onVariantsReady?: (label: '1080p' | '720p' | '480p', key: string, allVariants: Record<string, string>) => void;
      adaptiveCodec?: 'h264' | 'h265';
    } = {}
  ) {
    const dirs = MEDIA_SCOPE_DIRS[scope];
    const ext = path.extname(originalName).toLowerCase() || '.mp4';
    const hash = crypto.randomBytes(16).toString('hex');
    const baseKey = `${Date.now()}_${hash}`;
    const origKey = `${baseKey}_vid${ext}`;
    const thumbKey = `${baseKey}_vthumb.webp`;
    const previewKey = `${baseKey}_vprev.webp`;
    const streamPreviewKey = `${baseKey}_stream.mp4`;

    const destOrig = path.join(dirs.originals, origKey);
    const destThumb = path.join(dirs.thumbnails, thumbKey);
    const destPreview = path.join(dirs.previews, previewKey);

    // 1. Preserve 100% untouched original master video (exact original size & quality)
    await this.moveFileSafe(filePath, destOrig);
    const origStat = await fs.promises.stat(destOrig);

    const width = meta?.width && meta.width > 0 ? Math.round(meta.width) : 1920;
    const height = meta?.height && meta.height > 0 ? Math.round(meta.height) : 1080;
    const duration = meta?.duration && meta.duration > 0 ? Number(meta.duration.toFixed(1)) : 0;

    // 2. Generate compressed thumbnail & preview poster from client poster or ffmpeg frame
    let posterBuf: Buffer | null = null;
    if (posterPath && fs.existsSync(posterPath)) {
      try {
        posterBuf = await fs.promises.readFile(posterPath);
      } catch {
        posterBuf = null;
      } finally {
        fs.unlink(posterPath, () => {});
      }
    }
    if (!posterBuf) {
      posterBuf = await this.extractVideoFrameBuffer(destOrig);
    }

    await this.writeVideoPosterPair(destThumb, destPreview, originalName, width, height, duration, posterBuf);

    // 3. Compress web-streaming MP4 preview copy + adaptive resolution variants in background while original stays untouched
    if (options.onVariantsReady) {
      this.enqueueAdaptiveVideoVariants(destOrig, baseKey, width, height, (label, key, allVariants) => {
        if (label === '720p' || !allVariants['720p']) {
          onCompressedReady?.(key);
        }
        options.onVariantsReady?.(label, key, allVariants);
      }, scope, options.adaptiveCodec || 'h264');
    } else {
      this.enqueueVideoPreviewCompression(destOrig, streamPreviewKey, onCompressedReady, scope);
    }

    const pendingBlobs: PendingMongoBlob[] = [];
    if (options.deferMongoSync) {
      const collected = await Promise.all([
        collectMongoBlob(scope, 'thumbnails', thumbKey, destThumb, 'image/webp'),
        collectMongoBlob(scope, 'previews', previewKey, destPreview, 'image/webp'),
        collectMongoBlob(scope, 'originals', origKey, destOrig, this.getMimeType(destOrig))
      ]);
      for (const b of collected) if (b) pendingBlobs.push(b);
    } else {
      if (!isMongoConnected()) await connectMongoDB();
      if (isMongoConnected()) {
        const [thumbBlob, prevBlob, origBlob] = await Promise.all([
          collectMongoBlob(scope, 'thumbnails', thumbKey, destThumb, 'image/webp'),
          collectMongoBlob(scope, 'previews', previewKey, destPreview, 'image/webp'),
          collectMongoBlob(scope, 'originals', origKey, destOrig, this.getMimeType(destOrig))
        ]);
        await saveMediaBlobsBulk([thumbBlob, prevBlob, origBlob].filter((b): b is PendingMongoBlob => Boolean(b)));
        if (!origBlob && origStat.size > 0) {
          await this.syncVideoVariantToMongo(scope, 'originals', origKey, destOrig);
        }
      }
    }

    return {
      objectKey: origKey,
      thumbnailKey: thumbKey,
      previewKey: previewKey,
      streamPreviewKey: FFMPEG_BIN ? streamPreviewKey : null,
      width,
      height,
      duration,
      originalSize: origStat.size,
      pendingBlobs
    };
  }

  /**
   * Process uploaded image using sharp for custom Event cover thumbnail (520px WebP saved in events/thumbnails + MongoDB)
   */
  static async saveCustomCoverThumbnail(filePath: string): Promise<string> {
    const coverKey = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}_evcover.webp`;
    const destThumb = path.join(MEDIA_SCOPE_DIRS.events.thumbnails, coverKey);
    await sharp(filePath, { failOnError: false })
      .rotate()
      .resize({ width: 520, height: 640, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, effort: 0 })
      .toFile(destThumb);
    await syncFileToMongo('events', 'thumbnails', coverKey, destThumb, 'image/webp');
    return coverKey;
  }

  /**
   * Generate thumbnail (520px WebP) and preview (1280px WebP) poster files from a client poster buffer or fallback SVG.
   */
  static async writeVideoPosterPair(
    destThumb: string,
    destPreview: string,
    originalName: string,
    width: number,
    height: number,
    duration: number,
    posterBuf?: Buffer | null
  ): Promise<void> {
    const ext = path.extname(originalName).toLowerCase() || '.mp4';
    let posterGenerated = false;
    if (posterBuf && posterBuf.length > 0) {
      try {
        const posterImg = sharp(posterBuf, { failOnError: false });
        await Promise.all([
          posterImg.clone()
            .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 82, effort: 0 })
            .toFile(destThumb),
          posterImg.clone()
            .resize({ width: 1600, height: 1080, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 86, effort: 0 })
            .toFile(destPreview)
        ]);
        posterGenerated = true;
      } catch (err) {
        console.warn('Poster image processing failed, using fallback SVG poster:', err);
      }
    }

    if (!posterGenerated) {
      const safeTitle = escapeXml(path.basename(originalName, ext).slice(0, 28));
      const durText = escapeXml(formatDurationBadge(duration));
      const fallbackSvg = `
        <svg width="640" height="360" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="vg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#0f172a" />
              <stop offset="50%" stop-color="#164e63" />
              <stop offset="100%" stop-color="#020617" />
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#vg)" />
          <circle cx="320" cy="160" r="44" fill="rgba(6,182,212,0.22)" stroke="#22d3ee" stroke-width="3" />
          <polygon points="308,140 308,180 344,160" fill="#22d3ee" />
          <text x="320" y="242" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="20" font-weight="700">${safeTitle}</text>
          <text x="320" y="274" text-anchor="middle" fill="#67e8f9" font-family="monospace" font-size="15" font-weight="700">${durText} • ${width}x${height}</text>
        </svg>
      `;
      await sharp(Buffer.from(fallbackSvg)).webp({ quality: 80 }).toFile(destThumb);
      await fs.promises.copyFile(destThumb, destPreview);
    }
  }

  static async materializeChunkedFile(
    key: string,
    destPath: string,
    scope: MediaScope = 'social'
  ): Promise<boolean> {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      const meta = await getMediaChunkMetaFromMongo(key, scope);
      if (!meta) return false;
      const fd = await fs.promises.open(destPath, 'w');
      try {
        for (let idx = 0; idx < meta.totalChunks; idx++) {
          const chunk = await loadMediaChunkFromMongo(key, idx, scope);
          if (!chunk) return false;
          await fd.write(chunk);
        }
      } finally {
        await fd.close();
      }
      return true;
    } catch (err) {
      console.warn('materializeChunkedFile warning:', err);
      return false;
    }
  }

  /**
   * Parse HTTP Range header cleanly (including suffix ranges like bytes=-65536 for MP4 moov atoms)
   * and bound single-response windows on Vercel serverless (~2.4MB) to stay well below the 4.5MB payload limit.
   */
  private static computeRangeWindow(
    rangeHeader: string | undefined,
    totalSize: number,
    maxWindowBytes: number | null
  ): { start: number; end: number; isPartial: boolean; invalid: boolean } {
    if (totalSize <= 0) {
      return { start: 0, end: -1, isPartial: false, invalid: false };
    }
    if (rangeHeader) {
      const m = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
      if (m) {
        let start = 0;
        let end = totalSize - 1;
        if (m[1] === '' && m[2] !== '') {
          const suffixLen = parseInt(m[2], 10);
          if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
            return { start: 0, end: 0, isPartial: true, invalid: true };
          }
          start = Math.max(0, totalSize - suffixLen);
          end = totalSize - 1;
        } else {
          start = m[1] ? parseInt(m[1], 10) : 0;
          end = m[2] ? Math.min(parseInt(m[2], 10), totalSize - 1) : totalSize - 1;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
          return { start: 0, end: 0, isPartial: true, invalid: true };
        }
        if (maxWindowBytes && end - start + 1 > maxWindowBytes) {
          end = start + maxWindowBytes - 1;
        }
        return { start, end, isPartial: true, invalid: false };
      }
    }
    if (maxWindowBytes && totalSize > maxWindowBytes) {
      return { start: 0, end: maxWindowBytes - 1, isPartial: true, invalid: false };
    }
    return { start: 0, end: totalSize - 1, isPartial: false, invalid: false };
  }

  private static formatContentDispositionAttachment(filename: string): string {
    const cleanName = String(filename || 'PixLix_Download').replace(/[\r\n]+/g, ' ').trim() || 'PixLix_Download';
    const asciiFallback = cleanName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    const utf8Encoded = encodeURIComponent(cleanName);
    return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
  }

  /**
   * HTTP 206 Partial Content range streaming directly from MongoDB chunk documents (never buffers entire video in RAM).
   */
  static async streamMongoChunksWithRange(
    req: Request,
    res: Response,
    key: string,
    mimeType: string,
    downloadFilename?: string,
    preferredScope: MediaScope = 'events'
  ): Promise<boolean> {
    if (!isMongoConnected()) {
      await connectMongoDB();
    }
    const meta = await getMediaChunkMetaFromMongo(key, preferredScope);
    if (!meta) return false;

    const totalSize = meta.totalSize;
    const chunkSize = meta.chunkSize;
    const resolvedMime = mimeType || meta.contentType || this.getMimeType(key);
    const maxVercelStreamBytes = process.env.VERCEL && !downloadFilename ? Math.floor(3.0 * 1024 * 1024) : null;

    const { start, end: rawEnd, isPartial, invalid } = this.computeRangeWindow(
      typeof req.headers.range === 'string' ? req.headers.range : undefined,
      totalSize,
      maxVercelStreamBytes
    );
    if (invalid) {
      res.setHeader('Accept-Ranges', 'bytes');
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
      res.end();
      return true;
    }

    const startChunk = Math.floor(start / chunkSize);
    const endChunk = Math.floor(rawEnd / chunkSize);
    const spanCount = endChunk - startChunk + 1;

    // For bounded playback/seek windows (<= 3 chunks), prefetch in parallel first so
    // we verify chunk presence and exact byte length before committing HTTP headers.
    let preloaded: Array<Buffer | null> | null = null;
    let effectiveEnd = rawEnd;
    if (spanCount <= 3) {
      preloaded = await Promise.all(
        Array.from({ length: spanCount }, (_, offset) =>
          loadMediaChunkFromMongo(meta.key, startChunk + offset, meta.scope)
        )
      );
      if (!preloaded[0]) return false;
      let contiguousEnd = start - 1;
      for (let i = 0; i < preloaded.length; i++) {
        const b = preloaded[i];
        if (!b) break;
        const cStart = (startChunk + i) * chunkSize;
        const cEnd = cStart + b.length - 1;
        if (cEnd >= start) {
          contiguousEnd = Math.min(rawEnd, cEnd);
        }
        if (contiguousEnd >= rawEnd) break;
      }
      if (contiguousEnd < start) return false;
      effectiveEnd = contiguousEnd;
    }

    if (downloadFilename) {
      res.setHeader('Content-Disposition', this.formatContentDispositionAttachment(downloadFilename));
      res.setHeader('Cache-Control', 'private, no-transform');
    } else {
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', preferredScope === 'social' ? 'public, max-age=86400' : 'private, max-age=3600');
    }
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Disposition');
    res.setHeader('Vary', 'Range');

    const contentLength = effectiveEnd - start + 1;
    res.status(isPartial ? 206 : 200);
    if (isPartial) {
      res.setHeader('Content-Range', `bytes ${start}-${effectiveEnd}/${totalSize}`);
    }
    res.setHeader('Content-Length', contentLength);
    res.setHeader('Content-Type', resolvedMime);

    try {
      if (preloaded) {
        for (let i = 0; i < preloaded.length; i++) {
          if (res.writableEnded || res.destroyed) break;
          const buf = preloaded[i];
          if (!buf) break;
          const chunkGlobalStart = (startChunk + i) * chunkSize;
          const sliceStart = Math.max(0, start - chunkGlobalStart);
          const sliceEnd = Math.min(buf.length, effectiveEnd - chunkGlobalStart + 1);
          if (sliceEnd > sliceStart) {
            const ok = res.write(buf.subarray(sliceStart, sliceEnd));
            if (!ok) {
              await new Promise<void>(resolve => res.once('drain', resolve));
            }
          }
        }
      } else {
        let currentPromise: Promise<Buffer | null> | null = loadMediaChunkFromMongo(meta.key, startChunk, meta.scope);
        for (let idx = startChunk; idx <= endChunk; idx++) {
          if (res.writableEnded || res.destroyed) break;
          const nextPromise = idx + 1 <= endChunk ? loadMediaChunkFromMongo(meta.key, idx + 1, meta.scope) : null;
          const buf = await currentPromise;
          currentPromise = nextPromise;
          if (!buf) break;
          const chunkGlobalStart = idx * chunkSize;
          const sliceStart = Math.max(0, start - chunkGlobalStart);
          const sliceEnd = Math.min(buf.length, effectiveEnd - chunkGlobalStart + 1);
          if (sliceEnd > sliceStart) {
            const ok = res.write(buf.subarray(sliceStart, sliceEnd));
            if (!ok) {
              await new Promise<void>(resolve => res.once('drain', resolve));
            }
          }
        }
      }
      if (!res.writableEnded) res.end();
    } catch (err) {
      console.warn('MongoDB chunk stream error:', err);
      if (!res.headersSent) res.status(500).end();
      else if (!res.writableEnded) res.end();
    }
    return true;
  }

  /**
   * HTTP 206 Partial Content range streaming for smooth video seeking & playback across all devices
   */
  static streamFileWithRange(
    req: Request,
    res: Response,
    filePath: string,
    mimeType: string,
    downloadFilename?: string
  ) {
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Media file missing from storage' });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const resolvedMime = this.getMimeType(filePath, mimeType);
    const maxVercelStreamBytes = process.env.VERCEL && !downloadFilename ? Math.floor(3.0 * 1024 * 1024) : null;

    if (downloadFilename) {
      res.setHeader('Content-Disposition', this.formatContentDispositionAttachment(downloadFilename));
      res.setHeader('Cache-Control', 'private, no-transform');
    } else {
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'private, max-age=3600');
    }
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, Content-Disposition');
    res.setHeader('Vary', 'Range');

    const { start, end, isPartial, invalid } = this.computeRangeWindow(
      typeof req.headers.range === 'string' ? req.headers.range : undefined,
      fileSize,
      maxVercelStreamBytes
    );
    if (invalid) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }

    if (isPartial) {
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', chunkSize);
      res.setHeader('Content-Type', resolvedMime);

      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
      });
      return stream.pipe(res);
    }

    res.status(200);
    res.setHeader('Content-Length', fileSize);
    res.setHeader('Content-Type', resolvedMime);
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    return stream.pipe(res);
  }

  // Create temporary signed download URL (SRS 5.6: Entitlement token)
  static generateDownloadToken(entitlementId: string, mediaId: string): string {
    const expires = Date.now() + 1000 * 60 * 60 * 24; // 24 hours valid
    const payload = `${entitlementId}:${mediaId}:${expires}`;
    const signature = crypto.createHmac('sha256', 'pixnex_sign_key').update(payload).digest('hex');
    return Buffer.from(JSON.stringify({ entitlementId, mediaId, expires, signature })).toString('base64url');
  }

  static verifyDownloadToken(token: string): { entitlementId: string; mediaId: string } | null {
    try {
      const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
      const { entitlementId, mediaId, expires, signature } = decoded;
      if (Date.now() > expires) return null;
      const expectedSig = crypto.createHmac('sha256', 'pixnex_sign_key').update(`${entitlementId}:${mediaId}:${expires}`).digest('hex');
      if (expectedSig !== signature) return null;
      return { entitlementId, mediaId };
    } catch {
      return null;
    }
  }

  static hasFfmpeg(): boolean {
    return Boolean(FFMPEG_BIN);
  }

  static generateBuiltinTrackM4a(trackId: string, destM4aPath: string): Promise<boolean> {
    if (!FFMPEG_BIN) return Promise.resolve(false);
    const presets: Record<string, { f1: number; f2: number; f3: number; pulseHz: number }> = {
      'golden-hour': { f1: 261.63, f2: 329.63, f3: 392.0, pulseHz: 1.8 },
      'lofi-chill': { f1: 220.0, f2: 261.63, f3: 329.63, pulseHz: 1.2 },
      'party-bass': { f1: 146.83, f2: 293.66, f3: 440.0, pulseHz: 3.2 },
      'wedding-sangeet': { f1: 293.66, f2: 369.99, f3: 440.0, pulseHz: 2.4 },
      'acoustic-sunrise': { f1: 246.94, f2: 329.63, f3: 493.88, pulseHz: 1.5 }
    };
    const cfg = presets[trackId];
    if (!cfg) return Promise.resolve(false);
    return new Promise((resolve) => {
      const tmp = `${destM4aPath}.tmp.m4a`;
      execFile(
        FFMPEG_BIN!,
        [
          '-y',
          '-f', 'lavfi', '-i', `sine=frequency=${cfg.f1}:duration=15`,
          '-f', 'lavfi', '-i', `sine=frequency=${cfg.f2}:duration=15`,
          '-f', 'lavfi', '-i', `sine=frequency=${cfg.f3}:duration=15`,
          '-filter_complex', `[0:a][1:a][2:a]amix=inputs=3:normalize=1,tremolo=f=${cfg.pulseHz}:d=0.45,lowpass=f=1600,volume=0.55[aout]`,
          '-map', '[aout]',
          '-c:a', 'aac', '-b:a', '128k',
          '-movflags', '+faststart',
          tmp
        ],
        { timeout: 30 * 1000, maxBuffer: 2 * 1024 * 1024 },
        async (err) => {
          try {
            if (!err && fs.existsSync(tmp) && fs.statSync(tmp).size > 0) {
              await this.moveFileSafe(tmp, destM4aPath);
              resolve(true);
            } else {
              await fs.promises.unlink(tmp).catch(() => { });
              resolve(false);
            }
          } catch {
            await fs.promises.unlink(tmp).catch(() => { });
            resolve(false);
          }
        }
      );
    });
  }

  static extractAudioM4a(sourceVideoPath: string, destM4aPath: string): Promise<boolean> {
    if (!FFMPEG_BIN || !fs.existsSync(sourceVideoPath)) return Promise.resolve(false);
    return new Promise((resolve) => {
      const tmp = `${destM4aPath}.tmp.m4a`;
      execFile(
        FFMPEG_BIN!,
        ['-y', '-i', sourceVideoPath, '-vn', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', tmp],
        { timeout: 60 * 1000, maxBuffer: 2 * 1024 * 1024 },
        async (err) => {
          try {
            if (!err && fs.existsSync(tmp) && fs.statSync(tmp).size > 0) {
              await this.moveFileSafe(tmp, destM4aPath);
              resolve(true);
            } else {
              await fs.promises.unlink(tmp).catch(() => { });
              resolve(false);
            }
          } catch {
            await fs.promises.unlink(tmp).catch(() => { });
            resolve(false);
          }
        }
      );
    });
  }

  static mergeVideoWithSourceAudio(
    targetVideoPath: string,
    audioSourceVideoPath: string,
    outputVideoPath: string,
    mode: 'replace' | 'mix' = 'replace'
  ): Promise<boolean> {
    if (!FFMPEG_BIN || !fs.existsSync(targetVideoPath) || !fs.existsSync(audioSourceVideoPath)) {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      const args =
        mode === 'mix'
          ? [
            '-y',
            '-i', targetVideoPath,
            '-stream_loop', '-1', '-i', audioSourceVideoPath,
            '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first:dropout_transition=2[aout]',
            '-map', '0:v:0',
            '-map', '[aout]',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '160k',
            '-shortest',
            '-movflags', '+faststart',
            outputVideoPath
          ]
          : [
            '-y',
            '-i', targetVideoPath,
            '-stream_loop', '-1', '-i', audioSourceVideoPath,
            '-map', '0:v:0',
            '-map', '1:a:0',
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '160k',
            '-shortest',
            '-movflags', '+faststart',
            outputVideoPath
          ];

      execFile(
        FFMPEG_BIN!,
        args,
        { timeout: 5 * 60 * 1000, maxBuffer: 4 * 1024 * 1024 },
        (err) => {
          if (!err && fs.existsSync(outputVideoPath) && fs.statSync(outputVideoPath).size > 0) {
            resolve(true);
            return;
          }
          // If mix failed (e.g. target video has no mic audio stream), fallback to replace mode
          if (mode === 'mix') {
            execFile(
              FFMPEG_BIN!,
              [
                '-y',
                '-i', targetVideoPath,
                '-stream_loop', '-1', '-i', audioSourceVideoPath,
                '-map', '0:v:0', '-map', '1:a:0',
                '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
                '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart',
                outputVideoPath
              ],
              { timeout: 5 * 60 * 1000, maxBuffer: 4 * 1024 * 1024 },
              (fallbackErr) => {
                resolve(!fallbackErr && fs.existsSync(outputVideoPath) && fs.statSync(outputVideoPath).size > 0);
              }
            );
          } else {
            resolve(false);
          }
        }
      );
    });
  }

  static createVideoFromImageAndAudio(
    imagePath: string,
    audioSourceVideoPath: string,
    outputVideoPath: string,
    durationSec = 15
  ): Promise<boolean> {
    if (!FFMPEG_BIN || !fs.existsSync(imagePath) || !fs.existsSync(audioSourceVideoPath)) {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      execFile(
        FFMPEG_BIN!,
        [
          '-y',
          '-loop', '1', '-i', imagePath,
          '-i', audioSourceVideoPath,
          '-map', '0:v:0',
          '-map', '1:a:0',
          '-t', String(durationSec),
          '-vf', "scale='min(1920,iw)':-2,pad=ceil(iw/2)*2:ceil(ih/2)*2",
          '-c:v', 'libx264', '-tune', 'stillimage', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '160k',
          '-shortest',
          '-movflags', '+faststart',
          outputVideoPath
        ],
        { timeout: 3 * 60 * 1000, maxBuffer: 4 * 1024 * 1024 },
        (err) => {
          resolve(!err && fs.existsSync(outputVideoPath) && fs.statSync(outputVideoPath).size > 0);
        }
      );
    });
  }
}
