import mongoose, { Schema } from 'mongoose';
import dns from 'dns';
import dotenv from 'dotenv';

dotenv.config();

// Ensure SRV records resolve cleanly on Windows environments
if (process.platform === 'win32') {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  } catch (e) {
    // Ignore if not permitted
  }
}

// 1. SCHEMAS & MODELS
const UserSchema = new Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true, index: true },
  mobile: { type: String },
  password_hash: { type: String, required: true },
  role: { type: String, required: true, enum: ['admin', 'photographer', 'uploader', 'customer'] },
  status: { type: String, default: 'active' },
  created_at: { type: Schema.Types.Mixed, default: () => new Date().toISOString() }
});

const PhotographerProfileSchema = new Schema({
  user_id: { type: String, required: true, unique: true },
  studio_name: { type: String, required: true },
  verification_status: { type: String, default: 'verified' },
  business_details: { type: String }
});

const PackageSchema = new Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  storage_quota_gb: { type: Number, required: true },
  file_limit: { type: Number, required: true },
  retention_days: { type: Number, required: true },
  active: { type: Number, default: 1 }
});

const EventSchema = new Schema({
  id: { type: String, required: true, unique: true },
  public_event_code: { type: String, required: true, unique: true },
  photographer_id: { type: String, required: true, index: true },
  customer_user_id: { type: String, index: true },
  title: { type: String, required: true },
  event_date: { type: String, required: true },
  type: { type: String, required: true },
  venue: { type: String },
  status: { type: String, default: 'draft' },
  package_id: { type: String },
  customer_password_hash: { type: String },
  custom_password_set: { type: Number, default: 0 },
  cover_thumbnail_key: { type: String },
  retention_until: { type: Schema.Types.Mixed },
  deleted: { type: Boolean, default: false, index: true },
  created_at: { type: Schema.Types.Mixed, default: () => new Date().toISOString() }
});

const MediaAssetSchema = new Schema({
  id: { type: String, required: true, unique: true },
  event_id: { type: String, required: true, index: true },
  uploaded_by: { type: String, required: true },
  object_key: { type: String, required: true },
  original_filename: { type: String, required: true },
  type: { type: String, required: true },
  mime_type: { type: String, required: true },
  size: { type: Number, required: true },
  width: { type: Number },
  height: { type: Number },
  duration: { type: Number, default: 0 },
  folder_name: { type: String, default: 'All' },
  thumbnail_key: { type: String },
  preview_key: { type: String },
  stream_preview_key: { type: String },
  processing_status: { type: String, default: 'ready' },
  download_price: { type: Number, default: 3.0 },
  face_descriptors: { type: String },
  deleted: { type: Boolean, default: false },
  created_at: { type: String }
});

const GuestShareSchema = new Schema({
  id: { type: String, required: true, unique: true },
  event_id: { type: String, required: true, index: true },
  token: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  can_view_photos: { type: Number, default: 1 },
  can_view_videos: { type: Number, default: 1 },
  can_download: { type: Number, default: 1 },
  expires_at: { type: String },
  revoked_at: { type: String },
  created_by: { type: String, required: true },
  deleted: { type: Boolean, default: false },
  created_at: { type: String }
});

const SocialTombstoneSchema = new Schema({
  _id: { type: String, required: true },
  kind: { type: String, required: true, enum: ['post', 'moment'], index: true },
  targetId: { type: String, required: true },
  deletedAt: { type: Date, default: Date.now }
});

const OrderSchema = new Schema({
  id: { type: String, required: true, unique: true },
  buyer_id: { type: String },
  event_id: { type: String, required: true },
  order_type: { type: String, required: true },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'INR' },
  status: { type: String, default: 'pending' },
  gateway: { type: String, default: 'razorpay_mock' },
  gateway_reference: { type: String },
  items: { type: [Schema.Types.Mixed], default: [] },
  created_at: { type: Date, default: Date.now }
});

const DownloadEntitlementSchema = new Schema({
  id: { type: String, required: true, unique: true },
  order_item_id: { type: String, required: true },
  media_asset_id: { type: String, required: true },
  token: { type: String, required: true, unique: true },
  download_count: { type: Number, default: 0 },
  expires_at: { type: Date, required: true },
  created_at: { type: Date, default: Date.now }
});

const AuditLogSchema = new Schema({
  id: { type: String, required: true, unique: true },
  actor_id: { type: String },
  action: { type: String, required: true },
  target_type: { type: String, required: true },
  target_id: { type: String, required: true },
  reason: { type: String },
  timestamp: { type: Date, default: Date.now }
});

const SqliteSnapshotSchema = new Schema({
  _id: { type: String, required: true },
  data: { type: Buffer, required: true },
  sizeBytes: { type: Number, required: true },
  updatedAt: { type: Date, default: Date.now }
});

const MediaBlobSchema = new Schema({
  _id: { type: String, required: true },
  scope: { type: String, required: true },
  bucket: { type: String, required: true },
  key: { type: String, required: true },
  contentType: { type: String, default: 'application/octet-stream' },
  data: { type: Buffer, required: true },
  updatedAt: { type: Date, default: Date.now }
});

const MediaChunkSchema = new Schema({
  _id: { type: String, required: true },
  scope: { type: String, required: true, default: 'events' },
  key: { type: String, required: true, index: true },
  chunkIndex: { type: Number, required: true },
  totalChunks: { type: Number, required: true },
  chunkSize: { type: Number, required: true },
  totalSize: { type: Number, required: true },
  contentType: { type: String, default: 'video/mp4' },
  data: { type: Buffer, required: true },
  updatedAt: { type: Date, default: Date.now }
});

const AppSettingSchema = new Schema({
  _id: { type: String, required: true },
  key: { type: String, required: true },
  value: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now }
});

const SocialPostSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  author_id: { type: String, default: null },
  owner_key: { type: String, default: null },
  author_name: { type: String, required: true },
  author_role: { type: String, default: 'member' },
  location: { type: String, default: null },
  event_tag: { type: String, default: null },
  caption: { type: String, default: null },
  fit_check_meta: { type: String, default: null },
  media_type: { type: String, required: true },
  object_key: { type: String, required: true },
  thumbnail_key: { type: String, default: null },
  preview_key: { type: String, default: null },
  stream_preview_key: { type: String, default: null },
  media_items: { type: String, default: null },
  audio_meta: { type: String, default: null },
  visual_meta: { type: String, default: null },
  mime_type: { type: String, default: 'image/jpeg' },
  size: { type: Number, default: 0 },
  width: { type: Number, default: 1080 },
  height: { type: Number, default: 1080 },
  duration: { type: Number, default: 0 },
  likes_count: { type: Number, default: 0 },
  created_at: { type: String, required: true },
  deleted: { type: Boolean, default: false, index: true }
});

const SocialMomentSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  author_id: { type: String, default: null },
  owner_key: { type: String, default: null },
  author_name: { type: String, required: true },
  author_role: { type: String, default: 'member' },
  caption: { type: String, default: null },
  story_meta: { type: String, default: null },
  media_type: { type: String, required: true },
  object_key: { type: String, required: true },
  thumbnail_key: { type: String, default: null },
  preview_key: { type: String, default: null },
  stream_preview_key: { type: String, default: null },
  mime_type: { type: String, default: 'image/jpeg' },
  size: { type: Number, default: 0 },
  duration: { type: Number, default: 0 },
  expires_at: { type: String, required: true, index: true },
  created_at: { type: String, required: true },
  deleted: { type: Boolean, default: false, index: true }
});

const SocialMessageSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  sender_key: { type: String, required: true, index: true },
  recipient_key: { type: String, required: true, index: true },
  sender_name: { type: String, required: true },
  recipient_name: { type: String, required: true },
  body: { type: String, default: '' },
  shared_post_id: { type: String, default: null },
  liked_by_recipient: { type: Number, default: 0 },
  chat_mode: { type: String, default: 'normal' },
  expires_at: { type: String, default: null },
  edited_at: { type: String, default: null },
  hidden_by_sender: { type: Number, default: 0 },
  hidden_by_recipient: { type: Number, default: 0 },
  attachment_meta: { type: String, default: null },
  location_meta: { type: String, default: null },
  read_at: { type: String, default: null },
  created_at: { type: String, required: true },
  deleted: { type: Boolean, default: false, index: true }
});

const SocialChatThreadSchema = new Schema({
  _id: { type: String, required: true },
  chat_mode: { type: String, default: 'normal' },
  updated_by: { type: String, default: '' },
  updated_at: { type: String, default: '' }
});

const SocialProfileSchema = new Schema({
  _id: { type: String, required: true },
  profile_key: { type: String, required: true, unique: true, index: true },
  display_name: { type: String, required: true },
  username: { type: String, required: true, index: true },
  role: { type: String, default: 'member' },
  bio: { type: String, default: null },
  location: { type: String, default: null },
  avatar_key: { type: String, default: null },
  post_order: { type: String, default: null },
  updated_at: { type: String, default: '' }
});

const SocialFollowSchema = new Schema({
  _id: { type: String, required: true },
  follower_key: { type: String, required: true, index: true },
  following_key: { type: String, required: true, index: true },
  follower_name: { type: String, default: 'PixLix Member' },
  following_name: { type: String, default: 'PixLix Member' },
  created_at: { type: String, default: '' },
  deleted: { type: Boolean, default: false, index: true }
});

const CustomerEventInviteSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  event_id: { type: String, required: true, index: true },
  studio_user_id: { type: String, required: true },
  customer_user_id: { type: String, required: true, index: true },
  customer_username: { type: String, required: true },
  status: { type: String, default: 'pending' },
  created_at: { type: String, default: '' },
  updated_at: { type: String, default: '' },
  deleted: { type: Boolean, default: false, index: true }
});

const CustomerEventLinkSchema = new Schema({
  _id: { type: String, required: true },
  customer_user_id: { type: String, required: true, index: true },
  event_id: { type: String, required: true, index: true },
  linked_at: { type: String, default: '' },
  deleted: { type: Boolean, default: false, index: true }
});

const SocialFusionSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  post_id: { type: String, required: true, index: true },
  inviter_key: { type: String, required: true },
  collaborator_key: { type: String, required: true, index: true },
  status: { type: String, default: 'pending' },
  created_at: { type: String, default: '' },
  updated_at: { type: String, default: '' },
  deleted: { type: Boolean, default: false, index: true }
});

const SocialNotificationReadSchema = new Schema({
  _id: { type: String, required: true },
  viewer_key: { type: String, required: true, unique: true },
  last_seen_at: { type: String, default: '' }
});

const PingCallSchema = new Schema({
  id: { type: String, required: true, unique: true, index: true },
  caller_key: { type: String, required: true, index: true },
  callee_key: { type: String, required: true, index: true },
  call_type: { type: String, default: 'audio' },
  status: { type: String, default: 'ringing', index: true },
  offer_sdp: { type: String, default: null },
  answer_sdp: { type: String, default: null },
  caller_ice: { type: [Schema.Types.Mixed], default: [] },
  callee_ice: { type: [Schema.Types.Mixed], default: [] },
  caller_name: { type: String, default: '' },
  callee_name: { type: String, default: '' },
  started_at: { type: String, default: '' },
  answered_at: { type: String, default: null },
  ended_at: { type: String, default: null },
  updated_at: { type: String, default: '' },
  updated_at_ms: { type: Number, default: () => Date.now(), index: true }
});

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const PhotographerProfileModel = mongoose.models.PhotographerProfile || mongoose.model('PhotographerProfile', PhotographerProfileSchema);
export const PackageModel = mongoose.models.Package || mongoose.model('Package', PackageSchema);
export const EventModel = mongoose.models.Event || mongoose.model('Event', EventSchema);
export const MediaAssetModel = mongoose.models.MediaAsset || mongoose.model('MediaAsset', MediaAssetSchema);
export const GuestShareModel = mongoose.models.GuestShare || mongoose.model('GuestShare', GuestShareSchema);
export const OrderModel = mongoose.models.Order || mongoose.model('Order', OrderSchema);
export const DownloadEntitlementModel = mongoose.models.DownloadEntitlement || mongoose.model('DownloadEntitlement', DownloadEntitlementSchema);
export const AuditLogModel = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);
export const SqliteSnapshotModel = mongoose.models.SqliteSnapshot || mongoose.model('SqliteSnapshot', SqliteSnapshotSchema, 'app_sqlite_snapshots');
export const MediaBlobModel = mongoose.models.MediaBlob || mongoose.model('MediaBlob', MediaBlobSchema, 'app_media_blobs');
export const MediaChunkModel = mongoose.models.MediaChunk || mongoose.model('MediaChunk', MediaChunkSchema, 'app_media_chunks');
export const SocialTombstoneModel = mongoose.models.SocialTombstone || mongoose.model('SocialTombstone', SocialTombstoneSchema, 'app_social_tombstones');
export const AppSettingModel = mongoose.models.AppSetting || mongoose.model('AppSetting', AppSettingSchema, 'app_settings');
export const SocialPostModel = mongoose.models.SocialPost || mongoose.model('SocialPost', SocialPostSchema, 'app_social_posts');
export const SocialMomentModel = mongoose.models.SocialMoment || mongoose.model('SocialMoment', SocialMomentSchema, 'app_social_moments');
export const SocialMessageModel = mongoose.models.SocialMessage || mongoose.model('SocialMessage', SocialMessageSchema, 'app_social_messages');
export const SocialChatThreadModel = mongoose.models.SocialChatThread || mongoose.model('SocialChatThread', SocialChatThreadSchema, 'app_social_chat_threads');
export const SocialProfileModel = mongoose.models.SocialProfile || mongoose.model('SocialProfile', SocialProfileSchema, 'app_social_profiles');
export const SocialFollowModel = mongoose.models.SocialFollow || mongoose.model('SocialFollow', SocialFollowSchema, 'app_social_follows');
export const CustomerEventInviteModel = mongoose.models.CustomerEventInvite || mongoose.model('CustomerEventInvite', CustomerEventInviteSchema, 'app_customer_event_invites');
export const CustomerEventLinkModel = mongoose.models.CustomerEventLink || mongoose.model('CustomerEventLink', CustomerEventLinkSchema, 'app_customer_event_links');
export const SocialFusionModel = mongoose.models.SocialFusion || mongoose.model('SocialFusion', SocialFusionSchema, 'app_social_fusions');
export const SocialNotificationReadModel = mongoose.models.SocialNotificationRead || mongoose.model('SocialNotificationRead', SocialNotificationReadSchema, 'app_social_notification_reads');
export const PingCallModel = mongoose.models.PingCall || mongoose.model('PingCall', PingCallSchema, 'app_ping_calls');

let isConnected = false;
let connectPromise: Promise<boolean> | null = null;

