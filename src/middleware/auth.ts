import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyLocalSessionToken } from '../lib/auth-crypto.ts';

export interface AuthenticatedPrincipal {
  uid: string;
  authProvider: 'google' | 'local';
  email: string | null;
  displayName: string | null;
}

export interface AuthRequest extends Request {
  principal?: AuthenticatedPrincipal;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty token' });
  }

  const localPayload = verifyLocalSessionToken(token);
  if (localPayload) {
    req.principal = {
      uid: localPayload.uid,
      authProvider: 'local',
      email: null,
      displayName: localPayload.username,
    };
    return next();
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.principal = {
      uid: decoded.uid,
      authProvider: 'google',
      email: decoded.email ?? null,
      displayName: typeof decoded.name === 'string' ? decoded.name : null,
    };
    return next();
  } catch (error) {
    console.error('Error verifying authentication token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};
