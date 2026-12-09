import type { UserProfile } from '../context/AuthContext.tsx';
import type { HudSnapshot } from '../game/types.ts';

interface StatusModalProps {
  hud: HudSnapshot;
  profile: UserProfile | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onOpenAccount: () => void;
  onOpenLeaderboard: () => void;
}

export function StatusModal({
  hud,
  profile,
  saveStatus,
  onResume,
  onRestart,
  onTitle,
  onOpenAccount,
  onOpenLeaderboard,
}: StatusModalProps) {
  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 bg-black/55 flex items-center justify-center p-4">
        <div
          className="pixel-frame bg-[#18100d] w-full max-w-md p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
        >
          <h2 id="pause-modal-title" className="font-pixel text-2xl text-[#fef3c7] mb-1">
            Mission Paused
          </h2>
          <p className="text-sm text-[#b8a496] mb-6">
            Press Esc or P to jump back into combat.
          </p>

          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="bg-[#120b09] border border-[#3a261e] p-3">
              <div className="text-[11px] font-hud-mono text-[#b8a496]">WAVE</div>
              <div className="font-pixel text-lg text-amber-400 tabular-nums">{hud.wave}</div>
            </div>
            <div className="bg-[#120b09] border border-[#3a261e] p-3">
              <div className="text-[11px] font-hud-mono text-[#b8a496]">SCORE</div>
              <div className="font-pixel text-lg text-[#fef3c7] tabular-nums">{hud.score}</div>
            </div>
            <div className="bg-[#120b09] border border-[#3a261e] p-3">
              <div className="text-[11px] font-hud-mono text-[#b8a496]">KILLS</div>
              <div className="font-pixel text-lg text-[#e7d8cc] tabular-nums">{hud.kills}</div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="pixel-btn w-full py-3 bg-amber-500 hover:bg-amber-400 text-[#120b09] font-pixel text-sm font-bold border-2 border-amber-300"
            >
              Resume Mission
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onRestart}
                className="pixel-btn py-2.5 bg-[#241713] hover:bg-[#32201a] text-[#fef3c7] font-hud-mono text-xs font-bold border-2 border-[#4a3228]"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="pixel-btn py-2.5 bg-[#241713] hover:bg-[#32201a] text-[#e7d8cc] font-hud-mono text-xs font-bold border-2 border-[#4a3228]"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover') {
    const bestScore = Math.max(hud.bestLocalScore, profile?.bestScore ?? 0);
    return (
      <div className="fixed inset-0 z-30 bg-black/65 flex items-center justify-center p-4">
        <div
          className="pixel-frame bg-[#18100d] w-full max-w-md p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gameover-modal-title"
        >
          <h2 id="gameover-modal-title" className="font-pixel text-2xl text-red-400 mb-1">
            Suit Breached
          </h2>
          <p className="text-sm text-[#b8a496] mb-5">
            Your thruster rig went down in {hud.zoneName} (Wave {hud.wave}).
          </p>

          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="bg-[#120b09] border border-[#3a261e] p-3">
              <div className="text-[11px] font-hud-mono text-[#b8a496]">FINAL SCORE</div>
              <div className="font-pixel text-xl text-[#fef3c7] tabular-nums">{hud.score}</div>
            </div>
            <div className="bg-[#120b09] border border-[#3a261e] p-3">
              <div className="text-[11px] font-hud-mono text-[#b8a496]">BEST SCORE</div>
              <div className="font-pixel text-xl text-amber-400 tabular-nums">{bestScore}</div>
            </div>
            <div className="bg-[#120b09] border border-[#3a261e] p-3">
              <div className="text-[11px] font-hud-mono text-[#b8a496]">WAVE REACHED</div>
              <div className="font-pixel text-lg text-[#e7d8cc] tabular-nums">{hud.wave}</div>
            </div>
            <div className="bg-[#120b09] border border-[#3a261e] p-3">
              <div className="text-[11px] font-hud-mono text-[#b8a496]">HOSTILES DOWN</div>
              <div className="font-pixel text-lg text-emerald-400 tabular-nums">{hud.kills}</div>
            </div>
          </div>

          <div className="mb-5 text-xs font-hud-mono">
            {profile ? (
              <div className="bg-[#120b09] border border-[#3a261e] px-3 py-2 text-[#e7d8cc] flex items-center justify-between">
                <span>Pilot: {profile.username}</span>
                <span className="text-emerald-400">
                  {saveStatus === 'saving'
                    ? 'Saving run...'
                    : saveStatus === 'saved'
                      ? 'Saved to database'
                      : saveStatus === 'error'
                        ? 'Save failed'
                        : 'Synced'}
                </span>
              </div>
            ) : (
              <div className="bg-[#120b09] border border-[#3a261e] px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[#b8a496]">Sign in to save your score.</span>
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="text-amber-400 hover:text-amber-300 font-bold underline whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="pixel-btn w-full py-3 bg-amber-500 hover:bg-amber-400 text-[#120b09] font-pixel text-sm font-bold border-2 border-amber-300"
            >
              Play Again
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="pixel-btn py-2.5 bg-[#241713] hover:bg-[#32201a] text-[#fef3c7] font-hud-mono text-xs font-bold border-2 border-[#4a3228]"
              >
                Leaderboard
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="pixel-btn py-2.5 bg-[#241713] hover:bg-[#32201a] text-[#e7d8cc] font-hud-mono text-xs font-bold border-2 border-[#4a3228]"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
