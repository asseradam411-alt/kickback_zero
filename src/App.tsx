import { useCallback, useEffect, useRef, useState } from 'react';
import { AccountModal } from './components/AccountModal.tsx';
import { GameHud } from './components/GameHud.tsx';
import { LeaderboardModal } from './components/LeaderboardModal.tsx';
import { StatusModal } from './components/StatusModal.tsx';
import { TitleOverlay } from './components/TitleOverlay.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { MAX_PLAYER_HP } from './game/physics.ts';
import { RecoilGameEngine } from './game/engine.ts';
import type { HudSnapshot, WeaponId } from './game/types.ts';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hp: MAX_PLAYER_HP,
  maxHp: MAX_PLAYER_HP,
  score: 0,
  bestLocalScore: 0,
  wave: 1,
  zoneName: 'Dawn Crater Pad',
  kills: 0,
  combo: 0,
  shotsFired: 0,
  durationSeconds: 0,
  weaponId: 'scrap_pistol',
  unlockedWeapons: ['scrap_pistol'],
  totalWeaponCrates: 7,
  cratesCollected: 0,
  muted: false,
  enemiesRemaining: 0,
  bannerText: '',
};

function GameShell() {
  const { profile, submitGameRun } = useAuth();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RecoilGameEngine | null>(null);
  const hpFillRef = useRef<HTMLDivElement | null>(null);
  const hpGhostRef = useRef<HTMLDivElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [accountOpen, setAccountOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const pendingRunRef = useRef<HudSnapshot | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const submitGameRunRef = useRef(submitGameRun);
  submitGameRunRef.current = submitGameRun;

  const accountOpenRef = useRef(accountOpen);
  accountOpenRef.current = accountOpen;
  const leaderboardOpenRef = useRef(leaderboardOpen);
  leaderboardOpenRef.current = leaderboardOpen;

  const persistRun = useCallback(async (snap: HudSnapshot) => {
    if (!profileRef.current) {
      pendingRunRef.current = snap;
      setSaveStatus('idle');
      return;
    }
    setSaveStatus('saving');
    const ok = await submitGameRunRef.current({
      score: snap.score,
      wave: snap.wave,
      kills: snap.kills,
      shotsFired: snap.shotsFired,
      durationSeconds: snap.durationSeconds,
    });
    pendingRunRef.current = null;
    setSaveStatus(ok ? 'saved' : 'error');
  }, []);

  useEffect(() => {
    if (profile && pendingRunRef.current && hud.phase === 'gameover') {
      void persistRun(pendingRunRef.current);
    }
  }, [profile, hud.phase, persistRun]);

  useEffect(() => {
    if (profile && engineRef.current) {
      engineRef.current.setBestLocalScore(profile.bestScore);
    }
  }, [profile]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setMinimapCanvas(hud.phase === 'playing' ? minimapRef.current : null);
    }
  }, [hud.phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new RecoilGameEngine(
      canvas,
      {
        onHudChange: (snapshot) => {
          setHud(snapshot);
        },
        onHealthRefUpdate: (hp, maxHp) => {
          const pct = `${Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)))}%`;
          if (hpFillRef.current) hpFillRef.current.style.width = pct;
          if (hpGhostRef.current) hpGhostRef.current.style.width = pct;
        },
        onGameOver: (finalSnap) => {
          void persistRun(finalSnap);
        },
      },
      profileRef.current?.bestScore ?? 0
    );

    engineRef.current = engine;
    engine.startLoop();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [persistRun]);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    pendingRunRef.current = null;
    setSaveStatus('idle');
    engineRef.current?.startGame();
    canvasRef.current?.focus();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.resumeGame();
    canvasRef.current?.focus();
  }, []);

  const handleTitle = useCallback(() => {
    pendingRunRef.current = null;
    setSaveStatus('idle');
    engineRef.current?.returnToTitle();
  }, []);

  const handleSelectWeapon = useCallback((id: WeaponId) => {
    engineRef.current?.setWeapon(id);
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (accountOpenRef.current || leaderboardOpenRef.current) {
        if (e.key === 'Escape') {
          setAccountOpen(false);
          setLeaderboardOpen(false);
        }
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;
      const phase = engine.getPhase();

      if (phase === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (phase === 'playing') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          handlePause();
        } else if (e.key === '1') {
          engine.setWeapon('scrap_pistol');
        } else if (e.key === '2') {
          engine.setWeapon('blaster');
        } else if (e.key === '3') {
          engine.setWeapon('shotgun');
        } else if (e.key === '4') {
          engine.setWeapon('smg');
        } else if (e.key === '5') {
          engine.setWeapon('railgun');
        } else if (e.key === 'm' || e.key === 'M') {
          engine.toggleMute();
        } else if (e.key === 'r' || e.key === 'R') {
          handleStart();
        }
        return;
      }

      if (phase === 'paused') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P' || e.key === 'Enter') {
          e.preventDefault();
          handleResume();
        } else if (e.key === 'r' || e.key === 'R') {
          handleStart();
        }
        return;
      }

      if (phase === 'gameover') {
        if (e.key === 'Enter' || e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleStart();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePause, handleResume, handleStart]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#110a08]">
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="game-canvas"
          aria-label="Kickback Zero 2D pixel shooter arena"
          className={`block w-full h-full pixel-canvas outline-none ${
            hud.phase === 'playing' ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />
      </div>

      {hud.phase === 'title' && (
        <TitleOverlay
          profile={profile}
          bestLocalScore={hud.bestLocalScore}
          onStart={handleStart}
          onOpenAccount={() => setAccountOpen(true)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
        />
      )}

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          hpFillRef={hpFillRef}
          hpGhostRef={hpGhostRef}
          minimapRef={minimapRef}
          onSelectWeapon={handleSelectWeapon}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleStart}
        />
      )}

      {(hud.phase === 'paused' || hud.phase === 'gameover') && (
        <StatusModal
          hud={hud}
          profile={profile}
          saveStatus={saveStatus}
          onResume={handleResume}
          onRestart={handleStart}
          onTitle={handleTitle}
          onOpenAccount={() => setAccountOpen(true)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
        />
      )}

      <AccountModal open={accountOpen} onClose={() => setAccountOpen(false)} />
      <LeaderboardModal open={leaderboardOpen} onClose={() => setLeaderboardOpen(false)} />
    </main>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <GameShell />
    </AuthProvider>
  );
}
