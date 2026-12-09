import { desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { gameRuns, users } from './schema.ts';

export interface PublicUserProfile {
  id: number;
  uid: string;
  username: string;
  email: string | null;
  authProvider: string;
  bestScore: number;
  bestWave: number;
  totalKills: number;
  gamesPlayed: number;
  createdAt: Date;
}

export interface GameRunInput {
  score: number;
  wave: number;
  kills: number;
  shotsFired: number;
  durationSeconds: number;
}

const publicUserFields = {
  id: users.id,
  uid: users.uid,
  username: users.username,
  email: users.email,
  authProvider: users.authProvider,
  bestScore: users.bestScore,
  bestWave: users.bestWave,
  totalKills: users.totalKills,
  gamesPlayed: users.gamesPlayed,
  createdAt: users.createdAt,
};

function sanitizeUsernameBase(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 14) || 'pilot';
}

export async function getOrCreateGoogleUser(
  uid: string,
  email: string | null,
  displayName?: string | null
): Promise<PublicUserProfile> {
  try {
    const existing = await db
      .select(publicUserFields)
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      if (email && existing[0].email !== email) {
        const updated = await db
          .update(users)
          .set({ email, updatedAt: new Date() })
          .where(eq(users.uid, uid))
          .returning(publicUserFields);
        return updated[0];
      }
      return existing[0];
    }

    const base = sanitizeUsernameBase(displayName || (email ? email.split('@')[0] : 'pilot'));
    const suffix = uid.slice(-4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
    const candidateUsername = `${base}_${suffix}`;

    const inserted = await db
      .insert(users)
      .values({
        uid,
        username: candidateUsername,
        email,
        passwordHash: null,
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning(publicUserFields);

    return inserted[0];
  } catch (error) {
    console.error('Failed to get or create Google user:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function getUserByUid(uid: string): Promise<PublicUserProfile | null> {
  try {
    const rows = await db
      .select(publicUserFields)
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to query user by uid:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function getLocalUserAuthRecord(username: string) {
  try {
    const rows = await db
      .select({
        id: users.id,
        uid: users.uid,
        username: users.username,
        email: users.email,
        passwordHash: users.passwordHash,
        authProvider: users.authProvider,
        bestScore: users.bestScore,
        bestWave: users.bestWave,
        totalKills: users.totalKills,
        gamesPlayed: users.gamesPlayed,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Failed to lookup user by username:', error);
    throw new Error('Failed to sign in.', { cause: error });
  }
}

export async function createLocalUser(
  uid: string,
  username: string,
  passwordHash: string
): Promise<PublicUserProfile> {
  try {
    const inserted = await db
      .insert(users)
      .values({
        uid,
        username,
        email: null,
        passwordHash,
        authProvider: 'local',
      })
      .returning(publicUserFields);
    return inserted[0];
  } catch (error: unknown) {
    const pgCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (pgCode === '23505') {
      throw new Error('USERNAME_TAKEN', { cause: error });
    }
    console.error('Failed to create local user:', error);
    throw new Error('Failed to create account.', { cause: error });
  }
}

export async function recordGameRunForUid(uid: string, input: GameRunInput) {
  try {
    const userRows = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (userRows.length === 0) {
      throw new Error('USER_NOT_FOUND');
    }

    const userId = userRows[0].id;

    const [insertedRun] = await db
      .insert(gameRuns)
      .values({
        userId,
        score: input.score,
        wave: input.wave,
        kills: input.kills,
        shotsFired: input.shotsFired,
        durationSeconds: input.durationSeconds,
      })
      .returning();

    const [updatedProfile] = await db
      .update(users)
      .set({
        bestScore: sql`GREATEST(${users.bestScore}, ${input.score})`,
        bestWave: sql`GREATEST(${users.bestWave}, ${input.wave})`,
        totalKills: sql`${users.totalKills} + ${input.kills}`,
        gamesPlayed: sql`${users.gamesPlayed} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning(publicUserFields);

    return {
      run: insertedRun,
      profile: updatedProfile,
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'USER_NOT_FOUND') {
      throw error;
    }
    console.error('Failed to record game run:', error);
    throw new Error('Failed to save mission telemetry.', { cause: error });
  }
}

export async function getUserRecentRuns(uid: string, limitCount = 10) {
  try {
    const rows = await db
      .select({
        id: gameRuns.id,
        score: gameRuns.score,
        wave: gameRuns.wave,
        kills: gameRuns.kills,
        shotsFired: gameRuns.shotsFired,
        durationSeconds: gameRuns.durationSeconds,
        createdAt: gameRuns.createdAt,
      })
      .from(gameRuns)
      .innerJoin(users, eq(gameRuns.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(gameRuns.createdAt))
      .limit(limitCount);
    return rows;
  } catch (error) {
    console.error('Failed to load recent runs:', error);
    throw new Error('Failed to load run history.', { cause: error });
  }
}

export async function getLeaderboard(limitCount = 15) {
  try {
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        authProvider: users.authProvider,
        bestScore: users.bestScore,
        bestWave: users.bestWave,
        totalKills: users.totalKills,
        gamesPlayed: users.gamesPlayed,
      })
      .from(users)
      .orderBy(desc(users.bestScore), desc(users.bestWave))
      .limit(limitCount);
    return rows;
  } catch (error) {
    console.error('Failed to fetch leaderboard:', error);
    throw new Error('Failed to load leaderboard.', { cause: error });
  }
}
