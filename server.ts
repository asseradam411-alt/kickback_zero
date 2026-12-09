import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  createLocalUser,
  getLeaderboard,
  getLocalUserAuthRecord,
  getOrCreateGoogleUser,
  getUserByUid,
  getUserRecentRuns,
  recordGameRunForUid,
} from './src/db/users.ts';
import {
  hashPassword,
  signLocalSessionToken,
  validateUsernameAndPassword,
  verifyPassword,
} from './src/lib/auth-crypto.ts';
import { AuthRequest, requireAuth } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/register', async (req, res) => {
    const check = validateUsernameAndPassword(req.body?.username, req.body?.password);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    try {
      const passwordHash = await hashPassword(check.password);
      const uid = `local:${crypto.randomUUID()}`;
      const profile = await createLocalUser(uid, check.username, passwordHash);
      const token = signLocalSessionToken(profile.uid, profile.username);
      return res.status(201).json({ token, profile });
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
        return res.status(409).json({ error: 'That username is already taken.' });
      }
      console.error('Register error:', error);
      return res.status(500).json({ error: 'Failed to create account.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const check = validateUsernameAndPassword(req.body?.username, req.body?.password);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    try {
      const record = await getLocalUserAuthRecord(check.username);
      if (!record || record.authProvider !== 'local' || !record.passwordHash) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      const valid = await verifyPassword(check.password, record.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      const token = signLocalSessionToken(record.uid, record.username);
      const profile = {
        id: record.id,
        uid: record.uid,
        username: record.username,
        email: record.email,
        authProvider: record.authProvider,
        bestScore: record.bestScore,
        bestWave: record.bestWave,
        totalKills: record.totalKills,
        gamesPlayed: record.gamesPlayed,
        createdAt: record.createdAt,
      };
      return res.json({ token, profile });
    } catch (error) {
      console.error('Login error:', error);
      return res.status(500).json({ error: 'Failed to sign in.' });
    }
  });

  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    const principal = req.principal!;
    try {
      const profile =
        principal.authProvider === 'google'
          ? await getOrCreateGoogleUser(principal.uid, principal.email, principal.displayName)
          : await getUserByUid(principal.uid);

      if (!profile) {
        return res.status(404).json({ error: 'User profile not found.' });
      }

      const recentRuns = await getUserRecentRuns(profile.uid, 8);
      return res.json({ profile, recentRuns });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to load profile.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/runs', requireAuth, async (req: AuthRequest, res) => {
    const principal = req.principal!;
    const score = Number(req.body?.score);
    const wave = Number(req.body?.wave);
    const kills = Number(req.body?.kills);
    const shotsFired = Number(req.body?.shotsFired);
    const durationSeconds = Number(req.body?.durationSeconds);

    if (
      !Number.isInteger(score) || score < 0 || score > 10_000_000 ||
      !Number.isInteger(wave) || wave < 1 || wave > 1000 ||
      !Number.isInteger(kills) || kills < 0 || kills > 100_000 ||
      !Number.isInteger(shotsFired) || shotsFired < 0 || shotsFired > 1_000_000 ||
      !Number.isInteger(durationSeconds) || durationSeconds < 0 || durationSeconds > 86_400
    ) {
      return res.status(400).json({ error: 'Invalid mission telemetry values.' });
    }

    try {
      if (principal.authProvider === 'google') {
        await getOrCreateGoogleUser(principal.uid, principal.email, principal.displayName);
      }
      const saved = await recordGameRunForUid(principal.uid, {
        score,
        wave,
        kills,
        shotsFired,
        durationSeconds,
      });
      const recentRuns = await getUserRecentRuns(principal.uid, 8);
      return res.status(201).json({ ...saved, recentRuns });
    } catch (error: unknown) {
      if (error instanceof Error && error.message === 'USER_NOT_FOUND') {
        return res.status(404).json({ error: 'User profile not found.' });
      }
      const message = error instanceof Error ? error.message : 'Failed to save run.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/api/leaderboard', async (_req, res) => {
    try {
      const entries = await getLeaderboard(15);
      return res.json({ entries });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to load leaderboard.';
      return res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kickback Zero server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
