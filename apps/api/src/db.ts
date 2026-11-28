import initSqlJs, { Database } from 'sql.js';
import path from 'path';
import fs from 'fs';

const dbDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}
const dbPath = path.join(dbDir, 'pixnex.sqlite');

let sqlDb: Database;
let inTransaction = false;

export function getDb() {
  return sqlDb;
}

export function saveDb() {
  if (sqlDb && !inTransaction) {
    try {
      const data = sqlDb.export();
      const buffer = Buffer.from(data);
      fs.writeFileSync(dbPath, buffer);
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
        } catch (_) {}
        inTransaction = false;
        throw err;
      }
    };
  }
};

export async function initDatabase() {
  const SQL = await initSqlJs();
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    sqlDb = new SQL.Database(fileBuffer);
  } else {
    sqlDb = new SQL.Database();
  }

  sqlDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      mobile TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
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
      folder_name TEXT NOT NULL DEFAULT 'All',
      processing_status TEXT NOT NULL DEFAULT 'ready',
      download_price REAL NOT NULL DEFAULT 3.0,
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

    -- High-Performance Indices for sub-millisecond query responses
    CREATE INDEX IF NOT EXISTS idx_media_event_id ON media_assets (event_id);
    CREATE INDEX IF NOT EXISTS idx_media_folder ON media_assets (event_id, folder_name);
    CREATE INDEX IF NOT EXISTS idx_events_photographer ON events (photographer_id);
    CREATE INDEX IF NOT EXISTS idx_events_public_code ON events (public_event_code);
    CREATE INDEX IF NOT EXISTS idx_guest_shares_token ON guest_shares (token);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
    CREATE INDEX IF NOT EXISTS idx_orders_event_id ON orders (event_id);
    CREATE INDEX IF NOT EXISTS idx_download_entitlements_token ON download_entitlements (token);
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

  // Safe schema migrations
  try {
    sqlDb.exec("ALTER TABLE media_assets ADD COLUMN folder_name TEXT DEFAULT 'All'");
  } catch (e) {
    // Column already exists or table freshly created
  }

  saveDb();
}
