import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useMusic } from '../context/MusicContext';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Shuffle,
  Repeat,
  Heart,
  Flame,
  Maximize2,
  ListMusic,
  Youtube,
  Music2,
  Loader2,
  X,
  Mic2,
  ArrowUp,
  ArrowDown,
  Trash2,
  Car,
  Moon,
} from 'lucide-react';
import { CoverArt } from './CoverArt';
import { formatCompactCount, formatDuration } from '../utils/musicLogic';
import { SleepTimerModal } from './SleepTimerModal';
import { EqualizerBars, SPRING_SNAPPY, STUDIO_EASE } from './MotionPrimitives';

export const PlayerBar: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    isResolvingStream,
    currentTime,
    duration,
    volume,
    isShuffle,
    isRepeat,
    queue,
    playbackMode,
    switchToAudioMode,
    switchToVideoMode,
    togglePlay,
    seekTo,
    setVolume,
    toggleShuffle,
    toggleRepeat,
    playNext,
    playPrev,
    playTrack,
    moveQueueItem,
    removeFromQueue,
    toggleLikeTrack,
    hypeTrack,
    isAutoRadioEnabled,
    toggleAutoRadio,
    setIsCinemaOpen,
    setSelectedTrackDetail,
    setActiveTab,
    setIsDrivingMode,
    sleepTimerMinutes,
    sleepTimerMode,
    uiLang,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [showQueue, setShowQueue] = useState(false);
  const [showSleepTimerModal, setShowSleepTimerModal] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  if (!currentTrack) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const volPct = Math.round(volume * 100);
  const hasSleepTimer = Boolean(sleepTimerMinutes || sleepTimerMode === 'end_of_track');

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && target.tagName === 'INPUT') return;
    const t = e.touches[0];
    if (t) {
      touchStartRef.current = { x: t.clientX, y: t.clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (dy < -45 && Math.abs(dy) > Math.abs(dx) * 1.3) {
      setShowQueue(false);
      setIsCinemaOpen(true);
      return;
    }
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) playNext();
      else playPrev();
    }
  };

  return (
    <motion.div
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.32, ease: STUDIO_EASE }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed bottom-14 md:bottom-0 left-0 right-0 h-14 sm:h-16 md:h-20 zn-glass border-t border-white/[0.085] px-2.5 sm:px-5 md:px-7 flex items-center justify-between gap-2 sm:gap-4 z-40 text-[#F5F4F0] select-none shadow-[0_-16px_48px_rgba(0,0,0,0.5)]"
    >
      {/* GPU-accelerated top hairline progress indicator */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/[0.06] pointer-events-none overflow-hidden">
        <div
          className="h-full w-full origin-left bg-gradient-to-r from-[#FF3358] via-[#FF6B84] to-[#818CF8] transition-transform duration-200 ease-linear"
          style={{ transform: `scaleX(${progressPct / 100})` }}
        />
      </div>

      {/* Left: Track Info */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1 sm:flex-initial sm:w-[200px] md:w-[230px] lg:w-1/4">
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => {
            setSelectedTrackDetail(currentTrack);
            setActiveTab('track-detail');
          }}
          className={`relative shrink-0 rounded-xl overflow-hidden cursor-pointer ${
            isPlaying ? 'shadow-[0_0_24px_rgba(255,51,88,0.28)]' : ''
          }`}
          aria-label={`View details for ${currentTrack.title}`}
        >
          <CoverArt
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            className="w-10 h-10 sm:w-11 sm:h-11 md:w-12 md:h-12 object-cover"
          />
        </motion.button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSelectedTrackDetail(currentTrack);
                setActiveTab('track-detail');
              }}
              data-no-translate="true"
              translate="no"
              className="font-semibold text-xs sm:text-sm text-white truncate block max-w-full hover:text-[#FF6B84] transition-colors text-left cursor-pointer"
            >
              {currentTrack.title}
            </button>
            {isPlaying && (
              <span className="hidden sm:inline-flex shrink-0">
                <EqualizerBars active className="h-3" />
              </span>
            )}
          </div>
          {isResolvingStream ? (
            <p className="text-[11px] sm:text-xs text-[#9E9EA9] truncate">Loading full audio...</p>
          ) : (
            <p
              data-no-translate="true"
              translate="no"
              className="text-[11px] sm:text-xs text-[#9E9EA9] truncate"
            >
              {currentTrack.artist}
            </p>
          )}
        </div>

        <div className="hidden lg:flex items-center gap-1 ml-1 shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => toggleLikeTrack(currentTrack)}
            aria-label={currentTrack.isLiked ? 'Unlike song' : 'Like song'}
            className={`p-1.5 rounded-full transition-colors cursor-pointer ${
              currentTrack.isLiked ? 'text-[#FF3358]' : 'text-[#8E8E9B] hover:text-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${currentTrack.isLiked ? 'fill-current' : ''}`} />
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => hypeTrack(currentTrack)}
            aria-label="Hype this track"
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-[#F5F4F0] tabular-nums transition-colors cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-[#FF3358]" />
            <span data-no-translate="true" translate="no">{formatCompactCount(currentTrack.hypeCount)}</span>
          </motion.button>
        </div>
      </div>

      {/* Center: Playback Controls & Seekbar */}
      <div className="flex flex-col items-center gap-1 sm:gap-1.5 sm:flex-1 max-w-xl shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-4 md:gap-5">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            className={`hidden md:inline-flex p-1 transition-colors cursor-pointer ${
              isShuffle ? 'text-[#FF3358]' : 'text-[#7A7A86] hover:text-white'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={playPrev}
            aria-label="Previous track"
            className="text-[#C5C5CE] hover:text-white transition-colors p-1 cursor-pointer"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-white text-[#07070A] flex items-center justify-center shadow-[0_6px_22px_rgba(255,255,255,0.22)] cursor-pointer"
          >
            {isResolvingStream ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={playNext}
            aria-label="Next track"
            className="text-[#C5C5CE] hover:text-white transition-colors p-1 cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </motion.button>
          <button
            type="button"
            onClick={toggleRepeat}
            aria-label="Toggle repeat"
            className={`hidden md:inline-flex p-1 transition-colors cursor-pointer ${
              isRepeat ? 'text-[#FF3358]' : 'text-[#7A7A86] hover:text-white'
            }`}
          >
            <Repeat className="w-4 h-4" />
          </button>
        </div>

        <div className="w-full hidden sm:flex items-center gap-2.5 text-[11px] text-[#9696A3] font-mono tabular-nums">
          <span data-no-translate="true" translate="no" className="w-9 text-right">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            aria-label="Audio progress"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => seekTo(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, #FF3358 ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
            }}
            className="zn-slider flex-1 h-1 rounded-full"
          />
          <span data-no-translate="true" translate="no" className="w-9">
            {formatDuration(duration)}
          </span>
        </div>
      </div>

      {/* Right: Audio/Video Mode Switch, Queue, Sleep, Cinema, Volume */}
      <div className="flex items-center gap-1 sm:gap-1.5 justify-end shrink-0 sm:w-[200px] md:w-[230px] lg:w-1/4">
        <button
          type="button"
          onClick={() =>
            playbackMode === 'video' ? switchToAudioMode() : switchToVideoMode(currentTrack)
          }
          aria-label={playbackMode === 'video' ? 'Switch to Audio mode' : 'Switch to Video mode'}
          title={playbackMode === 'video' ? 'Switch to Audio' : 'Watch Video'}
          className={`sm:hidden p-2 rounded-full transition-colors cursor-pointer ${
            playbackMode === 'video' ? 'bg-[#FF3358] text-white' : 'bg-white/[0.06] text-[#C5C5CE]'
          }`}
        >
          {playbackMode === 'video' ? <Youtube className="w-4 h-4" /> : <Music2 className="w-4 h-4" />}
        </button>

        <div className="hidden sm:flex items-center p-0.5 bg-white/[0.05] border border-white/[0.08] rounded-full">
          <button
            type="button"
            onClick={switchToAudioMode}
            aria-label="Audio only mode"
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              playbackMode === 'audio' ? 'bg-white text-black' : 'text-[#9E9EA9] hover:text-white'
            }`}
          >
            <Music2 className="w-3 h-3" />
            <span className="hidden md:inline">Audio</span>
          </button>
          <button
            type="button"
            onClick={() => switchToVideoMode(currentTrack)}
            aria-label="Video mode"
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
              playbackMode === 'video' ? 'bg-[#FF3358] text-white' : 'text-[#9E9EA9] hover:text-white'
            }`}
          >
            <Youtube className="w-3 h-3" />
            <span className="hidden md:inline">Video</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowQueue(false);
            setIsCinemaOpen(true);
          }}
          aria-label="Open Lyrics & Karaoke"
          title="Lyrics & Karaoke"
          className="p-2 rounded-full text-[#9E9EA9] hover:text-[#FF3358] hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <Mic2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setShowQueue((q) => !q)}
          aria-label="Toggle play queue"
          title="Queue"
          className={`p-2 rounded-full transition-colors cursor-pointer ${
            showQueue ? 'bg-[#FF3358]/20 text-[#FF3358]' : 'text-[#9E9EA9] hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <ListMusic className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setShowSleepTimerModal(true)}
          aria-label="Sleep Timer"
          title={
            hasSleepTimer
              ? sleepTimerMode === 'end_of_track'
                ? (isBn ? 'গান শেষে বন্ধ হবে' : 'Sleep timer: End of track')
                : (isBn ? `স্লিপ টাইমার সক্রিয় (${sleepTimerMinutes}মি)` : `Sleep timer active (${sleepTimerMinutes}m)`)
              : (isBn ? 'স্লিপ টাইমার' : 'Sleep Timer')
          }
          className={`relative p-2 rounded-full transition-colors cursor-pointer ${
            hasSleepTimer
              ? 'bg-[#A78BFA]/20 text-[#C4B5FD] shadow-[0_0_16px_rgba(167,139,250,0.35)]'
              : 'text-[#9E9EA9] hover:text-[#C4B5FD] hover:bg-white/[0.05]'
          }`}
        >
          <Moon className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setShowQueue(false);
            setIsDrivingMode(true);
          }}
          aria-label={isBn ? 'ড্রাইভিং মোড খুলুন' : 'Open Driving & Focus Mode'}
          title={isBn ? 'ড্রাইভিং মোড' : 'Driving Mode'}
          className="hidden sm:inline-flex p-2 rounded-full text-[#9E9EA9] hover:text-[#FF3358] hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <Car className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setShowQueue(false);
            setIsCinemaOpen(true);
          }}
          aria-label="Open Cinema Stage & Visualizer"
          title="Cinema Stage & Lyrics"
          className="p-2 rounded-full text-[#9E9EA9] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        <div className="hidden xl:flex items-center gap-2 ml-1">
          <Volume2 className="w-4 h-4 text-[#9E9EA9]" />
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, #F5F4F0 ${volPct}%, rgba(255,255,255,0.14) ${volPct}%)`,
            }}
            className="zn-slider w-20 h-1 rounded-full"
          />
        </div>
      </div>

      {/* Animated Queue Drawer */}
      <AnimatePresence>
        {showQueue && (
          <>
            <motion.div
              key="queue-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
              onClick={() => setShowQueue(false)}
              aria-hidden="true"
            />
            <motion.div
              key="queue-panel"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.96 }}
              transition={SPRING_SNAPPY}
              className="fixed sm:absolute bottom-32 sm:bottom-20 md:bottom-24 left-3 right-3 sm:left-auto sm:right-5 sm:w-84 max-h-72 sm:max-h-96 zn-glass border border-white/[0.12] rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-4 flex flex-col z-50"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] gap-2">
                <div>
                  <h3 className="font-display font-bold text-sm">Up Next ({queue.length})</h3>
                  <p className="text-[11px] text-[#8E8E9B]">
                    {isAutoRadioEnabled ? 'Infinite Radio keeps matching songs flowing' : 'Stops at queue end'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleAutoRadio}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold cursor-pointer transition-colors ${
                      isAutoRadioEnabled ? 'bg-[#FF3358]/20 text-[#FF6B84]' : 'bg-white/[0.07] text-[#9E9EA9]'
                    }`}
                  >
                    Radio {isAutoRadioEnabled ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQueue(false)}
                    aria-label="Close queue"
                    className="p-1 rounded-full text-[#9E9EA9] hover:text-white hover:bg-white/[0.08] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto pt-2 space-y-0.5">
                {queue.map((t, qIdx) => {
                  const active = t.id === currentTrack.id;
                  return (
                    <div
                      key={t.id}
                      className={`w-full flex items-center gap-2 p-2 rounded-xl transition-colors ${
                        active ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => playTrack(t)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <CoverArt src={t.coverUrl} alt={t.title} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                        <div data-no-translate="true" translate="no" className="min-w-0 flex-1">
                          <div className={`text-xs font-semibold truncate ${active ? 'text-[#FF3358]' : 'text-white'}`}>
                            {t.title}
                          </div>
                          <div className="text-[11px] text-[#9E9EA9] truncate">{t.artist}</div>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveQueueItem(qIdx, qIdx - 1)}
                          disabled={qIdx === 0}
                          aria-label={`Move ${t.title} up in queue`}
                          title="Move Up"
                          className="p-1 rounded text-[#8E8E9B] hover:text-white disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveQueueItem(qIdx, qIdx + 1)}
                          disabled={qIdx === queue.length - 1}
                          aria-label={`Move ${t.title} down in queue`}
                          title="Move Down"
                          className="p-1 rounded text-[#8E8E9B] hover:text-white disabled:opacity-25 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {!active && (
                          <button
                            type="button"
                            onClick={() => removeFromQueue(t.id)}
                            aria-label={`Remove ${t.title} from queue`}
                            title="Remove from Queue"
                            className="p-1 rounded text-[#8E8E9B] hover:text-[#FF3358] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <SleepTimerModal
        isOpen={showSleepTimerModal}
        onClose={() => setShowSleepTimerModal(false)}
      />
    </motion.div>
  );
};
