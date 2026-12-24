import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMusic } from '../context/MusicContext';
import {
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Flame,
  Youtube,
  Music2,
  Mic2,
  Sliders,
  Timer,
  Radio,
  Download,
  CheckCircle2,
  Loader2,
  CloudRain,
  Disc3,
  Moon,
  Sparkles,
  Users,
  AudioLines,
  Share2,
  Scissors,
  Quote,
  Gauge,
  Car,
  Languages,
  RotateCcw,
} from 'lucide-react';
import { CoverArt } from './CoverArt';
import { AudioVisualizer } from './AudioVisualizer';
import { LyricQuoteModal } from './LyricQuoteModal';
import { RingtoneCutterModal } from './RingtoneCutterModal';
import { KaraokeRecorderCard } from './KaraokeRecorderCard';
import {
  formatDuration,
  parseLrcLyrics,
  findActiveLyricIndex,
  applyLyricTimeOffset,
  getLyricOffsetStorageKey,
} from '../utils/musicLogic';
import { findWorldLanguage } from '../data/worldLanguages';
import { AmbientSoundType, AudioStylePreset, EQPreset } from '../types';

export const CinemaPlayerModal: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    queue,
    isCinemaOpen,
    setIsCinemaOpen,
    togglePlay,
    seekTo,
    playNext,
    playPrev,
    toggleLikeTrack,
    hypeTrack,
    playbackMode,
    switchToAudioMode,
    switchToVideoMode,
    videoBlockedNotice,
    activeYoutubeId,
    fetchLyricsForTrack,
    eqPreset,
    setEqPreset,
    eqBands,
    setEqBand,
    isSpatialAudio,
    toggleSpatialAudio,
    isVolumeNormalized,
    toggleVolumeNormalization,
    sleepTimerMinutes,
    setSleepTimer,
    sleepTimerMode,
    setSleepTimerMode,
    isTrackSavedOffline,
    downloadingTrackIds,
    downloadTrackForOffline,
    removeOfflineTrack,
    ambientSound,
    setAmbientSound,
    ambientVolume,
    setAmbientVolume,
    isAutoRadioEnabled,
    toggleAutoRadio,
    navigateToArtist,
    isKaraokeVocalSoften,
    toggleKaraokeVocalSoften,
    isCrossfadeEnabled,
    toggleCrossfade,
    jamRoom,
    setIsJamModalOpen,
    audioStylePreset,
    setAudioStylePreset,
    playbackSpeed,
    setPlaybackSpeed,
    isDataSaver,
    toggleDataSaver,
    openShareModal,
    uiLang,
    siteLang,
    setIsDrivingMode,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [lyricsText, setLyricsText] = useState('');
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const [largeLyrics, setLargeLyrics] = useState(false);
  const [isQuoteOpen, setIsQuoteOpen] = useState(false);
  const [isRingtoneOpen, setIsRingtoneOpen] = useState(false);
  const [lyricOffsetSec, setLyricOffsetSec] = useState(0);
  const [showTranslatedLyrics, setShowTranslatedLyrics] = useState(false);
  const [translatingLyrics, setTranslatingLyrics] = useState(false);
  const [lyricMeaning, setLyricMeaning] = useState('');
  const [translatedLines, setTranslatedLines] = useState<string[]>([]);
  const [lyricTranslateError, setLyricTranslateError] = useState<string | null>(null);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const bumpSyncRef = useRef<() => void>(() => {});
  const manualLyricPauseUntilRef = useRef<number>(0);
  const [isLyricSyncPaused, setIsLyricSyncPaused] = useState(false);

  const baseSyncedLines = useMemo(
    () => parseLrcLyrics(currentTrack?.syncedLyrics || ''),
    [currentTrack?.syncedLyrics]
  );

  const syncedLines = useMemo(
    () => applyLyricTimeOffset(baseSyncedLines, lyricOffsetSec),
    [baseSyncedLines, lyricOffsetSec]
  );

  const activeLyricIndex = useMemo(
    () => findActiveLyricIndex(syncedLines, currentTime),
    [syncedLines, currentTime]
  );

  const upNextTrack = useMemo(() => {
    if (!currentTrack || queue.length <= 1) return null;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (idx < 0) return queue[0];
    return queue[(idx + 1) % queue.length];
  }, [currentTrack?.id, queue]);

  // Scroll strictly inside the lyrics container so the video stage and page never jump
  useEffect(() => {
    if (!isCinemaOpen || activeLyricIndex < 0) return;
    if (Date.now() < manualLyricPauseUntilRef.current) return;
    const container = lyricsScrollRef.current;
    const lineEl = activeLyricRef.current;
    if (!container || !lineEl) return;

    const containerRect = container.getBoundingClientRect();
    const lineRect = lineEl.getBoundingClientRect();
    const desiredTop =
      container.scrollTop +
      (lineRect.top - containerRect.top) -
      container.clientHeight / 2 +
      lineRect.height / 2;
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    const clampedTop = Math.min(maxScroll, Math.max(0, desiredTop));

    if (Math.abs(clampedTop - container.scrollTop) > 4) {
      container.scrollTo({ top: clampedTop, behavior: 'smooth' });
    }
  }, [activeLyricIndex, isCinemaOpen]);

  // Reset lyrics scroll position & pause state when switching tracks
  useEffect(() => {
    manualLyricPauseUntilRef.current = 0;
    setIsLyricSyncPaused(false);
    if (lyricsScrollRef.current) {
      lyricsScrollRef.current.scrollTop = 0;
    }
  }, [currentTrack?.id]);

  const handleManualLyricsScrollIntent = () => {
    manualLyricPauseUntilRef.current = Date.now() + 5500;
    setIsLyricSyncPaused(true);
  };

  useEffect(() => {
    if (!isLyricSyncPaused) return;
    const checkTimer = setInterval(() => {
      if (Date.now() >= manualLyricPauseUntilRef.current) {
        setIsLyricSyncPaused(false);
      }
    }, 500);
    return () => clearInterval(checkTimer);
  }, [isLyricSyncPaused]);

  const resumeLyricSyncNow = () => {
    manualLyricPauseUntilRef.current = 0;
    setIsLyricSyncPaused(false);
    const container = lyricsScrollRef.current;
    const lineEl = activeLyricRef.current;
    if (container && lineEl) {
      const containerRect = container.getBoundingClientRect();
      const lineRect = lineEl.getBoundingClientRect();
      const desiredTop =
        container.scrollTop +
        (lineRect.top - containerRect.top) -
        container.clientHeight / 2 +
        lineRect.height / 2;
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      container.scrollTo({ top: Math.min(maxScroll, Math.max(0, desiredTop)), behavior: 'smooth' });
    }
  };

  const lyricOffsetKey = useMemo(
    () =>
      currentTrack
        ? getLyricOffsetStorageKey(currentTrack.id, playbackMode, activeYoutubeId)
        : '',
    [currentTrack?.id, playbackMode, activeYoutubeId]
  );

  // Restore saved offset per track + mode so manual sync adjustments persist
  useEffect(() => {
    if (!lyricOffsetKey) {
      setLyricOffsetSec(0);
      return;
    }
    try {
      const saved = localStorage.getItem(lyricOffsetKey);
      const parsed = saved !== null ? Number(saved) : 0;
      setLyricOffsetSec(Number.isFinite(parsed) ? Number(parsed.toFixed(1)) : 0);
    } catch {
      setLyricOffsetSec(0);
    }
  }, [lyricOffsetKey]);

  const updateLyricOffset = (next: number | ((prev: number) => number)) => {
    setLyricOffsetSec((prev) => {
      const raw = typeof next === 'function' ? next(prev) : next;
      const rounded = Number(Math.max(-30, Math.min(30, raw)).toFixed(1));
      if (lyricOffsetKey) {
        try {
          if (rounded === 0) localStorage.removeItem(lyricOffsetKey);
          else localStorage.setItem(lyricOffsetKey, String(rounded));
        } catch {}
      }
      return rounded;
    });
  };

  const resolvedDurationBucket = duration > 45 ? Math.round(duration / 10) : 0;

  useEffect(() => {
    setShowTranslatedLyrics(false);
    setLyricMeaning('');
    setTranslatedLines([]);
    setLyricTranslateError(null);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!isCinemaOpen || !currentTrack) return;
    let cancelled = false;
    setLoadingLyrics(true);
    const modeDuration =
      playbackMode === 'video'
        ? currentTrack.youtubeDurationSeconds || duration || currentTrack.durationSeconds || 0
        : currentTrack.audioDurationSeconds || duration || currentTrack.durationSeconds || 0;

    fetchLyricsForTrack(currentTrack, {
      mode: playbackMode,
      youtubeId: playbackMode === 'video' ? activeYoutubeId || currentTrack.youtubeId || '' : currentTrack.youtubeId || '',
      durationSeconds: modeDuration,
    }).then((text) => {
      if (!cancelled) {
        setLyricsText(text);
        setLoadingLyrics(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isCinemaOpen, currentTrack?.id, playbackMode, activeYoutubeId, resolvedDurationBucket]);

  const targetTranslateLangCode = siteLang && siteLang !== 'en' ? siteLang : isBn ? 'bn' : 'bn';
  const targetTranslateLangInfo = findWorldLanguage(targetTranslateLangCode);

  const handleToggleTranslateLyrics = async () => {
    if (!currentTrack) return;
    if (showTranslatedLyrics && translatedLines.length > 0) {
      setShowTranslatedLyrics(false);
      return;
    }
    const sourceLines =
      syncedLines.length > 0
        ? syncedLines.map((l) => l.text)
        : (lyricsText || currentTrack.lyrics || '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);

    if (sourceLines.length === 0) {
      setLyricTranslateError(isBn ? 'অনুবাদ করার জন্য কোনো লিরিক্স নেই।' : 'No lyrics available to translate yet.');
      return;
    }

    setShowTranslatedLyrics(true);
    if (translatedLines.length > 0) return;

    setTranslatingLyrics(true);
    setLyricTranslateError(null);
    try {
      const res = await fetch('/api/music/translate-lyrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: currentTrack.title,
          artist: currentTrack.artist,
          lyrics: sourceLines.join('\n'),
          targetLangCode: targetTranslateLangInfo.code,
          targetLangName: targetTranslateLangInfo.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLyricTranslateError(data?.error || 'Could not translate lyrics right now.');
      } else {
        setLyricMeaning(typeof data?.summary === 'string' ? data.summary : '');
        setTranslatedLines(Array.isArray(data?.translatedLines) ? data.translatedLines : []);
      }
    } catch {
      setLyricTranslateError(isBn ? 'লিরিক্স অনুবাদ করা যায়নি।' : 'Could not reach lyrics translator.');
    } finally {
      setTranslatingLyrics(false);
    }
  };

  // Close Cinema Stage cleanly with Escape key
  useEffect(() => {
    if (!isCinemaOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsCinemaOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isCinemaOpen, setIsCinemaOpen]);

  // Pixel-lock the persistent YouTube iframe directly inside the Cinema video slot with clip-path boundary protection
  useLayoutEffect(() => {
    const stageEl = document.getElementById('globalbeat-yt-stage');

    const resetStageInlineStyles = () => {
      if (!stageEl) return;
      stageEl.style.transform = '';
      stageEl.style.clipPath = '';
      stageEl.style.width = '';
      stageEl.style.height = '';
      stageEl.style.opacity = '';
      stageEl.style.pointerEvents = '';
    };

    if (!isCinemaOpen || playbackMode !== 'video' || videoBlockedNotice) {
      resetStageInlineStyles();
      bumpSyncRef.current = () => {};
      return;
    }

    let momentumRaf = 0;
    let momentumUntil = 0;

    const syncNow = () => {
      const slotEl = videoSlotRef.current;
      const scrollEl = scrollBodyRef.current;
      if (!slotEl || !scrollEl || !stageEl) return;

      const slotRect = slotEl.getBoundingClientRect();
      const boundsRect = scrollEl.getBoundingClientRect();

      const innerLeft = slotRect.left + 1;
      const innerTop = slotRect.top + 1;
      const innerWidth = Math.max(0, slotRect.width - 2);
      const innerHeight = Math.max(0, slotRect.height - 2);
      const innerRight = innerLeft + innerWidth;
      const innerBottom = innerTop + innerHeight;

      const clipTop = Math.max(0, boundsRect.top - innerTop);
      const clipBottom = Math.max(0, innerBottom - boundsRect.bottom);
      const clipLeft = Math.max(0, boundsRect.left - innerLeft);
      const clipRight = Math.max(0, innerRight - boundsRect.right);

      const visibleHeight = innerHeight - clipTop - clipBottom;
      const visibleWidth = innerWidth - clipLeft - clipRight;

      stageEl.style.width = `${innerWidth}px`;
      stageEl.style.height = `${innerHeight}px`;
      stageEl.style.transform = `translate3d(${innerLeft}px, ${innerTop}px, 0)`;

      if (innerWidth <= 0 || innerHeight <= 0 || visibleHeight <= 2 || visibleWidth <= 2) {
        stageEl.style.opacity = '0';
        stageEl.style.pointerEvents = 'none';
        stageEl.style.clipPath = 'inset(100%)';
        return;
      }

      stageEl.style.opacity = '1';
      stageEl.style.pointerEvents = 'auto';
      stageEl.style.clipPath = `inset(${clipTop}px ${clipRight}px ${clipBottom}px ${clipLeft}px round 15px)`;
    };

    const bumpMomentumSync = () => {
      syncNow();
      momentumUntil = performance.now() + 360;
      if (!momentumRaf) {
        const tick = () => {
          syncNow();
          if (performance.now() < momentumUntil) {
            momentumRaf = requestAnimationFrame(tick);
          } else {
            momentumRaf = 0;
          }
        };
        momentumRaf = requestAnimationFrame(tick);
      }
    };

    bumpSyncRef.current = bumpMomentumSync;
    bumpMomentumSync();

    const settleTimer1 = window.setTimeout(syncNow, 60);
    const settleTimer2 = window.setTimeout(syncNow, 180);

    const scrollNode = scrollBodyRef.current;
    scrollNode?.addEventListener('scroll', bumpMomentumSync, { passive: true });
    scrollNode?.addEventListener('touchmove', bumpMomentumSync, { passive: true });
    scrollNode?.addEventListener('wheel', bumpMomentumSync, { passive: true });
    window.addEventListener('resize', bumpMomentumSync);
    window.addEventListener('scroll', bumpMomentumSync, true);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(bumpMomentumSync) : null;
    if (ro && videoSlotRef.current) ro.observe(videoSlotRef.current);
    if (ro && scrollBodyRef.current) ro.observe(scrollBodyRef.current);

    return () => {
      if (momentumRaf) cancelAnimationFrame(momentumRaf);
      window.clearTimeout(settleTimer1);
      window.clearTimeout(settleTimer2);
      scrollNode?.removeEventListener('scroll', bumpMomentumSync);
      scrollNode?.removeEventListener('touchmove', bumpMomentumSync);
      scrollNode?.removeEventListener('wheel', bumpMomentumSync);
      window.removeEventListener('resize', bumpMomentumSync);
      window.removeEventListener('scroll', bumpMomentumSync, true);
      ro?.disconnect();
      bumpSyncRef.current = () => {};
      resetStageInlineStyles();
    };
  }, [isCinemaOpen, playbackMode, videoBlockedNotice, currentTrack?.id]);

  if (!isCinemaOpen || !currentTrack) return null;

  const eqOptions: Array<{ id: EQPreset; label: string }> = [
    { id: 'flat', label: 'Studio Flat' },
    { id: 'bass', label: 'Bass Boost' },
    { id: 'vocal', label: 'Vocal Clear' },
    { id: 'electronic', label: 'Club / EDM' },
    { id: 'latenight', label: 'Late Night' },
  ];

  const sleepOptions: Array<number | null> = [null, 15, 30, 60];

  const ambientOptions: Array<{ id: AmbientSoundType; label: string; icon: React.ReactNode }> = [
    { id: 'none', label: 'Pure Audio', icon: null },
    { id: 'rain', label: 'Soft Rain', icon: <CloudRain className="w-3.5 h-3.5" /> },
    { id: 'vinyl', label: 'Warm Vinyl', icon: <Disc3 className="w-3.5 h-3.5" /> },
    { id: 'night', label: 'Midnight Room', icon: <Moon className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#07070A] text-[#F5F4F0] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Cinema Now Playing Stage"
    >
      {/* Dynamic Cover-Matched Ambient Backdrop Glow */}
      {currentTrack.coverUrl && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none opacity-25 blur-3xl scale-110 transition-all duration-1000"
          style={{
            backgroundImage: `url(${currentTrack.coverUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#07070A]/75 via-[#07070A]/90 to-[#07070A]"
      />

      {/* Top Cinema Header (pinned above scrollable stage body) */}
      <div className="relative z-30 min-h-14 sm:h-16 px-3 sm:px-6 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2 sm:gap-4 shrink-0 bg-[#07070A]/85 backdrop-blur-md">
        <div className="flex items-center gap-2 sm:gap-3 text-xs text-[#9E9EA9] min-w-0">
          <Radio className="w-4 h-4 text-[#FF3358] shrink-0" />
          <span className="font-medium text-white truncate">Cinema Stage</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline truncate">
            {playbackMode === 'video' ? 'Full Video Mode' : 'Full Audio Mode'}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsCinemaOpen(false);
              setIsDrivingMode(true);
            }}
            aria-label={isBn ? 'ড্রাইভিং মোড' : 'Driving Mode'}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border bg-[#131318] border-white/[0.09] text-[#D4D4DC] hover:text-white transition-colors cursor-pointer"
          >
            <Car className="w-3.5 h-3.5 text-[#FF3358]" />
            <span className="hidden sm:inline">{isBn ? 'ড্রাইভিং মোড' : 'Drive'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsCinemaOpen(false);
              setIsJamModalOpen(true);
            }}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
              jamRoom
                ? 'bg-[#FF3358]/20 border-[#FF3358]/50 text-[#FF6B84]'
                : 'bg-[#131318] border-white/[0.09] text-[#D4D4DC] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#FF3358]" />
            <span className="hidden sm:inline">{jamRoom ? `Jam · ${jamRoom.code}` : isBn ? 'জ্যাম পার্টি' : 'Jam'}</span>
          </button>

          {/* Segmented Audio / Video Switch */}
          <div className="flex items-center gap-1 p-1 bg-[#131318] border border-white/[0.09] rounded-xl">
            <button
              type="button"
              onClick={switchToAudioMode}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                playbackMode === 'audio' ? 'bg-white text-black' : 'text-[#9E9EA9] hover:text-white'
              }`}
            >
              <Music2 className="w-3.5 h-3.5" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => switchToVideoMode(currentTrack)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                playbackMode === 'video' ? 'bg-[#FF3358] text-white' : 'text-[#9E9EA9] hover:text-white'
              }`}
            >
              <Youtube className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCinemaOpen(false)}
            aria-label="Close Cinema Mode"
            className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div
        ref={scrollBodyRef}
        onScroll={() => bumpSyncRef.current()}
        className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
      >
      <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Left Stage: Audio Visualizer & Cover OR Persistent YouTube Video Slot */}
        <div className="lg:col-span-7 space-y-4">
          <div
            ref={videoSlotRef}
            className="rounded-2xl overflow-hidden bg-[#121217]/90 border border-white/[0.1] aspect-video flex items-center justify-center relative shadow-2xl"
          >
            {playbackMode === 'video' && !videoBlockedNotice ? (
              <div className="text-xs text-[#9E9EA9]">Loading full video stream...</div>
            ) : (
              <div className="w-full h-full flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6 p-4 sm:p-8 bg-gradient-to-br from-[#181820]/90 to-[#0B0B0F]/95">
                <CoverArt
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  className="w-28 h-28 sm:w-44 sm:h-44 md:w-52 md:h-52 rounded-xl object-cover shadow-2xl shrink-0"
                />
                <div className="flex-1 w-full min-w-0 space-y-2.5 sm:space-y-4 text-center sm:text-left">
                  <div>
                    <div className="text-[11px] sm:text-xs text-[#9E9EA9] mb-1 truncate">
                      {currentTrack.genre} · {currentTrack.year}
                    </div>
                    <h2
                      data-no-translate="true"
                      translate="no"
                      className="font-display text-lg sm:text-2xl md:text-3xl font-bold text-white leading-tight truncate"
                    >
                      {currentTrack.title}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCinemaOpen(false);
                        navigateToArtist(currentTrack.artist, currentTrack.coverUrl, currentTrack.genre);
                      }}
                      data-no-translate="true"
                      translate="no"
                      className="text-xs sm:text-sm text-[#C5C5CE] hover:text-white hover:underline mt-0.5 truncate max-w-full cursor-pointer"
                    >
                      {currentTrack.artist}
                    </button>
                    <p
                      data-no-translate="true"
                      translate="no"
                      className="text-[11px] text-[#73737E] mt-0.5 truncate hidden sm:block"
                    >
                      {currentTrack.album}
                    </p>
                  </div>
                  <AudioVisualizer isPlaying={isPlaying} barCount={28} />
                </div>
              </div>
            )}
          </div>

          {playbackMode === 'video' && videoBlockedNotice && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#15151C] border border-white/[0.1] text-xs text-[#D4D4DC]">
              <span className="flex-1 min-w-[200px]">{videoBlockedNotice}</span>
              <div className="flex items-center gap-2">
                {activeYoutubeId && (
                  <a
                    href={`https://www.youtube.com/watch?v=${activeYoutubeId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold whitespace-nowrap"
                  >
                    Open on YouTube
                  </a>
                )}
                <button
                  type="button"
                  onClick={switchToAudioMode}
                  className="px-3 py-1.5 rounded-lg bg-white text-black font-semibold whitespace-nowrap cursor-pointer"
                >
                  Switch to Full Audio
                </button>
              </div>
            </div>
          )}

          {/* Actions & Playback Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => hypeTrack(currentTrack)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-[#F5F4F0] flex items-center gap-1.5 tabular-nums cursor-pointer"
              >
                <Flame className="w-4 h-4 text-[#FF3358]" />
                <span>Hype {currentTrack.hypeCount}</span>
              </button>
              <button
                type="button"
                onClick={() => toggleLikeTrack(currentTrack)}
                aria-label={currentTrack.isLiked ? 'Unlike song' : 'Like song'}
                className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                  currentTrack.isLiked
                    ? 'bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FF3358]'
                    : 'bg-white/[0.06] border-white/[0.08] text-[#9E9EA9] hover:text-white'
                }`}
              >
                <Heart className={`w-4 h-4 ${currentTrack.isLiked ? 'fill-current' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() =>
                  isTrackSavedOffline(currentTrack.id)
                    ? removeOfflineTrack(currentTrack.id)
                    : downloadTrackForOffline(currentTrack)
                }
                disabled={downloadingTrackIds[currentTrack.id] !== undefined}
                aria-label={
                  isTrackSavedOffline(currentTrack.id)
                    ? 'Remove from offline storage'
                    : 'Download for offline listening'
                }
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isTrackSavedOffline(currentTrack.id)
                    ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.08] text-[#F5F4F0]'
                }`}
              >
                {downloadingTrackIds[currentTrack.id] !== undefined ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3358]" />
                    <span>Saving...</span>
                  </>
                ) : isTrackSavedOffline(currentTrack.id) ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Saved Offline</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Save Offline</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => openShareModal(currentTrack)}
                aria-label={isBn ? 'গান শেয়ার করুন' : 'Share song'}
                className="px-3.5 py-2 rounded-xl border bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.08] text-xs font-semibold text-[#F5F4F0] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-[#FF3358]" />
                <span>{isBn ? 'শেয়ার' : 'Share'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsRingtoneOpen(true)}
                aria-label={isBn ? '৩০ সেকেন্ড রিংটোন কাটুন' : 'Cut 30s ringtone clip'}
                className="px-3.5 py-2 rounded-xl border bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.08] text-xs font-semibold text-[#F5F4F0] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5 text-[#FF3358]" />
                <span>{isBn ? 'রিংটোন (৩০স)' : '30s Ringtone'}</span>
              </button>
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={playPrev}
                aria-label="Previous track"
                className="p-2 text-[#C5C5CE] hover:text-white cursor-pointer"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
              >
                {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={playNext}
                aria-label="Next track"
                className="p-2 text-[#C5C5CE] hover:text-white cursor-pointer"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Continuous Progress Bar */}
          <div className="flex items-center gap-3 text-xs text-[#9E9EA9] font-mono tabular-nums">
            <span>{formatDuration(currentTime)}</span>
            <input
              type="range"
              aria-label="Seek audio position"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(e) => seekTo(Number(e.target.value))}
              className="flex-1 h-1.5 bg-white/[0.12] rounded-lg appearance-none cursor-pointer accent-[#FF3358]"
            />
            <span>{formatDuration(duration)}</span>
          </div>

          {/* Up Next, DJ Crossfade & Auto-Radio Momentum Strip */}
          <div className="bg-[#121217]/85 border border-white/[0.08] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {upNextTrack ? (
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-[10px] font-semibold text-[#FF6B84] uppercase tracking-wider shrink-0">
                  Up Next
                </span>
                <CoverArt src={upNextTrack.coverUrl} alt={upNextTrack.title} className="w-8 h-8 rounded-md object-cover shrink-0" />
                <div data-no-translate="true" translate="no" className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{upNextTrack.title}</div>
                  <div className="text-[11px] text-[#9E9EA9] truncate">{upNextTrack.artist}</div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#9E9EA9]">
                {isBn ? 'বিরতিহীন স্মুথ মিক্সিং ও রেডিও মোড' : 'Seamless Mix & Infinite Radio'}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleCrossfade}
                aria-pressed={isCrossfadeEnabled}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  isCrossfadeEnabled
                    ? 'bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FF6B84]'
                    : 'bg-white/[0.05] border-white/[0.08] text-[#9E9EA9]'
                }`}
              >
                Crossfade {isCrossfadeEnabled ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={toggleAutoRadio}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                  isAutoRadioEnabled
                    ? 'bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FF6B84]'
                    : 'bg-white/[0.05] border-white/[0.08] text-[#9E9EA9]'
                }`}
              >
                Auto-Radio {isAutoRadioEnabled ? 'On' : 'Off'}
              </button>
              {upNextTrack && (
                <button
                  type="button"
                  onClick={playNext}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-semibold text-white cursor-pointer"
                >
                  Play Now
                </button>
              )}
            </div>
          </div>

          {/* Ambient Soundscape Layer Mixer (Soft Rain, Warm Vinyl, Midnight Room) */}
          <div className="bg-[#121217]/85 border border-white/[0.08] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C5C5CE]">
                <Sparkles className="w-3.5 h-3.5 text-[#FF3358]" />
                <span>Ambient Room Atmosphere Mixer</span>
              </div>
              {ambientSound !== 'none' && (
                <div className="flex items-center gap-2 text-[11px] text-[#9E9EA9]">
                  <span>Mix</span>
                  <input
                    type="range"
                    aria-label="Ambient soundscape level"
                    min={0.05}
                    max={0.8}
                    step={0.05}
                    value={ambientVolume}
                    onChange={(e) => setAmbientVolume(Number(e.target.value))}
                    className="w-20 h-1 bg-white/[0.15] rounded-lg appearance-none cursor-pointer accent-[#FF3358]"
                  />
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ambientOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAmbientSound(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    ambientSound === opt.id
                      ? 'bg-[#FF3358] text-white'
                      : 'bg-white/[0.05] text-[#9E9EA9] hover:text-white'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Karaoke Sing & Record Studio */}
          <KaraokeRecorderCard
            track={currentTrack}
            isVocalSoftOn={isKaraokeVocalSoften}
            onToggleVocalSoft={toggleKaraokeVocalSoften}
            isBn={isBn}
          />

          {/* Audio Studio Controls: 5-Band EQ, Spatial Audio, Volume Normalization & Sleep Timer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="bg-[#121217]/85 border border-white/[0.08] rounded-xl p-4 space-y-3 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#C5C5CE]">
                  <Sliders className="w-3.5 h-3.5 text-[#FF3358]" />
                  <span>5-Band Studio Equalizer &amp; Audio Engine</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleSpatialAudio}
                    aria-pressed={isSpatialAudio}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      isSpatialAudio
                        ? 'bg-[#FF3358]/20 border-[#FF3358]/50 text-[#FF6B84]'
                        : 'bg-white/[0.04] border-white/[0.08] text-[#9E9EA9] hover:text-white'
                    }`}
                  >
                    Spatial Stage {isSpatialAudio ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleVolumeNormalization}
                    aria-pressed={isVolumeNormalized}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      isVolumeNormalized
                        ? 'bg-[#FF3358]/20 border-[#FF3358]/50 text-[#FF6B84]'
                        : 'bg-white/[0.04] border-white/[0.08] text-[#9E9EA9] hover:text-white'
                    }`}
                  >
                    Normalize {isVolumeNormalized ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleDataSaver}
                    aria-pressed={isDataSaver}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      isDataSaver
                        ? 'bg-[#10B981]/20 border-[#10B981]/50 text-[#34D399]'
                        : 'bg-white/[0.04] border-white/[0.08] text-[#9E9EA9] hover:text-white'
                    }`}
                  >
                    Data Saver {isDataSaver ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {eqOptions.map((eq) => (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => setEqPreset(eq.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      eqPreset === eq.id
                        ? 'bg-[#FF3358] text-white'
                        : 'bg-white/[0.05] text-[#9E9EA9] hover:text-white'
                    }`}
                  >
                    {eq.label}
                  </button>
                ))}
              </div>

              {/* Slowed + Reverb, Nightcore & Custom Playback Speed */}
              <div className="bg-[#0B0B10]/85 border border-white/[0.07] rounded-xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#D4D4DC]">
                    <Gauge className="w-3.5 h-3.5 text-[#FF3358]" />
                    <span>{isBn ? 'সাউন্ড স্টাইল ও স্পিড (Slowed + Reverb)' : 'Sound Vibe & Speed'}</span>
                  </div>
                  <span data-no-translate="true" translate="no" className="font-mono text-[11px] font-bold text-[#FF6B84]">
                    {playbackSpeed.toFixed(2)}x
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'normal', label: isBn ? 'স্টুডিও নরমাল (1.0x)' : 'Studio Normal' },
                      { id: 'slowed-reverb', label: 'Slowed + Reverb' },
                      { id: 'nightcore', label: 'Nightcore / Sped Up' },
                    ] as Array<{ id: AudioStylePreset; label: string }>
                  ).map((styleOpt) => (
                    <button
                      key={styleOpt.id}
                      type="button"
                      onClick={() => setAudioStylePreset(styleOpt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        audioStylePreset === styleOpt.id
                          ? 'bg-[#FF3358] border-[#FF3358] text-white'
                          : 'bg-white/[0.04] border-white/[0.08] text-[#B5B5C0] hover:text-white'
                      }`}
                    >
                      {styleOpt.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2.5 text-[10px] font-mono text-[#73737E]">
                  <span>0.75x</span>
                  <input
                    type="range"
                    aria-label="Playback speed"
                    min={0.75}
                    max={1.5}
                    step={0.05}
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                    className="flex-1 h-1.5 bg-white/[0.12] rounded-lg appearance-none cursor-pointer accent-[#FF3358]"
                  />
                  <span>1.50x</span>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2 sm:gap-3 pt-1">
                {(
                  [
                    { key: 'subBass', label: '60Hz', name: 'Sub' },
                    { key: 'bass', label: '250Hz', name: 'Bass' },
                    { key: 'mid', label: '1kHz', name: 'Mid' },
                    { key: 'treble', label: '4kHz', name: 'Treble' },
                    { key: 'brilliance', label: '12kHz', name: 'Air' },
                  ] as const
                ).map((band) => {
                  const val = eqBands[band.key];
                  return (
                    <div
                      key={band.key}
                      className="bg-[#0A0A0D]/70 border border-white/[0.06] rounded-lg p-2 flex flex-col items-center gap-1.5"
                    >
                      <span className="font-mono text-[10px] tabular-nums text-[#FF6B84]">
                        {val > 0 ? `+${val}` : val}dB
                      </span>
                      <input
                        type="range"
                        aria-label={`${band.name} equalizer band`}
                        min={-12}
                        max={12}
                        step={1}
                        value={val}
                        onChange={(e) => setEqBand(band.key, Number(e.target.value))}
                        className="w-full h-1.5 bg-white/[0.12] rounded-lg appearance-none cursor-pointer accent-[#FF3358]"
                      />
                      <span className="text-[10px] font-medium text-[#9E9EA9]">{band.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-[#121217]/85 border border-white/[0.08] rounded-xl p-4 space-y-2.5 sm:col-span-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#C5C5CE]">
                <Timer className="w-3.5 h-3.5 text-[#FF3358]" />
                <span>Sleep Timer</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sleepOptions.map((mins) => (
                  <button
                    key={String(mins)}
                    type="button"
                    onClick={() => setSleepTimer(mins)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                      sleepTimerMinutes === mins && sleepTimerMode === 'duration'
                        ? 'bg-[#FF3358] text-white'
                        : 'bg-white/[0.05] text-[#9E9EA9] hover:text-white'
                    }`}
                  >
                    {mins === null ? 'Off' : `${mins}m`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSleepTimerMode(sleepTimerMode === 'end_of_track' ? null : 'end_of_track')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    sleepTimerMode === 'end_of_track'
                      ? 'bg-[#A78BFA] text-black font-semibold'
                      : 'bg-white/[0.05] text-[#9E9EA9] hover:text-white'
                  }`}
                >
                  {isBn ? 'গান শেষে' : 'End of track'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel: Synced Live Karaoke & Lyrics Spotlight */}
        <div className="lg:col-span-5 bg-[#121217]/85 border border-white/[0.08] rounded-2xl p-6 flex flex-col min-h-[300px] max-h-[600px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
            <div className="flex items-center gap-2">
              <Mic2 className="w-4 h-4 text-[#FF3358]" />
              <h3 className="font-display font-bold text-base">
                {syncedLines.length > 0 ? (isBn ? 'লাইভ কারাওকে লিরিক্স' : 'Live Karaoke Lyrics') : 'Lyrics'}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleTranslateLyrics}
                disabled={translatingLyrics}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                  showTranslatedLyrics
                    ? 'bg-[#FF3358] border-[#FF3358] text-white'
                    : 'bg-white/[0.06] border-white/[0.08] text-[#C5C5CE] hover:text-white'
                }`}
              >
                {translatingLyrics ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Languages className="w-3 h-3" />
                )}
                <span>
                  {showTranslatedLyrics
                    ? isBn
                      ? 'মূল লিরিক্স'
                      : 'Translated'
                    : isBn
                    ? `অর্থ ও অনুবাদ`
                    : `Translate (${targetTranslateLangInfo.nativeName})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsQuoteOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-[#FF3358]/15 hover:bg-[#FF3358]/25 border border-[#FF3358]/35 text-[11px] font-semibold text-[#FF6B84] flex items-center gap-1 cursor-pointer"
              >
                <Quote className="w-3 h-3" />
                <span>{isBn ? 'কোট কার্ড' : 'Quote Card'}</span>
              </button>
              <button
                type="button"
                onClick={toggleKaraokeVocalSoften}
                aria-pressed={isKaraokeVocalSoften}
                title={isBn ? 'মূল কণ্ঠস্বর একটু কমিয়ে মিউজিক বাড়ান' : 'Soften lead vocals so you can sing along'}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                  isKaraokeVocalSoften
                    ? 'bg-[#FF3358] border-[#FF3358] text-white'
                    : 'bg-white/[0.06] border-white/[0.08] text-[#C5C5CE] hover:text-white'
                }`}
              >
                <AudioLines className="w-3 h-3" />
                <span>{isKaraokeVocalSoften ? 'Vocal-Soft On' : 'Vocal-Soft'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLargeLyrics((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-[#C5C5CE] cursor-pointer"
              >
                {largeLyrics ? 'Compact' : 'Large'}
              </button>
            </div>

            {syncedLines.length > 0 && (
              <div className="w-full space-y-1.5 pt-2 text-[11px] text-[#9E9EA9]">
                {Math.abs(currentTrack.lyricDurationMismatchSeconds || 0) >= 6 && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#FFB547]/10 border border-[#FFB547]/25 text-[#FFD38A] text-[10px]">
                    <span>
                      {isBn
                        ? `এই ${playbackMode === 'video' ? 'ভিডিওর' : 'অডিওর'} দৈর্ঘ্য লিরিক্স টাইমিং থেকে প্রায় ${Math.abs(
                            currentTrack.lyricDurationMismatchSeconds || 0
                          )}s ভিন্ন — নিচ থেকে সিঙ্ক সমন্বয় করুন।`
                        : `Track length differs ~${Math.abs(
                            currentTrack.lyricDurationMismatchSeconds || 0
                          )}s from lyric timing — fine-tune offset below.`}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span>
                    {isBn ? 'লিরিক্স টাইমিং সমন্বয়' : 'Lyrics sync offset'}
                    {currentTrack.lyricSource === 'youtube'
                      ? isBn
                        ? ' · ভিডিও ক্যাপশন'
                        : ' · Video captions'
                      : currentTrack.lyricSource === 'lrclib'
                      ? isBn
                        ? ' · স্টুডিও টাইমিং'
                        : ' · Studio timing'
                      : ''}
                  </span>
                  <div className="flex items-center gap-1 font-mono">
                    <button
                      type="button"
                      onClick={() => updateLyricOffset((v) => v - 0.5)}
                      className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-white cursor-pointer"
                    >
                      -0.5s
                    </button>
                    <button
                      type="button"
                      onClick={() => updateLyricOffset(0)}
                      title="Reset lyrics timing offset"
                      className="px-2 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.1] text-[#C5C5CE] flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span data-no-translate="true" translate="no">
                        {lyricOffsetSec > 0 ? `+${lyricOffsetSec}s` : `${lyricOffsetSec}s`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateLyricOffset((v) => v + 0.5)}
                      className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-white cursor-pointer"
                    >
                      +0.5s
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {showTranslatedLyrics && lyricMeaning && (
            <div
              data-no-translate="true"
              translate="no"
              className="mt-3 p-3 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#F5F4F0] space-y-1"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#FF6B84]">
                {isBn ? 'গানের মূল ভাবার্থ' : 'Song Meaning'}
              </div>
              <p className="leading-relaxed text-[#E8E8EF]">{lyricMeaning}</p>
            </div>
          )}

          {lyricTranslateError && (
            <div className="mt-3 p-2.5 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF8599]">
              {lyricTranslateError}
            </div>
          )}

          <div
            ref={lyricsScrollRef}
            onWheel={handleManualLyricsScrollIntent}
            onTouchMove={handleManualLyricsScrollIntent}
            onPointerDown={handleManualLyricsScrollIntent}
            className={`relative flex-1 overflow-y-auto overscroll-contain pt-4 leading-relaxed transition-all ${
              largeLyrics ? 'text-base sm:text-lg font-medium leading-loose' : 'text-sm'
            }`}
          >
            {loadingLyrics ? (
              <div className="text-[#9E9EA9]">
                {isBn ? 'গানের লিরিক্স খোঁজা হচ্ছে...' : 'Finding synced lyrics for you...'}
              </div>
            ) : syncedLines.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 pb-2">
                  <span className="text-[11px] text-[#8E8E9B]">
                    {isBn ? 'যেকোনো লাইনে চাপ দিলে গান সেখান থেকে বাজবে' : 'Tap any line to jump directly to that moment'}
                  </span>
                  {isLyricSyncPaused && (
                    <button
                      type="button"
                      onClick={resumeLyricSyncNow}
                      className="px-2 py-0.5 rounded-full bg-[#FF3358]/20 border border-[#FF3358]/40 text-[10px] font-semibold text-[#FF8599] hover:bg-[#FF3358] hover:text-white transition-colors cursor-pointer shrink-0"
                    >
                      {isBn ? 'সিঙ্ক চালু করুন' : 'Resume Sync'}
                    </button>
                  )}
                </div>
                {syncedLines.map((line, i) => {
                  const isActive = i === activeLyricIndex;
                  const isPast = activeLyricIndex >= 0 && i < activeLyricIndex;
                  const translatedLine = showTranslatedLyrics ? translatedLines[i] : '';
                  return (
                    <button
                      key={`${line.time}-${i}`}
                      ref={isActive ? activeLyricRef : null}
                      type="button"
                      onClick={() => seekTo(line.time)}
                      className={`w-full text-left px-3 py-2 rounded-xl transition-all cursor-pointer flex items-baseline gap-3 ${
                        isActive
                          ? 'bg-[#FF3358]/15 border border-[#FF3358]/40 text-white font-semibold scale-[1.01]'
                          : isPast
                          ? 'text-[#73737E] hover:text-[#C5C5CE] hover:bg-white/[0.03]'
                          : 'text-[#C5C5CE] hover:text-white hover:bg-white/[0.04]'
                      }`}
                    >
                      <span
                        data-no-translate="true"
                        translate="no"
                        className={`text-[10px] font-mono tabular-nums shrink-0 ${
                          isActive ? 'text-[#FF6B84]' : 'text-[#5C5C66]'
                        }`}
                      >
                        {formatDuration(line.time)}
                      </span>
                      <span data-no-translate="true" translate="no" className="flex-1 space-y-0.5">
                        <span className="block">{line.text}</span>
                        {translatedLine && translatedLine !== line.text && (
                          <span className="block text-xs font-normal text-[#FF90A3]">
                            {translatedLine}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : lyricsText || currentTrack.lyrics ? (
              showTranslatedLyrics && translatedLines.length > 0 ? (
                <div data-no-translate="true" translate="no" className="space-y-3 text-[#E2E2EA]">
                  {(lyricsText || currentTrack.lyrics)
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((origLine, idx) => (
                      <div key={idx} className="space-y-0.5">
                        <div className="text-white">{origLine}</div>
                        {translatedLines[idx] && translatedLines[idx] !== origLine && (
                          <div className="text-xs text-[#FF90A3]">{translatedLines[idx]}</div>
                        )}
                      </div>
                    ))}
                </div>
              ) : (
                <div data-no-translate="true" translate="no" className="whitespace-pre-line text-[#E2E2EA]">
                  {lyricsText || currentTrack.lyrics}
                </div>
              )
            ) : (
              <div className="whitespace-pre-line text-[#9E9EA9]">
                {isBn
                  ? 'এই গানটির লিরিক্স এখনো পাওয়া যায়নি — মিউজিক উপভোগ করুন।'
                  : 'No lyrics published for this recording yet—sink into the melody and ambient atmosphere.'}
              </div>
            )}
          </div>
        </div>
      </div>
      </div>

      <LyricQuoteModal
        track={currentTrack}
        isOpen={isQuoteOpen}
        onClose={() => setIsQuoteOpen(false)}
      />
      <RingtoneCutterModal
        track={currentTrack}
        isOpen={isRingtoneOpen}
        onClose={() => setIsRingtoneOpen(false)}
      />
    </div>
  );
};