export async function connectMongoDB(): Promise<boolean> {
  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return true;
  }
  if (connectPromise) {
    return connectPromise;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log('ℹ️  No MONGODB_URI configured in environment.');
    return false;
  }

  connectPromise = (async () => {
    try {
      console.log('🔌 Connecting to MongoDB Atlas...');
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 20000,
        maxPoolSize: 5
      });
      isConnected = mongoose.connection.readyState === 1;
      console.log('🍃 MongoDB Atlas connected successfully to database:', mongoose.connection.name);
      return isConnected;
    } catch (err: any) {
      console.error('⚠️  MongoDB Atlas Connection Notice:', err.message);
      isConnected = false;
      return false;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function getSqliteSnapshotUpdatedAt(): Promise<number> {
  if (!isMongoConnected()) return 0;
  try {
    const doc = await SqliteSnapshotModel.findById('primary').select('updatedAt').lean<{ updatedAt?: Date | string } | null>();
    if (!doc?.updatedAt) return 0;
    const ms = new Date(doc.updatedAt).getTime();
    return Number.isFinite(ms) ? ms : 0;
  } catch {
    return 0;
  }
}

export async function loadSqliteSnapshotWithMeta(): Promise<{ data: Buffer; updatedAt: number } | null> {
  if (!isMongoConnected()) return null;
  try {
    const doc = await SqliteSnapshotModel.findById('primary').lean<{ data?: any; updatedAt?: Date | string } | null>();
    if (!doc?.data) return null;
    const buf = Buffer.isBuffer(doc.data)
      ? doc.data
      : doc.data?.buffer
        ? Buffer.from(doc.data.buffer)
        : Buffer.from(doc.data);
    const updatedAt = doc.updatedAt ? new Date(doc.updatedAt).getTime() : 0;
    return { data: buf, updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0 };
  } catch (err: any) {
    console.warn('MongoDB SQLite snapshot load warning:', err?.message || err);
    return null;
  }
}

export async function loadSqliteSnapshotFromMongo(): Promise<Buffer | null> {
  const res = await loadSqliteSnapshotWithMeta();
  return res ? res.data : null;
}

export async function saveSqliteSnapshotToMongo(buffer: Buffer): Promise<number> {
  if (!isMongoConnected()) return 0;
  const now = new Date();
  try {
    await SqliteSnapshotModel.findByIdAndUpdate(
      'primary',
      {
        $set: {
          data: buffer,
          sizeBytes: buffer.length,
          updatedAt: now
        }
      },
      { upsert: true }
    );
    return now.getTime();
  } catch (err: any) {
    console.warn('MongoDB SQLite snapshot save warning:', err?.message || err);
    return 0;
  }
}

const MAX_MONGO_MEDIA_BYTES = 12 * 1024 * 1024; // stay safely under MongoDB 16MB BSON doc limit

export async function saveMediaBlobToMongo(
  scope: string,
  bucket: string,
  key: string,
  buffer: Buffer,
  contentType = 'application/octet-stream'
): Promise<void> {
  if (!isMongoConnected() || !buffer || buffer.length === 0 || buffer.length > MAX_MONGO_MEDIA_BYTES) {
    return;
  }
  const cleanKey = key.replace(/^.*[\\/]/, '');
  const id = `${scope}/${bucket}/${cleanKey}`;
  try {
    await MediaBlobModel.findByIdAndUpdate(
      id,
      {
        $set: {
          scope,
          bucket,
          key: cleanKey,
          contentType,
          data: buffer,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB media blob save warning:', err?.message || err);
  }
}

export async function saveMediaBlobsBulk(
  items: Array<{ scope: string; bucket: string; key: string; buffer: Buffer; contentType?: string }>
): Promise<void> {
  if (!isMongoConnected() || !items.length) return;
  const now = new Date();
  const ops: any[] = [];
  for (const item of items) {
    if (!item.buffer || item.buffer.length === 0 || item.buffer.length > MAX_MONGO_MEDIA_BYTES) continue;
    const cleanKey = item.key.replace(/^.*[\\/]/, '');
    const id = `${item.scope}/${item.bucket}/${cleanKey}`;
    ops.push({
      updateOne: {
        filter: { _id: id },
        update: {
          $set: {
            scope: item.scope,
            bucket: item.bucket,
            key: cleanKey,
            contentType: item.contentType || 'application/octet-stream',
            data: item.buffer,
            updatedAt: now
          }
        },
        upsert: true
      }
    });
  }
  if (ops.length === 0) return;
  try {
    await MediaBlobModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB media bulk save warning:', err?.message || err);
  }
}

export async function upsertAppSettingsToMongo(entries: Record<string, string>): Promise<void> {
  if (!isMongoConnected()) return;
  const now = new Date();
  const ops = Object.entries(entries).map(([key, value]) => ({
    updateOne: {
      filter: { _id: key },
      update: {
        $set: {
          key,
          value: String(value ?? ''),
          updatedAt: now
        }
      },
      upsert: true
    }
  }));
  if (!ops.length) return;
  try {
    await AppSettingModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB app settings save warning:', err?.message || err);
  }
}

export async function fetchAppSettingsFromMongo(): Promise<Record<string, string>> {
  if (!isMongoConnected()) return {};
  try {
    const docs = await AppSettingModel.find({}).select('key value').lean<Array<{ _id?: string; key?: string; value?: string }>>();
    const out: Record<string, string> = {};
    for (const doc of docs) {
      const k = doc.key || doc._id;
      if (k !== undefined && k !== null) {
        out[String(k)] = String(doc.value ?? '');
      }
    }
    return out;
  } catch (err: any) {
    console.warn('MongoDB app settings fetch warning:', err?.message || err);
    return {};
  }
}

export async function saveEventCoverToMongo(
  eventRow: {
    id: string;
    public_event_code?: string;
    photographer_id?: string;
    title?: string;
    event_date?: string;
    type?: string;
    venue?: string;
    status?: string;
  },
  coverKey: string | null
): Promise<void> {
  if (!isMongoConnected() || !eventRow?.id) return;
  try {
    await EventModel.findOneAndUpdate(
      { id: eventRow.id },
      {
        $set: { cover_thumbnail_key: coverKey ?? '' },
        $setOnInsert: {
          public_event_code: eventRow.public_event_code || eventRow.id,
          photographer_id: eventRow.photographer_id || '',
          title: eventRow.title || 'Event',
          event_date: eventRow.event_date || '',
          type: eventRow.type || 'wedding',
          venue: eventRow.venue || '',
          status: eventRow.status || 'published'
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB event cover sync warning:', err?.message || err);
  }
}

export async function fetchEventCoversFromMongo(): Promise<Array<{ id: string; cover_thumbnail_key?: string }>> {
  if (!isMongoConnected()) return [];
  try {
    const docs = await EventModel.find({ cover_thumbnail_key: { $exists: true }, deleted: { $ne: true } })
      .select('id cover_thumbnail_key')
      .lean<Array<{ id: string; cover_thumbnail_key?: string }>>();
    return docs || [];
  } catch (err: any) {
    console.warn('MongoDB event cover fetch warning:', err?.message || err);
    return [];
  }
}

export async function upsertGuestSharesToMongo(items: any[]): Promise<void> {
  if (!isMongoConnected() || !items.length) return;
  const ops = items.map(item => ({
    updateOne: {
      filter: { id: item.id },
      update: {
        $set: {
          ...item,
          deleted: false
        }
      },
      upsert: true
    }
  }));
  try {
    await GuestShareModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB GuestShare upsert warning:', err?.message || err);
  }
}

export async function fetchGuestSharesFromMongo(filter: { eventId?: string; token?: string } = {}): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    const query: Record<string, any> = {};
    if (filter.eventId) query.event_id = filter.eventId;
    if (filter.token) query.token = filter.token;
    return await GuestShareModel.find(query).lean();
  } catch (err: any) {
    console.warn('MongoDB GuestShare fetch warning:', err?.message || err);
    return [];
  }
}

export async function updateGuestShareInMongo(shareId: string, setFields: Record<string, any>): Promise<void> {
  if (!isMongoConnected() || !shareId) return;
  try {
    await GuestShareModel.updateOne({ id: shareId }, { $set: setFields });
  } catch (err: any) {
    console.warn('MongoDB GuestShare update warning:', err?.message || err);
  }
}

export async function markGuestSharesDeletedInMongo(filter: Record<string, any>): Promise<void> {
  if (!isMongoConnected()) return;
  try {
    await GuestShareModel.updateMany(filter, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB GuestShare update-delete warning (trying hard delete):', err?.message || err);
    try {
      await GuestShareModel.deleteMany(filter);
    } catch (delErr: any) {
      console.warn('MongoDB GuestShare delete warning:', delErr?.message || delErr);
    }
  }
}

export async function recordSocialDeletionInMongo(kind: 'post' | 'moment', targetId: string): Promise<void> {
  if (!isMongoConnected() || !targetId) return;
  try {
    await SocialTombstoneModel.findByIdAndUpdate(
      `${kind}:${targetId}`,
      { $set: { kind, targetId, deletedAt: new Date() } },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB SocialTombstone record warning:', err?.message || err);
  }
}

export async function fetchSocialTombstonesFromMongo(): Promise<{ postIds: string[]; momentIds: string[] }> {
  if (!isMongoConnected()) return { postIds: [], momentIds: [] };
  try {
    const docs = await SocialTombstoneModel.find().select('kind targetId').lean<Array<{ kind: string; targetId: string }>>();
    const postIds: string[] = [];
    const momentIds: string[] = [];
    for (const d of docs) {
      if (!d?.targetId) continue;
      if (d.kind === 'post') postIds.push(d.targetId);
      else if (d.kind === 'moment') momentIds.push(d.targetId);
    }
    return { postIds, momentIds };
  } catch (err: any) {
    console.warn('MongoDB SocialTombstone fetch warning:', err?.message || err);
    return { postIds: [], momentIds: [] };
  }
}

export async function upsertMediaAssetsToMongo(items: any[]): Promise<void> {
  if (!isMongoConnected() || !items.length) return;
  const ops = items.map(item => ({
    updateOne: {
      filter: { id: item.id },
      update: {
        $set: {
          ...item,
          deleted: false
        }
      },
      upsert: true
    }
  }));
  try {
    await MediaAssetModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB MediaAsset upsert warning:', err?.message || err);
  }
}

export async function fetchMediaAssetsFromMongo(eventId?: string): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    const query = eventId ? { event_id: eventId } : {};
    return await MediaAssetModel.find(query).lean();
  } catch (err: any) {
    console.warn('MongoDB MediaAsset fetch warning:', err?.message || err);
    return [];
  }
}

export async function updateMediaAssetsInMongo(filter: Record<string, any>, setFields: Record<string, any>): Promise<void> {
  if (!isMongoConnected()) return;
  try {
    await MediaAssetModel.updateMany(filter, { $set: setFields });
  } catch (err: any) {
    console.warn('MongoDB MediaAsset update warning:', err?.message || err);
  }
}

export interface MediaChunkMetaInfo {
  key: string;
  scope: string;
  totalChunks: number;
  chunkSize: number;
  totalSize: number;
  contentType: string;
}

const mediaChunkMetaCache = new Map<string, { meta: MediaChunkMetaInfo; exp: number }>();
const recentMediaChunkCache = new Map<string, { data: Buffer; exp: number }>();

function cacheChunkMeta(scope: string, key: string, meta: MediaChunkMetaInfo) {
  if (mediaChunkMetaCache.size > 500) {
    const firstKey = mediaChunkMetaCache.keys().next().value;
    if (firstKey) mediaChunkMetaCache.delete(firstKey);
  }
  mediaChunkMetaCache.set(`${scope}:${key}`, { meta, exp: Date.now() + 10 * 60 * 1000 });
}

function cacheChunkBuffer(cacheId: string, data: Buffer) {
  recentMediaChunkCache.delete(cacheId);
  while (recentMediaChunkCache.size >= 6) {
    const oldestKey = recentMediaChunkCache.keys().next().value;
    if (!oldestKey) break;
    recentMediaChunkCache.delete(oldestKey);
  }
  recentMediaChunkCache.set(cacheId, { data, exp: Date.now() + 60 * 1000 });
}

export async function saveMediaChunkToMongo(params: {
  scope?: string;
  key: string;
  chunkIndex: number;
  totalChunks: number;
  chunkSize: number;
  totalSize: number;
  contentType?: string;
  buffer: Buffer;
}): Promise<boolean> {
  if (!isMongoConnected() || !params.buffer || params.buffer.length === 0 || params.buffer.length > MAX_MONGO_MEDIA_BYTES) {
    return false;
  }
  const scope = params.scope || 'events';
  const cleanKey = params.key.replace(/^.*[\\/]/, '');
  const id = `${scope}/${cleanKey}::${params.chunkIndex}`;
  try {
    await MediaChunkModel.findByIdAndUpdate(
      id,
      {
        $set: {
          scope,
          key: cleanKey,
          chunkIndex: params.chunkIndex,
          totalChunks: params.totalChunks,
          chunkSize: params.chunkSize,
          totalSize: params.totalSize,
          contentType: params.contentType || 'video/mp4',
          data: params.buffer,
          updatedAt: new Date()
        }
      },
      { upsert: true }
    );
    if (params.chunkIndex === 0) {
      cacheChunkMeta(scope, cleanKey, {
        key: cleanKey,
        scope,
        totalChunks: params.totalChunks,
        chunkSize: params.chunkSize,
        totalSize: params.totalSize,
        contentType: params.contentType || 'video/mp4'
      });
    }
    cacheChunkBuffer(id, params.buffer);
    return true;
  } catch (err: any) {
    console.warn('MongoDB media chunk save warning:', err?.message || err);
    return false;
  }
}

export async function getMediaChunkMetaFromMongo(
  key: string,
  preferredScope = 'events'
): Promise<MediaChunkMetaInfo | null> {
  if (!isMongoConnected() || !key) return null;
  const cleanKey = key.replace(/^.*[\\/]/, '');
  const scopes = preferredScope === 'social' ? ['social', 'events'] : ['events', 'social'];
  const now = Date.now();
  for (const sc of scopes) {
    const cached = mediaChunkMetaCache.get(`${sc}:${cleanKey}`);
    if (cached && cached.exp > now) return cached.meta;
  }
  try {
    for (const sc of scopes) {
      const doc = await MediaChunkModel.findById(`${sc}/${cleanKey}::0`)
        .select('key scope totalChunks chunkSize totalSize contentType')
        .lean<{ key?: string; scope?: string; totalChunks?: number; chunkSize?: number; totalSize?: number; contentType?: string } | null>();
      if (doc && doc.totalSize && doc.chunkSize && doc.totalChunks) {
        const meta: MediaChunkMetaInfo = {
          key: doc.key || cleanKey,
          scope: doc.scope || sc,
          totalChunks: doc.totalChunks,
          chunkSize: doc.chunkSize,
          totalSize: doc.totalSize,
          contentType: doc.contentType || 'video/mp4'
        };
        cacheChunkMeta(meta.scope, cleanKey, meta);
        return meta;
      }
    }
    return null;
  } catch (err: any) {
    console.warn('MongoDB chunk meta warning:', err?.message || err);
    return null;
  }
}

export async function loadMediaChunkFromMongo(
  key: string,
  chunkIndex: number,
  scope = 'events'
): Promise<Buffer | null> {
  if (!isMongoConnected()) return null;
  const cleanKey = key.replace(/^.*[\\/]/, '');
  const cacheId = `${scope}/${cleanKey}::${chunkIndex}`;
  const cached = recentMediaChunkCache.get(cacheId);
  if (cached && cached.exp > Date.now()) {
    return cached.data;
  }
  try {
    const doc = await MediaChunkModel.findById(cacheId)
      .select('data')
      .lean<{ data?: any } | null>();
    if (!doc?.data) return null;
    const buf = Buffer.isBuffer(doc.data)
      ? doc.data
      : doc.data?.buffer
        ? Buffer.from(doc.data.buffer)
        : Buffer.from(doc.data);
    cacheChunkBuffer(cacheId, buf);
    return buf;
  } catch (err: any) {
    console.warn('MongoDB chunk read warning:', err?.message || err);
    return null;
  }
}

export async function deleteMediaChunksFromMongo(keys: string[]): Promise<void> {
  const cleanKeys = keys.filter(Boolean).map(k => String(k).replace(/^.*[\\/]/, ''));
  if (!isMongoConnected() || cleanKeys.length === 0) return;
  for (const ck of cleanKeys) {
    mediaChunkMetaCache.delete(`social:${ck}`);
    mediaChunkMetaCache.delete(`events:${ck}`);
    for (const k of Array.from(recentMediaChunkCache.keys())) {
      if (k.includes(`/${ck}::`)) recentMediaChunkCache.delete(k);
    }
  }
  try {
    await MediaChunkModel.deleteMany({ key: { $in: cleanKeys } });
  } catch (err: any) {
    console.warn('MongoDB chunk delete warning:', err?.message || err);
  }
}

export async function markMediaAssetsDeletedInMongo(
  filter: Record<string, any>,
  blobKeysToRemove: Array<{ scope: string; bucket: string; key?: string | null }> = []
): Promise<void> {
  if (!isMongoConnected()) return;
  const ids = blobKeysToRemove
    .filter(b => Boolean(b.key))
    .map(b => `${b.scope}/${b.bucket}/${String(b.key).replace(/^.*[\\/]/, '')}`);
  if (ids.length > 0) {
    try {
      await MediaBlobModel.deleteMany({ _id: { $in: ids } });
    } catch (err: any) {
      console.warn('MongoDB MediaBlob delete warning:', err?.message || err);
    }
  }
  const origKeys = blobKeysToRemove
    .filter(b => b.bucket === 'originals' && Boolean(b.key))
    .map(b => String(b.key));
  if (origKeys.length > 0) {
    try {
      await deleteMediaChunksFromMongo(origKeys);
    } catch (err: any) {
      console.warn('MongoDB MediaChunk delete warning:', err?.message || err);
    }
  }
  try {
    await MediaAssetModel.updateMany(filter, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB MediaAsset update-delete warning (trying hard delete):', err?.message || err);
    try {
      await MediaAssetModel.deleteMany(filter);
    } catch (delErr: any) {
      console.warn('MongoDB MediaAsset delete warning:', delErr?.message || delErr);
    }
  }
}

export async function loadMediaBlobFromMongo(
  bucket: string,
  key: string,
  preferredScope = 'events'
): Promise<{ data: Buffer; scope: string; contentType: string } | null> {
  if (!isMongoConnected()) return null;
  const cleanKey = key.replace(/^.*[\\/]/, '');
  const scopes = preferredScope === 'social' ? ['social', 'events'] : ['events', 'social'];
  try {
    for (const sc of scopes) {
      const doc = await MediaBlobModel.findById(`${sc}/${bucket}/${cleanKey}`).lean<{
        data?: any;
        scope?: string;
        contentType?: string;
      } | null>();
      if (doc?.data) {
        const buf = Buffer.isBuffer(doc.data)
          ? doc.data
          : doc.data?.buffer
            ? Buffer.from(doc.data.buffer)
            : Buffer.from(doc.data);
        return {
          data: buf,
          scope: doc.scope || sc,
          contentType: doc.contentType || 'application/octet-stream'
        };
      }
    }
    return null;
  } catch (err: any) {
    console.warn('MongoDB media blob load warning:', err?.message || err);
    return null;
  }
}

export async function upsertSocialPostsToMongo(rows: any[]): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.id))
    .map(r => ({
      updateOne: {
        filter: { id: r.id },
        update: {
          $set: {
            id: r.id,
            author_id: r.author_id || null,
            owner_key: r.owner_key || null,
            author_name: r.author_name || 'PixLix Member',
            author_role: r.author_role || 'member',
            location: r.location || null,
            event_tag: r.event_tag || null,
            caption: r.caption || null,
            fit_check_meta: r.fit_check_meta || null,
            media_type: r.media_type || 'photo',
            object_key: r.object_key,
            thumbnail_key: r.thumbnail_key || null,
            preview_key: r.preview_key || null,
            stream_preview_key: r.stream_preview_key || null,
            media_items: r.media_items || null,
            audio_meta: r.audio_meta || null,
            visual_meta: r.visual_meta || null,
            mime_type: r.mime_type || 'image/jpeg',
            size: Number(r.size) || 0,
            width: Number(r.width) || 1080,
            height: Number(r.height) || 1080,
            duration: Number(r.duration) || 0,
            likes_count: Number(r.likes_count) || 0,
            created_at: r.created_at || new Date().toISOString(),
            deleted: false
          }
        },
        upsert: true
      }
    }));
  if (!ops.length) return;
  try {
    await SocialPostModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB SocialPost upsert warning:', err?.message || err);
  }
}

export async function fetchSocialPostsFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await SocialPostModel.find({ deleted: { $ne: true } }).sort({ created_at: -1 }).limit(120).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialPost fetch warning:', err?.message || err);
    return [];
  }
}

export async function fetchSocialPostByIdFromMongo(id: string): Promise<any | null> {
  if (!isMongoConnected() || !id) return null;
  try {
    return await SocialPostModel.findOne({ id, deleted: { $ne: true } }).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialPost single fetch warning:', err?.message || err);
    return null;
  }
}

export async function markSocialPostDeletedInMongo(id: string): Promise<void> {
  if (!isMongoConnected() || !id) return;
  try {
    await SocialPostModel.updateOne({ id }, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB SocialPost delete warning:', err?.message || err);
  }
}

export async function upsertSocialMomentsToMongo(rows: any[]): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.id))
    .map(r => ({
      updateOne: {
        filter: { id: r.id },
        update: {
          $set: {
            id: r.id,
            author_id: r.author_id || null,
            owner_key: r.owner_key || null,
            author_name: r.author_name || 'PixLix Member',
            author_role: r.author_role || 'member',
            caption: r.caption || null,
            story_meta: r.story_meta || null,
            media_type: r.media_type,
            object_key: r.object_key,
            thumbnail_key: r.thumbnail_key || null,
            preview_key: r.preview_key || null,
            stream_preview_key: r.stream_preview_key || null,
            mime_type: r.mime_type || 'image/jpeg',
            size: Number(r.size) || 0,
            duration: Number(r.duration) || 0,
            expires_at: r.expires_at,
            created_at: r.created_at || new Date().toISOString(),
            deleted: false
          }
        },
        upsert: true
      }
    }));
  if (!ops.length) return;
  try {
    await SocialMomentModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB SocialMoment upsert warning:', err?.message || err);
  }
}

export async function fetchActiveSocialMomentsFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    const nowIso = new Date().toISOString();
    return await SocialMomentModel.find({
      deleted: { $ne: true },
      expires_at: { $gt: nowIso }
    }).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialMoment fetch warning:', err?.message || err);
    return [];
  }
}

export async function fetchSocialMomentByIdFromMongo(id: string): Promise<any | null> {
  if (!isMongoConnected() || !id) return null;
  try {
    return await SocialMomentModel.findOne({ id, deleted: { $ne: true } }).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialMoment single fetch warning:', err?.message || err);
    return null;
  }
}

export async function markSocialMomentDeletedInMongo(id: string): Promise<void> {
  if (!isMongoConnected() || !id) return;
  try {
    await SocialMomentModel.updateOne({ id }, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB SocialMoment delete warning:', err?.message || err);
  }
}

export async function upsertSocialMessageToMongo(m: any): Promise<void> {
  if (!isMongoConnected() || !m?.id) return;
  try {
    await SocialMessageModel.findOneAndUpdate(
      { id: m.id },
      {
        $set: {
          id: m.id,
          sender_key: m.sender_key,
          recipient_key: m.recipient_key,
          sender_name: m.sender_name || 'PixLix Member',
          recipient_name: m.recipient_name || 'PixLix Member',
          body: m.body ?? '',
          shared_post_id: m.shared_post_id || null,
          liked_by_recipient: Number(m.liked_by_recipient || 0),
          chat_mode: m.chat_mode || 'normal',
          expires_at: m.expires_at || null,
          edited_at: m.edited_at || null,
          hidden_by_sender: Number(m.hidden_by_sender || 0),
          hidden_by_recipient: Number(m.hidden_by_recipient || 0),
          attachment_meta: m.attachment_meta || null,
          location_meta: m.location_meta || null,
          read_at: m.read_at || null,
          created_at: m.created_at || new Date().toISOString(),
          deleted: false
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB SocialMessage upsert warning:', err?.message || err);
  }
}

export async function fetchSocialMessagesForUserFromMongo(viewerKey: string, partnerKey?: string): Promise<any[]> {
  if (!isMongoConnected() || !viewerKey) return [];
  try {
    const query = partnerKey
      ? {
        $or: [
          { sender_key: viewerKey, recipient_key: partnerKey },
          { sender_key: partnerKey, recipient_key: viewerKey }
        ]
      }
      : { $or: [{ sender_key: viewerKey }, { recipient_key: viewerKey }] };
    return await SocialMessageModel.find(query).sort({ created_at: -1 }).limit(300).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialMessage fetch warning:', err?.message || err);
    return [];
  }
}

export async function fetchSocialMessageByIdFromMongo(msgId: string): Promise<any | null> {
  if (!isMongoConnected() || !msgId) return null;
  try {
    return await SocialMessageModel.findOne({ id: msgId, deleted: { $ne: true } }).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialMessage single fetch warning:', err?.message || err);
    return null;
  }
}

export async function markSocialMessagesReadInMongo(senderKey: string, recipientKey: string, readAtIso: string): Promise<void> {
  if (!isMongoConnected() || !senderKey || !recipientKey) return;
  try {
    await SocialMessageModel.updateMany(
      { sender_key: senderKey, recipient_key: recipientKey, read_at: null, deleted: { $ne: true } },
      { $set: { read_at: readAtIso } }
    );
  } catch (err: any) {
    console.warn('MongoDB SocialMessage read warning:', err?.message || err);
  }
}

export async function markSocialMessagesDeletedInMongo(ids: string[]): Promise<void> {
  if (!isMongoConnected() || !ids.length) return;
  try {
    await SocialMessageModel.updateMany({ id: { $in: ids } }, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB SocialMessage delete warning:', err?.message || err);
  }
}

export async function upsertSocialChatThreadToMongo(threadKey: string, chatMode: string, updatedBy: string): Promise<void> {
  if (!isMongoConnected() || !threadKey) return;
  try {
    await SocialChatThreadModel.findByIdAndUpdate(
      threadKey,
      { $set: { chat_mode: chatMode, updated_by: updatedBy, updated_at: new Date().toISOString() } },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB SocialChatThread upsert warning:', err?.message || err);
  }
}

export async function fetchSocialChatThreadFromMongo(threadKey: string): Promise<{ chat_mode?: string } | null> {
  if (!isMongoConnected() || !threadKey) return null;
  try {
    return await SocialChatThreadModel.findById(threadKey).lean<{ chat_mode?: string } | null>();
  } catch {
    return null;
  }
}

let droppedLegacyUserEmailIndex = false;

async function ensureUserEmailIndexNotUnique(): Promise<void> {
  if (droppedLegacyUserEmailIndex || !isMongoConnected()) return;
  droppedLegacyUserEmailIndex = true;
  try {
    await UserModel.collection.dropIndex('email_1');
  } catch {
    // Index may not exist or already dropped
  }
}

export async function upsertUsersToMongo(rows: any[], onlyIfMissing = false): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  await ensureUserEmailIndexNotUnique();
  const ops = rows
    .filter(r => Boolean(r?.id && r?.email && r?.password_hash && r?.role))
    .map(r => {
      const fields = {
        id: r.id,
        name: r.name || 'PixLix User',
        email: String(r.email).trim().toLowerCase(),
        mobile: r.mobile || null,
        password_hash: r.password_hash,
        role: r.role,
        status: r.status || 'active',
        created_at: r.created_at || new Date().toISOString()
      };
      return {
        updateOne: {
          filter: { id: r.id },
          update: onlyIfMissing ? { $setOnInsert: fields } : { $set: fields },
          upsert: true
        }
      };
    });
  if (!ops.length) return;
  try {
    await UserModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB Users upsert warning:', err?.message || err);
  }
}

export async function fetchUsersFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await UserModel.find({}).lean();
  } catch (err: any) {
    console.warn('MongoDB Users fetch warning:', err?.message || err);
    return [];
  }
}

export async function upsertSocialProfilesToMongo(rows: any[], onlyIfMissing = false): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.profile_key && r?.username))
    .map(r => {
      const fields = {
        _id: r.profile_key,
        profile_key: r.profile_key,
        display_name: r.display_name || 'PixLix Member',
        username: r.username,
        role: r.role || 'member',
        bio: r.bio ?? null,
        location: r.location ?? null,
        avatar_key: r.avatar_key ?? null,
        post_order: r.post_order ?? null,
        updated_at: r.updated_at || new Date().toISOString()
      };
      return {
        updateOne: {
          filter: { _id: r.profile_key },
          update: onlyIfMissing ? { $setOnInsert: fields } : { $set: fields },
          upsert: true
        }
      };
    });
  if (!ops.length) return;
  try {
    await SocialProfileModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB SocialProfiles upsert warning:', err?.message || err);
  }
}

