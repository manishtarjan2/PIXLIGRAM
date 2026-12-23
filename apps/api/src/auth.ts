import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

const JWT_SECRET = process.env.JWT_SECRET || 'pixnex_super_secret_jwt_key_2026';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'photographer' | 'uploader' | 'customer';
  eventId?: string; // For customer login specific to an event
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function generateToken(payload: AuthUser, expiresIn = '30d'): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn } as any);
}

export function verifyToken(token: string): AuthUser | null {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthUser;
  } catch (err) {
    return null;
  }
}

export interface FaceMatchPayload {
  kind: 'face_match';
  guestToken: string;
  eventId: string;
  matchedMediaIds: string[];
}

export function generateFaceMatchToken(payload: {
  guestToken: string;
  eventId: string;
  matchedMediaIds: string[];
}): string {
  return jwt.sign(
    {
      kind: 'face_match',
      guestToken: payload.guestToken,
      eventId: payload.eventId,
      matchedMediaIds: payload.matchedMediaIds
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function verifyFaceMatchToken(token: string): FaceMatchPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    if (decoded?.kind === 'face_match' && decoded.eventId && Array.isArray(decoded.matchedMediaIds)) {
      return decoded as FaceMatchPayload;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractTokenUser(req: Request): AuthUser | null {
  const authHeader = req.headers.authorization;
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (typeof req.query.token === 'string' && req.query.token.trim()) {
    token = req.query.token.trim();
  }
  if (!token) return null;
  return verifyToken(token);
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const user = extractTokenUser(req);
  if (!user) {
    const authHeader = req.headers.authorization;
    const hasToken = (authHeader && authHeader.startsWith('Bearer ')) || Boolean(req.query.token);
    if (!hasToken) {
      return res.status(401).json({ error: 'Authentication token required. Please sign in.' });
    }
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }

  req.user = user;
  next();
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access denied: insufficient permissions' });
    }
    next();
  };
}
