// Seed initial demo event and media assets with cryptographically valid bcrypt hashes
import bcrypt from 'bcryptjs';
import { db } from './db';

export function seedDemoEventAndMedia() {
  const custHash = bcrypt.hashSync('happywedding123', 10);
  const existingEvt = db.prepare('SELECT id, customer_password_hash FROM events WHERE public_event_code = "PX-829104"').get() as any;

  if (!existingEvt) {
    db.prepare(`
      INSERT INTO events (id, public_event_code, photographer_id, title, event_date, type, venue, status, package_id, customer_password_hash)
      VALUES ('evt_demo_1', 'PX-829104', 'usr_photog_1', 'Rohan & Priya Wedding Celebration', '2026-12-15', 'Wedding', 'Grand Oberoi Palace, Jaipur', 'published', 'pkg_standard', ?)
    `).run(custHash);

    // Assign cameraman
    db.prepare(`
      INSERT OR IGNORE INTO uploader_assignments (id, uploader_user_id, event_id, permissions, assigned_by)
      VALUES ('asgn_demo_1', 'usr_uploader_1', 'evt_demo_1', 'upload_only', 'usr_photog_1')
    `).run();

    // Create an initial guest share code
    db.prepare(`
      INSERT OR REPLACE INTO guest_shares (id, event_id, token, title, can_view_photos, can_view_videos, can_download, created_by, revoked_at)
      VALUES ('shr_demo_1', 'evt_demo_1', 'pxg_wedding_guest_sample', 'Relatives & Close Friends', 1, 1, 1, 'usr_photog_1', NULL)
    `).run();
  } else {
    // Ensure real valid bcrypt hash on existing DB record
    db.prepare(`UPDATE events SET customer_password_hash = ? WHERE id = 'evt_demo_1'`).run(custHash);
    db.prepare(`UPDATE guest_shares SET revoked_at = NULL WHERE token = 'pxg_wedding_guest_sample'`).run();
  }
}
