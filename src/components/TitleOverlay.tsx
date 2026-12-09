import type { UserProfile } from '../context/AuthContext.tsx';

interface TitleOverlayProps {
  profile: UserProfile | null;
  bestLocalScore: number;
  onStart: () => void;
  onOpenAccount: () => void;
  onOpenLeaderboard: () => void;
}

export function TitleOverlay({
  profile,
  bestLocalScore,
  onStart,
  onOpenAccount,
  onOpenLeaderboard,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10">
      {/* Top-right compact account / leaderboard bar */}
      <div className="flex items-center justify-end gap-3 pointer-events-auto">
        <button
          type="button"
          onClick={onOpenLeaderboard}
          className="pixel-btn px-4 py-2 bg-[#18100d]/95 border-2 border-[#4a3228] hover:border-amber-400 text-xs font-hud-mono font-bold text-[#f5ebe0] whitespace-nowrap shrink-0"
        >
          Leaderboard
        </button>
        <button
          type="button"
          onClick={onOpenAccount}
          className="pixel-btn px-4 py-2 bg-[#18100d]/95 border-2 border-[#4a3228] hover:border-orange-400 text-xs font-hud-mono font-bold text-[#f5ebe0] whitespace-nowrap shrink-0"
        >
          {profile ? `Pilot: ${profile.username}` : 'Sign In / Account'}
        </button>
      </div>

      {/* Left calm negative-space title lockup & primary Start CTA */}
      <div className="max-w-lg pointer-events-auto my-auto">
        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 420 118"
          className="w-full max-w-[390px] h-auto mb-3"
          role="img"
          aria-label="Kickback Zero"
        >
          {/* Pixel Mercury solar crater & recoil emblem */}
          <rect x="4" y="14" width="44" height="44" fill="#22140f" stroke="#5c3c2e" strokeWidth="3" />
          <circle cx="38" cy="22" r="5" fill="#fb923c" />
          <path d="M16 39 L34 39 M24 29 L14 39 L24 49" stroke="#fbbf24" strokeWidth="4" fill="none" strokeLinecap="square" />
          <rect x="34" y="36" width="6" height="6" fill="#fde047" />

          {/* Title typography in crisp SVG lockup */}
          <text
            x="62"
            y="43"
            fill="#fef3c7"
            fontFamily="Silkscreen, monospace"
            fontWeight="700"
            fontSize="32"
            letterSpacing="1"
          >
            KICKBACK
          </text>
          <text
            x="62"
            y="84"
            fill="#fb923c"
            fontFamily="Silkscreen, monospace"
            fontWeight="700"
            fontSize="36"
            letterSpacing="2"
          >
            ZERO
          </text>
          <rect x="62" y="96" width="144" height="4" fill="#ea580c" />
          <rect x="212" y="96" width="56" height="4" fill="#fbbf24" />
        </svg>

        <p className="text-sm sm:text-base text-[#d8c7ba] leading-relaxed max-w-md mb-6">
          Drop onto scorched Mercury with a weak pistol and propel across crater canyons and magma rifts. Scavenge stronger guns at branching turns while fighting solar drones, aliens, husks, and sentry bots.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="pixel-btn px-7 py-3.5 bg-amber-500 hover:bg-amber-400 text-[#120b09] font-pixel text-sm sm:text-base font-bold border-2 border-amber-300 whitespace-nowrap shrink-0 shadow-lg"
          >
            Start Mission
          </button>
        </div>

        {(profile || bestLocalScore > 0) && (
          <div className="mt-4 flex items-center gap-4 text-xs font-hud-mono text-[#b8a496]">
            <span>
              Best Score:{' '}
              <strong className="text-[#fef3c7] tabular-nums">
                {Math.max(bestLocalScore, profile?.bestScore ?? 0)}
              </strong>
            </span>
            {profile && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Best Wave: <strong className="text-amber-400 tabular-nums">{profile.bestWave}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total Kills: <strong className="text-[#e7d8cc] tabular-nums">{profile.totalKills}</strong>
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Single flat control hint line */}
      <div className="text-xs font-hud-mono text-[#b8a496] tracking-wide">
        Aim Mouse · Click / Hold Fire to Recoil-Move · 1–5 Weapons · P / Esc Pause
      </div>
    </div>
  );
}
