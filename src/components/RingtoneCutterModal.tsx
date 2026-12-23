import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Track } from '../types';
import { useMusic } from '../context/MusicContext';
import { X, Scissors, Play, Download, Loader2, Sparkles } from 'lucide-react';
import { formatDuration } from '../utils/musicLogic';
import { extractAudioClipWav } from '../utils/shareGraphics';

interface RingtoneCutterModalProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
}

export const RingtoneCutterModal: React.FC<RingtoneCutterModalProps> = ({
  track,
  isOpen,
  onClose,
}) => {
  const {
    uiLang,
    currentTrack,
    currentTime,
    duration,
    seekTo,
    playTrack,
    resolveFullAudioForTrack,
    showToast,
  } = useMusic();
  const isBn = uiLang === 'bn';

  const totalSecs =
    (currentTrack?.id === track?.id && duration > 0 ? duration : track?.durationSeconds || 180);
  const clipLen = Math.min(30, Math.max(10, Math.floor(totalSecs)));
  const maxStart = Math.max(0, Math.floor(totalSecs - clipLen));

  const [startSec, setStartSec] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !track) return;
    setErrorMsg(null);
    if (currentTrack?.id === track.id && currentTime > 0) {
      setStartSec(Math.min(maxStart, Math.floor(currentTime)));
    } else {
      setStartSec(0);
    }
  }, [isOpen, track?.id]);

  if (!isOpen || !track || typeof document === 'undefined') return null;

  const handlePreview = () => {
    if (currentTrack?.id === track.id) {
      seekTo(startSec);
    } else {
      playTrack(track, undefined, startSec);
    }
  };

  const handleExport = async () => {
    setErrorMsg(null);
    setIsExporting(true);
    try {
      let targetUrl = track.audioUrl;
      if (!targetUrl || (!track.isFullTrack && track.source === 'itunes') || targetUrl.includes('.m3u8')) {
        const patched = await resolveFullAudioForTrack(track);
        if (patched?.audioUrl && !patched.audioUrl.includes('.m3u8')) {
          targetUrl = patched.audioUrl;
        }
      }
      if (!targetUrl) {
        throw new Error(
          isBn
            ? 'এই গানটির সরাসরি ডাউনলোডযোগ্য অডিও পাওয়া যায়নি।'
            : 'No direct audio stream available to clip for this track.'
        );
      }

      const wavBlob = await extractAudioClipWav(targetUrl, startSec, 30);
      const url = window.URL.createObjectURL(wavBlob);
      const a = document.createElement('a');
      a.href = url;
      const safeTitle = track.title.replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_').slice(0, 28) || 'clip';
      a.download = `${safeTitle}_30s_Ringtone.wav`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      showToast(isBn ? '৩০ সেকেন্ডের রিংটোন ক্লিপ ডাউনলোড হয়েছে!' : '30s Ringtone / Clip exported (.wav)!');
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isBn
            ? 'এই স্ট্রিম ফরম্যাট থেকে রিংটোন কাটা সম্ভব হয়নি—অন্য স্টুডিও অডিও গান চেষ্টা করুন।'
            : 'Could not cut ringtone from this stream format. Try another Studio Audio song.')
      );
    } finally {
      setIsExporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? '৩০ সেকেন্ড রিংটোন ও স্ট্যাটাস ক্লিপ' : '30s Ringtone & Status Clip Maker'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#121217] border border-white/[0.12] rounded-3xl shadow-2xl p-6 text-white space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/40 flex items-center justify-center shrink-0">
              <Scissors className="w-4 h-4 text-[#FF3358]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base truncate">
                {isBn ? '৩০ সেকেন্ড রিংটোন ও ক্লিপ' : '30s Ringtone & Status Clip'}
              </h2>
              <p data-no-translate="true" translate="no" className="text-[11px] text-[#9E9EA9] truncate">
                {track.title} · {track.artist}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ringtone Cutter"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#0B0B10] border border-white/[0.08] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9E9EA9]">{isBn ? 'ক্লিপের অংশ:' : 'Selected clip window:'}</span>
            <span data-no-translate="true" translate="no" className="font-mono font-bold text-[#FF6B84]">
              {formatDuration(startSec)} – {formatDuration(startSec + clipLen)}
            </span>
          </div>

          <input
            type="range"
            aria-label="Ringtone start second"
            min={0}
            max={maxStart}
            step={1}
            value={startSec}
            onChange={(e) => setStartSec(Number(e.target.value))}
            className="w-full h-2 bg-white/[0.12] rounded-lg appearance-none cursor-pointer accent-[#FF3358]"
          />

          <div className="flex items-center justify-between text-[10px] font-mono text-[#73737E]">
            <span>0:00</span>
            <span>{formatDuration(totalSecs)}</span>
          </div>
        </div>

        <div className="flex items-start gap-2 text-[11px] text-[#9E9EA9] bg-[#16161F] border border-white/[0.07] rounded-xl p-3">
          <Sparkles className="w-3.5 h-3.5 text-[#FF3358] shrink-0 mt-0.5" />
          <span>
            {isBn
              ? 'ফোনের রিংটোন বা হোয়াটসঅ্যাপ স্ট্যাটাসের জন্য নিখুঁত ৩০ সেকেন্ড অংশ কেটে .WAV হিসেবে সেভ করুন।'
              : 'Slide to your favorite chorus drop, preview playback live, and export a crisp 30s .wav ringtone clip.'}
          </span>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF8599]">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handlePreview}
            className="flex-1 py-2.5 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isBn ? 'শুনে দেখুন' : 'Preview'}</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="flex-[1.5] py-2.5 px-4 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isBn ? 'কাটা হচ্ছে...' : 'Exporting Clip...'}</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>{isBn ? 'রিংটোন সেভ (.wav)' : 'Save 30s Clip (.wav)'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
