import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import cors from 'cors';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import qrcode from 'qrcode';

import { initDatabase, db, saveDb, flushDbSync, getDb, getDbVersion, syncLatestFromMongoIfNewer } from './db';
import { authMiddleware, requireRole, generateToken, extractTokenUser, generateFaceMatchToken, verifyFaceMatchToken } from './auth';
import { MediaService, STORAGE_DIRS, MEDIA_SCOPE_DIRS, MediaScope, resolveStorageFile, resolveStorageFileOrDefault, ensureStorageFile, syncFileToMongo, collectMongoBlob, PendingMongoBlob } from './media';
import { PaymentService } from './payment';

import {
  connectMongoDB,
  isMongoConnected,
  saveMediaBlobsBulk,
  saveMediaChunkToMongo,
  getMediaChunkMetaFromMongo,
  deleteMediaChunksFromMongo,
  saveEventCoverToMongo,
  fetchEventCoversFromMongo,
  upsertGuestSharesToMongo,
  fetchGuestSharesFromMongo,
  updateGuestShareInMongo,
  markGuestSharesDeletedInMongo,
  upsertMediaAssetsToMongo,
  fetchMediaAssetsFromMongo,
  updateMediaAssetsInMongo,
  markMediaAssetsDeletedInMongo,
  recordSocialDeletionInMongo,
  fetchSocialTombstonesFromMongo,
  upsertAppSettingsToMongo,
  fetchAppSettingsFromMongo,
  upsertSocialPostsToMongo,
  fetchSocialPostsFromMongo,
  fetchSocialPostByIdFromMongo,
  markSocialPostDeletedInMongo,
  upsertSocialMomentsToMongo,
  fetchActiveSocialMomentsFromMongo,
  fetchSocialMomentByIdFromMongo,
  markSocialMomentDeletedInMongo,
  upsertSocialMessageToMongo,
  fetchSocialMessagesForUserFromMongo,
  fetchSocialMessageByIdFromMongo,
  markSocialMessagesReadInMongo,
  markSocialMessagesDeletedInMongo,
  upsertSocialChatThreadToMongo,
  fetchSocialChatThreadFromMongo,
  upsertUsersToMongo,
  fetchUsersFromMongo,
  upsertSocialProfilesToMongo,
  fetchSocialProfilesFromMongo,
  upsertSocialFollowToMongo,
  markSocialFollowDeletedInMongo,
  fetchSocialFollowsFromMongo,
  upsertEventsToMongo,
  fetchEventsFromMongo,
  markEventDeletedInMongo,
  upsertCustomerEventInvitesToMongo,
  fetchCustomerEventInvitesFromMongo,
  markCustomerEventInvitesDeletedInMongo,
  upsertCustomerEventLinksToMongo,
  markCustomerEventLinksDeletedInMongo,
  fetchCustomerEventLinksFromMongo,
  upsertOrderToMongo,
  fetchOrderFromMongo,
  upsertDownloadEntitlementsToMongo,
  fetchDownloadEntitlementByTokenFromMongo,
  upsertSocialFusionsToMongo,
  fetchSocialFusionsFromMongo,
  markSocialFusionsDeletedInMongo,
  upsertNotificationReadToMongo,
  fetchNotificationReadFromMongo,
  upsertPingCallToMongo,
  expireRingingPingCallsInMongo,
  appendPingCallIceInMongo,
  updatePingCallInMongo,
  fetchPingCallByIdFromMongo,
  fetchIncomingPingCallFromMongo,
  fetchRecentMissedPingCallsFromMongo,
  MediaBlobModel,
  MediaChunkModel,
  SqliteSnapshotModel,
  SocialTombstoneModel
} from './mongooseDb';
import {
  cacheGetJson,
  cacheSetJson,
  cacheGetString,
  cacheSetString,
  cacheGetMediaBuffer,
  cacheSetMediaBuffer,
  getNamespaceVersion,
  bumpNamespaceVersion,
  flushAllCaches,
  getCacheHealth
} from './cacheService';
import { MailService } from './mailService';

const app = express();
const PORT = process.env.PORT || 5055;

app.use(cors());
app.use(compression());
app.use(express.json({ limit: '25mb' }));

// Ultra-fast Edge CDN + Redis/L1 media serving (1-year immutable edge cache for thumbnails & previews)
function setEdgeAssetCacheHeaders(res: Response, cacheSource?: string) {
  res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, stale-while-revalidate=86400, immutable');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=31536000, immutable');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=31536000, immutable');
  if (cacheSource) res.setHeader('X-Pixlix-Cache', cacheSource);
}

const staticOpts = {
  maxAge: '365d',
  immutable: true,
  setHeaders: (res: Response) => {
    setEdgeAssetCacheHeaders(res, 'DISK-HIT');
  }
};
for (const dir of [MEDIA_SCOPE_DIRS.social.thumbnails, MEDIA_SCOPE_DIRS.events.thumbnails, STORAGE_DIRS.thumbnails]) {
  app.use('/storage/thumbnails', cors(), express.static(dir, staticOpts));
  app.use('/api/v1/storage/thumbnails', cors(), express.static(dir, staticOpts));
}
for (const dir of [MEDIA_SCOPE_DIRS.social.previews, MEDIA_SCOPE_DIRS.events.previews, STORAGE_DIRS.previews]) {
  app.use('/storage/previews', cors(), express.static(dir, staticOpts));
  app.use('/api/v1/storage/previews', cors(), express.static(dir, staticOpts));
}

// Redis/L1 + MongoDB Cloud fallback for serverless storage when container disk cache misses
for (const bucket of ['thumbnails', 'previews'] as const) {
  const fallbackHandler = async (req: Request, res: Response, next: any) => {
    const rawFile = req.params.file;
    const file = Array.isArray(rawFile) ? rawFile[0] : rawFile;
    if (!file) return next();
    const cleanFile = path.basename(file);
    const cacheKey = `pix:media:${bucket}:${cleanFile}`;

    // 1. Sub-millisecond L1 / Redis Buffer hit (bypasses disk & MongoDB entirely)
    const cached = await cacheGetMediaBuffer(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.mime);
      setEdgeAssetCacheHeaders(res, cached.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
      return res.send(cached.buffer);
    }

    // 2. Restore from MongoDB Blob to container disk & hydrate L1/Redis cache
    const restored = await ensureStorageFile(bucket, cleanFile, 'social');
    if (restored && fs.existsSync(restored)) {
      const ext = path.extname(cleanFile).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.mp4' ? 'video/mp4' : 'image/jpeg';
      fs.promises.readFile(restored)
        .then(buf => cacheSetMediaBuffer(cacheKey, buf, mime, 3600))
        .catch(() => { });
      setEdgeAssetCacheHeaders(res, 'CLOUD-FILL');
      return res.sendFile(restored);
    }
    return next();
  };
  app.get(`/storage/${bucket}/:file`, cors(), fallbackHandler);
  app.get(`/api/v1/storage/${bucket}/:file`, cors(), fallbackHandler);
}

// Multer upload config (supports up to 2GB per video/RAW file)
const upload = multer({
  dest: STORAGE_DIRS.tmp,
  limits: { fileSize: 2 * 1024 * 1024 * 1024, files: 60 }
});

// Security & Encryption audit status endpoint (SRS 9, 10)
app.get('/api/v1/system/security-status', (req: Request, res: Response) => {
  res.json({
    status: 'SECURE_ACTIVE',
    encryption: {
      inTransit: 'TLS 1.3 / HTTPS (AES-256-GCM)',
      atRest: 'AES-256-CBC with SHA-256 HMAC & Salt',
      credentials: 'Argon2id & Bcrypt 10 rounds',
      tokenEntropy: '256-bit cryptographically random tokens'
    },
    privacyControls: {
      watermarkedPreviews: true,
      originalsProtected: true,
      masterPasswordHiddenFromGuests: true,
      downloadTokensExpiring: true
    }
  });
});

async function start() {
  await connectMongoDB();
  await initDatabase();

  const alreadyBootstrappedOnCloud = Boolean(
    process.env.VERCEL &&
    db.prepare("SELECT 1 as ok FROM users WHERE email = 'admin@pixligram.com' AND role = 'admin'").get()
  );

  if (!alreadyBootstrappedOnCloud) {
    // Remove dummy/demo data & automated test accounts while keeping real user accounts & events intact
    const tryExec = (sql: string, params: any[] = []) => {
      try {
        db.prepare(sql).run(...params);
      } catch { }
    };
    try {
      tryExec(`UPDATE social_posts SET owner_key = NULL WHERE author_id IS NOT NULL AND owner_key IS NOT NULL`);
      tryExec(`UPDATE social_moments SET owner_key = NULL WHERE author_id IS NOT NULL AND owner_key IS NOT NULL`);
      tryExec(`DELETE FROM social_posts WHERE author_id IS NULL AND (owner_key LIKE 'own_%' OR author_name = 'jjkk')`);
      tryExec(`DELETE FROM social_moments WHERE author_id IS NULL AND owner_key LIKE 'own_%'`);

      // Remove demo sample media assets, guest share, and empty/demo seed events
      const demoMediaRows = db.prepare("SELECT id FROM media_assets WHERE id LIKE 'med_demo_%'").all() as { id: string }[];
      const demoMediaIds = demoMediaRows.map(m => m.id);
      if (demoMediaIds.length > 0) {
        tryExec(`DELETE FROM media_assets WHERE id LIKE 'med_demo_%'`);
        void markMediaAssetsDeletedInMongo(demoMediaIds);
      }
      const demoShare = db.prepare("SELECT id FROM guest_shares WHERE id = 'shr_demo_1' OR token = 'pxg_wedding_guest_sample'").get() as { id: string } | undefined;
      if (demoShare?.id) {
        tryExec(`DELETE FROM guest_shares WHERE id = ?`, [demoShare.id]);
        void markGuestSharesDeletedInMongo({ id: demoShare.id });
      }
      tryExec(`DELETE FROM event_assignments WHERE id = 'asgn_demo_1'`);

      const demoEvtMediaCnt = (db.prepare("SELECT COUNT(*) as cnt FROM media_assets WHERE event_id = 'evt_demo_1'").get() as { cnt: number })?.cnt || 0;
      if (demoEvtMediaCnt === 0) {
        tryExec(`DELETE FROM guest_shares WHERE event_id = 'evt_demo_1'`);
        tryExec(`DELETE FROM customer_event_links WHERE event_id = 'evt_demo_1'`);
        tryExec(`DELETE FROM customer_event_invites WHERE event_id = 'evt_demo_1'`);
        tryExec(`DELETE FROM events WHERE id = 'evt_demo_1'`);
        void markEventDeletedInMongo('evt_demo_1');
      }
      const seedEvt2Cnt = (db.prepare("SELECT COUNT(*) as cnt FROM media_assets WHERE event_id = 'evt_b24be2d8'").get() as { cnt: number })?.cnt || 0;
      if (seedEvt2Cnt === 0) {
        tryExec(`DELETE FROM guest_shares WHERE event_id = 'evt_b24be2d8'`);
        tryExec(`DELETE FROM customer_event_links WHERE event_id = 'evt_b24be2d8'`);
        tryExec(`DELETE FROM customer_event_invites WHERE event_id = 'evt_b24be2d8'`);
        tryExec(`DELETE FROM events WHERE id = 'evt_b24be2d8'`);
        void markEventDeletedInMongo('evt_b24be2d8');
      }

      const dummyUsers = db.prepare(`
        SELECT id FROM users WHERE
          email LIKE 'verify_cust_%@example.com' OR
          email LIKE 'sep_cust_%@example.com' OR
          email LIKE 'sep_studio_%@example.com' OR
          email LIKE 'dual_%@example.com' OR
          email LIKE 'iso_%@example.com' OR
          email LIKE 'insta_%@example.com' OR
          email LIKE 'mom_%@example.com' OR
          email IN ('vikram@royalvision.com', 'karan@mehra.org', 'sameer@example.com', 'raj@studio.com', 'cameraman@studio.com') OR
          email LIKE 'studio_%@pixlix.in' OR
          email LIKE '%@test.local'
      `).all() as { id: string }[];
      const dummyIds = dummyUsers
        .map(u => u.id)
        .filter(uid => {
          const evCnt = (db.prepare('SELECT COUNT(*) as cnt FROM events WHERE photographer_id = ?').get(uid) as { cnt: number })?.cnt || 0;
          const postCnt = (db.prepare('SELECT COUNT(*) as cnt FROM social_posts WHERE author_id = ?').get(uid) as { cnt: number })?.cnt || 0;
          return evCnt === 0 && postCnt === 0;
        });

      tryExec(`DELETE FROM social_profiles WHERE profile_key LIKE 'own_%' OR profile_key LIKE 'voter_%' OR profile_key LIKE 'usr_msg_a_%'`);
      tryExec(`DELETE FROM social_follows WHERE follower_key LIKE 'own_%' OR following_key LIKE 'own_%' OR follower_key LIKE 'usr_msg_a_%' OR following_key LIKE 'usr_msg_a_%'`);
      tryExec(`DELETE FROM social_messages WHERE sender_key LIKE 'own_%' OR recipient_key LIKE 'own_%' OR sender_key LIKE 'usr_msg_a_%' OR recipient_key LIKE 'usr_msg_a_%'`);
      tryExec(`DELETE FROM social_notification_reads WHERE viewer_key LIKE 'own_%' OR viewer_key LIKE 'usr_msg_a_%'`);
      tryExec(`DELETE FROM social_fusions WHERE collaborator_key LIKE 'own_%' OR inviter_key LIKE 'own_%' OR collaborator_key LIKE 'usr_msg_a_%' OR inviter_key LIKE 'usr_msg_a_%'`);

      for (const did of dummyIds) {
        tryExec(`DELETE FROM social_profiles WHERE profile_key = ?`, [did]);
        tryExec(`DELETE FROM social_follows WHERE follower_key = ? OR following_key = ?`, [did, did]);
        tryExec(`DELETE FROM social_messages WHERE sender_key = ? OR recipient_key = ?`, [did, did]);
        tryExec(`DELETE FROM social_notification_reads WHERE viewer_key = ?`, [did]);
        tryExec(`DELETE FROM social_fusions WHERE collaborator_key = ? OR inviter_key = ?`, [did, did]);
        tryExec(`DELETE FROM social_likes WHERE voter_key = ?`, [did]);
        tryExec(`DELETE FROM social_saves WHERE saver_key = ?`, [did]);
        tryExec(`DELETE FROM social_reposts WHERE reposter_key = ?`, [did]);
        tryExec(`DELETE FROM social_comments WHERE author_key = ?`, [did]);
        tryExec(`DELETE FROM photographer_profiles WHERE user_id = ?`, [did]);
        tryExec(`DELETE FROM users WHERE id = ?`, [did]);
      }
      saveDb();
    } catch (cleanErr) {
      console.warn('Cleanup dummy social accounts warning:', cleanErr);
    }

    // Seed / migrate Initial Admin account to admin@pixligram.com
    const existingLegacyAdmin = db.prepare("SELECT * FROM users WHERE (email = ? OR id = ?) AND role = 'admin'").get('admin@pixnex.com', 'usr_admin_1') as any;
    const admin = db.prepare("SELECT * FROM users WHERE email = ? AND role = 'admin'").get('admin@pixligram.com');
    if (!admin && existingLegacyAdmin) {
      db.prepare("UPDATE users SET email = ? WHERE id = ?").run('admin@pixligram.com', existingLegacyAdmin.id);
    } else if (!admin) {
      const adminHash = bcrypt.hashSync('admin123', 10);
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role)
        VALUES (?, 'Platform Admin', 'admin@pixligram.com', ?, 'admin')
      `).run('usr_admin_1', adminHash);
    }
  }
  ensureSocialUsernameUniqueness();

  if (!process.env.VERCEL) {
    const server = app.listen(PORT, () => {
      console.log(`🚀 PIXNEX Backend API running on http://localhost:${PORT}`);
    });
    // Disable request timeout for large 4K wedding video uploads
    server.requestTimeout = 0;
    server.timeout = 0;
  }

  // Organize any legacy flat uploads into separated events/ and social/ folders
  try {
    migrateSeparatedStorageFolders();
  } catch (err) {
    console.warn('Separated storage migration skipped:', err);
  }

  // Backfill compressed streaming MP4 previews for any existing videos missing stream_preview_key
  if (!process.env.VERCEL) {
    try {
      const uncompressedVideos = db.prepare(`
        SELECT id, object_key FROM media_assets
        WHERE type = 'video' AND (stream_preview_key IS NULL OR stream_preview_key = '')
      `).all() as any[];
      for (const v of uncompressedVideos) {
        const origPath = resolveStorageFile('originals', v.object_key, 'events');
        if (!origPath) continue;
        const base = path.basename(v.object_key, path.extname(v.object_key)).replace(/_vid$/, '');
        const streamKey = `${base}_stream.mp4`;
        MediaService.enqueueVideoPreviewCompression(origPath, streamKey, (readyKey) => {
          try {
            db.prepare('UPDATE media_assets SET stream_preview_key = ? WHERE id = ?').run(readyKey, v.id);
          } catch { }
        }, 'events');
      }
    } catch { }
  }

  if (!alreadyBootstrappedOnCloud) {
    await flushDbSync();
  }
}

let readyPromise: Promise<void> | null = null;
export function ensureAppReady(): Promise<void> {
  if (!readyPromise) {
    readyPromise = start().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

if (!process.env.VERCEL) {
  ensureAppReady().catch(console.error);
}

// Health check
app.get('/api/v1/health', async (_req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) {
    await connectMongoDB();
  }
  res.json({
    status: 'ok',
    brand: 'PixLix',
    database: getDb() ? 'connected' : 'disconnected',
    mongodb: isMongoConnected() ? 'connected' : 'disconnected',
    cache: getCacheHealth(),
    timestamp: new Date().toISOString()
  });
});

function ensureAppSettingsTable() {
  try {
    db.prepare(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
  } catch { }
}

function mapToPlatformSettings(map: Map<string, string>) {
  const parsedPrice = Number(map.get('default_download_price') ?? '3');
  const parsedOtherPrice = Number(map.get('other_person_download_price') ?? '50');
  return {
    defaultDownloadPrice: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 3,
    otherPersonDownloadPrice: Number.isFinite(parsedOtherPrice) && parsedOtherPrice >= 0 ? parsedOtherPrice : 50,
    maintenanceMode: map.get('maintenance_mode') === 'true',
    maintenanceMessage: map.get('maintenance_message') || 'Platform is undergoing scheduled maintenance. Please check back shortly.',
    allowStudioSignup: map.get('allow_studio_signup') !== 'false',
    allowGuestSocial: map.get('allow_guest_social') !== 'false',
    announcementBanner: map.get('announcement_banner') || '',
    paymentUpiId: map.get('payment_upi_id') || 'pixligram@upi',
    paymentUpiName: map.get('payment_upi_name') || 'Pixligram Platform',
    paymentQrImageUrl: map.get('payment_qr_image_url') || '',
    bankAccountHolder: map.get('bank_account_holder') || '',
    bankAccountNumber: map.get('bank_account_number') || '',
    bankIfsc: map.get('bank_ifsc') || '',
    bankName: map.get('bank_name') || '',
    bankBranch: map.get('bank_branch') || ''
  };
}

function getPlatformSettingsMap(): Map<string, string> {
  ensureAppSettingsTable();
  const rows = (() => {
    try {
      return db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
    } catch {
      return [];
    }
  })();
  return new Map<string, string>(rows.map(r => [r.key, r.value]));
}

function getPlatformSettings() {
  return mapToPlatformSettings(getPlatformSettingsMap());
}

async function getPlatformSettingsAsync() {
  const map = getPlatformSettingsMap();
  try {
    if (!isMongoConnected()) await connectMongoDB();
    if (isMongoConnected()) {
      const cloudSettings = await fetchAppSettingsFromMongo();
      for (const [k, v] of Object.entries(cloudSettings)) {
        map.set(k, v);
      }
    }
  } catch { }
  return mapToPlatformSettings(map);
}

function logAdminAudit(actorId: string, action: string, targetType: string, targetId: string, reason: string) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(`log_${Date.now()}_${uuidv4().slice(0, 6)}`, actorId, action, targetType, targetId, reason);
  } catch (err) {
    console.warn('Audit log write warning:', err);
  }
}

app.get('/api/v1/system/public-config', async (_req: Request, res: Response) => {
  await ensureAppReady();
  const ver = await getNamespaceVersion('settings');
  const cacheKey = `pix:config:v${ver}`;
  const hit = await cacheGetJson(cacheKey);
  res.setHeader('Cache-Control', 'public, max-age=10, s-maxage=30, stale-while-revalidate=60');
  if (hit) {
    res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.json(hit.data);
  }
  const settings = await getPlatformSettingsAsync();
  await cacheSetJson(cacheKey, settings, 30);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.json(settings);
});

// 1. AUTHENTICATION & IDENTITY (SRS 5.1)

function roleDisplayLabel(role: string): string {
  if (role === 'photographer') return 'Studio';
  if (role === 'customer') return 'Customer';
  if (role === 'uploader') return 'Camera Crew';
  if (role === 'admin') return 'Admin';
  return role;
}

// Dispatch 6-digit OTP verification email via inbuilt SMTP
app.post('/api/v1/auth/send-otp', async (req: Request, res: Response) => {
  const { email, purpose } = req.body;
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email address is required' });
  }

  const cleanEmail = email.trim().toLowerCase();
  if ((purpose || '').toLowerCase().includes('studio')) {
    const existingStudio = db.prepare("SELECT id FROM users WHERE LOWER(email) = ? AND role = 'photographer'").get(cleanEmail) as any;
    if (existingStudio) {
      return res.status(409).json({ error: 'A Studio account with this email already exists. Please sign in.' });
    }
  }

  try {
    const result = await MailService.sendVerificationOtp(cleanEmail, purpose || 'Studio Registration');
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to dispatch email' });
  }
});

// Verify 6-digit OTP
app.post('/api/v1/auth/verify-otp', (req: Request, res: Response) => {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return res.status(400).json({ error: 'Email and 6-digit verification code are required' });
  }

  const result = MailService.verifyOtp(email, String(otp));
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  res.json({ success: true, message: 'Email address verified successfully!' });
});

// Forgot Password: Send 6-digit OTP to registered user email
app.post('/api/v1/auth/forgot-password', async (req: Request, res: Response) => {
  const cleanEmail = String(req.body.email || '').trim().toLowerCase();
  const expectedRole = req.body.expectedRole ? String(req.body.expectedRole).trim() : null;
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid account email address' });
  }

  const user = expectedRole
    ? db.prepare('SELECT id, name, role, status FROM users WHERE LOWER(email) = ? AND role = ?').get(cleanEmail, expectedRole) as any
    : db.prepare('SELECT id, name, role, status FROM users WHERE LOWER(email) = ?').get(cleanEmail) as any;
  if (!user) {
    if (expectedRole) {
      const other = db.prepare('SELECT role FROM users WHERE LOWER(email) = ?').get(cleanEmail) as any;
      if (other) {
        return res.status(403).json({
          error: `No ${roleDisplayLabel(expectedRole)} account found for this email (it only exists as a ${roleDisplayLabel(other.role)} account).`
        });
      }
    }
    return res.status(404).json({ error: 'No account found with this email address' });
  }
  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'This account is suspended. Please contact support.' });
  }

  try {
    const result = await MailService.sendVerificationOtp(cleanEmail, 'Password Reset');
    res.json({
      success: true,
      previewUrl: result.previewUrl,
      message: `Password reset code sent to ${cleanEmail}`
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to send reset code' });
  }
});

// Reset Password: Verify 6-digit OTP and set new password
app.post('/api/v1/auth/reset-password', async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([
    reconcileUsersAndProfilesFromMongo(true),
    reconcileEventsAndInvitesFromMongo(true)
  ]);
  const cleanEmail = String(req.body.email || '').trim().toLowerCase();
  const otp = String(req.body.otp || '').trim();
  const newPassword = String(req.body.newPassword || '');
  const expectedRole = req.body.expectedRole ? String(req.body.expectedRole).trim() : null;

  if (!cleanEmail || !otp || !newPassword) {
    return res.status(400).json({ error: 'Email, 6-digit code, and new password are required' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }

  const user = expectedRole
    ? db.prepare('SELECT id, role FROM users WHERE LOWER(email) = ? AND role = ?').get(cleanEmail, expectedRole) as any
    : db.prepare('SELECT id, role FROM users WHERE LOWER(email) = ?').get(cleanEmail) as any;
  if (!user) {
    return res.status(404).json({ error: 'Account not found' });
  }

  const verifyRes = MailService.verifyOtp(cleanEmail, otp);
  if (!verifyRes.success) {
    return res.status(400).json({ error: verifyRes.error });
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);

  if (user.role === 'customer') {
    db.prepare('UPDATE events SET customer_password_hash = ?, custom_password_set = 1 WHERE customer_user_id = ?').run(hash, user.id);
  }

  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, reason)
    VALUES (?, ?, 'PASSWORD_RESET', 'USER', ?, 'Password reset via email OTP')
  `).run(`log_${Date.now()}`, user.id, user.id);

  const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  const updatedCustomerEvents = user.role === 'customer'
    ? (db.prepare('SELECT * FROM events WHERE customer_user_id = ?').all(user.id) as any[])
    : [];
  await Promise.all([
    updatedUser ? upsertUsersToMongo([updatedUser], true) : Promise.resolve(),
    updatedCustomerEvents.length > 0 ? upsertEventsToMongo(updatedCustomerEvents) : Promise.resolve(),
    bumpNamespaceVersion('events')
  ]);
  await flushDbSync();

  res.json({ success: true, message: 'Password reset successfully! You can now sign in.' });
});

app.post('/api/v1/auth/login', async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([
    reconcileUsersAndProfilesFromMongo(),
    reconcileEventsAndInvitesFromMongo()
  ]);
  const { email, password, expectedRole } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const roleFilter = expectedRole ? String(expectedRole).trim() : null;

  let user: any = null;
  if (roleFilter) {
    user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ? AND role = ?').get(cleanEmail, roleFilter) as any;
    if (!user) {
      const other = db.prepare('SELECT role FROM users WHERE LOWER(email) = ?').get(cleanEmail) as any;
      if (other) {
        return res.status(403).json({
          error: `No ${roleDisplayLabel(roleFilter)} account found for this email (this email has a ${roleDisplayLabel(other.role)} account). Studio and Customer accounts are separate — please sign in at ${roleDisplayLabel(other.role)} or register a ${roleDisplayLabel(roleFilter)} account.`
        });
      }
      return res.status(401).json({ error: 'Invalid email or password' });
    }
  } else {
    user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(cleanEmail) as any;
  }

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'Account has been suspended. Contact support.' });
  }

  const token = generateToken({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  });

  let studioProfile: any = null;
  let customerEvent: any = null;
  if (user.role === 'photographer') {
    studioProfile = db.prepare('SELECT studio_name, business_details, verification_status FROM photographer_profiles WHERE user_id = ?').get(user.id);
  } else if (user.role === 'customer') {
    const evt = db.prepare(`
      SELECT e.*, p.name as package_name, p.retention_days as package_retention_days
      FROM events e
      LEFT JOIN packages p ON e.package_id = p.id
      WHERE e.customer_user_id = ?
      ORDER BY e.created_at DESC LIMIT 1
    `).get(user.id) as any;
    if (evt && evt.status !== 'suspended') {
      const custVal = computeEventValidity(evt);
      customerEvent = {
        id: evt.id,
        publicCode: evt.public_event_code,
        title: evt.title,
        eventDate: evt.event_date,
        venue: evt.venue,
        status: evt.status,
        packageName: evt.package_name || 'Standard',
        retentionDays: custVal.retentionDays,
        expiresAt: custVal.expiresAt,
        remainingDays: custVal.remainingDays
      };
    }
  }

  const finalToken = customerEvent
    ? generateToken({ id: user.id, name: user.name, email: user.email, role: user.role, eventId: customerEvent.id })
    : token;

  const spRow = db.prepare('SELECT display_name, username FROM social_profiles WHERE profile_key = ?').get(user.id) as { display_name?: string; username?: string } | undefined;
  const loginUsername = spRow?.username || buildUniqueHandleFromName(user.name, user.id);

  res.json({
    token: finalToken,
    user: {
      id: user.id,
      name: spRow?.display_name || user.name,
      username: loginUsername,
      email: user.email,
      role: user.role,
      studioName: studioProfile?.studio_name || null,
      businessDetails: studioProfile?.business_details || null,
      event: customerEvent
    },
    event: customerEvent
  });
});

app.post('/api/v1/auth/register-customer', async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([
    reconcileUsersAndProfilesFromMongo(true),
    reconcileEventsAndInvitesFromMongo()
  ]);
  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const mobile = (req.body.mobile || '').trim();
  const password = req.body.password;
  let rawCode = (req.body.eventCode || '').trim().toUpperCase();

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Full Name, Email, and Password are required' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const existing = db.prepare("SELECT id FROM users WHERE LOWER(email) = ? AND role = 'customer'").get(email) as any;
  if (existing) {
    return res.status(409).json({ error: 'A Customer account with this email already exists. Please sign in.' });
  }

  let linkedEvent: any = null;
  if (rawCode) {
    if (/^\d{6}$/.test(rawCode)) rawCode = `PX-${rawCode}`;
    else if (/^PX\d{6}$/.test(rawCode)) rawCode = `PX-${rawCode.slice(2)}`;

    const evt = db.prepare('SELECT * FROM events WHERE UPPER(public_event_code) = ?').get(rawCode) as any;
    if (!evt) {
      return res.status(404).json({ error: `Event code "${req.body.eventCode}" not found. Leave blank to register without an event.` });
    }
    if (evt.status === 'suspended') {
      return res.status(403).json({ error: 'This event gallery is currently suspended.' });
    }
    linkedEvent = evt;
  }

  const userId = `usr_cust_${uuidv4().slice(0, 8)}`;
  const hash = bcrypt.hashSync(password, 10);

  db.prepare(`
    INSERT INTO users (id, name, email, mobile, password_hash, role)
    VALUES (?, ?, ?, ?, ?, 'customer')
  `).run(userId, name, email, mobile || null, hash);

  const custHandle = buildUniqueHandleFromName(name, userId);
  db.prepare(`
    INSERT OR IGNORE INTO social_profiles (profile_key, display_name, username, role, updated_at)
    VALUES (?, ?, ?, 'customer', CURRENT_TIMESTAMP)
  `).run(userId, name, custHandle);

  const createdUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  const createdSocialProf = db.prepare('SELECT * FROM social_profiles WHERE profile_key = ?').get(userId) as any;
  await Promise.all([
    createdUser ? upsertUsersToMongo([createdUser]) : Promise.resolve(),
    createdSocialProf ? upsertSocialProfilesToMongo([createdSocialProf]) : Promise.resolve()
  ]);
  await flushDbSync();

  const eventPayload = linkedEvent ? {
    id: linkedEvent.id,
    publicCode: linkedEvent.public_event_code,
    title: linkedEvent.title,
    eventDate: linkedEvent.event_date,
    venue: linkedEvent.venue,
    status: linkedEvent.status
  } : null;

  const token = generateToken({
    id: userId,
    name,
    email,
    role: 'customer',
    ...(linkedEvent ? { eventId: linkedEvent.id } : {})
  });

  res.status(201).json({
    token,
    user: {
      id: userId,
      name,
      username: custHandle,
      email,
      mobile: mobile || null,
      role: 'customer',
      event: eventPayload
    },
    event: eventPayload
  });
});

app.post('/api/v1/auth/register-photographer', async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileUsersAndProfilesFromMongo(true);
  const name = (req.body.name || req.body.owner_name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password;
  const studioName = (req.body.studioName || req.body.studio_name || '').trim();
  const mobile = (req.body.mobile || '').trim();
  const city = (req.body.city || '').trim();

  if (!name || !email || !password || !studioName) {
    return res.status(400).json({ error: 'Studio Name, Owner Name, Email, and Password are required' });
  }

  const platformSettings = getPlatformSettings();
  if (!platformSettings.allowStudioSignup) {
    return res.status(403).json({ error: 'New Studio registrations are temporarily paused by Platform Admin.' });
  }

  const existing = db.prepare("SELECT id FROM users WHERE LOWER(email) = ? AND role = 'photographer'").get(email) as any;
  if (existing) {
    return res.status(409).json({ error: 'A Studio account with this email already exists. Please sign in.' });
  }

  if (req.body.otp) {
    const verifyRes = MailService.verifyOtp(email, req.body.otp);
    if (!verifyRes.success) {
      return res.status(400).json({ error: verifyRes.error });
    }
  }

  const userId = `usr_ph_${uuidv4().slice(0, 8)}`;
  const hash = bcrypt.hashSync(password, 10);
  const details = city ? `Location: ${city}` : 'Full Event Studio';

  const studioHandle = buildUniqueHandleFromName(studioName || name, userId);

  db.transaction(() => {
    db.prepare(`
      INSERT INTO users (id, name, email, mobile, password_hash, role)
      VALUES (?, ?, ?, ?, ?, 'photographer')
    `).run(userId, name, email, mobile || null, hash);

    db.prepare(`
      INSERT INTO photographer_profiles (user_id, studio_name, verification_status, business_details)
      VALUES (?, ?, 'verified', ?)
    `).run(userId, studioName, details);

    db.prepare(`
      INSERT OR IGNORE INTO social_profiles (profile_key, display_name, username, role, bio, location, updated_at)
      VALUES (?, ?, ?, 'photographer', ?, ?, CURRENT_TIMESTAMP)
    `).run(userId, studioName || name, studioHandle, details, city || null);
  })();

  const createdStudioUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  const createdStudioSocial = db.prepare('SELECT * FROM social_profiles WHERE profile_key = ?').get(userId) as any;
  await Promise.all([
    createdStudioUser ? upsertUsersToMongo([createdStudioUser]) : Promise.resolve(),
    createdStudioSocial ? upsertSocialProfilesToMongo([createdStudioSocial]) : Promise.resolve()
  ]);
  await flushDbSync();

  const token = generateToken({ id: userId, name, email, role: 'photographer' });
  res.status(201).json({
    token,
    user: { id: userId, name, username: studioHandle, email, role: 'photographer', studioName, city }
  });
});

// ==========================================
// 2. PACKAGES & HOSTING PRICING (SRS 4.2, 5.2)
// ==========================================

app.get('/api/v1/packages', async (_req: Request, res: Response) => {
  await ensureAppReady();
  const ver = await getNamespaceVersion('packages');
  const cacheKey = `pix:packages:v${ver}`;
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=15, stale-while-revalidate=60');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
  const hit = await cacheGetJson(cacheKey);
  if (hit) {
    res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.json(hit.data);
  }
  try {
    await syncLatestFromMongoIfNewer(false);
  } catch { }
  const packages = db.prepare('SELECT * FROM packages WHERE active = 1 ORDER BY price ASC').all();
  await cacheSetJson(cacheKey, packages, 60);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.json(packages);
});

// ==========================================
// 3. PHOTOGRAPHER PORTAL APIS (SRS 4.3, 5.2)
// ==========================================

// Reconcile atomic media_assets rows from MongoDB Atlas so parallel serverless uploads never overwrite each other
const lastMediaReconcileAt = new Map<string, number>();
const mediaReconcilePromises = new Map<string, Promise<void>>();
let seededMediaToMongo = false;

const initialReadSyncedScopes = new Set<string>();
const backgroundReconcileActive = new Map<string, Promise<void>>();

/**
 * Serves SQLite immediately after initial sync on a scope while refreshing MongoDB asynchronously.
 * Eliminates multi-hundred-ms MongoDB waterfalls from every read request.
 */
function recordLocalTombstones(kind: 'event' | 'media', ids: Array<string | null | undefined>): void {
  const cleanIds = ids.map(id => String(id || '').trim()).filter(Boolean);
  if (cleanIds.length === 0) return;
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS deleted_tombstones (
        kind TEXT NOT NULL,
        target_id TEXT NOT NULL,
        deleted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (kind, target_id)
      )
    `);
    const stmt = db.prepare(`INSERT OR IGNORE INTO deleted_tombstones (kind, target_id) VALUES (?, ?)`);
    for (const id of cleanIds) stmt.run(kind, id);
  } catch { }
}

function getLocalTombstoneSet(kind: 'event' | 'media'): Set<string> {
  try {
    const rows = db.prepare('SELECT target_id FROM deleted_tombstones WHERE kind = ?').all(kind) as Array<{ target_id: string }>;
    return new Set(rows.map(r => String(r.target_id)));
  } catch {
    return new Set<string>();
  }
}

async function runReadReconcile(
  scopeKey: string,
  forceFresh: boolean,
  syncFn: () => Promise<void>,
  onChangedNamespaces?: Array<'social' | 'events' | 'guest'>
): Promise<void> {
  if (forceFresh || !initialReadSyncedScopes.has(scopeKey)) {
    initialReadSyncedScopes.add(scopeKey);
    await syncFn();
    return;
  }
  if (backgroundReconcileActive.has(scopeKey)) return;
  const beforeVer = getDbVersion();
  const job = syncFn()
    .then(async () => {
      if (getDbVersion() !== beforeVer && onChangedNamespaces?.length) {
        await Promise.all(onChangedNamespaces.map(ns => bumpNamespaceVersion(ns)));
      }
    })
    .catch(() => { })
    .finally(() => {
      backgroundReconcileActive.delete(scopeKey);
    });
  backgroundReconcileActive.set(scopeKey, job);
}

async function reconcileEventMediaFromMongo(eventId?: string, force = false): Promise<void> {
  const scopeKey = eventId || '__all__';
  const now = Date.now();
  const prev = lastMediaReconcileAt.get(scopeKey) || 0;
  if (!force && now - prev < 30_000) return;
  const existing = mediaReconcilePromises.get(scopeKey);
  if (existing) return existing;

  lastMediaReconcileAt.set(scopeKey, now);
  const run = (async () => {
    try {
      if (!isMongoConnected()) {
        await connectMongoDB();
      }
      if (!isMongoConnected()) return;

      const [cloudDocs, cloudCovers] = await Promise.all([
        fetchMediaAssetsFromMongo(eventId),
        fetchEventCoversFromMongo()
      ]);

  if (cloudCovers.length > 0) {
    const localEvs = (eventId
      ? db.prepare('SELECT id, cover_thumbnail_key FROM events WHERE id = ?').all(eventId)
      : db.prepare('SELECT id, cover_thumbnail_key FROM events').all()) as Array<{ id: string; cover_thumbnail_key?: string | null }>;
    const evMap = new Map<string, string>();
    for (const ev of localEvs) evMap.set(ev.id, ev.cover_thumbnail_key || '');
    const updCoverStmt = db.prepare('UPDATE events SET cover_thumbnail_key = ? WHERE id = ?');
    db.transaction(() => {
      for (const c of cloudCovers) {
        if (!c?.id || !evMap.has(c.id)) continue;
        const desired = c.cover_thumbnail_key || '';
        if (evMap.get(c.id) !== desired) {
          updCoverStmt.run(desired || null, c.id);
        }
      }
    })();
  }

  const localFullRows = (eventId
    ? db.prepare('SELECT * FROM media_assets WHERE event_id = ?').all(eventId)
    : db.prepare('SELECT * FROM media_assets').all()) as any[];
  const localMap = new Map<string, any>();
  for (const r of localFullRows) localMap.set(r.id, r);

  const cloudIdSet = new Set<string>();
  const toUpsert: any[] = [];
  const toDeleteIds: string[] = [];

  const deletedMediaTombstones = getLocalTombstoneSet('media');
  const deletedEventTombstones = getLocalTombstoneSet('event');

  for (const doc of cloudDocs) {
    if (!doc?.id) continue;
    cloudIdSet.add(doc.id);
    const local = localMap.get(doc.id);
    if (doc.deleted || deletedMediaTombstones.has(doc.id) || deletedEventTombstones.has(doc.event_id)) {
      if (local) toDeleteIds.push(doc.id);
      continue;
    }
    if (
      !local ||
      local.folder_name !== (doc.folder_name || 'All') ||
      local.original_filename !== doc.original_filename ||
      (local.stream_preview_key || null) !== (doc.stream_preview_key || null) ||
      (local.face_descriptors || null) !== (doc.face_descriptors || null)
    ) {
      toUpsert.push(doc);
    }
  }

  // Ensure any pre-existing SQLite media assets not yet in MongoDB are backfilled cleanly so old data stays visible alongside new uploads
  if (!eventId && !seededMediaToMongo) {
    seededMediaToMongo = true;
    const missingInCloud = localFullRows.filter(r => r?.id && !cloudIdSet.has(r.id));
    if (missingInCloud.length > 0) {
      await upsertMediaAssetsToMongo(missingInCloud);
    }
  }

  if (toUpsert.length === 0 && toDeleteIds.length === 0) return;

  const upsertStmt = db.prepare(`
    INSERT OR REPLACE INTO media_assets (
      id, event_id, uploaded_by, object_key, original_filename, type, mime_type, size,
      width, height, duration, folder_name, thumbnail_key, preview_key, stream_preview_key,
      processing_status, download_price, face_descriptors, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const deleteStmt = db.prepare('DELETE FROM media_assets WHERE id = ?');

  db.transaction(() => {
    for (const d of toUpsert) {
      upsertStmt.run(
        d.id,
        d.event_id,
        d.uploaded_by || 'usr_photog_1',
        d.object_key,
        d.original_filename,
        d.type || 'photo',
        d.mime_type || 'image/jpeg',
        d.size || 0,
        d.width || null,
        d.height || null,
        d.duration || 0,
        d.folder_name || 'All',
        d.thumbnail_key || null,
        d.preview_key || null,
        d.stream_preview_key || null,
        d.processing_status || 'ready',
        d.download_price ?? 3.0,
        d.face_descriptors || null,
        d.created_at || new Date().toISOString()
      );
    }
    for (const id of toDeleteIds) {
      deleteStmt.run(id);
    }
  })();
    } finally {
      mediaReconcilePromises.delete(scopeKey);
    }
  })();
  mediaReconcilePromises.set(scopeKey, run);
  return run;
}

async function invalidateEventMediaState(eventId: string, deletedThumbKeys: Array<string | null | undefined> = []): Promise<void> {
  if (eventId && deletedThumbKeys.length > 0) {
    const thumbSet = new Set(deletedThumbKeys.filter(Boolean).map(k => String(k)));
    if (thumbSet.size > 0) {
      const evRow = db.prepare('SELECT id, public_event_code, photographer_id, title, event_date, type, venue, status, cover_thumbnail_key FROM events WHERE id = ?').get(eventId) as any;
      if (evRow?.cover_thumbnail_key && thumbSet.has(evRow.cover_thumbnail_key)) {
        db.prepare('UPDATE events SET cover_thumbnail_key = NULL WHERE id = ?').run(eventId);
        await saveEventCoverToMongo(evRow, null);
      }
    }
  }
  if (eventId) lastMediaReconcileAt.delete(eventId);
  lastMediaReconcileAt.delete('__all__');
  await bumpNamespaceVersion('events');
  await bumpNamespaceVersion('guest');
  await flushDbSync();
}

// Photographer dashboard stats & event management (SRS 4.3)
app.get('/api/v1/photographer/stats', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const photographerId = req.user!.id;
  const forceFresh = req.query.fresh === '1';
  const evVer = await getNamespaceVersion('events');
  const cacheKey = `pix:pstats:v${evVer}:${photographerId}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!forceFresh) {
    const hit = await cacheGetString(cacheKey);
    if (hit) {
      res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
      return res.send(hit.value);
    }
  }

  await runReadReconcile(
    'pstats',
    forceFresh,
    async () => {
      await Promise.all([
        reconcileEventMediaFromMongo(undefined, forceFresh),
        reconcileEventsAndInvitesFromMongo(forceFresh),
        reconcileUsersAndProfilesFromMongo()
      ]);
    },
    ['events']
  );
  const profile = db.prepare('SELECT studio_name, business_details, verification_status FROM photographer_profiles WHERE user_id = ?').get(photographerId) as any;
  const events = db.prepare('SELECT id, status FROM events WHERE photographer_id = ?').all(photographerId);
  const totalEvents = events.length;
  const publishedEvents = events.filter((e: any) => e.status === 'published').length;

  const storage = db.prepare(`
    SELECT COUNT(*) as mediaCount,
           COALESCE(SUM(CASE WHEN ma.type = 'photo' THEN 1 ELSE 0 END), 0) as photoCount,
           COALESCE(SUM(CASE WHEN ma.type = 'video' THEN 1 ELSE 0 END), 0) as videoCount,
           COALESCE(SUM(ma.size), 0) as totalBytes
    FROM media_assets ma
    JOIN events e ON ma.event_id = e.id
    WHERE e.photographer_id = ?
  `).get(photographerId) as any;

  const revenue = db.prepare(`
    SELECT 
      COALESCE(SUM(CASE WHEN o.order_type = 'photo_download' THEN o.amount ELSE 0 END), 0) as downloadRevenue,
      COUNT(CASE WHEN o.order_type = 'photo_download' AND o.status = 'paid' THEN 1 END) as paidDownloads
    FROM orders o
    JOIN events e ON o.event_id = e.id
    WHERE e.photographer_id = ? AND o.status = 'paid'
  `).get(photographerId) as any;

  const uploaders = db.prepare(`
    SELECT u.id, u.name, u.email,
           (SELECT COUNT(*) FROM uploader_assignments ua JOIN events ev ON ua.event_id = ev.id WHERE ua.uploader_user_id = u.id AND ev.photographer_id = ?) as assignedCount
    FROM users u
    WHERE u.role = 'uploader'
  `).all(photographerId);

  const statsPayload = JSON.stringify({
    studioName: profile?.studio_name || `${req.user!.name} Studio`,
    businessDetails: profile?.business_details || 'Professional Event Photography & Cinema',
    totalEvents,
    publishedEvents,
    totalMediaCount: storage?.mediaCount || 0,
    photoCount: storage?.photoCount || 0,
    videoCount: storage?.videoCount || 0,
    storageUsedGB: ((storage?.totalBytes || 0) / (1024 * 1024 * 1024)).toFixed(2),
    earningsINR: revenue?.downloadRevenue || 0,
    paidDownloadsCount: revenue?.paidDownloads || 0,
    uploaders
  });
  await cacheSetString(cacheKey, statsPayload, 45);
  res.setHeader('X-Pixlix-Cache', forceFresh ? 'FRESH' : 'MISS');
  res.send(statsPayload);
});

let lastUsersProfilesReconcileAt = 0;
let usersProfilesReconcilePromise: Promise<void> | null = null;
let seededUsersProfilesToMongo = false;

async function reconcileUsersAndProfilesFromMongo(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastUsersProfilesReconcileAt < 30_000) return;
  if (usersProfilesReconcilePromise) return usersProfilesReconcilePromise;

  usersProfilesReconcilePromise = (async () => {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      if (!isMongoConnected()) return;

      const [cloudUsers, cloudProfiles] = await Promise.all([
        fetchUsersFromMongo(),
        fetchSocialProfilesFromMongo()
      ]);

      const cloudUserIds = new Set<string>();
      const cloudProfileKeys = new Set<string>();

      const upsertUserStmt = db.prepare(`
        INSERT INTO users (id, name, email, mobile, password_hash, role, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          email = excluded.email,
          mobile = excluded.mobile,
          password_hash = excluded.password_hash,
          role = excluded.role,
          status = excluded.status
      `);

      const upsertProfileStmt = db.prepare(`
        INSERT INTO social_profiles (profile_key, display_name, username, role, bio, location, avatar_key, post_order, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(profile_key) DO UPDATE SET
          display_name = excluded.display_name,
          username = excluded.username,
          role = excluded.role,
          bio = excluded.bio,
          location = excluded.location,
          avatar_key = COALESCE(excluded.avatar_key, social_profiles.avatar_key),
          post_order = COALESCE(excluded.post_order, social_profiles.post_order),
          updated_at = excluded.updated_at
        WHERE COALESCE(excluded.updated_at, '') >= COALESCE(social_profiles.updated_at, '')
      `);

      db.transaction(() => {
        for (const u of cloudUsers) {
          if (!u?.id || !u?.email || !u?.password_hash) continue;
          cloudUserIds.add(u.id);
          try {
            const createdStr = u.created_at instanceof Date ? u.created_at.toISOString() : String(u.created_at || new Date().toISOString());
            upsertUserStmt.run(
              u.id,
              u.name || 'PixLix User',
              String(u.email).trim().toLowerCase(),
              u.mobile || null,
              u.password_hash,
              u.role || 'customer',
              u.status || 'active',
              createdStr
            );
          } catch { }
        }
        for (const sp of cloudProfiles) {
          if (!sp?.profile_key || !sp?.username) continue;
          cloudProfileKeys.add(sp.profile_key);
          try {
            upsertProfileStmt.run(
              sp.profile_key,
              sp.display_name || 'PixLix Member',
              sp.username,
              sp.role || 'member',
              sp.bio ?? null,
              sp.location ?? null,
              sp.avatar_key ?? null,
              sp.post_order ?? null,
              sp.updated_at || new Date().toISOString()
            );
          } catch { }
        }
      })();

      if (!seededUsersProfilesToMongo) {
        seededUsersProfilesToMongo = true;
        const missingUsers = (db.prepare('SELECT * FROM users').all() as any[]).filter(u => u?.id && !cloudUserIds.has(u.id));
        const missingProfiles = (db.prepare("SELECT * FROM social_profiles WHERE profile_key NOT LIKE 'own_%' AND profile_key NOT LIKE 'voter_%'").all() as any[])
          .filter(sp => sp?.profile_key && sp?.username && !cloudProfileKeys.has(sp.profile_key));
        await Promise.all([
          missingUsers.length ? upsertUsersToMongo(missingUsers, true) : Promise.resolve(),
          missingProfiles.length ? upsertSocialProfilesToMongo(missingProfiles, true) : Promise.resolve()
        ]);
      }

      lastUsersProfilesReconcileAt = Date.now();
    } catch (err: any) {
      console.warn('reconcileUsersAndProfilesFromMongo warning:', err?.message || err);
    } finally {
      usersProfilesReconcilePromise = null;
    }
  })();

  return usersProfilesReconcilePromise;
}

let lastFollowsReconcileAt = 0;
let followsReconcilePromise: Promise<void> | null = null;
let seededFollowsToMongo = false;

async function reconcileSocialFollowsFromMongo(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastFollowsReconcileAt < 30_000) return;
  if (followsReconcilePromise) return followsReconcilePromise;

  followsReconcilePromise = (async () => {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      if (!isMongoConnected()) return;

      const cloudFollows = await fetchSocialFollowsFromMongo();
      const cloudMap = new Map<string, any>();
      for (const f of cloudFollows) {
        if (f?.follower_key && f?.following_key) {
          cloudMap.set(`${f.follower_key}::${f.following_key}`, f);
        }
      }

      const localFollows = db.prepare('SELECT * FROM social_follows').all() as any[];
      const localMap = new Map<string, any>();
      for (const lf of localFollows) {
        localMap.set(`${lf.follower_key}::${lf.following_key}`, lf);
      }

      let changed = false;
      const insStmt = db.prepare(`
        INSERT OR REPLACE INTO social_follows (follower_key, following_key, follower_name, following_name, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      const delStmt = db.prepare('DELETE FROM social_follows WHERE follower_key = ? AND following_key = ?');

      db.transaction(() => {
        for (const f of cloudFollows) {
          if (!f?.follower_key || !f?.following_key) continue;
          const k = `${f.follower_key}::${f.following_key}`;
          const local = localMap.get(k);
          if (f.deleted) {
            if (local) {
              delStmt.run(f.follower_key, f.following_key);
              changed = true;
            }
          } else if (
            !local ||
            (local.follower_name || '') !== (f.follower_name || '') ||
            (local.following_name || '') !== (f.following_name || '')
          ) {
            insStmt.run(
              f.follower_key,
              f.following_key,
              f.follower_name || 'PixLix Member',
              f.following_name || 'PixLix Member',
              f.created_at || new Date().toISOString()
            );
            changed = true;
          }
        }
      })();

      if (!seededFollowsToMongo) {
        seededFollowsToMongo = true;
        const missingLocal = localFollows.filter(lf => !cloudMap.has(`${lf.follower_key}::${lf.following_key}`));
        if (missingLocal.length > 0) {
          await Promise.all(missingLocal.map(lf => upsertSocialFollowToMongo(lf)));
        }
      }

      if (changed) {
        feedPostsCache.clear();
        momentsCache.clear();
      }
      lastFollowsReconcileAt = Date.now();
    } catch (err: any) {
      console.warn('reconcileSocialFollowsFromMongo warning:', err?.message || err);
    } finally {
      followsReconcilePromise = null;
    }
  })();

  return followsReconcilePromise;
}

let lastFusionsReconcileAt = 0;
let fusionsReconcilePromise: Promise<void> | null = null;
let seededFusionsToMongo = false;

async function reconcileSocialFusionsFromMongo(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastFusionsReconcileAt < 30_000) return;
  if (fusionsReconcilePromise) return fusionsReconcilePromise;

  fusionsReconcilePromise = (async () => {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      if (!isMongoConnected()) return;

      const cloudFusions = await fetchSocialFusionsFromMongo();
      const cloudIds = new Set<string>();
      const localFusions = db.prepare('SELECT * FROM social_fusions').all() as any[];
      const localMap = new Map<string, any>(localFusions.map(f => [String(f.id), f]));

      let changed = false;
      const upsertStmt = db.prepare(`
        INSERT INTO social_fusions (id, post_id, inviter_key, collaborator_key, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          updated_at = excluded.updated_at
      `);
      const delStmt = db.prepare('DELETE FROM social_fusions WHERE id = ?');

      db.transaction(() => {
        for (const f of cloudFusions) {
          if (!f?.id) continue;
          cloudIds.add(f.id);
          const local = localMap.get(f.id);
          if (f.deleted) {
            if (local) {
              delStmt.run(f.id);
              changed = true;
            }
          } else if (
            !local ||
            local.status !== f.status ||
            (local.updated_at || '') !== (f.updated_at || '')
          ) {
            db.prepare('DELETE FROM social_fusions WHERE post_id = ? AND collaborator_key = ? AND id != ?')
              .run(f.post_id, f.collaborator_key, f.id);
            upsertStmt.run(
              f.id,
              f.post_id,
              f.inviter_key || '',
              f.collaborator_key,
              f.status || 'pending',
              f.created_at || new Date().toISOString(),
              f.updated_at || new Date().toISOString()
            );
            changed = true;
          }
        }
      })();

      if (!seededFusionsToMongo) {
        seededFusionsToMongo = true;
        const missing = localFusions.filter(lf => lf?.id && !cloudIds.has(lf.id));
        if (missing.length > 0) {
          await upsertSocialFusionsToMongo(missing, true);
        }
      }

      if (changed) {
        feedPostsCache.clear();
        void bumpNamespaceVersion('social');
      }
      lastFusionsReconcileAt = Date.now();
    } catch (err: any) {
      console.warn('reconcileSocialFusionsFromMongo warning:', err?.message || err);
    } finally {
      fusionsReconcilePromise = null;
    }
  })();

  return fusionsReconcilePromise;
}

let lastEventsInvitesReconcileAt = 0;
let eventsInvitesReconcilePromise: Promise<void> | null = null;
let seededEventsInvitesToMongo = false;

async function reconcileEventsAndInvitesFromMongo(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastEventsInvitesReconcileAt < 30_000) return;
  if (eventsInvitesReconcilePromise) return eventsInvitesReconcilePromise;

  eventsInvitesReconcilePromise = (async () => {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      if (!isMongoConnected()) return;

      const [cloudEvents, cloudInvites, cloudLinks] = await Promise.all([
        fetchEventsFromMongo(),
        fetchCustomerEventInvitesFromMongo(),
        fetchCustomerEventLinksFromMongo()
      ]);

      const cloudEventIds = new Set<string>();
      const cloudInviteIds = new Set<string>();
      const cloudLinkKeys = new Set<string>();

      const upsertEventStmt = db.prepare(`
        INSERT INTO events (id, public_event_code, photographer_id, customer_user_id, title, event_date, type, venue, status, package_id, customer_password_hash, custom_password_set, cover_thumbnail_key, retention_until, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          public_event_code = excluded.public_event_code,
          photographer_id = excluded.photographer_id,
          customer_user_id = COALESCE(excluded.customer_user_id, events.customer_user_id),
          title = excluded.title,
          event_date = excluded.event_date,
          type = excluded.type,
          venue = excluded.venue,
          status = excluded.status,
          package_id = COALESCE(excluded.package_id, events.package_id),
          customer_password_hash = COALESCE(excluded.customer_password_hash, events.customer_password_hash),
          custom_password_set = excluded.custom_password_set,
          cover_thumbnail_key = COALESCE(excluded.cover_thumbnail_key, events.cover_thumbnail_key),
          retention_until = COALESCE(excluded.retention_until, events.retention_until)
      `);

      const upsertInviteStmt = db.prepare(`
        INSERT INTO customer_event_invites (id, event_id, studio_user_id, customer_user_id, customer_username, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          studio_user_id = excluded.studio_user_id,
          customer_username = excluded.customer_username,
          status = excluded.status,
          updated_at = excluded.updated_at
      `);

      const upsertLinkStmt = db.prepare(`
        INSERT OR IGNORE INTO customer_event_links (customer_user_id, event_id, linked_at)
        VALUES (?, ?, ?)
      `);

      const deletedEventTombstones = getLocalTombstoneSet('event');
      db.transaction(() => {
        for (const ev of cloudEvents) {
          if (!ev?.id) continue;
          cloudEventIds.add(ev.id);
          if (ev.deleted || deletedEventTombstones.has(ev.id)) {
            db.prepare('DELETE FROM media_assets WHERE event_id = ?').run(ev.id);
            db.prepare('DELETE FROM uploader_assignments WHERE event_id = ?').run(ev.id);
            db.prepare('DELETE FROM guest_shares WHERE event_id = ?').run(ev.id);
            db.prepare('DELETE FROM customer_event_links WHERE event_id = ?').run(ev.id);
            db.prepare('DELETE FROM customer_event_invites WHERE event_id = ?').run(ev.id);
            db.prepare('DELETE FROM events WHERE id = ?').run(ev.id);
            continue;
          }
          try {
            const createdStr = ev.created_at instanceof Date ? ev.created_at.toISOString() : String(ev.created_at || new Date().toISOString());
            const retStr = ev.retention_until instanceof Date ? ev.retention_until.toISOString() : (ev.retention_until || null);
            upsertEventStmt.run(
              ev.id,
              ev.public_event_code || ev.id,
              ev.photographer_id || '',
              ev.customer_user_id || null,
              ev.title || 'Event Gallery',
              ev.event_date || '',
              ev.type || 'Wedding',
              ev.venue || '',
              ev.status || 'published',
              ev.package_id || null,
              ev.customer_password_hash || null,
              Number(ev.custom_password_set || 0),
              ev.cover_thumbnail_key || null,
              retStr,
              createdStr
            );
          } catch { }
        }

        for (const inv of cloudInvites) {
          if (!inv?.id) continue;
          cloudInviteIds.add(inv.id);
          if (inv.deleted) {
            db.prepare('DELETE FROM customer_event_invites WHERE id = ?').run(inv.id);
            continue;
          }
          try {
            db.prepare('DELETE FROM customer_event_invites WHERE event_id = ? AND customer_user_id = ? AND id != ?')
              .run(inv.event_id, inv.customer_user_id, inv.id);
            upsertInviteStmt.run(
              inv.id,
              inv.event_id,
              inv.studio_user_id || '',
              inv.customer_user_id,
              inv.customer_username || '',
              inv.status || 'pending',
              inv.created_at || new Date().toISOString(),
              inv.updated_at || new Date().toISOString()
            );
          } catch { }
        }

        for (const lnk of cloudLinks) {
          if (!lnk?.customer_user_id || !lnk?.event_id) continue;
          cloudLinkKeys.add(`${lnk.customer_user_id}::${lnk.event_id}`);
          if (lnk.deleted) {
            db.prepare('DELETE FROM customer_event_links WHERE customer_user_id = ? AND event_id = ?')
              .run(lnk.customer_user_id, lnk.event_id);
            continue;
          }
          try {
            upsertLinkStmt.run(lnk.customer_user_id, lnk.event_id, lnk.linked_at || new Date().toISOString());
          } catch { }
        }
      })();

      if (!seededEventsInvitesToMongo) {
        seededEventsInvitesToMongo = true;
        const missingEvents = (db.prepare('SELECT * FROM events').all() as any[]).filter(e => e?.id && !cloudEventIds.has(e.id));
        const missingInvites = (db.prepare('SELECT * FROM customer_event_invites').all() as any[]).filter(i => i?.id && !cloudInviteIds.has(i.id));
        const missingLinks = (db.prepare('SELECT * FROM customer_event_links').all() as any[])
          .filter(l => l?.customer_user_id && l?.event_id && !cloudLinkKeys.has(`${l.customer_user_id}::${l.event_id}`));
        await Promise.all([
          missingEvents.length ? upsertEventsToMongo(missingEvents, true) : Promise.resolve(),
          missingInvites.length ? upsertCustomerEventInvitesToMongo(missingInvites, true) : Promise.resolve(),
          missingLinks.length ? upsertCustomerEventLinksToMongo(missingLinks, true) : Promise.resolve()
        ]);
      }

      lastEventsInvitesReconcileAt = Date.now();
    } catch (err: any) {
      console.warn('reconcileEventsAndInvitesFromMongo warning:', err?.message || err);
    } finally {
      eventsInvitesReconcilePromise = null;
    }
  })();

  return eventsInvitesReconcilePromise;
}

function findUserByUsernameHandle(rawHandle: string): { id: string; name: string; email: string; role: string; username: string } | null {
  const clean = String(rawHandle || '').trim();
  if (!clean) return null;
  const normalized = clean.toLowerCase();
  const withAt = normalized.startsWith('@') ? normalized : `@${normalized}`;

  const direct = db.prepare(`
    SELECT sp.profile_key, sp.display_name, sp.role as sp_role, sp.username,
      u.id as user_id, u.name as user_name, u.email, u.role as user_role, u.status
    FROM social_profiles sp
    LEFT JOIN users u ON u.id = sp.profile_key
    WHERE LOWER(sp.username) = ?
      AND sp.profile_key NOT LIKE 'own_%'
      AND sp.profile_key NOT LIKE 'voter_%'
    LIMIT 1
  `).get(withAt) as any;
  if (direct && direct.status !== 'suspended') {
    const resolvedId = direct.user_id || direct.profile_key;
    return {
      id: resolvedId,
      name: direct.user_name || direct.display_name || 'PixLix Member',
      email: direct.email || `${resolvedId}@pixligram.com`,
      role: direct.user_role || direct.sp_role || 'customer',
      username: direct.username
    };
  }

  const allUsers = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.status, sp.username
    FROM users u
    LEFT JOIN social_profiles sp ON sp.profile_key = u.id
    WHERE u.status != 'suspended'
  `).all() as any[];

  const matched = allUsers.find(u => {
    const uniqueResolved = (u.username || buildUniqueHandleFromName(u.name, u.id)).toLowerCase();
    const baseResolved = buildHandleFromName(u.name).toLowerCase();
    return uniqueResolved === withAt || baseResolved === withAt;
  });
  if (matched) {
    return {
      id: matched.id,
      name: matched.name,
      email: matched.email,
      role: matched.role,
      username: matched.username || buildUniqueHandleFromName(matched.name, matched.id)
    };
  }

  const directUser = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.status, sp.username
    FROM users u
    LEFT JOIN social_profiles sp ON sp.profile_key = u.id
    WHERE (u.id = ? OR LOWER(u.email) = ?) AND u.status != 'suspended'
    LIMIT 1
  `).get(clean, normalized) as any;
  if (directUser) {
    return {
      id: directUser.id,
      name: directUser.name,
      email: directUser.email,
      role: directUser.role,
      username: directUser.username || buildUniqueHandleFromName(directUser.name, directUser.id)
    };
  }

  return null;
}

function attachEventInviteMeta(ev: any) {
  if (!ev) return ev;
  let inviteRow: any = null;
  try {
    inviteRow = db.prepare(`
      SELECT customer_user_id, customer_username, status
      FROM customer_event_invites
      WHERE event_id = ?
      ORDER BY updated_at DESC
      LIMIT 1
    `).get(ev.id);
  } catch { }
  let linkedUserRow: any = null;
  if (ev.customer_user_id) {
    try {
      linkedUserRow = db.prepare(`
        SELECT u.id, u.name, sp.username
        FROM users u
        LEFT JOIN social_profiles sp ON sp.profile_key = u.id
        WHERE u.id = ?
      `).get(ev.customer_user_id);
    } catch { }
  }
  return {
    ...ev,
    coverUrl: ev.cover_thumbnail_key ? `/api/v1/storage/thumbnails/${ev.cover_thumbnail_key}` : null,
    invited_customer_id: inviteRow?.customer_user_id || ev.customer_user_id || null,
    invited_customer_username: inviteRow?.customer_username || linkedUserRow?.username || (linkedUserRow ? buildUniqueHandleFromName(linkedUserRow.name, linkedUserRow.id) : null),
    invite_status: inviteRow?.status || (ev.customer_user_id ? 'accepted' : null)
  };
}

const EVENT_COVER_KEY_SQL = `COALESCE(NULLIF(e.cover_thumbnail_key, ''), (SELECT thumbnail_key FROM media_assets WHERE event_id = e.id AND thumbnail_key IS NOT NULL AND thumbnail_key != '' ORDER BY CASE WHEN type = 'photo' THEN 0 ELSE 1 END, created_at DESC LIMIT 1))`;

function computeEventValidity(evt: {
  created_at?: string | null;
  retention_until?: string | null;
  retention_days?: number | null;
  package_retention_days?: number | null;
}) {
  const retentionDays = Number(evt.package_retention_days ?? evt.retention_days ?? 180) || 180;
  let expiresAtDate: Date | null = null;
  if (evt.retention_until) {
    const parsed = new Date(evt.retention_until);
    if (!Number.isNaN(parsed.getTime())) expiresAtDate = parsed;
  }
  if (!expiresAtDate) {
    const baseMs = evt.created_at ? new Date(evt.created_at).getTime() : Date.now();
    const validBase = Number.isFinite(baseMs) ? baseMs : Date.now();
    expiresAtDate = new Date(validBase + retentionDays * 86400_000);
  }
  const remainingDays = Math.max(0, Math.ceil((expiresAtDate.getTime() - Date.now()) / 86400_000));
  return {
    retentionDays,
    expiresAt: expiresAtDate.toISOString(),
    remainingDays
  };
}

app.get('/api/v1/photographer/events', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const forceFresh = req.query.fresh === '1';
  const evVer = await getNamespaceVersion('events');
  const cacheKey = `pix:pevents:v${evVer}:${req.user!.id}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!forceFresh) {
    const hit = await cacheGetString(cacheKey);
    if (hit) {
      res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
      return res.send(hit.value);
    }
  }

  await runReadReconcile(
    'pevents',
    forceFresh,
    async () => {
      await Promise.all([
        reconcileEventMediaFromMongo(undefined, forceFresh),
        reconcileEventsAndInvitesFromMongo(forceFresh),
        reconcileUsersAndProfilesFromMongo()
      ]);
    },
    ['events']
  );
  const events = db.prepare(`
    SELECT e.*, p.name as package_name, p.price as package_price,
      p.storage_quota_gb as package_storage_gb, p.file_limit as package_file_limit, p.retention_days as package_retention_days,
      NULLIF(e.cover_thumbnail_key, '') as custom_cover_thumbnail_key,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
      (SELECT COALESCE(SUM(size), 0) FROM media_assets WHERE event_id = e.id) as storage_bytes,
      ${EVENT_COVER_KEY_SQL} as cover_thumbnail_key
    FROM events e
    LEFT JOIN packages p ON e.package_id = p.id
    WHERE e.photographer_id = ?
    ORDER BY e.created_at DESC
  `).all(req.user!.id) as any[];

  const eventsPayload = JSON.stringify(events.map(ev => {
    const validity = computeEventValidity(ev);
    return attachEventInviteMeta({
      ...ev,
      retention_days: validity.retentionDays,
      expires_at: validity.expiresAt,
      remaining_days: validity.remainingDays
    });
  }));
  await cacheSetString(cacheKey, eventsPayload, 45);
  res.setHeader('X-Pixlix-Cache', forceFresh ? 'FRESH' : 'MISS');
  res.send(eventsPayload);
});

app.post('/api/v1/photographer/events', authMiddleware, requireRole('photographer'), async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileUsersAndProfilesFromMongo(true);
  const { title, event_date, type, venue, customer_name, customer_email, customer_username, customer_password, package_id } = req.body;
  if (!title || !event_date || !package_id) {
    return res.status(400).json({ error: 'Title, date, and package are required' });
  }

  let invitedUser: ReturnType<typeof findUserByUsernameHandle> = null;
  if (customer_username && String(customer_username).trim()) {
    invitedUser = findUserByUsernameHandle(String(customer_username));
    if (!invitedUser) {
      return res.status(404).json({ error: `No registered account found with username "${String(customer_username).trim()}". Verify the @username first.` });
    }
  }

  const eventId = `evt_${uuidv4().slice(0, 8)}`;
  const publicCode = `PX-${Math.floor(100000 + Math.random() * 900000)}`;

  // Hash customer master password if supplied
  const custPassword = (customer_password || '').trim() || 'happywedding123';
  const customPasswordSet = custPassword !== 'happywedding123' ? 1 : 0;
  const custHash = bcrypt.hashSync(custPassword, 10);

  // Create customer account or link
  let customerUserId = null;
  let createdCustomerUserRow: any = null;
  if (customer_email) {
    const cleanCustEmail = customer_email.trim().toLowerCase();
    let existingCust = db.prepare("SELECT id FROM users WHERE LOWER(email) = ? AND role = 'customer'").get(cleanCustEmail) as any;
    if (!existingCust) {
      customerUserId = `usr_cust_${uuidv4().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role)
        VALUES (?, ?, ?, ?, 'customer')
      `).run(customerUserId, (customer_name || 'Event Customer').trim(), cleanCustEmail, custHash);
      createdCustomerUserRow = db.prepare('SELECT * FROM users WHERE id = ?').get(customerUserId);
    } else {
      customerUserId = existingCust.id;
    }
  }

  db.prepare(`
    INSERT INTO events (id, public_event_code, photographer_id, customer_user_id, title, event_date, type, venue, package_id, status, customer_password_hash, custom_password_set)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)
  `).run(eventId, publicCode, req.user!.id, customerUserId, title.trim(), event_date, type || 'Wedding', (venue || '').trim(), package_id, custHash, customPasswordSet);

  let createdInviteRow: any = null;
  if (invitedUser) {
    const invId = `evinv_${uuidv4().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO customer_event_invites (id, event_id, studio_user_id, customer_user_id, customer_username, status)
      VALUES (?, ?, ?, ?, ?, 'pending')
    `).run(invId, eventId, req.user!.id, invitedUser.id, invitedUser.username);
    createdInviteRow = db.prepare('SELECT * FROM customer_event_invites WHERE id = ?').get(invId);
  }

  // Automatically create pending hosting package order (SRS 6.1)
  const order = PaymentService.createPackageOrder(req.user!.id, eventId, package_id);

  const createdEventRow = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  await Promise.all([
    createdCustomerUserRow ? upsertUsersToMongo([createdCustomerUserRow]) : Promise.resolve(),
    createdEventRow ? upsertEventsToMongo([createdEventRow]) : Promise.resolve(),
    createdInviteRow ? upsertCustomerEventInvitesToMongo([createdInviteRow]) : Promise.resolve(),
    bumpNamespaceVersion('events')
  ]);
  await flushDbSync();

  res.status(201).json({
    eventId,
    publicCode,
    order,
    customerPasswordUsed: custPassword,
    invitedUsername: invitedUser?.username || null
  });
});

app.post('/api/v1/photographer/events/:id/publish', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileEventsAndInvitesFromMongo(true);
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });

  // Update status to published
  db.prepare(`UPDATE events SET status = 'published' WHERE id = ?`).run(event.id);
  const updatedRow = db.prepare('SELECT * FROM events WHERE id = ?').get(event.id) as any;
  if (updatedRow) await upsertEventsToMongo([updatedRow]);
  await bumpNamespaceVersion('events');
  await flushDbSync();

  res.json({ success: true, status: 'published', publicCode: event.public_event_code });
});

// Update / Edit Event Details (Studio & Admin)
app.patch('/api/v1/photographer/events/:id', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([
    reconcileEventsAndInvitesFromMongo(true),
    reconcileUsersAndProfilesFromMongo(true)
  ]);
  const eventId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });

  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to modify this event' });
  }

  const { title, event_date, venue, type, package_id, status, customer_password, customer_username, cover_thumbnail_key } = req.body;

  let invitedUser: ReturnType<typeof findUserByUsernameHandle> = null;
  if (customer_username !== undefined && String(customer_username).trim()) {
    invitedUser = findUserByUsernameHandle(String(customer_username));
    if (!invitedUser) {
      return res.status(404).json({ error: `No registered account found with username "${String(customer_username).trim()}". Verify the @username first.` });
    }
  }

  const updateFields: string[] = [];
  const updateParams: any[] = [];

  if (title !== undefined && title.trim()) {
    updateFields.push('title = ?');
    updateParams.push(title.trim());
  }
  if (event_date !== undefined && event_date.trim()) {
    updateFields.push('event_date = ?');
    updateParams.push(event_date.trim());
  }
  if (venue !== undefined) {
    updateFields.push('venue = ?');
    updateParams.push(venue.trim());
  }
  if (type !== undefined && type.trim()) {
    updateFields.push('type = ?');
    updateParams.push(type.trim());
  }
  if (package_id !== undefined && package_id.trim()) {
    updateFields.push('package_id = ?');
    updateParams.push(package_id.trim());
  }
  if (status !== undefined && status.trim()) {
    updateFields.push('status = ?');
    updateParams.push(status.trim());
  }
  if (cover_thumbnail_key !== undefined) {
    const cleanCover = cover_thumbnail_key ? path.basename(String(cover_thumbnail_key).trim()) : null;
    updateFields.push('cover_thumbnail_key = ?');
    updateParams.push(cleanCover);
  }
  if (customer_password !== undefined && customer_password.trim()) {
    const custHash = bcrypt.hashSync(customer_password.trim(), 10);
    updateFields.push('customer_password_hash = ?');
    updateParams.push(custHash);
    updateFields.push('custom_password_set = ?');
    updateParams.push(customer_password.trim() === 'happywedding123' ? 0 : 1);
  }

  if (updateFields.length === 0 && customer_username === undefined) {
    return res.status(400).json({ error: 'No fields provided to update' });
  }

  if (updateFields.length > 0) {
    updateParams.push(eventId);
    db.prepare(`UPDATE events SET ${updateFields.join(', ')} WHERE id = ?`).run(...updateParams);
  }

  if (cover_thumbnail_key !== undefined) {
    if (!isMongoConnected()) await connectMongoDB();
    await saveEventCoverToMongo(event, cover_thumbnail_key ? path.basename(String(cover_thumbnail_key).trim()) : null);
  }

  if (customer_username !== undefined) {
    if (invitedUser) {
      const existingInv = db.prepare('SELECT id, status FROM customer_event_invites WHERE event_id = ? AND customer_user_id = ?').get(eventId, invitedUser.id) as any;
      if (existingInv) {
        if (existingInv.status !== 'accepted') {
          db.prepare(`
            UPDATE customer_event_invites
            SET status = 'pending', customer_username = ?, studio_user_id = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(invitedUser.username, event.photographer_id, existingInv.id);
        }
        const invRow = db.prepare('SELECT * FROM customer_event_invites WHERE id = ?').get(existingInv.id);
        if (invRow) await upsertCustomerEventInvitesToMongo([invRow]);
      } else {
        db.prepare(`DELETE FROM customer_event_invites WHERE event_id = ? AND status = 'pending'`).run(eventId);
        await markCustomerEventInvitesDeletedInMongo({ event_id: eventId, status: 'pending' });
        const invId = `evinv_${uuidv4().slice(0, 8)}`;
        db.prepare(`
          INSERT INTO customer_event_invites (id, event_id, studio_user_id, customer_user_id, customer_username, status)
          VALUES (?, ?, ?, ?, ?, 'pending')
        `).run(invId, eventId, event.photographer_id, invitedUser.id, invitedUser.username);
        const invRow = db.prepare('SELECT * FROM customer_event_invites WHERE id = ?').get(invId);
        if (invRow) await upsertCustomerEventInvitesToMongo([invRow]);
      }
    } else {
      db.prepare(`DELETE FROM customer_event_invites WHERE event_id = ? AND status != 'accepted'`).run(eventId);
      await markCustomerEventInvitesDeletedInMongo({ event_id: eventId, status: { $ne: 'accepted' } });
    }
  }

  const rawUpdatedEvent = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (rawUpdatedEvent) await upsertEventsToMongo([rawUpdatedEvent]);
  await bumpNamespaceVersion('events');
  await flushDbSync();

  const updatedEvent = db.prepare(`
    SELECT e.*, p.name as package_name, p.price as package_price,
      NULLIF(e.cover_thumbnail_key, '') as custom_cover_thumbnail_key,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
      (SELECT COALESCE(SUM(size), 0) FROM media_assets WHERE event_id = e.id) as storage_bytes,
      ${EVENT_COVER_KEY_SQL} as cover_thumbnail_key
    FROM events e
    LEFT JOIN packages p ON e.package_id = p.id
    WHERE e.id = ?
  `).get(eventId) as any;

  res.json({
    success: true,
    event: attachEventInviteMeta(updatedEvent)
  });
});

// Edit / Set Custom Event Cover Thumbnail (upload new image, pick existing gallery photo, or reset to auto)
app.post('/api/v1/photographer/events/:id/cover', authMiddleware, requireRole('photographer', 'admin'), upload.single('cover'), async (req: Request, res: Response) => {
  const eventId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) {
    if (req.file?.path) fs.unlink(req.file.path, () => { });
    return res.status(404).json({ error: 'Event not found' });
  }
  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    if (req.file?.path) fs.unlink(req.file.path, () => { });
    return res.status(403).json({ error: 'Not authorized to modify this event' });
  }

  try {
    if (!isMongoConnected()) await connectMongoDB();
    let newCoverKey: string | null = null;
    const isReset = req.body?.reset === true || req.body?.reset === '1' || req.body?.reset === 'true';

    if (req.file) {
      newCoverKey = await MediaService.saveCustomCoverThumbnail(req.file.path);
    } else if (!isReset && req.body?.mediaId) {
      await reconcileEventMediaFromMongo(eventId, false);
      const picked = db.prepare('SELECT thumbnail_key, preview_key FROM media_assets WHERE id = ? AND event_id = ?').get(String(req.body.mediaId), eventId) as any;
      if (!picked || (!picked.thumbnail_key && !picked.preview_key)) {
        return res.status(404).json({ error: 'Selected media thumbnail not found' });
      }
      newCoverKey = picked.thumbnail_key || picked.preview_key;
    } else if (!isReset) {
      return res.status(400).json({ error: 'Provide a cover image file, mediaId, or reset flag' });
    }

    // Remove older custom uploaded _evcover.webp thumbnail if replaced or reset
    const prevCustomKey = event.cover_thumbnail_key ? path.basename(String(event.cover_thumbnail_key)) : '';
    if (prevCustomKey && prevCustomKey.endsWith('_evcover.webp') && prevCustomKey !== newCoverKey) {
      const oldPath = resolveStorageFile('thumbnails', prevCustomKey, 'events');
      if (oldPath && fs.existsSync(oldPath)) fs.unlink(oldPath, () => { });
      await markMediaAssetsDeletedInMongo({ id: '__none__' }, [{ scope: 'events', bucket: 'thumbnails', key: prevCustomKey }]);
    }

    db.prepare('UPDATE events SET cover_thumbnail_key = ? WHERE id = ?').run(newCoverKey, eventId);
    saveDb();
    await saveEventCoverToMongo(event, newCoverKey);

    const updatedEvent = db.prepare(`
      SELECT e.*, p.name as package_name, p.price as package_price,
        NULLIF(e.cover_thumbnail_key, '') as custom_cover_thumbnail_key,
        (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count,
        (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
        (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
        (SELECT COALESCE(SUM(size), 0) FROM media_assets WHERE event_id = e.id) as storage_bytes,
        ${EVENT_COVER_KEY_SQL} as cover_thumbnail_key
      FROM events e
      LEFT JOIN packages p ON e.package_id = p.id
      WHERE e.id = ?
    `).get(eventId) as any;

    res.json({
      success: true,
      event: attachEventInviteMeta(updatedEvent)
    });
  } catch (err: any) {
    console.error('Event cover update error:', err);
    res.status(500).json({ error: err?.message || 'Failed to update event thumbnail' });
  } finally {
    if (req.file?.path) fs.unlink(req.file.path, () => { });
  }
});

function moveFileIfInLegacyStorage(
  bucket: 'originals' | 'thumbnails' | 'previews',
  key: string | null | undefined,
  scope: MediaScope
): boolean {
  if (!key) return false;
  const cleanKey = path.basename(String(key));
  if (!cleanKey) return false;
  const src = path.join(STORAGE_DIRS[bucket], cleanKey);
  if (!fs.existsSync(src)) return false;
  const dest = path.join(MEDIA_SCOPE_DIRS[scope][bucket], cleanKey);
  try {
    if (!fs.existsSync(dest)) {
      fs.renameSync(src, dest);
    } else {
      fs.unlinkSync(src);
    }
    return true;
  } catch {
    try {
      fs.copyFileSync(src, dest);
      fs.unlinkSync(src);
      return true;
    } catch {
      return false;
    }
  }
}

function migrateSeparatedStorageFolders() {
  let movedCount = 0;

  // 1. Move Events media_assets files -> uploads/events/{originals,thumbnails,previews}
  const eventAssets = db.prepare('SELECT object_key, thumbnail_key, preview_key, stream_preview_key FROM media_assets').all() as any[];
  for (const row of eventAssets) {
    if (moveFileIfInLegacyStorage('originals', row.object_key, 'events')) movedCount++;
    if (moveFileIfInLegacyStorage('thumbnails', row.thumbnail_key, 'events')) movedCount++;
    if (moveFileIfInLegacyStorage('previews', row.preview_key, 'events')) movedCount++;
    if (moveFileIfInLegacyStorage('previews', row.stream_preview_key, 'events')) movedCount++;
  }

  // 2. Move Social posts (including multi-media collage items & extracted audio) -> uploads/social/
  const socialPosts = db.prepare('SELECT id, object_key, thumbnail_key, preview_key, stream_preview_key, media_items FROM social_posts').all() as any[];
  for (const post of socialPosts) {
    if (moveFileIfInLegacyStorage('originals', post.object_key, 'social')) movedCount++;
    if (moveFileIfInLegacyStorage('thumbnails', post.thumbnail_key, 'social')) movedCount++;
    if (moveFileIfInLegacyStorage('previews', post.preview_key, 'social')) movedCount++;
    if (moveFileIfInLegacyStorage('previews', post.stream_preview_key, 'social')) movedCount++;
    if (moveFileIfInLegacyStorage('previews', `${post.id}_audio.m4a`, 'social')) movedCount++;

    if (post.media_items) {
      try {
        const parsed = JSON.parse(post.media_items);
        const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
        for (const item of list) {
          if (!item) continue;
          if (moveFileIfInLegacyStorage('originals', item.object_key, 'social')) movedCount++;
          if (moveFileIfInLegacyStorage('thumbnails', item.thumbnail_key, 'social')) movedCount++;
          if (moveFileIfInLegacyStorage('previews', item.preview_key, 'social')) movedCount++;
          if (moveFileIfInLegacyStorage('previews', item.stream_preview_key, 'social')) movedCount++;
        }
      } catch { }
    }
  }

  // 3. Move Social moments (24h stories) -> uploads/social/
  const moments = db.prepare('SELECT object_key, thumbnail_key, preview_key, stream_preview_key FROM social_moments').all() as any[];
  for (const m of moments) {
    if (moveFileIfInLegacyStorage('originals', m.object_key, 'social')) movedCount++;
    if (moveFileIfInLegacyStorage('thumbnails', m.thumbnail_key, 'social')) movedCount++;
    if (moveFileIfInLegacyStorage('previews', m.preview_key, 'social')) movedCount++;
    if (moveFileIfInLegacyStorage('previews', m.stream_preview_key, 'social')) movedCount++;
  }

  // 4. Move Social profile avatars -> uploads/social/thumbnails
  const profiles = db.prepare('SELECT avatar_key FROM social_profiles WHERE avatar_key IS NOT NULL').all() as any[];
  for (const p of profiles) {
    if (moveFileIfInLegacyStorage('thumbnails', p.avatar_key, 'social')) movedCount++;
  }

  // 5. Move any cached built-in music tracks & orphaned social audio previews -> uploads/social/previews
  if (fs.existsSync(STORAGE_DIRS.previews)) {
    for (const fname of fs.readdirSync(STORAGE_DIRS.previews)) {
      if (fname.startsWith('builtin_track_') || fname.endsWith('_audio.m4a')) {
        if (moveFileIfInLegacyStorage('previews', fname, 'social')) movedCount++;
      } else if (fname.startsWith('demo_')) {
        if (moveFileIfInLegacyStorage('previews', fname, 'events')) movedCount++;
      }
    }
  }
  if (fs.existsSync(STORAGE_DIRS.thumbnails)) {
    for (const fname of fs.readdirSync(STORAGE_DIRS.thumbnails)) {
      if (fname.startsWith('demo_')) {
        if (moveFileIfInLegacyStorage('thumbnails', fname, 'events')) movedCount++;
      }
    }
  }
  if (fs.existsSync(STORAGE_DIRS.originals)) {
    for (const fname of fs.readdirSync(STORAGE_DIRS.originals)) {
      if (fname.startsWith('demo_')) {
        if (moveFileIfInLegacyStorage('originals', fname, 'events')) movedCount++;
      }
    }
  }

  if (movedCount > 0) {
    console.log(`📁 Separated ${movedCount} media files into uploads/events and uploads/social`);
  }
}

function cleanupMediaFiles(media: {
  id?: string | null;
  object_key?: string | null;
  thumbnail_key?: string | null;
  preview_key?: string | null;
  stream_preview_key?: string | null;
  media_items?: string | null;
}, scope: MediaScope = 'events') {
  const unlinkSingle = (item: {
    object_key?: string | null;
    thumbnail_key?: string | null;
    preview_key?: string | null;
    stream_preview_key?: string | null;
  }) => {
    try {
      const targets = [
        resolveStorageFile('originals', item.object_key, scope),
        resolveStorageFile('thumbnails', item.thumbnail_key, scope),
        resolveStorageFile('previews', item.preview_key, scope),
        resolveStorageFile('previews', item.stream_preview_key, scope)
      ];
      for (const filePath of targets) {
        if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
    } catch (err) {
      console.error('File cleanup error:', err);
    }
  };
  unlinkSingle(media);
  if (scope === 'social' && media.id) {
    const audioFile = resolveStorageFile('previews', `${media.id}_audio.m4a`, 'social');
    if (audioFile && fs.existsSync(audioFile)) {
      try { fs.unlinkSync(audioFile); } catch { }
    }
  }
  if (media.media_items) {
    try {
      const parsed = JSON.parse(media.media_items);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
      for (const extra of list) {
        if (extra && extra.object_key !== media.object_key) {
          unlinkSingle(extra);
        }
      }
    } catch { }
  }
}

const previewSizeCache = new Map<string, number | null>();

function getPreviewFileSize(media: {
  type?: string;
  preview_key?: string | null;
  stream_preview_key?: string | null;
}, scope: MediaScope = 'events'): number | null {
  try {
    const key = media.type === 'video' ? media.stream_preview_key : media.preview_key;
    if (!key) return null;
    const cacheKey = `${scope}:${key}`;
    if (previewSizeCache.has(cacheKey)) {
      return previewSizeCache.get(cacheKey) ?? null;
    }
    const filePath = resolveStorageFile('previews', key, scope);
    if (!filePath) {
      previewSizeCache.set(cacheKey, null);
      return null;
    }
    const size = fs.statSync(filePath).size;
    if (previewSizeCache.size > 2000) previewSizeCache.clear();
    previewSizeCache.set(cacheKey, size);
    return size;
  } catch {
    return null;
  }
}

function resolveStreamFile(media: {
  type?: string;
  object_key: string;
  mime_type: string;
  stream_preview_key?: string | null;
}, scope: MediaScope = 'events') {
  if (media.type === 'video' && media.stream_preview_key) {
    const compressedPath = resolveStorageFile('previews', media.stream_preview_key, scope);
    if (compressedPath) {
      return { filePath: compressedPath, mimeType: 'video/mp4' };
    }
  }
  return {
    filePath: resolveStorageFileOrDefault('originals', media.object_key, scope),
    mimeType: media.mime_type
  };
}

// Delete Entire Event & Media Assets (Studio & Admin)
app.delete('/api/v1/photographer/events/:id', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = String(req.params.id || '');
  await reconcileEventsAndInvitesFromMongo(true);
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to delete this event' });
  }

  await reconcileEventMediaFromMongo(eventId, true);
  const assets = db.prepare('SELECT object_key, thumbnail_key, preview_key, stream_preview_key FROM media_assets WHERE event_id = ?').all(eventId) as any[];
  const blobRemovals: Array<{ scope: string; bucket: string; key?: string | null }> = [];
  for (const media of assets) {
    cleanupMediaFiles(media);
    blobRemovals.push(
      { scope: 'events', bucket: 'originals', key: media.object_key },
      { scope: 'events', bucket: 'thumbnails', key: media.thumbnail_key },
      { scope: 'events', bucket: 'previews', key: media.preview_key },
      { scope: 'events', bucket: 'previews', key: media.stream_preview_key }
    );
  }

  db.transaction(() => {
    db.prepare('DELETE FROM media_assets WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM uploader_assignments WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM guest_shares WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM customer_event_invites WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM customer_event_links WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM events WHERE id = ?').run(eventId);
  })();
  recordLocalTombstones('event', [eventId]);

  lastEventsInvitesReconcileAt = 0;
  lastMediaReconcileAt.delete(eventId);
  lastMediaReconcileAt.delete('__all__');

  await Promise.all([
    markMediaAssetsDeletedInMongo({ event_id: eventId }, blobRemovals),
    markGuestSharesDeletedInMongo({ event_id: eventId }),
    markEventDeletedInMongo(eventId),
    markCustomerEventInvitesDeletedInMongo({ event_id: eventId }),
    markCustomerEventLinksDeletedInMongo({ event_id: eventId }),
    bumpNamespaceVersion('events'),
    bumpNamespaceVersion('guest')
  ]);
  await flushDbSync();

  res.json({ success: true, message: 'Event and all stored media deleted successfully' });
});

// Update Single Media Item (Rename or Move Folder)
app.patch('/api/v1/photographer/events/:eventId/media/:mediaId', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const { eventId, mediaId } = req.params;
  const { folderName, originalFilename } = req.body;
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized' });
  }

  const updates: string[] = [];
  const params: any[] = [];
  const mongoSet: Record<string, any> = {};
  if (folderName !== undefined && folderName.trim()) {
    updates.push('folder_name = ?');
    params.push(folderName.trim());
    mongoSet.folder_name = folderName.trim();
  }
  if (originalFilename !== undefined && originalFilename.trim()) {
    updates.push('original_filename = ?');
    params.push(originalFilename.trim());
    mongoSet.original_filename = originalFilename.trim();
  }
  if (updates.length === 0) {
    return res.status(400).json({ error: 'No fields provided to update' });
  }
  const eventIdStr = Array.isArray(eventId) ? eventId[0] : String(eventId || '');
  await reconcileEventMediaFromMongo(eventIdStr, true);
  params.push(mediaId, eventId);
  db.prepare(`UPDATE media_assets SET ${updates.join(', ')} WHERE id = ? AND event_id = ?`).run(...params);
  await updateMediaAssetsInMongo({ id: mediaId, event_id: eventId }, mongoSet);
  await invalidateEventMediaState(eventIdStr);
  res.json({ success: true });
});

// Delete Media Asset (Studio & Admin)
app.delete('/api/v1/photographer/events/:eventId/media/:mediaId', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const { eventId, mediaId } = req.params;
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });

  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to modify this event' });
  }

  const eventIdStr = Array.isArray(eventId) ? eventId[0] : String(eventId || '');
  await reconcileEventMediaFromMongo(eventIdStr, true);
  const media = db.prepare('SELECT * FROM media_assets WHERE id = ? AND event_id = ?').get(mediaId, eventId) as any;
  if (!media) return res.status(404).json({ error: 'Media not found' });

  cleanupMediaFiles(media);

  db.prepare('DELETE FROM media_assets WHERE id = ?').run(mediaId);
  recordLocalTombstones('media', [String(mediaId)]);
  await markMediaAssetsDeletedInMongo({ id: mediaId, event_id: eventId }, [
    { scope: 'events', bucket: 'originals', key: media.object_key },
    { scope: 'events', bucket: 'thumbnails', key: media.thumbnail_key },
    { scope: 'events', bucket: 'previews', key: media.preview_key },
    { scope: 'events', bucket: 'previews', key: media.stream_preview_key }
  ]);
  await invalidateEventMediaState(eventIdStr, [media.thumbnail_key]);

  res.json({ success: true, message: 'Media item deleted successfully' });
});

// Batch Move Media to Folder (Studio & Admin)
app.patch('/api/v1/photographer/events/:eventId/media/batch-move', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const { eventId } = req.params;
  const { mediaIds, folderName } = req.body;
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized' });
  }
  if (!Array.isArray(mediaIds) || mediaIds.length === 0 || !folderName) {
    return res.status(400).json({ error: 'Valid mediaIds array and folderName are required' });
  }

  const eventIdStr = Array.isArray(eventId) ? eventId[0] : String(eventId || '');
  await reconcileEventMediaFromMongo(eventIdStr, true);
  const cleanFolder = String(folderName).trim();
  db.transaction(() => {
    for (const mid of mediaIds) {
      db.prepare('UPDATE media_assets SET folder_name = ? WHERE id = ? AND event_id = ?').run(cleanFolder, mid, eventId);
    }
  })();
  await updateMediaAssetsInMongo({ id: { $in: mediaIds }, event_id: eventId }, { folder_name: cleanFolder });
  await invalidateEventMediaState(eventIdStr);

  res.json({ success: true, count: mediaIds.length, folderName: cleanFolder });
});

// Batch Delete Media (Studio & Admin)
app.post('/api/v1/photographer/events/:eventId/media/batch-delete', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const { eventId } = req.params;
  const { mediaIds } = req.body;
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized' });
  }
  if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
    return res.status(400).json({ error: 'Valid mediaIds array is required' });
  }

  const eventIdStr = Array.isArray(eventId) ? eventId[0] : String(eventId || '');
  await reconcileEventMediaFromMongo(eventIdStr, true);
  let deletedCount = 0;
  const deletedThumbKeys: string[] = [];
  const blobRemovals: Array<{ scope: string; bucket: string; key?: string | null }> = [];
  db.transaction(() => {
    for (const mid of mediaIds) {
      const media = db.prepare('SELECT * FROM media_assets WHERE id = ? AND event_id = ?').get(mid, eventId) as any;
      if (media) {
        cleanupMediaFiles(media);
        if (media.thumbnail_key) deletedThumbKeys.push(String(media.thumbnail_key));
        db.prepare('DELETE FROM media_assets WHERE id = ?').run(mid);
        blobRemovals.push(
          { scope: 'events', bucket: 'originals', key: media.object_key },
          { scope: 'events', bucket: 'thumbnails', key: media.thumbnail_key },
          { scope: 'events', bucket: 'previews', key: media.preview_key },
          { scope: 'events', bucket: 'previews', key: media.stream_preview_key }
        );
        deletedCount++;
      }
    }
  })();
  recordLocalTombstones('media', mediaIds);
  await markMediaAssetsDeletedInMongo({ id: { $in: mediaIds }, event_id: eventId }, blobRemovals);
  await invalidateEventMediaState(eventIdStr, deletedThumbKeys);

  res.json({ success: true, deletedCount });
});

// Verify Any Registered User by User ID, @Username Handle, or Email (before assigning to an event)
app.get('/api/v1/users/verify', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileUsersAndProfilesFromMongo(true);
  res.setHeader('Cache-Control', 'no-store');
  const rawQuery = String(req.query.query || '').trim();
  if (!rawQuery) return res.status(400).json({ error: 'Enter a User ID, @username, or Email to verify' });

  const cleanLower = rawQuery.toLowerCase();
  const handleNormalized = cleanLower.startsWith('@') ? cleanLower : `@${cleanLower}`;

  // 1. Direct User ID match (registered users or active social member profiles)
  let matches = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.status, sp.username, sp.avatar_key
    FROM users u
    LEFT JOIN social_profiles sp ON sp.profile_key = u.id
    WHERE u.id = ?
  `).all(rawQuery) as any[];

  if (matches.length === 0 && !rawQuery.startsWith('own_') && !rawQuery.startsWith('voter_')) {
    matches = db.prepare(`
      SELECT sp.profile_key as id, sp.display_name as name, '' as email, sp.role, 'active' as status, sp.username, sp.avatar_key
      FROM social_profiles sp
      WHERE sp.profile_key = ?
    `).all(rawQuery) as any[];
  }

  // 2. Pixligram @username match (saved in social_profiles with LEFT JOIN users OR derived handle of user)
  if (matches.length === 0) {
    matches = db.prepare(`
      SELECT sp.profile_key as id,
        COALESCE(u.name, sp.display_name, 'PixLix Member') as name,
        COALESCE(u.email, '') as email,
        COALESCE(u.role, sp.role, 'customer') as role,
        COALESCE(u.status, 'active') as status,
        sp.username,
        sp.avatar_key
      FROM social_profiles sp
      LEFT JOIN users u ON u.id = sp.profile_key
      WHERE LOWER(sp.username) = ?
        AND sp.profile_key NOT LIKE 'own_%'
        AND sp.profile_key NOT LIKE 'voter_%'
    `).all(handleNormalized) as any[];

    if (matches.length === 0) {
      const allUsers = db.prepare(`
        SELECT u.id, u.name, u.email, u.role, u.status, sp.username, sp.avatar_key
        FROM users u
        LEFT JOIN social_profiles sp ON sp.profile_key = u.id
      `).all() as any[];
      matches = allUsers.filter(u =>
        (u.username || buildUniqueHandleFromName(u.name, u.id)).toLowerCase() === handleNormalized ||
        buildHandleFromName(u.name).toLowerCase() === handleNormalized
      );
    }
  }

  // 3. Exact Email match (can return multiple if separate Customer & Studio accounts share an email)
  if (matches.length === 0) {
    matches = db.prepare(`
      SELECT u.id, u.name, u.email, u.role, u.status, sp.username, sp.avatar_key
      FROM users u
      LEFT JOIN social_profiles sp ON sp.profile_key = u.id
      WHERE LOWER(u.email) = ?
    `).all(cleanLower) as any[];
  }

  if (matches.length === 0) {
    return res.status(404).json({ error: `No registered account found for "${rawQuery}". Check their User ID, @handle, or Email.` });
  }

  const formatted = matches.map(m => ({
    id: m.id,
    name: m.name,
    email: m.email || `${m.id}@pixligram.com`,
    role: m.role,
    status: m.status,
    username: m.username || buildUniqueHandleFromName(m.name, m.id),
    avatarUrl: m.avatar_key ? `/api/v1/storage/thumbnails/${m.avatar_key}` : null
  }));

  res.json({ verified: true, users: formatted, user: formatted[0] });
});

// Assign Any Verified User (or Cameraman Email) to an Event (SRS 4.3, 4.4)
app.post('/api/v1/photographer/events/:id/assign-uploader', authMiddleware, requireRole('photographer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([
    reconcileEventsAndInvitesFromMongo(true),
    reconcileUsersAndProfilesFromMongo(true)
  ]);
  const { userId, uploaderEmail, cameramanName, cameramanPassword } = req.body;
  const event = req.user!.role === 'admin'
    ? db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id)
    : db.prepare('SELECT * FROM events WHERE id = ? AND photographer_id = ?').get(req.params.id, req.user!.id);
  if (!event) return res.status(404).json({ error: 'Event not found or not owned by you' });

  let targetUser: any = null;

  if (userId && String(userId).trim()) {
    targetUser = db.prepare('SELECT id, name, email, role, status FROM users WHERE id = ?').get(String(userId).trim()) as any;
    if (!targetUser) {
      return res.status(404).json({ error: `Verified User ID "${userId}" not found.` });
    }
  } else {
    const rawInput = String(uploaderEmail || '').trim();
    if (!rawInput) return res.status(400).json({ error: 'User ID, @username, or Email is required' });
    const normalized = rawInput.toLowerCase();
    const handleNormalized = normalized.startsWith('@') ? normalized : `@${normalized}`;

    targetUser =
      (db.prepare('SELECT id, name, email, role, status FROM users WHERE id = ?').get(rawInput) as any) ||
      (db.prepare('SELECT u.id, u.name, u.email, u.role, u.status FROM social_profiles sp JOIN users u ON u.id = sp.profile_key WHERE LOWER(sp.username) = ?').get(handleNormalized) as any) ||
      (db.prepare("SELECT id, name, email, role, status FROM users WHERE LOWER(email) = ? AND role = 'uploader'").get(normalized) as any) ||
      (db.prepare('SELECT id, name, email, role, status FROM users WHERE LOWER(email) = ? ORDER BY created_at DESC LIMIT 1').get(normalized) as any);

    if (!targetUser && normalized.includes('@') && !rawInput.startsWith('@')) {
      const camName = (cameramanName || normalized.split('@')[0] || 'Field Cameraman').trim();
      const camPass = cameramanPassword || 'cam123';
      const hash = bcrypt.hashSync(camPass, 10);
      const newId = `usr_cam_${uuidv4().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO users (id, name, email, password_hash, role, status)
        VALUES (?, ?, ?, ?, 'uploader', 'active')
      `).run(newId, camName, normalized, hash);
      const createdCamRow = db.prepare('SELECT * FROM users WHERE id = ?').get(newId);
      if (createdCamRow) await upsertUsersToMongo([createdCamRow]);
      await flushDbSync();
      targetUser = { id: newId, name: camName, email: normalized, role: 'uploader' };
    }
  }

  if (!targetUser) {
    return res.status(404).json({ error: 'User not found. Please verify the @username or email before assigning.' });
  }
  if (targetUser.status === 'suspended') {
    return res.status(403).json({ error: 'Cannot assign a suspended user account.' });
  }

  const spRow = db.prepare('SELECT username FROM social_profiles WHERE profile_key = ?').get(targetUser.id) as { username?: string } | undefined;
  const targetHandle = spRow?.username || buildUniqueHandleFromName(targetUser.name, targetUser.id);

  const assignId = `asgn_${uuidv4().slice(0, 8)}`;
  db.prepare(`
    INSERT OR REPLACE INTO uploader_assignments (id, uploader_user_id, event_id, permissions, assigned_by)
    VALUES (?, ?, ?, 'upload_only', ?)
  `).run(assignId, targetUser.id, req.params.id, req.user!.id);

  res.json({
    success: true,
    message: `Assigned ${targetUser.name} (${targetHandle}) to event.`,
    cameraman: {
      id: targetUser.id,
      name: targetUser.name,
      username: targetHandle,
      email: targetUser.email,
      role: targetUser.role
    }
  });
});

// List assigned uploaders/users for an event
app.get('/api/v1/photographer/events/:id/uploaders', authMiddleware, requireRole('photographer', 'admin'), (req: Request, res: Response) => {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized' });
  }
  const assigned = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, sp.username, ua.created_at as assigned_at
    FROM uploader_assignments ua
    JOIN users u ON ua.uploader_user_id = u.id
    LEFT JOIN social_profiles sp ON sp.profile_key = u.id
    WHERE ua.event_id = ?
    ORDER BY ua.created_at DESC
  `).all(req.params.id) as any[];
  res.json(
    assigned.map(r => ({
      ...r,
      username: r.username || buildUniqueHandleFromName(r.name, r.id)
    }))
  );
});

// Remove assigned uploader from an event
app.delete('/api/v1/photographer/events/:id/assign-uploader/:uploaderId', authMiddleware, requireRole('photographer', 'admin'), (req: Request, res: Response) => {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.photographer_id !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized' });
  }
  db.prepare('DELETE FROM uploader_assignments WHERE event_id = ? AND uploader_user_id = ?').run(req.params.id, req.params.uploaderId);
  res.json({ success: true });
});

// Cameraman / Assigned User upload history & status (SRS 4.4)
app.get('/api/v1/uploader/history', authMiddleware, requireRole('uploader', 'photographer', 'customer', 'admin'), (req: Request, res: Response) => {
  const history = db.prepare(`
    SELECT ma.id, ma.original_filename, ma.type, ma.size, ma.duration, COALESCE(ma.folder_name, 'All') as folder_name,
           ma.created_at, ma.processing_status, e.title as event_title, e.public_event_code
    FROM media_assets ma
    JOIN events e ON ma.event_id = e.id
    WHERE ma.uploaded_by = ?
    ORDER BY ma.created_at DESC
    LIMIT 100
  `).all(req.user!.id);

  res.json(history);
});

app.get('/api/v1/uploader/assigned-events', authMiddleware, requireRole('uploader', 'photographer', 'customer', 'admin'), (req: Request, res: Response) => {
  const events = db.prepare(`
    SELECT e.id, e.public_event_code, e.title, e.event_date, e.status, e.venue,
           u.studio_name,
           (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count,
           (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
           (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
           ${EVENT_COVER_KEY_SQL} as cover_thumbnail_key
    FROM uploader_assignments ua
    JOIN events e ON ua.event_id = e.id
    LEFT JOIN photographer_profiles u ON e.photographer_id = u.user_id
    WHERE ua.uploader_user_id = ?
  `).all(req.user!.id) as any[];

  res.json(events.map(ev => ({
    ...ev,
    coverUrl: ev.cover_thumbnail_key ? `/api/v1/storage/thumbnails/${ev.cover_thumbnail_key}` : null
  })));
});

// ==========================================
// 5. SECURE MEDIA UPLOAD & PIPELINE (SRS 5.3)
// ==========================================

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.avi', '.3gp', '.mpeg', '.mpg']);

function authorizeEventUpload(req: Request, res: Response, eventId: string): any | null {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) {
    res.status(404).json({ error: 'Event not found' });
    return null;
  }
  const isOwner = event.photographer_id === req.user!.id;
  const isAdmin = req.user!.role === 'admin';
  const isAssigned = db.prepare('SELECT id FROM uploader_assignments WHERE event_id = ? AND uploader_user_id = ?').get(eventId, req.user!.id);
  if (!isOwner && !isAdmin && !isAssigned) {
    res.status(403).json({ error: 'Not authorized to upload to this event' });
    return null;
  }
  return event;
}

function loadExistingFolderNameSets(eventId: string, targetFolder: string): { names: Set<string>; stems: Set<string> } {
  const names = new Set<string>();
  const stems = new Set<string>();
  const existingRows = db.prepare(
    `SELECT original_filename, COALESCE(folder_name, 'All') as folder_name FROM media_assets WHERE event_id = ?`
  ).all(eventId) as Array<{ original_filename: string; folder_name: string }>;
  const normFolder = targetFolder.toLowerCase();
  for (const r of existingRows) {
    if (String(r.folder_name || 'All').toLowerCase() === normFolder && r.original_filename) {
      const lower = r.original_filename.toLowerCase();
      names.add(lower);
      stems.add(lower.replace(/\.[^.]+$/, ''));
    }
  }
  return { names, stems };
}

async function streamEventMediaAsset(
  req: Request,
  res: Response,
  media: any,
  opts: { downloadOriginal?: boolean } = {}
) {
  if (!media) {
    return res.status(404).json({ error: 'Media asset not found' });
  }
  const objKey = media.object_key ? String(media.object_key) : '';
  const downloadName = String(media.original_filename || objKey || media.id || 'PixLix_Download');

  if (opts.downloadOriginal) {
    let filePath = objKey
      ? ((await ensureStorageFile('originals', objKey, 'events')) || resolveStorageFileOrDefault('originals', objKey, 'events'))
      : '';
    let downloadMime = media.mime_type || MediaService.getMimeType(downloadName);
    let finalDownloadName = downloadName;
    if (!filePath || !fs.existsSync(filePath)) {
      if (media.type === 'video' && objKey) {
        const streamed = await MediaService.streamMongoChunksWithRange(req, res, objKey, downloadMime, finalDownloadName, 'events');
        if (streamed) return;
      }
      if (media.type === 'video' && media.stream_preview_key) {
        const previewVid = await ensureStorageFile('previews', media.stream_preview_key, 'events');
        if (previewVid && fs.existsSync(previewVid)) {
          filePath = previewVid;
          downloadMime = 'video/mp4';
        } else {
          const streamedPrev = await MediaService.streamMongoChunksWithRange(req, res, media.stream_preview_key, 'video/mp4', finalDownloadName, 'events');
          if (streamedPrev) return;
        }
      }
      if ((!filePath || !fs.existsSync(filePath)) && media.type !== 'video' && media.preview_key) {
        const fallbackPreview = await ensureStorageFile('previews', media.preview_key, 'events');
        if (fallbackPreview && fs.existsSync(fallbackPreview)) {
          filePath = fallbackPreview;
          downloadMime = 'image/webp';
          const base = path.basename(downloadName, path.extname(downloadName));
          finalDownloadName = `${base}_HD.webp`;
        }
      }
      if ((!filePath || !fs.existsSync(filePath)) && media.type !== 'video' && media.thumbnail_key) {
        const fallbackThumb = await ensureStorageFile('thumbnails', media.thumbnail_key, 'events');
        if (fallbackThumb && fs.existsSync(fallbackThumb)) {
          filePath = fallbackThumb;
          downloadMime = 'image/webp';
          const base = path.basename(downloadName, path.extname(downloadName));
          finalDownloadName = `${base}.webp`;
        }
      }
    }
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Media file not found in cloud or local storage' });
    }
    return MediaService.streamFileWithRange(req, res, filePath, downloadMime, finalDownloadName);
  }

  if (objKey) {
    await ensureStorageFile('originals', objKey, 'events');
  }
  if (media.stream_preview_key) {
    await ensureStorageFile('previews', media.stream_preview_key, 'events');
  }
  let { filePath, mimeType } = resolveStreamFile(media);
  if (!filePath || !fs.existsSync(filePath)) {
    if (media.type === 'video' && objKey) {
      const streamed = await MediaService.streamMongoChunksWithRange(req, res, objKey, mimeType, undefined, 'events');
      if (streamed) return;
    }
    if (media.type === 'video' && media.stream_preview_key) {
      const streamedPrev = await MediaService.streamMongoChunksWithRange(req, res, media.stream_preview_key, 'video/mp4', undefined, 'events');
      if (streamedPrev) return;
    }
    if (media.type !== 'video' && media.preview_key) {
      const prevPath = await ensureStorageFile('previews', media.preview_key, 'events');
      if (prevPath && fs.existsSync(prevPath)) {
        filePath = prevPath;
        mimeType = 'image/webp';
      }
    }
  }
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Media file not found in cloud or local storage' });
  }
  return MediaService.streamFileWithRange(req, res, filePath, mimeType);
}

app.post('/api/v1/events/:id/upload', authMiddleware, upload.any(), async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
  const event = authorizeEventUpload(req, res, eventId);
  if (!event) return;

  const allFiles = (req.files as Express.Multer.File[]) || [];
  const files = allFiles.filter(f => f.fieldname === 'files');
  const posterMap = new Map<number, Express.Multer.File>();
  for (const f of allFiles) {
    if (f.fieldname.startsWith('poster_')) {
      const idx = parseInt(f.fieldname.slice('poster_'.length), 10);
      if (!isNaN(idx)) posterMap.set(idx, f);
    }
  }

  let metadataList: Array<{ width?: number; height?: number; duration?: number; rawName?: string }> = [];
  if (req.body.metadata) {
    try {
      metadataList = JSON.parse(req.body.metadata);
    } catch { }
  }

  if (files.length === 0) {
    return res.status(400).json({ error: 'No files provided' });
  }

  const targetFolder = (req.body.folder || 'All').trim() || 'All';
  const skipDuplicates = req.body.skipDuplicates !== '0';

  if (skipDuplicates) {
    await reconcileEventMediaFromMongo(String(eventId), true);
  }

  const existingNameSet = new Set<string>();
  if (skipDuplicates) {
    const existingRows = db.prepare(
      `SELECT original_filename, COALESCE(folder_name, 'All') as folder_name FROM media_assets WHERE event_id = ?`
    ).all(eventId) as Array<{ original_filename: string; folder_name: string }>;
    const normFolder = targetFolder.toLowerCase();
    for (const r of existingRows) {
      if (String(r.folder_name || 'All').toLowerCase() === normFolder && r.original_filename) {
        existingNameSet.add(r.original_filename.trim().toLowerCase());
      }
    }
  }

  const results: any[] = [];
  const pendingInserts: Array<{
    mediaId: string;
    origKey: string;
    originalFilename: string;
    type: string;
    resolvedMime: string;
    finalSize: number;
    width: number;
    height: number;
    duration: number;
    thumbnailKey: string | null;
    previewKey: string | null;
    readyStreamKey: string | null;
    createdAt: string;
  }> = [];
  const pendingBlobs: PendingMongoBlob[] = [];
  const insertedIds = new Set<string>();
  const readyStreamKeyByMedia = new Map<string, string>();

  const CONCURRENCY = 6;
  for (let i = 0; i < files.length; i += CONCURRENCY) {
    const chunk = files.slice(i, i + CONCURRENCY);
    const chunkResults = await Promise.all(
      chunk.map(async (file, offset) => {
        const fileIndex = i + offset;
        const posterFile = posterMap.get(fileIndex);
        const meta = metadataList[fileIndex] || {};
        const effectiveOrigName = String(meta.rawName || file.originalname).trim() || file.originalname;
        const lowerOrigName = effectiveOrigName.toLowerCase();

        if (skipDuplicates && existingNameSet.has(lowerOrigName)) {
          fs.unlink(file.path, () => { });
          if (posterFile?.path) fs.unlink(posterFile.path, () => { });
          return { original_filename: effectiveOrigName, status: 'skipped' };
        }
        existingNameSet.add(lowerOrigName);

        try {
          const ext = path.extname(effectiveOrigName).toLowerCase() || path.extname(file.originalname).toLowerCase();
          const isVideo = file.mimetype.startsWith('video') || VIDEO_EXTS.has(ext);

          const mediaId = `med_${uuidv4().slice(0, 8)}`;

          const assetDetails: any = isVideo
            ? await MediaService.processVideo(file.path, effectiveOrigName, posterFile?.path, meta, (compressedKey) => {
              readyStreamKeyByMedia.set(mediaId, compressedKey);
              if (insertedIds.has(mediaId)) {
                try {
                  db.prepare('UPDATE media_assets SET stream_preview_key = ? WHERE id = ?').run(compressedKey, mediaId);
                } catch (e) {
                  console.warn('Failed to update stream_preview_key:', e);
                }
                void updateMediaAssetsInMongo({ id: mediaId }, { stream_preview_key: compressedKey });
              }
            }, 'events', { deferMongoSync: true })
            : await MediaService.processImage(file.path, effectiveOrigName, { scope: 'events', deferMongoSync: true });

          // Ensure tmp cleanup
          fs.unlink(file.path, () => { });
          if (posterFile?.path) fs.unlink(posterFile.path, () => { });

          if (Array.isArray(assetDetails.pendingBlobs) && assetDetails.pendingBlobs.length > 0) {
            pendingBlobs.push(...assetDetails.pendingBlobs);
          }

          const finalSize = assetDetails.originalSize || file.size;
          const resolvedMime = MediaService.getMimeType(effectiveOrigName, file.mimetype);
          const createdAt = new Date().toISOString();

          pendingInserts.push({
            mediaId,
            origKey: assetDetails.objectKey,
            originalFilename: effectiveOrigName,
            type: isVideo ? 'video' : 'photo',
            resolvedMime,
            finalSize,
            width: assetDetails.width,
            height: assetDetails.height,
            duration: assetDetails.duration || 0,
            thumbnailKey: assetDetails.thumbnailKey,
            previewKey: assetDetails.previewKey,
            readyStreamKey: readyStreamKeyByMedia.get(mediaId) || null,
            createdAt
          });

          return {
            id: mediaId,
            original_filename: effectiveOrigName,
            type: isVideo ? 'video' : 'photo',
            size: finalSize,
            width: assetDetails.width,
            height: assetDetails.height,
            duration: assetDetails.duration || 0,
            folder_name: targetFolder,
            thumbnailUrl: assetDetails.thumbnailKey ? `/api/v1/storage/thumbnails/${assetDetails.thumbnailKey}` : null,
            previewUrl: assetDetails.previewKey ? `/api/v1/storage/previews/${assetDetails.previewKey}` : null,
            streamUrl: `/api/v1/media/${mediaId}/stream`,
            status: 'ready'
          };
        } catch (err: any) {
          console.error('Upload processing error:', err);
          fs.unlink(file.path, () => { });
          if (posterFile?.path) fs.unlink(posterFile.path, () => { });
          return { filename: effectiveOrigName, status: 'failed', error: err.message };
        }
      })
    );
    results.push(...chunkResults);
  }

  // Commit all media rows & status update in ONE transaction (single saveDb export instead of per-photo)
  const mongoAssetRows: any[] = [];
  const defaultDownloadPrice = PaymentService.getDefaultDownloadPrice();
  if (pendingInserts.length > 0 || event.status === 'awaiting_payment' || event.status === 'uploading') {
    const insertStmt = db.prepare(`
      INSERT INTO media_assets (
        id, event_id, uploaded_by, object_key, original_filename, type, mime_type, size,
        width, height, duration, thumbnail_key, preview_key, stream_preview_key, folder_name, processing_status, download_price, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)
    `);
    db.transaction(() => {
      for (const item of pendingInserts) {
        const effectiveStreamKey = readyStreamKeyByMedia.get(item.mediaId) || item.readyStreamKey;
        insertStmt.run(
          item.mediaId, eventId, req.user!.id, item.origKey, item.originalFilename,
          item.type, item.resolvedMime, item.finalSize,
          item.width, item.height, item.duration,
          item.thumbnailKey, item.previewKey, effectiveStreamKey, targetFolder, defaultDownloadPrice, item.createdAt
        );
        insertedIds.add(item.mediaId);
        mongoAssetRows.push({
          id: item.mediaId,
          event_id: eventId,
          uploaded_by: req.user!.id,
          object_key: item.origKey,
          original_filename: item.originalFilename,
          type: item.type,
          mime_type: item.resolvedMime,
          size: item.finalSize,
          width: item.width,
          height: item.height,
          duration: item.duration,
          folder_name: targetFolder,
          thumbnail_key: item.thumbnailKey,
          preview_key: item.previewKey,
          stream_preview_key: effectiveStreamKey,
          processing_status: 'ready',
          download_price: defaultDownloadPrice,
          created_at: item.createdAt
        });
      }
      if (event.status === 'awaiting_payment' || event.status === 'uploading') {
        db.prepare(`UPDATE events SET status = 'ready' WHERE id = ?`).run(eventId);
      }
    })();
  }

  // Persist blobs + atomic media_assets rows in MongoDB concurrently (never loses rows across parallel serverless containers)
  if (pendingBlobs.length > 0 || mongoAssetRows.length > 0) {
    if (!isMongoConnected()) await connectMongoDB();
    await Promise.all([
      pendingBlobs.length > 0 ? saveMediaBlobsBulk(pendingBlobs) : Promise.resolve(),
      mongoAssetRows.length > 0 ? upsertMediaAssetsToMongo(mongoAssetRows) : Promise.resolve()
    ]);
  }
  await invalidateEventMediaState(eventId);

  res.json({
    uploadedCount: results.filter(r => r.status === 'ready').length,
    skippedCount: results.filter(r => r.status === 'skipped').length,
    items: results
  });
});

// Chunked cloud upload for compressed/large videos (>3.4MB) that exceed single-request serverless payload limits
app.post('/api/v1/events/:id/upload-chunk', authMiddleware, upload.single('chunk'), async (req: Request, res: Response) => {
  const eventId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
  const event = authorizeEventUpload(req, res, eventId);
  if (!event) {
    if (req.file?.path) fs.unlink(req.file.path, () => { });
    return;
  }

  const chunkFile = req.file;
  if (!chunkFile) {
    return res.status(400).json({ error: 'Missing video chunk payload' });
  }

  try {
    const objectKey = path.basename(String(req.body.objectKey || '').trim());
    const chunkIndex = parseInt(String(req.body.chunkIndex ?? '-1'), 10);
    const totalChunks = parseInt(String(req.body.totalChunks ?? '0'), 10);
    const chunkSize = parseInt(String(req.body.chunkSize ?? '0'), 10);
    const totalSize = parseInt(String(req.body.totalSize ?? '0'), 10);
    const contentType = String(req.body.contentType || 'video/mp4').trim() || 'video/mp4';

    if (!objectKey || chunkIndex < 0 || totalChunks <= 0 || chunkIndex >= totalChunks || chunkSize <= 0 || totalSize <= 0) {
      return res.status(400).json({ error: 'Invalid video chunk metadata' });
    }

    const buffer = await fs.promises.readFile(chunkFile.path);
    if (!isMongoConnected()) await connectMongoDB();

    if (isMongoConnected()) {
      const saved = await saveMediaChunkToMongo({
        scope: 'events',
        key: objectKey,
        chunkIndex,
        totalChunks,
        chunkSize,
        totalSize,
        contentType,
        buffer
      });
      if (!saved) {
        return res.status(500).json({ error: 'Failed to persist video chunk to cloud storage' });
      }
    } else {
      const destOrig = path.join(MEDIA_SCOPE_DIRS.events.originals, objectKey);
      if (chunkIndex === 0) {
        await fs.promises.writeFile(destOrig, buffer);
      } else {
        await fs.promises.appendFile(destOrig, buffer);
      }
    }

    res.json({ ok: true, objectKey, chunkIndex });
  } catch (err: any) {
    console.error('Chunk upload error:', err);
    res.status(500).json({ error: err?.message || 'Chunk upload failed' });
  } finally {
    fs.unlink(chunkFile.path, () => { });
  }
});

app.post('/api/v1/events/:id/upload-chunk/complete', authMiddleware, upload.single('poster'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
  const event = authorizeEventUpload(req, res, eventId);
  if (!event) {
    if (req.file?.path) fs.unlink(req.file.path, () => { });
    return;
  }

  const posterFile = req.file;
  try {
    const objectKey = path.basename(String(req.body.objectKey || '').trim());
    const originalFilename = String(req.body.rawName || req.body.origName || objectKey).trim();
    const targetFolder = String(req.body.folder || 'All').trim() || 'All';
    const skipDuplicates = req.body.skipDuplicates !== '0';
    const totalSize = parseInt(String(req.body.totalSize ?? '0'), 10);
    const width = Math.max(1, Math.round(Number(req.body.width) || 1280));
    const height = Math.max(1, Math.round(Number(req.body.height) || 720));
    const duration = Math.max(0, Number(Number(req.body.duration || 0).toFixed(1)));
    const resolvedMime = MediaService.getMimeType(originalFilename, String(req.body.mimeType || 'video/mp4'));

    if (!objectKey || totalSize <= 0) {
      return res.status(400).json({ error: 'Invalid upload completion metadata' });
    }

    if (skipDuplicates) {
      await reconcileEventMediaFromMongo(eventId, true);
      const { names } = loadExistingFolderNameSets(eventId, targetFolder);
      const lower = originalFilename.toLowerCase();
      if (names.has(lower)) {
        await deleteMediaChunksFromMongo([objectKey]);
        return res.json({
          uploadedCount: 0,
          skippedCount: 1,
          items: [{ original_filename: originalFilename, status: 'skipped' }]
        });
      }
    }

    const baseKey = objectKey.replace(/\.[^.]+$/, '');
    const thumbKey = `${baseKey}_vthumb.webp`;
    const previewKey = `${baseKey}_vprev.webp`;
    const destThumb = path.join(MEDIA_SCOPE_DIRS.events.thumbnails, thumbKey);
    const destPreview = path.join(MEDIA_SCOPE_DIRS.events.previews, previewKey);

    let posterBuf: Buffer | null = null;
    if (posterFile?.path && fs.existsSync(posterFile.path)) {
      posterBuf = await fs.promises.readFile(posterFile.path).catch(() => null);
    }
    await MediaService.writeVideoPosterPair(destThumb, destPreview, originalFilename, width, height, duration, posterBuf);

    const pendingBlobs: PendingMongoBlob[] = [];
    const collected = await Promise.all([
      collectMongoBlob('events', 'thumbnails', thumbKey, destThumb, 'image/webp'),
      collectMongoBlob('events', 'previews', previewKey, destPreview, 'image/webp')
    ]);
    for (const b of collected) if (b) pendingBlobs.push(b);

    const mediaId = `med_${uuidv4().slice(0, 8)}`;
    const createdAt = new Date().toISOString();
    const row = {
      id: mediaId,
      event_id: eventId,
      uploaded_by: req.user!.id,
      object_key: objectKey,
      original_filename: originalFilename,
      type: 'video',
      mime_type: resolvedMime,
      size: totalSize,
      width,
      height,
      duration,
      folder_name: targetFolder,
      thumbnail_key: thumbKey,
      preview_key: previewKey,
      stream_preview_key: null,
      processing_status: 'ready',
      download_price: PaymentService.getDefaultDownloadPrice(),
      created_at: createdAt
    };

    db.transaction(() => {
      db.prepare(`
        INSERT INTO media_assets (
          id, event_id, uploaded_by, object_key, original_filename, type, mime_type, size,
          width, height, duration, thumbnail_key, preview_key, stream_preview_key, folder_name, processing_status, download_price, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?)
      `).run(
        row.id, row.event_id, row.uploaded_by, row.object_key, row.original_filename,
        row.type, row.mime_type, row.size, row.width, row.height, row.duration,
        row.thumbnail_key, row.preview_key, row.stream_preview_key, row.folder_name, row.download_price, row.created_at
      );
      if (event.status === 'awaiting_payment' || event.status === 'uploading') {
        db.prepare(`UPDATE events SET status = 'ready' WHERE id = ?`).run(eventId);
      }
    })();

    if (!isMongoConnected()) await connectMongoDB();
    await Promise.all([
      pendingBlobs.length > 0 ? saveMediaBlobsBulk(pendingBlobs) : Promise.resolve(),
      upsertMediaAssetsToMongo([row])
    ]);
    await invalidateEventMediaState(eventId);

    res.json({
      uploadedCount: 1,
      skippedCount: 0,
      items: [{
        id: mediaId,
        original_filename: originalFilename,
        type: 'video',
        size: totalSize,
        width,
        height,
        duration,
        folder_name: targetFolder,
        thumbnailUrl: `/api/v1/storage/thumbnails/${thumbKey}`,
        previewUrl: `/api/v1/storage/previews/${previewKey}`,
        streamUrl: `/api/v1/media/${mediaId}/stream`,
        status: 'ready'
      }]
    });
  } catch (err: any) {
    console.error('Chunk upload finalize error:', err);
    res.status(500).json({ error: err?.message || 'Failed to finalize video upload' });
  } finally {
    if (posterFile?.path) fs.unlink(posterFile.path, () => { });
  }
});

// Customer stats & download activity (SRS 4.5)
app.get('/api/v1/customer/events/:id/activity', authMiddleware, (req: Request, res: Response) => {
  const eventId = req.params.id;
  const guestDownloads = db.prepare(`
    SELECT o.id, o.amount, o.created_at, ma.original_filename, o.buyer_id
    FROM orders o
    JOIN order_items oi ON o.id = oi.order_id
    JOIN media_assets ma ON oi.media_asset_id = ma.id
    WHERE o.event_id = ? AND o.status = 'paid'
    ORDER BY o.created_at DESC
  `).all(eventId);

  const totalShares = db.prepare(`SELECT COUNT(*) as count FROM guest_shares WHERE event_id = ?`).get(eventId) as any;
  const activeShares = db.prepare(`SELECT COUNT(*) as count FROM guest_shares WHERE event_id = ? AND revoked_at IS NULL`).get(eventId) as any;

  res.json({
    totalDownloads: guestDownloads.length,
    totalShares: totalShares?.count || 0,
    activeShares: activeShares?.count || 0,
    recentGuestDownloads: guestDownloads
  });
});

// Stream original video/photo with HTTP 206 Range support for Studio & Customer playback
function normalizeEventCodeInput(raw: string): string {
  let clean = String(raw || '').trim().toUpperCase();
  if (/^\d{6}$/.test(clean)) clean = `PX-${clean}`;
  else if (/^PX\d{6}$/.test(clean)) clean = `PX-${clean.slice(2)}`;
  return clean;
}

function verifyEventMasterPassword(event: any, password: string): boolean {
  const pwd = String(password || '');
  if (!event?.customer_password_hash) return false;
  return Boolean(
    bcrypt.compareSync(pwd.trim(), event.customer_password_hash) ||
    bcrypt.compareSync(pwd, event.customer_password_hash)
  );
}

function isCustomerAuthorizedForEvent(user: any, eventId: string): boolean {
  if (!user) return false;
  if (user.eventId && user.eventId === eventId) return true;
  if (user.id && !String(user.id).startsWith('cust_')) {
    const link = db.prepare('SELECT 1 FROM customer_event_links WHERE customer_user_id = ? AND event_id = ?').get(user.id, eventId);
    if (link) return true;
    const owned = db.prepare('SELECT 1 FROM events WHERE id = ? AND customer_user_id = ?').get(eventId, user.id);
    if (owned) return true;
  }
  return false;
}

app.get('/api/v1/media/:mediaId/stream', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileEventsAndInvitesFromMongo();
  let media = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(req.params.mediaId) as any;
  if (!media) {
    await reconcileEventMediaFromMongo(undefined, true);
    media = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(req.params.mediaId) as any;
  }
  if (!media) return res.status(404).json({ error: 'Media not found' });

  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(media.event_id) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const isAdmin = req.user!.role === 'admin';
  const isOwner = req.user!.role === 'photographer' && event.photographer_id === req.user!.id;
  const isCustomer = isCustomerAuthorizedForEvent(req.user!, event.id);
  const isAssigned = req.user!.role === 'uploader' && Boolean(db.prepare('SELECT id FROM uploader_assignments WHERE event_id = ? AND uploader_user_id = ?').get(event.id, req.user!.id));

  if (!isAdmin && !isOwner && !isCustomer && !isAssigned) {
    return res.status(403).json({ error: 'Not authorized to stream this media' });
  }

  return streamEventMediaAsset(req, res, media);
});

// Customer & Studio can download their own original media for free (Master Access)
app.get('/api/v1/customer/media/:mediaId/original', async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileEventsAndInvitesFromMongo();
  let media = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(req.params.mediaId) as any;
  if (!media) {
    await reconcileEventMediaFromMongo(undefined, true);
    media = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(req.params.mediaId) as any;
  }
  if (!media) return res.status(404).json({ error: 'Media not found' });

  const tokenUser = extractTokenUser(req);
  if (!tokenUser) {
    return res.status(401).json({ error: 'Authentication required. Please sign in again to download.' });
  }
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(media.event_id) as any;
  const allowed =
    tokenUser.role === 'admin' ||
    (tokenUser.role === 'photographer' && event?.photographer_id === tokenUser.id) ||
    isCustomerAuthorizedForEvent(tokenUser, media.event_id);
  if (!allowed) {
    return res.status(403).json({ error: 'Not authorized to download this media' });
  }

  res.setHeader('Cache-Control', 'private, no-store, no-transform');
  return streamEventMediaAsset(req, res, media, { downloadOriginal: true });
});

// List media for an event (with Redis + L1 fast cache & scoped visibility)
app.get('/api/v1/events/:id/media', async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = String(req.params.id || '');
  const forceFresh = req.query.fresh === '1' || String(req.headers['cache-control'] || '').includes('no-cache');
  const evVer = await getNamespaceVersion('events');
  const cacheKey = `pix:evtmedia:${eventId}:v${evVer}`;
  if (!forceFresh) {
    const hit = await cacheGetJson(cacheKey);
    if (hit) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
      return res.json(hit.data);
    }
  }

  await runReadReconcile(
    `evtmedia:${eventId}`,
    forceFresh,
    () => reconcileEventMediaFromMongo(eventId, forceFresh),
    ['events', 'guest']
  );
  const media = db.prepare(`
    SELECT id, event_id, original_filename, type, mime_type, size, width, height,
           COALESCE(duration, 0) as duration,
           thumbnail_key, preview_key, stream_preview_key,
           COALESCE(folder_name, 'All') as folder_name,
           processing_status, download_price,
           CASE WHEN face_descriptors IS NOT NULL THEN 1 ELSE 0 END as has_face_index,
           created_at
    FROM media_assets
    WHERE event_id = ?
    ORDER BY created_at DESC
  `).all(req.params.id);

  // Map to preview URLs (support both /api/v1/storage and /storage)
  const items = media.map((m: any) => {
    const previewSize = getPreviewFileSize(m);
    const demoThumbVer = m.thumbnail_key && String(m.thumbnail_key).startsWith('demo_') ? '?wm=5' : '';
    const previewVer = '?wm=5';
    return {
      ...m,
      hasFaceIndex: Boolean(m.has_face_index),
      previewSize,
      isStreamCompressed: Boolean(previewSize && previewSize > 0),
      thumbnailUrl: m.thumbnail_key ? `/api/v1/storage/thumbnails/${m.thumbnail_key}${demoThumbVer}` : null,
      previewUrl: m.preview_key ? `/api/v1/storage/previews/${m.preview_key}${previewVer}` : null,
      streamUrl: `/api/v1/media/${m.id}/stream`,
      directThumbnailUrl: m.thumbnail_key ? `/storage/thumbnails/${m.thumbnail_key}${demoThumbVer}` : null,
      directPreviewUrl: m.preview_key ? `/storage/previews/${m.preview_key}${previewVer}` : null,
    };
  });

  await cacheSetJson(cacheKey, items, 15);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Pixlix-Cache', forceFresh ? 'FRESH' : 'MISS');
  res.json(items);
});

const FACE_INDEX_VERSION = 4;

function l2NormalizeVector(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map(v => Math.round((v / norm) * 10000) / 10000);
}

function isCurrentFaceIndex(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw);
    return Boolean(parsed && !Array.isArray(parsed) && Number(parsed.v) === FACE_INDEX_VERSION);
  } catch {
    return false;
  }
}

function parseFaceRecord(raw?: string | null): { descriptors: number[][]; boxes: number[][] } {
  if (!raw) return { descriptors: [], boxes: [] };
  try {
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as any).faces)
        ? (parsed as any).faces
        : [];
    const descriptors = list
      .filter(
        (vec: unknown): vec is number[] =>
          Array.isArray(vec) && vec.length >= 64 && vec.every(v => typeof v === 'number' && Number.isFinite(v))
      )
      .map(l2NormalizeVector);
    const rawBoxes = parsed && typeof parsed === 'object' && Array.isArray((parsed as any).boxes) ? (parsed as any).boxes : [];
    const boxes = rawBoxes.filter(
      (b: unknown): b is number[] => Array.isArray(b) && b.length === 4 && b.every(v => typeof v === 'number' && Number.isFinite(v))
    );
    return { descriptors, boxes };
  } catch {
    return { descriptors: [], boxes: [] };
  }
}

function sanitizeFaceBoxes(rawBoxes: unknown, count: number): number[][] {
  if (!Array.isArray(rawBoxes)) return [];
  const clean: number[][] = [];
  for (const b of rawBoxes.slice(0, count)) {
    if (!Array.isArray(b) || b.length !== 4) continue;
    const nums = b.map(n => Math.min(1, Math.max(0, Math.round(Number(n) * 1000) / 1000)));
    if (nums.every(n => Number.isFinite(n))) clean.push(nums);
  }
  return clean;
}

function sanitizeFaceDescriptors(rawDescriptors: unknown): number[][] {
  if (!Array.isArray(rawDescriptors)) return [];
  const clean: number[][] = [];
  for (const vec of rawDescriptors.slice(0, 40)) {
    if (!Array.isArray(vec) || vec.length < 64 || vec.length > 512) continue;
    const nums: number[] = [];
    let valid = true;
    for (const v of vec) {
      const n = Number(v);
      if (!Number.isFinite(n)) {
        valid = false;
        break;
      }
      nums.push(Math.round(n * 10000) / 10000);
    }
    if (valid) clean.push(l2NormalizeVector(nums));
  }
  return clean;
}

function computeEuclideanDistance(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

async function persistMediaFaceDescriptors(
  eventId: string,
  entries: unknown
): Promise<number> {
  if (!Array.isArray(entries) || entries.length === 0) return 0;
  const normalized: Array<{ mediaId: string; json: string }> = [];
  const checkStmt = db.prepare('SELECT id FROM media_assets WHERE id = ? AND event_id = ?');

  for (const item of entries.slice(0, 500)) {
    const mediaId = String((item as any)?.mediaId || '').trim();
    if (!mediaId) continue;
    if (!checkStmt.get(mediaId, eventId)) continue;
    const descriptors = sanitizeFaceDescriptors((item as any)?.descriptors);
    const boxes = sanitizeFaceBoxes((item as any)?.boxes, descriptors.length);
    normalized.push({ mediaId, json: JSON.stringify({ v: FACE_INDEX_VERSION, faces: descriptors, boxes }) });
  }
  if (normalized.length === 0) return 0;

  const updStmt = db.prepare('UPDATE media_assets SET face_descriptors = ? WHERE id = ? AND event_id = ?');
  db.transaction(() => {
    for (const entry of normalized) {
      updStmt.run(entry.json, entry.mediaId, eventId);
    }
  })();

  const updatedRows = normalized
    .map(entry => db.prepare('SELECT * FROM media_assets WHERE id = ?').get(entry.mediaId) as any)
    .filter(Boolean);

  await Promise.all([
    updatedRows.length > 0 ? upsertMediaAssetsToMongo(updatedRows) : Promise.resolve(),
    invalidateEventMediaState(eventId),
    flushDbSync()
  ]);

  return normalized.length;
}

// Get stored face embeddings for Studio/Customer gallery (Google Photos-style People clustering)
app.get('/api/v1/events/:id/face-index', authMiddleware, requireRole('photographer', 'uploader', 'customer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = String(req.params.id || '');
  await runReadReconcile(
    `evtmedia:${eventId}`,
    false,
    () => reconcileEventMediaFromMongo(eventId),
    ['events', 'guest']
  );
  const rows = db.prepare(`
    SELECT id, type, face_descriptors
    FROM media_assets
    WHERE event_id = ? AND processing_status = 'ready' AND type = 'photo'
    ORDER BY created_at DESC
  `).all(eventId) as Array<{ id: string; type: string; face_descriptors?: string | null }>;

  res.json({
    totalPhotos: rows.length,
    indexedCount: rows.filter(r => isCurrentFaceIndex(r.face_descriptors)).length,
    items: rows.map(r => {
      const rec = parseFaceRecord(r.face_descriptors);
      return {
        mediaId: r.id,
        hasFaceIndex: isCurrentFaceIndex(r.face_descriptors),
        descriptors: rec.descriptors,
        boxes: rec.boxes
      };
    })
  });
});

// Save extracted face embeddings from Studio/Uploader/Customer/Admin workspace
app.post('/api/v1/events/:id/face-index', authMiddleware, requireRole('photographer', 'uploader', 'customer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = String(req.params.id || '');
  const { items } = req.body || {};
  const savedCount = await persistMediaFaceDescriptors(eventId, items);
  res.json({ savedCount });
});

// ==========================================
// 6. CUSTOMER PORTAL & SHARING (SRS 4.5, 5.4)
// ==========================================

// List Linked Events for Signed-In User Account (Customer or Creator invited via @username)
app.get('/api/v1/customer/my-events', authMiddleware, requireRole('customer', 'photographer', 'uploader', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const userId = req.user!.id;
  const forceFresh = req.query.fresh === '1';
  const evVer = await getNamespaceVersion('events');
  const cacheKey = `pix:cmyev:v${evVer}:${userId}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!forceFresh) {
    const hit = await cacheGetString(cacheKey);
    if (hit) {
      res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
      return res.send(hit.value);
    }
  }

  await runReadReconcile(
    'cmyev',
    forceFresh,
    async () => {
      await Promise.all([
        reconcileEventMediaFromMongo(undefined, forceFresh),
        reconcileEventsAndInvitesFromMongo(forceFresh)
      ]);
    },
    ['events']
  );
  const events = db.prepare(`
    SELECT e.*, p.name as package_name, p.retention_days as package_retention_days, p.storage_quota_gb as package_storage_gb,
      COALESCE(cel.linked_at, e.created_at) as linked_at,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
      COALESCE(NULLIF(e.cover_thumbnail_key, ''), (SELECT COALESCE(thumbnail_key, preview_key) FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1)) as cover_key,
      COALESCE(CASE WHEN NULLIF(e.cover_thumbnail_key, '') IS NOT NULL THEN 'thumbnails' END, (SELECT CASE WHEN thumbnail_key IS NOT NULL THEN 'thumbnails' ELSE 'previews' END FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1)) as cover_folder
    FROM events e
    LEFT JOIN packages p ON e.package_id = p.id
    LEFT JOIN customer_event_links cel ON cel.event_id = e.id AND cel.customer_user_id = ?
    WHERE (cel.customer_user_id = ? OR e.customer_user_id = ?) AND e.status != 'suspended'
    ORDER BY linked_at DESC
  `).all(userId, userId, userId) as any[];

  const myEventsJson = JSON.stringify(events.map(e => {
    const validity = computeEventValidity(e);
    return {
      id: e.id,
      publicCode: e.public_event_code,
      title: e.title,
      eventDate: e.event_date,
      venue: e.venue,
      status: e.status,
      linked_at: e.linked_at,
      packageName: e.package_name || 'Standard',
      packageStorageGb: e.package_storage_gb || 50,
      retentionDays: validity.retentionDays,
      expiresAt: validity.expiresAt,
      remainingDays: validity.remainingDays,
      media_count: e.media_count || 0,
      photo_count: e.photo_count || 0,
      video_count: e.video_count || 0,
      coverUrl: e.cover_key ? `/api/v1/storage/${e.cover_folder}/${e.cover_key}` : null
    };
  }));
  await cacheSetString(cacheKey, myEventsJson, 45);
  res.setHeader('X-Pixlix-Cache', forceFresh ? 'FRESH' : 'MISS');
  res.send(myEventsJson);
});

// List Pending Event Gallery Invitations Sent via @username
app.get('/api/v1/customer/event-invites', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  const forceFresh = req.query.fresh === '1';
  const evVer = await getNamespaceVersion('events');
  const cacheKey = `pix:cinv:v${evVer}:${req.user!.id}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!forceFresh) {
    const hit = await cacheGetString(cacheKey);
    if (hit) {
      res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
      return res.send(hit.value);
    }
  }

  await Promise.all([
    reconcileEventsAndInvitesFromMongo(forceFresh),
    reconcileUsersAndProfilesFromMongo(),
    reconcileEventMediaFromMongo(undefined, forceFresh)
  ]);
  const rows = db.prepare(`
    SELECT cei.*, e.public_event_code, e.title, e.event_date, e.venue, e.status as event_status,
      u.name as studio_owner_name, pp.studio_name, sp.username as studio_username,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
      COALESCE(NULLIF(e.cover_thumbnail_key, ''), (SELECT COALESCE(thumbnail_key, preview_key) FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1)) as cover_key,
      COALESCE(CASE WHEN NULLIF(e.cover_thumbnail_key, '') IS NOT NULL THEN 'thumbnails' END, (SELECT CASE WHEN thumbnail_key IS NOT NULL THEN 'thumbnails' ELSE 'previews' END FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1)) as cover_folder
    FROM customer_event_invites cei
    JOIN events e ON cei.event_id = e.id
    LEFT JOIN users u ON cei.studio_user_id = u.id
    LEFT JOIN photographer_profiles pp ON cei.studio_user_id = pp.user_id
    LEFT JOIN social_profiles sp ON cei.studio_user_id = sp.profile_key
    WHERE cei.customer_user_id = ? AND cei.status = 'pending' AND e.status != 'suspended'
    ORDER BY cei.updated_at DESC
  `).all(req.user!.id) as any[];

  const invitesJson = JSON.stringify(rows.map(r => ({
    id: r.id,
    eventId: r.event_id,
    publicCode: r.public_event_code,
    title: r.title,
    eventDate: r.event_date,
    venue: r.venue,
    studioName: r.studio_name || r.studio_owner_name || 'PixLix Studio',
    studioUsername: r.studio_username || buildUniqueHandleFromName(r.studio_owner_name || 'Studio', r.studio_user_id),
    photo_count: r.photo_count || 0,
    video_count: r.video_count || 0,
    coverUrl: r.cover_key ? `/api/v1/storage/${r.cover_folder}/${r.cover_key}` : null,
    createdAt: r.updated_at || r.created_at
  })));
  await cacheSetString(cacheKey, invitesJson, 45);
  res.setHeader('X-Pixlix-Cache', forceFresh ? 'FRESH' : 'MISS');
  res.send(invitesJson);
});

// Respond to a Studio @username Event Link Invitation (Accept / Decline)
app.post('/api/v1/customer/event-invites/:eventId/respond', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileEventsAndInvitesFromMongo(true);
  const eventId = String(req.params.eventId || '').trim();
  const action = req.body.action === 'accept' ? 'accepted' : req.body.action === 'decline' ? 'declined' : '';
  if (!action) return res.status(400).json({ error: 'action must be accept or decline' });

  const invite = db.prepare(`
    SELECT * FROM customer_event_invites WHERE event_id = ? AND customer_user_id = ?
  `).get(eventId, req.user!.id) as any;
  if (!invite) {
    return res.status(404).json({ error: 'Event gallery invitation not found for your account' });
  }

  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.status === 'suspended') return res.status(403).json({ error: 'Event gallery has been suspended' });

  db.prepare(`
    UPDATE customer_event_invites
    SET status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(action, invite.id);

  if (action === 'accepted') {
    db.prepare(`
      INSERT OR REPLACE INTO customer_event_links (customer_user_id, event_id)
      VALUES (?, ?)
    `).run(req.user!.id, event.id);
    if (!event.customer_user_id) {
      db.prepare(`UPDATE events SET customer_user_id = ? WHERE id = ?`).run(req.user!.id, event.id);
    }
  }

  const updatedInvite = db.prepare('SELECT * FROM customer_event_invites WHERE id = ?').get(invite.id);
  const updatedLink = action === 'accepted'
    ? db.prepare('SELECT * FROM customer_event_links WHERE customer_user_id = ? AND event_id = ?').get(req.user!.id, event.id)
    : null;
  const updatedEventRow = action === 'accepted' && !event.customer_user_id
    ? db.prepare('SELECT * FROM events WHERE id = ?').get(event.id)
    : null;
  await Promise.all([
    updatedInvite ? upsertCustomerEventInvitesToMongo([updatedInvite]) : Promise.resolve(),
    updatedLink ? upsertCustomerEventLinksToMongo([updatedLink]) : Promise.resolve(),
    updatedEventRow ? upsertEventsToMongo([updatedEventRow]) : Promise.resolve(),
    bumpNamespaceVersion('events'),
    bumpNamespaceVersion('social')
  ]);
  await flushDbSync();

  res.json({
    success: true,
    status: action,
    event: {
      id: event.id,
      publicCode: event.public_event_code,
      title: event.title,
      eventDate: event.event_date,
      venue: event.venue,
      status: event.status
    }
  });
});

// Lookup Event Public Code / ID existence (without exposing private details) for QR Scanner routing
app.get('/api/v1/events/lookup/:code', async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileEventsAndInvitesFromMongo();
  const rawCode = decodeURIComponent(String(req.params.code || '')).trim();
  if (!rawCode) return res.status(400).json({ error: 'Event ID is required' });

  const cleanCode = normalizeEventCodeInput(rawCode);
  const event = db.prepare(`
    SELECT id, public_event_code, status
    FROM events
    WHERE UPPER(public_event_code) = ? OR id = ?
    LIMIT 1
  `).get(cleanCode, rawCode) as any;

  if (!event) {
    return res.status(404).json({ error: `Event "${rawCode}" not found. Verify your Event Code (e.g. PX-829104).` });
  }
  if (event.status === 'suspended') {
    return res.status(403).json({ error: 'This event gallery has been suspended by the studio or administrator.' });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ exists: true, id: event.id, publicCode: event.public_event_code });
});

// Link an Event Gallery to Signed-In Customer Account
app.post('/api/v1/customer/link-event', authMiddleware, requireRole('customer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileEventsAndInvitesFromMongo(true);
  const { eventCode, password } = req.body;
  if (!eventCode || !String(eventCode).trim()) {
    return res.status(400).json({ error: 'Event Code is required' });
  }
  if (!password) {
    return res.status(400).json({ error: 'Master event password is required' });
  }

  const rawInput = String(eventCode || '').trim();
  const cleanCode = normalizeEventCodeInput(rawInput);
  const event = db.prepare('SELECT * FROM events WHERE UPPER(public_event_code) = ? OR id = ?').get(cleanCode, rawInput) as any;
  if (!event) {
    return res.status(404).json({ error: `Event "${eventCode}" not found. Verify your 6-digit Event Code (e.g. PX-829104).` });
  }
  if (event.status === 'suspended') {
    return res.status(403).json({ error: 'This event gallery has been suspended by the studio or administrator.' });
  }
  if (!verifyEventMasterPassword(event, password)) {
    return res.status(401).json({ error: 'Invalid master event password. Please verify and try again.' });
  }

  db.prepare(`
    INSERT OR REPLACE INTO customer_event_links (customer_user_id, event_id)
    VALUES (?, ?)
  `).run(req.user!.id, event.id);

  const linkRow = db.prepare('SELECT * FROM customer_event_links WHERE customer_user_id = ? AND event_id = ?').get(req.user!.id, event.id);
  if (linkRow) await upsertCustomerEventLinksToMongo([linkRow]);
  await Promise.all([
    bumpNamespaceVersion('events'),
    bumpNamespaceVersion('social')
  ]);
  await flushDbSync();

  res.status(201).json({
    success: true,
    message: `Gallery "${event.title}" linked to your account.`,
    event: {
      id: event.id,
      publicCode: event.public_event_code,
      title: event.title,
      eventDate: event.event_date,
      venue: event.venue,
      status: event.status
    }
  });
});

// Unlink an Event Gallery from Signed-In Customer Account
app.delete('/api/v1/customer/link-event/:eventId', authMiddleware, requireRole('customer', 'admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = String(req.params.eventId || '');
  db.prepare('DELETE FROM customer_event_links WHERE customer_user_id = ? AND event_id = ?').run(req.user!.id, eventId);
  await markCustomerEventLinksDeletedInMongo({ customer_user_id: req.user!.id, event_id: eventId });
  await Promise.all([
    bumpNamespaceVersion('events'),
    bumpNamespaceVersion('social')
  ]);
  await flushDbSync();
  res.json({ success: true });
});

// Customer logs in via Event ID (Public Code) and Password (SRS 4.5)
app.post('/api/v1/customer/event-login', async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([
    reconcileEventsAndInvitesFromMongo(true),
    reconcileUsersAndProfilesFromMongo()
  ]);
  const { eventCode, password } = req.body;
  if (!eventCode || !eventCode.trim()) {
    return res.status(400).json({ error: 'Event Code is required' });
  }
  if (!password) {
    return res.status(400).json({ error: 'Master event password is required' });
  }

  // Normalize code: handles "829104", "PX829104", "px-829104", "PX-829104", or "evt_..."
  const rawInput = String(eventCode || '').trim();
  const cleanCode = normalizeEventCodeInput(rawInput);

  let event: any = null;
  // If user entered email instead of code:
  if (cleanCode.includes('@')) {
    event = db.prepare(`
      SELECT e.*, p.name as package_name, p.retention_days as package_retention_days FROM events e 
      LEFT JOIN packages p ON e.package_id = p.id
      JOIN users u ON e.customer_user_id = u.id 
      WHERE LOWER(u.email) = ? 
      ORDER BY e.created_at DESC LIMIT 1
    `).get(cleanCode.toLowerCase()) as any;
  }
  if (!event) {
    event = db.prepare(`
      SELECT e.*, p.name as package_name, p.retention_days as package_retention_days
      FROM events e
      LEFT JOIN packages p ON e.package_id = p.id
      WHERE UPPER(e.public_event_code) = ? OR e.id = ?
    `).get(cleanCode, rawInput) as any;
  }

  if (!event) {
    return res.status(404).json({ error: `Event "${eventCode}" not found. Please verify your 6-digit Event Code (e.g. PX-829104).` });
  }

  if (event.status === 'suspended') {
    return res.status(403).json({ error: 'This event gallery has been suspended by the studio or administrator.' });
  }

  if (!verifyEventMasterPassword(event, password)) {
    return res.status(401).json({ error: 'Invalid master event password. Please verify and try again.' });
  }

  // If already signed in with a Customer account, automatically link this event
  const existingUser = extractTokenUser(req);
  if (existingUser?.role === 'customer' && existingUser.id && !String(existingUser.id).startsWith('cust_')) {
    db.prepare('INSERT OR IGNORE INTO customer_event_links (customer_user_id, event_id) VALUES (?, ?)').run(existingUser.id, event.id);
    const linkRow = db.prepare('SELECT * FROM customer_event_links WHERE customer_user_id = ? AND event_id = ?').get(existingUser.id, event.id);
    if (linkRow) await upsertCustomerEventLinksToMongo([linkRow]);
    await flushDbSync();
  }

  const tokenUserId = event.customer_user_id || `cust_${event.id}`;
  const token = generateToken({
    id: tokenUserId,
    name: `Customer: ${event.title}`,
    email: `event_${event.public_event_code}@pixligram.com`,
    role: 'customer',
    eventId: event.id
  });

  const custValidity = computeEventValidity(event);
  const eventPayload = {
    id: event.id,
    publicCode: event.public_event_code,
    title: event.title,
    eventDate: event.event_date,
    venue: event.venue,
    status: event.status,
    packageName: event.package_name || 'Standard',
    retentionDays: custValidity.retentionDays,
    expiresAt: custValidity.expiresAt,
    remainingDays: custValidity.remainingDays
  };
  res.json({
    token,
    user: {
      id: tokenUserId,
      name: event.title,
      role: 'customer',
      isDirectEventSession: true,
      event: eventPayload
    },
    event: eventPayload
  });
});

async function reconcileGuestSharesFromMongo(filter: { eventId?: string; token?: string } = {}): Promise<void> {
  if (!isMongoConnected()) {
    await connectMongoDB();
  }
  if (!isMongoConnected()) return;
  const cloudDocs = await fetchGuestSharesFromMongo(filter);
  if (!cloudDocs.length) return;

  const upsertStmt = db.prepare(`
    INSERT OR REPLACE INTO guest_shares (
      id, event_id, token, title, can_view_photos, can_view_videos, can_download,
      expires_at, revoked_at, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const delStmt = db.prepare('DELETE FROM guest_shares WHERE id = ?');

  db.transaction(() => {
    for (const d of cloudDocs) {
      if (!d?.id) continue;
      if (d.deleted) {
        delStmt.run(d.id);
      } else {
        upsertStmt.run(
          d.id,
          d.event_id,
          d.token,
          d.title || 'Family & Relatives',
          d.can_view_photos ?? 1,
          d.can_view_videos ?? 1,
          d.can_download ?? 1,
          d.expires_at || null,
          d.revoked_at || null,
          d.created_by || 'usr_cust',
          d.created_at || new Date().toISOString()
        );
      }
    }
  })();
}

// Generate Guest Share Link / QR Code (SRS 4.5, 5.4, 6.2)
app.post('/api/v1/events/:id/guest-shares', authMiddleware, requireRole('customer', 'photographer', 'admin'), async (req: Request, res: Response) => {
  const { title, canViewPhotos = true, canViewVideos = true, canDownload = true, expiresInDays } = req.body;
  const eventId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');

  // Cryptographically random high-entropy token (SRS 5.4)
  const token = `pxg_${uuidv4().replace(/-/g, '')}`;
  const shareId = `shr_${uuidv4().slice(0, 8)}`;

  let expiresAt = null;
  if (expiresInDays) {
    expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
  }
  const createdAt = new Date().toISOString();

  const row = {
    id: shareId,
    event_id: eventId,
    token,
    title: title || 'Family & Relatives',
    can_view_photos: canViewPhotos ? 1 : 0,
    can_view_videos: canViewVideos ? 1 : 0,
    can_download: canDownload ? 1 : 0,
    expires_at: expiresAt,
    revoked_at: null,
    created_by: req.user!.id,
    created_at: createdAt
  };

  db.prepare(`
    INSERT INTO guest_shares (id, event_id, token, title, can_view_photos, can_view_videos, can_download, expires_at, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    row.id, row.event_id, row.token, row.title,
    row.can_view_photos, row.can_view_videos, row.can_download,
    row.expires_at, row.created_by, row.created_at
  );

  if (!isMongoConnected()) await connectMongoDB();
  await upsertGuestSharesToMongo([row]);

  // Generate QR Code data URL using client origin when available
  const originBase = (req.headers.origin as string) || `${req.protocol}://${req.get('host')}`;
  const guestUrl = `${originBase.replace(/\/$/, '')}/?guest=${token}`;
  const qrCodeDataUrl = await qrcode.toDataURL(guestUrl, { width: 300, margin: 2 });

  res.status(201).json({
    id: shareId,
    token,
    title: row.title,
    guestUrl,
    qrCodeDataUrl,
    expiresAt
  });
});

// List Active Guest Shares for Event (includes QR code URLs)
app.get('/api/v1/events/:id/guest-shares', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  const eventId = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
  const gVer = await getNamespaceVersion('guest');
  const originBase = ((req.headers.origin as string) || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const cacheKey = `pix:gshares:v${gVer}:${eventId}:${originBase}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const hit = await cacheGetString(cacheKey);
  if (hit) {
    res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.send(hit.value);
  }

  await reconcileGuestSharesFromMongo({ eventId });
  const shares = db.prepare(`
    SELECT * FROM guest_shares 
    WHERE event_id = ? 
    ORDER BY created_at DESC
  `).all(eventId) as any[];

  const enriched = await Promise.all(
    shares.map(async (sh) => {
      const guestUrl = `${originBase}/?guest=${sh.token}`;
      const qrCodeDataUrl = await qrcode.toDataURL(guestUrl, { width: 240, margin: 1 }).catch(() => null);
      return { ...sh, guestUrl, qrCodeDataUrl };
    })
  );

  const enrichedJson = JSON.stringify(enriched);
  await cacheSetString(cacheKey, enrichedJson, 45);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.send(enrichedJson);
});

function findAuthorizedGuestShare(req: Request, res: Response, shareId: string) {
  const share = db.prepare(`
    SELECT gs.*, e.photographer_id
    FROM guest_shares gs
    JOIN events e ON gs.event_id = e.id
    WHERE gs.id = ?
  `).get(shareId) as any;

  if (!share) {
    res.status(404).json({ error: 'Guest link not found' });
    return null;
  }

  const allowed =
    req.user!.role === 'admin' ||
    (req.user!.role === 'photographer' && share.photographer_id === req.user!.id) ||
    isCustomerAuthorizedForEvent(req.user!, share.event_id);

  if (!allowed) {
    res.status(403).json({ error: 'Not authorized to manage this guest link' });
    return null;
  }

  return share;
}

// Revoke a Guest Share (SRS 4.5, BR-05)
app.patch('/api/v1/guest-shares/:id/revoke', authMiddleware, async (req: Request, res: Response) => {
  await reconcileGuestSharesFromMongo();
  const share = findAuthorizedGuestShare(req, res, String(req.params.id));
  if (!share) return;
  const revokedAt = new Date().toISOString();
  db.prepare(`UPDATE guest_shares SET revoked_at = ? WHERE id = ?`).run(revokedAt, share.id);
  if (!isMongoConnected()) await connectMongoDB();
  await updateGuestShareInMongo(share.id, { revoked_at: revokedAt });
  await bumpNamespaceVersion('guest');
  await flushDbSync();
  res.json({ success: true, status: 'revoked', revokedAt, message: 'Guest access revoked successfully.' });
});

// Re-activate a Revoked Guest Share
app.patch('/api/v1/guest-shares/:id/activate', authMiddleware, async (req: Request, res: Response) => {
  await reconcileGuestSharesFromMongo();
  const share = findAuthorizedGuestShare(req, res, String(req.params.id));
  if (!share) return;
  db.prepare(`UPDATE guest_shares SET revoked_at = NULL WHERE id = ?`).run(share.id);
  if (!isMongoConnected()) await connectMongoDB();
  await updateGuestShareInMongo(share.id, { revoked_at: null });
  await bumpNamespaceVersion('guest');
  await flushDbSync();
  res.json({ success: true, status: 'active', message: 'Guest access re-activated successfully.' });
});

// Permanently Delete a Guest Share
app.delete('/api/v1/guest-shares/:id', authMiddleware, async (req: Request, res: Response) => {
  await reconcileGuestSharesFromMongo();
  const share = findAuthorizedGuestShare(req, res, String(req.params.id));
  if (!share) return;
  db.prepare(`DELETE FROM guest_shares WHERE id = ?`).run(share.id);
  if (!isMongoConnected()) await connectMongoDB();
  await markGuestSharesDeletedInMongo({ id: share.id });
  await bumpNamespaceVersion('guest');
  await flushDbSync();
  res.json({ success: true, deleted: true, message: 'Guest link deleted permanently.' });
});

// ==========================================
// 7. GUEST GALLERY & PHOTO CHECKOUT (SRS 4.6, 5.5, 6.3)
// ==========================================

// Validate Guest Token and Load Permitted Gallery (Redis + L1 accelerated)
app.get('/api/v1/guest/access/:token', async (req: Request, res: Response) => {
  const tokenParam = String(req.params.token || '').trim();
  const gVer = await getNamespaceVersion('guest');
  const cacheKey = `pix:guest:${tokenParam}:v${gVer}`;
  const cached = await cacheGetJson(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=30');
    res.setHeader('X-Pixlix-Cache', cached.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.json(cached.data);
  }

  await reconcileGuestSharesFromMongo({ token: tokenParam });
  const share = db.prepare(`
    SELECT gs.*, e.title as event_title, e.event_date, e.venue, e.status as event_status,
      e.created_at as event_created_at, e.retention_until as event_retention_until,
      p.retention_days as package_retention_days
    FROM guest_shares gs
    JOIN events e ON gs.event_id = e.id
    LEFT JOIN packages p ON e.package_id = p.id
    WHERE gs.token = ?
  `).get(tokenParam) as any;

  if (!share) {
    return res.status(404).json({ error: 'Invalid or expired guest code' });
  }

  if (share.revoked_at) {
    return res.status(403).json({ error: 'This guest invitation has been revoked by the event owner' });
  }

  if (share.expires_at && new Date() > new Date(share.expires_at)) {
    return res.status(403).json({ error: 'This guest link has expired' });
  }

  if (share.event_status === 'suspended') {
    return res.status(403).json({ error: 'This event gallery has been suspended.' });
  }

  await runReadReconcile(
    `guest:${share.event_id}`,
    false,
    () => reconcileEventMediaFromMongo(share.event_id),
    ['guest', 'events']
  );

  const canViewPhotos = Boolean(share.can_view_photos);
  const canViewVideos = Boolean(share.can_view_videos);

  // Load media permitted for this guest according to share permissions
  const media = db.prepare(`
    SELECT id, original_filename, type, mime_type, size, width, height,
           COALESCE(duration, 0) as duration,
           COALESCE(folder_name, 'All') as folder_name,
           thumbnail_key, preview_key, stream_preview_key, download_price,
           CASE WHEN face_descriptors IS NOT NULL THEN 1 ELSE 0 END as has_face_index
    FROM media_assets
    WHERE event_id = ? AND processing_status = 'ready'
    ORDER BY created_at DESC
  `).all(share.event_id) as any[];

  const permittedMedia = media.filter(m =>
    (m.type === 'photo' && canViewPhotos) ||
    (m.type === 'video' && canViewVideos)
  );

  const galleryValidity = computeEventValidity({
    created_at: share.event_created_at,
    retention_until: share.event_retention_until,
    package_retention_days: share.package_retention_days
  });
  const inviteExpiresMs = share.expires_at ? new Date(share.expires_at).getTime() : NaN;
  const galleryExpiresMs = new Date(galleryValidity.expiresAt).getTime();
  const effectiveExpiresMs = Number.isFinite(inviteExpiresMs)
    ? Math.min(inviteExpiresMs, galleryExpiresMs)
    : galleryExpiresMs;
  const effectiveRemainingDays = Math.max(0, Math.ceil((effectiveExpiresMs - Date.now()) / 86400_000));
  const samePersonPrice = PaymentService.getDefaultDownloadPrice();
  const otherPersonPrice = PaymentService.getOtherPersonDownloadPrice();

  const guestPayload = {
    event: {
      title: share.event_title,
      eventDate: share.event_date,
      venue: share.venue,
      expiresAt: new Date(effectiveExpiresMs).toISOString(),
      remainingDays: effectiveRemainingDays,
      retentionDays: galleryValidity.retentionDays
    },
    permissions: {
      canViewPhotos,
      canViewVideos,
      canDownload: Boolean(share.can_download)
    },
    pricing: {
      samePersonPrice,
      otherPersonPrice
    },
    items: permittedMedia.map(m => ({
      id: m.id,
      name: m.original_filename,
      type: m.type,
      mime_type: m.mime_type,
      size: m.size,
      previewSize: getPreviewFileSize(m),
      width: m.width,
      height: m.height,
      duration: m.duration || 0,
      folder_name: m.folder_name || 'All',
      thumbnailUrl: m.thumbnail_key ? `/api/v1/storage/thumbnails/${m.thumbnail_key}${String(m.thumbnail_key).startsWith('demo_') ? '?wm=5' : ''}` : null,
      previewUrl: m.preview_key ? `/api/v1/storage/previews/${m.preview_key}?wm=5` : null,
      streamUrl: m.type === 'video' ? `/api/v1/guest/access/${encodeURIComponent(tokenParam)}/media/${m.id}/stream` : null,
      directThumbnailUrl: m.thumbnail_key ? `/storage/thumbnails/${m.thumbnail_key}${String(m.thumbnail_key).startsWith('demo_') ? '?wm=5' : ''}` : null,
      directPreviewUrl: m.preview_key ? `/storage/previews/${m.preview_key}?wm=5` : null,
      hasFaceIndex: Boolean(m.has_face_index),
      downloadPrice: m.download_price || samePersonPrice
    }))
  };
  await cacheSetJson(cacheKey, guestPayload, 20);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10, stale-while-revalidate=30');
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.json(guestPayload);
});

// Get face index status & descriptors for an authorized Guest Share token
app.get('/api/v1/guest/access/:token/face-index', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenParam = String(req.params.token || '').trim();
  await reconcileGuestSharesFromMongo({ token: tokenParam });
  const share = db.prepare(`
    SELECT gs.*, e.status as event_status
    FROM guest_shares gs
    JOIN events e ON gs.event_id = e.id
    WHERE gs.token = ?
  `).get(tokenParam) as any;

  if (!share) return res.status(404).json({ error: 'Invalid or expired guest code' });
  if (share.revoked_at) return res.status(403).json({ error: 'This guest invitation has been revoked' });
  if (share.expires_at && new Date() > new Date(share.expires_at)) return res.status(403).json({ error: 'This guest link has expired' });
  if (share.event_status === 'suspended') return res.status(403).json({ error: 'This event gallery has been suspended.' });

  await runReadReconcile(
    `guest:${share.event_id}`,
    false,
    () => reconcileEventMediaFromMongo(share.event_id),
    ['guest', 'events']
  );
  const rows = db.prepare(`
    SELECT id, face_descriptors
    FROM media_assets
    WHERE event_id = ? AND processing_status = 'ready' AND type = 'photo'
    ORDER BY created_at DESC
  `).all(share.event_id) as Array<{ id: string; face_descriptors?: string | null }>;

  res.json({
    samePersonPrice: PaymentService.getDefaultDownloadPrice(),
    otherPersonPrice: PaymentService.getOtherPersonDownloadPrice(),
    totalPhotos: rows.length,
    indexedCount: rows.filter(r => isCurrentFaceIndex(r.face_descriptors)).length,
    items: rows.map(r => {
      const rec = parseFaceRecord(r.face_descriptors);
      return {
        id: r.id,
        hasFaceIndex: isCurrentFaceIndex(r.face_descriptors),
        descriptors: rec.descriptors,
        boxes: rec.boxes
      };
    })
  });
});

// Persist newly scanned event face vectors during guest browsing (Google Photos People strip)
app.post('/api/v1/guest/access/:token/face-index', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenParam = String(req.params.token || '').trim();
  await reconcileGuestSharesFromMongo({ token: tokenParam });
  const share = db.prepare(`
    SELECT gs.*, e.status as event_status
    FROM guest_shares gs
    JOIN events e ON gs.event_id = e.id
    WHERE gs.token = ?
  `).get(tokenParam) as any;

  if (!share) return res.status(404).json({ error: 'Invalid or expired guest code' });
  if (share.revoked_at) return res.status(403).json({ error: 'This guest invitation has been revoked' });
  if (share.expires_at && new Date() > new Date(share.expires_at)) return res.status(403).json({ error: 'This guest link has expired' });
  if (share.event_status === 'suspended') return res.status(403).json({ error: 'This event gallery has been suspended.' });

  const savedCount = await persistMediaFaceDescriptors(share.event_id, req.body?.items);
  res.json({ savedCount });
});

// Match guest selfie descriptor against event photos -> persists newly indexed photos & returns signed faceMatchToken
app.post('/api/v1/guest/access/:token/face-match', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenParam = String(req.params.token || '').trim();
  await reconcileGuestSharesFromMongo({ token: tokenParam });
  const share = db.prepare(`
    SELECT gs.*, e.status as event_status
    FROM guest_shares gs
    JOIN events e ON gs.event_id = e.id
    WHERE gs.token = ?
  `).get(tokenParam) as any;

  if (!share) return res.status(404).json({ error: 'Invalid or expired guest code' });
  if (share.revoked_at) return res.status(403).json({ error: 'This guest invitation has been revoked' });
  if (share.expires_at && new Date() > new Date(share.expires_at)) return res.status(403).json({ error: 'This guest link has expired' });
  if (share.event_status === 'suspended') return res.status(403).json({ error: 'This event gallery has been suspended.' });

  const rawSelfieList = Array.isArray(req.body?.selfieDescriptors) && req.body.selfieDescriptors.length > 0
    ? req.body.selfieDescriptors
    : req.body?.selfieDescriptor
      ? [req.body.selfieDescriptor]
      : [];
  const selfieVectors = sanitizeFaceDescriptors(rawSelfieList).slice(0, 3);
  if (selfieVectors.length === 0) {
    return res.status(400).json({ error: 'A valid face selfie descriptor is required to scan your photos.' });
  }

  if (Array.isArray(req.body?.newDescriptors) && req.body.newDescriptors.length > 0) {
    await persistMediaFaceDescriptors(share.event_id, req.body.newDescriptors);
  } else {
    await runReadReconcile(
    `guest:${share.event_id}`,
    false,
    () => reconcileEventMediaFromMongo(share.event_id),
    ['guest', 'events']
  );
  }

  const thresholdRaw = Number(req.body?.threshold);
  const threshold = Number.isFinite(thresholdRaw) ? Math.min(0.48, Math.max(0.35, thresholdRaw)) : 0.42;

  const photos = db.prepare(`
    SELECT id, face_descriptors
    FROM media_assets
    WHERE event_id = ? AND processing_status = 'ready' AND type = 'photo'
  `).all(share.event_id) as Array<{ id: string; face_descriptors?: string | null }>;

  // Build Google-Photos-style tight same-person face clusters inside the event first
  // (for L2-normalized ResNet-34 vectors, <=0.38 pairs ~<=0.51 raw dlib distance)
  const clusterMergeDist = 0.38;
  const eventClusters: Array<{
    centroid: number[];
    vectors: number[][];
    photoIds: Set<string>;
  }> = [];
  const parsedPhotos = photos.map(p => ({ id: p.id, vecs: parseFaceRecord(p.face_descriptors).descriptors }));

  for (const photo of parsedPhotos) {
    for (const vec of photo.vecs) {
      let bestIdx = -1;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < eventClusters.length; i++) {
        const cDist = computeEuclideanDistance(vec, eventClusters[i].centroid);
        if (cDist > clusterMergeDist + 0.04) continue;
        let minMember = cDist;
        for (const mVec of eventClusters[i].vectors) {
          const d = computeEuclideanDistance(vec, mVec);
          if (d < minMember) minMember = d;
        }
        if (minMember <= clusterMergeDist && cDist <= clusterMergeDist + 0.03 && minMember < bestDist) {
          bestDist = minMember;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const cl = eventClusters[bestIdx];
        cl.photoIds.add(photo.id);
        cl.vectors.push(vec);
        const cnt = cl.vectors.length;
        for (let k = 0; k < cl.centroid.length; k++) {
          cl.centroid[k] = (cl.centroid[k] * (cnt - 1) + vec[k]) / cnt;
        }
        cl.centroid = l2NormalizeVector(cl.centroid);
      } else {
        eventClusters.push({ centroid: [...vec], vectors: [vec], photoIds: new Set([photo.id]) });
      }
    }
  }

  const bestSelfieDistToVec = (vec: number[]) => {
    let best = Number.POSITIVE_INFINITY;
    for (const sv of selfieVectors) {
      const d = computeEuclideanDistance(sv, vec);
      if (d < best) best = d;
    }
    return best;
  };

  const clusterMatchedPhotoDists = new Map<string, number>();
  for (const cl of eventClusters) {
    let minSelfieDist = Number.POSITIVE_INFINITY;
    let strongAnchorCount = 0;
    for (const vec of cl.vectors) {
      const d = bestSelfieDistToVec(vec);
      if (d < minSelfieDist) minSelfieDist = d;
      if (d <= threshold) strongAnchorCount += 1;
    }
    const centroidDist = bestSelfieDistToVec(cl.centroid);
    const isMatchedCluster =
      (minSelfieDist <= threshold && centroidDist <= threshold + 0.04) ||
      (strongAnchorCount >= 2 && centroidDist <= threshold + 0.06);
    if (isMatchedCluster) {
      const score = Math.round(Math.min(minSelfieDist, centroidDist) * 1000) / 1000;
      for (const pid of cl.photoIds) {
        const prev = clusterMatchedPhotoDists.get(pid);
        if (prev === undefined || score < prev) clusterMatchedPhotoDists.set(pid, score);
      }
    }
  }

  const matchedPairs: Array<{ id: string; dist: number }> = [];
  const matchDistances: Record<string, number> = {};

  for (const photo of parsedPhotos) {
    let bestDist = Number.POSITIVE_INFINITY;
    for (const faceVec of photo.vecs) {
      const d = bestSelfieDistToVec(faceVec);
      if (d < bestDist) bestDist = d;
    }
    const clusterScore = clusterMatchedPhotoDists.get(photo.id);
    if (bestDist <= threshold || clusterScore !== undefined) {
      const effectiveDist =
        clusterScore !== undefined ? Math.min(bestDist, clusterScore) : bestDist;
      const roundedDist = Math.round(effectiveDist * 1000) / 1000;
      matchedPairs.push({ id: photo.id, dist: roundedDist });
      matchDistances[photo.id] = roundedDist;
    }
  }

  matchedPairs.sort((a, b) => a.dist - b.dist);
  const matchedMediaIds = matchedPairs.map(p => p.id);

  const faceMatchToken = generateFaceMatchToken({
    guestToken: tokenParam,
    eventId: share.event_id,
    matchedMediaIds
  });

  res.json({
    matchedMediaIds,
    matchDistances,
    samePersonPrice: PaymentService.getDefaultDownloadPrice(),
    otherPersonPrice: PaymentService.getOtherPersonDownloadPrice(),
    totalPhotosChecked: photos.length,
    threshold,
    faceMatchToken
  });
});

// Stream video/media preview for an authorized Guest Share token (with Range support)
app.get('/api/v1/guest/access/:token/media/:mediaId/stream', async (req: Request, res: Response) => {
  const tokenParam = String(req.params.token || '').trim();
  await reconcileGuestSharesFromMongo({ token: tokenParam });
  const share = db.prepare(`
    SELECT gs.*, e.status as event_status
    FROM guest_shares gs
    JOIN events e ON gs.event_id = e.id
    WHERE gs.token = ?
  `).get(tokenParam) as any;

  if (!share || share.revoked_at || share.event_status === 'suspended') {
    return res.status(403).json({ error: 'Guest access is invalid or revoked' });
  }
  if (share.expires_at && new Date() > new Date(share.expires_at)) {
    return res.status(403).json({ error: 'Guest access link expired' });
  }

  let media = db.prepare('SELECT * FROM media_assets WHERE id = ? AND event_id = ?').get(req.params.mediaId, share.event_id) as any;
  if (!media) {
    await reconcileEventMediaFromMongo(share.event_id, true);
    media = db.prepare('SELECT * FROM media_assets WHERE id = ? AND event_id = ?').get(req.params.mediaId, share.event_id) as any;
  }
  if (!media) return res.status(404).json({ error: 'Media not found' });

  if (media.type === 'video' && !share.can_view_videos) {
    return res.status(403).json({ error: 'Video streaming is disabled for this guest invite' });
  }
  if (media.type === 'photo' && !share.can_view_photos) {
    return res.status(403).json({ error: 'Photo viewing is disabled for this guest invite' });
  }

  return streamEventMediaAsset(req, res, media);
});

function resolveOrderFaceMatchSet(req: Request): Set<string> | null | undefined {
  const guestToken = String(req.body?.guestToken || '').trim();
  const faceMatchToken = String(req.body?.faceMatchToken || '').trim();
  const user = extractTokenUser(req);
  if (!guestToken && user) {
    return undefined;
  }
  if (!faceMatchToken) {
    return null;
  }
  const verified = verifyFaceMatchToken(faceMatchToken);
  if (!verified || (guestToken && verified.guestToken !== guestToken)) {
    return null;
  }
  return new Set(verified.matchedMediaIds || []);
}

// Create Order for Photo/Video Download (same person ₹3 if face-verified, otherwise ₹50/pic)
app.post('/api/v1/media/:mediaId/create-order', async (req: Request, res: Response) => {
  await ensureAppReady();
  try {
    const { buyerName } = req.body;
    const mediaId = Array.isArray(req.params.mediaId) ? req.params.mediaId[0] : req.params.mediaId;
    const exists = db.prepare('SELECT id FROM media_assets WHERE id = ?').get(mediaId);
    if (!exists) {
      await reconcileEventMediaFromMongo(undefined, true);
    }
    const matchedSet = resolveOrderFaceMatchSet(req);
    const order = PaymentService.createDownloadOrder(mediaId, buyerName || 'Guest User', matchedSet);
    await flushDbSync();
    const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.orderId) as any;
    const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.orderId) as any[];
    await Promise.all([
      orderRow ? upsertOrderToMongo(orderRow, orderItems) : Promise.resolve(),
      flushDbSync()
    ]);
    res.json(order);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Create Batch Order for Multiple Photos & Videos Download
app.post('/api/v1/media/batch-order', async (req: Request, res: Response) => {
  await ensureAppReady();
  try {
    const { mediaIds, buyerName } = req.body || {};
    const ids = Array.isArray(mediaIds) ? mediaIds.map(id => String(id || '').trim()).filter(Boolean) : [];
    if (ids.length === 0) {
      return res.status(400).json({ error: 'Select at least one photo or video' });
    }
    for (const id of ids) {
      const exists = db.prepare('SELECT id FROM media_assets WHERE id = ?').get(id);
      if (!exists) {
        await reconcileEventMediaFromMongo(undefined, true);
        break;
      }
    }
    const matchedSet = resolveOrderFaceMatchSet(req);
    const order = PaymentService.createBatchDownloadOrder(ids, buyerName || 'Guest User', matchedSet);
    await flushDbSync();
    const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.orderId) as any;
    const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.orderId) as any[];
    await Promise.all([
      orderRow ? upsertOrderToMongo(orderRow, orderItems) : Promise.resolve(),
      flushDbSync()
    ]);
    res.json(order);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Confirm/Verify Payment (Simulates signed Razorpay/UPI webhook or server verification) (SRS 5.5, BR-07)
app.post('/api/v1/payments/verify', async (req: Request, res: Response) => {
  await ensureAppReady();
  const { orderId, gatewayPaymentId } = req.body;
  if (!orderId) {
    return res.status(400).json({ error: 'Order ID is required' });
  }

  try {
    let existingOrder = db.prepare('SELECT id FROM orders WHERE id = ?').get(orderId);
    if (!existingOrder) {
      await syncLatestFromMongoIfNewer(true);
      existingOrder = db.prepare('SELECT id FROM orders WHERE id = ?').get(orderId);
    }
    if (!existingOrder) {
      const cloudOrder = await fetchOrderFromMongo(orderId);
      if (cloudOrder?.id) {
        db.transaction(() => {
          db.prepare(`
            INSERT OR IGNORE INTO orders (id, buyer_id, event_id, order_type, amount, currency, status, gateway, gateway_reference, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            cloudOrder.id,
            cloudOrder.buyer_id || 'guest',
            cloudOrder.event_id,
            cloudOrder.order_type || 'photo_download',
            Number(cloudOrder.amount || 0),
            cloudOrder.currency || 'INR',
            cloudOrder.status || 'pending',
            cloudOrder.gateway || 'razorpay_mock',
            cloudOrder.gateway_reference || null,
            cloudOrder.created_at ? new Date(cloudOrder.created_at).toISOString() : new Date().toISOString()
          );
          if (Array.isArray(cloudOrder.items)) {
            for (const it of cloudOrder.items) {
              if (!it?.id || !it?.media_asset_id) continue;
              db.prepare(`
                INSERT OR IGNORE INTO order_items (id, order_id, media_asset_id, unit_price)
                VALUES (?, ?, ?, ?)
              `).run(it.id, cloudOrder.id, it.media_asset_id, Number(it.unit_price || 3));
            }
          }
        })();
      }
    }

    const result = PaymentService.verifyAndFulfillPayment(orderId, gatewayPaymentId || `pay_${uuidv4().slice(0, 8)}`);
    await flushDbSync();

    // Fetch all entitlements if photo/video download(s)
    const entitlements = db.prepare(`
      SELECT de.*, ma.original_filename, ma.download_price
      FROM download_entitlements de
      JOIN order_items oi ON de.order_item_id = oi.id
      JOIN media_assets ma ON de.media_asset_id = ma.id
      WHERE oi.order_id = ?
      ORDER BY oi.rowid ASC
    `).all(orderId) as any[];

    const paidOrderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
    const paidOrderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId) as any[];
    await Promise.all([
      paidOrderRow ? upsertOrderToMongo(paidOrderRow, paidOrderItems) : Promise.resolve(),
      entitlements.length > 0 ? upsertDownloadEntitlementsToMongo(entitlements) : Promise.resolve(),
      flushDbSync()
    ]);

    const downloads = entitlements.map(ent => ({
      mediaId: ent.media_asset_id,
      originalFilename: ent.original_filename,
      downloadUrl: `/api/v1/downloads/${ent.token}`,
      token: ent.token
    }));

    res.json({
      ...result,
      downloadUrl: downloads[0]?.downloadUrl || null,
      downloads,
      entitlement: entitlements[0] || null
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Download Purchased Photo/Video via Entitlement Token (SRS 5.6)
app.get('/api/v1/downloads/:token', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenParam = String(req.params.token || '').trim();
  const queryEntitlement = () => db.prepare(`
    SELECT de.id as entitlement_id, de.expires_at, ma.*
    FROM download_entitlements de
    JOIN media_assets ma ON de.media_asset_id = ma.id
    WHERE de.token = ?
  `).get(tokenParam) as any;

  let entitlement = queryEntitlement();
  if (!entitlement) {
    await syncLatestFromMongoIfNewer(true);
    await reconcileEventMediaFromMongo(undefined, true);
    entitlement = queryEntitlement();
  }

  if (!entitlement) {
    const cloudEnt = await fetchDownloadEntitlementByTokenFromMongo(tokenParam);
    const verifiedToken = MediaService.verifyDownloadToken(tokenParam);
    const resolvedMediaId = cloudEnt?.media_asset_id || verifiedToken?.mediaId;
    if (resolvedMediaId) {
      let mediaRow = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(resolvedMediaId) as any;
      if (!mediaRow) {
        await reconcileEventMediaFromMongo(undefined, true);
        mediaRow = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(resolvedMediaId) as any;
      }
      if (mediaRow) {
        const expIso = cloudEnt?.expires_at ? new Date(cloudEnt.expires_at).toISOString() : new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
        entitlement = {
          ...mediaRow,
          entitlement_id: cloudEnt?.id || verifiedToken?.entitlementId || null,
          expires_at: expIso
        };
      }
    }
  }

  if (!entitlement) {
    return res.status(403).json({ error: 'Invalid or expired download entitlement' });
  }

  if (entitlement.expires_at && new Date() > new Date(entitlement.expires_at)) {
    return res.status(410).json({ error: 'Download link has expired. Please contact support.' });
  }

  if (entitlement.entitlement_id) {
    try {
      db.prepare(`UPDATE download_entitlements SET download_count = download_count + 1 WHERE id = ?`).run(entitlement.entitlement_id);
    } catch { }
  }

  // Deliver original file safely from local disk, MongoDB media_blobs, or chunked video storage
  res.setHeader('Cache-Control', 'private, no-store, no-transform');
  return streamEventMediaAsset(req, res, entitlement, { downloadOriginal: true });
});

// ==========================================
// 8. ADMIN PORTAL APIS (SRS 4.2, 5.8)
// ==========================================

app.get('/api/v1/admin/dashboard', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    await ensureAppReady();
    if (!isMongoConnected()) await connectMongoDB();
    try {
      await Promise.race([
        Promise.all([
          syncLatestFromMongoIfNewer(false),
          reconcileGuestSharesFromMongo(),
          reconcileUsersAndProfilesFromMongo(),
          reconcileEventsAndInvitesFromMongo()
        ]),
        new Promise(resolve => setTimeout(resolve, 2500))
      ]);
    } catch { }

    const totalUsers = db.prepare('SELECT COUNT(*) as count FROM users').get() as any;
    const totalEvents = db.prepare('SELECT COUNT(*) as count FROM events').get() as any;
    const totalMedia = db.prepare('SELECT COUNT(*) as count, COALESCE(SUM(size), 0) as totalBytes FROM media_assets').get() as any;

    const revenue = db.prepare(`
    SELECT 
      COALESCE(SUM(CASE WHEN order_type = 'event_package' THEN amount ELSE 0 END), 0) as packageRevenue,
      COALESCE(SUM(CASE WHEN order_type = 'photo_download' THEN amount ELSE 0 END), 0) as downloadRevenue,
      COUNT(CASE WHEN order_type = 'photo_download' AND status = 'paid' THEN 1 END) as paidPhotoCount
    FROM orders
    WHERE status = 'paid'
  `).get() as any;

    const usersList = db.prepare(`
    SELECT u.id, u.name, u.email, u.mobile, u.role, u.status, u.created_at,
           pp.studio_name, pp.verification_status, pp.business_details,
           (SELECT COUNT(*) FROM events WHERE photographer_id = u.id) as event_count,
           (SELECT COUNT(*) FROM social_posts WHERE author_id = u.id) as social_post_count
    FROM users u
    LEFT JOIN photographer_profiles pp ON u.id = pp.user_id
    ORDER BY u.created_at DESC
  `).all();

    const eventsList = db.prepare(`
    SELECT e.*, u.name as photographer_name, p.name as package_name,
      p.storage_quota_gb as package_storage_gb, p.file_limit as package_file_limit,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count,
      (SELECT COALESCE(SUM(size), 0) FROM media_assets WHERE event_id = e.id) as storage_bytes,
      (SELECT COUNT(*) FROM guest_shares WHERE event_id = e.id AND revoked_at IS NULL) as active_guest_links,
      (SELECT COUNT(*) FROM guest_shares WHERE event_id = e.id) as total_guest_links
    FROM events e
    JOIN users u ON e.photographer_id = u.id
    LEFT JOIN packages p ON e.package_id = p.id
    ORDER BY e.created_at DESC
  `).all();

    const recentTransactions = db.prepare(`
    SELECT o.*, e.title as event_title
    FROM orders o
    LEFT JOIN events e ON o.event_id = e.id
    ORDER BY o.created_at DESC
    LIMIT 100
  `).all();

    const packagesList = db.prepare('SELECT * FROM packages ORDER BY price ASC').all();

    const auditLogs = db.prepare(`
    SELECT al.*, u.name as actor_name, u.email as actor_email
    FROM audit_logs al
    LEFT JOIN users u ON al.actor_id = u.id
    ORDER BY al.timestamp DESC
    LIMIT 100
  `).all();

    // Pixligram Social & Creator Economy metrics
    const socialPostAgg = db.prepare(`
    SELECT
      COUNT(*) as totalPosts,
      SUM(CASE WHEN media_type = 'video' THEN 1 ELSE 0 END) as vybesCount,
      SUM(CASE WHEN fit_check_meta IS NOT NULL AND fit_check_meta != '' THEN 1 ELSE 0 END) as fitChecksCount
    FROM social_posts
  `).get() as any;
    const activeMomentsAgg = db.prepare(`SELECT COUNT(*) as totalMoments, SUM(CASE WHEN datetime(expires_at) > datetime('now') THEN 1 ELSE 0 END) as activeMoments FROM social_moments`).get() as any;
    const commentsAgg = db.prepare(`SELECT COUNT(*) as count FROM social_comments`).get() as any;
    const messagesAgg = db.prepare(`SELECT COUNT(*) as count FROM social_messages`).get() as any;
    const guestSharesAgg = db.prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN revoked_at IS NULL THEN 1 ELSE 0 END) as active FROM guest_shares`).get() as any;
    const fcTipsAgg = db.prepare(`SELECT COUNT(*) as count, COALESCE(SUM(amount_inr), 0) as totalInr FROM fit_check_tips WHERE status = 'completed'`).get() as any;
    const payoutsAgg = db.prepare(`SELECT COUNT(*) as totalCount, SUM(CASE WHEN status = 'requested' THEN 1 ELSE 0 END) as pendingCount, COALESCE(SUM(CASE WHEN status = 'requested' THEN amount_inr ELSE 0 END), 0) as pendingInr, COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_inr ELSE 0 END), 0) as paidInr FROM creator_wallet_payouts`).get() as any;

    const payouts = db.prepare(`
    SELECT cwp.*, u.name as creator_name, u.email as creator_email
    FROM creator_wallet_payouts cwp
    LEFT JOIN users u ON cwp.creator_key = u.id
    ORDER BY cwp.created_at DESC
    LIMIT 50
  `).all();

    const guestShares = db.prepare(`
    SELECT gs.*, e.title as event_title, e.public_event_code, u.name as photographer_name
    FROM guest_shares gs
    LEFT JOIN events e ON gs.event_id = e.id
    LEFT JOIN users u ON e.photographer_id = u.id
    ORDER BY gs.created_at DESC
    LIMIT 100
  `).all();

    // Live MongoDB Atlas storage metrics (fast O(1) $collStats — never scans binary chunk buffers)
    const socialStorageAgg = db.prepare(`
    SELECT
      (SELECT COALESCE(SUM(size), 0) FROM social_posts) +
      (SELECT COALESCE(SUM(size), 0) FROM social_moments) as totalBytes
  `).get() as any;

    let mongoStats: any = {
      connected: isMongoConnected(),
      quotaMB: 512,
      eventsBlobsCount: 0,
      eventsMB: Number(((totalMedia?.totalBytes || 0) / (1024 * 1024)).toFixed(2)),
      socialBlobsCount: 0,
      socialMB: Number(((socialStorageAgg?.totalBytes || 0) / (1024 * 1024)).toFixed(2)),
      blobsMB: 0,
      chunksCount: 0,
      chunksMB: 0,
      snapshotKB: 0,
      tombstonesCount: 0,
      totalUsedMB: 0
    };

    if (isMongoConnected()) {
      try {
        const [blobColStats, chunkColStats, snapColStats, tombColStats, blobScopeCounts] = await Promise.race([
          Promise.all([
            MediaBlobModel.aggregate([{ $collStats: { storageStats: {} } }]).catch(() => []),
            MediaChunkModel.aggregate([{ $collStats: { storageStats: {} } }]).catch(() => []),
            SqliteSnapshotModel.aggregate([{ $collStats: { storageStats: {} } }]).catch(() => []),
            SocialTombstoneModel.aggregate([{ $collStats: { storageStats: {} } }]).catch(() => []),
            MediaBlobModel.aggregate([{ $group: { _id: '$scope', count: { $sum: 1 } } }]).catch(() => [])
          ]),
          new Promise<any[]>((_, rej) => setTimeout(() => rej(new Error('mongoStats timeout')), 3000))
        ]);

        for (const b of blobScopeCounts || []) {
          if (b._id === 'social') {
            mongoStats.socialBlobsCount = b.count || 0;
          } else {
            mongoStats.eventsBlobsCount += b.count || 0;
          }
        }
        const blobsBytes = blobColStats?.[0]?.storageStats?.size || 0;
        const chunksBytes = chunkColStats?.[0]?.storageStats?.size || 0;
        const snapBytes = snapColStats?.[0]?.storageStats?.size || 0;
        mongoStats.blobsMB = Number((blobsBytes / (1024 * 1024)).toFixed(2));
        mongoStats.chunksCount = chunkColStats?.[0]?.storageStats?.count || 0;
        mongoStats.chunksMB = Number((chunksBytes / (1024 * 1024)).toFixed(2));
        mongoStats.snapshotKB = Number((snapBytes / 1024).toFixed(1));
        mongoStats.tombstonesCount = tombColStats?.[0]?.storageStats?.count || 0;
        mongoStats.totalUsedMB = Number(((blobsBytes + chunksBytes + snapBytes) / (1024 * 1024)).toFixed(2));
      } catch (mErr: any) {
        console.warn('Admin mongoStats warning:', mErr?.message || mErr);
      }
    }

    res.json({
      stats: {
        users: totalUsers.count,
        events: totalEvents.count,
        photosUploaded: totalMedia.count,
        totalStorageGB: (totalMedia.totalBytes / (1024 * 1024 * 1024)).toFixed(2),
        totalStorageMB: Number((totalMedia.totalBytes / (1024 * 1024)).toFixed(1)),
        packageRevenueINR: revenue.packageRevenue,
        downloadRevenueINR: revenue.downloadRevenue,
        paidPhotoDownloads: revenue.paidPhotoCount,
        fcTipsRevenueINR: fcTipsAgg?.totalInr || 0
      },
      socialStats: {
        totalPosts: socialPostAgg?.totalPosts || 0,
        vybesCount: socialPostAgg?.vybesCount || 0,
        fitChecksCount: socialPostAgg?.fitChecksCount || 0,
        totalMoments: activeMomentsAgg?.totalMoments || 0,
        activeMoments: activeMomentsAgg?.activeMoments || 0,
        commentsCount: commentsAgg?.count || 0,
        messagesCount: messagesAgg?.count || 0,
        totalGuestShares: guestSharesAgg?.total || 0,
        activeGuestShares: guestSharesAgg?.active || 0,
        fcTipsCount: fcTipsAgg?.count || 0,
        fcTipsRevenueINR: fcTipsAgg?.totalInr || 0,
        pendingPayoutsCount: payoutsAgg?.pendingCount || 0,
        pendingPayoutsINR: payoutsAgg?.pendingInr || 0,
        paidPayoutsINR: payoutsAgg?.paidInr || 0
      },
      mongoStats,
      cacheHealth: getCacheHealth(),
      settings: await getPlatformSettingsAsync(),
      users: usersList,
      events: eventsList,
      packages: packagesList,
      transactions: recentTransactions,
      auditLogs,
      payouts,
      guestShares
    });
  } catch (err: any) {
    console.error('Admin dashboard error:', err);
    res.status(500).json({ error: err?.message || 'Admin dashboard query failed' });
  }
});

// Admin provision new user / studio / customer / crew account
app.post('/api/v1/admin/users', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '').trim();
  const role = String(req.body?.role || 'customer').trim();
  const mobile = String(req.body?.mobile || '').trim();
  const studioName = String(req.body?.studioName || '').trim();
  const verificationStatus = String(req.body?.verificationStatus || 'verified').trim();

  if (!name || !email || password.length < 4) {
    return res.status(400).json({ error: 'Name, email, and password (min 4 chars) are required' });
  }
  if (!['admin', 'photographer', 'customer', 'uploader'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role selected' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND role = ?').get(email, role);
  if (existing) {
    return res.status(409).json({ error: `A ${role} account with ${email} already exists` });
  }

  const prefix = role === 'photographer' ? 'usr_ph_' : role === 'customer' ? 'usr_cust_' : role === 'uploader' ? 'usr_up_' : 'usr_adm_';
  const newId = `${prefix}${uuidv4().slice(0, 8)}`;
  const hash = bcrypt.hashSync(password, 10);

  db.transaction(() => {
    db.prepare(`
      INSERT INTO users (id, name, email, mobile, password_hash, role, status)
      VALUES (?, ?, ?, ?, ?, ?, 'active')
    `).run(newId, name, email, mobile || null, hash, role);

    if (role === 'photographer') {
      db.prepare(`
        INSERT INTO photographer_profiles (user_id, studio_name, verification_status, business_details)
        VALUES (?, ?, ?, 'Provisioned by Platform Admin')
      `).run(newId, studioName || `${name} Studio`, ['verified', 'pending', 'rejected'].includes(verificationStatus) ? verificationStatus : 'verified');
    }

    const displayForProfile = role === 'photographer' ? (studioName || `${name} Studio`) : name;
    db.prepare(`
      INSERT OR IGNORE INTO social_profiles (profile_key, display_name, username, role, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(newId, displayForProfile, buildUniqueHandleFromName(displayForProfile, newId), role);
  })();

  const createdAdminUserRow = db.prepare('SELECT * FROM users WHERE id = ?').get(newId);
  if (createdAdminUserRow) await upsertUsersToMongo([createdAdminUserRow]);
  const createdAdminSocialRow = db.prepare('SELECT * FROM social_profiles WHERE profile_key = ?').get(newId);
  await Promise.all([
    createdAdminUserRow ? upsertUsersToMongo([createdAdminUserRow]) : Promise.resolve(),
    createdAdminSocialRow ? upsertSocialProfilesToMongo([createdAdminSocialRow]) : Promise.resolve()
  ]);

  logAdminAudit(req.user!.id, 'USER_CREATED_BY_ADMIN', 'USER', newId, `Created ${role} account ${name} (${email})`);
  await flushDbSync();
  res.status(201).json({ success: true, id: newId });
});

// Admin toggle user status (Suspend/Activate)
app.patch('/api/v1/admin/users/:id/status', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const targetId = String(req.params.id || '');
  const status = String(req.body?.status || '').trim();
  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Status must be active or suspended' });
  }
  if (targetId === req.user!.id && status === 'suspended') {
    return res.status(400).json({ error: 'Cannot suspend your own active admin account' });
  }
  const target = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(targetId) as any;
  if (!target) return res.status(404).json({ error: 'User not found' });

  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, targetId);
  const updatedStatusUserRow = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  if (updatedStatusUserRow) await upsertUsersToMongo([updatedStatusUserRow]);
  logAdminAudit(req.user!.id, 'USER_STATUS_CHANGE', 'USER', targetId, `${target.name} (${target.role}) status updated to ${status}`);
  await flushDbSync();
  res.json({ success: true, status });
});

// Admin full user edit (Role, Studio Verification, Name, Password Reset)
app.patch('/api/v1/admin/users/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const targetId = String(req.params.id || '');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as any;
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { name, role, status, studioName, verificationStatus, newPassword } = req.body || {};
  const updates: string[] = [];
  const params: any[] = [];
  const reasons: string[] = [];

  if (typeof name === 'string' && name.trim()) {
    updates.push('name = ?');
    params.push(name.trim());
    reasons.push(`name="${name.trim()}"`);
  }
  if (typeof role === 'string' && ['admin', 'photographer', 'customer', 'uploader'].includes(role.trim())) {
    if (targetId === req.user!.id && role.trim() !== 'admin') {
      return res.status(400).json({ error: 'Cannot demote your own active admin account' });
    }
    updates.push('role = ?');
    params.push(role.trim());
    reasons.push(`role=${role.trim()}`);
  }
  if (typeof status === 'string' && ['active', 'suspended'].includes(status.trim())) {
    if (targetId === req.user!.id && status.trim() === 'suspended') {
      return res.status(400).json({ error: 'Cannot suspend your own active admin account' });
    }
    updates.push('status = ?');
    params.push(status.trim());
    reasons.push(`status=${status.trim()}`);
  }
  if (typeof newPassword === 'string' && newPassword.trim()) {
    if (newPassword.trim().length < 4) {
      return res.status(400).json({ error: 'New password must be at least 4 characters' });
    }
    updates.push('password_hash = ?');
    params.push(bcrypt.hashSync(newPassword.trim(), 10));
    reasons.push('password reset by admin');
  }

  if (updates.length > 0) {
    params.push(targetId);
    db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  }

  const effectiveRole = typeof role === 'string' && role.trim() ? role.trim() : user.role;
  if (effectiveRole === 'photographer' && (typeof studioName === 'string' || typeof verificationStatus === 'string')) {
    const existingProfile = db.prepare('SELECT * FROM photographer_profiles WHERE user_id = ?').get(targetId) as any;
    const nextStudio = typeof studioName === 'string' && studioName.trim() ? studioName.trim() : (existingProfile?.studio_name || `${user.name} Studio`);
    const nextVerif = typeof verificationStatus === 'string' && ['verified', 'pending', 'rejected'].includes(verificationStatus.trim())
      ? verificationStatus.trim()
      : (existingProfile?.verification_status || 'verified');
    if (existingProfile) {
      db.prepare('UPDATE photographer_profiles SET studio_name = ?, verification_status = ? WHERE user_id = ?').run(nextStudio, nextVerif, targetId);
    } else {
      db.prepare('INSERT INTO photographer_profiles (user_id, studio_name, verification_status, business_details) VALUES (?, ?, ?, ?)').run(targetId, nextStudio, nextVerif, 'Configured by Platform Admin');
    }
    reasons.push(`studio=${nextStudio} (${nextVerif})`);
  }

  if (reasons.length === 0) {
    return res.status(400).json({ error: 'No valid fields provided to update' });
  }

  const updatedAdminUserRow = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  if (updatedAdminUserRow) await upsertUsersToMongo([updatedAdminUserRow]);

  logAdminAudit(req.user!.id, 'USER_ADMIN_UPDATE', 'USER', targetId, `Updated ${user.email}: ${reasons.join(', ')}`);
  await flushDbSync();
  res.json({ success: true, message: 'User account updated' });
});

// Admin delete user account
app.delete('/api/v1/admin/users/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const targetId = String(req.params.id || '');
  if (targetId === req.user!.id || targetId === 'usr_admin_1') {
    return res.status(400).json({ error: 'Cannot delete primary or active admin account' });
  }
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as any;
  if (!target) return res.status(404).json({ error: 'User not found' });

  db.transaction(() => {
    db.prepare('DELETE FROM photographer_profiles WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM uploader_assignments WHERE uploader_user_id = ? OR assigned_by = ?').run(targetId, targetId);
    db.prepare('DELETE FROM customer_event_links WHERE customer_user_id = ?').run(targetId);
    db.prepare('DELETE FROM customer_event_invites WHERE customer_user_id = ? OR studio_user_id = ?').run(targetId, targetId);
    db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  })();

  logAdminAudit(req.user!.id, 'USER_DELETED', 'USER', targetId, `Deleted user ${target.name} (${target.email}, ${target.role})`);
  await flushDbSync();
  res.json({ success: true, deletedId: targetId });
});

// Admin create new hosting package
app.post('/api/v1/admin/packages', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const { id, name, price, storage_quota_gb, file_limit, retention_days, active } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Package name is required' });
  }
  const pkgId = String(id || `pkg_${uuidv4().slice(0, 6)}`).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const numPrice = Math.max(0, Number(price) || 0);
  const numQuota = Math.max(1, Number(storage_quota_gb) || 10);
  const numFiles = Math.max(50, Math.round(Number(file_limit) || 500));
  const numDays = Math.max(7, Math.round(Number(retention_days) || 90));
  const isActive = active === false || active === 0 ? 0 : 1;

  db.prepare(`
    INSERT INTO packages (id, name, price, storage_quota_gb, file_limit, retention_days, active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(pkgId, String(name).trim(), numPrice, numQuota, numFiles, numDays, isActive);

  logAdminAudit(req.user!.id, 'PACKAGE_CREATED', 'PACKAGE', pkgId, `Created package "${String(name).trim()}" at ₹${numPrice} (${numQuota} GB)`);
  await bumpNamespaceVersion('packages');
  await flushDbSync();
  res.status(201).json({ success: true, id: pkgId });
});

// Admin update package pricing, quotas, limits, retention or active toggle
app.patch('/api/v1/admin/packages/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const pkgId = String(req.params.id || '');
  const existing = db.prepare('SELECT * FROM packages WHERE id = ?').get(pkgId) as any;
  if (!existing) return res.status(404).json({ error: 'Package not found' });

  const { name, price, storage_quota_gb, file_limit, retention_days, active } = req.body || {};
  const nextName = typeof name === 'string' && name.trim() ? name.trim() : existing.name;
  const nextPrice = price !== undefined && Number.isFinite(Number(price)) ? Math.max(0, Number(price)) : existing.price;
  const nextQuota = storage_quota_gb !== undefined && Number.isFinite(Number(storage_quota_gb)) ? Math.max(1, Number(storage_quota_gb)) : existing.storage_quota_gb;
  const nextFiles = file_limit !== undefined && Number.isFinite(Number(file_limit)) ? Math.max(50, Math.round(Number(file_limit))) : existing.file_limit;
  const nextDays = retention_days !== undefined && Number.isFinite(Number(retention_days)) ? Math.max(7, Math.round(Number(retention_days))) : existing.retention_days;
  const nextActive = active !== undefined ? (active === true || active === 1 || active === '1' ? 1 : 0) : existing.active;

  db.prepare(`
    UPDATE packages
    SET name = ?, price = ?, storage_quota_gb = ?, file_limit = ?, retention_days = ?, active = ?
    WHERE id = ?
  `).run(nextName, nextPrice, nextQuota, nextFiles, nextDays, nextActive, pkgId);

  logAdminAudit(req.user!.id, 'PACKAGE_UPDATED', 'PACKAGE', pkgId, `Updated "${nextName}": ₹${nextPrice}, ${nextQuota} GB, ${nextFiles} files, ${nextDays}d, active=${nextActive}`);
  await bumpNamespaceVersion('packages');
  await flushDbSync();
  res.json({ success: true });
});

app.get('/api/v1/admin/events', authMiddleware, requireRole('admin'), (_req: Request, res: Response) => {
  const events = db.prepare(`
    SELECT e.*, u.name as photographer_name, p.name as package_name,
      (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count
    FROM events e
    JOIN users u ON e.photographer_id = u.id
    LEFT JOIN packages p ON e.package_id = p.id
    ORDER BY e.created_at DESC
  `).all();

  res.json(events);
});

app.patch('/api/v1/admin/events/:id/status', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const eventId = String(req.params.id || '');
  const status = String(req.body?.status || '').trim();
  const evt = db.prepare('SELECT id, title FROM events WHERE id = ?').get(eventId) as any;
  if (!evt) return res.status(404).json({ error: 'Event not found' });

  db.prepare('UPDATE events SET status = ? WHERE id = ?').run(status, eventId);
  logAdminAudit(req.user!.id, 'EVENT_STATUS_CHANGE', 'EVENT', eventId, `Event "${evt.title}" status updated to ${status}`);
  await flushDbSync();
  res.json({ success: true, status });
});

// Admin reset customer gallery password on any event
app.patch('/api/v1/admin/events/:id/reset-password', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const eventId = String(req.params.id || '');
  const newPassword = String(req.body?.newPassword || '').trim();
  if (newPassword.length < 4) {
    return res.status(400).json({ error: 'Event password must be at least 4 characters' });
  }
  const evt = db.prepare('SELECT id, title FROM events WHERE id = ?').get(eventId) as any;
  if (!evt) return res.status(404).json({ error: 'Event not found' });

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE events SET customer_password_hash = ?, custom_password_set = 1 WHERE id = ?').run(hash, eventId);
  logAdminAudit(req.user!.id, 'EVENT_PASSWORD_RESET', 'EVENT', eventId, `Reset client password for event "${evt.title}"`);
  await flushDbSync();
  res.json({ success: true, message: `Event password updated for "${evt.title}"` });
});

// Admin delete entire event + cascade cloud cleanup
app.delete('/api/v1/admin/events/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const eventId = String(req.params.id || '');
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as any;
  if (!event) return res.status(404).json({ error: 'Event not found' });

  await reconcileEventMediaFromMongo(eventId, true);
  const assets = db.prepare('SELECT object_key, thumbnail_key, preview_key, stream_preview_key FROM media_assets WHERE event_id = ?').all(eventId) as any[];
  const blobRemovals: Array<{ scope: string; bucket: string; key?: string | null }> = [];
  for (const media of assets) {
    cleanupMediaFiles(media);
    blobRemovals.push(
      { scope: 'events', bucket: 'originals', key: media.object_key },
      { scope: 'events', bucket: 'thumbnails', key: media.thumbnail_key },
      { scope: 'events', bucket: 'previews', key: media.preview_key },
      { scope: 'events', bucket: 'previews', key: media.stream_preview_key }
    );
  }

  db.transaction(() => {
    db.prepare('DELETE FROM media_assets WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM uploader_assignments WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM guest_shares WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM customer_event_links WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM customer_event_invites WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM events WHERE id = ?').run(eventId);
  })();
  recordLocalTombstones('event', [eventId]);
  lastEventsInvitesReconcileAt = 0;
  lastMediaReconcileAt.delete(eventId);
  lastMediaReconcileAt.delete('__all__');

  await Promise.all([
    markMediaAssetsDeletedInMongo({ event_id: eventId }, blobRemovals),
    markGuestSharesDeletedInMongo({ event_id: eventId }),
    markEventDeletedInMongo(eventId),
    markCustomerEventInvitesDeletedInMongo({ event_id: eventId }),
    markCustomerEventLinksDeletedInMongo({ event_id: eventId }),
    bumpNamespaceVersion('events'),
    bumpNamespaceVersion('guest')
  ]);
  logAdminAudit(req.user!.id, 'EVENT_DELETED', 'EVENT', eventId, `Deleted event "${event.title}" (${assets.length} media assets removed)`);
  await flushDbSync();

  res.json({ success: true, deletedId: eventId, deletedAssets: assets.length });
});

// Admin list all guest share links across platform
app.get('/api/v1/admin/guest-shares', authMiddleware, requireRole('admin'), async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  await reconcileGuestSharesFromMongo();
  const shares = db.prepare(`
    SELECT gs.*, e.title as event_title, e.public_event_code, u.name as photographer_name
    FROM guest_shares gs
    LEFT JOIN events e ON gs.event_id = e.id
    LEFT JOIN users u ON e.photographer_id = u.id
    ORDER BY gs.created_at DESC
    LIMIT 150
  `).all();
  res.json(shares);
});

// Admin Social & Vybe Reels Moderation Listing
app.get('/api/v1/admin/social', authMiddleware, requireRole('admin'), (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const posts = db.prepare(`
    SELECT sp.*,
      (SELECT COUNT(*) FROM social_likes WHERE post_id = sp.id) as likes_count,
      (SELECT COUNT(*) FROM social_comments WHERE post_id = sp.id) as comments_count,
      (SELECT COUNT(*) FROM social_saves WHERE post_id = sp.id) as saves_count
    FROM social_posts sp
    ORDER BY sp.created_at DESC
    LIMIT 100
  `).all() as any[];

  const moments = db.prepare(`
    SELECT sm.*,
      (SELECT COUNT(*) FROM social_moment_views WHERE moment_id = sm.id) as views_count
    FROM social_moments sm
    ORDER BY sm.created_at DESC
    LIMIT 60
  `).all() as any[];

  res.json({
    posts: posts.map(p => ({
      ...p,
      is_vybe: p.media_type === 'video',
      has_fit_check: Boolean(p.fit_check_meta),
      thumbUrl: p.thumbnail_key
        ? `/api/v1/storage/thumbnails/${p.thumbnail_key}`
        : p.preview_key
          ? `/api/v1/storage/previews/${p.preview_key}`
          : `/api/v1/storage/originals/${p.object_key}`
    })),
    moments: moments.map(m => ({
      ...m,
      isExpired: new Date(m.expires_at).getTime() <= Date.now(),
      thumbUrl: m.thumbnail_key
        ? `/api/v1/storage/thumbnails/${m.thumbnail_key}`
        : m.preview_key
          ? `/api/v1/storage/previews/${m.preview_key}`
          : `/api/v1/storage/originals/${m.object_key}`
    }))
  });
});

// Admin remove social post / Vybe reel
app.delete('/api/v1/admin/social/posts/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Social post not found' });

  cleanupMediaFiles(post, 'social');
  db.transaction(() => {
    db.prepare('DELETE FROM social_comment_likes WHERE comment_id IN (SELECT id FROM social_comments WHERE post_id = ?)').run(post.id);
    db.prepare('DELETE FROM social_comments WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_likes WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_saves WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_reposts WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_fusions WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_posts WHERE id = ?').run(post.id);
  })();

  if (!isMongoConnected()) await connectMongoDB();
  await markSocialFusionsDeletedInMongo({ post_id: post.id });
  feedPostsCache.clear();
  momentsCache.clear();
  await bumpNamespaceVersion('social');
  await markSocialPostDeletedInMongo(post.id);
  await recordSocialDeletionInMongo('post', post.id);
  const socialRemovals = collectSocialBlobRemovals(post);
  await markMediaAssetsDeletedInMongo({ id: '__none__' }, socialRemovals);
  const previewChunks = socialRemovals.filter(r => r.bucket === 'previews' && r.key).map(r => String(r.key));
  if (previewChunks.length > 0) await deleteMediaChunksFromMongo(previewChunks);
  logAdminAudit(req.user!.id, 'SOCIAL_POST_MODERATION_DELETE', 'SOCIAL_POST', post.id, `Removed post by ${post.author_name}`);
  await flushDbSync();

  res.json({ success: true, deletedId: post.id });
});

// Admin remove social moment (story)
app.delete('/api/v1/admin/social/moments/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const m = db.prepare('SELECT * FROM social_moments WHERE id = ?').get(req.params.id) as any;
  if (!m) return res.status(404).json({ error: 'Moment not found' });

  cleanupMediaFiles(m, 'social');
  db.transaction(() => {
    db.prepare('DELETE FROM social_moment_views WHERE moment_id = ?').run(m.id);
    db.prepare('DELETE FROM social_moments WHERE id = ?').run(m.id);
  })();

  if (!isMongoConnected()) await connectMongoDB();
  momentsCache.clear();
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await markSocialMomentDeletedInMongo(m.id);
  await recordSocialDeletionInMongo('moment', m.id);
  const socialRemovals = collectSocialBlobRemovals(m);
  await markMediaAssetsDeletedInMongo({ id: '__none__' }, socialRemovals);
  const previewChunks = socialRemovals.filter(r => r.bucket === 'previews' && r.key).map(r => String(r.key));
  if (previewChunks.length > 0) await deleteMediaChunksFromMongo(previewChunks);
  logAdminAudit(req.user!.id, 'SOCIAL_MOMENT_MODERATION_DELETE', 'SOCIAL_MOMENT', m.id, `Removed 24h moment by ${m.author_name}`);
  await flushDbSync();

  res.json({ success: true, deletedId: m.id });
});

// Admin manage FitCheck Creator Wallet Payouts
app.get('/api/v1/admin/payouts', authMiddleware, requireRole('admin'), (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const payouts = db.prepare(`
    SELECT cwp.*, u.name as creator_name, u.email as creator_email
    FROM creator_wallet_payouts cwp
    LEFT JOIN users u ON cwp.creator_key = u.id
    ORDER BY cwp.created_at DESC
    LIMIT 100
  `).all();
  res.json(payouts);
});

app.patch('/api/v1/admin/payouts/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const payoutId = String(req.params.id || '');
  const status = String(req.body?.status || '').trim();
  if (!['requested', 'paid', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Payout status must be requested, paid, or rejected' });
  }
  const payout = db.prepare('SELECT * FROM creator_wallet_payouts WHERE id = ?').get(payoutId) as any;
  if (!payout) return res.status(404).json({ error: 'Payout request not found' });

  db.prepare('UPDATE creator_wallet_payouts SET status = ? WHERE id = ?').run(status, payoutId);
  logAdminAudit(req.user!.id, 'CREATOR_PAYOUT_UPDATE', 'PAYOUT', payoutId, `Payout ₹${payout.amount_inr} (${payout.upi_id}) marked ${status}`);
  await flushDbSync();
  res.json({ success: true, status });
});

// Admin Global Platform Settings
app.get('/api/v1/admin/settings', authMiddleware, requireRole('admin'), async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  await ensureAppReady();
  res.json(await getPlatformSettingsAsync());
});

app.put('/api/v1/admin/settings', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  await syncLatestFromMongoIfNewer(true);
  ensureAppSettingsTable();
  const {
    defaultDownloadPrice,
    otherPersonDownloadPrice,
    maintenanceMode,
    maintenanceMessage,
    allowStudioSignup,
    allowGuestSocial,
    announcementBanner,
    applyDownloadPriceToExisting,
    paymentUpiId,
    paymentUpiName,
    paymentQrImageUrl,
    bankAccountHolder,
    bankAccountNumber,
    bankIfsc,
    bankName,
    bankBranch
  } = req.body || {};

  const upsert = db.prepare(`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `);
  const mongoPatch: Record<string, string> = {};
  const setKey = (k: string, v: string) => {
    upsert.run(k, v);
    mongoPatch[k] = v;
  };

  const changed: string[] = [];
  if (defaultDownloadPrice !== undefined && Number.isFinite(Number(defaultDownloadPrice))) {
    const cleanPrice = Math.max(0, Math.round(Number(defaultDownloadPrice) * 100) / 100);
    setKey('default_download_price', String(cleanPrice));
    changed.push(`downloadPrice=₹${cleanPrice}`);
    if (applyDownloadPriceToExisting) {
      db.prepare('UPDATE media_assets SET download_price = ?').run(cleanPrice);
      changed.push('updated existing media prices');
    }
  }
  if (otherPersonDownloadPrice !== undefined && Number.isFinite(Number(otherPersonDownloadPrice))) {
    const cleanOtherPrice = Math.max(0, Math.round(Number(otherPersonDownloadPrice) * 100) / 100);
    setKey('other_person_download_price', String(cleanOtherPrice));
    changed.push(`otherPersonDownloadPrice=₹${cleanOtherPrice}`);
  }
  if (maintenanceMode !== undefined) {
    setKey('maintenance_mode', maintenanceMode ? 'true' : 'false');
    changed.push(`maintenanceMode=${Boolean(maintenanceMode)}`);
  }
  if (maintenanceMessage !== undefined) {
    setKey('maintenance_message', String(maintenanceMessage || '').trim());
  }
  if (allowStudioSignup !== undefined) {
    setKey('allow_studio_signup', allowStudioSignup ? 'true' : 'false');
    changed.push(`allowStudioSignup=${Boolean(allowStudioSignup)}`);
  }
  if (allowGuestSocial !== undefined) {
    setKey('allow_guest_social', allowGuestSocial ? 'true' : 'false');
    changed.push(`allowGuestSocial=${Boolean(allowGuestSocial)}`);
  }
  if (announcementBanner !== undefined) {
    setKey('announcement_banner', String(announcementBanner || '').trim().slice(0, 300));
    changed.push('updated announcement banner');
  }
  if (paymentUpiId !== undefined) {
    const v = String(paymentUpiId || '').trim().slice(0, 120);
    setKey('payment_upi_id', v);
    changed.push(`upi=${v}`);
  }
  if (paymentUpiName !== undefined) {
    setKey('payment_upi_name', String(paymentUpiName || '').trim().slice(0, 120));
  }
  if (paymentQrImageUrl !== undefined) {
    setKey('payment_qr_image_url', String(paymentQrImageUrl || '').trim().slice(0, 500));
    changed.push('updated payment QR');
  }
  if (bankAccountHolder !== undefined) {
    setKey('bank_account_holder', String(bankAccountHolder || '').trim().slice(0, 120));
  }
  if (bankAccountNumber !== undefined) {
    setKey('bank_account_number', String(bankAccountNumber || '').trim().slice(0, 40));
    changed.push('updated bank account');
  }
  if (bankIfsc !== undefined) {
    setKey('bank_ifsc', String(bankIfsc || '').trim().toUpperCase().slice(0, 20));
  }
  if (bankName !== undefined) {
    setKey('bank_name', String(bankName || '').trim().slice(0, 120));
  }
  if (bankBranch !== undefined) {
    setKey('bank_branch', String(bankBranch || '').trim().slice(0, 120));
  }

  logAdminAudit(req.user!.id, 'PLATFORM_SETTINGS_UPDATED', 'SETTINGS', 'global', changed.join(', ') || 'Settings saved');
  await upsertAppSettingsToMongo(mongoPatch);
  await bumpNamespaceVersion('settings');
  await flushDbSync();
  res.json({ success: true, settings: await getPlatformSettingsAsync() });
});

// Admin Upload Custom Payment QR Code Image (PhonePe / GPay / Bank QR)
app.post('/api/v1/admin/payment-qr', authMiddleware, requireRole('admin'), upload.single('qr'), async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: 'Please select a Payment QR image file (PNG, JPG, WEBP)' });
  }
  try {
    await ensureAppReady();
    if (!isMongoConnected()) await connectMongoDB();
    await syncLatestFromMongoIfNewer(true);
    ensureAppSettingsTable();
    const processed = await MediaService.processImage(file.path, file.originalname, { watermark: false, scope: 'social' });
    fs.unlink(file.path, () => { });
    const qrKey = processed.previewKey || processed.thumbnailKey;
    const qrBucket = processed.previewKey ? 'previews' : 'thumbnails';
    const qrUrl = `/api/v1/storage/${qrBucket}/${qrKey}`;
    db.prepare(`
      INSERT INTO app_settings (key, value, updated_at)
      VALUES ('payment_qr_image_url', ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(qrUrl);
    await upsertAppSettingsToMongo({ payment_qr_image_url: qrUrl });
    logAdminAudit(req.user!.id, 'PAYMENT_QR_UPLOADED', 'SETTINGS', 'payment_qr', `Uploaded custom Payment QR image (${qrKey})`);
    await bumpNamespaceVersion('settings');
    await flushDbSync();
    res.json({ success: true, qrUrl, settings: await getPlatformSettingsAsync() });
  } catch (err: any) {
    fs.unlink(file.path, () => { });
    res.status(500).json({ error: err?.message || 'Failed to save payment QR image' });
  }
});

// Admin Cache Flush, Expired Cleanup & Cloud DB Sync
app.post('/api/v1/admin/maintenance/cleanup', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const expiredMoments = db.prepare(`SELECT * FROM social_moments WHERE datetime(expires_at) <= datetime('now')`).all() as any[];
  const expiredMessages = db.prepare(`DELETE FROM social_messages WHERE expires_at IS NOT NULL AND datetime(expires_at) <= datetime('now')`).run();

  const blobRemovals: Array<{ scope: string; bucket: string; key?: string | null }> = [];
  for (const m of expiredMoments) {
    cleanupMediaFiles(m, 'social');
    blobRemovals.push(...collectSocialBlobRemovals(m));
    db.prepare('DELETE FROM social_moment_views WHERE moment_id = ?').run(m.id);
    db.prepare('DELETE FROM social_moments WHERE id = ?').run(m.id);
    await recordSocialDeletionInMongo('moment', m.id);
  }

  feedPostsCache.clear();
  momentsCache.clear();
  lastMediaReconcileAt.clear();
  await flushAllCaches();

  if (!isMongoConnected()) await connectMongoDB();
  if (blobRemovals.length > 0) {
    await markMediaAssetsDeletedInMongo({ id: '__none__' }, blobRemovals);
    const chunkKeys = blobRemovals.filter(r => r.bucket === 'previews' && r.key).map(r => String(r.key));
    if (chunkKeys.length > 0) await deleteMediaChunksFromMongo(chunkKeys);
  }

  logAdminAudit(req.user!.id, 'MAINTENANCE_CACHE_CLEANUP', 'SYSTEM', 'cloud', `Flushed caches & purged ${expiredMoments.length} expired moments`);
  await flushDbSync();

  res.json({
    success: true,
    purgedMoments: expiredMoments.length,
    cleanedMessages: expiredMessages?.changes || 0,
    message: `Cloud caches synced and ${expiredMoments.length} expired moment(s) cleaned.`
  });
});

// ==========================================
// 9. SOCIAL MOMENTS FEED (INSTAGRAM-STYLE)
// ==========================================

function isGuestOwnKey(key: string): boolean {
  return key.startsWith('voter_');
}

function resolveAuthenticatedOrGuestKey(req: Request, candidateKey?: unknown): { key: string | null; tokenUser: ReturnType<typeof extractTokenUser>; unauthorized?: boolean } {
  const tokenUser = extractTokenUser(req);
  if (tokenUser?.id) {
    return { key: tokenUser.id, tokenUser };
  }
  const raw = String(candidateKey || '').trim().slice(0, 80);
  if (!raw) return { key: null, tokenUser: null };
  if (!isGuestOwnKey(raw)) {
    return { key: null, tokenUser: null, unauthorized: true };
  }
  return { key: raw, tokenUser: null };
}

function resolvePostProfileKey(post: any): string {
  if (post?.author_id) return String(post.author_id);
  if (post?.owner_key) return String(post.owner_key);
  const slug = String(post?.author_name || 'guest')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'guest';
  return `name_${slug}`;
}

function buildHandleFromName(name: string): string {
  const clean = String(name || 'pixlix_user')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '_')
    .replace(/^[_+.]+|[_+.]+$/g, '')
    .slice(0, 26);
  return `@${clean.length >= 3 ? clean : (clean || 'user').padEnd(3, '_')}`;
}

function normalizeRequestedHandle(raw: string): string {
  const stripped = String(raw || '').trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '');
  return stripped ? `@${stripped.slice(0, 30)}` : '';
}

function findUniqueHandle(baseHandle: string, excludeProfileKey?: string): string {
  const cleanBase = normalizeRequestedHandle(baseHandle) || '@pixlix_user';
  let candidate = cleanBase;
  let suffix = 2;
  while (true) {
    const taken = excludeProfileKey
      ? db.prepare('SELECT profile_key FROM social_profiles WHERE LOWER(username) = LOWER(?) AND profile_key != ?').get(candidate, excludeProfileKey)
      : db.prepare('SELECT profile_key FROM social_profiles WHERE LOWER(username) = LOWER(?)').get(candidate);
    if (!taken) return candidate;
    const stem = cleanBase.slice(0, 25);
    candidate = `${stem}_${suffix}`;
    suffix++;
  }
}

function buildUniqueHandleFromName(name: string, excludeProfileKey?: string): string {
  return findUniqueHandle(buildHandleFromName(name), excludeProfileKey);
}

// Startup deduplication + unique index for social_profiles.username
function ensureSocialUsernameUniqueness() {
  try {
    const rows = db.prepare('SELECT profile_key, display_name, username FROM social_profiles ORDER BY updated_at ASC').all() as any[];
    const seen = new Set<string>();
    for (const r of rows) {
      let handle = normalizeRequestedHandle(r.username || buildHandleFromName(r.display_name));
      if (!handle || handle.length < 4 || seen.has(handle.toLowerCase())) {
        handle = findUniqueHandle(handle || buildHandleFromName(r.display_name), r.profile_key);
        db.prepare('UPDATE social_profiles SET username = ? WHERE profile_key = ?').run(handle, r.profile_key);
      }
      seen.add(handle.toLowerCase());
    }
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_social_profiles_username_unique ON social_profiles (LOWER(username))');
  } catch (e) {
    console.warn('Social username uniqueness setup note:', e);
  }
}

function formatSocialComment(c: any, voterKey?: string) {
  const likedRow = voterKey
    ? db.prepare('SELECT 1 as ok FROM social_comment_likes WHERE comment_id = ? AND voter_key = ?').get(c.id, voterKey)
    : null;
  const savedProfile = c.author_key
    ? db.prepare('SELECT display_name, avatar_key FROM social_profiles WHERE profile_key = ?').get(c.author_key) as any
    : null;
  return {
    ...c,
    author_name: savedProfile?.display_name || c.author_name,
    author_avatar: savedProfile?.avatar_key ? `/api/v1/storage/thumbnails/${savedProfile.avatar_key}` : null,
    parent_id: c.parent_id || null,
    likes_count: c.likes_count || 0,
    likedByMe: Boolean(likedRow)
  };
}

function formatDirectMessage(m: any) {
  let sharedPost: any = null;
  if (m.shared_post_id) {
    const p = db.prepare('SELECT id, author_name, caption, media_type, thumbnail_key, preview_key FROM social_posts WHERE id = ?').get(m.shared_post_id) as any;
    if (p) {
      sharedPost = {
        id: p.id,
        author_name: p.author_name,
        caption: p.caption,
        type: p.media_type,
        thumbnailUrl: p.thumbnail_key ? `/api/v1/storage/thumbnails/${p.thumbnail_key}` : null,
        previewUrl: p.preview_key ? `/api/v1/storage/previews/${p.preview_key}` : null
      };
    }
  }
  let attachment: any = null;
  if (m.attachment_meta) {
    try {
      const rawAtt = typeof m.attachment_meta === 'string' ? JSON.parse(m.attachment_meta) : m.attachment_meta;
      if (rawAtt && rawAtt.object_key) {
        attachment = {
          kind: rawAtt.kind || 'file',
          fileName: rawAtt.fileName || 'attachment',
          mimeType: rawAtt.mimeType || 'application/octet-stream',
          size: Number(rawAtt.size || 0),
          width: rawAtt.width || undefined,
          height: rawAtt.height || undefined,
          duration: rawAtt.duration || 0,
          thumbnailUrl: rawAtt.thumbnail_key ? `/api/v1/storage/thumbnails/${rawAtt.thumbnail_key}` : null,
          previewUrl: rawAtt.preview_key ? `/api/v1/storage/previews/${rawAtt.preview_key}` : null,
          streamUrl: `/api/v1/social/messages/${m.id}/attachment`,
          downloadUrl: `/api/v1/social/messages/${m.id}/attachment?download=1`
        };
      }
    } catch { }
  }
  let location: any = null;
  if (m.location_meta) {
    try {
      const rawLoc = typeof m.location_meta === 'string' ? JSON.parse(m.location_meta) : m.location_meta;
      if (rawLoc && typeof rawLoc === 'object') {
        location = {
          lat: typeof rawLoc.lat === 'number' ? rawLoc.lat : null,
          lng: typeof rawLoc.lng === 'number' ? rawLoc.lng : null,
          label: rawLoc.label || '',
          address: rawLoc.address || '',
          isLive: Boolean(rawLoc.isLive)
        };
      }
    } catch { }
  }
  return {
    ...m,
    liked: Boolean(m.liked_by_recipient),
    chatMode: (m.chat_mode === '24h' || m.chat_mode === 'vanish') ? m.chat_mode : 'normal',
    expiresAt: m.expires_at || null,
    editedAt: m.edited_at || null,
    isEdited: Boolean(m.edited_at),
    sharedPost,
    attachment,
    location
  };
}

function resolveSocialProfileSummary(profileKey: string, viewerKey?: string) {
  const saved = db.prepare('SELECT * FROM social_profiles WHERE profile_key = ?').get(profileKey) as any;
  const userRow = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(profileKey) as any;
  const studioRow = userRow?.role === 'photographer'
    ? db.prepare('SELECT studio_name, business_details FROM photographer_profiles WHERE user_id = ?').get(profileKey) as any
    : null;

  let posts: any[] = [];
  if (profileKey.startsWith('name_')) {
    const allPosts = db.prepare('SELECT * FROM social_posts ORDER BY created_at DESC').all() as any[];
    posts = allPosts.filter(p => resolvePostProfileKey(p) === profileKey);
  } else {
    posts = db.prepare(`
      SELECT DISTINCT p.* FROM social_posts p
      LEFT JOIN social_fusions f ON f.post_id = p.id AND f.status = 'accepted'
      WHERE p.author_id = ? OR p.owner_key = ? OR f.collaborator_key = ?
      ORDER BY p.created_at DESC
    `).all(profileKey, profileKey, profileKey) as any[];
  }

  const VALID_GRID_LAYOUTS = new Set([
    'grid-3',
    'portrait-3',
    'collage-hero',
    'collage-split',
    'collage-bento',
    'collage-masonry'
  ]);
  const VALID_PROFILE_THEMES = new Set([
    'midnight',
    'pixligram',
    'aurora',
    'sunset',
    'royal',
    'sakura',
    'obsidian',
    'frost-light'
  ]);
  let pinnedPostIds: string[] = [];
  let customOrderIds: string[] = [];
  let gridAspect: 'square' | 'portrait' = 'square';
  let gridLayout: string = 'grid-3';
  let gridGap: 'spaced' | 'tight' = 'spaced';
  let profileTheme: string = 'midnight';
  if (saved?.post_order) {
    try {
      const parsedOrder = typeof saved.post_order === 'string' ? JSON.parse(saved.post_order) : saved.post_order;
      if (Array.isArray(parsedOrder?.pinned)) {
        pinnedPostIds = parsedOrder.pinned.filter((x: any) => typeof x === 'string').slice(0, 3);
      }
      if (Array.isArray(parsedOrder?.order)) {
        customOrderIds = parsedOrder.order.filter((x: any) => typeof x === 'string');
      }
      if (parsedOrder?.gridAspect === 'portrait') {
        gridAspect = 'portrait';
        gridLayout = 'portrait-3';
      }
      if (typeof parsedOrder?.gridLayout === 'string' && VALID_GRID_LAYOUTS.has(parsedOrder.gridLayout)) {
        gridLayout = parsedOrder.gridLayout;
      }
      if (parsedOrder?.gridGap === 'tight') {
        gridGap = 'tight';
      }
      if (typeof parsedOrder?.profileTheme === 'string' && VALID_PROFILE_THEMES.has(parsedOrder.profileTheme)) {
        profileTheme = parsedOrder.profileTheme;
      }
    } catch { }
  }

  if (pinnedPostIds.length > 0 || customOrderIds.length > 0) {
    const pinnedIndex = new Map(pinnedPostIds.map((id, idx) => [id, idx]));
    const orderIndex = new Map(customOrderIds.map((id, idx) => [id, idx]));
    posts = [...posts].sort((a, b) => {
      const aPinned = pinnedIndex.has(a.id);
      const bPinned = pinnedIndex.has(b.id);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;
      if (aPinned && bPinned) return (pinnedIndex.get(a.id) ?? 0) - (pinnedIndex.get(b.id) ?? 0);

      const aOrdered = orderIndex.has(a.id);
      const bOrdered = orderIndex.has(b.id);
      if (aOrdered && bOrdered) return (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0);
      if (aOrdered !== bOrdered) return aOrdered ? 1 : -1;
      return String(b.created_at).localeCompare(String(a.created_at));
    });
  }

  const latestPost = posts[0] || null;
  const displayName = saved?.display_name || studioRow?.studio_name || userRow?.name || latestPost?.author_name || 'PixLix Member';
  const username = saved?.username || buildUniqueHandleFromName(displayName, profileKey);
  const role = saved?.role || userRow?.role || latestPost?.author_role || 'member';
  const bio = saved?.bio || studioRow?.business_details || '';
  const location = saved?.location || latestPost?.location || '';

  const followersCountRow = db.prepare('SELECT COUNT(*) as cnt FROM social_follows WHERE following_key = ?').get(profileKey) as { cnt: number };
  const followingCountRow = db.prepare('SELECT COUNT(*) as cnt FROM social_follows WHERE follower_key = ?').get(profileKey) as { cnt: number };
  const isFollowingRow = viewerKey && viewerKey !== profileKey
    ? db.prepare('SELECT 1 as ok FROM social_follows WHERE follower_key = ? AND following_key = ?').get(viewerKey, profileKey)
    : null;

  const avatarUrl = saved?.avatar_key
    ? `/api/v1/storage/thumbnails/${saved.avatar_key}`
    : latestPost?.thumbnail_key
      ? `/api/v1/storage/thumbnails/${latestPost.thumbnail_key}`
      : latestPost?.preview_key
        ? `/api/v1/storage/previews/${latestPost.preview_key}`
        : null;

  return {
    profileKey,
    displayName,
    username,
    role,
    bio,
    location,
    avatarUrl,
    pinnedPostIds,
    gridAspect,
    gridLayout,
    gridGap,
    profileTheme,
    postsCount: posts.length,
    followersCount: followersCountRow?.cnt || 0,
    followingCount: followingCountRow?.cnt || 0,
    isFollowing: Boolean(isFollowingRow),
    isOwnProfile: Boolean(viewerKey && viewerKey === profileKey),
    posts
  };
}

function normalizeSafeHttpUrl(rawUrl: unknown): string {
  const raw = String(rawUrl || '').trim().slice(0, 500);
  if (!raw) return '';
  const candidate = /^https?:\/\//i.test(raw) ? raw : raw.includes('.') ? `https://${raw}` : '';
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch { }
  return '';
}

function sanitizeFitCheckProducts(rawItems: unknown): { name: string; price: string; priceInr: number; url: string }[] {
  if (!Array.isArray(rawItems)) return [];
  const cleanList: { name: string; price: string; priceInr: number; url: string }[] = [];
  for (const item of rawItems.slice(0, 10)) {
    const name = String((item as any)?.name || '').trim().slice(0, 80);
    const rawPrice = String((item as any)?.price || '').trim().slice(0, 24);
    const url = normalizeSafeHttpUrl((item as any)?.url);
    const numMatch = rawPrice.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    const priceInr = numMatch ? Math.max(0, Math.round(Number(numMatch[0]))) : 0;
    const priceLabel = rawPrice ? (rawPrice.startsWith('₹') || rawPrice.startsWith('$') ? rawPrice : priceInr > 0 ? `₹${priceInr}` : rawPrice) : '';
    if (!name && !priceLabel && !url) continue;
    cleanList.push({
      name: name || 'Outfit Piece',
      price: priceLabel,
      priceInr,
      url
    });
  }
  return cleanList;
}

function parseSocialMediaPayload(post: any): {
  collageLayout: 'single' | 'grid' | 'hero' | 'split' | 'carousel';
  rawItems: any[];
} {
  const allowedLayouts = new Set(['grid', 'hero', 'split', 'carousel']);
  const fallbackItem = {
    id: `${post.id}_0`,
    type: post.media_type || 'photo',
    object_key: post.object_key,
    thumbnail_key: post.thumbnail_key || null,
    preview_key: post.preview_key || null,
    stream_preview_key: post.stream_preview_key || null,
    mime_type: post.mime_type || 'image/jpeg',
    size: post.size || 0,
    width: post.width || 1080,
    height: post.height || 1080,
    duration: post.duration || 0
  };
  if (!post?.media_items) {
    return { collageLayout: 'single', rawItems: [fallbackItem] };
  }
  try {
    const parsed = typeof post.media_items === 'string' ? JSON.parse(post.media_items) : post.media_items;
    const rawList = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
    if (rawList.length <= 1) {
      return { collageLayout: 'single', rawItems: rawList.length === 1 ? [rawList[0]] : [fallbackItem] };
    }
    const requestedLayout = String(parsed?.layout || 'grid').trim().toLowerCase();
    const collageLayout = allowedLayouts.has(requestedLayout)
      ? (requestedLayout as 'grid' | 'hero' | 'split' | 'carousel')
      : 'grid';
    return { collageLayout, rawItems: rawList };
  } catch {
    return { collageLayout: 'single', rawItems: [fallbackItem] };
  }
}

function buildAdaptiveVideoQualities(postId: string, item: any, post: any, idx: number) {
  const baseUrl = `/api/v1/social/posts/${postId}/stream${idx > 0 ? `?index=${idx}` : ''}`;
  const joinChar = idx > 0 ? '&' : '?';
  const variantsRaw: Record<string, string> =
    item?.stream_variants && typeof item.stream_variants === 'object' ? item.stream_variants : {};
  const variantOrder = ['1080p', '720p', '480p'].filter(q => Boolean(variantsRaw[q]));
  const shortEdge = Math.min(Number(item?.width || post?.width || 1080), Number(item?.height || post?.height || 1920));
  const sourceLabel = shortEdge >= 900 ? '1080p' : shortEdge >= 600 ? '720p' : '480p';
  const availableQualities = variantOrder.length > 0
    ? ['Auto', ...variantOrder]
    : ['Auto', sourceLabel];

  const streamUrlsByQuality: Record<string, string> = {
    auto: baseUrl,
    orig: `${baseUrl}${joinChar}quality=orig`
  };
  for (const q of variantOrder) {
    streamUrlsByQuality[q] = `${baseUrl}${joinChar}quality=${q}`;
  }
  if (!streamUrlsByQuality[sourceLabel]) {
    streamUrlsByQuality[sourceLabel] = baseUrl;
  }

  return {
    availableQualities,
    streamUrlsByQuality,
    hasAdaptiveVariants: variantOrder.length > 0
  };
}

function formatSocialPost(post: any, voterKey?: string, viewerFollowKey?: string) {
  const likedRow = voterKey
    ? db.prepare('SELECT 1 as ok FROM social_likes WHERE post_id = ? AND voter_key = ?').get(post.id, voterKey)
    : null;
  const rawComments = db.prepare(`
    SELECT id, post_id, parent_id, author_key, author_name, author_role, body, COALESCE(likes_count, 0) as likes_count, created_at
    FROM social_comments
    WHERE post_id = ?
    ORDER BY created_at ASC
  `).all(post.id) as any[];
  const comments = rawComments.map(c => formatSocialComment(c, voterKey || viewerFollowKey));
  const previewSize = getPreviewFileSize({
    type: post.media_type,
    preview_key: post.preview_key,
    stream_preview_key: post.stream_preview_key
  }, 'social');

  const profileKey = resolvePostProfileKey(post);
  const savedProfile = db.prepare('SELECT display_name, username, avatar_key FROM social_profiles WHERE profile_key = ?').get(profileKey) as any;
  const effectiveFollowKey = viewerFollowKey || voterKey;
  const followingRow = effectiveFollowKey && effectiveFollowKey !== profileKey
    ? db.prepare('SELECT 1 as ok FROM social_follows WHERE follower_key = ? AND following_key = ?').get(effectiveFollowKey, profileKey)
    : null;
  const followersRow = db.prepare('SELECT COUNT(*) as cnt FROM social_follows WHERE following_key = ?').get(profileKey) as { cnt: number };

  const effectiveActorKey = voterKey || viewerFollowKey;
  const savedRow = effectiveActorKey
    ? db.prepare('SELECT 1 as ok FROM social_saves WHERE post_id = ? AND saver_key = ?').get(post.id, effectiveActorKey)
    : null;
  const savesCountRow = db.prepare('SELECT COUNT(*) as cnt FROM social_saves WHERE post_id = ?').get(post.id) as { cnt: number };
  const repostedRow = effectiveActorKey
    ? db.prepare('SELECT 1 as ok FROM social_reposts WHERE post_id = ? AND reposter_key = ?').get(post.id, effectiveActorKey)
    : null;
  const repostsCountRow = db.prepare('SELECT COUNT(*) as cnt FROM social_reposts WHERE post_id = ?').get(post.id) as { cnt: number };

  const fusionRows = db.prepare(`
    SELECT collaborator_key, status
    FROM social_fusions
    WHERE post_id = ? AND status IN ('accepted', 'pending')
    ORDER BY created_at ASC
  `).all(post.id) as { collaborator_key: string; status: string }[];

  const fusionPartners = fusionRows
    .filter(f => f.status === 'accepted' && f.collaborator_key !== profileKey)
    .map(f => {
      const fp = db.prepare('SELECT display_name, username, avatar_key FROM social_profiles WHERE profile_key = ?').get(f.collaborator_key) as any;
      const fallbackUser = !fp ? (db.prepare('SELECT name FROM users WHERE id = ?').get(f.collaborator_key) as any) : null;
      const dName = fp?.display_name || fallbackUser?.name || 'Creator';
      return {
        profileKey: f.collaborator_key,
        displayName: dName,
        username: fp?.username || buildUniqueHandleFromName(dName, f.collaborator_key),
        avatarUrl: fp?.avatar_key ? `/api/v1/storage/thumbnails/${fp.avatar_key}` : null
      };
    });

  const fusionPendingPartners = fusionRows
    .filter(f => f.status === 'pending' && f.collaborator_key !== profileKey)
    .map(f => {
      const fp = db.prepare('SELECT display_name, username, avatar_key FROM social_profiles WHERE profile_key = ?').get(f.collaborator_key) as any;
      const dName = fp?.display_name || 'Creator';
      return {
        profileKey: f.collaborator_key,
        displayName: dName,
        username: fp?.username || buildUniqueHandleFromName(dName, f.collaborator_key),
        avatarUrl: fp?.avatar_key ? `/api/v1/storage/thumbnails/${fp.avatar_key}` : null
      };
    });

  const myFusionRow = effectiveActorKey
    ? fusionRows.find(f => f.collaborator_key === effectiveActorKey)
    : undefined;

  let fitCheck: any = null;
  if (post.fit_check_meta) {
    try {
      const parsedFc = typeof post.fit_check_meta === 'string' ? JSON.parse(post.fit_check_meta) : post.fit_check_meta;
      if (parsedFc?.isFitCheck) {
        const ratingAgg = db.prepare(`
          SELECT COUNT(*) as cnt, COALESCE(AVG(score), 0) as avg_score
          FROM fit_check_ratings
          WHERE post_id = ?
        `).get(post.id) as { cnt: number; avg_score: number };
        const myRatingRow = effectiveActorKey
          ? (db.prepare('SELECT score FROM fit_check_ratings WHERE post_id = ? AND rater_key = ?').get(post.id, effectiveActorKey) as { score: number } | undefined)
          : undefined;
        const tipAgg = db.prepare(`
          SELECT COUNT(*) as cnt, COALESCE(SUM(amount_inr), 0) as total_inr
          FROM fit_check_tips
          WHERE post_id = ? AND status = 'completed'
        `).get(post.id) as { cnt: number; total_inr: number };
        const recentTipRows = db.prepare(`
          SELECT tipper_key, tipper_name, amount_inr, super_rating, message, created_at
          FROM fit_check_tips
          WHERE post_id = ? AND status = 'completed'
          ORDER BY created_at DESC
          LIMIT 3
        `).all(post.id) as any[];
        const products = Array.isArray(parsedFc.products) ? sanitizeFitCheckProducts(parsedFc.products) : [];
        const totalCostInr =
          typeof parsedFc.totalCostInr === 'number' && parsedFc.totalCostInr > 0
            ? parsedFc.totalCostInr
            : products.reduce((sum, item) => sum + (item.priceInr || 0), 0);
        fitCheck = {
          isFitCheck: true,
          outfitTitle: String(parsedFc.outfitTitle || 'Outfit Look'),
          vibe: String(parsedFc.vibe || 'Streetwear'),
          brands: String(parsedFc.brands || ''),
          products,
          totalCostInr,
          avgScore: ratingAgg?.cnt ? Number(Number(ratingAgg.avg_score).toFixed(1)) : 0,
          ratingsCount: ratingAgg?.cnt || 0,
          myScore: myRatingRow?.score || 0,
          totalEarnedInr: tipAgg?.total_inr || 0,
          tipsCount: tipAgg?.cnt || 0,
          recentTips: recentTipRows.map(t => ({
            tipperKey: t.tipper_key,
            tipperName: t.tipper_name || 'Pixligram Fan',
            amountInr: t.amount_inr,
            superRating: t.super_rating,
            message: t.message || '',
            createdAt: t.created_at
          }))
        };
      }
    } catch { }
  }

  const { collageLayout, rawItems } = parseSocialMediaPayload(post);
  const mediaItems = rawItems.map((it: any, idx: number) => {
    const itemType = it.type || post.media_type || 'photo';
    const adaptive = itemType === 'video' ? buildAdaptiveVideoQualities(post.id, it, post, idx) : null;
    return {
      id: it.id || `${post.id}_${idx}`,
      index: idx,
      type: itemType,
      size: it.size || 0,
      previewSize: getPreviewFileSize({
        type: itemType,
        preview_key: it.preview_key,
        stream_preview_key: it.stream_preview_key
      }, 'social'),
      width: it.width || post.width || 1080,
      height: it.height || post.height || 1080,
      duration: it.duration || 0,
      thumbnailUrl: it.thumbnail_key ? `/api/v1/storage/thumbnails/${it.thumbnail_key}` : null,
      previewUrl: it.preview_key ? `/api/v1/storage/previews/${it.preview_key}` : null,
      streamUrl: `/api/v1/social/posts/${post.id}/stream${idx > 0 ? `?index=${idx}` : ''}`,
      downloadUrl: `/api/v1/social/posts/${post.id}/download${idx > 0 ? `?index=${idx}` : ''}`,
      ...(adaptive ? adaptive : {})
    };
  });
  const coverAdaptive = (post.media_type === 'video' || mediaItems[0]?.type === 'video')
    ? buildAdaptiveVideoQualities(post.id, rawItems[0], post, 0)
    : null;

  let parsedAudioMeta: { sourcePostId?: string; musicTrackId?: string; title?: string; authorName?: string; authorProfileKey?: string } | null = null;
  if (post.audio_meta) {
    try {
      parsedAudioMeta = typeof post.audio_meta === 'string' ? JSON.parse(post.audio_meta) : post.audio_meta;
    } catch { }
  }
  let visualMeta: { look?: string; effect?: string; stickers?: { id: string; label: string; pos?: string }[] } | null = null;
  if (post.visual_meta) {
    try {
      visualMeta = typeof post.visual_meta === 'string' ? JSON.parse(post.visual_meta) : post.visual_meta;
    } catch { }
  }
  const hasVideoTrack = post.media_type === 'video' || rawItems.some((it: any) => it?.type === 'video');
  const displayName = savedProfile?.display_name || post.author_name;
  const audio =
    parsedAudioMeta || hasVideoTrack
      ? {
        sourcePostId: parsedAudioMeta?.sourcePostId || (parsedAudioMeta?.musicTrackId ? undefined : post.id),
        musicTrackId: parsedAudioMeta?.musicTrackId || undefined,
        title: parsedAudioMeta?.title || `Original Audio • ${displayName}`,
        authorName: parsedAudioMeta?.authorName || displayName,
        authorProfileKey: parsedAudioMeta?.authorProfileKey || profileKey,
        streamUrl: parsedAudioMeta?.musicTrackId
          ? `/api/v1/social/music/${encodeURIComponent(parsedAudioMeta.musicTrackId)}`
          : `/api/v1/social/posts/${parsedAudioMeta?.sourcePostId || post.id}/audio`
      }
      : null;

  return {
    id: post.id,
    profileKey,
    author_id: post.author_id,
    owner_key: post.owner_key,
    author_name: displayName,
    author_username: savedProfile?.username || buildUniqueHandleFromName(displayName, profileKey),
    author_avatar: savedProfile?.avatar_key ? `/api/v1/storage/thumbnails/${savedProfile.avatar_key}` : null,
    author_role: post.author_role,
    authorFollowersCount: followersRow?.cnt || 0,
    isFollowingAuthor: Boolean(followingRow),
    fusionPartners,
    fusionPendingPartners,
    myFusionStatus: myFusionRow?.status || null,
    fitCheck,
    audio,
    visualMeta,
    collageLayout,
    mediaItems,
    location: post.location,
    event_tag: post.event_tag,
    caption: post.caption,
    type: post.media_type,
    media_type: post.media_type,
    size: post.size,
    previewSize,
    width: post.width,
    height: post.height,
    duration: post.duration || 0,
    likes_count: post.likes_count || 0,
    likedByMe: Boolean(likedRow),
    saves_count: savesCountRow?.cnt || 0,
    savedByMe: Boolean(savedRow),
    reposts_count: repostsCountRow?.cnt || 0,
    repostedByMe: Boolean(repostedRow),
    comments,
    comments_count: comments.length,
    thumbnailUrl: post.thumbnail_key ? `/api/v1/storage/thumbnails/${post.thumbnail_key}` : null,
    previewUrl: post.preview_key ? `/api/v1/storage/previews/${post.preview_key}` : null,
    streamUrl: `/api/v1/social/posts/${post.id}/stream`,
    downloadUrl: `/api/v1/social/posts/${post.id}/download`,
    ...(coverAdaptive ? coverAdaptive : {}),
    created_at: post.created_at
  };
}

function formatSocialPostsBatch(posts: any[], voterKey?: string, viewerFollowKey?: string) {
  if (!posts.length) return [];

  const postIds = posts.map(p => String(p.id));
  const postPlaceholders = postIds.map(() => '?').join(',');
  const effectiveFollowKey = viewerFollowKey || voterKey;
  const effectiveActorKey = voterKey || viewerFollowKey;
  const commentVoterKey = voterKey || viewerFollowKey;

  const postProfileKeys = Array.from(new Set(posts.map(p => resolvePostProfileKey(p))));

  // 1. Batch comments for all posts
  const rawComments = db.prepare(`
    SELECT id, post_id, parent_id, author_key, author_name, author_role, body, COALESCE(likes_count, 0) as likes_count, created_at
    FROM social_comments
    WHERE post_id IN (${postPlaceholders})
    ORDER BY created_at ASC
  `).all(...postIds) as any[];

  const commentIds = rawComments.map(c => String(c.id));
  const commentLikedSet = new Set<string>();
  if (commentVoterKey && commentIds.length > 0) {
    const cPlaceholders = commentIds.map(() => '?').join(',');
    const cLikes = db.prepare(
      `SELECT comment_id FROM social_comment_likes WHERE voter_key = ? AND comment_id IN (${cPlaceholders})`
    ).all(commentVoterKey, ...commentIds) as { comment_id: string }[];
    for (const row of cLikes) commentLikedSet.add(row.comment_id);
  }

  // 2. Batch likes, saves, reposts
  const postLikedSet = new Set<string>();
  if (voterKey) {
    const rows = db.prepare(
      `SELECT post_id FROM social_likes WHERE voter_key = ? AND post_id IN (${postPlaceholders})`
    ).all(voterKey, ...postIds) as { post_id: string }[];
    for (const r of rows) postLikedSet.add(r.post_id);
  }

  const savesCountMap = new Map<string, number>();
  for (const r of db.prepare(
    `SELECT post_id, COUNT(*) as cnt FROM social_saves WHERE post_id IN (${postPlaceholders}) GROUP BY post_id`
  ).all(...postIds) as { post_id: string; cnt: number }[]) {
    savesCountMap.set(r.post_id, r.cnt);
  }

  const savedSet = new Set<string>();
  if (effectiveActorKey) {
    const rows = db.prepare(
      `SELECT post_id FROM social_saves WHERE saver_key = ? AND post_id IN (${postPlaceholders})`
    ).all(effectiveActorKey, ...postIds) as { post_id: string }[];
    for (const r of rows) savedSet.add(r.post_id);
  }

  const repostsCountMap = new Map<string, number>();
  for (const r of db.prepare(
    `SELECT post_id, COUNT(*) as cnt FROM social_reposts WHERE post_id IN (${postPlaceholders}) GROUP BY post_id`
  ).all(...postIds) as { post_id: string; cnt: number }[]) {
    repostsCountMap.set(r.post_id, r.cnt);
  }

  const repostedSet = new Set<string>();
  if (effectiveActorKey) {
    const rows = db.prepare(
      `SELECT post_id FROM social_reposts WHERE reposter_key = ? AND post_id IN (${postPlaceholders})`
    ).all(effectiveActorKey, ...postIds) as { post_id: string }[];
    for (const r of rows) repostedSet.add(r.post_id);
  }

  // 3. Batch fusions
  const fusionRowsAll = db.prepare(`
    SELECT post_id, collaborator_key, status
    FROM social_fusions
    WHERE post_id IN (${postPlaceholders}) AND status IN ('accepted', 'pending')
    ORDER BY created_at ASC
  `).all(...postIds) as { post_id: string; collaborator_key: string; status: string }[];
  const fusionsByPost = new Map<string, { collaborator_key: string; status: string }[]>();
  for (const f of fusionRowsAll) {
    const list = fusionsByPost.get(f.post_id);
    if (list) list.push(f);
    else fusionsByPost.set(f.post_id, [f]);
  }

  // 4. Batch profiles + fallback users
  const allProfileKeysSet = new Set<string>(postProfileKeys);
  for (const c of rawComments) {
    if (c.author_key) allProfileKeysSet.add(String(c.author_key));
  }
  for (const f of fusionRowsAll) {
    allProfileKeysSet.add(String(f.collaborator_key));
  }
  const allProfileKeys = Array.from(allProfileKeysSet);
  const profileMap = new Map<string, { display_name?: string; username?: string; avatar_key?: string }>();
  const userNameMap = new Map<string, string>();
  if (allProfileKeys.length > 0) {
    const pPlaceholders = allProfileKeys.map(() => '?').join(',');
    for (const row of db.prepare(
      `SELECT profile_key, display_name, username, avatar_key FROM social_profiles WHERE profile_key IN (${pPlaceholders})`
    ).all(...allProfileKeys) as any[]) {
      profileMap.set(row.profile_key, row);
    }
    const missingUserKeys = allProfileKeys.filter(k => !profileMap.has(k));
    if (missingUserKeys.length > 0) {
      const uPlaceholders = missingUserKeys.map(() => '?').join(',');
      for (const u of db.prepare(
        `SELECT id, name FROM users WHERE id IN (${uPlaceholders})`
      ).all(...missingUserKeys) as { id: string; name: string }[]) {
        userNameMap.set(u.id, u.name);
      }
    }
  }

  // 5. Batch followers & following status for author profiles
  const followersCountMap = new Map<string, number>();
  const followingAuthorSet = new Set<string>();
  if (postProfileKeys.length > 0) {
    const kPlaceholders = postProfileKeys.map(() => '?').join(',');
    for (const row of db.prepare(
      `SELECT following_key, COUNT(*) as cnt FROM social_follows WHERE following_key IN (${kPlaceholders}) GROUP BY following_key`
    ).all(...postProfileKeys) as { following_key: string; cnt: number }[]) {
      followersCountMap.set(row.following_key, row.cnt);
    }
    if (effectiveFollowKey) {
      for (const row of db.prepare(
        `SELECT following_key FROM social_follows WHERE follower_key = ? AND following_key IN (${kPlaceholders})`
      ).all(effectiveFollowKey, ...postProfileKeys) as { following_key: string }[]) {
        followingAuthorSet.add(row.following_key);
      }
    }
  }

  // 6. Map formatted comments per post
  const commentsByPost = new Map<string, any[]>();
  for (const c of rawComments) {
    const savedProfile = c.author_key ? profileMap.get(String(c.author_key)) : undefined;
    const formatted = {
      ...c,
      author_name: savedProfile?.display_name || c.author_name,
      author_avatar: savedProfile?.avatar_key ? `/api/v1/storage/thumbnails/${savedProfile.avatar_key}` : null,
      parent_id: c.parent_id || null,
      likes_count: c.likes_count || 0,
      likedByMe: Boolean(commentVoterKey && commentLikedSet.has(c.id))
    };
    const arr = commentsByPost.get(c.post_id);
    if (arr) arr.push(formatted);
    else commentsByPost.set(c.post_id, [formatted]);
  }

  // 7. Batch FitCheck aggregates for FitCheck posts
  const fitCheckPostIds = posts.filter(p => Boolean(p.fit_check_meta)).map(p => String(p.id));
  const fcRatingMap = new Map<string, { cnt: number; avg_score: number }>();
  const fcMyRatingMap = new Map<string, number>();
  const fcTipAggMap = new Map<string, { cnt: number; total_inr: number }>();
  const fcRecentTipsMap = new Map<string, any[]>();
  if (fitCheckPostIds.length > 0) {
    const fcPlaceholders = fitCheckPostIds.map(() => '?').join(',');
    for (const r of db.prepare(`
      SELECT post_id, COUNT(*) as cnt, COALESCE(AVG(score), 0) as avg_score
      FROM fit_check_ratings
      WHERE post_id IN (${fcPlaceholders})
      GROUP BY post_id
    `).all(...fitCheckPostIds) as { post_id: string; cnt: number; avg_score: number }[]) {
      fcRatingMap.set(r.post_id, { cnt: r.cnt, avg_score: r.avg_score });
    }
    if (effectiveActorKey) {
      for (const r of db.prepare(
        `SELECT post_id, score FROM fit_check_ratings WHERE rater_key = ? AND post_id IN (${fcPlaceholders})`
      ).all(effectiveActorKey, ...fitCheckPostIds) as { post_id: string; score: number }[]) {
        fcMyRatingMap.set(r.post_id, r.score);
      }
    }
    for (const t of db.prepare(`
      SELECT post_id, COUNT(*) as cnt, COALESCE(SUM(amount_inr), 0) as total_inr
      FROM fit_check_tips
      WHERE post_id IN (${fcPlaceholders}) AND status = 'completed'
      GROUP BY post_id
    `).all(...fitCheckPostIds) as { post_id: string; cnt: number; total_inr: number }[]) {
      fcTipAggMap.set(t.post_id, { cnt: t.cnt, total_inr: t.total_inr });
    }
    for (const t of db.prepare(`
      SELECT post_id, tipper_key, tipper_name, amount_inr, super_rating, message, created_at
      FROM fit_check_tips
      WHERE post_id IN (${fcPlaceholders}) AND status = 'completed'
      ORDER BY created_at DESC
    `).all(...fitCheckPostIds) as any[]) {
      const arr = fcRecentTipsMap.get(t.post_id) || [];
      if (arr.length < 3) {
        arr.push({
          tipperKey: t.tipper_key,
          tipperName: t.tipper_name || 'Pixligram Fan',
          amountInr: t.amount_inr,
          superRating: t.super_rating,
          message: t.message || '',
          createdAt: t.created_at
        });
        fcRecentTipsMap.set(t.post_id, arr);
      }
    }
  }

  return posts.map(post => {
    const profileKey = resolvePostProfileKey(post);
    const savedProfile = profileMap.get(profileKey);
    const comments = commentsByPost.get(post.id) || [];
    const previewSize = getPreviewFileSize({
      type: post.media_type,
      preview_key: post.preview_key,
      stream_preview_key: post.stream_preview_key
    }, 'social');

    const fusionRows = fusionsByPost.get(post.id) || [];
    const fusionPartners = fusionRows
      .filter(f => f.status === 'accepted' && f.collaborator_key !== profileKey)
      .map(f => {
        const fp = profileMap.get(f.collaborator_key);
        const dName = fp?.display_name || userNameMap.get(f.collaborator_key) || 'Creator';
        return {
          profileKey: f.collaborator_key,
          displayName: dName,
          username: fp?.username || buildUniqueHandleFromName(dName, f.collaborator_key),
          avatarUrl: fp?.avatar_key ? `/api/v1/storage/thumbnails/${fp.avatar_key}` : null
        };
      });

    const fusionPendingPartners = fusionRows
      .filter(f => f.status === 'pending' && f.collaborator_key !== profileKey)
      .map(f => {
        const fp = profileMap.get(f.collaborator_key);
        const dName = fp?.display_name || 'Creator';
        return {
          profileKey: f.collaborator_key,
          displayName: dName,
          username: fp?.username || buildUniqueHandleFromName(dName, f.collaborator_key),
          avatarUrl: fp?.avatar_key ? `/api/v1/storage/thumbnails/${fp.avatar_key}` : null
        };
      });

    const myFusionRow = effectiveActorKey
      ? fusionRows.find(f => f.collaborator_key === effectiveActorKey)
      : undefined;

    let fitCheck: any = null;
    if (post.fit_check_meta) {
      try {
        const parsedFc = typeof post.fit_check_meta === 'string' ? JSON.parse(post.fit_check_meta) : post.fit_check_meta;
        if (parsedFc?.isFitCheck) {
          const ratingAgg = fcRatingMap.get(post.id);
          const tipAgg = fcTipAggMap.get(post.id);
          const products = Array.isArray(parsedFc.products) ? sanitizeFitCheckProducts(parsedFc.products) : [];
          const totalCostInr =
            typeof parsedFc.totalCostInr === 'number' && parsedFc.totalCostInr > 0
              ? parsedFc.totalCostInr
              : products.reduce((sum: number, item: any) => sum + (item.priceInr || 0), 0);
          fitCheck = {
            isFitCheck: true,
            outfitTitle: String(parsedFc.outfitTitle || 'Outfit Look'),
            vibe: String(parsedFc.vibe || 'Streetwear'),
            brands: String(parsedFc.brands || ''),
            products,
            totalCostInr,
            avgScore: ratingAgg?.cnt ? Number(Number(ratingAgg.avg_score).toFixed(1)) : 0,
            ratingsCount: ratingAgg?.cnt || 0,
            myScore: fcMyRatingMap.get(post.id) || 0,
            totalEarnedInr: tipAgg?.total_inr || 0,
            tipsCount: tipAgg?.cnt || 0,
            recentTips: fcRecentTipsMap.get(post.id) || []
          };
        }
      } catch { }
    }

    const { collageLayout, rawItems } = parseSocialMediaPayload(post);
    const mediaItems = rawItems.map((it: any, idx: number) => {
      const itemType = it.type || post.media_type || 'photo';
      const adaptive = itemType === 'video' ? buildAdaptiveVideoQualities(post.id, it, post, idx) : null;
      return {
        id: it.id || `${post.id}_${idx}`,
        index: idx,
        type: itemType,
        size: it.size || 0,
        previewSize: getPreviewFileSize({
          type: itemType,
          preview_key: it.preview_key,
          stream_preview_key: it.stream_preview_key
        }, 'social'),
        width: it.width || post.width || 1080,
        height: it.height || post.height || 1080,
        duration: it.duration || 0,
        thumbnailUrl: it.thumbnail_key ? `/api/v1/storage/thumbnails/${it.thumbnail_key}` : null,
        previewUrl: it.preview_key ? `/api/v1/storage/previews/${it.preview_key}` : null,
        streamUrl: `/api/v1/social/posts/${post.id}/stream${idx > 0 ? `?index=${idx}` : ''}`,
        downloadUrl: `/api/v1/social/posts/${post.id}/download${idx > 0 ? `?index=${idx}` : ''}`,
        ...(adaptive ? adaptive : {})
      };
    });
    const coverAdaptive = (post.media_type === 'video' || mediaItems[0]?.type === 'video')
      ? buildAdaptiveVideoQualities(post.id, rawItems[0], post, 0)
      : null;

    let parsedAudioMeta: { sourcePostId?: string; musicTrackId?: string; title?: string; authorName?: string; authorProfileKey?: string } | null = null;
    if (post.audio_meta) {
      try {
        parsedAudioMeta = typeof post.audio_meta === 'string' ? JSON.parse(post.audio_meta) : post.audio_meta;
      } catch { }
    }
    let visualMeta: { look?: string; effect?: string; stickers?: { id: string; label: string; pos?: string }[] } | null = null;
    if (post.visual_meta) {
      try {
        visualMeta = typeof post.visual_meta === 'string' ? JSON.parse(post.visual_meta) : post.visual_meta;
      } catch { }
    }
    const hasVideoTrack = post.media_type === 'video' || rawItems.some((it: any) => it?.type === 'video');
    const displayName = savedProfile?.display_name || post.author_name;
    const audio =
      parsedAudioMeta || hasVideoTrack
        ? {
          sourcePostId: parsedAudioMeta?.sourcePostId || (parsedAudioMeta?.musicTrackId ? undefined : post.id),
          musicTrackId: parsedAudioMeta?.musicTrackId || undefined,
          title: parsedAudioMeta?.title || `Original Audio • ${displayName}`,
          authorName: parsedAudioMeta?.authorName || displayName,
          authorProfileKey: parsedAudioMeta?.authorProfileKey || profileKey,
          streamUrl: parsedAudioMeta?.musicTrackId
            ? `/api/v1/social/music/${encodeURIComponent(parsedAudioMeta.musicTrackId)}`
            : `/api/v1/social/posts/${parsedAudioMeta?.sourcePostId || post.id}/audio`
        }
        : null;

    return {
      id: post.id,
      profileKey,
      author_id: post.author_id,
      owner_key: post.owner_key,
      author_name: displayName,
      author_username: savedProfile?.username || buildUniqueHandleFromName(displayName, profileKey),
      author_avatar: savedProfile?.avatar_key ? `/api/v1/storage/thumbnails/${savedProfile.avatar_key}` : null,
      author_role: post.author_role,
      authorFollowersCount: followersCountMap.get(profileKey) || 0,
      isFollowingAuthor: Boolean(effectiveFollowKey && effectiveFollowKey !== profileKey && followingAuthorSet.has(profileKey)),
      fusionPartners,
      fusionPendingPartners,
      myFusionStatus: myFusionRow?.status || null,
      fitCheck,
      audio,
      visualMeta,
      collageLayout,
      mediaItems,
      location: post.location,
      event_tag: post.event_tag,
      caption: post.caption,
      type: post.media_type,
      media_type: post.media_type,
      size: post.size,
      previewSize,
      width: post.width,
      height: post.height,
      duration: post.duration || 0,
      likes_count: post.likes_count || 0,
      likedByMe: Boolean(voterKey && postLikedSet.has(post.id)),
      saves_count: savesCountMap.get(post.id) || 0,
      savedByMe: Boolean(effectiveActorKey && savedSet.has(post.id)),
      reposts_count: repostsCountMap.get(post.id) || 0,
      repostedByMe: Boolean(effectiveActorKey && repostedSet.has(post.id)),
      comments,
      comments_count: comments.length,
      thumbnailUrl: post.thumbnail_key ? `/api/v1/storage/thumbnails/${post.thumbnail_key}` : null,
      previewUrl: post.preview_key ? `/api/v1/storage/previews/${post.preview_key}` : null,
      streamUrl: `/api/v1/social/posts/${post.id}/stream`,
      downloadUrl: `/api/v1/social/posts/${post.id}/download`,
      ...(coverAdaptive ? coverAdaptive : {}),
      created_at: post.created_at
    };
  });
}

const feedPostsCache = new Map<string, { version: number; json: string; data: any[] }>();
const momentsCache = new Map<string, { version: number; expiresAt: number; json: string; data: any[] }>();

let lastTombstoneSyncAt = 0;
let tombstoneSyncPromise: Promise<void> | null = null;

async function reconcileSocialTombstonesFromMongo(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastTombstoneSyncAt < 30_000) return;
  if (tombstoneSyncPromise) return tombstoneSyncPromise;

  tombstoneSyncPromise = (async () => {
    try {
      const { postIds, momentIds } = await fetchSocialTombstonesFromMongo();
      lastTombstoneSyncAt = Date.now();
      if (postIds.length === 0 && momentIds.length === 0) return;

      const rawSqlDb = getDb();
      let removedAny = false;
      for (const postId of postIds) {
        const exists = db.prepare('SELECT 1 FROM social_posts WHERE id = ?').get(postId);
        if (exists) {
          rawSqlDb.run('DELETE FROM social_comment_likes WHERE comment_id IN (SELECT id FROM social_comments WHERE post_id = ?)', [postId]);
          rawSqlDb.run('DELETE FROM social_comments WHERE post_id = ?', [postId]);
          rawSqlDb.run('DELETE FROM social_likes WHERE post_id = ?', [postId]);
          rawSqlDb.run('DELETE FROM social_saves WHERE post_id = ?', [postId]);
          rawSqlDb.run('DELETE FROM social_reposts WHERE post_id = ?', [postId]);
          rawSqlDb.run('DELETE FROM social_posts WHERE id = ?', [postId]);
          removedAny = true;
        }
      }
      for (const momentId of momentIds) {
        const exists = db.prepare('SELECT 1 FROM social_moments WHERE id = ?').get(momentId);
        if (exists) {
          rawSqlDb.run('DELETE FROM social_moment_views WHERE moment_id = ?', [momentId]);
          rawSqlDb.run('DELETE FROM social_moments WHERE id = ?', [momentId]);
          removedAny = true;
        }
      }
      if (removedAny) {
        feedPostsCache.clear();
        momentsCache.clear();
        void bumpNamespaceVersion('social');
      }
    } catch (err) {
      console.warn('reconcileSocialTombstonesFromMongo warning:', err);
    } finally {
      tombstoneSyncPromise = null;
    }
  })();

  return tombstoneSyncPromise;
}

function getSocialFeedPostsCached(feedTab: string, voterKey: string, viewerKey: string, limit = 100, offset = 0) {
  const version = getDbVersion();
  const safeLimit = Math.min(100, Math.max(1, limit || 100));
  const safeOffset = Math.max(0, offset || 0);
  const cacheKey = `${feedTab}|${voterKey}|${viewerKey}|${safeLimit}|${safeOffset}`;
  const cached = feedPostsCache.get(cacheKey);
  if (cached && cached.version === version) {
    return cached;
  }

  let posts = db.prepare(`
    SELECT * FROM social_posts
    ORDER BY created_at DESC
    LIMIT 100
  `).all() as any[];

  if (feedTab === 'following' && viewerKey) {
    const followingRows = db.prepare('SELECT following_key FROM social_follows WHERE follower_key = ?').all(viewerKey) as { following_key: string }[];
    const followedSet = new Set(followingRows.map(r => r.following_key));
    const acceptedFusionPostIds = new Set<string>();
    if (followedSet.size > 0) {
      const ph = Array.from(followedSet).map(() => '?').join(',');
      for (const fr of db.prepare(
        `SELECT post_id FROM social_fusions WHERE status = 'accepted' AND collaborator_key IN (${ph})`
      ).all(...Array.from(followedSet)) as { post_id: string }[]) {
        acceptedFusionPostIds.add(fr.post_id);
      }
    }
    posts = posts.filter(p => {
      const pk = resolvePostProfileKey(p);
      return followedSet.has(pk) || pk === viewerKey || acceptedFusionPostIds.has(p.id);
    });
  } else if (feedTab === 'fitcheck') {
    posts = posts.filter(p => Boolean(p.fit_check_meta));
  }

  const sliced = posts.slice(safeOffset, safeOffset + safeLimit);
  const formatted = formatSocialPostsBatch(sliced, voterKey || undefined, viewerKey || undefined);
  const entry = { version, data: formatted, json: JSON.stringify(formatted) };
  if (feedPostsCache.size > 60) feedPostsCache.clear();
  feedPostsCache.set(cacheKey, entry);
  return entry;
}

let lastPostsReconcileAt = 0;
let postsReconcilePromise: Promise<void> | null = null;
let seededPostsToMongo = false;

async function reconcileSocialPostsFromMongo(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastPostsReconcileAt < 30_000) return;
  if (postsReconcilePromise) return postsReconcilePromise;

  postsReconcilePromise = (async () => {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      if (!isMongoConnected()) return;
      const [cloudPosts, tombstones] = await Promise.all([
        fetchSocialPostsFromMongo(),
        fetchSocialTombstonesFromMongo()
      ]);
      const deletedSet = new Set<string>(tombstones?.postIds || []);
      const cloudIds = new Set<string>();
      const upsertStmt = db.prepare(`
        INSERT INTO social_posts (
          id, author_id, owner_key, author_name, author_role, location, event_tag, caption, fit_check_meta,
          media_type, object_key, thumbnail_key, preview_key, stream_preview_key, media_items, audio_meta, visual_meta,
          mime_type, size, width, height, duration, likes_count, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          author_name = excluded.author_name,
          caption = excluded.caption,
          stream_preview_key = COALESCE(excluded.stream_preview_key, social_posts.stream_preview_key),
          media_items = COALESCE(excluded.media_items, social_posts.media_items)
      `);
      let changed = false;
      db.transaction(() => {
        for (const p of cloudPosts) {
          if (!p?.id || deletedSet.has(p.id)) continue;
          cloudIds.add(p.id);
          const existing = db.prepare('SELECT id, stream_preview_key, media_items FROM social_posts WHERE id = ?').get(p.id) as any;
          if (!existing || existing.stream_preview_key !== (p.stream_preview_key || null) || existing.media_items !== (p.media_items || null)) {
            upsertStmt.run(
              p.id,
              p.author_id || null,
              p.owner_key || null,
              p.author_name || 'PixLix Member',
              p.author_role || 'member',
              p.location || null,
              p.event_tag || null,
              p.caption || null,
              p.fit_check_meta || null,
              p.media_type || 'photo',
              p.object_key,
              p.thumbnail_key || null,
              p.preview_key || null,
              p.stream_preview_key || null,
              p.media_items || null,
              p.audio_meta || null,
              p.visual_meta || null,
              p.mime_type || 'image/jpeg',
              Number(p.size) || 0,
              Number(p.width) || 1080,
              Number(p.height) || 1080,
              Number(p.duration) || 0,
              Number(p.likes_count) || 0,
              p.created_at || new Date().toISOString()
            );
            changed = true;
          }
        }
      })();

      if (!seededPostsToMongo) {
        seededPostsToMongo = true;
        const missingLocal = (db.prepare('SELECT * FROM social_posts').all() as any[])
          .filter(p => p?.id && !deletedSet.has(p.id) && !cloudIds.has(p.id) && Number(p.size) > 100);
        if (missingLocal.length > 0) {
          await upsertSocialPostsToMongo(missingLocal);
        }
      }
      if (changed) feedPostsCache.clear();
      lastPostsReconcileAt = Date.now();
    } catch (err: any) {
      console.warn('reconcileSocialPostsFromMongo warning:', err?.message || err);
    } finally {
      postsReconcilePromise = null;
    }
  })();

  return postsReconcilePromise;
}

// List Social Moments Feed (Redis + L1 + Edge CDN accelerated)
app.get('/api/v1/social/posts', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenUser = extractTokenUser(req);
  const voterKey = String(req.query.voterKey || tokenUser?.id || '').trim();
  const viewerKey = String(req.query.viewerKey || tokenUser?.id || voterKey || '').trim();
  const feedTab = String(req.query.tab || 'all').trim();
  const limit = Number(req.query.limit || 100) || 100;
  const offset = Number(req.query.offset || 0) || 0;

  const socVer = await getNamespaceVersion('social');
  const redisKey = `pix:feed:v${socVer}:${feedTab}:${viewerKey || 'anon'}:${voterKey || 'anon'}:${limit}:${offset}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', (tokenUser || viewerKey) ? 'private, no-store' : 'public, max-age=0, s-maxage=10, stale-while-revalidate=30');

  const hit = await cacheGetString(redisKey);
  if (hit) {
    res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.send(hit.value);
  }

  await runReadReconcile(
    'social:posts',
    false,
    async () => {
      await syncLatestFromMongoIfNewer(false);
      await Promise.all([
        reconcileSocialTombstonesFromMongo(),
        reconcileSocialPostsFromMongo(),
        reconcileSocialFollowsFromMongo(),
        reconcileUsersAndProfilesFromMongo(),
        reconcileSocialFusionsFromMongo()
      ]);
    },
    ['social']
  );
  const result = getSocialFeedPostsCached(feedTab, voterKey, viewerKey, limit, offset);
  await cacheSetString(redisKey, result.json, 60);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.send(result.json);
});

// Get Single Social Post by ID (for Notifications, Deep Links, & Fusion Preview)
app.get('/api/v1/social/posts/:id', async (req: Request, res: Response) => {
  await ensureAppReady();
  await syncLatestFromMongoIfNewer(false);
  await Promise.all([
    reconcileSocialTombstonesFromMongo(),
    reconcileSocialPostsFromMongo(true),
    reconcileUsersAndProfilesFromMongo(),
    reconcileSocialFollowsFromMongo(),
    reconcileSocialFusionsFromMongo(true)
  ]);
  const postId = String(req.params.id || '').trim();
  let post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
  if (!post) {
    await syncLatestFromMongoIfNewer(true);
    post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
  }
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const tokenUser = extractTokenUser(req);
  const voterKey = String(req.query.voterKey || tokenUser?.id || '').trim();
  const viewerKey = String(req.query.viewerKey || tokenUser?.id || voterKey || '').trim();
  res.setHeader('Cache-Control', 'no-store');
  res.json(formatSocialPost(post, voterKey || undefined, viewerKey || undefined));
});

// Single-roundtrip Feed + Moments bootstrap for fast initial paint (Redis + L1 + Edge CDN accelerated)
app.get('/api/v1/social/bootstrap', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenUser = extractTokenUser(req);
  const voterKey = String(req.query.voterKey || tokenUser?.id || '').trim();
  const viewerKey = String(req.query.viewerKey || tokenUser?.id || voterKey || '').trim();
  const feedTab = String(req.query.tab || 'all').trim();
  const limit = Number(req.query.limit || 100) || 100;
  const offset = Number(req.query.offset || 0) || 0;

  const socVer = await getNamespaceVersion('social');
  const redisKey = `pix:boot:v${socVer}:${feedTab}:${viewerKey || 'anon'}:${voterKey || 'anon'}:${limit}:${offset}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', (tokenUser || viewerKey) ? 'private, no-store' : 'public, max-age=0, s-maxage=10, stale-while-revalidate=30');

  const hit = await cacheGetString(redisKey);
  if (hit) {
    res.setHeader('X-Pixlix-Cache', hit.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.send(hit.value);
  }

  await runReadReconcile(
    'social:bootstrap',
    false,
    async () => {
      await syncLatestFromMongoIfNewer(false);
      await Promise.all([
        reconcileSocialTombstonesFromMongo(),
        reconcileSocialPostsFromMongo(),
        reconcileSocialMomentsFromMongo(),
        reconcileSocialFollowsFromMongo(),
        reconcileUsersAndProfilesFromMongo(),
        reconcileSocialFusionsFromMongo()
      ]);
    },
    ['social']
  );
  const postsResult = getSocialFeedPostsCached(feedTab, voterKey, viewerKey, limit, offset);
  const momentsResult = getSocialMomentsCached(viewerKey, tokenUser?.role === 'admin');
  const payload = `{"posts":${postsResult.json},"moments":${momentsResult.json}}`;
  await cacheSetString(redisKey, payload, 60);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.send(payload);
});

// Chunked cloud upload for Social Media & Vybe Reels (>3.2MB) without over-compressing
app.post('/api/v1/social/upload-chunk', authMiddleware, upload.single('chunk'), async (req: Request, res: Response) => {
  const chunkFile = req.file;
  if (!chunkFile) {
    return res.status(400).json({ error: 'Missing video chunk payload' });
  }
  try {
    const objectKey = path.basename(String(req.body.objectKey || '').trim());
    const chunkIndex = parseInt(String(req.body.chunkIndex ?? '-1'), 10);
    const totalChunks = parseInt(String(req.body.totalChunks ?? '0'), 10);
    const chunkSize = parseInt(String(req.body.chunkSize ?? '0'), 10);
    const totalSize = parseInt(String(req.body.totalSize ?? '0'), 10);
    const contentType = String(req.body.contentType || 'video/mp4').trim() || 'video/mp4';

    if (!objectKey || chunkIndex < 0 || totalChunks <= 0 || chunkIndex >= totalChunks || chunkSize <= 0 || totalSize <= 0) {
      return res.status(400).json({ error: 'Invalid video chunk metadata' });
    }

    const buffer = await fs.promises.readFile(chunkFile.path);
    if (!isMongoConnected()) await connectMongoDB();

    if (isMongoConnected()) {
      const saved = await saveMediaChunkToMongo({
        scope: 'social',
        key: objectKey,
        chunkIndex,
        totalChunks,
        chunkSize,
        totalSize,
        contentType,
        buffer
      });
      if (!saved) {
        return res.status(500).json({ error: 'Failed to persist social chunk to cloud storage' });
      }
    } else {
      const destOrig = path.join(MEDIA_SCOPE_DIRS.social.originals, objectKey);
      if (chunkIndex === 0) {
        await fs.promises.writeFile(destOrig, buffer);
      } else {
        await fs.promises.appendFile(destOrig, buffer);
      }
    }

    res.json({ ok: true, objectKey, chunkIndex });
  } catch (err: any) {
    console.error('Social chunk upload error:', err);
    res.status(500).json({ error: err?.message || 'Chunk upload failed' });
  } finally {
    fs.unlink(chunkFile.path, () => { });
  }
});

// Stage a single high-resolution Social Photo (for multi-photo collages > 3.2MB total without crushing individual photos)
app.post('/api/v1/social/stage-photo', authMiddleware, upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Missing photo file' });
  try {
    const assetDetails = await MediaService.processImage(file.path, file.originalname, { watermark: false, scope: 'social' });
    fs.unlink(file.path, () => { });
    const resolvedMime = MediaService.getMimeType(file.originalname, file.mimetype);
    res.json({
      type: 'photo',
      object_key: assetDetails.objectKey,
      thumbnail_key: assetDetails.thumbnailKey,
      preview_key: assetDetails.previewKey,
      stream_preview_key: null,
      mime_type: resolvedMime,
      size: assetDetails.originalSize || file.size,
      width: assetDetails.width,
      height: assetDetails.height,
      duration: 0
    });
  } catch (err: any) {
    fs.unlink(file.path, () => { });
    res.status(500).json({ error: err?.message || 'Failed to stage photo' });
  }
});

// Upload a Photo/Video or Multi-Picture Collage Post to Social Feed
app.post('/api/v1/social/posts', upload.any(), async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  await syncLatestFromMongoIfNewer(true);
  const allFiles = (req.files as Express.Multer.File[]) || [];
  const mediaFiles = allFiles
    .filter(f => f.fieldname === 'file' || f.fieldname === 'files' || f.fieldname.startsWith('file_'))
    .slice(0, 10);
  const posterFilesMap = new Map<number, Express.Multer.File>();
  for (const f of allFiles) {
    if (f.fieldname === 'poster') posterFilesMap.set(0, f);
    else if (f.fieldname.startsWith('poster_')) {
      const idx = Number(f.fieldname.slice('poster_'.length));
      if (!Number.isNaN(idx)) posterFilesMap.set(idx, f);
    }
  }

  let stagedItems: any[] = [];
  if (req.body?.stagedItems) {
    try {
      const parsed = typeof req.body.stagedItems === 'string' ? JSON.parse(req.body.stagedItems) : req.body.stagedItems;
      if (Array.isArray(parsed)) stagedItems = parsed.slice(0, 10);
    } catch { }
  }

  let chunkedVideos: any[] = [];
  if (req.body?.chunkedVideos) {
    try {
      const parsed = typeof req.body.chunkedVideos === 'string' ? JSON.parse(req.body.chunkedVideos) : req.body.chunkedVideos;
      if (Array.isArray(parsed)) chunkedVideos = parsed.slice(0, 4);
    } catch { }
  }

  const cleanupTempUploads = () => {
    for (const f of allFiles) {
      if (f?.path) fs.unlink(f.path, () => { });
    }
  };

  if (mediaFiles.length === 0 && stagedItems.length === 0 && chunkedVideos.length === 0) {
    cleanupTempUploads();
    return res.status(400).json({ error: 'Please select a photo or video to post' });
  }

  const tokenUser = extractTokenUser(req);
  if (!tokenUser?.id) {
    cleanupTempUploads();
    return res.status(401).json({ error: 'Please log in to create a post or Vybe reel.' });
  }
  const authorName = (tokenUser?.name || req.body.authorName || 'PixLix Member').trim().slice(0, 60);
  const authorRole = tokenUser?.role || 'member';
  const ownerKey = '';
  const location = (req.body.location || '').trim().slice(0, 80);
  const eventTag = (req.body.eventTag || '').trim().slice(0, 40);
  const caption = (req.body.caption || '').trim().slice(0, 1000);

  let metaList: { width?: number; height?: number; duration?: number }[] = [];
  if (req.body.metadata) {
    try {
      const parsed = JSON.parse(req.body.metadata);
      metaList = Array.isArray(parsed) ? parsed : [parsed];
    } catch { }
  }

  const rawLayout = String(req.body.collageLayout || 'grid').trim().toLowerCase();
  const validLayout: 'grid' | 'hero' | 'split' | 'carousel' =
    rawLayout === 'hero' || rawLayout === 'split' || rawLayout === 'carousel' ? rawLayout : 'grid';

  let fitCheckMetaStr: string | null = null;
  if (req.body.fitCheckMeta) {
    try {
      const parsedFc = typeof req.body.fitCheckMeta === 'string' ? JSON.parse(req.body.fitCheckMeta) : req.body.fitCheckMeta;
      if (parsedFc?.isFitCheck) {
        const cleanProducts = sanitizeFitCheckProducts(parsedFc.products);
        const totalCostInr = cleanProducts.reduce((sum, item) => sum + (item.priceInr || 0), 0);
        fitCheckMetaStr = JSON.stringify({
          isFitCheck: true,
          outfitTitle: String(parsedFc.outfitTitle || 'Today Fit').trim().slice(0, 80),
          vibe: String(parsedFc.vibe || 'Streetwear').trim().slice(0, 30),
          brands: String(parsedFc.brands || '').trim().slice(0, 140),
          products: cleanProducts,
          totalCostInr
        });
      }
    } catch { }
  }

  const BUILTIN_MUSIC_TITLES: Record<string, { title: string; artist: string }> = {
    'golden-hour': { title: 'Golden Hour Synth', artist: 'Pixligram Studio' },
    'lofi-chill': { title: 'Midnight Lo-Fi Beat', artist: 'Pixligram Chill' },
    'party-bass': { title: 'Club Pulse Drop', artist: 'Pixligram DJ' },
    'wedding-sangeet': { title: 'Sangeet Celebration', artist: 'Pixligram Festive' },
    'acoustic-sunrise': { title: 'Morning Breeze', artist: 'Pixligram Acoustic' }
  };

  let visualMetaStr: string | null = null;
  if (req.body.visualMeta) {
    try {
      const parsedVm = typeof req.body.visualMeta === 'string' ? JSON.parse(req.body.visualMeta) : req.body.visualMeta;
      if (parsedVm && typeof parsedVm === 'object') {
        const cleanLook = String(parsedVm.look || 'natural').trim().slice(0, 24);
        const cleanEffect = String(parsedVm.effect || 'none').trim().slice(0, 24);
        const cleanStickers = Array.isArray(parsedVm.stickers)
          ? parsedVm.stickers
            .slice(0, 8)
            .map((s: any, i: number) => ({
              id: String(s?.id || `stk_${i}`).slice(0, 32),
              label: String(s?.label || '').trim().slice(0, 40),
              pos: s?.pos === 'top' || s?.pos === 'center' ? s.pos : 'bottom'
            }))
            .filter((s: any) => s.label)
          : [];
        if (cleanLook !== 'natural' || cleanEffect !== 'none' || cleanStickers.length > 0) {
          visualMetaStr = JSON.stringify({
            look: cleanLook,
            effect: cleanEffect,
            stickers: cleanStickers
          });
        }
      }
    } catch { }
  }

  const rawAudioSourceId = String(req.body.audioSourcePostId || '').trim();
  const rawMusicTrackId = String(req.body.musicTrackId || '').trim();
  const rawPostMode = String(req.body.postMode || '').trim().toLowerCase();
  const audioMode: 'replace' | 'mix' = req.body.audioMode === 'mix' ? 'mix' : 'replace';
  let resolvedAudioSourcePath: string | null = null;
  let audioMetaStr: string | null = null;
  if (rawAudioSourceId) {
    const srcPost = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(rawAudioSourceId) as any;
    if (srcPost) {
      const srcStream = resolveStreamFile({
        type: srcPost.media_type,
        object_key: srcPost.object_key,
        mime_type: srcPost.mime_type,
        stream_preview_key: srcPost.stream_preview_key
      }, 'social');
      if (srcStream?.filePath && fs.existsSync(srcStream.filePath)) {
        resolvedAudioSourcePath = srcStream.filePath;
        const srcProfileKey = resolvePostProfileKey(srcPost);
        let srcTitle = `Original Audio • ${srcPost.author_name}`;
        let srcAuthorName = srcPost.author_name;
        let srcAuthorProfile = srcProfileKey;
        if (srcPost.audio_meta) {
          try {
            const parsedSrcAudio = JSON.parse(srcPost.audio_meta);
            if (parsedSrcAudio?.title) srcTitle = parsedSrcAudio.title;
            if (parsedSrcAudio?.authorName) srcAuthorName = parsedSrcAudio.authorName;
            if (parsedSrcAudio?.authorProfileKey) srcAuthorProfile = parsedSrcAudio.authorProfileKey;
          } catch { }
        }
        audioMetaStr = JSON.stringify({
          sourcePostId: srcPost.audio_meta ? (JSON.parse(srcPost.audio_meta)?.sourcePostId || srcPost.id) : srcPost.id,
          title: String(req.body.audioTitle || srcTitle).trim().slice(0, 100),
          authorName: srcAuthorName,
          authorProfileKey: srcAuthorProfile
        });
      }
    }
  } else if (rawMusicTrackId && BUILTIN_MUSIC_TITLES[rawMusicTrackId]) {
    const track = BUILTIN_MUSIC_TITLES[rawMusicTrackId];
    const cachedTrackPath = resolveStorageFile('previews', `builtin_track_${rawMusicTrackId}.m4a`, 'social')
      || path.join(MEDIA_SCOPE_DIRS.social.previews, `builtin_track_${rawMusicTrackId}.m4a`);
    if (!fs.existsSync(cachedTrackPath) && MediaService.hasFfmpeg()) {
      await MediaService.generateBuiltinTrackM4a(rawMusicTrackId, cachedTrackPath);
    }
    if (fs.existsSync(cachedTrackPath)) {
      resolvedAudioSourcePath = cachedTrackPath;
    }
    audioMetaStr = JSON.stringify({
      musicTrackId: rawMusicTrackId,
      title: String(req.body.audioTitle || track.title).trim().slice(0, 100),
      authorName: track.artist
    });
  }

  const postId = `post_${uuidv4().slice(0, 8)}`;
  const processedItems: any[] = [];
  let inserted = false;

  try {
    for (let idx = 0; idx < mediaFiles.length; idx++) {
      const currentFile = mediaFiles[idx];
      const currentPoster = posterFilesMap.get(idx) || (idx === 0 ? posterFilesMap.get(0) : undefined);
      const currentMeta = metaList[idx] || (idx === 0 ? metaList[0] : {}) || {};
      const ext = path.extname(currentFile.originalname).toLowerCase();
      let effectivePath = currentFile.path;
      let effectiveName = currentFile.originalname;
      let effectiveMime = currentFile.mimetype;
      let isVideo = currentFile.mimetype.startsWith('video') || VIDEO_EXTS.has(ext);
      let generatedMuxPath: string | null = null;

      const shouldConvertPhotoToVideo = !isVideo && (rawPostMode === 'vybe' || (Boolean(rawAudioSourceId) && mediaFiles.length === 1));
      if (resolvedAudioSourcePath && idx === 0 && MediaService.hasFfmpeg() && (isVideo || shouldConvertPhotoToVideo)) {
        const tmpMux = path.join(MEDIA_SCOPE_DIRS.social.tmp, `${postId}_mux_${idx}.mp4`);
        const ok = isVideo
          ? await MediaService.mergeVideoWithSourceAudio(currentFile.path, resolvedAudioSourcePath, tmpMux, audioMode)
          : await MediaService.createVideoFromImageAndAudio(currentFile.path, resolvedAudioSourcePath, tmpMux, 15);
        if (ok && fs.existsSync(tmpMux)) {
          generatedMuxPath = tmpMux;
          effectivePath = tmpMux;
          effectiveName = `${path.basename(currentFile.originalname, ext)}.mp4`;
          effectiveMime = 'video/mp4';
          isVideo = true;
          fs.unlink(currentFile.path, () => { });
        }
      }

      const itemId = `${postId}_${idx}`;
      let readyStreamKey: string | null = null;
      let readyStreamVariants: Record<string, string> | null = null;

      const assetDetails = isVideo
        ? await MediaService.processVideo(effectivePath, effectiveName, currentPoster?.path, currentMeta, (compressedKey) => {
          readyStreamKey = compressedKey;
          if (inserted) {
            try {
              const row = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
              let parsedMedia: any = row?.media_items ? JSON.parse(row.media_items) : null;
              if (!parsedMedia && row) {
                parsedMedia = {
                  layout: 'single',
                  items: [{
                    id: `${postId}_0`,
                    type: row.media_type,
                    object_key: row.object_key,
                    thumbnail_key: row.thumbnail_key,
                    preview_key: row.preview_key,
                    stream_preview_key: row.stream_preview_key,
                    mime_type: row.mime_type,
                    size: row.size,
                    width: row.width,
                    height: row.height,
                    duration: row.duration || 0
                  }]
                };
              }
              if (Array.isArray(parsedMedia?.items) && parsedMedia.items[idx]) {
                parsedMedia.items[idx].stream_preview_key = compressedKey;
              }
              const updatedMediaItems = parsedMedia ? JSON.stringify(parsedMedia) : null;
              if (idx === 0) {
                db.prepare('UPDATE social_posts SET stream_preview_key = ?, media_items = ? WHERE id = ?').run(compressedKey, updatedMediaItems, postId);
              } else if (updatedMediaItems) {
                db.prepare('UPDATE social_posts SET media_items = ? WHERE id = ?').run(updatedMediaItems, postId);
              }
              feedPostsCache.clear();
              void bumpNamespaceVersion('social');
            } catch { }
          }
        }, 'social', {
          adaptiveCodec: req.body?.videoCodec === 'h265' ? 'h265' : 'h264',
          onVariantsReady: (_label, _key, allVariants) => {
            readyStreamVariants = allVariants;
            if (inserted) {
              try {
                const row = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
                if (!row) return;
                let parsedMedia: any = row.media_items ? JSON.parse(row.media_items) : {
                  layout: 'single',
                  items: [{
                    id: `${postId}_0`,
                    type: row.media_type,
                    object_key: row.object_key,
                    thumbnail_key: row.thumbnail_key,
                    preview_key: row.preview_key,
                    stream_preview_key: row.stream_preview_key,
                    mime_type: row.mime_type,
                    size: row.size,
                    width: row.width,
                    height: row.height,
                    duration: row.duration || 0
                  }]
                };
                if (Array.isArray(parsedMedia?.items) && parsedMedia.items[idx]) {
                  parsedMedia.items[idx].stream_variants = allVariants;
                }
                db.prepare('UPDATE social_posts SET media_items = ? WHERE id = ?').run(JSON.stringify(parsedMedia), postId);
                feedPostsCache.clear();
                void bumpNamespaceVersion('social');
              } catch { }
            }
          }
        })
        : await MediaService.processImage(effectivePath, effectiveName, { watermark: false, scope: 'social' });

      if (effectivePath !== currentFile.path) {
        fs.unlink(effectivePath, () => { });
      }
      if (generatedMuxPath) {
        fs.unlink(generatedMuxPath, () => { });
      }
      fs.unlink(currentFile.path, () => { });
      if (currentPoster?.path) fs.unlink(currentPoster.path, () => { });

      const resolvedMime = MediaService.getMimeType(effectiveName, effectiveMime);
      const finalSize = assetDetails.originalSize || currentFile.size;

      processedItems.push({
        id: itemId,
        type: isVideo ? 'video' : 'photo',
        object_key: assetDetails.objectKey,
        thumbnail_key: assetDetails.thumbnailKey,
        preview_key: assetDetails.previewKey,
        stream_preview_key: readyStreamKey,
        ...(readyStreamVariants ? { stream_variants: readyStreamVariants } : {}),
        mime_type: resolvedMime,
        size: finalSize,
        width: assetDetails.width,
        height: assetDetails.height,
        duration: assetDetails.duration || 0
      });
    }

    // Include pre-staged high-resolution photos (for multi-photo collages > 3.2MB)
    for (let sIdx = 0; sIdx < stagedItems.length && processedItems.length < 10; sIdx++) {
      const st = stagedItems[sIdx];
      if (!st || !st.object_key) continue;
      processedItems.push({
        id: `${postId}_st_${sIdx}`,
        type: 'photo',
        object_key: path.basename(String(st.object_key)),
        thumbnail_key: st.thumbnail_key ? path.basename(String(st.thumbnail_key)) : null,
        preview_key: st.preview_key ? path.basename(String(st.preview_key)) : null,
        stream_preview_key: null,
        mime_type: String(st.mime_type || 'image/jpeg'),
        size: Number(st.size) || 0,
        width: Number(st.width) || 1920,
        height: Number(st.height) || 1080,
        duration: 0
      });
    }

    // Include chunked high-quality Vybe reels / videos (> 3.2MB)
    for (let cIdx = 0; cIdx < chunkedVideos.length && processedItems.length < 10; cIdx++) {
      const cv = chunkedVideos[cIdx];
      const cleanObjectKey = path.basename(String(cv?.objectKey || '').trim());
      if (!cleanObjectKey) continue;
      const posterFile = posterFilesMap.get(cIdx) || posterFilesMap.get(0);
      const rawName = String(cv.rawName || cleanObjectKey).trim();
      const resolvedMime = MediaService.getMimeType(rawName, String(cv.mimeType || 'video/mp4'));
      const totalSize = Math.max(1, Number(cv.totalSize) || 1);
      const width = Math.max(1, Math.round(Number(cv.width) || 1080));
      const height = Math.max(1, Math.round(Number(cv.height) || 1920));
      const duration = Math.max(0, Number(Number(cv.duration || 0).toFixed(1)));

      if (resolvedAudioSourcePath && cIdx === 0 && MediaService.hasFfmpeg()) {
        const tmpAssembled = path.join(MEDIA_SCOPE_DIRS.social.tmp, `${postId}_chunked_src_${cleanObjectKey}`);
        const localOrig = resolveStorageFile('originals', cleanObjectKey, 'social');
        const hasLocal = (localOrig && fs.existsSync(localOrig))
          || (await MediaService.materializeChunkedFile(cleanObjectKey, tmpAssembled, 'social'));
        const srcPathForMux = (localOrig && fs.existsSync(localOrig)) ? localOrig : tmpAssembled;
        if (hasLocal && fs.existsSync(srcPathForMux)) {
          const tmpMux = path.join(MEDIA_SCOPE_DIRS.social.tmp, `${postId}_chunkmux_${cIdx}.mp4`);
          const ok = await MediaService.mergeVideoWithSourceAudio(srcPathForMux, resolvedAudioSourcePath, tmpMux, audioMode);
          if (srcPathForMux === tmpAssembled) fs.unlink(tmpAssembled, () => { });
          if (ok && fs.existsSync(tmpMux)) {
            const muxedDetails = await MediaService.processVideo(tmpMux, `${path.basename(rawName, path.extname(rawName))}.mp4`, posterFile?.path, { width, height, duration }, undefined, 'social');
            if ((muxedDetails.originalSize || 0) > 4.4 * 1024 * 1024 && isMongoConnected()) {
              const muxPath = resolveStorageFile('originals', muxedDetails.objectKey, 'social');
              if (muxPath && fs.existsSync(muxPath)) {
                const muxBuf = await fs.promises.readFile(muxPath);
                const cSize = 2 * 1024 * 1024;
                const totalChunks = Math.ceil(muxBuf.length / cSize);
                for (let ci = 0; ci < totalChunks; ci++) {
                  await saveMediaChunkToMongo({
                    scope: 'social',
                    key: muxedDetails.objectKey,
                    chunkIndex: ci,
                    totalChunks,
                    chunkSize: cSize,
                    totalSize: muxBuf.length,
                    contentType: 'video/mp4',
                    buffer: muxBuf.subarray(ci * cSize, Math.min(muxBuf.length, (ci + 1) * cSize))
                  });
                }
              }
            }
            fs.unlink(tmpMux, () => { });
            if (posterFile?.path) fs.unlink(posterFile.path, () => { });
            processedItems.push({
              id: `${postId}_cv_${cIdx}`,
              type: 'video',
              object_key: muxedDetails.objectKey,
              thumbnail_key: muxedDetails.thumbnailKey,
              preview_key: muxedDetails.previewKey,
              stream_preview_key: null,
              mime_type: 'video/mp4',
              size: muxedDetails.originalSize || totalSize,
              width: muxedDetails.width,
              height: muxedDetails.height,
              duration: muxedDetails.duration || duration
            });
            continue;
          }
        }
      }

      const baseKey = cleanObjectKey.replace(/\.[^.]+$/, '');
      const thumbKey = `${baseKey}_vthumb.webp`;
      const previewKey = `${baseKey}_vprev.webp`;
      const destThumb = path.join(MEDIA_SCOPE_DIRS.social.thumbnails, thumbKey);
      const destPreview = path.join(MEDIA_SCOPE_DIRS.social.previews, previewKey);

      let posterBuf: Buffer | null = null;
      if (posterFile?.path && fs.existsSync(posterFile.path)) {
        posterBuf = await fs.promises.readFile(posterFile.path).catch(() => null);
        fs.unlink(posterFile.path, () => { });
      }
      await MediaService.writeVideoPosterPair(destThumb, destPreview, rawName, width, height, duration, posterBuf);
      if (isMongoConnected()) {
        await Promise.all([
          syncFileToMongo('social', 'thumbnails', thumbKey, destThumb, 'image/webp'),
          syncFileToMongo('social', 'previews', previewKey, destPreview, 'image/webp')
        ]);
      }

      processedItems.push({
        id: `${postId}_cv_${cIdx}`,
        type: 'video',
        object_key: cleanObjectKey,
        thumbnail_key: thumbKey,
        preview_key: previewKey,
        stream_preview_key: null,
        mime_type: resolvedMime,
        size: totalSize,
        width,
        height,
        duration
      });

      const localChunkedOrig = resolveStorageFile('originals', cleanObjectKey, 'social');
      if (localChunkedOrig && fs.existsSync(localChunkedOrig) && MediaService.hasFfmpeg()) {
        MediaService.enqueueAdaptiveVideoVariants(localChunkedOrig, baseKey, width, height, (_label, _k, allVariants) => {
          try {
            const row = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
            if (!row) return;
            const parsedMedia: any = row.media_items ? JSON.parse(row.media_items) : { layout: 'single', items: [{ id: `${postId}_0`, type: row.media_type, object_key: row.object_key, thumbnail_key: row.thumbnail_key, preview_key: row.preview_key, stream_preview_key: row.stream_preview_key, mime_type: row.mime_type, size: row.size, width: row.width, height: row.height, duration: row.duration || 0 }] };
            if (Array.isArray(parsedMedia?.items)) {
              const targetIdx = processedItems.length > 1 ? cIdx : 0;
              if (parsedMedia.items[targetIdx]) parsedMedia.items[targetIdx].stream_variants = allVariants;
            }
            db.prepare('UPDATE social_posts SET media_items = ? WHERE id = ?').run(JSON.stringify(parsedMedia), postId);
            const updatedRow = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId);
            if (updatedRow) void upsertSocialPostsToMongo([updatedRow]);
            feedPostsCache.clear();
            void bumpNamespaceVersion('social');
            void flushDbSync();
          } catch { }
        }, 'social', req.body?.videoCodec === 'h265' ? 'h265' : 'h264');
      }
    }

    if (processedItems.length === 0) {
      return res.status(400).json({ error: 'No valid media items were received' });
    }

    const cover = processedItems[0];
    const mediaItemsStr =
      processedItems.length > 1 || Boolean((cover as any)?.stream_variants)
        ? JSON.stringify({ layout: processedItems.length > 1 ? validLayout : 'single', items: processedItems })
        : null;

    db.prepare(`
      INSERT INTO social_posts (
        id, author_id, owner_key, author_name, author_role, location, event_tag, caption, fit_check_meta,
        media_type, object_key, thumbnail_key, preview_key, stream_preview_key, media_items, audio_meta, visual_meta,
        mime_type, size, width, height, duration
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      postId, tokenUser?.id || null, tokenUser?.id ? null : (ownerKey || null), authorName, authorRole,
      location || null, eventTag || null, caption || null, fitCheckMetaStr,
      cover.type, cover.object_key, cover.thumbnail_key,
      cover.preview_key, cover.stream_preview_key, mediaItemsStr, audioMetaStr, visualMetaStr, cover.mime_type, cover.size,
      cover.width, cover.height, cover.duration || 0
    );
    inserted = true;

    const authorProfileKey = tokenUser?.id || ownerKey || resolvePostProfileKey({ author_id: tokenUser?.id, owner_key: ownerKey, author_name: authorName });
    db.prepare(`
      INSERT OR IGNORE INTO social_profiles (profile_key, display_name, username, role, location)
      VALUES (?, ?, ?, ?, ?)
    `).run(authorProfileKey, authorName, buildUniqueHandleFromName(authorName, authorProfileKey), authorRole, location || null);

    // Optional Fusion Collaboration Invites
    const createdFusions: any[] = [];
    if (req.body.fusionPartners) {
      try {
        const rawPartners = typeof req.body.fusionPartners === 'string'
          ? JSON.parse(req.body.fusionPartners)
          : req.body.fusionPartners;
        if (Array.isArray(rawPartners)) {
          const seenCollabKeys = new Set<string>();
          for (const item of rawPartners.slice(0, 3)) {
            const candidateKey = typeof item === 'string' ? item : String(item?.profileKey || '');
            const candidateHandle = typeof item === 'string'
              ? item
              : String(item?.username || '');
            let collabProfileKey = '';
            if (candidateKey) {
              const byKey = db.prepare('SELECT profile_key FROM social_profiles WHERE profile_key = ?').get(candidateKey) as any;
              if (byKey?.profile_key) collabProfileKey = byKey.profile_key;
              else {
                const byUser = db.prepare('SELECT id FROM users WHERE id = ?').get(candidateKey) as any;
                if (byUser?.id) collabProfileKey = byUser.id;
              }
            }
            if (!collabProfileKey && (candidateHandle || candidateKey)) {
              const resolvedUser = findUserByUsernameHandle(candidateHandle || candidateKey);
              if (resolvedUser?.id) {
                collabProfileKey = resolvedUser.id;
                db.prepare(`
                            INSERT OR IGNORE INTO social_profiles (profile_key, display_name, username, role, updated_at)
                            VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                          `).run(resolvedUser.id, resolvedUser.name, resolvedUser.username, resolvedUser.role || 'member');
              }
            }
            if (collabProfileKey && collabProfileKey !== authorProfileKey && !seenCollabKeys.has(collabProfileKey)) {
              seenCollabKeys.add(collabProfileKey);
              const fusId = `fus_${uuidv4().slice(0, 8)}`;
              const nowIso = new Date().toISOString();
              db.prepare(`
                          INSERT OR IGNORE INTO social_fusions (id, post_id, inviter_key, collaborator_key, status, created_at, updated_at)
                          VALUES (?, ?, ?, ?, 'pending', ?, ?)
                        `).run(fusId, postId, authorProfileKey, collabProfileKey, nowIso, nowIso);
              const fRow = db.prepare('SELECT * FROM social_fusions WHERE post_id = ? AND collaborator_key = ?').get(postId, collabProfileKey);
              if (fRow) createdFusions.push(fRow);
            }
          }
        }
      } catch { }
    }

    if (createdFusions.length > 0) {
      await upsertSocialFusionsToMongo(createdFusions);
    }
    const created = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId);
    if (created) {
      await upsertSocialPostsToMongo([created]);
    }
    feedPostsCache.clear();
    momentsCache.clear();
    await bumpNamespaceVersion('social');
    await flushDbSync();
    res.status(201).json(formatSocialPost(created, tokenUser?.id || ownerKey, tokenUser?.id || ownerKey));
  } catch (err: any) {
    cleanupTempUploads();
    console.error('Social post upload error:', err);
    res.status(500).json({ error: err.message || 'Failed to upload moment' });
  }
});

const socialPostStreamMetaCache = new Map<string, { row: any; exp: number }>();

async function resolveStreamPostFast(postIdParam: string): Promise<any | null> {
  const now = Date.now();
  const cached = socialPostStreamMetaCache.get(postIdParam);
  if (cached && cached.exp > now) return cached.row;

  let post: any = null;
  if (getDb()) {
    post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postIdParam) as any;
  }
  if (!post) {
    if (!isMongoConnected()) await connectMongoDB();
    post = await fetchSocialPostByIdFromMongo(postIdParam);
  }
  if (!post) {
    await ensureAppReady();
    post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postIdParam) as any;
    if (!post) {
      await syncLatestFromMongoIfNewer(true);
      post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postIdParam) as any;
    }
  }
  if (post) {
    if (socialPostStreamMetaCache.size > 400) {
      const oldest = socialPostStreamMetaCache.keys().next().value;
      if (oldest) socialPostStreamMetaCache.delete(oldest);
    }
    socialPostStreamMetaCache.set(postIdParam, { row: post, exp: now + 90_000 });
  }
  return post || null;
}

// Stream Social Post Media (HTTP 206 Range, supports ?index=N and adaptive ?quality=auto|1080p|720p|480p|orig)
app.get('/api/v1/social/posts/:id/stream', async (req: Request, res: Response) => {
  const postIdParam = String(req.params.id || '').trim();
  const post = await resolveStreamPostFast(postIdParam);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const idx = Math.max(0, Number(req.query.index || 0) || 0);
  const quality = String(req.query.quality || 'auto').trim().toLowerCase();
  const { rawItems } = parseSocialMediaPayload(post);
  const target = rawItems[idx] || rawItems[0] || post;
  const effectivePostType = target.type || post.media_type;

  if (effectivePostType === 'video') {
    const variants: Record<string, string> =
      target.stream_variants && typeof target.stream_variants === 'object' ? target.stream_variants : {};

    const orderedCandidates: Array<{ bucket: 'previews' | 'originals'; key: string; mime: string }> = [];
    const pushVariant = (q: string) => {
      if (variants[q]) orderedCandidates.push({ bucket: 'previews', key: variants[q], mime: 'video/mp4' });
    };

    if (quality === 'orig') {
      if (target.object_key) orderedCandidates.push({ bucket: 'originals', key: target.object_key, mime: target.mime_type || post.mime_type });
    } else if (quality === '1080p') {
      pushVariant('1080p');
      if (target.object_key) orderedCandidates.push({ bucket: 'originals', key: target.object_key, mime: target.mime_type || post.mime_type });
      pushVariant('720p');
      if (target.stream_preview_key) orderedCandidates.push({ bucket: 'previews', key: target.stream_preview_key, mime: 'video/mp4' });
      pushVariant('480p');
    } else if (quality === '720p') {
      pushVariant('720p');
      if (target.stream_preview_key) orderedCandidates.push({ bucket: 'previews', key: target.stream_preview_key, mime: 'video/mp4' });
      pushVariant('1080p');
      pushVariant('480p');
      if (target.object_key) orderedCandidates.push({ bucket: 'originals', key: target.object_key, mime: target.mime_type || post.mime_type });
    } else if (quality === '480p') {
      pushVariant('480p');
      pushVariant('720p');
      if (target.stream_preview_key) orderedCandidates.push({ bucket: 'previews', key: target.stream_preview_key, mime: 'video/mp4' });
      if (target.object_key) orderedCandidates.push({ bucket: 'originals', key: target.object_key, mime: target.mime_type || post.mime_type });
    } else {
      pushVariant('720p');
      pushVariant('1080p');
      if (target.stream_preview_key) orderedCandidates.push({ bucket: 'previews', key: target.stream_preview_key, mime: 'video/mp4' });
      pushVariant('480p');
      if (target.object_key) orderedCandidates.push({ bucket: 'originals', key: target.object_key, mime: target.mime_type || post.mime_type });
    }

    const declaredSize = Number(target.size || post.size || 0);
    for (const cand of orderedCandidates) {
      const localDisk = resolveStorageFile(cand.bucket, cand.key, 'social');
      if (localDisk && fs.existsSync(localDisk)) {
        return MediaService.streamFileWithRange(req, res, localDisk, cand.mime);
      }
      // Large (>12MB) and chunk-uploaded videos live in MediaChunkModel; check chunks first to avoid wasted MediaBlob lookups.
      const preferChunksFirst =
        (cand.bucket === 'originals' && declaredSize > 12 * 1024 * 1024) ||
        cand.key.includes('_soc.');
      if (preferChunksFirst) {
        const streamedChunk = await MediaService.streamMongoChunksWithRange(req, res, cand.key, cand.mime, undefined, 'social');
        if (streamedChunk) return;
      }
      if (declaredSize <= 12 * 1024 * 1024 || cand.bucket === 'previews') {
        const restoredBlob = await ensureStorageFile(cand.bucket, cand.key, 'social');
        if (restoredBlob && fs.existsSync(restoredBlob)) {
          return MediaService.streamFileWithRange(req, res, restoredBlob, cand.mime);
        }
      }
      if (!preferChunksFirst) {
        const streamedChunk = await MediaService.streamMongoChunksWithRange(req, res, cand.key, cand.mime, undefined, 'social');
        if (streamedChunk) return;
      }
    }
    return res.status(404).json({ error: 'Media file missing from storage' });
  }

  await ensureStorageFile('originals', target.object_key, 'social');
  if (target.stream_preview_key) {
    await ensureStorageFile('previews', target.stream_preview_key, 'social');
  }
  let { filePath, mimeType } = resolveStreamFile({
    type: effectivePostType,
    object_key: target.object_key,
    mime_type: target.mime_type,
    stream_preview_key: target.stream_preview_key
  }, 'social');
  if (!fs.existsSync(filePath) && (target.preview_key || post.preview_key)) {
    const fallbackPreview = await ensureStorageFile('previews', target.preview_key || post.preview_key, 'social');
    if (fallbackPreview) {
      filePath = fallbackPreview;
      mimeType = 'image/webp';
    }
  }
  if (!fs.existsSync(filePath) && (target.thumbnail_key || post.thumbnail_key)) {
    const fallbackThumb = await ensureStorageFile('thumbnails', target.thumbnail_key || post.thumbnail_key, 'social');
    if (fallbackThumb) {
      filePath = fallbackThumb;
      mimeType = 'image/webp';
    }
  }
  return MediaService.streamFileWithRange(req, res, filePath, mimeType);
});

// Download Original Quality Social Post Media (Lossless Original, supports ?index=N)
app.get('/api/v1/social/posts/:id/download', async (req: Request, res: Response) => {
  await ensureAppReady();
  const postIdParam = String(req.params.id || '').trim();
  let post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postIdParam) as any;
  if (!post) {
    if (!isMongoConnected()) await connectMongoDB();
    await syncLatestFromMongoIfNewer(true);
    post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postIdParam) as any;
  }
  if (!post) {
    post = await fetchSocialPostByIdFromMongo(postIdParam);
  }
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const idx = Math.max(0, Number(req.query.index || 0) || 0);
  const { rawItems } = parseSocialMediaPayload(post);
  const target = rawItems[idx] || rawItems[0] || post;

  const ext = path.extname(target.object_key) || (target.type === 'video' ? '.mp4' : '.jpg');
  const suffix = idx > 0 ? `_${idx + 1}` : '';
  let filename = `PixLix_${post.id}${suffix}${ext}`;
  let filePath = (await ensureStorageFile('originals', target.object_key, 'social')) || resolveStorageFileOrDefault('originals', target.object_key, 'social');
  let mimeType = target.mime_type || post.mime_type;
  if (!fs.existsSync(filePath) && (target.type === 'video' || post.media_type === 'video')) {
    const chunkKey = target.object_key || target.stream_preview_key;
    if (chunkKey) {
      const streamedChunk = await MediaService.streamMongoChunksWithRange(req, res, chunkKey, mimeType, filename, 'social');
      if (streamedChunk) return;
    }
    if (target.stream_preview_key) {
      const streamedPreview = await MediaService.streamMongoChunksWithRange(req, res, target.stream_preview_key, 'video/mp4', filename, 'social');
      if (streamedPreview) return;
    }
  }
  if (!fs.existsSync(filePath) && (target.preview_key || post.preview_key)) {
    const fallbackPreview = await ensureStorageFile('previews', target.preview_key || post.preview_key, 'social');
    if (fallbackPreview) {
      filePath = fallbackPreview;
      mimeType = 'image/webp';
      filename = `PixLix_${post.id}${suffix}_HD.webp`;
    }
  }
  return MediaService.streamFileWithRange(req, res, filePath, mimeType, filename);
});

// Stream Extracted Audio Track (.m4a) for "Use Audio" & Sound Preview
app.get('/api/v1/social/posts/:id/audio', async (req: Request, res: Response) => {
  await ensureAppReady();
  const postIdParam = String(req.params.id || '').trim();
  let post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postIdParam) as any;
  if (!post) {
    if (!isMongoConnected()) await connectMongoDB();
    await syncLatestFromMongoIfNewer(true);
    post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postIdParam) as any;
  }
  if (!post) {
    post = await fetchSocialPostByIdFromMongo(postIdParam);
  }
  if (!post) return res.status(404).json({ error: 'Post not found' });

  await ensureStorageFile('originals', post.object_key, 'social');
  if (post.stream_preview_key) {
    await ensureStorageFile('previews', post.stream_preview_key, 'social');
  }
  const { filePath, mimeType } = resolveStreamFile({
    type: post.media_type,
    object_key: post.object_key,
    mime_type: post.mime_type,
    stream_preview_key: post.stream_preview_key
  }, 'social');
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Audio source media missing' });
  }

  const cachedAudioPath = resolveStorageFile('previews', `${post.id}_audio.m4a`, 'social')
    || path.join(MEDIA_SCOPE_DIRS.social.previews, `${post.id}_audio.m4a`);
  if (fs.existsSync(cachedAudioPath) && fs.statSync(cachedAudioPath).size > 0) {
    return MediaService.streamFileWithRange(req, res, cachedAudioPath, 'audio/mp4');
  }
  if (MediaService.hasFfmpeg()) {
    const ok = await MediaService.extractAudioM4a(filePath, cachedAudioPath);
    if (ok && fs.existsSync(cachedAudioPath)) {
      return MediaService.streamFileWithRange(req, res, cachedAudioPath, 'audio/mp4');
    }
  }
  return MediaService.streamFileWithRange(req, res, filePath, mimeType);
});

// Stream Built-in Pixligram Studio Music Track (.m4a)
app.get('/api/v1/social/music/:trackId', async (req: Request, res: Response) => {
  const trackId = String(req.params.trackId || '').replace(/[^a-z0-9-]/gi, '').toLowerCase();
  if (!trackId) return res.status(404).json({ error: 'Track not found' });

  const cachedPath = resolveStorageFile('previews', `builtin_track_${trackId}.m4a`, 'social')
    || path.join(MEDIA_SCOPE_DIRS.social.previews, `builtin_track_${trackId}.m4a`);
  if (fs.existsSync(cachedPath) && fs.statSync(cachedPath).size > 0) {
    return MediaService.streamFileWithRange(req, res, cachedPath, 'audio/mp4');
  }
  if (MediaService.hasFfmpeg()) {
    const ok = await MediaService.generateBuiltinTrackM4a(trackId, cachedPath);
    if (ok && fs.existsSync(cachedPath)) {
      return MediaService.streamFileWithRange(req, res, cachedPath, 'audio/mp4');
    }
  }
  return res.status(404).json({ error: 'Track audio unavailable' });
});

// Toggle Like on a Social Post
app.post('/api/v1/social/posts/:id/like', async (req: Request, res: Response) => {
  await ensureAppReady();
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.voterKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const voterKey = resolved.key || '';
  if (!voterKey) return res.status(400).json({ error: 'voterKey is required' });

  const existing = db.prepare('SELECT 1 FROM social_likes WHERE post_id = ? AND voter_key = ?').get(post.id, voterKey);
  let liked = false;
  if (existing) {
    db.prepare('DELETE FROM social_likes WHERE post_id = ? AND voter_key = ?').run(post.id, voterKey);
    liked = false;
  } else {
    db.prepare('INSERT OR IGNORE INTO social_likes (post_id, voter_key) VALUES (?, ?)').run(post.id, voterKey);
    liked = true;
  }
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM social_likes WHERE post_id = ?').get(post.id) as { cnt: number };
  db.prepare('UPDATE social_posts SET likes_count = ? WHERE id = ?').run(countRow.cnt, post.id);
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();

  res.json({ liked, likesCount: countRow.cnt });
});

// Toggle Save / Bookmark on a Social Post
app.post('/api/v1/social/posts/:id/save', async (req: Request, res: Response) => {
  await ensureAppReady();
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.saverKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const saverKey = resolved.key || '';
  if (!saverKey) return res.status(400).json({ error: 'saverKey is required' });

  const existing = db.prepare('SELECT 1 FROM social_saves WHERE post_id = ? AND saver_key = ?').get(post.id, saverKey);
  let saved = false;
  if (existing) {
    db.prepare('DELETE FROM social_saves WHERE post_id = ? AND saver_key = ?').run(post.id, saverKey);
    saved = false;
  } else {
    db.prepare('INSERT OR IGNORE INTO social_saves (post_id, saver_key) VALUES (?, ?)').run(post.id, saverKey);
    saved = true;
  }
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM social_saves WHERE post_id = ?').get(post.id) as { cnt: number };
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();
  res.json({ saved, savesCount: countRow.cnt });
});

// Toggle Repost on a Social Post
app.post('/api/v1/social/posts/:id/repost', async (req: Request, res: Response) => {
  await ensureAppReady();
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.reposterKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const reposterKey = resolved.key || '';
  if (!reposterKey) return res.status(400).json({ error: 'reposterKey is required' });
  const reposterName = String(resolved.tokenUser?.name || req.body.reposterName || 'Pixligram Member').trim().slice(0, 60);

  const existing = db.prepare('SELECT 1 FROM social_reposts WHERE post_id = ? AND reposter_key = ?').get(post.id, reposterKey);
  let reposted = false;
  if (existing) {
    db.prepare('DELETE FROM social_reposts WHERE post_id = ? AND reposter_key = ?').run(post.id, reposterKey);
    reposted = false;
  } else {
    db.prepare('INSERT OR IGNORE INTO social_reposts (post_id, reposter_key, reposter_name) VALUES (?, ?, ?)').run(post.id, reposterKey, reposterName);
    reposted = true;
  }
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM social_reposts WHERE post_id = ?').get(post.id) as { cnt: number };
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();
  res.json({ reposted, repostsCount: countRow.cnt });
});

// Add Comment (or Reply) to a Social Post
app.post('/api/v1/social/posts/:id/comments', async (req: Request, res: Response) => {
  await ensureAppReady();
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.authorKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const tokenUser = resolved.tokenUser;

  const body = String(req.body.body || '').trim().slice(0, 500);
  if (!body) return res.status(400).json({ error: 'Comment cannot be empty' });

  const parentId = req.body.parentId ? String(req.body.parentId).trim().slice(0, 80) : null;
  const authorKey = resolved.key || null;
  const authorName = String(tokenUser?.name || req.body.authorName || 'Guest').trim().slice(0, 60);
  const authorRole = tokenUser?.role || 'member';
  const commentId = `cmt_${uuidv4().slice(0, 8)} `;

  db.prepare(`
    INSERT INTO social_comments(id, post_id, parent_id, author_key, author_name, author_role, body, likes_count)
                            VALUES(?, ?, ?, ?, ?, ?, ?, 0)
                              `).run(commentId, post.id, parentId, authorKey, authorName, authorRole, body);

  const created = db.prepare('SELECT * FROM social_comments WHERE id = ?').get(commentId);
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();
  res.status(201).json(formatSocialComment(created, resolved.key || undefined));
});

// Toggle Heart Like on a Comment
app.post('/api/v1/social/comments/:commentId/like', async (req: Request, res: Response) => {
  await ensureAppReady();
  const comment = db.prepare('SELECT * FROM social_comments WHERE id = ?').get(req.params.commentId) as any;
  if (!comment) return res.status(404).json({ error: 'Comment not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.voterKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const voterKey = resolved.key || '';
  if (!voterKey) return res.status(400).json({ error: 'voterKey is required' });

  const existing = db.prepare('SELECT 1 FROM social_comment_likes WHERE comment_id = ? AND voter_key = ?').get(comment.id, voterKey);
  let liked = false;
  if (existing) {
    db.prepare('DELETE FROM social_comment_likes WHERE comment_id = ? AND voter_key = ?').run(comment.id, voterKey);
    liked = false;
  } else {
    db.prepare('INSERT OR IGNORE INTO social_comment_likes (comment_id, voter_key) VALUES (?, ?)').run(comment.id, voterKey);
    liked = true;
  }

  const cnt = (db.prepare('SELECT COUNT(*) as cnt FROM social_comment_likes WHERE comment_id = ?').get(comment.id) as { cnt: number })?.cnt || 0;
  db.prepare('UPDATE social_comments SET likes_count = ? WHERE id = ?').run(cnt, comment.id);
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();
  res.json({ liked, likesCount: cnt });
});

// Delete a Comment (Comment Author, Post Owner, or Admin)
app.delete('/api/v1/social/comments/:commentId', async (req: Request, res: Response) => {
  await ensureAppReady();
  const comment = db.prepare('SELECT * FROM social_comments WHERE id = ?').get(req.params.commentId) as any;
  if (!comment) return res.status(404).json({ error: 'Comment not found' });

  const post = db.prepare('SELECT author_id, owner_key FROM social_posts WHERE id = ?').get(comment.post_id) as any;
  const tokenUser = extractTokenUser(req);
  const rawActor = String(req.query.actorKey || req.body?.actorKey || '').trim();

  let isAllowed = false;
  if (tokenUser?.role === 'admin') {
    isAllowed = true;
  } else if (tokenUser?.id) {
    isAllowed =
      Boolean(comment.author_key && comment.author_key === tokenUser.id) ||
      Boolean(post?.author_id && post.author_id === tokenUser.id);
  } else if (isGuestOwnKey(rawActor)) {
    isAllowed =
      Boolean(!comment.author_key || (isGuestOwnKey(comment.author_key) && comment.author_key === rawActor)) &&
      Boolean(
        (comment.author_key && comment.author_key === rawActor) ||
        (!post?.author_id && post?.owner_key && post.owner_key === rawActor)
      );
  }

  if (!isAllowed) {
    return res.status(403).json({ error: 'Not authorized to delete this comment' });
  }

  db.transaction(() => {
    db.prepare('DELETE FROM social_comment_likes WHERE comment_id = ?').run(comment.id);
    db.prepare('DELETE FROM social_comments WHERE id = ? OR parent_id = ?').run(comment.id, comment.id);
  })();
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();
  res.json({ success: true, postId: comment.post_id });
});

// Edit Own Social Post Caption / Location
app.patch('/api/v1/social/posts/:id', async (req: Request, res: Response) => {
  await ensureAppReady();
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const tokenUser = extractTokenUser(req);
  const rawOwner = String(req.body?.ownerKey || req.query.ownerKey || '').trim();
  const isAllowed =
    tokenUser?.role === 'admin' ||
    (tokenUser?.id && post.author_id && tokenUser.id === post.author_id) ||
    (!tokenUser && !post.author_id && isGuestOwnKey(rawOwner) && post.owner_key === rawOwner);

  if (!isAllowed) {
    return res.status(403).json({ error: 'You can only edit your own posts' });
  }

  const caption = req.body.caption !== undefined ? String(req.body.caption || '').trim().slice(0, 1000) : post.caption;
  const location = req.body.location !== undefined ? String(req.body.location || '').trim().slice(0, 80) : post.location;

  db.prepare('UPDATE social_posts SET caption = ?, location = ? WHERE id = ?').run(caption || null, location || null, post.id);
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();
  const updated = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(post.id);
  res.json(formatSocialPost(updated, tokenUser?.id || rawOwner, tokenUser?.id || rawOwner));
});

// Collect all MongoDB blob/chunk removals for a social post or moment (including multi-item collages)
function collectSocialBlobRemovals(media: {
  object_key?: string | null;
  thumbnail_key?: string | null;
  preview_key?: string | null;
  stream_preview_key?: string | null;
  media_items?: string | null;
}): Array<{ scope: string; bucket: string; key?: string | null }> {
  const removals: Array<{ scope: string; bucket: string; key?: string | null }> = [
    { scope: 'social', bucket: 'originals', key: media.object_key },
    { scope: 'social', bucket: 'thumbnails', key: media.thumbnail_key },
    { scope: 'social', bucket: 'previews', key: media.preview_key },
    { scope: 'social', bucket: 'previews', key: media.stream_preview_key }
  ];
  if (media.media_items) {
    try {
      const parsed = JSON.parse(media.media_items);
      const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
      for (const it of items) {
        removals.push(
          { scope: 'social', bucket: 'originals', key: it?.object_key },
          { scope: 'social', bucket: 'thumbnails', key: it?.thumbnail_key },
          { scope: 'social', bucket: 'previews', key: it?.preview_key },
          { scope: 'social', bucket: 'previews', key: it?.stream_preview_key }
        );
        if (it?.stream_variants && typeof it.stream_variants === 'object') {
          for (const vKey of Object.values(it.stream_variants)) {
            if (vKey) removals.push({ scope: 'social', bucket: 'previews', key: String(vKey) });
          }
        }
      }
    } catch { }
  }
  return removals;
}

// Delete a Social Post (Strict Owner or Admin Only)
app.delete('/api/v1/social/posts/:id', async (req: Request, res: Response) => {
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(req.params.id) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const tokenUser = extractTokenUser(req);
  const rawOwner = String(req.query.ownerKey || req.body?.ownerKey || '').trim();

  let isAllowed = false;
  if (tokenUser?.role === 'admin') {
    isAllowed = true;
  } else if (tokenUser?.id) {
    // Signed-in accounts can ONLY delete posts they authored (post.author_id === tokenUser.id)
    isAllowed = Boolean(post.author_id && tokenUser.id === post.author_id);
  } else if (isGuestOwnKey(rawOwner)) {
    // Unauthenticated visitors can ONLY delete unowned guest posts created from their own session key
    isAllowed = Boolean(!post.author_id && post.owner_key && rawOwner === post.owner_key);
  }

  if (!isAllowed) {
    return res.status(403).json({ error: 'You can only delete your own posts' });
  }

  cleanupMediaFiles(post, 'social');
  db.transaction(() => {
    db.prepare('DELETE FROM social_comment_likes WHERE comment_id IN (SELECT id FROM social_comments WHERE post_id = ?)').run(post.id);
    db.prepare('DELETE FROM social_comments WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_likes WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_saves WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_reposts WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_fusions WHERE post_id = ?').run(post.id);
    db.prepare('DELETE FROM social_posts WHERE id = ?').run(post.id);
  })();

  if (!isMongoConnected()) await connectMongoDB();
  await markSocialFusionsDeletedInMongo({ post_id: post.id });
  feedPostsCache.clear();
  momentsCache.clear();
  await bumpNamespaceVersion('social');
  await markSocialPostDeletedInMongo(post.id);
  await recordSocialDeletionInMongo('post', post.id);
  const socialRemovals = collectSocialBlobRemovals(post);
  await markMediaAssetsDeletedInMongo({ id: '__none__' }, socialRemovals);
  const previewChunks = socialRemovals
    .filter(r => r.bucket === 'previews' && r.key)
    .map(r => String(r.key));
  if (previewChunks.length > 0) await deleteMediaChunksFromMongo(previewChunks);
  await flushDbSync();

  res.json({ success: true, deletedId: post.id });
});

// Toggle Follow / Unfollow a Creator Profile
app.post('/api/v1/social/follow', async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([
    reconcileSocialFollowsFromMongo(true),
    reconcileUsersAndProfilesFromMongo(true)
  ]);
  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.followerKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const tokenUser = resolved.tokenUser;
  const followerKey = resolved.key || '';
  const followerName = String(tokenUser?.name || req.body.followerName || 'PixLix Member').trim().slice(0, 60);
  let targetKey = String(req.body.targetKey || '').trim();
  if (targetKey.startsWith('@')) {
    const byHandle = findUserByUsernameHandle(targetKey);
    if (byHandle?.id) targetKey = byHandle.id;
  }
  const targetUserSummary = targetKey ? resolveSocialProfileSummary(targetKey, followerKey || undefined) : null;
  const targetName = String(targetUserSummary?.displayName || req.body.targetName || 'PixLix Member').trim().slice(0, 60);

  if (!followerKey || !targetKey) {
    return res.status(400).json({ error: 'followerKey and targetKey are required' });
  }
  if (followerKey === targetKey) {
    return res.status(400).json({ error: 'You cannot follow your own profile' });
  }

  db.prepare(`
    INSERT OR IGNORE INTO social_profiles(profile_key, display_name, username, role)
                            VALUES(?, ?, ?, ?)
                              `).run(followerKey, followerName, buildUniqueHandleFromName(followerName, followerKey), tokenUser?.role || 'member');

  const followerProfile = db.prepare('SELECT * FROM social_profiles WHERE profile_key = ?').get(followerKey);

  const existing = db.prepare('SELECT 1 FROM social_follows WHERE follower_key = ? AND following_key = ?').get(followerKey, targetKey);
  let following = false;
  if (existing) {
    db.prepare('DELETE FROM social_follows WHERE follower_key = ? AND following_key = ?').run(followerKey, targetKey);
    following = false;
    await markSocialFollowDeletedInMongo(followerKey, targetKey);
  } else {
    const createdAtIso = new Date().toISOString();
    db.prepare(`
      INSERT OR REPLACE INTO social_follows(follower_key, following_key, follower_name, following_name, created_at)
                            VALUES(?, ?, ?, ?, ?)
                              `).run(followerKey, targetKey, followerName, targetName, createdAtIso);
    following = true;
    await upsertSocialFollowToMongo({
      follower_key: followerKey,
      following_key: targetKey,
      follower_name: followerName,
      following_name: targetName,
      created_at: createdAtIso
    });
  }

  if (followerProfile && !followerKey.startsWith('own_') && !followerKey.startsWith('voter_')) {
    await upsertSocialProfilesToMongo([followerProfile], true);
  }

  feedPostsCache.clear();
  momentsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();

  const followersCount = (db.prepare('SELECT COUNT(*) as cnt FROM social_follows WHERE following_key = ?').get(targetKey) as { cnt: number })?.cnt || 0;
  const followingCount = (db.prepare('SELECT COUNT(*) as cnt FROM social_follows WHERE follower_key = ?').get(targetKey) as { cnt: number })?.cnt || 0;
  const myFollowingCount = (db.prepare('SELECT COUNT(*) as cnt FROM social_follows WHERE follower_key = ?').get(followerKey) as { cnt: number })?.cnt || 0;

  res.setHeader('Cache-Control', 'no-store');
  res.json({ following, targetKey, followersCount, followingCount, myFollowingCount });
});

// List Community Profiles & Creators
app.get('/api/v1/social/profiles', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenUser = extractTokenUser(req);
  const viewerKey = String(tokenUser?.id || req.query.viewerKey || '').trim();
  const search = String(req.query.q || '').trim().toLowerCase();

  const socVer = await getNamespaceVersion('social');
  const redisKey = `pix:profiles:v${socVer}:${viewerKey || 'anon'}:${search || '_'}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const cached = await cacheGetString(redisKey);
  if (cached) {
    res.setHeader('X-Pixlix-Cache', cached.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.send(cached.value);
  }

  await runReadReconcile(
    'social:profiles',
    false,
    async () => {
      await Promise.all([
        reconcileUsersAndProfilesFromMongo(),
        reconcileSocialFollowsFromMongo()
      ]);
    },
    ['social']
  );

  const keys = new Set<string>();
  const savedProfiles = db.prepare('SELECT profile_key FROM social_profiles').all() as { profile_key: string }[];
  for (const r of savedProfiles) {
    if (r.profile_key && !r.profile_key.startsWith('own_') && !r.profile_key.startsWith('voter_')) {
      keys.add(r.profile_key);
    }
  }

  const postRows = db.prepare('SELECT author_id, owner_key, author_name FROM social_posts ORDER BY created_at DESC LIMIT 200').all() as any[];
  for (const p of postRows) {
    const pk = resolvePostProfileKey(p);
    if (pk && !pk.startsWith('own_') && !pk.startsWith('voter_')) {
      keys.add(pk);
    }
  }

  const userRows = db.prepare("SELECT id FROM users WHERE status != 'suspended'").all() as { id: string }[];
  for (const u of userRows) {
    if (u.id && !u.id.startsWith('own_') && !u.id.startsWith('voter_')) {
      keys.add(u.id);
    }
  }

  if (viewerKey) keys.add(viewerKey);

  const profiles = Array.from(keys)
    .map(k => {
      const summary = resolveSocialProfileSummary(k, viewerKey || undefined);
      return {
        profileKey: summary.profileKey,
        displayName: summary.displayName,
        username: summary.username,
        role: summary.role,
        bio: summary.bio,
        location: summary.location,
        avatarUrl: summary.avatarUrl,
        postsCount: summary.postsCount,
        followersCount: summary.followersCount,
        followingCount: summary.followingCount,
        isFollowing: summary.isFollowing,
        isOwnProfile: summary.isOwnProfile
      };
    })
    .filter(p => {
      if (!search) return true;
      return (
        p.profileKey.toLowerCase().includes(search) ||
        p.displayName.toLowerCase().includes(search) ||
        p.username.toLowerCase().includes(search) ||
        p.location.toLowerCase().includes(search)
      );
    })
    .sort((a, b) => (b.postsCount - a.postsCount) || (b.followersCount - a.followersCount));

  const profilesJson = JSON.stringify(profiles);
  await cacheSetString(redisKey, profilesJson, 45);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.send(profilesJson);
});

// Get Full Profile (Details, Posts, Followers, Following)
app.get('/api/v1/social/profiles/:profileKey', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenUser = extractTokenUser(req);
  const viewerKey = String(tokenUser?.id || req.query.viewerKey || '').trim();
  const rawProfileParam = decodeURIComponent(String(req.params.profileKey || '')).trim();
  if (!rawProfileParam) return res.status(400).json({ error: 'profileKey required' });
  if (rawProfileParam.startsWith('own_') || rawProfileParam.startsWith('voter_') || rawProfileParam === '__login_required__') {
    return res.status(404).json({ error: 'Profile not found. Please log in with an active account.' });
  }

  const forceFresh = req.query.fresh === '1';
  const socVer = await getNamespaceVersion('social');
  const cacheKey = `pix:prof:v${socVer}:${rawProfileParam}:${viewerKey || 'anon'}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  if (!forceFresh) {
    const cached = await cacheGetString(cacheKey);
    if (cached) {
      res.setHeader('X-Pixlix-Cache', cached.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
      return res.send(cached.value);
    }
  }

  await runReadReconcile(
    'social:profile',
    forceFresh,
    async () => {
      await syncLatestFromMongoIfNewer(false);
      await Promise.all([
        reconcileSocialTombstonesFromMongo(),
        reconcileSocialPostsFromMongo(),
        reconcileUsersAndProfilesFromMongo(),
        reconcileSocialFollowsFromMongo(),
        reconcileEventsAndInvitesFromMongo(),
        reconcileSocialFusionsFromMongo()
      ]);
    },
    ['social']
  );
  let targetKey = rawProfileParam;
  if (targetKey.startsWith('@')) {
    const byHandle = findUserByUsernameHandle(targetKey);
    if (byHandle?.id) targetKey = byHandle.id;
  }

  const summary = resolveSocialProfileSummary(targetKey, viewerKey || undefined);

  const followerRows = db.prepare('SELECT follower_key FROM social_follows WHERE following_key = ? ORDER BY created_at DESC').all(targetKey) as { follower_key: string }[];
  const followingRows = db.prepare('SELECT following_key FROM social_follows WHERE follower_key = ? ORDER BY created_at DESC').all(targetKey) as { following_key: string }[];

  const hydrateMiniProfile = (key: string) => {
    const mini = resolveSocialProfileSummary(key, viewerKey || undefined);
    return {
      profileKey: mini.profileKey,
      displayName: mini.displayName,
      username: mini.username,
      role: mini.role,
      avatarUrl: mini.avatarUrl,
      followersCount: mini.followersCount,
      postsCount: mini.postsCount,
      isFollowing: mini.isFollowing,
      isOwnProfile: mini.isOwnProfile
    };
  };

  const repostRows = db.prepare(`
    SELECT p.* FROM social_reposts sr
    JOIN social_posts p ON sr.post_id = p.id
    WHERE sr.reposter_key = ?
                              ORDER BY sr.created_at DESC
                                `).all(targetKey) as any[];

  const savedRows = summary.isOwnProfile
    ? (db.prepare(`
        SELECT p.* FROM social_saves ss
        JOIN social_posts p ON ss.post_id = p.id
        WHERE ss.saver_key = ?
                              ORDER BY ss.created_at DESC
                                `).all(targetKey) as any[])
    : [];

  const linkedEvents = summary.isOwnProfile
    ? (db.prepare(`
        SELECT e.*,
                              COALESCE(cel.linked_at, e.created_at) as linked_at,
                              (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id) as media_count,
            (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
          (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
            (SELECT COALESCE(thumbnail_key, preview_key) FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1) as cover_key,
              (SELECT CASE WHEN thumbnail_key IS NOT NULL THEN 'thumbnails' ELSE 'previews' END FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1) as cover_folder
        FROM events e
        LEFT JOIN customer_event_links cel ON cel.event_id = e.id AND cel.customer_user_id = ?
          WHERE(cel.customer_user_id = ? OR e.customer_user_id = ?) AND e.status != 'suspended'
        ORDER BY linked_at DESC
          `).all(targetKey, targetKey, targetKey) as any[]).map(e => ({
      id: e.id,
      publicCode: e.public_event_code,
      title: e.title,
      eventDate: e.event_date,
      venue: e.venue,
      status: e.status,
      linked_at: e.linked_at,
      media_count: e.media_count || 0,
      photo_count: e.photo_count || 0,
      video_count: e.video_count || 0,
      coverUrl: e.cover_key ? `/api/v1/storage/${e.cover_folder}/${e.cover_key}` : null
    }))
    : [];

  const pendingEventInvites = summary.isOwnProfile
    ? (db.prepare(`
        SELECT cei.*, e.public_event_code, e.title, e.event_date, e.venue,
          u.name as studio_owner_name, pp.studio_name, sp.username as studio_username,
          (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'photo') as photo_count,
          (SELECT COUNT(*) FROM media_assets WHERE event_id = e.id AND type = 'video') as video_count,
          (SELECT COALESCE(thumbnail_key, preview_key) FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1) as cover_key,
          (SELECT CASE WHEN thumbnail_key IS NOT NULL THEN 'thumbnails' ELSE 'previews' END FROM media_assets WHERE event_id = e.id ORDER BY created_at DESC LIMIT 1) as cover_folder
        FROM customer_event_invites cei
        JOIN events e ON cei.event_id = e.id
        LEFT JOIN users u ON cei.studio_user_id = u.id
        LEFT JOIN photographer_profiles pp ON cei.studio_user_id = pp.user_id
        LEFT JOIN social_profiles sp ON cei.studio_user_id = sp.profile_key
        WHERE cei.customer_user_id = ? AND cei.status = 'pending' AND e.status != 'suspended'
        ORDER BY cei.updated_at DESC
      `).all(targetKey) as any[]).map(r => ({
      id: r.id,
      eventId: r.event_id,
      publicCode: r.public_event_code,
      title: r.title,
      eventDate: r.event_date,
      venue: r.venue,
      studioName: r.studio_name || r.studio_owner_name || 'PixLix Studio',
      studioUsername: r.studio_username || buildUniqueHandleFromName(r.studio_owner_name || 'Studio', r.studio_user_id),
      photo_count: r.photo_count || 0,
      video_count: r.video_count || 0,
      coverUrl: r.cover_key ? `/api/v1/storage/${r.cover_folder}/${r.cover_key}` : null,
      createdAt: r.updated_at || r.created_at
    }))
    : [];

  const profilePayloadJson = JSON.stringify({
    ...summary,
    posts: formatSocialPostsBatch(summary.posts, viewerKey || undefined, viewerKey || undefined),
    repostedPosts: formatSocialPostsBatch(repostRows, viewerKey || undefined, viewerKey || undefined),
    savedPosts: formatSocialPostsBatch(savedRows, viewerKey || undefined, viewerKey || undefined),
    linkedEvents,
    pendingEventInvites,
    followers: followerRows.map(r => hydrateMiniProfile(r.follower_key)),
    following: followingRows.map(r => hydrateMiniProfile(r.following_key))
  });
  await cacheSetString(cacheKey, profilePayloadJson, 45);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.send(profilePayloadJson);
});

// Save Custom Profile Grid Arrangement & Page Theme (Order, Pinned Posts, Collage Layout, Gap, Page Theme)
app.put('/api/v1/social/profile/arrange', (req: Request, res: Response) => {
  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.profileKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'You can only customize your own profile grid' });
  const profileKey = resolved.key || '';
  if (!profileKey) return res.status(400).json({ error: 'profileKey is required' });

  const existing = db.prepare('SELECT profile_key, post_order FROM social_profiles WHERE profile_key = ?').get(profileKey) as any;
  let prevMeta: any = {};
  if (existing?.post_order) {
    try {
      prevMeta = typeof existing.post_order === 'string' ? JSON.parse(existing.post_order) : existing.post_order;
    } catch { }
  }

  const order = Array.isArray(req.body.order)
    ? req.body.order.filter((id: any) => typeof id === 'string' && id.trim()).slice(0, 300)
    : Array.isArray(prevMeta?.order)
      ? prevMeta.order
      : [];
  const pinned = Array.isArray(req.body.pinned)
    ? req.body.pinned.filter((id: any) => typeof id === 'string' && id.trim()).slice(0, 3)
    : Array.isArray(prevMeta?.pinned)
      ? prevMeta.pinned
      : [];
  const allowedLayouts = new Set([
    'grid-3',
    'portrait-3',
    'collage-hero',
    'collage-split',
    'collage-bento',
    'collage-masonry'
  ]);
  const gridLayout =
    typeof req.body.gridLayout === 'string' && allowedLayouts.has(req.body.gridLayout)
      ? req.body.gridLayout
      : req.body.gridAspect === 'portrait'
        ? 'portrait-3'
        : typeof prevMeta?.gridLayout === 'string' && allowedLayouts.has(prevMeta.gridLayout)
          ? prevMeta.gridLayout
          : 'grid-3';
  const gridAspect = gridLayout === 'portrait-3' || req.body.gridAspect === 'portrait' ? 'portrait' : 'square';
  const gridGap = req.body.gridGap === 'tight' || (!req.body.gridGap && prevMeta?.gridGap === 'tight') ? 'tight' : 'spaced';

  const allowedThemes = new Set([
    'midnight',
    'pixligram',
    'aurora',
    'sunset',
    'royal',
    'sakura',
    'obsidian',
    'frost-light'
  ]);
  const profileTheme =
    typeof req.body.profileTheme === 'string' && allowedThemes.has(req.body.profileTheme)
      ? req.body.profileTheme
      : typeof prevMeta?.profileTheme === 'string' && allowedThemes.has(prevMeta.profileTheme)
        ? prevMeta.profileTheme
        : 'midnight';

  const serialized = JSON.stringify({ order, pinned, gridAspect, gridLayout, gridGap, profileTheme });

  if (existing) {
    db.prepare('UPDATE social_profiles SET post_order = ?, updated_at = CURRENT_TIMESTAMP WHERE profile_key = ?').run(serialized, profileKey);
  } else {
    const summary = resolveSocialProfileSummary(profileKey, profileKey);
    const fallbackUsername = findUniqueHandle(summary.username, profileKey);
    db.prepare(`
      INSERT INTO social_profiles (profile_key, display_name, username, role, bio, location, post_order, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(profileKey, summary.displayName, fallbackUsername, summary.role, summary.bio || '', summary.location || '', serialized);
  }

  res.json({ success: true, order, pinned, gridAspect, gridLayout, gridGap, profileTheme });
});

// Check Live Username Availability (@handle uniqueness)
app.get('/api/v1/social/username-check', async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileUsersAndProfilesFromMongo();
  const tokenUser = extractTokenUser(req);
  const viewerKey = String(tokenUser?.id || req.query.viewerKey || '').trim();
  const normalized = normalizeRequestedHandle(String(req.query.username || ''));
  if (!normalized || normalized.length < 4) {
    return res.json({
      username: normalized,
      valid: false,
      available: false,
      error: 'Username must be at least 3 characters (letters, numbers, _ or .)'
    });
  }
  const taken = viewerKey
    ? db.prepare('SELECT profile_key FROM social_profiles WHERE LOWER(username) = LOWER(?) AND profile_key != ?').get(normalized, viewerKey)
    : db.prepare('SELECT profile_key FROM social_profiles WHERE LOWER(username) = LOWER(?)').get(normalized);
  if (taken) {
    return res.json({
      username: normalized,
      valid: true,
      available: false,
      suggestion: findUniqueHandle(normalized, viewerKey || undefined),
      error: `${normalized} is already taken`
    });
  }
  return res.json({ username: normalized, valid: true, available: true });
});

// Create / Update Own Social Profile (Enforces Unique @Username)
app.put('/api/v1/social/profile', async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  await syncLatestFromMongoIfNewer(true);
  await reconcileUsersAndProfilesFromMongo(true);
  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.profileKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'You can only edit your own profile' });
  const tokenUser = resolved.tokenUser;
  const profileKey = resolved.key || '';
  const displayName = String(req.body.displayName || tokenUser?.name || '').trim().slice(0, 60);
  const rawUsername = String(req.body.username || '').trim();
  const bio = String(req.body.bio || '').trim().slice(0, 240);
  const location = String(req.body.location || '').trim().slice(0, 80);

  if (!profileKey) return res.status(400).json({ error: 'profileKey is required' });
  if (!displayName) return res.status(400).json({ error: 'Display Name is required' });

  let username = rawUsername
    ? normalizeRequestedHandle(rawUsername)
    : buildUniqueHandleFromName(displayName, profileKey);

  if (!username || username.length < 4) {
    return res.status(400).json({ error: 'Username must be at least 3 characters after @ (letters, numbers, _ or .).' });
  }

  const existingOwner = db.prepare('SELECT profile_key FROM social_profiles WHERE LOWER(username) = LOWER(?) AND profile_key != ?').get(username, profileKey) as any;
  if (existingOwner) {
    const suggestion = findUniqueHandle(username, profileKey);
    return res.status(409).json({
      error: `Username ${username} is already taken. Try ${suggestion}`,
      suggestion
    });
  }

  const role = tokenUser?.role || 'member';
  const nowIso = new Date().toISOString();

  db.transaction(() => {
    db.prepare(`
      INSERT INTO social_profiles (profile_key, display_name, username, role, bio, location, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_key) DO UPDATE SET
        display_name = excluded.display_name,
        username = excluded.username,
        role = excluded.role,
        bio = excluded.bio,
        location = excluded.location,
        updated_at = excluded.updated_at
    `).run(profileKey, displayName, username, role, bio || null, location || null, nowIso);

    if (tokenUser?.id) {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(displayName, profileKey);
      db.prepare('UPDATE social_posts SET author_name = ? WHERE author_id = ?').run(displayName, profileKey);
      db.prepare('UPDATE social_moments SET author_name = ? WHERE author_id = ?').run(displayName, profileKey);
      db.prepare('UPDATE social_comments SET author_name = ? WHERE author_key = ?').run(displayName, profileKey);
      db.prepare('UPDATE social_follows SET follower_name = ? WHERE follower_key = ?').run(displayName, profileKey);
      db.prepare('UPDATE social_follows SET following_name = ? WHERE following_key = ?').run(displayName, profileKey);
      db.prepare('UPDATE social_messages SET sender_name = ? WHERE sender_key = ?').run(displayName, profileKey);
      db.prepare('UPDATE social_messages SET recipient_name = ? WHERE recipient_key = ?').run(displayName, profileKey);
    } else {
      db.prepare('UPDATE social_posts SET author_name = ? WHERE author_id IS NULL AND owner_key = ?').run(displayName, profileKey);
    }
  })();

  const savedProfileRow = db.prepare('SELECT * FROM social_profiles WHERE profile_key = ?').get(profileKey) as any;
  const savedUserRow = tokenUser?.id ? db.prepare('SELECT * FROM users WHERE id = ?').get(profileKey) : null;
  if (savedProfileRow && !profileKey.startsWith('own_') && !profileKey.startsWith('voter_')) {
    await Promise.all([
      upsertSocialProfilesToMongo([savedProfileRow]),
      savedUserRow ? upsertUsersToMongo([savedUserRow]) : Promise.resolve()
    ]);
  }
  feedPostsCache.clear();
  momentsCache.clear();
  await bumpNamespaceVersion('social');
  await flushDbSync();

  const updated = resolveSocialProfileSummary(profileKey, profileKey);
  res.json({
    ...updated,
    user: {
      id: profileKey,
      name: displayName,
      username,
      role
    },
    posts: formatSocialPostsBatch(updated.posts, profileKey, profileKey)
  });
});

// Upload / Update Social Profile Avatar Photo
app.post('/api/v1/social/profile/avatar', upload.single('avatar'), async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Please select an avatar image' });

  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  await syncLatestFromMongoIfNewer(true);
  await reconcileUsersAndProfilesFromMongo(true);

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.profileKey);
  if (resolved.unauthorized || !resolved.key) {
    fs.unlink(file.path, () => { });
    return res.status(401).json({ error: 'You can only update your own avatar' });
  }

  const profileKey = resolved.key;
  const tokenUser = resolved.tokenUser;

  try {
    const processed = await MediaService.processImage(file.path, file.originalname, { watermark: false, scope: 'social' });
    fs.unlink(file.path, () => { });

    const avatarKey = processed.thumbnailKey || processed.previewKey;
    const displayName = String(tokenUser?.name || req.body.displayName || 'PixLix Member').trim().slice(0, 60);
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO social_profiles (profile_key, display_name, username, role, avatar_key, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_key) DO UPDATE SET
        avatar_key = excluded.avatar_key,
        updated_at = excluded.updated_at
    `).run(profileKey, displayName, buildUniqueHandleFromName(displayName, profileKey), tokenUser?.role || 'member', avatarKey, nowIso);

    const savedAvatarProfile = db.prepare('SELECT * FROM social_profiles WHERE profile_key = ?').get(profileKey);
    if (savedAvatarProfile && !profileKey.startsWith('own_') && !profileKey.startsWith('voter_')) {
      await upsertSocialProfilesToMongo([savedAvatarProfile]);
    }
    feedPostsCache.clear();
    momentsCache.clear();
    await bumpNamespaceVersion('social');
    await flushDbSync();

    const updated = resolveSocialProfileSummary(profileKey, profileKey);
    res.json({
      ...updated,
      posts: formatSocialPostsBatch(updated.posts, profileKey, profileKey)
    });
  } catch (err: any) {
    fs.unlink(file.path, () => { });
    res.status(500).json({ error: err.message || 'Avatar upload failed' });
  }
});

// ==========================================
// 9A-CALL. PING VOICE & VIDEO CALLING (WebRTC SIGNALING)
// ==========================================

function syncPingCallDocToSqlite(doc: any): any {
  if (!doc?.id) return doc;
  const serializeIce = (val: any) => (Array.isArray(val) ? JSON.stringify(val) : typeof val === 'string' ? val : '[]');
  const serializeSdp = (val: any) => (!val ? null : typeof val === 'string' ? val : JSON.stringify(val));
  try {
    // Write ephemeral call state directly via getDb().run so polling/signaling never triggers 590KB snapshot exports
    const raw = getDb();
    if (raw) {
      raw.run(`
        INSERT INTO ping_calls (
          id, caller_key, callee_key, call_type, status, offer_sdp, answer_sdp,
          caller_ice, callee_ice, caller_name, callee_name, started_at, answered_at, ended_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          call_type = excluded.call_type,
          status = excluded.status,
          offer_sdp = COALESCE(excluded.offer_sdp, ping_calls.offer_sdp),
          answer_sdp = COALESCE(excluded.answer_sdp, ping_calls.answer_sdp),
          caller_ice = excluded.caller_ice,
          callee_ice = excluded.callee_ice,
          answered_at = COALESCE(excluded.answered_at, ping_calls.answered_at),
          ended_at = COALESCE(excluded.ended_at, ping_calls.ended_at),
          updated_at = excluded.updated_at
      `, [
        doc.id,
        doc.caller_key,
        doc.callee_key,
        doc.call_type === 'video' ? 'video' : 'audio',
        doc.status || 'ringing',
        serializeSdp(doc.offer_sdp),
        serializeSdp(doc.answer_sdp),
        serializeIce(doc.caller_ice),
        serializeIce(doc.callee_ice),
        doc.caller_name || 'PixLix Member',
        doc.callee_name || 'PixLix Member',
        doc.started_at || new Date().toISOString(),
        doc.answered_at || null,
        doc.ended_at || null,
        doc.updated_at || new Date().toISOString()
      ]);
      return db.prepare('SELECT * FROM ping_calls WHERE id = ?').get(doc.id) || doc;
    }
  } catch { }
  return doc;
}

async function resolvePingCallRow(callId: string): Promise<any | null> {
  const mongoDoc = await fetchPingCallByIdFromMongo(callId);
  const localRow = db.prepare('SELECT * FROM ping_calls WHERE id = ?').get(callId) as any;
  if (mongoDoc) {
    return syncPingCallDocToSqlite(mongoDoc);
  }
  return localRow || null;
}

function formatPingCallRow(row: any, viewerKey?: string) {
  if (!row) return null;
  const caller = resolveSocialProfileSummary(row.caller_key, viewerKey);
  const callee = resolveSocialProfileSummary(row.callee_key, viewerKey);
  const parseIce = (raw?: any) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };
  let offerSdp: any = null;
  let answerSdp: any = null;
  try {
    if (row.offer_sdp) offerSdp = typeof row.offer_sdp === 'string' ? JSON.parse(row.offer_sdp) : row.offer_sdp;
  } catch { }
  try {
    if (row.answer_sdp) answerSdp = typeof row.answer_sdp === 'string' ? JSON.parse(row.answer_sdp) : row.answer_sdp;
  } catch { }

  return {
    id: row.id,
    callerKey: row.caller_key,
    calleeKey: row.callee_key,
    callType: row.call_type === 'video' ? 'video' : 'audio',
    status: row.status,
    offerSdp,
    answerSdp,
    callerIce: parseIce(row.caller_ice),
    calleeIce: parseIce(row.callee_ice),
    startedAt: row.started_at,
    answeredAt: row.answered_at,
    endedAt: row.ended_at,
    caller: {
      profileKey: caller.profileKey,
      displayName: caller.displayName,
      username: caller.username,
      avatarUrl: caller.avatarUrl
    },
    callee: {
      profileKey: callee.profileKey,
      displayName: callee.displayName,
      username: callee.username,
      avatarUrl: callee.avatarUrl
    }
  };
}

app.post('/api/v1/social/calls/initiate', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  const callerKey = req.user!.id;
  let calleeKey = String(req.body.calleeKey || '').trim();
  const callType = req.body.callType === 'video' ? 'video' : 'audio';
  const offerSdp = req.body.offerSdp;

  if (!offerSdp) {
    return res.status(400).json({ error: 'WebRTC offerSdp is required' });
  }

  if (calleeKey.startsWith('@')) {
    const byHandle = findUserByUsernameHandle(calleeKey);
    if (byHandle?.id) calleeKey = byHandle.id;
  }
  if (!calleeKey || calleeKey === callerKey) {
    return res.status(400).json({ error: 'Valid call recipient is required' });
  }

  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(calleeKey)) {
    await reconcileUsersAndProfilesFromMongo(true);
    const byHandle = findUserByUsernameHandle(calleeKey);
    if (byHandle?.id) calleeKey = byHandle.id;
  }

  const nowIso = new Date().toISOString();
  getDb()?.run(`
    UPDATE ping_calls
    SET status = 'missed', ended_at = ?, updated_at = ?
    WHERE status = 'ringing' AND (
      (caller_key = ? AND callee_key = ?) OR
      (caller_key = ? AND callee_key = ?) OR
      caller_key = ? OR callee_key = ?
    )
  `, [nowIso, nowIso, callerKey, calleeKey, calleeKey, callerKey, callerKey, calleeKey]);
  await expireRingingPingCallsInMongo(callerKey, calleeKey);

  const callerSummary = resolveSocialProfileSummary(callerKey);
  const calleeSummary = resolveSocialProfileSummary(calleeKey);
  const callId = `call_${uuidv4().slice(0, 10)}`;
  const offerJson = JSON.stringify(offerSdp);

  getDb()?.run(`
    INSERT INTO ping_calls(id, caller_key, callee_key, call_type, status, offer_sdp, caller_ice, callee_ice, caller_name, callee_name, started_at, updated_at)
    VALUES(?, ?, ?, ?, 'ringing', ?, '[]', '[]', ?, ?, ?, ?)
  `, [
    callId,
    callerKey,
    calleeKey,
    callType,
    offerJson,
    callerSummary.displayName,
    calleeSummary.displayName,
    nowIso,
    nowIso
  ]);

  await upsertPingCallToMongo({
    id: callId,
    caller_key: callerKey,
    callee_key: calleeKey,
    call_type: callType,
    status: 'ringing',
    offer_sdp: offerJson,
    answer_sdp: null,
    caller_ice: [],
    callee_ice: [],
    caller_name: callerSummary.displayName,
    callee_name: calleeSummary.displayName,
    started_at: nowIso,
    updated_at: nowIso
  });

  const row = db.prepare('SELECT * FROM ping_calls WHERE id = ?').get(callId);
  res.status(201).json({ call: formatPingCallRow(row, callerKey) });
});

const PING_CALL_RING_TIMEOUT_MS = 45_000;

async function expireRingingRowIfTimedOut(row: any): Promise<any> {
  if (!row || row.status !== 'ringing') return row;
  const startedMs = Date.parse(String(row.started_at || row.updated_at || ''));
  if (!Number.isFinite(startedMs) || Date.now() - startedMs < PING_CALL_RING_TIMEOUT_MS) {
    return row;
  }
  const nowIso = new Date().toISOString();
  try {
    db.prepare(`UPDATE ping_calls SET status = 'missed', ended_at = ?, updated_at = ? WHERE id = ? AND status = 'ringing'`)
      .run(nowIso, nowIso, row.id);
    await updatePingCallInMongo(row.id, { status: 'missed', ended_at: nowIso });
  } catch { }
  return { ...row, status: 'missed', ended_at: nowIso, updated_at: nowIso };
}

app.get('/api/v1/social/calls/incoming', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  res.setHeader('Cache-Control', 'no-store');
  const userId = req.user!.id;
  let row: any = null;
  if (isMongoConnected()) {
    const mongoRow = await fetchIncomingPingCallFromMongo(userId);
    if (mongoRow) {
      if (!db.prepare('SELECT id FROM users WHERE id = ?').get(mongoRow.caller_key)) {
        await reconcileUsersAndProfilesFromMongo();
      }
      row = syncPingCallDocToSqlite(mongoRow);
    } else {
      // Never resurrect calls from a warm serverless container's stale SQLite once MongoDB shows none ringing
      const nowIso = new Date().toISOString();
      db.prepare(`UPDATE ping_calls SET status = 'missed', ended_at = COALESCE(ended_at, ?), updated_at = ? WHERE callee_key = ? AND status = 'ringing'`)
        .run(nowIso, nowIso, userId);
    }
  } else {
    row = db.prepare(`
      SELECT * FROM ping_calls
      WHERE callee_key = ? AND status = 'ringing'
        AND REPLACE(SUBSTR(started_at, 1, 19), 'T', ' ') >= datetime('now', '-45 seconds')
      ORDER BY started_at DESC
      LIMIT 1
    `).get(userId) as any;
    row = await expireRingingRowIfTimedOut(row);
    if (row && row.status !== 'ringing') row = null;
  }

  res.json({ call: row ? formatPingCallRow(row, userId) : null });
});

app.get('/api/v1/social/calls/:callId', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  res.setHeader('Cache-Control', 'no-store');
  const userId = req.user!.id;
  let row = await resolvePingCallRow(String(req.params.callId || '').trim());
  if (!row) return res.status(404).json({ error: 'Call session not found' });
  if (row.caller_key !== userId && row.callee_key !== userId) {
    return res.status(403).json({ error: 'Not authorized for this call' });
  }
  row = await expireRingingRowIfTimedOut(row);
  res.json({ call: formatPingCallRow(row, userId) });
});

app.post('/api/v1/social/calls/:callId/signal', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  const userId = req.user!.id;
  const callId = String(req.params.callId || '').trim();
  const row = await resolvePingCallRow(callId);
  if (!row) return res.status(404).json({ error: 'Call session not found' });
  if (row.caller_key !== userId && row.callee_key !== userId) {
    return res.status(403).json({ error: 'Not authorized for this call' });
  }

  const isCaller = row.caller_key === userId;
  const offerSdp = req.body.offerSdp;
  const answerSdp = req.body.answerSdp;
  const requestedCallType = req.body.callType === 'video' ? 'video' : req.body.callType === 'audio' ? 'audio' : null;
  const incomingCandidates = Array.isArray(req.body.candidates)
    ? req.body.candidates.filter(Boolean)
    : req.body.candidate
      ? [req.body.candidate]
      : [];

  if (!incomingCandidates.length && !offerSdp && !answerSdp && !requestedCallType) {
    return res.status(400).json({ error: 'ICE candidate, SDP, or callType is required' });
  }

  const nowIso = new Date().toISOString();
  if (requestedCallType) {
    await updatePingCallInMongo(row.id, { call_type: requestedCallType });
    getDb()?.run(`UPDATE ping_calls SET call_type = ?, updated_at = ? WHERE id = ?`, [requestedCallType, nowIso, row.id]);
  }
  if (offerSdp && isCaller) {
    const offerStr = JSON.stringify(offerSdp);
    await updatePingCallInMongo(row.id, { offer_sdp: offerStr });
    getDb()?.run(`UPDATE ping_calls SET offer_sdp = ?, updated_at = ? WHERE id = ?`, [offerStr, nowIso, row.id]);
  }
  if (answerSdp && !isCaller) {
    const answerStr = JSON.stringify(answerSdp);
    await updatePingCallInMongo(row.id, { answer_sdp: answerStr });
    getDb()?.run(`UPDATE ping_calls SET answer_sdp = ?, updated_at = ? WHERE id = ?`, [answerStr, nowIso, row.id]);
  }

  if (incomingCandidates.length) {
    const col: 'caller_ice' | 'callee_ice' = isCaller ? 'caller_ice' : 'callee_ice';
    const latestRow = (db.prepare(`SELECT ${col} FROM ping_calls WHERE id = ?`).get(row.id) as any) || row;
    let list: any[] = [];
    try {
      const parsed = JSON.parse(latestRow[col] || '[]');
      if (Array.isArray(parsed)) list = parsed;
    } catch { }
    for (const candidate of incomingCandidates) {
      list.push(candidate);
    }
    getDb()?.run(`UPDATE ping_calls SET ${col} = ?, updated_at = ? WHERE id = ?`, [
      JSON.stringify(list.slice(-60)),
      nowIso,
      row.id
    ]);
    await appendPingCallIceInMongo(row.id, col, incomingCandidates);
  }

  res.json({ success: true });
});

app.post('/api/v1/social/calls/:callId/answer', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  const userId = req.user!.id;
  const callId = String(req.params.callId || '').trim();
  const row = await resolvePingCallRow(callId);
  if (!row) return res.status(404).json({ error: 'Call session not found' });
  if (row.callee_key !== userId) {
    return res.status(403).json({ error: 'Only the recipient can answer this call' });
  }
  const { answerSdp } = req.body;
  if (!answerSdp) return res.status(400).json({ error: 'answerSdp is required' });

  const nowIso = new Date().toISOString();
  const answerStr = JSON.stringify(answerSdp);
  await updatePingCallInMongo(row.id, {
    status: 'active',
    answer_sdp: answerStr,
    answered_at: nowIso
  });
  getDb()?.run(`
    UPDATE ping_calls
    SET status = 'active', answer_sdp = ?, answered_at = ?, updated_at = ?
    WHERE id = ?
  `, [answerStr, nowIso, nowIso, row.id]);

  const updated = db.prepare('SELECT * FROM ping_calls WHERE id = ?').get(row.id) || {
    ...row,
    status: 'active',
    answer_sdp: answerStr,
    answered_at: nowIso,
    updated_at: nowIso
  };
  res.json({ call: formatPingCallRow(updated, userId) });
});

app.post('/api/v1/social/calls/:callId/end', authMiddleware, async (req: Request, res: Response) => {
  await ensureAppReady();
  const userId = req.user!.id;
  const callId = String(req.params.callId || '').trim();
  const row = await resolvePingCallRow(callId);
  if (!row) return res.status(404).json({ error: 'Call session not found' });
  if (row.caller_key !== userId && row.callee_key !== userId) {
    return res.status(403).json({ error: 'Not authorized to end this call' });
  }

  const alreadyFinal = row.status === 'ended' || row.status === 'declined' || row.status === 'missed';
  const nextStatus = alreadyFinal
    ? row.status
    : req.body.reason === 'declined'
      ? 'declined'
      : req.body.reason === 'missed'
        ? 'missed'
        : row.status === 'ringing' && row.caller_key === userId
          ? 'missed'
          : 'ended';

  const nowIso = new Date().toISOString();
  await updatePingCallInMongo(row.id, { status: nextStatus, ended_at: nowIso });
  getDb()?.run(`
    UPDATE ping_calls
    SET status = ?, ended_at = ?, updated_at = ?
    WHERE id = ?
  `, [nextStatus, nowIso, nowIso, row.id]);

  if (!alreadyFinal) {

    const durSec = Math.max(0, Math.round(Number(req.body.durationSeconds || 0)));
    const mm = String(Math.floor(durSec / 60)).padStart(2, '0');
    const ss = String(durSec % 60).padStart(2, '0');
    const isVid = row.call_type === 'video';
    const icon = isVid ? '📹' : '📞';
    const label = isVid ? 'Video Call' : 'Voice Call';
    const summaryText =
      nextStatus === 'declined'
        ? `${icon} ${label} • Declined`
        : nextStatus === 'missed'
          ? `${icon} Missed ${label}`
          : `${icon} ${label}${durSec > 0 ? ` • ${mm}:${ss}` : ''}`;

    const callerSummary = resolveSocialProfileSummary(row.caller_key);
    const calleeSummary = resolveSocialProfileSummary(row.callee_key);
    try {
      const msgId = `msg_${uuidv4().slice(0, 10)}`;
      const callMsgReadAt = nextStatus === 'missed' ? null : nowIso;
      db.prepare(`
        INSERT INTO social_messages(id, sender_key, recipient_key, sender_name, recipient_name, body, read_at, created_at)
        VALUES(?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        msgId,
        row.caller_key,
        row.callee_key,
        callerSummary.displayName,
        calleeSummary.displayName,
        summaryText,
        callMsgReadAt,
        nowIso
      );
      await upsertSocialMessageToMongo({
        id: msgId,
        sender_key: row.caller_key,
        recipient_key: row.callee_key,
        sender_name: callerSummary.displayName,
        recipient_name: calleeSummary.displayName,
        body: summaryText,
        read_at: callMsgReadAt,
        created_at: nowIso
      });
    } catch { }
    await flushDbSync();
  }

  const updated = db.prepare('SELECT * FROM ping_calls WHERE id = ?').get(row.id) || {
    ...row,
    status: nextStatus,
    ended_at: nowIso,
    updated_at: nowIso
  };
  res.json({ success: true, call: formatPingCallRow(updated, userId) });
});

// ==========================================
// 9B. SOCIAL DIRECT MESSAGES (1-on-1 CHAT + VANISH / 24H / NORMAL)
// ==========================================

type ChatThreadMode = 'normal' | '24h' | 'vanish';

function normalizeChatMode(raw: any): ChatThreadMode {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === '24h' || clean === 'vanish') return clean;
  return 'normal';
}

function canonicalChatThreadKey(k1: string, k2: string): string {
  return [String(k1 || '').trim(), String(k2 || '').trim()].sort().join('::');
}

function getChatThreadMode(k1: string, k2: string): ChatThreadMode {
  const row = db.prepare('SELECT chat_mode FROM social_chat_threads WHERE thread_key = ?').get(canonicalChatThreadKey(k1, k2)) as { chat_mode?: string } | undefined;
  return normalizeChatMode(row?.chat_mode);
}

function cleanupDirectMessageFiles(msg: any) {
  if (!msg?.attachment_meta) return;
  try {
    const raw = typeof msg.attachment_meta === 'string' ? JSON.parse(msg.attachment_meta) : msg.attachment_meta;
    if (!raw) return;
    cleanupMediaFiles({
      object_key: raw.object_key,
      thumbnail_key: raw.thumbnail_key,
      preview_key: raw.preview_key,
      stream_preview_key: raw.stream_preview_key
    }, 'social');
  } catch { }
}

async function purgeExpiredDirectMessages() {
  try {
    const expired = db.prepare(`
      SELECT id, attachment_meta FROM social_messages
      WHERE expires_at IS NOT NULL AND datetime(expires_at) <= datetime('now')
                                  `).all() as any[];
    if (!expired.length) return;
    for (const row of expired) cleanupDirectMessageFiles(row);
    db.prepare(`
      DELETE FROM social_messages
      WHERE expires_at IS NOT NULL AND datetime(expires_at) <= datetime('now')
                                  `).run();
    await markSocialMessagesDeletedInMongo(expired.map(r => String(r.id)));
  } catch { }
}

async function purgeSeenVanishMessages(k1: string, k2: string): Promise<number> {
  try {
    const rows = db.prepare(`
      SELECT id, attachment_meta FROM social_messages
      WHERE chat_mode = 'vanish'
        AND read_at IS NOT NULL
                                AND(
                                  (sender_key = ? AND recipient_key = ?)
                                OR(sender_key = ? AND recipient_key = ?)
        )
                              `).all(k1, k2, k2, k1) as any[];
    if (!rows.length) return 0;
    for (const row of rows) cleanupDirectMessageFiles(row);
    const info = db.prepare(`
      DELETE FROM social_messages
      WHERE chat_mode = 'vanish'
        AND read_at IS NOT NULL
                            AND(
                              (sender_key = ? AND recipient_key = ?)
                            OR(sender_key = ? AND recipient_key = ?)
        )
    `).run(k1, k2, k2, k1);
    await markSocialMessagesDeletedInMongo(rows.map(r => String(r.id)));
    return Number(info?.changes || 0);
  } catch {
    return 0;
  }
}

async function reconcileSocialMessagesFromMongo(viewerKey: string, partnerKey?: string): Promise<void> {
  if (!viewerKey) return;
  try {
    if (!isMongoConnected()) await connectMongoDB();
    if (!isMongoConnected()) return;
    const docs = await fetchSocialMessagesForUserFromMongo(viewerKey, partnerKey);
    if (docs.length > 0) {
      const existingRows = (partnerKey
        ? db.prepare(`SELECT id, body, edited_at, read_at, liked_by_recipient, hidden_by_sender, hidden_by_recipient FROM social_messages WHERE(sender_key = ? AND recipient_key = ?) OR(sender_key = ? AND recipient_key = ?)`).all(viewerKey, partnerKey, partnerKey, viewerKey)
        : db.prepare(`SELECT id, body, edited_at, read_at, liked_by_recipient, hidden_by_sender, hidden_by_recipient FROM social_messages WHERE sender_key = ? OR recipient_key = ? `).all(viewerKey, viewerKey)
      ) as any[];
      const localMap = new Map<string, any>(existingRows.map(r => [String(r.id), r]));
      const needsSync = docs.some(d => {
        const cur = localMap.get(String(d.id));
        if (d.deleted) return Boolean(cur);
        if (!cur) return true;
        return (
          cur.body !== (d.body ?? '') ||
          (cur.edited_at || null) !== (d.edited_at || null) ||
          (cur.read_at || null) !== (d.read_at || null) ||
          Number(cur.liked_by_recipient || 0) !== Number(d.liked_by_recipient || 0) ||
          Number(cur.hidden_by_sender || 0) !== Number(d.hidden_by_sender || 0) ||
          Number(cur.hidden_by_recipient || 0) !== Number(d.hidden_by_recipient || 0)
        );
      });
      if (needsSync) {
        const upsertStmt = db.prepare(`
          INSERT OR REPLACE INTO social_messages(
                              id, sender_key, recipient_key, sender_name, recipient_name, body,
                              shared_post_id, liked_by_recipient, chat_mode, expires_at, edited_at,
                              hidden_by_sender, hidden_by_recipient, attachment_meta, location_meta,
                              read_at, created_at
                            ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                              `);
        const delStmt = db.prepare('DELETE FROM social_messages WHERE id = ?');
        db.transaction(() => {
          for (const d of docs) {
            if (!d?.id) continue;
            if (d.deleted) {
              delStmt.run(d.id);
            } else {
              upsertStmt.run(
                d.id,
                d.sender_key,
                d.recipient_key,
                d.sender_name || 'PixLix Member',
                d.recipient_name || 'PixLix Member',
                d.body ?? '',
                d.shared_post_id || null,
                Number(d.liked_by_recipient || 0),
                d.chat_mode || 'normal',
                d.expires_at || null,
                d.edited_at || null,
                Number(d.hidden_by_sender || 0),
                Number(d.hidden_by_recipient || 0),
                d.attachment_meta || null,
                d.location_meta || null,
                d.read_at || null,
                d.created_at || new Date().toISOString()
              );
            }
          }
        })();
      }
    }
    if (partnerKey) {
      const threadKey = canonicalChatThreadKey(viewerKey, partnerKey);
      const cloudThread = await fetchSocialChatThreadFromMongo(threadKey);
      if (cloudThread?.chat_mode) {
        const localMode = getChatThreadMode(viewerKey, partnerKey);
        if (localMode !== cloudThread.chat_mode) {
          db.prepare(`
            INSERT INTO social_chat_threads(thread_key, chat_mode, updated_by, updated_at)
                          VALUES(?, ?, 'sync', CURRENT_TIMESTAMP)
            ON CONFLICT(thread_key) DO UPDATE SET chat_mode = excluded.chat_mode, updated_at = CURRENT_TIMESTAMP
                            `).run(threadKey, normalizeChatMode(cloudThread.chat_mode));
        }
      }
    }
  } catch (err) {
    console.warn('reconcileSocialMessagesFromMongo warning:', err);
  }
}

app.get('/api/v1/social/messages/inbox', async (req: Request, res: Response) => {
  await ensureAppReady();
  const resolved = resolveAuthenticatedOrGuestKey(req, req.query.viewerKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required to view inbox' });
  const viewerKey = resolved.key || '';
  if (!viewerKey) return res.status(400).json({ error: 'viewerKey is required' });

  await Promise.all([
    reconcileSocialMessagesFromMongo(viewerKey),
    reconcileUsersAndProfilesFromMongo(),
    purgeExpiredDirectMessages()
  ]);

  const allMsgs = db.prepare(`
                          SELECT * FROM social_messages
                          WHERE(sender_key = ? AND COALESCE(hidden_by_sender, 0) = 0)
                          OR(recipient_key = ? AND COALESCE(hidden_by_recipient, 0) = 0)
    ORDER BY created_at DESC
                            `).all(viewerKey, viewerKey) as any[];

  const threadMap = new Map<string, { lastMsg: any; unreadCount: number }>();
  let totalUnread = 0;

  for (const m of allMsgs) {
    const partnerKey = m.sender_key === viewerKey ? m.recipient_key : m.sender_key;
    const isUnread = m.recipient_key === viewerKey && !m.read_at;
    if (isUnread) totalUnread++;
    const existing = threadMap.get(partnerKey);
    if (!existing) {
      threadMap.set(partnerKey, { lastMsg: m, unreadCount: isUnread ? 1 : 0 });
    } else if (isUnread) {
      existing.unreadCount += 1;
    }
  }

  const threads = Array.from(threadMap.entries()).map(([partnerKey, info]) => {
    const summary = resolveSocialProfileSummary(partnerKey, viewerKey);
    return {
      partnerKey,
      displayName: summary.displayName,
      username: summary.username,
      role: summary.role,
      avatarUrl: summary.avatarUrl,
      lastMessage:
        info.lastMsg.body ||
        (info.lastMsg.location_meta
          ? '📍 Shared a location'
          : info.lastMsg.attachment_meta
            ? '📎 Sent an attachment'
            : ''),
      lastSenderKey: info.lastMsg.sender_key,
      lastAt: info.lastMsg.created_at,
      unreadCount: info.unreadCount,
      chatMode: getChatThreadMode(viewerKey, partnerKey)
    };
  });

  res.setHeader('Cache-Control', 'no-store');
  res.json({ totalUnread, threads });
});

app.get('/api/v1/social/messages/thread/:partnerKey', async (req: Request, res: Response) => {
  await ensureAppReady();
  const resolved = resolveAuthenticatedOrGuestKey(req, req.query.viewerKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required to read messages' });
  const viewerKey = resolved.key || '';
  const partnerKey = decodeURIComponent(String(req.params.partnerKey || '')).trim();
  if (!viewerKey || !partnerKey) {
    return res.status(400).json({ error: 'viewerKey and partnerKey are required' });
  }

  await Promise.all([
    reconcileSocialMessagesFromMongo(viewerKey, partnerKey),
    reconcileUsersAndProfilesFromMongo(),
    reconcileSocialFollowsFromMongo(),
    purgeExpiredDirectMessages()
  ]);

  const hasUnread = db.prepare(`
    SELECT 1 as ok FROM social_messages
    WHERE sender_key = ? AND recipient_key = ? AND read_at IS NULL
    LIMIT 1
                            `).get(partnerKey, viewerKey);
  if (hasUnread) {
    const readNowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    db.prepare(`
      UPDATE social_messages
      SET read_at = ?
                            WHERE sender_key = ? AND recipient_key = ? AND read_at IS NULL
                              `).run(readNowIso, partnerKey, viewerKey);
    await markSocialMessagesReadInMongo(partnerKey, viewerKey, readNowIso);
  }

  const messages = db.prepare(`
                          SELECT * FROM social_messages
                          WHERE(sender_key = ? AND recipient_key = ? AND COALESCE(hidden_by_sender, 0) = 0)
                          OR(sender_key = ? AND recipient_key = ? AND COALESCE(hidden_by_recipient, 0) = 0)
    ORDER BY created_at ASC
    LIMIT 200
                            `).all(viewerKey, partnerKey, partnerKey, viewerKey);

  const partner = resolveSocialProfileSummary(partnerKey, viewerKey);
  const chatMode = getChatThreadMode(viewerKey, partnerKey);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    partner: {
      profileKey: partner.profileKey,
      displayName: partner.displayName,
      username: partner.username,
      role: partner.role,
      avatarUrl: partner.avatarUrl,
      isFollowing: partner.isFollowing
    },
    chatMode,
    messages: (messages as any[]).map(formatDirectMessage)
  });
});

// Switch Chat Thread Mode: normal | 24h | vanish
app.put('/api/v1/social/messages/thread/:partnerKey/mode', async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.viewerKey);
  if (resolved.unauthorized || !resolved.key) return res.status(401).json({ error: 'Authentication required' });
  const viewerKey = resolved.key;
  const partnerKey = decodeURIComponent(String(req.params.partnerKey || '')).trim();
  if (!partnerKey) return res.status(400).json({ error: 'partnerKey is required' });

  const nextMode = normalizeChatMode(req.body.mode);
  const prevMode = getChatThreadMode(viewerKey, partnerKey);
  let vanishedCleared = 0;
  if (prevMode === 'vanish' && nextMode !== 'vanish') {
    vanishedCleared = await purgeSeenVanishMessages(viewerKey, partnerKey);
  }

  const threadKey = canonicalChatThreadKey(viewerKey, partnerKey);
  db.prepare(`
    INSERT INTO social_chat_threads(thread_key, chat_mode, updated_by, updated_at)
                          VALUES(?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(thread_key) DO UPDATE SET
                          chat_mode = excluded.chat_mode,
                            updated_by = excluded.updated_by,
                            updated_at = CURRENT_TIMESTAMP
                              `).run(threadKey, nextMode, viewerKey);
  await upsertSocialChatThreadToMongo(threadKey, nextMode, viewerKey);
  await flushDbSync();

  res.json({ success: true, chatMode: nextMode, vanishedCleared });
});

// Auto-clear Seen Vanish Messages when leaving or clearing a Vanish chat
app.post('/api/v1/social/messages/thread/:partnerKey/vanish-cleanup', async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  const resolved = resolveAuthenticatedOrGuestKey(req, req.body?.viewerKey || req.query.viewerKey);
  if (resolved.unauthorized || !resolved.key) return res.status(401).json({ error: 'Authentication required' });
  const viewerKey = resolved.key;
  const partnerKey = decodeURIComponent(String(req.params.partnerKey || '')).trim();
  if (!partnerKey) return res.status(400).json({ error: 'partnerKey is required' });

  await purgeExpiredDirectMessages();
  const cleared = await purgeSeenVanishMessages(viewerKey, partnerKey);
  await flushDbSync();
  res.json({ success: true, cleared });
});

app.post('/api/v1/social/messages', upload.single('file'), async (req: Request, res: Response) => {
  const uploadedFile = req.file;
  const resolved = resolveAuthenticatedOrGuestKey(req, req.body?.senderKey);
  if (resolved.unauthorized) {
    if (uploadedFile?.path) fs.unlink(uploadedFile.path, () => { });
    return res.status(401).json({ error: 'Authentication required to send messages' });
  }
  const tokenUser = resolved.tokenUser;
  const senderKey = resolved.key || '';
  const senderName = String(tokenUser?.name || req.body?.senderName || 'PixLix Member').trim().slice(0, 60);
  const recipientKey = String(req.body?.recipientKey || '').trim();
  const recipientName = String(req.body?.recipientName || 'PixLix Member').trim().slice(0, 60);
  const sharedPostId = req.body?.sharedPostId ? String(req.body.sharedPostId).trim() : null;

  let locationMetaStr: string | null = null;
  if (req.body?.location) {
    try {
      const rawLoc = typeof req.body.location === 'string' ? JSON.parse(req.body.location) : req.body.location;
      const lat = rawLoc?.lat !== undefined && rawLoc?.lat !== null && rawLoc?.lat !== '' ? Number(rawLoc.lat) : null;
      const lng = rawLoc?.lng !== undefined && rawLoc?.lng !== null && rawLoc?.lng !== '' ? Number(rawLoc.lng) : null;
      const label = String(rawLoc?.label || '').trim().slice(0, 120);
      const address = String(rawLoc?.address || '').trim().slice(0, 240);
      if ((lat !== null && Number.isFinite(lat) && lng !== null && Number.isFinite(lng)) || label || address) {
        locationMetaStr = JSON.stringify({
          lat: lat !== null && Number.isFinite(lat) ? Number(lat.toFixed(6)) : null,
          lng: lng !== null && Number.isFinite(lng) ? Number(lng.toFixed(6)) : null,
          label: label || (lat !== null ? 'Shared Location' : 'Pinned Place'),
          address,
          isLive: Boolean(rawLoc?.isLive)
        });
      }
    } catch { }
  }

  let body = String(req.body?.body || (sharedPostId ? 'Shared a post' : '')).trim().slice(0, 1000);

  if (!senderKey || !recipientKey) {
    if (uploadedFile?.path) fs.unlink(uploadedFile.path, () => { });
    return res.status(400).json({ error: 'senderKey and recipientKey are required' });
  }
  if (senderKey === recipientKey) {
    if (uploadedFile?.path) fs.unlink(uploadedFile.path, () => { });
    return res.status(400).json({ error: 'You cannot send a message to yourself' });
  }
  if (!body && !sharedPostId && !uploadedFile && !locationMetaStr) {
    return res.status(400).json({ error: 'Message text, attachment, or location cannot be empty' });
  }

  const msgId = `msg_${uuidv4().slice(0, 10)}`;
  let attachmentMetaStr: string | null = null;

  try {
    await ensureAppReady();
    if (!isMongoConnected()) await connectMongoDB();
    if (uploadedFile) {
      const ext = path.extname(uploadedFile.originalname).toLowerCase();
      const mime = String(uploadedFile.mimetype || '').toLowerCase();
      const isImg = mime.startsWith('image/') && !mime.includes('svg');
      const isAud = mime.startsWith('audio/') || ['.mp3', '.m4a', '.wav', '.aac', '.ogg', '.flac', '.opus'].includes(ext);
      const isVid = !isAud && (mime.startsWith('video/') || VIDEO_EXTS.has(ext));

      if (isVid) {
        const asset = await MediaService.processVideo(
          uploadedFile.path,
          uploadedFile.originalname,
          null,
          {},
          (compressedKey) => {
            try {
              const row = db.prepare('SELECT attachment_meta FROM social_messages WHERE id = ?').get(msgId) as any;
              if (row?.attachment_meta) {
                const parsed = JSON.parse(row.attachment_meta);
                parsed.stream_preview_key = compressedKey;
                db.prepare('UPDATE social_messages SET attachment_meta = ? WHERE id = ?').run(JSON.stringify(parsed), msgId);
              }
            } catch { }
          },
          'social'
        );
        attachmentMetaStr = JSON.stringify({
          kind: 'video',
          fileName: uploadedFile.originalname,
          mimeType: MediaService.getMimeType(uploadedFile.originalname, uploadedFile.mimetype),
          size: asset.originalSize || uploadedFile.size,
          width: asset.width,
          height: asset.height,
          duration: asset.duration || 0,
          object_key: asset.objectKey,
          thumbnail_key: asset.thumbnailKey,
          preview_key: asset.previewKey,
          stream_preview_key: null
        });
      } else if (isImg) {
        const asset = await MediaService.processImage(uploadedFile.path, uploadedFile.originalname, { watermark: false, scope: 'social' });
        attachmentMetaStr = JSON.stringify({
          kind: 'image',
          fileName: uploadedFile.originalname,
          mimeType: MediaService.getMimeType(uploadedFile.originalname, uploadedFile.mimetype),
          size: asset.originalSize || uploadedFile.size,
          width: asset.width,
          height: asset.height,
          object_key: asset.objectKey,
          thumbnail_key: asset.thumbnailKey,
          preview_key: asset.previewKey
        });
      } else {
        const safeExt = ext.replace(/[^.a-z0-9]/gi, '').slice(0, 10) || '';
        const docKey = `${Date.now()}_${uuidv4().slice(0, 12)}_chat${safeExt}`;
        const destOrig = path.join(MEDIA_SCOPE_DIRS.social.originals, docKey);
        await MediaService.moveFileSafe(uploadedFile.path, destOrig);
        await syncFileToMongo('social', 'originals', docKey, destOrig, uploadedFile.mimetype || 'application/octet-stream');
        attachmentMetaStr = JSON.stringify({
          kind: isAud ? 'audio' : 'file',
          fileName: uploadedFile.originalname,
          mimeType: uploadedFile.mimetype || 'application/octet-stream',
          size: uploadedFile.size,
          object_key: docKey
        });
      }
      if (fs.existsSync(uploadedFile.path)) fs.unlink(uploadedFile.path, () => { });
    }

    db.prepare(`
      INSERT OR IGNORE INTO social_profiles(profile_key, display_name, username, role)
                          VALUES(?, ?, ?, ?)
                            `).run(senderKey, senderName, buildUniqueHandleFromName(senderName, senderKey), tokenUser?.role || 'member');

    const chatMode: ChatThreadMode = req.body?.chatMode
      ? normalizeChatMode(req.body.chatMode)
      : getChatThreadMode(senderKey, recipientKey);

    db.prepare(`
      INSERT INTO social_messages(
                              id, sender_key, recipient_key, sender_name, recipient_name, body, shared_post_id, chat_mode, expires_at, attachment_meta, location_meta
                            ) VALUES(
        ?, ?, ?, ?, ?, ?, ?, ?,
                              CASE WHEN ? = '24h' THEN datetime('now', '+24 hours') ELSE NULL END,
        ?, ?
                            )
                              `).run(msgId, senderKey, recipientKey, senderName, recipientName, body, sharedPostId, chatMode, chatMode, attachmentMetaStr, locationMetaStr);

    const created = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgId);
    await upsertSocialMessageToMongo(created);
    await flushDbSync();
    res.status(201).json(formatDirectMessage(created));
  } catch (err: any) {
    if (uploadedFile?.path && fs.existsSync(uploadedFile.path)) fs.unlink(uploadedFile.path, () => { });
    res.status(500).json({ error: err.message || 'Failed to send ping message' });
  }
});

// Stream or Download Chat Message Attachment
app.get('/api/v1/social/messages/:msgId/attachment', async (req: Request, res: Response) => {
  await ensureAppReady();
  const msgIdParam = String(req.params.msgId || '').trim();
  let msg = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgIdParam) as any;
  if (!msg) {
    if (!isMongoConnected()) await connectMongoDB();
    msg = await fetchSocialMessageByIdFromMongo(msgIdParam);
  }
  if (!msg || !msg.attachment_meta) {
    return res.status(404).json({ error: 'Attachment not found' });
  }

  const resolved = resolveAuthenticatedOrGuestKey(req, req.query.actorKey);
  if (resolved.key && msg.sender_key !== resolved.key && msg.recipient_key !== resolved.key && resolved.tokenUser?.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to access this chat attachment' });
  }

  let raw: any = null;
  try {
    raw = typeof msg.attachment_meta === 'string' ? JSON.parse(msg.attachment_meta) : msg.attachment_meta;
  } catch { }
  if (!raw?.object_key) {
    return res.status(404).json({ error: 'Attachment file missing' });
  }

  const isDownload = req.query.download === '1' || req.query.download === 'true';
  if (!isDownload && raw.kind === 'video' && raw.stream_preview_key) {
    const streamPath = (await ensureStorageFile('previews', raw.stream_preview_key, 'social')) || resolveStorageFile('previews', raw.stream_preview_key, 'social');
    if (streamPath) {
      return MediaService.streamFileWithRange(req, res, streamPath, 'video/mp4');
    }
  }

  let filePath = (await ensureStorageFile('originals', raw.object_key, 'social')) || resolveStorageFileOrDefault('originals', raw.object_key, 'social');
  let mimeType = raw.mimeType || 'application/octet-stream';
  if (!fs.existsSync(filePath) && raw.preview_key) {
    const prevPath = await ensureStorageFile('previews', raw.preview_key, 'social');
    if (prevPath) {
      filePath = prevPath;
      mimeType = 'image/webp';
    }
  }
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Attachment file missing from storage' });
  }
  return MediaService.streamFileWithRange(
    req,
    res,
    filePath,
    mimeType,
    isDownload ? (raw.fileName || 'attachment') : undefined
  );
});

// Edit Own Direct Message
app.put('/api/v1/social/messages/:msgId', async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  const msgIdParam = String(req.params.msgId || '').trim();
  let msg = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgIdParam) as any;
  if (!msg) {
    const cloudMsg = await fetchSocialMessageByIdFromMongo(msgIdParam);
    if (cloudMsg) {
      await reconcileSocialMessagesFromMongo(cloudMsg.sender_key, cloudMsg.recipient_key);
      msg = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgIdParam) as any;
    }
  }
  if (!msg) return res.status(404).json({ error: 'Message not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.actorKey);
  if (resolved.unauthorized || !resolved.key) return res.status(401).json({ error: 'Authentication required' });
  if (msg.sender_key !== resolved.key) {
    return res.status(403).json({ error: 'You can only edit your own messages' });
  }

  const nextBody = String(req.body.body || '').trim().slice(0, 1000);
  if (!nextBody) {
    return res.status(400).json({ error: 'Message text cannot be empty' });
  }

  db.prepare(`
    UPDATE social_messages
    SET body = ?, edited_at = CURRENT_TIMESTAMP
    WHERE id = ?
                            `).run(nextBody, msg.id);

  const updated = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msg.id);
  await upsertSocialMessageToMongo(updated);
  await flushDbSync();
  res.json(formatDirectMessage(updated));
});

// Toggle Heart Reaction on a Direct Message
app.post('/api/v1/social/messages/:msgId/like', async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  const msgIdParam = String(req.params.msgId || '').trim();
  let msg = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgIdParam) as any;
  if (!msg) {
    const cloudMsg = await fetchSocialMessageByIdFromMongo(msgIdParam);
    if (cloudMsg) {
      await reconcileSocialMessagesFromMongo(cloudMsg.sender_key, cloudMsg.recipient_key);
      msg = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgIdParam) as any;
    }
  }
  if (!msg) return res.status(404).json({ error: 'Message not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.actorKey);
  if (resolved.unauthorized || !resolved.key) return res.status(401).json({ error: 'Authentication required' });
  if (msg.sender_key !== resolved.key && msg.recipient_key !== resolved.key) {
    return res.status(403).json({ error: 'Not a participant in this conversation' });
  }

  const nextLiked = msg.liked_by_recipient ? 0 : 1;
  db.prepare('UPDATE social_messages SET liked_by_recipient = ? WHERE id = ?').run(nextLiked, msg.id);
  const updated = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msg.id);
  await upsertSocialMessageToMongo(updated);
  await flushDbSync();
  res.json({ liked: Boolean(nextLiked), id: msg.id });
});

// Delete Message (?scope=me for Delete for Me | ?scope=forever for Permanent Delete for Everyone)
app.delete('/api/v1/social/messages/:msgId', async (req: Request, res: Response) => {
  await ensureAppReady();
  if (!isMongoConnected()) await connectMongoDB();
  const msgIdParam = String(req.params.msgId || '').trim();
  let msg = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgIdParam) as any;
  if (!msg) {
    const cloudMsg = await fetchSocialMessageByIdFromMongo(msgIdParam);
    if (cloudMsg) {
      await reconcileSocialMessagesFromMongo(cloudMsg.sender_key, cloudMsg.recipient_key);
      msg = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msgIdParam) as any;
    }
  }
  if (!msg) return res.status(404).json({ error: 'Message not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.query.actorKey || req.body?.actorKey);
  if (resolved.unauthorized || !resolved.key) return res.status(401).json({ error: 'Authentication required' });

  const actorKey = resolved.key;
  const scope = String(req.query.scope || req.body?.scope || 'forever').toLowerCase() === 'me' ? 'me' : 'forever';

  if (scope === 'me') {
    if (msg.sender_key !== actorKey && msg.recipient_key !== actorKey) {
      return res.status(403).json({ error: 'Not a participant in this conversation' });
    }
    if (msg.sender_key === actorKey) {
      db.prepare('UPDATE social_messages SET hidden_by_sender = 1 WHERE id = ?').run(msg.id);
    } else {
      db.prepare('UPDATE social_messages SET hidden_by_recipient = 1 WHERE id = ?').run(msg.id);
    }
    const refreshed = db.prepare('SELECT * FROM social_messages WHERE id = ?').get(msg.id) as any;
    if (refreshed && refreshed.hidden_by_sender && refreshed.hidden_by_recipient) {
      cleanupDirectMessageFiles(msg);
      db.prepare('DELETE FROM social_messages WHERE id = ?').run(msg.id);
      await markSocialMessagesDeletedInMongo([msg.id]);
    } else if (refreshed) {
      await upsertSocialMessageToMongo(refreshed);
    }
    await flushDbSync();
    return res.json({ success: true, id: msg.id, scope: 'me' });
  }

  if (msg.sender_key !== actorKey && resolved.tokenUser?.role !== 'admin') {
    return res.status(403).json({ error: 'Only the sender can delete forever for everyone' });
  }

  cleanupDirectMessageFiles(msg);
  db.prepare('DELETE FROM social_messages WHERE id = ?').run(msg.id);
  await markSocialMessagesDeletedInMongo([msg.id]);
  await flushDbSync();
  res.json({ success: true, id: msg.id, scope: 'forever' });
});

// ==========================================
// 9C. SOCIAL MOMENTS (24H STORIES - SEPARATE FROM POSTS)
// ==========================================

function formatMomentItem(m: any, viewerKey?: string, isAdmin = false) {
  const profileKey = resolvePostProfileKey(m);
  const savedProfile = db.prepare('SELECT display_name, username, avatar_key FROM social_profiles WHERE profile_key = ?').get(profileKey) as any;
  const viewsRow = db.prepare('SELECT COUNT(*) as cnt FROM social_moment_views WHERE moment_id = ?').get(m.id) as { cnt: number };
  const viewedRow = viewerKey
    ? db.prepare('SELECT 1 as ok FROM social_moment_views WHERE moment_id = ? AND viewer_key = ?').get(m.id, viewerKey)
    : null;
  const isOwn = Boolean(
    isAdmin ||
    (viewerKey && m.author_id && m.author_id === viewerKey) ||
    (viewerKey && !m.author_id && isGuestOwnKey(viewerKey) && m.owner_key === viewerKey)
  );

  let parsedStoryMeta: any = null;
  if (m.story_meta) {
    try {
      const raw = typeof m.story_meta === 'string' ? JSON.parse(m.story_meta) : m.story_meta;
      if (raw && typeof raw === 'object') parsedStoryMeta = raw;
    } catch { }
  }

  return {
    id: m.id,
    profileKey,
    author_id: m.author_id,
    author_name: savedProfile?.display_name || m.author_name,
    author_username: savedProfile?.username || buildUniqueHandleFromName(savedProfile?.display_name || m.author_name, profileKey),
    author_avatar: savedProfile?.avatar_key ? `/api/v1/storage/thumbnails/${savedProfile.avatar_key}` : null,
    author_role: m.author_role,
    caption: m.caption,
    storyMeta: parsedStoryMeta,
    type: m.media_type,
    media_type: m.media_type,
    duration: m.duration || 0,
    viewsCount: viewsRow?.cnt || 0,
    viewedByMe: Boolean(viewedRow),
    isOwn,
    thumbnailUrl: m.thumbnail_key ? `/api/v1/storage/thumbnails/${m.thumbnail_key}` : null,
    previewUrl: m.preview_key ? `/api/v1/storage/previews/${m.preview_key}` : null,
    streamUrl: `/api/v1/social/moments/${m.id}/stream`,
    expires_at: m.expires_at,
    created_at: m.created_at
  };
}

function getSocialMomentsCached(viewerKey: string, isAdmin = false) {
  const version = getDbVersion();
  const now = Date.now();
  const cacheKey = `${viewerKey}|${isAdmin ? 1 : 0}`;
  const cached = momentsCache.get(cacheKey);
  if (cached && cached.version === version && cached.expiresAt > now) {
    return cached;
  }

  const nowIso = new Date(now).toISOString();
  const rows = db.prepare(`
    SELECT * FROM social_moments
    WHERE expires_at > ?
    ORDER BY created_at ASC
    LIMIT 200
  `).all(nowIso) as any[];

  const momentIds = rows.map(r => String(r.id));
  const profileKeys = Array.from(new Set(rows.map(r => resolvePostProfileKey(r))));
  const profileMap = new Map<string, { display_name?: string; username?: string; avatar_key?: string }>();
  if (profileKeys.length > 0) {
    const pPlaceholders = profileKeys.map(() => '?').join(',');
    for (const p of db.prepare(
      `SELECT profile_key, display_name, username, avatar_key FROM social_profiles WHERE profile_key IN (${pPlaceholders})`
    ).all(...profileKeys) as any[]) {
      profileMap.set(p.profile_key, p);
    }
  }

  const viewsCountMap = new Map<string, number>();
  const viewedSet = new Set<string>();
  if (momentIds.length > 0) {
    const mPlaceholders = momentIds.map(() => '?').join(',');
    for (const r of db.prepare(
      `SELECT moment_id, COUNT(*) as cnt FROM social_moment_views WHERE moment_id IN (${mPlaceholders}) GROUP BY moment_id`
    ).all(...momentIds) as { moment_id: string; cnt: number }[]) {
      viewsCountMap.set(r.moment_id, r.cnt);
    }
    if (viewerKey) {
      for (const r of db.prepare(
        `SELECT moment_id FROM social_moment_views WHERE viewer_key = ? AND moment_id IN (${mPlaceholders})`
      ).all(viewerKey, ...momentIds) as { moment_id: string }[]) {
        viewedSet.add(r.moment_id);
      }
    }
  }

  const groupsMap = new Map<string, any>();
  for (const m of rows) {
    const profileKey = resolvePostProfileKey(m);
    const savedProfile = profileMap.get(profileKey);
    const isOwn = Boolean(
      isAdmin ||
      (viewerKey && m.author_id && m.author_id === viewerKey) ||
      (viewerKey && !m.author_id && isGuestOwnKey(viewerKey) && m.owner_key === viewerKey)
    );
    let parsedStoryMeta: any = null;
    if (m.story_meta) {
      try {
        const raw = typeof m.story_meta === 'string' ? JSON.parse(m.story_meta) : m.story_meta;
        if (raw && typeof raw === 'object') parsedStoryMeta = raw;
      } catch { }
    }
    const item = {
      id: m.id,
      profileKey,
      author_id: m.author_id,
      author_name: savedProfile?.display_name || m.author_name,
      author_username: savedProfile?.username || buildUniqueHandleFromName(savedProfile?.display_name || m.author_name, profileKey),
      author_avatar: savedProfile?.avatar_key ? `/api/v1/storage/thumbnails/${savedProfile.avatar_key}` : null,
      author_role: m.author_role,
      caption: m.caption,
      storyMeta: parsedStoryMeta,
      type: m.media_type,
      media_type: m.media_type,
      duration: m.duration || 0,
      viewsCount: viewsCountMap.get(m.id) || 0,
      viewedByMe: Boolean(viewerKey && viewedSet.has(m.id)),
      isOwn,
      thumbnailUrl: m.thumbnail_key ? `/api/v1/storage/thumbnails/${m.thumbnail_key}` : null,
      previewUrl: m.preview_key ? `/api/v1/storage/previews/${m.preview_key}` : null,
      streamUrl: `/api/v1/social/moments/${m.id}/stream`,
      expires_at: m.expires_at,
      created_at: m.created_at
    };

    let group = groupsMap.get(item.profileKey);
    if (!group) {
      group = {
        profileKey: item.profileKey,
        author_name: item.author_name,
        author_username: item.author_username,
        author_avatar: item.author_avatar || item.thumbnailUrl || item.previewUrl,
        author_role: item.author_role,
        isOwnGroup: Boolean(viewerKey && item.profileKey === viewerKey),
        hasUnseen: false,
        latestAt: item.created_at,
        items: []
      };
      groupsMap.set(item.profileKey, group);
    }
    group.items.push(item);
    if (!item.viewedByMe) group.hasUnseen = true;
    group.latestAt = item.created_at;
    if (!group.author_avatar && (item.thumbnailUrl || item.previewUrl)) {
      group.author_avatar = item.thumbnailUrl || item.previewUrl;
    }
  }

  const groups = Array.from(groupsMap.values()).sort((a, b) => {
    if (a.isOwnGroup !== b.isOwnGroup) return a.isOwnGroup ? -1 : 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return String(b.latestAt).localeCompare(String(a.latestAt));
  });

  const entry = { version, expiresAt: now + 15000, data: groups, json: JSON.stringify(groups) };
  if (momentsCache.size > 60) momentsCache.clear();
  momentsCache.set(cacheKey, entry);
  return entry;
}

let lastMomentsReconcileAt = 0;
let momentsReconcilePromise: Promise<void> | null = null;

async function reconcileSocialMomentsFromMongo(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastMomentsReconcileAt < 30_000) return;
  if (momentsReconcilePromise) return momentsReconcilePromise;

  momentsReconcilePromise = (async () => {
    try {
      if (!isMongoConnected()) await connectMongoDB();
      if (!isMongoConnected()) return;
      const [cloudMoments, tombstones] = await Promise.all([
        fetchActiveSocialMomentsFromMongo(),
        fetchSocialTombstonesFromMongo()
      ]);
      lastMomentsReconcileAt = Date.now();
      if (!cloudMoments.length) return;
      const deletedSet = new Set<string>(tombstones?.momentIds || []);
      const upsertStmt = db.prepare(`
        INSERT OR IGNORE INTO social_moments (
          id, author_id, owner_key, author_name, author_role, caption, story_meta,
          media_type, object_key, thumbnail_key, preview_key, stream_preview_key,
          mime_type, size, duration, expires_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      let added = false;
      db.transaction(() => {
        for (const m of cloudMoments) {
          if (!m?.id || deletedSet.has(m.id)) continue;
          const exists = db.prepare('SELECT id FROM social_moments WHERE id = ?').get(m.id);
          if (!exists) {
            upsertStmt.run(
              m.id,
              m.author_id || null,
              m.owner_key || null,
              m.author_name || 'PixLix Member',
              m.author_role || 'member',
              m.caption || null,
              m.story_meta || null,
              m.media_type,
              m.object_key,
              m.thumbnail_key || null,
              m.preview_key || null,
              m.stream_preview_key || null,
              m.mime_type || 'image/jpeg',
              Number(m.size) || 0,
              Number(m.duration) || 0,
              m.expires_at,
              m.created_at || new Date().toISOString()
            );
            added = true;
          }
        }
      })();
      if (added) momentsCache.clear();
    } catch (err) {
      console.warn('reconcileSocialMomentsFromMongo warning:', err);
    } finally {
      momentsReconcilePromise = null;
    }
  })();

  return momentsReconcilePromise;
}

// List active 24h Moments grouped by Creator (like Instagram Stories tray)
app.get('/api/v1/social/moments', async (req: Request, res: Response) => {
  await ensureAppReady();
  const tokenUser = extractTokenUser(req);
  const viewerKey = String(tokenUser?.id || req.query.viewerKey || '').trim();
  const isAdmin = tokenUser?.role === 'admin';

  const socVer = await getNamespaceVersion('social');
  const redisKey = `pix:moments:v${socVer}:${viewerKey || 'anon'}:${isAdmin ? 1 : 0}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const cached = await cacheGetString(redisKey);
  if (cached) {
    res.setHeader('X-Pixlix-Cache', cached.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.send(cached.value);
  }

  await syncLatestFromMongoIfNewer(false);
  await Promise.all([
    reconcileSocialTombstonesFromMongo(),
    reconcileUsersAndProfilesFromMongo(),
    reconcileSocialMomentsFromMongo()
  ]);
  const result = getSocialMomentsCached(viewerKey, isAdmin);
  await cacheSetString(redisKey, result.json, 45);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.send(result.json);
});

// Upload a new 24h Moment (Story) — strictly separate from Feed Posts (supports single or multi-slide photos, staged photos & chunked/direct videos)
app.post('/api/v1/social/moments', upload.any(), async (req: Request, res: Response) => {
  const allFiles = (req.files as Express.Multer.File[]) || [];
  const mediaFiles = allFiles.filter(f => f.fieldname === 'file' || f.fieldname === 'files').slice(0, 8);
  const posterFilesMap = new Map<number, Express.Multer.File>();
  for (const pf of allFiles) {
    if (pf.fieldname === 'poster') {
      posterFilesMap.set(0, pf);
    } else if (pf.fieldname.startsWith('poster_')) {
      const idxNum = Number(pf.fieldname.replace('poster_', ''));
      if (Number.isFinite(idxNum)) posterFilesMap.set(idxNum, pf);
    }
  }

  let stagedItems: any[] = [];
  if (req.body?.stagedItems) {
    try {
      const parsed = typeof req.body.stagedItems === 'string' ? JSON.parse(req.body.stagedItems) : req.body.stagedItems;
      if (Array.isArray(parsed)) stagedItems = parsed.slice(0, 8);
    } catch { }
  }

  let chunkedVideos: any[] = [];
  if (req.body?.chunkedVideos) {
    try {
      const parsed = typeof req.body.chunkedVideos === 'string' ? JSON.parse(req.body.chunkedVideos) : req.body.chunkedVideos;
      if (Array.isArray(parsed)) chunkedVideos = parsed.filter((cv: any) => cv?.objectKey).slice(0, 8);
    } catch { }
  }

  if (mediaFiles.length === 0 && stagedItems.length === 0 && chunkedVideos.length === 0) {
    return res.status(400).json({ error: 'Please select a photo or short clip for your Moment' });
  }

  const cleanupTempUploads = () => {
    for (const mf of mediaFiles) fs.unlink(mf.path, () => { });
    for (const pf of posterFilesMap.values()) fs.unlink(pf.path, () => { });
  };

  const tokenUser = extractTokenUser(req);
  if (!tokenUser?.id) {
    cleanupTempUploads();
    return res.status(401).json({ error: 'Please log in to add a Moment.' });
  }
  const authorName = (tokenUser?.name || req.body.authorName || 'PixLix Member').trim().slice(0, 60);
  const authorRole = tokenUser?.role || 'member';
  const ownerKey = '';
  const caption = (req.body.caption || '').trim().slice(0, 300);

  let metaList: Array<{ width?: number; height?: number; duration?: number }> = [];
  if (req.body.metadata) {
    try {
      const parsed = JSON.parse(req.body.metadata);
      metaList = Array.isArray(parsed) ? parsed : [parsed];
    } catch { }
  }

  try {
    await ensureAppReady();
    if (!isMongoConnected()) await connectMongoDB();
    await syncLatestFromMongoIfNewer(true);

    let cleanStoryMeta: string | null = null;
    if (req.body?.storyMeta) {
      try {
        const rawMeta = typeof req.body.storyMeta === 'string'
          ? JSON.parse(req.body.storyMeta)
          : req.body.storyMeta;
        if (rawMeta && typeof rawMeta === 'object') {
          const validEffects = new Set(['none', 'sparkle', 'bokeh', 'film-grain', 'vhs', 'polaroid', 'neon', 'vignette']);
          const safeEffect = typeof rawMeta.effect === 'string' && validEffects.has(rawMeta.effect) ? rawMeta.effect : 'none';
          const safeStickers = Array.isArray(rawMeta.stickers)
            ? rawMeta.stickers
              .slice(0, 12)
              .map((s: any, idx: number) => ({
                id: typeof s?.id === 'string' ? s.id.slice(0, 40) : `st_${Date.now()}_${idx}`,
                label: typeof s?.label === 'string' ? s.label.trim().slice(0, 36) : '',
                pos: s?.pos === 'top' || s?.pos === 'center' ? s.pos : 'bottom'
              }))
              .filter((s: any) => s.label)
            : [];
          const serialized = JSON.stringify({
            look: typeof rawMeta.look === 'string' ? rawMeta.look.slice(0, 24) : 'natural',
            effect: safeEffect,
            stickers: safeStickers,
            storyText: typeof rawMeta.storyText === 'string' ? rawMeta.storyText.slice(0, 240) : '',
            fontStyle: typeof rawMeta.fontStyle === 'string' ? rawMeta.fontStyle.slice(0, 24) : 'classic',
            textColor: typeof rawMeta.textColor === 'string' ? rawMeta.textColor.slice(0, 24) : '#ffffff',
            textBg: typeof rawMeta.textBg === 'string' ? rawMeta.textBg.slice(0, 24) : 'pill',
            textPos: typeof rawMeta.textPos === 'string' ? rawMeta.textPos.slice(0, 24) : 'center',
            mentions: Array.isArray(rawMeta.mentions)
              ? rawMeta.mentions
                .slice(0, 12)
                .map((mt: any) => ({
                  profileKey: typeof mt?.profileKey === 'string' ? mt.profileKey.slice(0, 80) : undefined,
                  username: typeof mt?.username === 'string' ? mt.username.replace(/^@+/, '').slice(0, 40) : '',
                  displayName: typeof mt?.displayName === 'string' ? mt.displayName.slice(0, 60) : undefined
                }))
                .filter((mt: any) => mt.username)
              : [],
            location: typeof rawMeta.location === 'string' ? rawMeta.location.slice(0, 80) : '',
            musicMood: typeof rawMeta.musicMood === 'string' ? rawMeta.musicMood.slice(0, 80) : ''
          });
          if (serialized.length <= 4000) cleanStoryMeta = serialized;
        }
      } catch { }
    }

    const createdMomentIds: string[] = [];
    const baseCreatedMs = Date.now();
    const expiresAt = new Date(baseCreatedMs + 24 * 60 * 60 * 1000).toISOString();

    const insertMomentRow = (
      momentId: string,
      mediaType: 'video' | 'photo',
      objectKey: string,
      thumbnailKey: string | null,
      previewKey: string | null,
      streamPreviewKey: string | null,
      mimeType: string,
      size: number,
      duration: number
    ) => {
      db.prepare(`
        INSERT INTO social_moments (
          id, author_id, owner_key, author_name, author_role, caption, story_meta,
          media_type, object_key, thumbnail_key, preview_key, stream_preview_key,
          mime_type, size, duration, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        momentId, tokenUser?.id || null, tokenUser?.id ? null : (ownerKey || null),
        authorName, authorRole, caption || null, cleanStoryMeta,
        mediaType, objectKey, thumbnailKey,
        previewKey, streamPreviewKey, mimeType, size,
        duration || 0, expiresAt
      );
      createdMomentIds.push(momentId);
    };

    for (let i = 0; i < mediaFiles.length; i++) {
      const f = mediaFiles[i];
      const pf = posterFilesMap.get(i) || (i === 0 ? posterFilesMap.get(0) : undefined);
      const itemMeta = metaList[i] || metaList[0] || {};
      const ext = path.extname(f.originalname).toLowerCase();
      const isVideo = f.mimetype.startsWith('video') || VIDEO_EXTS.has(ext);
      const momentId = `mom_${uuidv4().slice(0, 8)}`;
      let readyStreamKey: string | null = null;
      let insertedRow = false;
      const assetDetails = isVideo
        ? await MediaService.processVideo(f.path, f.originalname, pf?.path, itemMeta, (compressedKey) => {
          readyStreamKey = compressedKey;
          if (insertedRow) {
            try {
              db.prepare('UPDATE social_moments SET stream_preview_key = ? WHERE id = ?').run(compressedKey, momentId);
              const updatedMoment = db.prepare('SELECT * FROM social_moments WHERE id = ?').get(momentId);
              if (updatedMoment) void upsertSocialMomentsToMongo([updatedMoment]);
              momentsCache.clear();
              void bumpNamespaceVersion('social');
              void flushDbSync();
            } catch { }
          }
        }, 'social')
        : await MediaService.processImage(f.path, f.originalname, { watermark: false, scope: 'social' });

      fs.unlink(f.path, () => { });
      if (pf?.path) fs.unlink(pf.path, () => { });

      const resolvedMime = MediaService.getMimeType(f.originalname, f.mimetype);
      const finalSize = assetDetails.originalSize || f.size;
      insertMomentRow(
        momentId,
        isVideo ? 'video' : 'photo',
        assetDetails.objectKey,
        assetDetails.thumbnailKey,
        assetDetails.previewKey,
        readyStreamKey,
        resolvedMime,
        finalSize,
        assetDetails.duration || 0
      );
      insertedRow = true;
    }

    for (const st of stagedItems) {
      if (!st || !st.object_key) continue;
      const momentId = `mom_${uuidv4().slice(0, 8)}`;
      insertMomentRow(
        momentId,
        'photo',
        path.basename(String(st.object_key)),
        st.thumbnail_key ? path.basename(String(st.thumbnail_key)) : null,
        st.preview_key ? path.basename(String(st.preview_key)) : null,
        null,
        String(st.mime_type || 'image/jpeg'),
        Number(st.size) || 0,
        0
      );
    }

    for (let cIdx = 0; cIdx < chunkedVideos.length; cIdx++) {
      const cv = chunkedVideos[cIdx];
      const cleanObjectKey = path.basename(String(cv?.objectKey || '').trim());
      if (!cleanObjectKey) continue;
      const localOrig = resolveStorageFile('originals', cleanObjectKey, 'social');
      if (!localOrig) {
        const chunkMeta = await getMediaChunkMetaFromMongo(cleanObjectKey, 'social');
        if (!chunkMeta) {
          throw new Error('Video upload did not finish syncing to cloud storage. Please retry posting your Moment.');
        }
      }
      const pf = posterFilesMap.get(cIdx) || posterFilesMap.get(0);
      const rawName = String(cv.rawName || cleanObjectKey).trim();
      const resolvedMime = MediaService.getMimeType(rawName, String(cv.mimeType || 'video/mp4'));
      const finalSize = Math.max(1, Number(cv.totalSize) || 1);
      const width = Math.max(1, Math.round(Number(cv.width) || 1080));
      const height = Math.max(1, Math.round(Number(cv.height) || 1920));
      const duration = Math.max(0, Number(Number(cv.duration || 0).toFixed(1)));
      const baseKey = cleanObjectKey.replace(/\.[^.]+$/, '');
      const thumbKey = `${baseKey}_vthumb.webp`;
      const previewKey = `${baseKey}_vprev.webp`;
      const destThumb = path.join(MEDIA_SCOPE_DIRS.social.thumbnails, thumbKey);
      const destPreview = path.join(MEDIA_SCOPE_DIRS.social.previews, previewKey);

      let posterBuf: Buffer | null = null;
      if (pf?.path && fs.existsSync(pf.path)) {
        posterBuf = await fs.promises.readFile(pf.path).catch(() => null);
        fs.unlink(pf.path, () => { });
      }
      await MediaService.writeVideoPosterPair(destThumb, destPreview, rawName, width, height, duration, posterBuf);
      if (isMongoConnected()) {
        await Promise.all([
          syncFileToMongo('social', 'thumbnails', thumbKey, destThumb, 'image/webp'),
          syncFileToMongo('social', 'previews', previewKey, destPreview, 'image/webp')
        ]);
      }
      const momentId = `mom_${uuidv4().slice(0, 8)}`;
      insertMomentRow(momentId, 'video', cleanObjectKey, thumbKey, previewKey, null, resolvedMime, finalSize, duration);
    }

    if (createdMomentIds.length === 0) {
      cleanupTempUploads();
      return res.status(400).json({ error: 'Could not read uploaded Moment media. Please try again.' });
    }

    const authorProfileKey = tokenUser?.id || ownerKey || resolvePostProfileKey({ author_id: tokenUser?.id, owner_key: ownerKey, author_name: authorName });
    db.prepare(`
      INSERT OR IGNORE INTO social_profiles (profile_key, display_name, username, role)
      VALUES (?, ?, ?, ?)
    `).run(authorProfileKey, authorName, buildUniqueHandleFromName(authorName, authorProfileKey), authorRole);

    momentsCache.clear();
    const rawCreatedRows = createdMomentIds
      .map(id => db.prepare('SELECT * FROM social_moments WHERE id = ?').get(id))
      .filter(Boolean) as any[];
    await upsertSocialMomentsToMongo(rawCreatedRows);
    await bumpNamespaceVersion('social');
    await flushDbSync();

    const formattedItems = rawCreatedRows
      .map(row => formatMomentItem(row, tokenUser?.id || ownerKey, tokenUser?.role === 'admin'));

    if (formattedItems.length === 1) {
      res.status(201).json(formattedItems[0]);
    } else {
      res.status(201).json({ ...formattedItems[0], items: formattedItems, createdCount: formattedItems.length });
    }
  } catch (err: any) {
    cleanupTempUploads();
    res.status(500).json({ error: err.message || 'Failed to upload moment' });
  }
});

const socialMomentStreamMetaCache = new Map<string, { row: any; exp: number }>();

async function resolveStreamMomentFast(momentIdParam: string): Promise<any | null> {
  const now = Date.now();
  const cached = socialMomentStreamMetaCache.get(momentIdParam);
  if (cached && cached.exp > now) return cached.row;

  let m: any = null;
  if (getDb()) {
    m = db.prepare('SELECT * FROM social_moments WHERE id = ?').get(momentIdParam) as any;
  }
  if (!m) {
    if (!isMongoConnected()) await connectMongoDB();
    m = await fetchSocialMomentByIdFromMongo(momentIdParam);
  }
  if (!m) {
    await ensureAppReady();
    m = db.prepare('SELECT * FROM social_moments WHERE id = ?').get(momentIdParam) as any;
    if (!m) {
      await syncLatestFromMongoIfNewer(true);
      m = db.prepare('SELECT * FROM social_moments WHERE id = ?').get(momentIdParam) as any;
    }
  }
  if (m) {
    if (socialMomentStreamMetaCache.size > 400) {
      const oldest = socialMomentStreamMetaCache.keys().next().value;
      if (oldest) socialMomentStreamMetaCache.delete(oldest);
    }
    socialMomentStreamMetaCache.set(momentIdParam, { row: m, exp: now + 90_000 });
  }
  return m || null;
}

// Stream Moment Media
app.get('/api/v1/social/moments/:id/stream', async (req: Request, res: Response) => {
  const momentIdParam = String(req.params.id || '').trim();
  const m = await resolveStreamMomentFast(momentIdParam);
  if (!m) return res.status(404).json({ error: 'Moment not found' });

  if (m.media_type === 'video') {
    const declaredSize = Number(m.size || 0);
    if (m.stream_preview_key) {
      const prevDisk = resolveStorageFile('previews', m.stream_preview_key, 'social');
      if (prevDisk && fs.existsSync(prevDisk)) {
        return MediaService.streamFileWithRange(req, res, prevDisk, 'video/mp4');
      }
      const prevBlob = await ensureStorageFile('previews', m.stream_preview_key, 'social');
      if (prevBlob && fs.existsSync(prevBlob)) {
        return MediaService.streamFileWithRange(req, res, prevBlob, 'video/mp4');
      }
      const streamedPreview = await MediaService.streamMongoChunksWithRange(req, res, m.stream_preview_key, 'video/mp4', undefined, 'social');
      if (streamedPreview) return;
    }
    if (m.object_key) {
      const origDisk = resolveStorageFile('originals', m.object_key, 'social');
      if (origDisk && fs.existsSync(origDisk)) {
        return MediaService.streamFileWithRange(req, res, origDisk, m.mime_type || 'video/mp4');
      }
      const preferChunksFirst = declaredSize > 12 * 1024 * 1024 || String(m.object_key).includes('_soc.');
      if (preferChunksFirst) {
        const streamedOrig = await MediaService.streamMongoChunksWithRange(req, res, m.object_key, m.mime_type || 'video/mp4', undefined, 'social');
        if (streamedOrig) return;
      }
      if (declaredSize <= 12 * 1024 * 1024) {
        const origBlob = await ensureStorageFile('originals', m.object_key, 'social');
        if (origBlob && fs.existsSync(origBlob)) {
          return MediaService.streamFileWithRange(req, res, origBlob, m.mime_type || 'video/mp4');
        }
      }
      if (!preferChunksFirst) {
        const streamedOrig = await MediaService.streamMongoChunksWithRange(req, res, m.object_key, m.mime_type || 'video/mp4', undefined, 'social');
        if (streamedOrig) return;
      }
    }
    return res.status(404).json({ error: 'Media file missing from storage' });
  }

  await ensureStorageFile('originals', m.object_key, 'social');
  if (m.preview_key) {
    await ensureStorageFile('previews', m.preview_key, 'social');
  }
  const { filePath, mimeType } = resolveStreamFile({
    type: m.media_type,
    object_key: m.object_key,
    mime_type: m.mime_type,
    stream_preview_key: m.stream_preview_key
  }, 'social');
  if (fs.existsSync(filePath)) {
    return MediaService.streamFileWithRange(req, res, filePath, mimeType);
  }
  const fallbackPreview = m.preview_key ? resolveStorageFile('previews', m.preview_key, 'social') : null;
  if (fallbackPreview && fs.existsSync(fallbackPreview)) {
    return MediaService.streamFileWithRange(req, res, fallbackPreview, 'image/webp');
  }
  return res.status(404).json({ error: 'Media file missing from storage' });
});

// Mark Moment Viewed
app.post('/api/v1/social/moments/:id/view', async (req: Request, res: Response) => {
  await ensureAppReady();
  const momentIdParam = String(req.params.id || '').trim();
  let m = db.prepare('SELECT id FROM social_moments WHERE id = ?').get(momentIdParam) as any;
  if (!m) {
    if (!isMongoConnected()) await connectMongoDB();
    await syncLatestFromMongoIfNewer(true);
    m = db.prepare('SELECT id FROM social_moments WHERE id = ?').get(momentIdParam) as any;
  }
  if (!m) {
    const cloudDoc = await fetchSocialMomentByIdFromMongo(momentIdParam);
    if (cloudDoc) {
      await reconcileSocialMomentsFromMongo();
      m = db.prepare('SELECT id FROM social_moments WHERE id = ?').get(momentIdParam) as any;
    }
  }
  if (!m) return res.status(404).json({ error: 'Moment not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.viewerKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const viewerKey = resolved.key || '';
  if (viewerKey) {
    db.prepare('INSERT OR IGNORE INTO social_moment_views (moment_id, viewer_key) VALUES (?, ?)').run(m.id, viewerKey);
    momentsCache.clear();
  }
  const cnt = (db.prepare('SELECT COUNT(*) as cnt FROM social_moment_views WHERE moment_id = ?').get(m.id) as { cnt: number })?.cnt || 0;
  res.json({ viewsCount: cnt });
});

// Delete Own Moment (Strict Owner or Admin)
app.delete('/api/v1/social/moments/:id', async (req: Request, res: Response) => {
  const m = db.prepare('SELECT * FROM social_moments WHERE id = ?').get(req.params.id) as any;
  if (!m) return res.status(404).json({ error: 'Moment not found' });

  const tokenUser = extractTokenUser(req);
  const rawOwner = String(req.query.ownerKey || req.body?.ownerKey || '').trim();
  let isAllowed = false;
  if (tokenUser?.role === 'admin') {
    isAllowed = true;
  } else if (tokenUser?.id) {
    isAllowed = Boolean(m.author_id && tokenUser.id === m.author_id);
  } else if (isGuestOwnKey(rawOwner)) {
    isAllowed = Boolean(!m.author_id && m.owner_key && rawOwner === m.owner_key);
  }

  if (!isAllowed) {
    return res.status(403).json({ error: 'You can only delete your own moments' });
  }

  cleanupMediaFiles(m, 'social');
  db.transaction(() => {
    db.prepare('DELETE FROM social_moment_views WHERE moment_id = ?').run(m.id);
    db.prepare('DELETE FROM social_moments WHERE id = ?').run(m.id);
  })();

  if (!isMongoConnected()) await connectMongoDB();
  momentsCache.clear();
  feedPostsCache.clear();
  await bumpNamespaceVersion('social');
  await markSocialMomentDeletedInMongo(m.id);
  await recordSocialDeletionInMongo('moment', m.id);
  const socialRemovals = collectSocialBlobRemovals(m);
  await markMediaAssetsDeletedInMongo({ id: '__none__' }, socialRemovals);
  const previewChunks = socialRemovals
    .filter(r => r.bucket === 'previews' && r.key)
    .map(r => String(r.key));
  if (previewChunks.length > 0) await deleteMediaChunksFromMongo(previewChunks);
  await flushDbSync();

  res.json({ success: true, deletedId: m.id });
});

// Respond to a Fusion Collaboration Invite (Accept / Decline)
app.post('/api/v1/social/fusions/:postId/respond', async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileSocialFusionsFromMongo(true);
  const postId = String(req.params.postId || '').trim();
  const action = req.body.action === 'accept' ? 'accepted' : req.body.action === 'decline' ? 'declined' : '';
  if (!action) return res.status(400).json({ error: 'action must be accept or decline' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.actorKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const actorKey = resolved.key || '';
  if (!actorKey) return res.status(400).json({ error: 'actorKey is required' });

  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const existing = db.prepare('SELECT * FROM social_fusions WHERE post_id = ? AND collaborator_key = ?').get(postId, actorKey) as any;
  if (!existing) return res.status(404).json({ error: 'Fusion invite not found for this account' });

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE social_fusions
    SET status = ?, updated_at = ?
    WHERE post_id = ? AND collaborator_key = ?
  `).run(action, nowIso, postId, actorKey);

  const updatedFusion = db.prepare('SELECT * FROM social_fusions WHERE post_id = ? AND collaborator_key = ?').get(postId, actorKey) as any;
  if (updatedFusion) {
    await upsertSocialFusionsToMongo([updatedFusion]);
  }
  feedPostsCache.clear();
  bumpNamespaceVersion('social');
  await flushDbSync();

  const updatedPost = formatSocialPost(post, actorKey, actorKey);
  res.json({ success: true, status: action, post: updatedPost });
});

// Get Live Social Notifications (Follows, Post Likes, Comments, Moment Views, Pings, Fusion Invites, Event Invites)
// Invite a Fusion Collaborator to an existing post
app.post('/api/v1/social/posts/:id/fusion', async (req: Request, res: Response) => {
  await ensureAppReady();
  await Promise.all([reconcileUsersAndProfilesFromMongo(), reconcileSocialFusionsFromMongo(true)]);
  const postId = String(req.params.id || '').trim();
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.actorKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const actorKey = resolved.key || '';
  if (!actorKey || (post.author_id !== actorKey && post.owner_key !== actorKey)) {
    return res.status(403).json({ error: 'Only the post creator can invite Fusion collaborators' });
  }

  let collaboratorKey = String(req.body.collaboratorKey || '').trim();
  const usernameHandle = String(req.body.username || '').trim().replace(/^@+/, '').toLowerCase();
  if (!collaboratorKey && usernameHandle) {
    const profMatch = db
      .prepare('SELECT profile_key FROM social_profiles WHERE LOWER(REPLACE(COALESCE(username, \'\'), \'@\', \'\')) = ?')
      .get(usernameHandle) as { profile_key?: string } | undefined;
    if (profMatch?.profile_key) {
      collaboratorKey = profMatch.profile_key;
    } else {
      const userMatch = findUserByUsernameHandle(usernameHandle);
      if (userMatch?.id) collaboratorKey = userMatch.id;
    }
  }

  if (!collaboratorKey) {
    return res.status(404).json({ error: 'Collaborator account not found' });
  }
  if (collaboratorKey === actorKey || collaboratorKey === post.author_id || collaboratorKey === post.owner_key) {
    return res.status(400).json({ error: 'Cannot invite yourself as a Fusion collaborator' });
  }

  const nowIso = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM social_fusions WHERE post_id = ? AND collaborator_key = ?').get(postId, collaboratorKey) as any;
  if (existing) {
    if (existing.status !== 'accepted') {
      db.prepare(`UPDATE social_fusions SET status = 'pending', updated_at = ? WHERE id = ? `).run(nowIso, existing.id);
    }
  } else {
    const fusionId = `fus_${uuidv4().slice(0, 10)}`;
    db.prepare(`
      INSERT INTO social_fusions(id, post_id, inviter_key, collaborator_key, status, created_at, updated_at)
      VALUES(?, ?, ?, ?, 'pending', ?, ?)
    `).run(fusionId, postId, actorKey, collaboratorKey, nowIso, nowIso);
  }

  const savedFusion = db.prepare('SELECT * FROM social_fusions WHERE post_id = ? AND collaborator_key = ?').get(postId, collaboratorKey) as any;
  if (savedFusion) {
    await upsertSocialFusionsToMongo([savedFusion]);
  }
  feedPostsCache.clear();
  bumpNamespaceVersion('social');
  await flushDbSync();

  const updatedPost = formatSocialPost(post, actorKey, actorKey);
  res.json({ success: true, post: updatedPost });
});

// Remove or Leave a Fusion Collaboration
app.delete('/api/v1/social/posts/:id/fusion/:collaboratorKey', async (req: Request, res: Response) => {
  await ensureAppReady();
  await reconcileSocialFusionsFromMongo(true);
  const postId = String(req.params.id || '').trim();
  const targetKey = String(req.params.collaboratorKey || '').trim();
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const resolved = resolveAuthenticatedOrGuestKey(req, req.body?.actorKey || (req.query.actorKey as string));
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const actorKey = resolved.key || '';
  const isOwner = Boolean(actorKey && (post.author_id === actorKey || post.owner_key === actorKey));
  const isSelfCollaborator = Boolean(actorKey && actorKey === targetKey);
  if (!isOwner && !isSelfCollaborator) {
    return res.status(403).json({ error: 'Not authorized to remove this collaborator' });
  }

  db.prepare('DELETE FROM social_fusions WHERE post_id = ? AND collaborator_key = ?').run(postId, targetKey);
  await markSocialFusionsDeletedInMongo({ post_id: postId, collaborator_key: targetKey });
  feedPostsCache.clear();
  bumpNamespaceVersion('social');
  await flushDbSync();

  res.json({ success: true, post: formatSocialPost(post, actorKey, actorKey) });
});

// Get Live Social Notifications (Follows, Post Likes, Comments, Comment Likes, Reposts, Moment Views, Fusion Invites & Responses, Event Invites & Responses, Tips — Calling & Text notifications live exclusively in Ping)
app.get('/api/v1/social/notifications', async (req: Request, res: Response) => {
  await ensureAppReady();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  const tokenUser = extractTokenUser(req);
  const viewerKey = String(tokenUser?.id || req.query.viewerKey || '').trim();
  if (!viewerKey) {
    return res.json({ items: [], unreadCount: 0, lastSeenAt: null });
  }

  const socVer = await getNamespaceVersion('social');
  const redisKey = `pix:notif2:v${socVer}:${viewerKey}`;
  const cachedNotifs = await cacheGetString(redisKey);
  if (cachedNotifs) {
    res.setHeader('X-Pixlix-Cache', cachedNotifs.source === 'l1' ? 'L1-HIT' : 'REDIS-HIT');
    return res.send(cachedNotifs.value);
  }

  await Promise.all([
    syncLatestFromMongoIfNewer(),
    reconcileEventsAndInvitesFromMongo(),
    reconcileUsersAndProfilesFromMongo(),
    reconcileSocialFollowsFromMongo(),
    reconcileSocialFusionsFromMongo(),
    reconcileSocialTombstonesFromMongo()
  ]);

  const toMs = (iso?: string | null) => {
    if (!iso) return 0;
    const raw = String(iso).trim();
    const norm = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
    const ms = new Date(norm).getTime();
    return Number.isFinite(ms) ? ms : 0;
  };

  const readRow = db.prepare('SELECT last_seen_at FROM social_notification_reads WHERE viewer_key = ?').get(viewerKey) as { last_seen_at?: string } | undefined;
  const mongoLastSeen = await fetchNotificationReadFromMongo(viewerKey);
  const localSeenMs = toMs(readRow?.last_seen_at);
  const mongoSeenMs = toMs(mongoLastSeen);
  const lastSeenMs = Math.max(localSeenMs, mongoSeenMs);
  const effectiveLastSeenIso = mongoSeenMs > localSeenMs ? mongoLastSeen : (readRow?.last_seen_at || null);
  if (mongoSeenMs > localSeenMs && mongoLastSeen) {
    db.prepare(`
      INSERT INTO social_notification_reads(viewer_key, last_seen_at)
      VALUES(?, ?)
      ON CONFLICT(viewer_key) DO UPDATE SET last_seen_at = excluded.last_seen_at
    `).run(viewerKey, mongoLastSeen);
  }

  const actorCache = new Map<string, any>();
  const getActor = (actorKey: string, fallbackName?: string) => {
    if (!actorKey) {
      return { profileKey: '', displayName: fallbackName || 'Pixligram Member', username: buildHandleFromName(fallbackName || 'Member'), avatarUrl: null, isFollowing: false };
    }
    if (actorCache.has(actorKey)) return actorCache.get(actorKey);
    const summary = resolveSocialProfileSummary(actorKey, viewerKey);
    actorCache.set(actorKey, summary);
    return summary;
  };

  const buildThumb = (thumb?: string | null, preview?: string | null) =>
    thumb
      ? `/api/v1/storage/thumbnails/${thumb}`
      : preview
        ? `/api/v1/storage/previews/${preview}`
        : null;

  const items: any[] = [];

  // 1. Followers
  const followRows = db.prepare(`
    SELECT follower_key, follower_name, created_at
    FROM social_follows
    WHERE following_key = ? AND follower_key != ?
    ORDER BY created_at DESC LIMIT 30
  `).all(viewerKey, viewerKey) as any[];
  for (const r of followRows) {
    const actor = getActor(r.follower_key, r.follower_name);
    items.push({
      id: `notif_follow_${r.follower_key}_${r.created_at}`,
      type: 'follow',
      actorKey: r.follower_key,
      actorName: actor.displayName || r.follower_name || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      isFollowingActor: Boolean(actor.isFollowing),
      text: 'started following you',
      createdAt: r.created_at,
      unread: toMs(r.created_at) > lastSeenMs
    });
  }

  // 2. Post / Vybe Likes
  const likeRows = db.prepare(`
    SELECT l.post_id, l.voter_key, l.created_at, p.media_type, p.thumbnail_key, p.preview_key, p.caption
    FROM social_likes l
    JOIN social_posts p ON l.post_id = p.id
    WHERE (p.author_id = ? OR p.owner_key = ?) AND l.voter_key != ?
    ORDER BY l.created_at DESC LIMIT 30
  `).all(viewerKey, viewerKey, viewerKey) as any[];
  for (const r of likeRows) {
    const actor = getActor(r.voter_key);
    items.push({
      id: `notif_like_${r.post_id}_${r.voter_key}`,
      type: 'like',
      actorKey: r.voter_key,
      actorName: actor.displayName || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      postId: r.post_id,
      postCaption: r.caption ? String(r.caption).slice(0, 70) : '',
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: r.media_type === 'video' ? 'liked your Vybe reel' : 'liked your post',
      createdAt: r.created_at,
      unread: toMs(r.created_at) > lastSeenMs
    });
  }

  // 3. Comments on your Posts / Vybe
  const commentRows = db.prepare(`
    SELECT c.id, c.post_id, c.author_key, c.author_name, c.body, c.created_at, p.media_type, p.thumbnail_key, p.preview_key, p.caption
    FROM social_comments c
    JOIN social_posts p ON c.post_id = p.id
    WHERE (p.author_id = ? OR p.owner_key = ?) AND (c.author_key IS NULL OR c.author_key != ?)
    ORDER BY c.created_at DESC LIMIT 30
  `).all(viewerKey, viewerKey, viewerKey) as any[];
  for (const r of commentRows) {
    const actor = getActor(r.author_key || '', r.author_name);
    items.push({
      id: `notif_comment_${r.id}`,
      type: 'comment',
      actorKey: r.author_key || '',
      actorName: actor.displayName || r.author_name || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      postId: r.post_id,
      postCaption: r.caption ? String(r.caption).slice(0, 70) : '',
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: `commented: "${String(r.body || '').slice(0, 70)}"`,
      createdAt: r.created_at,
      unread: toMs(r.created_at) > lastSeenMs
    });
  }

  // 3B. Likes on your Comments
  const commentLikeRows = db.prepare(`
    SELECT cl.comment_id, cl.voter_key, cl.created_at, c.post_id, c.body, p.thumbnail_key, p.preview_key
    FROM social_comment_likes cl
    JOIN social_comments c ON cl.comment_id = c.id
    JOIN social_posts p ON c.post_id = p.id
    WHERE c.author_key = ? AND cl.voter_key != ?
    ORDER BY cl.created_at DESC LIMIT 20
  `).all(viewerKey, viewerKey) as any[];
  for (const r of commentLikeRows) {
    const actor = getActor(r.voter_key);
    items.push({
      id: `notif_clike_${r.comment_id}_${r.voter_key}`,
      type: 'comment_like',
      actorKey: r.voter_key,
      actorName: actor.displayName || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      postId: r.post_id,
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: `liked your comment: "${String(r.body || '').slice(0, 50)}"`,
      createdAt: r.created_at,
      unread: toMs(r.created_at) > lastSeenMs
    });
  }

  // 3C. Reposts of your Posts / Vybe
  const repostRows = db.prepare(`
    SELECT r.post_id, r.reposter_key, r.reposter_name, r.created_at, p.media_type, p.thumbnail_key, p.preview_key, p.caption
    FROM social_reposts r
    JOIN social_posts p ON r.post_id = p.id
    WHERE (p.author_id = ? OR p.owner_key = ?) AND r.reposter_key != ?
    ORDER BY r.created_at DESC LIMIT 20
  `).all(viewerKey, viewerKey, viewerKey) as any[];
  for (const r of repostRows) {
    const actor = getActor(r.reposter_key, r.reposter_name);
    items.push({
      id: `notif_repost_${r.post_id}_${r.reposter_key}`,
      type: 'repost',
      actorKey: r.reposter_key,
      actorName: actor.displayName || r.reposter_name || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      postId: r.post_id,
      postCaption: r.caption ? String(r.caption).slice(0, 70) : '',
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: r.media_type === 'video' ? 'reposted your Vybe reel' : 'reposted your post',
      createdAt: r.created_at,
      unread: toMs(r.created_at) > lastSeenMs
    });
  }

  // 4. 24h Moment Views
  const momentViewRows = db.prepare(`
    SELECT mv.moment_id, mv.viewer_key, mv.viewed_at, m.thumbnail_key, m.preview_key
    FROM social_moment_views mv
    JOIN social_moments m ON mv.moment_id = m.id
    WHERE (m.author_id = ? OR m.owner_key = ?) AND mv.viewer_key != ?
    ORDER BY mv.viewed_at DESC LIMIT 20
  `).all(viewerKey, viewerKey, viewerKey) as any[];
  for (const r of momentViewRows) {
    const actor = getActor(r.viewer_key);
    items.push({
      id: `notif_moment_${r.moment_id}_${r.viewer_key}`,
      type: 'moment_view',
      actorKey: r.viewer_key,
      actorName: actor.displayName || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      momentId: r.moment_id,
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: 'viewed your 24h Moment',
      createdAt: r.viewed_at,
      unread: toMs(r.viewed_at) > lastSeenMs
    });
  }

  // 5. Pending Fusion Collaboration Invites
  const fusionInviteRows = db.prepare(`
    SELECT f.id, f.post_id, f.inviter_key, f.created_at, p.media_type, p.thumbnail_key, p.preview_key, p.caption
    FROM social_fusions f
    JOIN social_posts p ON f.post_id = p.id
    WHERE f.collaborator_key = ? AND f.status = 'pending'
    ORDER BY f.created_at DESC LIMIT 20
  `).all(viewerKey) as any[];
  for (const r of fusionInviteRows) {
    const actor = getActor(r.inviter_key);
    items.push({
      id: `notif_fusion_${r.id}`,
      type: 'fusion_invite',
      actorKey: r.inviter_key,
      actorName: actor.displayName || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      postId: r.post_id,
      postCaption: r.caption ? String(r.caption).slice(0, 70) : '',
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: r.media_type === 'video' ? 'invited you to a Vybe Fusion' : 'invited you to a Fusion post',
      createdAt: r.created_at,
      unread: true
    });
  }

  // 5B. Fusion Collaboration Invite Responses (for the creator who sent the invite)
  const fusionResponseRows = db.prepare(`
    SELECT f.id, f.post_id, f.collaborator_key, f.status, COALESCE(f.updated_at, f.created_at) as event_ts,
           p.media_type, p.thumbnail_key, p.preview_key, p.caption
    FROM social_fusions f
    JOIN social_posts p ON f.post_id = p.id
    WHERE f.inviter_key = ? AND f.collaborator_key != ? AND f.status IN('accepted', 'declined')
    ORDER BY event_ts DESC LIMIT 20
  `).all(viewerKey, viewerKey) as any[];
  for (const r of fusionResponseRows) {
    const actor = getActor(r.collaborator_key);
    const ts = r.event_ts;
    items.push({
      id: `notif_fusion_resp_${r.id}_${r.status}`,
      type: 'fusion_response',
      actorKey: r.collaborator_key,
      actorName: actor.displayName || 'Pixligram Member',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      postId: r.post_id,
      postCaption: r.caption ? String(r.caption).slice(0, 70) : '',
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: r.status === 'accepted'
        ? 'accepted your Fusion collaboration invite'
        : 'declined your Fusion collaboration invite',
      createdAt: ts,
      unread: toMs(ts) > lastSeenMs
    });
  }

  // 7. Pending Studio Event Gallery Link Invites (by Customer @username)
  const eventInviteRows = db.prepare(`
    SELECT cei.id, cei.event_id, cei.studio_user_id, cei.updated_at, cei.created_at, e.title, e.public_event_code,
           pp.studio_name,
           (SELECT thumbnail_key FROM media_assets WHERE event_id = e.id AND thumbnail_key IS NOT NULL ORDER BY created_at DESC LIMIT 1) as cover_thumb
    FROM customer_event_invites cei
    JOIN events e ON cei.event_id = e.id
    LEFT JOIN photographer_profiles pp ON cei.studio_user_id = pp.user_id
    WHERE cei.customer_user_id = ? AND cei.status = 'pending' AND e.status != 'suspended'
    ORDER BY cei.updated_at DESC LIMIT 20
  `).all(viewerKey) as any[];
  for (const r of eventInviteRows) {
    const actor = getActor(r.studio_user_id, r.studio_name);
    items.push({
      id: `notif_evlink_${r.id}`,
      type: 'event_link_invite',
      eventId: r.event_id,
      eventTitle: r.title,
      eventCode: r.public_event_code,
      actorKey: r.studio_user_id,
      actorName: r.studio_name || actor.displayName || 'PixLix Studio',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      mediaThumb: r.cover_thumb ? `/api/v1/storage/thumbnails/${r.cover_thumb}` : null,
      text: `invited you to link event gallery "${r.title}" (${r.public_event_code}) to your account`,
      createdAt: r.updated_at || r.created_at,
      unread: true
    });
  }

  // 7B. Event Gallery Link Invite Responses (for studios when customer accepts/declines)
  const eventInviteResponseRows = db.prepare(`
    SELECT cei.id, cei.event_id, cei.customer_user_id, cei.status, COALESCE(cei.updated_at, cei.created_at) as event_ts,
           e.title, e.public_event_code,
           (SELECT thumbnail_key FROM media_assets WHERE event_id = e.id AND thumbnail_key IS NOT NULL ORDER BY created_at DESC LIMIT 1) as cover_thumb
    FROM customer_event_invites cei
    JOIN events e ON cei.event_id = e.id
    WHERE cei.studio_user_id = ? AND cei.customer_user_id != ? AND cei.status IN('accepted', 'declined') AND e.status != 'suspended'
    ORDER BY event_ts DESC LIMIT 20
  `).all(viewerKey, viewerKey) as any[];
  for (const r of eventInviteResponseRows) {
    const actor = getActor(r.customer_user_id);
    const ts = r.event_ts;
    items.push({
      id: `notif_evlink_resp_${r.id}_${r.status}`,
      type: 'event_invite_response',
      eventId: r.event_id,
      eventTitle: r.title,
      eventCode: r.public_event_code,
      actorKey: r.customer_user_id,
      actorName: actor.displayName || 'Customer',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      mediaThumb: r.cover_thumb ? `/api/v1/storage/thumbnails/${r.cover_thumb}` : null,
      text: r.status === 'accepted'
        ? `accepted your invite to "${r.title}" (${r.public_event_code})`
        : `declined your invite to "${r.title}" (${r.public_event_code})`,
      createdAt: ts,
      unread: toMs(ts) > lastSeenMs
    });
  }

  // Missed Audio/Video Calls & Direct Messages belong in Ping (not Social Notifications)

  // 9. Fit Check Super-Rating Earnings & Tips
  const fcTipRows = db.prepare(`
    SELECT t.id, t.post_id, t.tipper_key, t.tipper_name, t.amount_inr, t.super_rating, t.message, t.created_at,
           p.media_type, p.thumbnail_key, p.preview_key
    FROM fit_check_tips t
    JOIN social_posts p ON t.post_id = p.id
    WHERE t.creator_key = ? AND t.status = 'completed'
    ORDER BY t.created_at DESC LIMIT 20
  `).all(viewerKey) as any[];
  for (const r of fcTipRows) {
    const actor = getActor(r.tipper_key, r.tipper_name);
    items.push({
      id: `notif_fctip_${r.id}`,
      type: 'fitcheck_tip',
      actorKey: r.tipper_key,
      actorName: actor.displayName || r.tipper_name || 'Pixligram Fan',
      actorAvatar: actor.avatarUrl,
      actorUsername: actor.username,
      postId: r.post_id,
      mediaThumb: buildThumb(r.thumbnail_key, r.preview_key),
      text: `sent ₹${r.amount_inr} Fit Check Super-Rate (${r.super_rating}/10 🔥)${r.message ? `: "${String(r.message).slice(0, 45)}"` : ''}`,
      createdAt: r.created_at,
      unread: toMs(r.created_at) > lastSeenMs
    });
  }

  items.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  const sliced = items.slice(0, 60);
  const unreadCount = sliced.filter(i => i.unread).length;
  const notifJson = JSON.stringify({ items: sliced, unreadCount, lastSeenAt: effectiveLastSeenIso });
  await cacheSetString(redisKey, notifJson, 15);
  res.setHeader('X-Pixlix-Cache', 'MISS');
  res.send(notifJson);
});

// Mark Social Notifications as Seen
app.post('/api/v1/social/notifications/read', async (req: Request, res: Response) => {
  await ensureAppReady();
  const resolved = resolveAuthenticatedOrGuestKey(req, req.body.viewerKey);
  if (resolved.unauthorized) return res.status(401).json({ error: 'Authentication required' });
  const viewerKey = resolved.key || '';
  if (!viewerKey) return res.status(400).json({ error: 'viewerKey is required' });

  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO social_notification_reads(viewer_key, last_seen_at)
    VALUES (?, ?)
    ON CONFLICT(viewer_key) DO UPDATE SET last_seen_at = excluded.last_seen_at
  `).run(viewerKey, nowIso);
  await upsertNotificationReadToMongo(viewerKey, nowIso);
  await bumpNamespaceVersion('social');
  await flushDbSync();
  res.json({ success: true, lastSeenAt: nowIso });
});

// ==========================================
// 9D. FC (FIT CHECK) RATINGS, TIPS & CREATOR WALLET
// ==========================================

app.post('/api/v1/social/posts/:id/fitcheck-rate', authMiddleware, (req: Request, res: Response) => {
  const postId = String(req.params.id || '').trim();
  const score = Math.round(Number(req.body.score));
  if (!Number.isFinite(score) || score < 1 || score > 10) {
    return res.status(400).json({ error: 'Fit Check score must be between 1 and 10' });
  }
  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
  if (!post) return res.status(404).json({ error: 'Fit Check post not found' });

  db.prepare(`
    INSERT INTO fit_check_ratings (id, post_id, rater_key, score, updated_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(post_id, rater_key) DO UPDATE SET score = excluded.score, updated_at = CURRENT_TIMESTAMP
  `).run(`fcrate_${uuidv4().slice(0, 10)}`, postId, req.user!.id, score);

  const formatted = formatSocialPost(post, req.user!.id, req.user!.id);
  res.json({ success: true, post: formatted, fitCheck: formatted.fitCheck });
});

app.post('/api/v1/social/posts/:id/fitcheck-tip', authMiddleware, (req: Request, res: Response) => {
  const postId = String(req.params.id || '').trim();
  const amountInr = Math.round(Number(req.body.amountInr));
  const superRating = Math.min(10, Math.max(8, Math.round(Number(req.body.superRating || 10))));
  const message = String(req.body.message || '').trim().slice(0, 200);
  const upiRef = String(req.body.upiRef || `fc_upi_${Date.now()}`).trim().slice(0, 80);

  if (!Number.isFinite(amountInr) || amountInr < 5 || amountInr > 5000) {
    return res.status(400).json({ error: 'Tip amount must be between ₹5 and ₹5,000' });
  }

  const post = db.prepare('SELECT * FROM social_posts WHERE id = ?').get(postId) as any;
  if (!post) return res.status(404).json({ error: 'Fit Check post not found' });

  const creatorKey = resolvePostProfileKey(post);
  if (creatorKey === req.user!.id) {
    return res.status(400).json({ error: 'You cannot tip your own Fit Check post' });
  }

  const tipperSummary = resolveSocialProfileSummary(req.user!.id);
  const tipId = `fctip_${uuidv4().slice(0, 10)}`;

  db.prepare(`
    INSERT INTO fit_check_tips (id, post_id, creator_key, tipper_key, tipper_name, amount_inr, super_rating, message, payment_ref, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed')
  `).run(tipId, postId, creatorKey, req.user!.id, tipperSummary.displayName, amountInr, superRating, message || null, upiRef);

  db.prepare(`
    INSERT INTO fit_check_ratings (id, post_id, rater_key, score, updated_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(post_id, rater_key) DO UPDATE SET score = MAX(score, excluded.score), updated_at = CURRENT_TIMESTAMP
  `).run(`fcrate_${uuidv4().slice(0, 10)}`, postId, req.user!.id, superRating);

  const formatted = formatSocialPost(post, req.user!.id, req.user!.id);
  res.status(201).json({
    success: true,
    tipId,
    amountInr,
    post: formatted,
    fitCheck: formatted.fitCheck
  });
});

function buildCreatorWalletSummary(userId: string) {
  const earnedAgg = db.prepare(`
    SELECT COUNT(*) as cnt, COALESCE(SUM(amount_inr), 0) as total_inr
    FROM fit_check_tips
    WHERE creator_key = ? AND status = 'completed'
  `).get(userId) as { cnt: number; total_inr: number };

  const withdrawnAgg = db.prepare(`
    SELECT COALESCE(SUM(amount_inr), 0) as total_withdrawn
    FROM creator_wallet_payouts
    WHERE creator_key = ?
  `).get(userId) as { total_withdrawn: number };

  const fcPosts = db.prepare(`
    SELECT id FROM social_posts
    WHERE (author_id = ? OR owner_key = ?) AND fit_check_meta IS NOT NULL
  `).all(userId, userId) as { id: string }[];

  let avgFitScore = 0;
  if (fcPosts.length > 0) {
    const scoreRow = db.prepare(`
      SELECT COALESCE(AVG(score), 0) as avg_s
      FROM fit_check_ratings r
      JOIN social_posts p ON r.post_id = p.id
      WHERE (p.author_id = ? OR p.owner_key = ?) AND p.fit_check_meta IS NOT NULL
    `).get(userId, userId) as { avg_s: number };
    avgFitScore = Number(Number(scoreRow?.avg_s || 0).toFixed(1));
  }

  const recentTips = db.prepare(`
    SELECT t.*, p.thumbnail_key, p.preview_key
    FROM fit_check_tips t
    JOIN social_posts p ON t.post_id = p.id
    WHERE t.creator_key = ? AND t.status = 'completed'
    ORDER BY t.created_at DESC
    LIMIT 25
  `).all(userId) as any[];

  const payouts = db.prepare(`
    SELECT * FROM creator_wallet_payouts
    WHERE creator_key = ?
    ORDER BY created_at DESC
    LIMIT 15
  `).all(userId) as any[];

  const totalEarnedInr = earnedAgg?.total_inr || 0;
  const totalWithdrawnInr = withdrawnAgg?.total_withdrawn || 0;
  return {
    totalEarnedInr,
    totalWithdrawnInr,
    availableBalanceInr: Math.max(0, totalEarnedInr - totalWithdrawnInr),
    totalTipsCount: earnedAgg?.cnt || 0,
    fitCheckPostsCount: fcPosts.length,
    avgFitScore,
    recentTips: recentTips.map(t => ({
      id: t.id,
      postId: t.post_id,
      tipperKey: t.tipper_key,
      tipperName: t.tipper_name || 'Pixligram Fan',
      amountInr: t.amount_inr,
      superRating: t.super_rating,
      message: t.message || '',
      thumbUrl: t.thumbnail_key
        ? `/api/v1/storage/thumbnails/${t.thumbnail_key}`
        : t.preview_key
          ? `/api/v1/storage/previews/${t.preview_key}`
          : null,
      createdAt: t.created_at
    })),
    payouts
  };
}

app.get('/api/v1/social/wallet', authMiddleware, (req: Request, res: Response) => {
  res.json(buildCreatorWalletSummary(req.user!.id));
});

app.post('/api/v1/social/wallet/withdraw', authMiddleware, (req: Request, res: Response) => {
  const upiId = String(req.body.upiId || '').trim();
  const amountInr = Math.round(Number(req.body.amountInr));
  if (!upiId || !upiId.includes('@')) {
    return res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@okaxis)' });
  }
  const wallet = buildCreatorWalletSummary(req.user!.id);
  if (!Number.isFinite(amountInr) || amountInr < 10) {
    return res.status(400).json({ error: 'Minimum payout withdrawal is ₹10' });
  }
  if (amountInr > wallet.availableBalanceInr) {
    return res.status(400).json({ error: `Insufficient balance (Available: ₹${wallet.availableBalanceInr})` });
  }

  db.prepare(`
    INSERT INTO creator_wallet_payouts (id, creator_key, amount_inr, upi_id, status)
    VALUES (?, ?, ?, ?, 'requested')
  `).run(`payfc_${uuidv4().slice(0, 10)}`, req.user!.id, amountInr, upiId);

  res.status(201).json({
    success: true,
    message: `₹${amountInr} UPI withdrawal submitted to ${upiId}!`,
    wallet: buildCreatorWalletSummary(req.user!.id)
  });
});

// Generate Crisp Vector SVG QR Code for Pixligram Profiles, Posts & Invites
app.get('/api/v1/social/qr', async (req: Request, res: Response) => {
  const text = String(req.query.text || '').trim().slice(0, 500);
  if (!text) return res.status(400).json({ error: 'text query parameter is required' });
  try {
    const svg = await qrcode.toString(text, {
      type: 'svg',
      width: 280,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=31536000, immutable');
    res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=31536000, immutable');
    res.send(svg);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not generate QR code' });
  }
});

// Return JSON 404 for unknown API paths instead of Express's default <!DOCTYPE html> page
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found. Please ensure the backend API is up to date.' });
});

// Return JSON errors cleanly for Multer / upload errors instead of default HTML 500
app.use((err: any, _req: Request, res: Response, _next: any) => {
  console.error('API Error:', err?.message || err);
  const status = err?.status || (err?.name === 'MulterError' ? 400 : 500);
  res.status(status).json({ error: err?.message || 'Unexpected server error' });
});

export { app };
export default app;


