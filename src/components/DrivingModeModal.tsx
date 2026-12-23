import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Car, X, Play, Pause, SkipBack, SkipForward, Heart } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { CoverArt } from './CoverArt';
import { formatDuration } from '../utils/musicLogic';

export const DrivingModeModal: React.FC = () => {
  const {
    isDrivingMode,
    setIsDrivingMode,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    playNext,
    playPrev,
    toggleLikeTrack,
    seekTo,
    uiLang,
  } = useMusic();

  const isBn = uiLang === 'bn';

  useEffect(() => {
    if (!isDrivingMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDrivingMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDrivingMode, setIsDrivingMode]);

  if (!isDrivingMode || !currentTrack || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[95] bg-[#050508] text-white flex flex-col justify-between p-4 sm:p-8 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Driving and Focus Minimal Mode"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#14141C] border border-white/[0.1]">
          <Car className="w-5 h-5 text-[#FF3358]" />
          <span className="text-sm font-bold tracking-wide">
            {isBn ? 'ড্রাইভিং / ফোকাস মোড' : 'Driving & Focus Mode'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsDrivingMode(false)}
          aria-label="Exit Driving Mode"
          className="px-4 py-2.5 rounded-2xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.15] text-sm font-bold flex items-center gap-2 cursor-pointer"
        >
          <X className="w-5 h-5" />
          <span>{isBn ? 'বন্ধ করুন' : 'Exit'}</span>
        </button>
      </div>

      {/* Main Centered High-Contrast Now Playing */}
      <div className="flex-1 flex flex-col items-center justify-center gap-6 sm:gap-8 max-w-2xl w-full mx-auto text-center">
        <div className="w-44 h-44 sm:w-56 sm:h-56 rounded-3xl overflow-hidden border-2 border-white/[0.14] shadow-[0_0_60px_rgba(255,51,88,0.22)]">
          <CoverArt
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-2 w-full px-2">
          <h2
            data-no-translate="true"
            translate="no"
            className="font-display text-2xl sm:text-4xl font-extrabold text-white truncate"
          >
            {currentTrack.title}
          </h2>
          <p
            data-no-translate="true"
            translate="no"
            className="text-base sm:text-xl font-medium text-[#C5C5CE] truncate"
          >
            {currentTrack.artist}
          </p>
        </div>

        {/* High-Visibility Progress Bar */}
        <div className="w-full flex items-center gap-3 text-xs sm:text-sm font-mono tabular-nums text-[#B5B5C2]">
          <span data-no-translate="true" translate="no">{formatDuration(currentTime)}</span>
          <input
            type="range"
            aria-label="Seek track position in driving mode"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => seekTo(Number(e.target.value))}
            className="flex-1 h-2.5 bg-white/[0.16] rounded-full appearance-none cursor-pointer accent-[#FF3358]"
          />
          <span data-no-translate="true" translate="no">{formatDuration(duration)}</span>
        </div>

        {/* Oversized High-Contrast Tap Targets */}
        <div className="flex items-center justify-center gap-5 sm:gap-8 pt-2">
          <button
            type="button"
            onClick={playPrev}
            aria-label="Previous song"
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#16161F] hover:bg-[#22222F] border-2 border-white/[0.12] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <SkipBack className="w-8 h-8 sm:w-10 sm:h-10 fill-current" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#FF3358] hover:bg-[#E6294B] text-white flex items-center justify-center shadow-[0_0_40px_rgba(255,51,88,0.5)] active:scale-95 transition-transform cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-10 h-10 sm:w-12 sm:h-12 fill-current" />
            ) : (
              <Play className="w-10 h-10 sm:w-12 sm:h-12 fill-current ml-1" />
            )}
          </button>

          <button
            type="button"
            onClick={playNext}
            aria-label="Next song"
            className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#16161F] hover:bg-[#22222F] border-2 border-white/[0.12] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          >
            <SkipForward className="w-8 h-8 sm:w-10 sm:h-10 fill-current" />
          </button>
        </div>
      </div>

      {/* Bottom Safe Like Action */}
      <div className="flex justify-center pt-4">
        <button
          type="button"
          onClick={() => toggleLikeTrack(currentTrack)}
          className={`px-8 py-4 rounded-2xl border-2 text-sm sm:text-base font-bold flex items-center gap-3 active:scale-95 transition-all cursor-pointer ${
            currentTrack.isLiked
              ? 'bg-[#FF3358]/20 border-[#FF3358] text-[#FF6B84]'
              : 'bg-[#14141C] border-white/[0.12] text-[#D4D4DC] hover:text-white'
          }`}
        >
          <Heart className={`w-6 h-6 ${currentTrack.isLiked ? 'fill-current' : ''}`} />
          <span>{currentTrack.isLiked ? (isBn ? 'লাইক করা আছে' : 'Saved in Liked Songs') : isBn ? 'গানটি লাইক করুন' : 'Like Song'}</span>
        </button>
      </div>
    </div>,
    document.body
  );
};