export async function fetchSocialProfilesFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await SocialProfileModel.find({}).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialProfiles fetch warning:', err?.message || err);
    return [];
  }
}

export async function upsertSocialFollowToMongo(row: {
  follower_key: string;
  following_key: string;
  follower_name?: string;
  following_name?: string;
  created_at?: string;
}): Promise<void> {
  if (!isMongoConnected() || !row?.follower_key || !row?.following_key) return;
  const id = `${row.follower_key}::${row.following_key}`;
  try {
    await SocialFollowModel.findByIdAndUpdate(
      id,
      {
        $set: {
          follower_key: row.follower_key,
          following_key: row.following_key,
          follower_name: row.follower_name || 'PixLix Member',
          following_name: row.following_name || 'PixLix Member',
          created_at: row.created_at || new Date().toISOString(),
          deleted: false
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB SocialFollow upsert warning:', err?.message || err);
  }
}

export async function markSocialFollowDeletedInMongo(followerKey: string, followingKey: string): Promise<void> {
  if (!isMongoConnected() || !followerKey || !followingKey) return;
  const id = `${followerKey}::${followingKey}`;
  try {
    await SocialFollowModel.findByIdAndUpdate(
      id,
      {
        $set: {
          follower_key: followerKey,
          following_key: followingKey,
          deleted: true
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB SocialFollow delete warning:', err?.message || err);
  }
}

export async function fetchSocialFollowsFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await SocialFollowModel.find({}).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialFollow fetch warning:', err?.message || err);
    return [];
  }
}

export async function upsertEventsToMongo(rows: any[], onlyIfMissing = false): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.id && r?.public_event_code && r?.photographer_id))
    .map(r => {
      const fields = {
        id: r.id,
        public_event_code: r.public_event_code,
        photographer_id: r.photographer_id,
        customer_user_id: r.customer_user_id || null,
        title: r.title || 'Event Gallery',
        event_date: r.event_date || '',
        type: r.type || 'Wedding',
        venue: r.venue || '',
        status: r.status || 'published',
        package_id: r.package_id || null,
        customer_password_hash: r.customer_password_hash || null,
        custom_password_set: Number(r.custom_password_set || 0),
        cover_thumbnail_key: r.cover_thumbnail_key || null,
        retention_until: r.retention_until || null,
        created_at: r.created_at || new Date().toISOString(),
        deleted: false
      };
      return {
        updateOne: {
          filter: { id: r.id },
          update: onlyIfMissing ? { $setOnInsert: fields } : { $set: fields },
          upsert: true
        }
      };
    });
  if (!ops.length) return;
  try {
    await EventModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB Events upsert warning:', err?.message || err);
  }
}

export async function fetchEventsFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await EventModel.find({}).lean();
  } catch (err: any) {
    console.warn('MongoDB Events fetch warning:', err?.message || err);
    return [];
  }
}

