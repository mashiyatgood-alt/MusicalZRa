import React, { useState } from 'react';
import {
  Flame,
  Radio,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useMusic } from '../../context/MusicContext';
import { useStudio } from '../../context/StudioContext';
import { formatRelativeTime } from '../../utils/adminLogic';

export const AdminChartsOpsView: React.FC = () => {
  const {
    hypeLeaderboard,
    hypeMetaById,
    hypeActivityFeed,
    hypeLiveStatus,
    loadHypeLeaderboard,
    showToast,
  } = useMusic();
  const { forceSyncGlobalCharts, moderateHypeEntry } = useStudio();

  const [syncing, setSyncing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleForceSync = async () => {
    setSyncing(true);
    const res = await forceSyncGlobalCharts();
    await loadHypeLeaderboard({ silent: true, refresh: true });
    setSyncing(false);
    if (!res.ok) {
      showToast(res.error || 'Chart sync failed');
      return;
    }
    showToast(`Force-synced live charts (cleared ${res.clearedCacheKeys ?? 0} cache buckets)`);
  };

  const handleModerate = async (
    trackId: string,
    title: string,
    action: 'boost' | 'reset' | 'remove'
  ) => {
    setBusyId(trackId);
    const res = await moderateHypeEntry(trackId, action, title);
    await loadHypeLeaderboard({ silent: true });
    setBusyId(null);
    if (!res.ok) {
      showToast(res.error || 'Moderation failed');
      return;
    }
    showToast(
      action === 'boost'
        ? `Boosted "${title}" (+100 hype)`
        : action === 'reset'
        ? `Reset signals for "${title}"`
        : `Removed "${title}" from live leaderboard`
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F0F14] border border-white/[0.08] rounded-xl px-5 py-4">
        <div className="flex items-center gap-3">
          <Radio className={`w-4 h-4 ${hypeLiveStatus === 'live' ? 'text-[#10B981]' : 'text-[#F59E0B]'}`} />
          <div>
            <div className="text-sm font-semibold text-white">
              Real-Time Leaderboard Stream ·{' '}
              <span className={hypeLiveStatus === 'live' ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                {hypeLiveStatus === 'live' ? 'Connected' : hypeLiveStatus}
              </span>
            </div>
            <div className="text-xs text-[#8E8E9A]">
              {hypeLeaderboard.length} ranked tracks monitored live via Server-Sent Events
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void handleForceSync()}
          className="px-4 py-2 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Syncing...' : 'Force Sync Regional Charts'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-[#9E9EA9] border-b border-white/[0.06]">
                <tr>
                  <th className="py-3 px-4 font-medium w-12">Rank</th>
                  <th className="py-3 px-3 font-medium">Track</th>
                  <th className="py-3 px-3 font-medium text-right">Plays</th>
                  <th className="py-3 px-3 font-medium text-right">Hype</th>
                  <th className="py-3 px-3 font-medium text-right">Score</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {hypeLeaderboard.map((t, idx) => {
                  const meta = hypeMetaById[t.id];
                  const isBusy = busyId === t.id;
                  return (
                    <tr key={t.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-white">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 px-3 max-w-[240px]">
                        <div className="font-medium text-white truncate">{t.title}</div>
                        <div className="text-[11px] text-[#8E8E9A] truncate">
                          {t.artist} · {t.source || 'global'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#D4D4DC]">
                        {meta?.playsCount ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#FF6B84]">
                        {t.hypeCount ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#34D399]">
                        {meta?.liveScore ?? 0}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleModerate(t.id, t.title, 'boost')}
                            title="Boost +100 hype"
                            aria-label={`Boost ${t.title}`}
                            className="p-1.5 rounded-md bg-[#F59E0B]/12 hover:bg-[#F59E0B]/25 text-[#FBBF24] cursor-pointer disabled:opacity-50"
                          >
                            <Flame className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleModerate(t.id, t.title, 'reset')}
                            title="Reset inflated counts"
                            aria-label={`Reset counts for ${t.title}`}
                            className="p-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.14] text-[#D4D4DC] cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleModerate(t.id, t.title, 'remove')}
                            title="Remove from leaderboard"
                            aria-label={`Remove ${t.title} from leaderboard`}
                            className="p-1.5 rounded-md bg-[#FF3358]/12 hover:bg-[#FF3358]/25 text-[#FF6B84] cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {hypeLeaderboard.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#8E8E9A]">
                      No live entries loaded yet. Click Force Sync Regional Charts.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-4 bg-[#0F0F14] border border-white/[0.08] rounded-xl overflow-hidden h-fit">
          <div className="px-4 py-3.5 border-b border-white/[0.06]">
            <h2 className="font-display text-sm font-semibold text-white">Live Signal Feed</h2>
          </div>
          {hypeActivityFeed.length === 0 ? (
            <div className="p-6 text-xs text-[#8E8E9A]">No recent listener signals yet.</div>
          ) : (
            <div className="divide-y divide-white/[0.05] max-h-[520px] overflow-y-auto">
              {hypeActivityFeed.map((ev) => (
                <div key={ev.id} className="px-4 py-3 space-y-0.5">
                  <div className="text-xs font-medium text-white truncate">{ev.title}</div>
                  <div className="text-[11px] text-[#8E8E9A] flex items-center justify-between gap-2">
                    <span className="truncate">
                      {ev.artist} · <span className="capitalize text-[#FF6B84]">{ev.action}</span> · #{ev.rank}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">{formatRelativeTime(ev.at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
