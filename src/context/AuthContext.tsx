import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';

export interface UserProfile {
  id: number;
  uid: string;
  username: string;
  email: string | null;
  authProvider: string;
  bestScore: number;
  bestWave: number;
  totalKills: number;
  gamesPlayed: number;
  createdAt: string;
}

export interface RunHistoryRow {
  id: number;
  score: number;
  wave: number;
  kills: number;
  shotsFired: number;
  durationSeconds: number;
  createdAt: string;
}

export interface SaveRunPayload {
  score: number;
  wave: number;
  kills: number;
  shotsFired: number;
  durationSeconds: number;
}

interface AuthContextValue {
  profile: UserProfile | null;
  recentRuns: RunHistoryRow[];
  authLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  registerWithUsername: (username: string, password: string) => Promise<boolean>;
  loginWithUsername: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  submitGameRun: (payload: SaveRunPayload) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [recentRuns, setRecentRuns] = useState<RunHistoryRow[]>([]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Store Bearer token strictly in memory (never localStorage or sessionStorage)
  const tokenRef = useRef<string | null>(null);
  const authModeRef = useRef<'none' | 'google' | 'local'>('none');

  const getActiveToken = useCallback(async (): Promise<string | null> => {
    if (authModeRef.current === 'google' && auth.currentUser) {
      const fresh = await auth.currentUser.getIdToken();
      tokenRef.current = fresh;
      return fresh;
    }
    return tokenRef.current;
  }, []);

  const syncMe = useCallback(async (token: string) => {
    const res = await fetch('/api/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to load profile.');
    }
    setProfile(data.profile);
    setRecentRuns(Array.isArray(data.recentRuns) ? data.recentRuns : []);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          authModeRef.current = 'google';
          const idToken = await firebaseUser.getIdToken();
          tokenRef.current = idToken;
          await syncMe(idToken);
        } catch (err) {
          console.error('Failed to sync Google session:', err);
        }
      } else if (authModeRef.current === 'google') {
        authModeRef.current = 'none';
        tokenRef.current = null;
        setProfile(null);
        setRecentRuns([]);
      }
    });
    return unsubscribe;
  }, [syncMe]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      authModeRef.current = 'google';
      const idToken = await cred.user.getIdToken();
      tokenRef.current = idToken;
      await syncMe(idToken);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, [syncMe]);

  const registerWithUsername = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        if (auth.currentUser) {
          await signOut(auth);
        }
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error || 'Could not create account.');
          return false;
        }
        authModeRef.current = 'local';
        tokenRef.current = data.token;
        setProfile(data.profile);
        setRecentRuns([]);
        return true;
      } catch (err: unknown) {
        setAuthError(err instanceof Error ? err.message : 'Network error during registration.');
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    []
  );

  const loginWithUsername = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        if (auth.currentUser) {
          await signOut(auth);
        }
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error || 'Invalid username or password.');
          return false;
        }
        authModeRef.current = 'local';
        tokenRef.current = data.token;
        setProfile(data.profile);
        await syncMe(data.token);
        return true;
      } catch (err: unknown) {
        setAuthError(err instanceof Error ? err.message : 'Network error during sign-in.');
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [syncMe]
  );

  const logout = useCallback(async () => {
    setAuthLoading(true);
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
      authModeRef.current = 'none';
      tokenRef.current = null;
      setProfile(null);
      setRecentRuns([]);
      setAuthError(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const submitGameRun = useCallback(
    async (payload: SaveRunPayload): Promise<boolean> => {
      const token = await getActiveToken();
      if (!token) return false;
      try {
        const res = await fetch('/api/runs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (data.profile) setProfile(data.profile);
        if (Array.isArray(data.recentRuns)) setRecentRuns(data.recentRuns);
        return true;
      } catch {
        return false;
      }
    },
    [getActiveToken]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      profile,
      recentRuns,
      authLoading,
      authError,
      clearAuthError,
      signInWithGoogle,
      registerWithUsername,
      loginWithUsername,
      logout,
      submitGameRun,
    }),
    [
      profile,
      recentRuns,
      authLoading,
      authError,
      clearAuthError,
      signInWithGoogle,
      registerWithUsername,
      loginWithUsername,
      logout,
      submitGameRun,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
