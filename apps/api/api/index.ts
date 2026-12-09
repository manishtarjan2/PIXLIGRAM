import { app, ensureAppReady } from '../src/server';
import { flushDbSync } from '../src/db';
import { connectMongoDB, isMongoConnected } from '../src/mongooseDb';

export default async function handler(req: any, res: any) {
  try {
    await ensureAppReady();
    const method = String(req?.method || 'GET').toUpperCase();
    const isReadOnly = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    if (!isReadOnly && !isMongoConnected()) {
      await connectMongoDB();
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
