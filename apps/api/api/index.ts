import { app, ensureAppReady } from '../src/server';
import { flushDbSync, syncLatestFromMongoIfNewer } from '../src/db';
import { connectMongoDB, isMongoConnected } from '../src/mongooseDb';

export default async function handler(req: any, res: any) {
  try {
    const url = String(req?.url || '');
    const method = String(req?.method || 'GET').toUpperCase();
    const isReadOnly = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    const isFastMediaAsset =
      isReadOnly &&
      (url.startsWith('/storage/thumbnails/') ||
        url.startsWith('/storage/previews/') ||
        url.startsWith('/api/v1/storage/thumbnails/') ||
        url.startsWith('/api/v1/storage/previews/') ||
        url.startsWith('/api/v1/social/qr') ||
        url.includes('/stream'));

    if (!isFastMediaAsset) {
      await ensureAppReady();
      if (!isReadOnly) {
        if (!isMongoConnected()) {
          await connectMongoDB();
        }
        await syncLatestFromMongoIfNewer(false);
      } else {
        await syncLatestFromMongoIfNewer(false);
      }
    }

    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      app(req, res);
    });
    if (!isReadOnly) {
      await flushDbSync();
    }
  } catch (err: any) {
    console.error('Vercel API handler error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Internal Server Error' });
    }
  }
}
