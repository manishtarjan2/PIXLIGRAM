// Generate realistic sample wedding and event media for demo
import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import { db } from './db';
import { MEDIA_SCOPE_DIRS, collectMongoBlob, PendingMongoBlob } from './media';
import { isMongoConnected, saveMediaBlobsBulk } from './mongooseDb';

const SAMPLE_PHOTOS = [
  { name: 'Haldi_Ceremony_Rituals_01.jpg', tag: 'Haldi', color: '#f59e0b', text: 'Haldi Ceremony' },
  { name: 'Mehndi_Design_Bridal_02.jpg', tag: 'Mehndi', color: '#10b981', text: 'Bridal Mehndi' },
  { name: 'Sangeet_Night_Dance_03.jpg', tag: 'Sangeet', color: '#8b5cf6', text: 'Sangeet Night Party' },
  { name: 'Varmala_Stage_Celebration_04.jpg', tag: 'Wedding', color: '#ef4444', text: 'Varmala and Pheras' },
  { name: 'Family_Portraits_Stage_05.jpg', tag: 'Family', color: '#06b6d4', text: 'Family and Relatives' },
  { name: 'Reception_Evening_Gala_06.jpg', tag: 'Reception', color: '#ec4899', text: 'Grand Reception' }
];

export async function generateDemoMediaAssets() {
  const eventId = 'evt_demo_1';

  // On serverless cold starts, skip heavy SVG rasterization if demo assets are already seeded in DB
  if (process.env.VERCEL) {
    try {
      const cntRow = db.prepare("SELECT COUNT(*) as cnt FROM media_assets WHERE id LIKE 'med_demo_%'").get() as { cnt: number } | null;
      if ((cntRow?.cnt || 0) >= SAMPLE_PHOTOS.length) {
        return;
      }
    } catch { }
  }

  const pendingDemoBlobs: PendingMongoBlob[] = [];

  for (let i = 0; i < SAMPLE_PHOTOS.length; i++) {
    const item = SAMPLE_PHOTOS[i];
    const mediaId = `med_demo_${i + 1}`;
    const origKey = `demo_orig_${i + 1}.jpg`;
    const thumbKey = `demo_thumb_${i + 1}.webp`;
    const previewKey = `demo_preview_${i + 1}.webp`;

    const destOrig = path.join(MEDIA_SCOPE_DIRS.events.originals, origKey);
    const destThumb = path.join(MEDIA_SCOPE_DIRS.events.thumbnails, thumbKey);
    const destPreview = path.join(MEDIA_SCOPE_DIRS.events.previews, previewKey);

    // Only create if missing
    if (!fs.existsSync(destOrig)) {
      const svgOriginal = `
        <svg width="1920" height="1280" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="g${i}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#0f172a" />
              <stop offset="50%" stop-color="${item.color}" stop-opacity="0.6"/>
              <stop offset="100%" stop-color="#020617" />
            </linearGradient>
          </defs>
          <rect width="100%" height="100%" fill="url(#g${i})" />
          <circle cx="960" cy="540" r="300" fill="${item.color}" opacity="0.3" filter="blur(40px)" />
          <text x="960" y="580" font-family="'Segoe UI', Roboto, sans-serif" font-size="72" font-weight="bold" fill="#ffffff" text-anchor="middle">
            ${item.text}
          </text>
          <text x="960" y="660" font-family="'Segoe UI', Roboto, sans-serif" font-size="32" fill="#cbd5e1" text-anchor="middle">
            Rohan and Priya Wedding - Royal Heritage Studio
          </text>
          <text x="960" y="1200" font-family="monospace" font-size="24" fill="#94a3b8" text-anchor="middle">
            ORIGINAL HIGH-RES CAPTURE [1920x1280 24-bit RAW]
          </text>
        </svg>
      `;

      const svgPreview = `
        <svg width="1200" height="800" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="gp${i}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#0f172a" />
              <stop offset="50%" stop-color="${item.color}" stop-opacity="0.6"/>
              <stop offset="100%" stop-color="#020617" />
            </linearGradient>
          </defs>
          <rect width="100%" height="100%" fill="url(#gp${i})" />
          <text x="600" y="380" font-family="sans-serif" font-size="52" font-weight="bold" fill="#ffffff" text-anchor="middle">
            ${item.text}
          </text>
          <g transform="rotate(-25 600 400)">
            <rect x="80" y="345" width="1040" height="105" fill="rgba(0,0,0,0.62)" rx="12"/>
            <text x="600" y="395" font-family="Arial, Helvetica, sans-serif" font-size="38" font-weight="900" fill="rgba(255,255,255,0.85)" text-anchor="middle" letter-spacing="8">
              PIXLIGRAM
            </text>
            <text x="600" y="432" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="700" fill="rgba(226,232,240,0.75)" text-anchor="middle" letter-spacing="4">
              PREVIEW - RS 3 TO DOWNLOAD
            </text>
          </g>
        </svg>
      `;

      try {
        await sharp(Buffer.from(svgOriginal)).jpeg({ quality: 90 }).toFile(destOrig);
        await sharp(Buffer.from(svgPreview)).webp({ quality: 75 }).toFile(destPreview);
        await sharp(destPreview).resize({ width: 400 }).webp({ quality: 70 }).toFile(destThumb);
      } catch (err) {
        console.warn(`Demo media sharp generation skipped for ${item.name}:`, err);
      }
    }

    if (isMongoConnected()) {
      const bOrig = await collectMongoBlob('events', 'originals', origKey, destOrig, 'image/jpeg');
      const bThumb = await collectMongoBlob('events', 'thumbnails', thumbKey, destThumb, 'image/webp');
      const bPrev = await collectMongoBlob('events', 'previews', previewKey, destPreview, 'image/webp');
      if (bOrig) pendingDemoBlobs.push(bOrig);
      if (bThumb) pendingDemoBlobs.push(bThumb);
      if (bPrev) pendingDemoBlobs.push(bPrev);
    }

    const origStat = fs.existsSync(destOrig) ? fs.statSync(destOrig) : { size: 2450000 };

    db.prepare(`
      INSERT OR REPLACE INTO media_assets (
        id, event_id, uploaded_by, object_key, original_filename, type, mime_type, size,
        width, height, thumbnail_key, preview_key, processing_status, download_price
      ) VALUES (?, ?, 'usr_photog_1', ?, ?, 'photo', 'image/jpeg', ?, 1920, 1280, ?, ?, 'ready', 3.0)
    `).run(mediaId, eventId, origKey, item.name, origStat.size, thumbKey, previewKey);
  }

  if (pendingDemoBlobs.length > 0 && isMongoConnected()) {
    await saveMediaBlobsBulk(pendingDemoBlobs);
  }
}
