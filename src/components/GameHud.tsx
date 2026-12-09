import type { RefObject } from 'react';
import { WEAPON_ORDER, WEAPONS } from '../game/physics.ts';
import type { HudSnapshot, WeaponId } from '../game/types.ts';

interface GameHudProps {
  hud: HudSnapshot;
  hpFillRef: RefObject<HTMLDivElement | null>;
  hpGhostRef: RefObject<HTMLDivElement | null>;
  minimapRef: RefObject<HTMLCanvasElement | null>;
  onSelectWeapon: (id: WeaponId) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

export function GameHud({
  hud,
  hpFillRef,
  hpGhostRef,
  minimapRef,
  onSelectWeapon,
  onToggleMute,
  onPause,
  onRestart,
}: GameHudProps) {
  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100)));
  const isCritical = hud.hp <= 30;
  const statusLabel = isCritical ? 'CRITICAL' : hud.hp <= 60 ? 'CAUTION' : 'STABLE';

  return (
    <div className="fixed inset-0 pointer-events-none z-10 flex flex-col justify-between p-2.5 sm:p-5">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Vitality Health Bar Cluster */}
        <div
          className="bg-[#18100d]/92 border-2 border-[#4a3228] px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 min-w-0 flex-1 max-w-[175px] sm:max-w-none sm:flex-none sm:min-w-[260px]"
          style={{ boxShadow: '0 6px 18px rgba(0,0,0,0.45)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1 sm:mb-1.5">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true">
                <path
                  d="M12 21s-7-4.5-9-9.2C1.6 8.6 3.5 5 7 5c2 0 3.7 1 5 2.6C13.3 6 15 5 17 5c3.5 0 5.4 3.6 4 6.8C19 16.5 12 21 12 21z"
                  fill={isCritical ? '#ef4444' : '#22c55e'}
                  stroke="#110a08"
                  strokeWidth="2"
                />
              </svg>
              <span className="font-hud-mono text-[11px] sm:text-xs font-bold tracking-wider text-[#f5ebe0] truncate">
                {Math.round(hud.hp)}/{Math.round(hud.maxHp)}
              </span>
            </div>
            <span
              className={`font-hud-mono text-[10px] sm:text-[11px] font-bold tracking-wider shrink-0 ${
                isCritical ? 'text-red-400' : hud.hp <= 60 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <div
            className="relative h-3 sm:h-3.5 w-full bg-[#110a08] border border-[#3a261e] overflow-hidden"
            role="progressbar"
            aria-label="Player health"
            aria-valuenow={Math.round(hud.hp)}
            aria-valuemin={0}
            aria-valuemax={hud.maxHp}
          >
            <div
              ref={hpGhostRef}
              className="absolute inset-y-0 left-0 bg-amber-200/80 transition-[width] duration-500 ease-out"
              style={{ width: `${hpPct}%` }}
            />
            <div
              ref={hpFillRef}
              className={`absolute inset-y-0 left-0 transition-[width] duration-100 ease-out ${
                isCritical ? 'bg-red-500' : hud.hp <= 60 ? 'bg-amber-400' : 'bg-emerald-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>

        {/* Top-Right: Threat Tier / Score / Kills + Utility Icon Buttons */}
        <div className="flex items-start gap-1.5 sm:gap-2.5 shrink-0">
          <div
            className="bg-[#18100d]/92 border-2 border-[#4a3228] px-2.5 py-1.5 sm:px-4 sm:py-2 flex items-center gap-3 sm:gap-5"
            style={{ boxShadow: '0 6px 18px rgba(0,0,0,0.45)' }}
          >
            <div>
              <div className="text-[9px] sm:text-[10px] font-hud-mono tracking-wider text-[#b8a496]">WAVE</div>
              <div className="font-pixel text-sm sm:text-lg leading-tight text-amber-400 tabular-nums">
                {hud.wave}
              </div>
            </div>
            <div>
              <div className="text-[9px] sm:text-[10px] font-hud-mono tracking-wider text-[#b8a496]">SCORE</div>
              <div className="font-pixel text-sm sm:text-lg leading-tight text-[#fef3c7] tabular-nums">
                {hud.score}
              </div>
            </div>
            <div className="hidden sm:block">
              <div className="text-[10px] font-hud-mono tracking-wider text-[#b8a496]">KILLS</div>
              <div className="font-pixel text-lg leading-tight text-[#e7d8cc] tabular-nums">
                {hud.kills}
              </div>
            </div>
            {hud.combo > 1 && (
              <div className="hidden sm:block">
                <div className="text-[10px] font-hud-mono tracking-wider text-[#b8a496]">COMBO</div>
                <div className="font-pixel text-lg leading-tight text-orange-400 tabular-nums">
                  x{hud.combo}
                </div>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="pixel-btn w-8 h-8 sm:w-10 sm:h-10 bg-[#18100d]/92 border-2 border-[#4a3228] hover:border-amber-400 text-[#f5ebe0] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-400"
              title="Mute [M]"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M22 9l-6 6M16 9l6 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M18.5 5.5a9 9 0 0 1 0 13" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart mission (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="pixel-btn hidden sm:flex w-10 h-10 bg-[#18100d]/92 border-2 border-[#4a3228] hover:border-amber-400 text-[#f5ebe0] items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-400"
              title="Restart [R]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game (P)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="pixel-btn w-8 h-8 sm:w-10 sm:h-10 bg-[#18100d]/92 border-2 border-[#4a3228] hover:border-amber-400 text-[#f5ebe0] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-400"
              title="Pause [P]"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" />
                <rect x="14" y="5" width="4" height="14" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Top-center Sector Banner (non-blocking) */}
      {hud.bannerText && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 hidden md:block bg-[#18100d]/94 border-2 border-amber-500/80 px-4 py-1.5">
          <span className="font-pixel text-xs tracking-wider text-amber-400">
            {hud.bannerText}
          </span>
        </div>
      )}

      {/* Bottom Perimeter Row: Unlocked Weapon Dock (left/center) + Live Sector Minimap (bottom-right) */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1.5 bg-[#18100d]/92 border-2 border-[#4a3228] p-1 sm:p-1.5 overflow-x-auto max-w-[calc(100vw-152px)] sm:max-w-none">
          {WEAPON_ORDER.map((id) => {
            const spec = WEAPONS[id];
            const unlocked = hud.unlockedWeapons.includes(id);
            const active = hud.weaponId === id;
            return (
              <button
                key={id}
                type="button"
                tabIndex={-1}
                disabled={!unlocked}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (unlocked) onSelectWeapon(id);
                }}
                className={`pixel-btn px-1 py-1 sm:px-2.5 sm:py-1.5 text-left border transition-colors whitespace-nowrap shrink-0 ${
                  !unlocked
                    ? 'bg-transparent border-transparent text-[#6b5347] cursor-not-allowed'
                    : active
                      ? 'bg-[#2a1b15] border-amber-400 text-[#fef3c7]'
                      : 'bg-transparent border-transparent text-[#c4b0a2] hover:text-[#fef3c7] hover:bg-[#221611]'
                }`}
              >
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <span
                    className={`font-hud-mono text-[10px] sm:text-[11px] font-bold px-1 sm:px-1.5 py-0.5 border ${
                      active
                        ? 'border-amber-400/70 text-amber-300 bg-amber-500/10'
                        : unlocked
                          ? 'border-[#5c3c2e] text-[#c4b0a2]'
                          : 'border-[#3a261e] text-[#6b5347]'
                    }`}
                  >
                    {spec.keyHint}
                  </span>
                  <span
                    className={`font-hud-mono text-[10px] sm:text-xs font-bold ${
                      active ? 'inline' : 'hidden sm:inline'
                    }`}
                  >
                    {unlocked ? spec.name : 'Locked'}
                  </span>
                </div>
                <div className="hidden lg:block text-[10px] text-[#b8a496] mt-0.5">
                  {unlocked ? spec.role : 'Find Crate'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom-Right: Live Sector Minimap */}
        <div
          className="bg-[#18100d]/92 border-2 border-[#4a3228] p-1.5 sm:p-2 shrink-0"
          style={{ boxShadow: '0 6px 18px rgba(0,0,0,0.45)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1 text-[9px] sm:text-[10px] font-hud-mono text-[#e7d8cc]">
            <span className="truncate max-w-[72px] sm:max-w-[115px]">{hud.zoneName}</span>
            <span className="text-amber-400 tabular-nums">
              {hud.unlockedWeapons.length}/5
            </span>
          </div>
          <canvas
            ref={minimapRef}
            width={180}
            height={135}
            aria-label="Sector minimap"
            className="block w-[112px] h-[84px] sm:w-[180px] sm:h-[135px] pixel-canvas border border-[#3a261e]"
          />
        </div>
      </div>
    </div>
  );
}
