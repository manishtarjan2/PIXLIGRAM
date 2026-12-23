import initSqlJs, { Database } from 'sql.js';
import path from 'path';
import fs from 'fs';
import {
  connectMongoDB,
  getSqliteSnapshotUpdatedAt,
  isMongoConnected,
  loadSqliteSnapshotWithMeta,
  saveSqliteSnapshotToMongo
} from './mongooseDb';

const isVercel = Boolean(process.env.VERCEL);
const dbDir = isVercel ? '/tmp/pixlix-data' : path.join(__dirname, '../../data');
try {
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
} catch (err) {
  console.warn('dbDir init warning:', err);
}
const dbPath = path.join(dbDir, 'pixnex.sqlite');

let sqlDb: Database;
let cachedSqlConstructor: any = null;
let inTransaction = false;
let syncInFlight: Promise<void> | null = null;
let localSyncTimer: NodeJS.Timeout | null = null;
let needsCloudSync = false;
let dbVersion = 1;
let loadedCloudUpdatedAt = 0;
let lastFreshnessCheckAt = 0;
let freshnessCheckPromise: Promise<boolean> | null = null;

export function getDbVersion(): number {
  return dbVersion;
}

export function bumpDbVersion() {
  dbVersion += 1;
}

async function runCoalescedMongoSync(): Promise<void> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    try {
      while (needsCloudSync && sqlDb) {
        needsCloudSync = false;
        if (!isMongoConnected()) {
          await connectMongoDB();
        }
        if (!isMongoConnected()) {
          needsCloudSync = true;
          break;
        }
        const buffer = Buffer.from(sqlDb.export());
        const savedAt = await saveSqliteSnapshotToMongo(buffer);
        if (savedAt > 0) {
          loadedCloudUpdatedAt = savedAt;
        } else {
          needsCloudSync = true;
          break;
        }
      }
    } catch (err) {
      console.warn('MongoDB sync queue warning:', err);
    } finally {
      syncInFlight = null;
    }
  })();
  return syncInFlight;
}

function scheduleMongoSync() {
  needsCloudSync = true;
  if (isVercel) return; // Serverless awaits flushDbSync() at end of request
  if (localSyncTimer) clearTimeout(localSyncTimer);
  localSyncTimer = setTimeout(() => {
    localSyncTimer = null;
    void runCoalescedMongoSync();
  }, 200);
}

export async function flushDbSync(): Promise<void> {
  if (localSyncTimer) {
    clearTimeout(localSyncTimer);
    localSyncTimer = null;
  }
  await runCoalescedMongoSync();
}

export async function syncLatestFromMongoIfNewer(force = false): Promise<boolean> {
  if (!sqlDb || !cachedSqlConstructor || needsCloudSync || syncInFlight) return false;
  const now = Date.now();
  if (!force && now - lastFreshnessCheckAt < 15_000) return false;
  if (freshnessCheckPromise) return freshnessCheckPromise;

  lastFreshnessCheckAt = now;
  freshnessCheckPromise = (async () => {
    try {
      if (!isMongoConnected()) {
        await connectMongoDB();
      }
      if (!isMongoConnected()) return false;

      const remoteUpdatedAt = await getSqliteSnapshotUpdatedAt();
      if (!remoteUpdatedAt || remoteUpdatedAt <= loadedCloudUpdatedAt) {
        return false;
      }

      const snapshot = await loadSqliteSnapshotWithMeta();
      if (!snapshot?.data || snapshot.data.length === 0) return false;
      if (needsCloudSync || syncInFlight) return false;

      sqlDb = new cachedSqlConstructor.Database(snapshot.data);
      try {
        fs.writeFileSync(dbPath, snapshot.data);
      } catch { }
      loadedCloudUpdatedAt = snapshot.updatedAt || remoteUpdatedAt;
      dbVersion += 1;
      return true;
    } finally {
      freshnessCheckPromise = null;
    }
  })();
  return freshnessCheckPromise;
}

export function getDb() {
  return sqlDb;
}

export function saveDb() {
  dbVersion += 1;
  if (sqlDb && !inTransaction) {
    try {
      const data = sqlDb.export();
      const buffer = Buffer.from(data);
      fs.writeFileSync(dbPath, buffer);
      scheduleMongoSync();
    } catch (err) {
      console.warn('saveDb warning:', err);
    }
  }
}

