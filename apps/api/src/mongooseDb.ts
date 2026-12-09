import mongoose, { Schema } from 'mongoose';
import dns from 'dns';
import dotenv from 'dotenv';

dotenv.config();

// Ensure SRV records resolve cleanly on Windows environments
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (e) {
  // Ignore if not permitted
}

// 1. SCHEMAS & MODELS
const UserSchema = new Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  mobile: { type: String },
  password_hash: { type: String, required: true },
  role: { type: String, required: true, enum: ['admin', 'photographer', 'uploader', 'customer'] },
  status: { type: String, default: 'active' },
  created_at: { type: Date, default: Date.now }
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
  photographer_id: { type: String, required: true },
  customer_user_id: { type: String },
  title: { type: String, required: true },
  event_date: { type: String, required: true },
  type: { type: String, required: true },
  venue: { type: String },
  status: { type: String, default: 'draft' },
  package_id: { type: String },
  customer_password_hash: { type: String },
  retention_until: { type: Date },
  created_at: { type: Date, default: Date.now }
});

const MediaAssetSchema = new Schema({
  id: { type: String, required: true, unique: true },
  event_id: { type: String, required: true },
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
  processing_status: { type: String, default: 'ready' },
  download_price: { type: Number, default: 3.0 },
  created_at: { type: Date, default: Date.now }
});

const GuestShareSchema = new Schema({
  id: { type: String, required: true, unique: true },
  event_id: { type: String, required: true },
  token: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  can_view_photos: { type: Number, default: 1 },
  can_view_videos: { type: Number, default: 1 },
  can_download: { type: Number, default: 1 },
  expires_at: { type: Date },
  revoked_at: { type: Date },
  created_by: { type: String, required: true },
  created_at: { type: Date, default: Date.now }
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

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const PhotographerProfileModel = mongoose.models.PhotographerProfile || mongoose.model('PhotographerProfile', PhotographerProfileSchema);
export const PackageModel = mongoose.models.Package || mongoose.model('Package', PackageSchema);
export const EventModel = mongoose.models.Event || mongoose.model('Event', EventSchema);
export const MediaAssetModel = mongoose.models.MediaAsset || mongoose.model('MediaAsset', MediaAssetSchema);
export const GuestShareModel = mongoose.models.GuestShare || mongoose.model('GuestShare', GuestShareSchema);
export const OrderModel = mongoose.models.Order || mongoose.model('Order', OrderSchema);
export const DownloadEntitlementModel = mongoose.models.DownloadEntitlement || mongoose.model('DownloadEntitlement', DownloadEntitlementSchema);
export const AuditLogModel = mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema);

let isConnected = false;

export async function connectMongoDB(): Promise<boolean> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log('ℹ️  No MONGODB_URI configured in environment.');
    return false;
  }

  try {
    console.log('🔌 Connecting to MongoDB Atlas...');
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
    isConnected = true;
    console.log('🍃 MongoDB Atlas connected successfully to database:', mongoose.connection.name);
    return true;
  } catch (err: any) {
    console.error('⚠️  MongoDB Atlas Connection Notice:', err.message);
    return false;
  }
}

export function isMongoConnected(): boolean {
  return isConnected && mongoose.connection.readyState === 1;
}
