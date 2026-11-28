export interface User {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  role: 'admin' | 'photographer' | 'uploader' | 'customer';
  created_at: string;
  status: 'active' | 'suspended';
}

export interface PhotographerProfile {
  user_id: string;
  studio_name: string;
  verification_status: 'verified' | 'pending' | 'unverified';
  business_details?: string;
}

export type EventStatus = 
  | 'draft' 
  | 'awaiting_payment' 
  | 'uploading' 
  | 'processing' 
  | 'ready' 
  | 'published' 
  | 'suspended' 
  | 'expired' 
  | 'archived';

export interface Event {
  id: string;
  public_event_code: string;
  photographer_id: string;
  customer_user_id?: string;
  title: string;
  event_date: string;
  type: string;
  venue?: string;
  status: EventStatus;
  package_id?: string;
  customer_access_code?: string;
  retention_until?: string;
  created_at: string;
}

export interface Package {
  id: string;
  name: string;
  price: number; // in INR
  storage_quota_gb: number;
  file_limit: number;
  retention_days: number;
  active: boolean;
}

export interface MediaAsset {
  id: string;
  event_id: string;
  uploaded_by: string;
  object_key: string;
  original_filename: string;
  type: 'photo' | 'video';
  mime_type: string;
  size: number;
  width?: number;
  height?: number;
  thumbnail_key?: string;
  preview_key?: string;
  processing_status: 'pending' | 'processing' | 'ready' | 'failed';
  download_price: number; // ₹3 default
  created_at: string;
}

export interface GuestShare {
  id: string;
  event_id: string;
  token: string;
  title: string;
  can_view_photos: boolean;
  can_view_videos: boolean;
  can_download: boolean;
  expires_at?: string;
  revoked_at?: string;
  created_by: string;
  created_at: string;
}

export interface Order {
  id: string;
  buyer_id?: string;
  event_id: string;
  order_type: 'event_package' | 'photo_download';
  amount: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  gateway: string;
  gateway_reference?: string;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  media_asset_id: string;
  unit_price: number;
}

export interface DownloadEntitlement {
  id: string;
  order_item_id: string;
  media_asset_id: string;
  token: string;
  download_count: number;
  expires_at: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id?: string;
  action: string;
  target_type: string;
  target_id: string;
  reason?: string;
  timestamp: string;
}
