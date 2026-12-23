import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Play, Pause, Download, Trash2, AudioLines } from 'lucide-react';
import { Track } from '../types';
import { formatDuration, encodeWavBytes } from '../utils/musicLogic';

interface KaraokeRecorderCardProps {
  track: Track;
  isVocalSoftOn: boolean;
  onToggleVocalSoft: () => void;
  isBn?: boolean;
}

export const KaraokeRecorderCard: React.FC<KaraokeRecorderCardProps> = ({
  track,
  isVocalSoftOn,
  onToggleVocalSoft,
  isBn = false,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [isPlayingTake, setIsPlayingTake] = useState(false);
  const [exportingWav, setExportingWav] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const takeAudioRef = useRef<HTMLAudioElement | null>(null);

  const cleanupRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupRecording();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (takeAudioRef.current) takeAudioRef.current.pause();
    };
  }, [recordedUrl]);

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError(
        isBn
          ? 'এই ব্রাউজারে মাইক্রোফোন রেকর্ডিং সাপোর্ট নেই।'
          : 'Microphone recording is not supported in this browser.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mr.onstop = () => {
        const mime = mr.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        cleanupRecording();
      };

      mr.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      cleanupRecording();
      setMicError(
        isBn
          ? 'মাইক্রোফোন পারমিশন দিন—তাহলেই গানের সাথে আপনার কণ্ঠ রেকর্ড হবে।'
          : 'Allow microphone permission so you can sing and record your vocal take.'
      );
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      cleanupRecording();
    }
  };

  const togglePlayTake = () => {
    if (!recordedUrl) return;
    if (!takeAudioRef.current) {
      takeAudioRef.current = new Audio(recordedUrl);
      takeAudioRef.current.onended = () => setIsPlayingTake(false);
    } else if (takeAudioRef.current.src !== recordedUrl) {
      takeAudioRef.current.src = recordedUrl;
    }
    if (isPlayingTake) {
      takeAudioRef.current.pause();
      setIsPlayingTake(false);
    } else {
      takeAudioRef.current
        .play()
        .then(() => setIsPlayingTake(true))
        .catch(() => setIsPlayingTake(false));
    }
  };

  const discardTake = () => {
    if (takeAudioRef.current) {
      takeAudioRef.current.pause();
      takeAudioRef.current = null;
    }
    setIsPlayingTake(false);
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordSeconds(0);
  };

  const downloadWavTake = async () => {
    if (!recordedBlob) return;
    setExportingWav(true);
    try {
      const arrayBuf = await recordedBlob.arrayBuffer();
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      let downloadBlob = recordedBlob;
      let ext = 'webm';

      if (AudioCtx) {
        const tempCtx = new AudioCtx();
        try {
          const decoded = await tempCtx.decodeAudioData(arrayBuf.slice(0));
          const channelCount = Math.min(2, decoded.numberOfChannels);
          const channels: Float32Array[] = [];
          for (let ch = 0; ch < channelCount; ch++) {
            channels.push(decoded.getChannelData(ch));
          }
          const wavBytes = encodeWavBytes(channels, decoded.sampleRate);
          downloadBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
          ext = 'wav';
        } catch {
          // fallback cleanly to original recorded blob
        } finally {
          tempCtx.close().catch(() => {});
        }
      }

      const url = URL.createObjectURL(downloadBlob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (track.title || 'Karaoke_Take').replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_');
      a.download = `${safeName}_Vocal_Take.${ext}`;
      document.body.appendChild(a);
      a.click();
      URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } finally {
      setExportingWav(false);
    }
  };

  return (
    <div className="bg-[#121217]/85 border border-white/[0.08] rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#C5C5CE]">
          <Mic className="w-3.5 h-3.5 text-[#FF3358]" />
          <span>
            {isBn ? 'কারাওকে গান গাওয়া ও ভয়েস রেকর্ডার স্টুডিও' : 'Karaoke Sing & Record Studio'}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleVocalSoft}
          aria-pressed={isVocalSoftOn}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
            isVocalSoftOn
              ? 'bg-[#FF3358]/20 border-[#FF3358]/50 text-[#FF6B84]'
              : 'bg-white/[0.04] border-white/[0.08] text-[#9E9EA9] hover:text-white'
          }`}
        >
          <AudioLines className="w-3 h-3" />
          <span>{isVocalSoftOn ? 'Vocal-Soft Active' : 'Soften Lead Vocals'}</span>
        </button>
      </div>

      <p className="text-[11px] text-[#9E9EA9] leading-relaxed">
        {isBn
          ? 'গান চলার সাথে সাথে মাইক্রোফোনে গেয়ে রেকর্ড করুন এবং .wav ফাইল হিসেবে সেভ করুন।'
          : 'Sing along while the track plays, preview your recorded vocal take, and export a studio .wav file.'}
      </p>

      {micError && (
        <div className="p-2.5 rounded-lg bg-[#FF3358]/10 border border-[#FF3358]/30 text-[11px] text-[#FF8599]">
          {micError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!isRecording ? (
          <button
            type="button"
            onClick={startRecording}
            className="px-3.5 py-2 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{recordedUrl ? (isBn ? 'আবার রেকর্ড করুন' : 'Record New Take') : isBn ? 'কণ্ঠ রেকর্ড শুরু করুন' : 'Start Vocal Recording'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="px-3.5 py-2 rounded-xl bg-white text-black text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current text-[#FF3358]" />
            <span>
              {isBn ? 'রেকর্ডিং থামান' : 'Stop'} ({formatDuration(recordSeconds)})
            </span>
          </button>
        )}

        {recordedUrl && !isRecording && (
          <>
            <button
              type="button"
              onClick={togglePlayTake}
              className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.1] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {isPlayingTake ? <Pause className="w-3.5 h-3.5 text-[#FF3358]" /> : <Play className="w-3.5 h-3.5 text-[#FF3358] fill-current" />}
              <span>{isPlayingTake ? (isBn ? 'থামান' : 'Pause Take') : isBn ? 'নিজের কণ্ঠ শুনুন' : 'Play My Take'}</span>
            </button>

            <button
              type="button"
              onClick={downloadWavTake}
              disabled={exportingWav}
              className="px-3.5 py-2 rounded-xl bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/35 text-[#34D399] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exportingWav ? 'Exporting...' : isBn ? 'সেভ (.wav)' : 'Export .WAV'}</span>
            </button>

            <button
              type="button"
              onClick={discardTake}
              aria-label="Discard recorded take"
              className="p-2 rounded-xl bg-white/[0.05] hover:bg-[#FF3358]/15 text-[#9E9EA9] hover:text-[#FF6B84] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