// Emulate a clean prepared statement wrapper
export const db = {
  prepare: (sql: string) => {
    return {
      run: (...params: any[]) => {
        sqlDb.run(sql, params);
        if (!inTransaction) saveDb();
        return { changes: 1 };
      },
      get: (...params: any[]) => {
        const stmt = sqlDb.prepare(sql);
        stmt.bind(params);
        let res: any = null;
        if (stmt.step()) {
          res = stmt.getAsObject();
        }
        stmt.free();
        return res;
      },
      all: (...params: any[]) => {
        const stmt = sqlDb.prepare(sql);
        stmt.bind(params);
        const rows: any[] = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        return rows;
      }
    };
  },
  exec: (sql: string) => {
    sqlDb.exec(sql);
    if (!inTransaction) saveDb();
  },
  transaction: (fn: () => void) => {
    return () => {
      inTransaction = true;
      sqlDb.exec('BEGIN TRANSACTION;');
      try {
        fn();
        sqlDb.exec('COMMIT;');
        inTransaction = false;
        saveDb();
      } catch (err) {
        try {
          sqlDb.exec('ROLLBACK;');
        } catch (_) { }
        inTransaction = false;
        throw err;
      }
    };
  }
};

export async function initDatabase() {
  let wasmBinary: Buffer | undefined;
  try {
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    if (fs.existsSync(wasmPath)) {
      wasmBinary = fs.readFileSync(wasmPath);
    }
  } catch {
    wasmBinary = undefined;
  }

  const SQL = await initSqlJs(
    wasmBinary
      ? ({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) } as any)
      : undefined
  );
  cachedSqlConstructor = SQL;

  const mongoSnapshot = await loadSqliteSnapshotWithMeta();
  let loadedFromMongo = false;

  if (isVercel) {
    if (mongoSnapshot?.data && mongoSnapshot.data.length > 0) {
      sqlDb = new SQL.Database(mongoSnapshot.data);
      fs.writeFileSync(dbPath, mongoSnapshot.data);
      loadedFromMongo = true;
      loadedCloudUpdatedAt = mongoSnapshot.updatedAt || Date.now();
      lastFreshnessCheckAt = Date.now();
      console.log(`🍃 Loaded SQLite database from MongoDB Atlas (${mongoSnapshot.data.length} bytes)`);
    } else if (fs.existsSync(dbPath)) {
      const fileBuffer = fs.readFileSync(dbPath);
      sqlDb = new SQL.Database(fileBuffer);
    } else {
      sqlDb = new SQL.Database();
    }
  } else {
    const localStat = fs.existsSync(dbPath) ? fs.statSync(dbPath) : null;
    const cloudIsNewer = Boolean(
      mongoSnapshot?.data &&
      mongoSnapshot.data.length > 0 &&
      (!localStat || (mongoSnapshot.updatedAt && mongoSnapshot.updatedAt > localStat.mtimeMs + 1500))
    );

    if (cloudIsNewer && mongoSnapshot?.data) {
      sqlDb = new SQL.Database(mongoSnapshot.data);
      fs.writeFileSync(dbPath, mongoSnapshot.data);
      loadedFromMongo = true;
      loadedCloudUpdatedAt = mongoSnapshot.updatedAt || Date.now();
      lastFreshnessCheckAt = Date.now();
      console.log(`🍃 Synced newer SQLite database from MongoDB Atlas (${mongoSnapshot.data.length} bytes)`);
    } else if (fs.existsSync(dbPath)) {
      const fileBuffer = fs.readFileSync(dbPath);
      sqlDb = new SQL.Database(fileBuffer);
      loadedCloudUpdatedAt = mongoSnapshot?.updatedAt || 0;
    } else if (mongoSnapshot?.data && mongoSnapshot.data.length > 0) {
      sqlDb = new SQL.Database(mongoSnapshot.data);
      fs.writeFileSync(dbPath, mongoSnapshot.data);
      loadedFromMongo = true;
      loadedCloudUpdatedAt = mongoSnapshot.updatedAt || Date.now();
      console.log(`🍃 Restored local SQLite database from MongoDB Atlas (${mongoSnapshot.data.length} bytes)`);
    } else {
      sqlDb = new SQL.Database();
    }
  }

  sqlDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      mobile TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(email, role)
    );

    CREATE TABLE IF NOT EXISTS photographer_profiles (
      user_id TEXT PRIMARY KEY,
      studio_name TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'verified',
      business_details TEXT
    );

    CREATE TABLE IF NOT EXISTS packages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      storage_quota_gb REAL NOT NULL,
      file_limit INTEGER NOT NULL,
      retention_days INTEGER NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      public_event_code TEXT UNIQUE NOT NULL,
      photographer_id TEXT NOT NULL,
      customer_user_id TEXT,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      type TEXT NOT NULL,
      venue TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      package_id TEXT,
      customer_password_hash TEXT,
      retention_until DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS uploader_assignments (
      id TEXT PRIMARY KEY,
      uploader_user_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      permissions TEXT NOT NULL DEFAULT 'upload_only',
      assigned_by TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(uploader_user_id, event_id)
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      uploaded_by TEXT NOT NULL,
      object_key TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      type TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      width INTEGER,
      height INTEGER,
      thumbnail_key TEXT,
      preview_key TEXT,
      stream_preview_key TEXT,
      folder_name TEXT NOT NULL DEFAULT 'All',
      processing_status TEXT NOT NULL DEFAULT 'ready',
      download_price REAL NOT NULL DEFAULT 3.0,
      face_descriptors TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS guest_shares (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      token TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      can_view_photos INTEGER NOT NULL DEFAULT 1,
      can_view_videos INTEGER NOT NULL DEFAULT 1,
      can_download INTEGER NOT NULL DEFAULT 1,
      expires_at DATETIME,
      revoked_at DATETIME,
      created_by TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      buyer_id TEXT,
      event_id TEXT NOT NULL,
      order_type TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'pending',
      gateway TEXT NOT NULL DEFAULT 'razorpay_mock',
      gateway_reference TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      media_asset_id TEXT NOT NULL,
      unit_price REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS download_entitlements (
      id TEXT PRIMARY KEY,
      order_item_id TEXT NOT NULL,
      media_asset_id TEXT NOT NULL,
      token TEXT UNIQUE NOT NULL,
      download_count INTEGER NOT NULL DEFAULT 0,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      reason TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_posts (
      id TEXT PRIMARY KEY,
      author_id TEXT,
      owner_key TEXT,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL DEFAULT 'member',
      location TEXT,
      event_tag TEXT,
      caption TEXT,
      media_type TEXT NOT NULL DEFAULT 'photo',
      object_key TEXT NOT NULL,
      thumbnail_key TEXT,
      preview_key TEXT,
      stream_preview_key TEXT,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL DEFAULT 0,
      width INTEGER DEFAULT 1080,
      height INTEGER DEFAULT 1080,
      duration REAL DEFAULT 0,
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_likes (
      post_id TEXT NOT NULL,
      voter_key TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (post_id, voter_key)
    );

    CREATE TABLE IF NOT EXISTS social_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      parent_id TEXT,
      author_key TEXT,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL DEFAULT 'member',
      body TEXT NOT NULL,
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_comment_likes (
      comment_id TEXT NOT NULL,
      voter_key TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (comment_id, voter_key)
    );

    CREATE TABLE IF NOT EXISTS social_messages (
      id TEXT PRIMARY KEY,
      sender_key TEXT NOT NULL,
      recipient_key TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      body TEXT NOT NULL,
      shared_post_id TEXT,
      liked_by_recipient INTEGER NOT NULL DEFAULT 0,
      chat_mode TEXT NOT NULL DEFAULT 'normal',
      expires_at DATETIME,
      edited_at DATETIME,
      hidden_by_sender INTEGER NOT NULL DEFAULT 0,
      hidden_by_recipient INTEGER NOT NULL DEFAULT 0,
      attachment_meta TEXT,
      location_meta TEXT,
      read_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_chat_threads (
      thread_key TEXT PRIMARY KEY,
      chat_mode TEXT NOT NULL DEFAULT 'normal',
      updated_by TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customer_event_links (
      customer_user_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      linked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (customer_user_id, event_id)
    );

    CREATE TABLE IF NOT EXISTS customer_event_invites (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      studio_user_id TEXT NOT NULL,
      customer_user_id TEXT NOT NULL,
      customer_username TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(event_id, customer_user_id)
    );

    CREATE TABLE IF NOT EXISTS ping_calls (
      id TEXT PRIMARY KEY,
      caller_key TEXT NOT NULL,
      callee_key TEXT NOT NULL,
      call_type TEXT NOT NULL DEFAULT 'audio',
      status TEXT NOT NULL DEFAULT 'ringing',
      offer_sdp TEXT,
      answer_sdp TEXT,
      caller_ice TEXT,
      callee_ice TEXT,
      caller_name TEXT,
      callee_name TEXT,
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      answered_at DATETIME,
      ended_at DATETIME,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_profiles (
      profile_key TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      username TEXT,
      role TEXT NOT NULL DEFAULT 'member',
      bio TEXT,
      location TEXT,
      avatar_key TEXT,
      post_order TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_follows (
      follower_key TEXT NOT NULL,
      following_key TEXT NOT NULL,
      follower_name TEXT,
      following_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (follower_key, following_key)
    );

    CREATE TABLE IF NOT EXISTS social_moments (
      id TEXT PRIMARY KEY,
      author_id TEXT,
      owner_key TEXT,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL DEFAULT 'member',
      caption TEXT,
      story_meta TEXT,
      media_type TEXT NOT NULL DEFAULT 'photo',
      object_key TEXT NOT NULL,
      thumbnail_key TEXT,
      preview_key TEXT,
      stream_preview_key TEXT,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL DEFAULT 0,
      duration REAL DEFAULT 0,
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_moment_views (
      moment_id TEXT NOT NULL,
      viewer_key TEXT NOT NULL,
      viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (moment_id, viewer_key)
    );

    CREATE TABLE IF NOT EXISTS social_notification_reads (
      viewer_key TEXT PRIMARY KEY,
      last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS social_saves (
      post_id TEXT NOT NULL,
      saver_key TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (post_id, saver_key)
    );

    CREATE TABLE IF NOT EXISTS social_reposts (
      post_id TEXT NOT NULL,
      reposter_key TEXT NOT NULL,
      reposter_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (post_id, reposter_key)
    );

    CREATE TABLE IF NOT EXISTS social_fusions (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      inviter_key TEXT NOT NULL,
      collaborator_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(post_id, collaborator_key)
    );

    CREATE TABLE IF NOT EXISTS fit_check_ratings (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      rater_key TEXT NOT NULL,
      score INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(post_id, rater_key)
    );

    CREATE TABLE IF NOT EXISTS fit_check_tips (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      creator_key TEXT NOT NULL,
      tipper_key TEXT NOT NULL,
      tipper_name TEXT,
      amount_inr INTEGER NOT NULL,
      super_rating INTEGER NOT NULL DEFAULT 10,
      message TEXT,
      payment_ref TEXT,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS creator_wallet_payouts (
      id TEXT PRIMARY KEY,
      creator_key TEXT NOT NULL,
      amount_inr INTEGER NOT NULL,
      upi_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'requested',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS deleted_tombstones (
      kind TEXT NOT NULL,
      target_id TEXT NOT NULL,
      deleted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (kind, target_id)
    );
    );

    -- High-Performance Indices for sub-millisecond query responses
    CREATE INDEX IF NOT EXISTS idx_media_event_id ON media_assets (event_id);
    CREATE INDEX IF NOT EXISTS idx_media_folder ON media_assets (event_id, folder_name);
    CREATE INDEX IF NOT EXISTS idx_events_photographer ON events (photographer_id);
    CREATE INDEX IF NOT EXISTS idx_events_public_code ON events (public_event_code);
    CREATE INDEX IF NOT EXISTS idx_guest_shares_token ON guest_shares (token);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
    CREATE INDEX IF NOT EXISTS idx_orders_event_id ON orders (event_id);
    CREATE INDEX IF NOT EXISTS idx_download_entitlements_token ON download_entitlements (token);
    CREATE INDEX IF NOT EXISTS idx_social_posts_created ON social_posts (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_social_comments_post ON social_comments (post_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_customer_event_links_user ON customer_event_links (customer_user_id);
    CREATE INDEX IF NOT EXISTS idx_customer_event_invites_user ON customer_event_invites (customer_user_id, status);
    CREATE INDEX IF NOT EXISTS idx_ping_calls_callee ON ping_calls (callee_key, status, updated_at);
    CREATE INDEX IF NOT EXISTS idx_social_follows_follower ON social_follows (follower_key);
    CREATE INDEX IF NOT EXISTS idx_social_follows_following ON social_follows (following_key);
    CREATE INDEX IF NOT EXISTS idx_social_messages_sender ON social_messages (sender_key, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_social_messages_recipient ON social_messages (recipient_key, read_at, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_social_moments_expires ON social_moments (expires_at, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_social_fusions_post ON social_fusions (post_id);
    CREATE INDEX IF NOT EXISTS idx_social_fusions_collab ON social_fusions (collaborator_key, status);
    CREATE INDEX IF NOT EXISTS idx_fit_check_ratings_post ON fit_check_ratings (post_id);
    CREATE INDEX IF NOT EXISTS idx_fit_check_tips_creator ON fit_check_tips (creator_key, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_fit_check_tips_post ON fit_check_tips (post_id);
    CREATE INDEX IF NOT EXISTS idx_wallet_payouts_creator ON creator_wallet_payouts (creator_key, created_at DESC);
  `);

  // Seed standard packages if not present
  const count = db.prepare('SELECT COUNT(*) as cnt FROM packages').get() as { cnt: number };
  if (!count || count.cnt === 0) {
    const insertPackage = db.prepare(`
      INSERT INTO packages (id, name, price, storage_quota_gb, file_limit, retention_days, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    insertPackage.run('pkg_standard', 'Standard Wedding / Celebration', 499, 50, 2000, 180);
    insertPackage.run('pkg_pro', 'Studio Pro (High Res & Video)', 999, 150, 6000, 365);
    insertPackage.run('pkg_starter', 'Starter Event (Birthdays / Small)', 249, 15, 500, 90);
  }

  // Seed default platform settings if missing
  try {
    const insertSetting = db.prepare(`INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)`);
    insertSetting.run('default_download_price', '3');
    insertSetting.run('maintenance_mode', 'false');
    insertSetting.run('maintenance_message', 'Platform is undergoing scheduled maintenance. Please check back shortly.');
    insertSetting.run('allow_studio_signup', 'true');
    insertSetting.run('allow_guest_social', 'true');
    insertSetting.run('announcement_banner', '');
    insertSetting.run('payment_upi_id', 'pixligram@upi');
    insertSetting.run('payment_upi_name', 'Pixligram Platform');
    insertSetting.run('payment_qr_image_url', '');
    insertSetting.run('bank_account_holder', '');
    insertSetting.run('bank_account_number', '');
    insertSetting.run('bank_ifsc', '');
    insertSetting.run('bank_name', '');
    insertSetting.run('bank_branch', '');
  } catch { }

  // Safe schema migrations
  try {
    sqlDb.exec("ALTER TABLE media_assets ADD COLUMN folder_name TEXT DEFAULT 'All'");
  } catch (e) {
    // Column already exists or table freshly created
  }
  try {
    sqlDb.exec("ALTER TABLE media_assets ADD COLUMN duration REAL DEFAULT 0");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE events ADD COLUMN custom_password_set INTEGER DEFAULT 0");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE events ADD COLUMN cover_thumbnail_key TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE media_assets ADD COLUMN stream_preview_key TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_comments ADD COLUMN author_key TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_comments ADD COLUMN parent_id TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_comments ADD COLUMN likes_count INTEGER NOT NULL DEFAULT 0");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_profiles ADD COLUMN avatar_key TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN shared_post_id TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN liked_by_recipient INTEGER NOT NULL DEFAULT 0");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN chat_mode TEXT NOT NULL DEFAULT 'normal'");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN expires_at DATETIME");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN edited_at DATETIME");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN hidden_by_sender INTEGER NOT NULL DEFAULT 0");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN hidden_by_recipient INTEGER NOT NULL DEFAULT 0");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN attachment_meta TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_messages ADD COLUMN location_meta TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_moments ADD COLUMN story_meta TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_profiles ADD COLUMN post_order TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_posts ADD COLUMN fit_check_meta TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_posts ADD COLUMN media_items TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_posts ADD COLUMN audio_meta TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE social_posts ADD COLUMN visual_meta TEXT");
  } catch (e) { }
  try {
    sqlDb.exec("ALTER TABLE media_assets ADD COLUMN face_descriptors TEXT");
  } catch (e) { }

  // Allow independent accounts per role (e.g. Studio vs Customer with same or different emails)
  try {
    const schemaRow = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get() as { sql?: string } | null;
    if (schemaRow?.sql && !schemaRow.sql.includes('UNIQUE(email, role)')) {
      db.transaction(() => {
        sqlDb.exec(`
          CREATE TABLE users_migrated (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            mobile TEXT,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'active',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(email, role)
          );
          INSERT INTO users_migrated (id, name, email, mobile, password_hash, role, status, created_at)
          SELECT id, name, email, mobile, password_hash, role, status, created_at FROM users;
          DROP TABLE users;
          ALTER TABLE users_migrated RENAME TO users;
          CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
        `);
      })();
    }
  } catch (e) {
    console.warn('users table role-unique migration warning:', e);
  }

  if (!(isVercel && loadedFromMongo)) {
    saveDb();
  }
}
