import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useMusic } from '../context/MusicContext';
import {
  Globe,
  Flame,
  Loader2,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Play,
  Heart,
  Headphones,
  Radio,
  Trophy,
} from 'lucide-react';
import { TrackRow } from '../components/TrackRow';
import { CoverArt } from '../components/CoverArt';
import { PromoBanner } from '../components/PromoBanner';
import { formatCompactCount, sortTracksByHype } from '../utils/musicLogic';
import { SPRING_SNAPPY, StageReveal, STUDIO_EASE } from '../components/MotionPrimitives';

function formatClockTime(ts: number | null): string {
  if (!ts) return 'Just now';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return 'Just now';
  }
}

function formatRelativeSeconds(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export const Explore: React.FC = () => {
  const {
    tracks,
    chartTracks,
    isLoadingCharts,
    chartsUpdatedAt,
    chartsSourceLabel,
    chartsError,
    loadGlobalCharts,
    hypeLeaderboard,
    hypeMetaById,
    hypeActivityFeed,
    hypeLiveStatus,
    isLoadingHype,
    hypeStats,
    loadHypeLeaderboard,
    playTrack,
    hypeTrack,
    currentTrack,
    isPlaying,
  } = useMusic();

  const [region, setRegion] = useState('global');
  const [mode, setMode] = useState<'charts' | 'hype'>('charts');
  const [isRefreshingNow, setIsRefreshingNow] = useState(false);

  useEffect(() => {
    loadGlobalCharts(region);
  }, [region]);

  useEffect(() => {
    if (mode === 'hype') {
      loadHypeLeaderboard({ silent: hypeLeaderboard.length > 0 });
    }
  }, [mode]);

  // Regional charts still refresh periodically (and when tab wakes), while Community Hype is pushed live over SSE
  useEffect(() => {
    const intervalMs = mode === 'hype' ? 45_000 : 60_000;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (mode === 'hype') {
        if (hypeLiveStatus !== 'live') {
          loadHypeLeaderboard({ silent: true });
        }
      } else {
        loadGlobalCharts(region, { silent: true });
      }
    }, intervalMs);

    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        if (mode === 'hype') {
          loadHypeLeaderboard({ silent: true });
        } else {
          loadGlobalCharts(region, { silent: true });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mode, region, hypeLiveStatus]);

  const handleManualSync = async () => {
    if (isRefreshingNow) return;
    setIsRefreshingNow(true);
    try {
      if (mode === 'hype') {
        await loadHypeLeaderboard({ silent: true, refresh: true });
      } else {
        await loadGlobalCharts(region, { silent: false, force: true });
      }
    } finally {
      setIsRefreshingNow(false);
    }
  };

  const regions = [
    { id: 'global', label: 'Global Top' },
    { id: 'bd', label: 'Bangladesh' },
    { id: 'in', label: 'India' },
    { id: 'us', label: 'United States' },
    { id: 'gb', label: 'United Kingdom' },
    { id: 'kr', label: 'South Korea' },
  ];

  const communityHypeList = hypeLeaderboard.length > 0 ? hypeLeaderboard : sortTracksByHype(tracks);
  const displayList = mode === 'charts' ? chartTracks : communityHypeList;
  const activeUpdatedAt = mode === 'charts' ? chartsUpdatedAt : hypeStats.updatedAt;
  const topThreeHype = mode === 'hype' ? communityHypeList.slice(0, 3) : [];
  const restHypeList = mode === 'hype' && communityHypeList.length > 3 ? communityHypeList.slice(3) : communityHypeList;
  const latestActivity = hypeActivityFeed[0] || null;

  const renderRankDelta = (trackId: string) => {
    const meta = hypeMetaById[trackId];
    if (!meta) return null;
    if (meta.isNew) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#FF3358]/20 text-[#FF6B84] text-[10px] font-bold tracking-wider uppercase">
          NEW
        </span>
      );
    }
    if (meta.rankDelta > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-400 tabular-nums">
          <ArrowUp className="w-2.5 h-2.5" />
          {meta.rankDelta}
        </span>
      );
    }
    if (meta.rankDelta < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-400 tabular-nums">
          <ArrowDown className="w-2.5 h-2.5" />
          {Math.abs(meta.rankDelta)}
        </span>
      );
    }
    return <span className="text-[10px] text-[#666672] font-mono">—</span>;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-36">
      {/* Header + Mode Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#F5F4F0] tracking-tight">
            Global Charts &amp; Hype Leaderboard
          </h1>
          <p className="text-xs sm:text-sm text-[#9696A3]">
            Continuously updated regional charts and instant real-time community listener hype
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white/[0.045] border border-white/[0.08] rounded-full">
          <button
            type="button"
            onClick={() => setMode('charts')}
            className={`relative px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'charts' ? 'text-[#07070A]' : 'text-[#9E9EA9] hover:text-white'
            }`}
          >
            {mode === 'charts' && (
              <motion.span
                layoutId="explore-mode-pill"
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-full bg-white"
              />
            )}
            <Globe className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Regional Charts</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('hype')}
            className={`relative px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              mode === 'hype' ? 'text-white' : 'text-[#9E9EA9] hover:text-white'
            }`}
          >
            {mode === 'hype' && (
              <motion.span
                layoutId="explore-mode-pill"
                transition={SPRING_SNAPPY}
                className="absolute inset-0 rounded-full bg-[#FF3358]"
              />
            )}
            <Flame className="relative z-10 w-3.5 h-3.5" />
            <span className="relative z-10">Community Hype</span>
          </button>
        </div>
      </div>

      <PromoBanner />

      {mode === 'charts' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {regions.map((r) => {
            const active = region === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setRegion(r.id)}
                className={`relative px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-white font-semibold'
                    : 'text-[#9E9EA9] hover:text-white bg-white/[0.04] hover:bg-white/[0.08]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="explore-region-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[#FF3358]"
                  />
                )}
                <span className="relative z-10">{r.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Attribution, live stream indicator & freshness bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/[0.07] text-xs text-[#9696A3]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase border shrink-0 ${
              hypeLiveStatus === 'live'
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-500/12 border-amber-500/30 text-amber-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                hypeLiveStatus === 'live' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-ping'
              }`}
            />
            {hypeLiveStatus === 'live' ? 'LIVE' : 'SYNCING'}
          </span>

          <div className="min-w-0 truncate">
            {mode === 'charts' ? (
              <span>{chartsSourceLabel}</span>
            ) : (
              <span>
                {hypeStats.totalSignals > 0 ? (
                  <>
                    Real-time community leaderboard ·{' '}
                    <span className="text-[#F5F4F0] font-semibold tabular-nums">
                      {formatCompactCount(hypeStats.totalSignals)}
                    </span>{' '}
                    live {hypeStats.totalSignals === 1 ? 'signal' : 'signals'}
                  </>
                ) : (
                  'Global chart baseline · Tap Hype to boost live rankings'
                )}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-[11px] tabular-nums text-[#7A7A86]">
            Updated {formatClockTime(activeUpdatedAt)}
          </span>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={handleManualSync}
            disabled={isRefreshingNow}
            className="text-xs font-semibold text-[#F5F4F0] hover:text-[#FF6B84] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingNow ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </motion.button>
        </div>
      </div>

      {/* Real-time live activity pulse strip */}
      <AnimatePresence mode="wait">
        {latestActivity && (
          <motion.div
            key={latestActivity.id}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.22, ease: STUDIO_EASE }}
            className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs"
          >
            <div className="flex items-center gap-2 min-w-0 truncate">
              <Radio className="w-3.5 h-3.5 text-[#FF3358] shrink-0" />
              <span className="text-[#9E9EA9] shrink-0">
                {latestActivity.action === 'hype'
                  ? 'Just hyped'
                  : latestActivity.action === 'like'
                  ? 'Just liked'
                  : 'Now playing'}
              </span>
              <span className="text-[#F5F4F0] font-semibold truncate">{latestActivity.title}</span>
              <span className="text-[#7A7A86] truncate hidden sm:inline">· {latestActivity.artist}</span>
              {typeof latestActivity.rank === 'number' && latestActivity.rank > 0 && (
                <span className="font-mono text-[10px] text-[#FF6B84] shrink-0">#{latestActivity.rank}</span>
              )}
            </div>
            <span className="font-mono text-[10px] text-[#7A7A86] shrink-0 tabular-nums">
              {formatRelativeSeconds(latestActivity.at)}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      {(mode === 'charts' && isLoadingCharts && chartTracks.length === 0) ||
      (mode === 'hype' && isLoadingHype && hypeLeaderboard.length === 0) ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 bg-[#101016]/80 rounded-2xl border border-white/[0.06]">
          <Loader2 className="w-6 h-6 animate-spin text-[#FF3358]" />
          <p className="text-xs text-[#9E9EA9]">
            {mode === 'charts' ? 'Loading live regional charts...' : 'Loading live community leaderboard...'}
          </p>
        </div>
      ) : displayList.length === 0 ? (
        <div className="py-14 px-6 flex flex-col items-center justify-center gap-3 text-center bg-[#101016]/80 rounded-2xl border border-white/[0.06]">
          <Globe className="w-7 h-7 text-[#6E6E7A]" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#F5F4F0]">
              {chartsError || 'No live chart tracks available right now'}
            </h3>
            <p className="text-xs text-[#8D8D99]">
              Tap Retry to fetch the latest live streaming feed.
            </p>
          </div>
          <button
            type="button"
            onClick={handleManualSync}
            className="mt-1 px-4 py-2 rounded-full bg-[#FF3358] hover:bg-[#FF4668] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Sync</span>
          </button>
        </div>
      ) : mode === 'hype' ? (
        <div className="space-y-5">
          {/* Top 3 Real-Time Podium Cards */}
          {topThreeHype.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {topThreeHype.map((track, idx) => {
                const meta = hypeMetaById[track.id];
                const isActive = currentTrack?.id === track.id && isPlaying;
                const isChampion = idx === 0;
                return (
                  <motion.div
                    layout="position"
                    transition={SPRING_SNAPPY}
                    key={track.id}
                    className={`relative rounded-2xl p-4 border overflow-hidden transition-colors ${
                      isChampion
                        ? 'bg-gradient-to-br from-[#FF3358]/16 via-[#14141C] to-[#0E0E15] border-[#FF3358]/35'
                        : 'bg-[#0F0F15]/90 border-white/[0.07] hover:border-white/[0.14]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                            isChampion
                              ? 'bg-[#FF3358] text-white'
                              : idx === 1
                              ? 'bg-white/15 text-white'
                              : 'bg-white/[0.08] text-[#D4D4DC]'
                          }`}
                        >
                          {isChampion && <Trophy className="w-3 h-3" />}
                          #{idx + 1}
                        </span>
                        {renderRankDelta(track.id)}
                      </div>
                      <span className="font-mono text-[10px] text-[#9E9EA9] tabular-nums">
                        {formatCompactCount(meta?.liveScore ?? track.hypeCount)} pts
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => playTrack(track, communityHypeList)}
                        className="relative group w-14 h-14 rounded-xl overflow-hidden shrink-0 cursor-pointer"
                        aria-label={`Play ${track.title}`}
                      >
                        <CoverArt src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" />
                        <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Play className="w-5 h-5 text-white fill-white" />
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => playTrack(track, communityHypeList)}
                          className={`text-sm font-bold truncate block text-left w-full cursor-pointer hover:underline ${
                            isActive ? 'text-[#FF6B84]' : 'text-[#F5F4F0]'
                          }`}
                        >
                          {track.title}
                        </button>
                        <p className="text-xs text-[#9E9EA9] truncate">{track.artist}</p>
                        <div className="mt-1.5 flex items-center gap-3 text-[10px] text-[#8D8D99] font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Headphones className="w-3 h-3" />
                            {formatCompactCount(meta?.playsCount ?? 0)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3 h-3" />
                            {formatCompactCount(track.likesCount)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#FF6B84]">
                            <Flame className="w-3 h-3" />
                            {formatCompactCount(track.hypeCount)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => playTrack(track, communityHypeList)}
                        className="text-xs font-semibold text-[#F5F4F0] hover:text-[#FF6B84] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isActive ? 'Playing' : 'Play'}</span>
                      </button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => hypeTrack(track)}
                        className="px-3 py-1 rounded-full bg-[#FF3358]/16 hover:bg-[#FF3358] text-[#FF6B84] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Flame className="w-3 h-3" />
                        <span>Hype +1</span>
                      </motion.button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Full Live Ranked Tracklist with Smooth Rank Shift */}
          {restHypeList.length > 0 && (
            <div className="bg-[#0F0F15]/80 border border-white/[0.06] rounded-2xl p-2 sm:p-3 space-y-0.5">
              {restHypeList.map((track, idx) => {
                const realRank = communityHypeList.length > 3 ? idx + 4 : idx + 1;
                const meta = hypeMetaById[track.id];
                return (
                  <motion.div
                    layout="position"
                    transition={SPRING_SNAPPY}
                    key={track.id}
                    className="flex items-center gap-1.5"
                  >
                    <div className="w-10 shrink-0 flex flex-col items-center justify-center leading-tight pl-1">
                      <span className="font-mono text-[11px] text-[#7A7A86] tabular-nums">
                        {String(realRank).padStart(2, '0')}
                      </span>
                      {renderRankDelta(track.id)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <TrackRow track={track} index={realRank - 1} queueContext={communityHypeList} showIndex={false} />
                    </div>
                    {meta && (
                      <div className="hidden lg:flex flex-col items-end pr-2 shrink-0 font-mono text-[10px] text-[#7A7A86] tabular-nums w-16">
                        <span className="text-[#D4D4DC] font-semibold">
                          {formatCompactCount(meta.liveScore)}
                        </span>
                        <span>pts</span>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <StageReveal>
          <div className="bg-[#0F0F15]/80 border border-white/[0.06] rounded-2xl p-2 sm:p-3">
            {displayList.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} queueContext={displayList} />
            ))}
          </div>
        </StageReveal>
      )}
    </div>
  );
};
