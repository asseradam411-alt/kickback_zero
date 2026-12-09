import { useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext.tsx';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
}

export function AccountModal({ open, onClose }: AccountModalProps) {
  const {
    profile,
    recentRuns,
    authLoading,
    authError,
    clearAuthError,
    signInWithGoogle,
    registerWithUsername,
    loginWithUsername,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const ok =
      mode === 'register'
        ? await registerWithUsername(username, password)
        : await loginWithUsername(username, password);
    if (ok) {
      setPassword('');
    }
  };

  const handleGoogleClick = async () => {
    await signInWithGoogle();
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
      <div
        className="pixel-frame bg-[#18100d] w-full max-w-md p-6 max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="account-modal-title" className="font-pixel text-xl text-[#fef3c7]">
            {profile ? 'Pilot Profile' : 'Pilot Sign In'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="pixel-btn px-2.5 py-1 bg-[#241713] border border-[#4a3228] hover:border-amber-400 text-xs font-hud-mono text-[#e7d8cc]"
          >
            Close
          </button>
        </div>

        {profile ? (
          <div>
            <div className="bg-[#120b09] border border-[#3a261e] p-4 mb-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <div className="text-xs font-hud-mono text-[#b8a496]">USERNAME</div>
                  <div className="font-pixel text-lg text-amber-400">{profile.username}</div>
                </div>
                <span className="text-xs font-hud-mono text-[#b8a496]">
                  {profile.authProvider === 'google' ? 'Google Account' : 'Username Account'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs font-hud-mono">
                <div className="bg-[#18100d] border border-[#3a261e] p-2.5">
                  <div className="text-[#b8a496]">BEST SCORE</div>
                  <div className="text-base font-bold text-[#fef3c7] tabular-nums">{profile.bestScore}</div>
                </div>
                <div className="bg-[#18100d] border border-[#3a261e] p-2.5">
                  <div className="text-[#b8a496]">BEST WAVE</div>
                  <div className="text-base font-bold text-amber-400 tabular-nums">{profile.bestWave}</div>
                </div>
                <div className="bg-[#18100d] border border-[#3a261e] p-2.5">
                  <div className="text-[#b8a496]">TOTAL KILLS</div>
                  <div className="text-base font-bold text-emerald-400 tabular-nums">{profile.totalKills}</div>
                </div>
                <div className="bg-[#18100d] border border-[#3a261e] p-2.5">
                  <div className="text-[#b8a496]">MISSIONS</div>
                  <div className="text-base font-bold text-[#e7d8cc] tabular-nums">{profile.gamesPlayed}</div>
                </div>
              </div>
            </div>

            {recentRuns.length > 0 && (
              <div className="mb-5">
                <h3 className="text-xs font-hud-mono font-bold text-[#e7d8cc] mb-2">
                  RECENT MISSIONS
                </h3>
                <div className="border border-[#3a261e] bg-[#120b09] divide-y divide-[#2b1c17]">
                  {recentRuns.slice(0, 5).map((run) => (
                    <div
                      key={run.id}
                      className="px-3 py-2 flex items-center justify-between text-xs font-hud-mono"
                    >
                      <span className="text-[#fef3c7] tabular-nums">
                        Score {run.score} · Wave {run.wave}
                      </span>
                      <span className="text-[#b8a496] tabular-nums">{run.kills} kills</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              disabled={authLoading}
              className="pixel-btn w-full py-2.5 bg-[#241713] hover:bg-[#32201a] border-2 border-[#4a3228] text-xs font-hud-mono font-bold text-red-300"
            >
              {authLoading ? 'Signing out...' : 'Sign Out'}
            </button>
          </div>
        ) : (
          <div>
            {/* Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={authLoading}
              className="pixel-btn w-full py-3 px-4 bg-white hover:bg-slate-100 text-slate-900 font-sans text-sm font-semibold border-2 border-slate-300 flex items-center justify-center gap-2.5 mb-5"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.4 7.3 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.7c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.3 0 3.2 2.6 1.2 6.6l4 3.1c1-2.9 3.7-5 6.8-5z"
                />
              </svg>
              <span>Sign in with Google</span>
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="h-px flex-1 bg-[#3a261e]" />
              <span className="text-xs font-hud-mono text-[#b8a496]">OR USERNAME &amp; PASSWORD</span>
              <div className="h-px flex-1 bg-[#3a261e]" />
            </div>

            {/* Mode switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#120b09] border border-[#3a261e] mb-4">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  clearAuthError();
                }}
                className={`py-2 text-xs font-hud-mono font-bold transition-colors ${
                  mode === 'login' ? 'bg-[#2a1b15] text-amber-400' : 'text-[#b8a496] hover:text-[#fef3c7]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  clearAuthError();
                }}
                className={`py-2 text-xs font-hud-mono font-bold transition-colors ${
                  mode === 'register' ? 'bg-[#2a1b15] text-amber-400' : 'text-[#b8a496] hover:text-[#fef3c7]'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="pilot-username"
                  className="block text-xs font-hud-mono text-[#e7d8cc] mb-1"
                >
                  Username
                </label>
                <input
                  id="pilot-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="pilot_01"
                  required
                  minLength={3}
                  maxLength={24}
                  className="w-full px-3 py-2.5 bg-[#120b09] border-2 border-[#4a3228] focus:border-amber-400 outline-none text-sm text-[#fef3c7] font-hud-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="pilot-password"
                  className="block text-xs font-hud-mono text-[#e7d8cc] mb-1"
                >
                  Password
                </label>
                <input
                  id="pilot-password"
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  minLength={6}
                  maxLength={72}
                  className="w-full px-3 py-2.5 bg-[#120b09] border-2 border-[#4a3228] focus:border-amber-400 outline-none text-sm text-[#fef3c7] font-hud-mono"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  className="bg-red-950/60 border border-red-500/70 px-3 py-2 text-xs text-red-200"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="pixel-btn w-full py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#120b09] font-pixel text-xs font-bold border-2 border-amber-300"
              >
                {authLoading
                  ? 'Please wait...'
                  : mode === 'register'
                    ? 'Create Pilot Account'
                    : 'Sign In'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
