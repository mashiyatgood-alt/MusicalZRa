import React, { useEffect, useState } from 'react';
import { useMusic } from '../context/MusicContext';
import { Moon, X, Check, Timer } from 'lucide-react';
import { computeSleepTimerRemainingSeconds, formatDuration } from '../utils/musicLogic';

export const SleepTimerModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const {
    sleepTimerMinutes,
    setSleepTimer,
    sleepTimerMode,
    setSleepTimerMode,
    sleepTimerTargetTimeMs,
    currentTrack,
    uiLang,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [timeLeftStr, setTimeLeftStr] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !sleepTimerTargetTimeMs) return;
    const update = () => {
      const remainingSecs = computeSleepTimerRemainingSeconds(sleepTimerTargetTimeMs);
      setTimeLeftStr(formatDuration(remainingSecs));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [isOpen, sleepTimerTargetTimeMs]);

  if (!isOpen) return null;

  const options = [
    { label: isBn ? '৫ মিনিট' : '5 mins', mins: 5 },
    { label: isBn ? '১৫ মিনিট' : '15 mins', mins: 15 },
    { label: isBn ? '৩০ মিনিট' : '30 mins', mins: 30 },
    { label: isBn ? '৪৫ মিনিট' : '45 mins', mins: 45 },
    { label: isBn ? '১ ঘণ্টা' : '1 hour', mins: 60 },
    { label: isBn ? '২ ঘণ্টা' : '2 hours', mins: 120 },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#070709]/90 backdrop-blur-md overflow-y-auto px-3 py-6 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sleep-timer-title"
    >
      <div className="w-full max-w-md bg-[#121217] border border-white/[0.1] rounded-2xl p-5 sm:p-6 shadow-2xl text-[#F5F4F0] space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#A78BFA]/15 border border-[#A78BFA]/30 flex items-center justify-center text-[#A78BFA]">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <h2 id="sleep-timer-title" className="font-display text-lg font-bold text-white">
                {isBn ? 'স্লিপ টাইমার' : 'Sleep Timer'}
              </h2>
              <p className="text-xs text-[#9E9EA9]">
                {isBn ? 'গান বাজনা নির্দিষ্ট সময় পর স্বয়ংক্রিয়ভাবে বন্ধ হবে' : 'Automatically pause playback when you fall asleep'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sleep timer"
            className="p-2 rounded-lg text-[#9E9EA9] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active status banner */}
        {(sleepTimerMinutes || sleepTimerMode === 'end_of_track') && (
          <div className="p-3.5 rounded-xl bg-[#A78BFA]/15 border border-[#A78BFA]/35 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-[#C4B5FD] animate-pulse" />
              <span className="text-white font-medium">
                {sleepTimerMode === 'end_of_track'
                  ? (isBn ? 'বর্তমান গান শেষে বন্ধ হবে' : 'Pausing at end of current track')
                  : (isBn ? `আর বাকি: ${timeLeftStr}` : `Time remaining: ${timeLeftStr}`)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSleepTimer(null)}
              className="px-2.5 py-1 rounded-lg bg-white/[0.1] hover:bg-white/[0.2] text-[#F5F4F0] font-semibold cursor-pointer"
            >
              {isBn ? 'বাতিল' : 'Turn Off'}
            </button>
          </div>
        )}

        {/* Mode selector */}
        {(() => {
          const isDurationMode = sleepTimerMode !== 'end_of_track';
          return (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSleepTimerMode('duration')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    isDurationMode
                      ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-white'
                      : 'bg-[#0A0A0D] border-white/[0.08] text-[#9E9EA9]'
                  }`}
                >
                  <span>{isBn ? 'সময় নির্দিষ্ট করুন' : 'Duration Timer'}</span>
                  {isDurationMode && <Check className="w-3.5 h-3.5 text-[#C4B5FD]" />}
                </button>

                <button
                  type="button"
                  onClick={() => setSleepTimerMode('end_of_track')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    sleepTimerMode === 'end_of_track'
                      ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-white'
                      : 'bg-[#0A0A0D] border-white/[0.08] text-[#9E9EA9]'
                  }`}
                >
                  <span>{isBn ? 'গান শেষের পর' : 'End of Track'}</span>
                  {sleepTimerMode === 'end_of_track' && <Check className="w-3.5 h-3.5 text-[#C4B5FD]" />}
                </button>
              </div>

              {/* Duration grid */}
              {isDurationMode && (
                <div className="grid grid-cols-3 gap-2.5">
                  {options.map((opt) => {
                    const active = sleepTimerMinutes === opt.mins && sleepTimerMode === 'duration';
                    return (
                      <button
                        key={opt.mins}
                        type="button"
                        onClick={() => setSleepTimer(opt.mins)}
                        className={`py-3 px-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#A78BFA] text-black border-[#A78BFA] font-bold shadow-[0_0_15px_rgba(167,139,250,0.4)]'
                            : 'bg-[#0A0A0D] hover:bg-[#171720] border-white/[0.08] text-[#D4D4DC]'
                        }`}
                      >
                        <span className="text-sm">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          );
        })()}

        {sleepTimerMode === 'end_of_track' && (
          <div className="py-6 px-4 bg-[#0A0A0D]/70 rounded-xl border border-white/[0.07] text-center space-y-2">
            <p className="text-xs text-[#C5C5CE]">
              {isBn
                ? 'বর্তমান গানটি শেষ হওয়া মাত্রই অডিও প্লেব্যাক স্বয়ংক্রিয়ভাবে পজ হয়ে যাবে।'
                : 'Playback will smoothly pause as soon as the currently playing track finishes.'}
            </p>
            {currentTrack && (
              <p className="text-xs font-semibold text-[#C4B5FD] truncate" data-no-translate="true" translate="no">
                Current: {currentTrack.title} — {currentTrack.artist}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-white cursor-pointer"
          >
            {isBn ? 'বন্ধ করুন' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