export async function markEventDeletedInMongo(eventId: string): Promise<void> {
  if (!isMongoConnected() || !eventId) return;
  try {
    await EventModel.findOneAndUpdate(
      { id: eventId },
      {
        $set: { deleted: true },
        $setOnInsert: {
          id: eventId,
          public_event_code: `DEL-${eventId}`,
          photographer_id: '__deleted__',
          title: 'Deleted Event',
          event_date: '1970-01-01',
          type: 'Wedding'
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB Event update-delete warning (trying hard delete):', err?.message || err);
    try {
      await EventModel.deleteMany({ id: eventId });
    } catch (delErr: any) {
      console.warn('MongoDB Event delete warning:', delErr?.message || delErr);
    }
  }
}

export async function upsertCustomerEventInvitesToMongo(rows: any[], onlyIfMissing = false): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.id && r?.event_id && r?.customer_user_id))
    .map(r => {
      const fields = {
        id: r.id,
        event_id: r.event_id,
        studio_user_id: r.studio_user_id || '',
        customer_user_id: r.customer_user_id,
        customer_username: r.customer_username || '',
        status: r.status || 'pending',
        created_at: r.created_at || new Date().toISOString(),
        updated_at: r.updated_at || new Date().toISOString(),
        deleted: false
      };
      return {
        updateOne: {
          filter: { id: r.id },
          update: onlyIfMissing ? { $setOnInsert: fields } : { $set: fields },
          upsert: true
        }
      };
    });
  if (!ops.length) return;
  try {
    await CustomerEventInviteModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB CustomerEventInvites upsert warning:', err?.message || err);
  }
}

export async function fetchCustomerEventInvitesFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await CustomerEventInviteModel.find({}).lean();
  } catch (err: any) {
    console.warn('MongoDB CustomerEventInvites fetch warning:', err?.message || err);
    return [];
  }
}

export async function markCustomerEventInvitesDeletedInMongo(filter: Record<string, any>): Promise<void> {
  if (!isMongoConnected()) return;
  try {
    await CustomerEventInviteModel.updateMany(filter, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB CustomerEventInvites update-delete warning (trying hard delete):', err?.message || err);
    try {
      await CustomerEventInviteModel.deleteMany(filter);
    } catch (delErr: any) {
      console.warn('MongoDB CustomerEventInvites delete warning:', delErr?.message || delErr);
    }
  }
}

export async function upsertCustomerEventLinksToMongo(rows: any[], onlyIfMissing = false): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.customer_user_id && r?.event_id))
    .map(r => {
      const key = `${r.customer_user_id}::${r.event_id}`;
      const fields = {
        _id: key,
        customer_user_id: r.customer_user_id,
        event_id: r.event_id,
        linked_at: r.linked_at || new Date().toISOString(),
        deleted: false
      };
      return {
        updateOne: {
          filter: { _id: key },
          update: onlyIfMissing ? { $setOnInsert: fields } : { $set: fields },
          upsert: true
        }
      };
    });
  if (!ops.length) return;
  try {
    await CustomerEventLinkModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB CustomerEventLinks upsert warning:', err?.message || err);
  }
}

export async function markCustomerEventLinksDeletedInMongo(filter: Record<string, any>): Promise<void> {
  if (!isMongoConnected()) return;
  try {
    await CustomerEventLinkModel.updateMany(filter, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB CustomerEventLinks update-delete warning (trying hard delete):', err?.message || err);
    try {
      await CustomerEventLinkModel.deleteMany(filter);
    } catch (delErr: any) {
      console.warn('MongoDB CustomerEventLinks delete warning:', delErr?.message || delErr);
    }
  }
}

export async function fetchCustomerEventLinksFromMongo(): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await CustomerEventLinkModel.find({}).lean();
  } catch (err: any) {
    console.warn('MongoDB CustomerEventLinks fetch warning:', err?.message || err);
    return [];
  }
}

export async function upsertOrderToMongo(order: any, items: any[] = []): Promise<void> {
  if (!isMongoConnected() || !order?.id) return;
  try {
    await OrderModel.findOneAndUpdate(
      { id: order.id },
      {
        $set: {
          id: order.id,
          buyer_id: order.buyer_id || 'guest',
          event_id: order.event_id,
          order_type: order.order_type,
          amount: Number(order.amount || 0),
          currency: order.currency || 'INR',
          status: order.status || 'pending',
          gateway: order.gateway || 'razorpay_mock',
          gateway_reference: order.gateway_reference || null,
          ...(items.length > 0 ? { items } : {})
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB Order upsert warning:', err?.message || err);
  }
}

export async function fetchOrderFromMongo(orderId: string): Promise<any | null> {
  if (!isMongoConnected() || !orderId) return null;
  try {
    return await OrderModel.findOne({ id: orderId }).lean();
  } catch (err: any) {
    console.warn('MongoDB Order fetch warning:', err?.message || err);
    return null;
  }
}

export async function upsertDownloadEntitlementsToMongo(rows: any[]): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.id && r?.token && r?.media_asset_id))
    .map(r => ({
      updateOne: {
        filter: { id: r.id },
        update: {
          $set: {
            id: r.id,
            order_item_id: r.order_item_id,
            media_asset_id: r.media_asset_id,
            token: r.token,
            download_count: Number(r.download_count || 0),
            expires_at: r.expires_at ? new Date(r.expires_at) : new Date(Date.now() + 2 * 60 * 60 * 1000)
          }
        },
        upsert: true
      }
    }));
  if (!ops.length) return;
  try {
    await DownloadEntitlementModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB DownloadEntitlement upsert warning:', err?.message || err);
  }
}

