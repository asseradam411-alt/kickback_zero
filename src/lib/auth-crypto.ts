import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = (await scryptAsync(password, salt, 64)) as Buffer;
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export interface LocalSessionPayload {
  uid: string;
  username: string;
  exp: number;
}

const SESSION_PREFIX = 'kz1.';

export function signLocalSessionToken(uid: string, username: string, ttlSeconds = 60 * 60 * 24 * 7): string {
  const payload: LocalSessionPayload = {
    uid,
    username,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${SESSION_PREFIX}${encoded}.${sig}`;
}

export function verifyLocalSessionToken(token: string): LocalSessionPayload | null {
  if (!token.startsWith(SESSION_PREFIX)) return null;
  const body = token.slice(SESSION_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = body.slice(0, dotIdx);
  const providedSig = body.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as LocalSessionPayload;
    if (!parsed.uid || !parsed.username || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function validateUsernameAndPassword(
  usernameRaw: unknown,
  passwordRaw: unknown
): { ok: true; username: string; password: string } | { ok: false; error: string } {
  if (typeof usernameRaw !== 'string' || typeof passwordRaw !== 'string') {
    return { ok: false, error: 'Username and password are required.' };
  }
  const username = usernameRaw.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return {
      ok: false,
      error: 'Username must be 3–24 characters using letters, numbers, or underscores.',
    };
  }
  if (passwordRaw.length < 6 || passwordRaw.length > 72) {
    return {
      ok: false,
      error: 'Password must be between 6 and 72 characters.',
    };
  }
  return { ok: true, username, password: passwordRaw };
}
