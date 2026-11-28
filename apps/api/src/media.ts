import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import crypto from 'crypto';

// Tune Sharp for maximum multi-core CPU throughput and low memory footprint
sharp.concurrency(0);
sharp.cache(false);

// Resolve unified uploads folder at d:\PixLix\uploads
const UPLOAD_ROOT = path.resolve(__dirname, '../../../uploads');

export const STORAGE_DIRS = {
  tmp: path.join(UPLOAD_ROOT, 'tmp'),
  originals: path.join(UPLOAD_ROOT, 'originals'),
  thumbnails: path.join(UPLOAD_ROOT, 'thumbnails'),
  previews: path.join(UPLOAD_ROOT, 'previews')
};

// Ensure all upload directories exist immediately
Object.values(STORAGE_DIRS).forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

export class MediaService {
  static async processImage(filePath: string, originalName: string) {
    const ext = path.extname(originalName).toLowerCase() || '.jpg';
    const hash = crypto.randomBytes(16).toString('hex');
    const baseKey = `${Date.now()}_${hash}`;
    const origKey = `${baseKey}_orig${ext}`;
    const thumbKey = `${baseKey}_thumb.webp`;
    const previewKey = `${baseKey}_preview.webp`;

    const destOrig = path.join(STORAGE_DIRS.originals, origKey);
    const destThumb = path.join(STORAGE_DIRS.thumbnails, thumbKey);
    const destPreview = path.join(STORAGE_DIRS.previews, previewKey);

    // 1. Preserve 100% untouched original master photo (zero quality loss, exact camera bytes & EXIF)
    try {
      await fs.promises.rename(filePath, destOrig);
    } catch {
      await fs.promises.copyFile(filePath, destOrig);
      await fs.promises.unlink(filePath).catch(() => {});
    }

    // 2. Read into buffer once for high-speed parallel preview & thumbnail generation
    const fileBuffer = await fs.promises.readFile(destOrig);
    const baseImage = sharp(fileBuffer, { failOnError: false }).rotate();
    const metadata = await baseImage.metadata();
    const width = metadata.width || 1920;
    const height = metadata.height || 1080;

    // 3. Fast Parallel Generation of Thumbnail (380px) and Watermarked Preview (1280px)
    // Compressed WebP allows instant, smooth viewing without altering the original master file
    const watermarkSvg = `
      <svg width="640" height="160" xmlns="http://www.w3.org/2000/svg">
        <text x="50%" y="50%" text-anchor="middle" fill="rgba(255,255,255,0.32)" font-size="30" font-family="sans-serif" font-weight="900" letter-spacing="3">
          PIXLIX PREVIEW • ₹3 TO UNLOCK ORIGINAL
        </text>
      </svg>
    `;

    const thumbPromise = baseImage.clone()
      .resize({ width: 380, height: 380, fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 72, effort: 2 })
      .toFile(destThumb);

    const previewPromise = baseImage.clone()
      .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .composite([{ input: Buffer.from(watermarkSvg), gravity: 'center' }])
      .webp({ quality: 80, effort: 2 })
      .toFile(destPreview)
      .catch(() => {
        // Fallback without composite if SVG parsing fails
        return baseImage.clone()
          .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 80, effort: 2 })
          .toFile(destPreview);
      });

    // Run preview and thumbnail generation in parallel
    await Promise.all([thumbPromise, previewPromise]);

    const [origStat, thumbStat, previewStat] = await Promise.all([
      fs.promises.stat(destOrig),
      fs.promises.stat(destThumb),
      fs.promises.stat(destPreview)
    ]);

    return {
      objectKey: origKey,
      thumbnailKey: thumbKey,
      previewKey: previewKey,
      width,
      height,
      originalSize: origStat.size,
      compressedPreviewSize: previewStat.size,
      thumbnailSize: thumbStat.size
    };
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
}