export async function fetchDownloadEntitlementByTokenFromMongo(token: string): Promise<any | null> {
  if (!isMongoConnected() || !token) return null;
  try {
    return await DownloadEntitlementModel.findOne({ token }).lean();
  } catch (err: any) {
    console.warn('MongoDB DownloadEntitlement fetch warning:', err?.message || err);
    return null;
  }
}

export async function upsertSocialFusionsToMongo(rows: any[], onlyIfMissing = false): Promise<void> {
  if (!isMongoConnected() || !rows.length) return;
  const ops = rows
    .filter(r => Boolean(r?.id && r?.post_id && r?.collaborator_key))
    .map(r => {
      const fields = {
        id: r.id,
        post_id: r.post_id,
        inviter_key: r.inviter_key || '',
        collaborator_key: r.collaborator_key,
        status: r.status || 'pending',
        created_at: r.created_at || new Date().toISOString(),
        updated_at: r.updated_at || new Date().toISOString(),
        deleted: false
      };
      return {
        updateOne: {
          filter: { id: r.id },
          update: onlyIfMissing ? { $setOnInsert: fields } : { $set: fields },
          upsert: true
        }
      };
    });
  if (!ops.length) return;
  try {
    await SocialFusionModel.bulkWrite(ops, { ordered: false });
  } catch (err: any) {
    console.warn('MongoDB SocialFusion upsert warning:', err?.message || err);
  }
}

export async function fetchSocialFusionsFromMongo(filter: Record<string, any> = {}): Promise<any[]> {
  if (!isMongoConnected()) return [];
  try {
    return await SocialFusionModel.find(filter).lean();
  } catch (err: any) {
    console.warn('MongoDB SocialFusion fetch warning:', err?.message || err);
    return [];
  }
}

export async function markSocialFusionsDeletedInMongo(filter: Record<string, any>): Promise<void> {
  if (!isMongoConnected()) return;
  try {
    await SocialFusionModel.updateMany(filter, { $set: { deleted: true } });
  } catch (err: any) {
    console.warn('MongoDB SocialFusion delete warning:', err?.message || err);
  }
}

export async function upsertNotificationReadToMongo(viewerKey: string, lastSeenIso: string): Promise<void> {
  if (!isMongoConnected() || !viewerKey) return;
  try {
    await SocialNotificationReadModel.findByIdAndUpdate(
      viewerKey,
      { $set: { viewer_key: viewerKey, last_seen_at: lastSeenIso } },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB NotificationRead upsert warning:', err?.message || err);
  }
}

export async function fetchNotificationReadFromMongo(viewerKey: string): Promise<string | null> {
  if (!isMongoConnected() || !viewerKey) return null;
  try {
    const doc = await SocialNotificationReadModel.findById(viewerKey).lean<{ last_seen_at?: string } | null>();
    return doc?.last_seen_at || null;
  } catch {
    return null;
  }
}

export async function upsertPingCallToMongo(callDoc: {
  id: string;
  caller_key: string;
  callee_key: string;
  call_type: string;
  status: string;
  offer_sdp?: string | null;
  answer_sdp?: string | null;
  caller_ice?: any[];
  callee_ice?: any[];
  caller_name?: string;
  callee_name?: string;
  started_at?: string;
  answered_at?: string | null;
  ended_at?: string | null;
  updated_at?: string;
}): Promise<void> {
  if (!isMongoConnected() || !callDoc?.id) return;
  try {
    await PingCallModel.findOneAndUpdate(
      { id: callDoc.id },
      {
        $set: {
          ...callDoc,
          updated_at: callDoc.updated_at || new Date().toISOString(),
          updated_at_ms: Date.now()
        }
      },
      { upsert: true }
    );
  } catch (err: any) {
    console.warn('MongoDB PingCall upsert warning:', err?.message || err);
  }
}

export async function expireRingingPingCallsInMongo(callerKey: string, calleeKey: string): Promise<void> {
  if (!isMongoConnected()) return;
  try {
    const nowIso = new Date().toISOString();
    await PingCallModel.updateMany(
      {
        status: 'ringing',
        $or: [
          { caller_key: callerKey, callee_key: calleeKey },
          { caller_key: calleeKey, callee_key: callerKey },
          { caller_key: callerKey },
          { callee_key: calleeKey }
        ]
      },
      { $set: { status: 'missed', ended_at: nowIso, updated_at: nowIso, updated_at_ms: Date.now() } }
    );
  } catch (err: any) {
    console.warn('MongoDB PingCall expire warning:', err?.message || err);
  }
}

export async function appendPingCallIceInMongo(
  callId: string,
  field: 'caller_ice' | 'callee_ice',
  candidate: any
): Promise<void> {
  if (!isMongoConnected() || !callId || !candidate) return;
  const list = Array.isArray(candidate) ? candidate.filter(Boolean) : [candidate];
  if (list.length === 0) return;
  try {
    const nowIso = new Date().toISOString();
    await PingCallModel.updateOne(
      { id: callId },
      {
        $push: { [field]: { $each: list, $slice: -60 } },
        $set: { updated_at: nowIso, updated_at_ms: Date.now() }
      }
    );
  } catch (err: any) {
    console.warn('MongoDB PingCall ICE append warning:', err?.message || err);
  }
}

export async function updatePingCallInMongo(callId: string, setFields: Record<string, any>): Promise<void> {
  if (!isMongoConnected() || !callId) return;
  try {
    await PingCallModel.updateOne(
      { id: callId },
      { $set: { ...setFields, updated_at: new Date().toISOString(), updated_at_ms: Date.now() } }
    );
  } catch (err: any) {
    console.warn('MongoDB PingCall update warning:', err?.message || err);
  }
}

export async function fetchPingCallByIdFromMongo(callId: string): Promise<any | null> {
  if (!isMongoConnected() || !callId) return null;
  try {
    return await PingCallModel.findOne({ id: callId }).lean();
  } catch {
    return null;
  }
}

export async function fetchIncomingPingCallFromMongo(calleeKey: string): Promise<any | null> {
  if (!isMongoConnected() || !calleeKey) return null;
  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const docs = await PingCallModel.find({
      callee_key: calleeKey,
      status: 'ringing',
      updated_at_ms: { $gte: nowMs - 180_000 }
    })
      .sort({ started_at: -1, updated_at_ms: -1 })
      .limit(5)
      .lean();

    const expiredIds: string[] = [];
    let validDoc: any = null;
    for (const doc of docs as any[]) {
      const startedMs = Date.parse(String(doc.started_at || doc.updated_at || ''));
      const ageMs = Number.isFinite(startedMs) ? nowMs - startedMs : nowMs - Number(doc.updated_at_ms || 0);
      if (doc.ended_at || !Number.isFinite(ageMs) || ageMs >= 45_000 || ageMs < -30_000) {
        if (doc.id) expiredIds.push(doc.id);
      } else if (!validDoc) {
        validDoc = doc;
      } else if (doc.id) {
        expiredIds.push(doc.id);
      }
    }
    if (expiredIds.length > 0) {
      await PingCallModel.updateMany(
        { id: { $in: expiredIds }, status: 'ringing' },
        { $set: { status: 'missed', ended_at: nowIso, updated_at: nowIso, updated_at_ms: nowMs } }
      ).catch(() => { });
    }
    return validDoc;
  } catch {
    return null;
  }
}

export async function fetchRecentMissedPingCallsFromMongo(calleeKey: string): Promise<any[]> {
  if (!isMongoConnected() || !calleeKey) return [];
  try {
    return await PingCallModel.find({
      callee_key: calleeKey,
      status: 'missed'
    })
      .sort({ updated_at_ms: -1 })
      .limit(15)
      .lean();
  } catch {
    return [];
  }
}
