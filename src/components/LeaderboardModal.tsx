import { useEffect, useState } from 'react';

interface LeaderboardRow {
  id: number;
  username: string;
  authProvider: string;
  bestScore: number;
  bestWave: number;
  totalKills: number;
  gamesPlayed: number;
}

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
}

export function LeaderboardModal({ open, onClose }: LeaderboardModalProps) {
  const [entries, setEntries] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch('/api/leaderboard')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load leaderboard.');
        }
        if (!cancelled) {
          setEntries(Array.isArray(data.entries) ? data.entries : []);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not fetch leaderboard.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
      <div
        className="pixel-frame bg-[#18100d] w-full max-w-lg p-6 max-h-[85vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="leaderboard-modal-title"
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 id="leaderboard-modal-title" className="font-pixel text-xl text-[#fef3c7]">
            Mercury Leaderboard
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="pixel-btn px-2.5 py-1 bg-[#241713] border border-[#4a3228] hover:border-amber-400 text-xs font-hud-mono text-[#e7d8cc]"
          >
            Close
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm font-hud-mono text-[#b8a496]">
            Loading pilot records...
          </div>
        ) : error ? (
          <div className="bg-red-950/50 border border-red-500/60 p-4 text-sm text-red-200">
            {error}
          </div>
        ) : entries.length === 0 ? (
          <div className="py-10 text-center text-sm font-hud-mono text-[#b8a496]">
            No missions recorded yet. Sign in and finish a run to claim the top rank.
          </div>
        ) : (
          <div className="overflow-y-auto border border-[#3a261e] bg-[#120b09]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#3a261e] text-[11px] font-hud-mono text-[#b8a496]">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">PILOT</th>
                  <th className="py-2.5 px-3 text-right">WAVE</th>
                  <th className="py-2.5 px-3 text-right">KILLS</th>
                  <th className="py-2.5 px-3 text-right">SCORE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#261813] text-xs font-hud-mono">
                {entries.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-[#1e130f]">
                    <td className="py-2.5 px-3 text-[#b8a496] tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-bold text-[#fef3c7]">{row.username}</td>
                    <td className="py-2.5 px-3 text-right text-amber-400 tabular-nums">{row.bestWave}</td>
                    <td className="py-2.5 px-3 text-right text-[#e7d8cc] tabular-nums">{row.totalKills}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-400 tabular-nums">
                      {row.bestScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
