import { db } from './db';
import { v4 as uuidv4 } from 'uuid';
import { MediaService } from './media';

export interface CheckoutResult {
  orderId: string;
  amount: number;
  currency: string;
  gateway: string;
  status: string;
}

export class PaymentService {
  // Configurable default download price in INR (SRS Section 5.5, BR-06)
  static DEFAULT_PHOTO_PRICE = 3.0;
  static DEFAULT_OTHER_PERSON_PRICE = 50.0;

  static getDefaultDownloadPrice(): number {
    try {
      const row = db.prepare("SELECT value FROM app_settings WHERE key = 'default_download_price'").get() as { value?: string } | undefined;
      const parsed = Number(row?.value);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    } catch { }
    return this.DEFAULT_PHOTO_PRICE;
  }

  static getOtherPersonDownloadPrice(): number {
    try {
      const row = db.prepare("SELECT value FROM app_settings WHERE key = 'other_person_download_price'").get() as { value?: string } | undefined;
      const parsed = Number(row?.value);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    } catch { }
    return this.DEFAULT_OTHER_PERSON_PRICE;
  }

  static resolveDownloadUnitPrice(mediaRow: any, matchedMediaIdSet?: Set<string> | null): number {
    const samePersonPrice = Number(mediaRow?.download_price ?? this.getDefaultDownloadPrice());
    if (matchedMediaIdSet === undefined) {
      return samePersonPrice;
    }
    if (matchedMediaIdSet && matchedMediaIdSet.has(mediaRow.id)) {
      return samePersonPrice;
    }
    return this.getOtherPersonDownloadPrice();
  }

  // Create order for Event Package
  static createPackageOrder(photographerId: string, eventId: string, packageId: string) {
    const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(packageId) as any;
    if (!pkg) throw new Error('Invalid package selected');

    const orderId = `ord_pkg_${uuidv4().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO orders (id, buyer_id, event_id, order_type, amount, currency, status, gateway)
      VALUES (?, ?, ?, 'event_package', ?, 'INR', 'pending', 'razorpay_mock')
    `).run(orderId, photographerId, eventId, pkg.price);

    return {
      orderId,
      amount: pkg.price,
      currency: 'INR',
      packageName: pkg.name
    };
  }

  // Create order for Photo Download (₹3 same-person matched default, ₹50 other person)
  static createDownloadOrder(mediaId: string, buyerId: string = 'guest', matchedMediaIdSet?: Set<string> | null) {
    const media = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(mediaId) as any;
    if (!media) throw new Error('Media asset not found');

    const orderId = `ord_dl_${uuidv4().slice(0, 8)}`;
    const price = this.resolveDownloadUnitPrice(media, matchedMediaIdSet);

    db.transaction(() => {
      db.prepare(`
        INSERT INTO orders (id, buyer_id, event_id, order_type, amount, currency, status, gateway)
        VALUES (?, ?, ?, 'photo_download', ?, 'INR', 'pending', 'razorpay_mock')
      `).run(orderId, buyerId, media.event_id, price);

      const orderItemId = `item_${uuidv4().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO order_items (id, order_id, media_asset_id, unit_price)
        VALUES (?, ?, ?, ?)
      `).run(orderItemId, orderId, mediaId, price);
    })();

    return {
      orderId,
      amount: price,
      currency: 'INR',
      mediaId
    };
  }

  // Create order for Batch Photo/Video Download
  static createBatchDownloadOrder(mediaIds: string[], buyerId: string = 'guest', matchedMediaIdSet?: Set<string> | null) {
    const uniqueIds = Array.from(new Set(mediaIds.map(id => String(id || '').trim()).filter(Boolean)));
    if (uniqueIds.length === 0) throw new Error('No media items selected');

    const mediaItems = uniqueIds.map(id => {
      const m = db.prepare('SELECT * FROM media_assets WHERE id = ?').get(id) as any;
      if (!m) throw new Error(`Media asset not found: ${id}`);
      return m;
    });

    const orderId = `ord_dl_${uuidv4().slice(0, 8)}`;
    const eventId = mediaItems[0].event_id;
    const totalAmount = mediaItems.reduce((sum, m) => sum + this.resolveDownloadUnitPrice(m, matchedMediaIdSet), 0);

    db.transaction(() => {
      db.prepare(`
        INSERT INTO orders (id, buyer_id, event_id, order_type, amount, currency, status, gateway)
        VALUES (?, ?, ?, 'photo_download', ?, 'INR', 'pending', 'razorpay_mock')
      `).run(orderId, buyerId, eventId, totalAmount);

      for (const m of mediaItems) {
        const orderItemId = `item_${uuidv4().slice(0, 8)}`;
        const price = this.resolveDownloadUnitPrice(m, matchedMediaIdSet);
        db.prepare(`
          INSERT INTO order_items (id, order_id, media_asset_id, unit_price)
          VALUES (?, ?, ?, ?)
        `).run(orderItemId, orderId, m.id, price);
      }
    })();

    return {
      orderId,
      amount: totalAmount,
      currency: 'INR',
      mediaIds: uniqueIds
    };
  }

  // Handle Idempotent Webhook or Server-to-Server Payment Confirmation (SRS 5.5, BR-07)
  static verifyAndFulfillPayment(orderId: string, gatewayPaymentId: string) {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
    if (!order) throw new Error('Order not found');

    if (order.status === 'paid') {
      return { success: true, message: 'Order already fulfilled (Idempotent)', order };
    }

    db.transaction(() => {
      // 1. Mark Order Paid
      db.prepare(`
        UPDATE orders 
        SET status = 'paid', gateway_reference = ?
        WHERE id = ?
      `).run(gatewayPaymentId, orderId);

      // 2. If it's a package purchase, advance event status
      if (order.order_type === 'event_package') {
        db.prepare(`
          UPDATE events 
          SET status = CASE WHEN status = 'awaiting_payment' THEN 'uploading' ELSE status END
          WHERE id = ?
        `).run(order.event_id);
      }

      // 3. If it's a photo/video download, generate Entitlement & Download Token for every item
      if (order.order_type === 'photo_download') {
        const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId) as any[];
        for (const item of items) {
          const existingEnt = db.prepare('SELECT id FROM download_entitlements WHERE order_item_id = ?').get(item.id);
          if (!existingEnt) {
            const entitlementId = `ent_${uuidv4().slice(0, 8)}`;
            const token = MediaService.generateDownloadToken(entitlementId, item.media_asset_id);
            const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(); // 2 hours

            db.prepare(`
              INSERT INTO download_entitlements (id, order_item_id, media_asset_id, token, download_count, expires_at)
              VALUES (?, ?, ?, ?, 0, ?)
            `).run(entitlementId, item.id, item.media_asset_id, token, expiresAt);
          }
        }
      }

      // Log Audit
      db.prepare(`
        INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, reason)
        VALUES (?, ?, 'PAYMENT_VERIFIED', 'ORDER', ?, ?)
      `).run(`log_${Date.now()}`, order.buyer_id || 'system', orderId, `Paid ${order.amount} ${order.currency}`);
    })();

    return { success: true, orderId, status: 'paid' };
  }
}
