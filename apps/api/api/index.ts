import { app, ensureAppReady } from '../src/server';
import { flushDbSync } from '../src/db';
import { connectMongoDB, isMongoConnected } from '../src/mongooseDb';

export default async function handler(req: any, res: any) {
  try {
    await ensureAppReady();
    if (!isMongoConnected()) {
      await connectMongoDB();
    }
    await new Promise<void>((resolve) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      app(req, res);
    });
    await flushDbSync();
  } catch (err: any) {
    console.error('Vercel API handler error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Internal Server Error' });
    }
  }
}
