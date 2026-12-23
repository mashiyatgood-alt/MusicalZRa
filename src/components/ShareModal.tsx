import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Track } from '../types';
import { useMusic } from '../context/MusicContext';
import {
  X,
  Share2,
  Copy,
  Check,
  Download,
  MessageCircle,
  Send,
  Globe,
  Sparkles,
  Loader2,
  MessageSquare,
  Clock,
} from 'lucide-react';
import { CoverArt } from './CoverArt';
import { formatDuration } from '../utils/musicLogic';
import {
  buildTrackShareUrl,
  copyImageBlobToClipboard,
  renderTrackPosterBlob,
} from '../utils/shareGraphics';

interface ShareModalProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ track, isOpen, onClose }) => {
  const { user, uiLang, currentTrack, currentTime } = useMusic();
  const isBn = uiLang === 'bn';

  const [copied, setCopied] = useState(false);
  const [copiedImgNotice, setCopiedImgNotice] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [isGeneratingPoster, setIsGeneratingPoster] = useState(false);
  const [includeTimestamp, setIncludeTimestamp] = useState(false);

  const canAttachTimestamp = Boolean(
    track && currentTrack?.id === track.id && Math.floor(currentTime || 0) >= 3
  );
  const timestampSec = canAttachTimestamp && includeTimestamp ? Math.floor(currentTime) : undefined;

  const senderName = user?.displayName || 'ZUNELORA Listener';

  const shareUrl = useMemo(() => {
    if (!track || typeof window === 'undefined') return '';
    return buildTrackShareUrl(window.location.origin, track, senderName, timestampSec);
  }, [track, senderName, timestampSec]);

  const shareText = useMemo(() => {
    if (!track) return '';
    const atLabel = timestampSec ? ` (starts at ${formatDuration(timestampSec)})` : '';
    return `♪ Listen to "${track.title}" by ${track.artist}${atLabel}\nSent by ${senderName} via ZUNELORA — Beyond the Sound. Tap link to play:`;
  }, [track, senderName, timestampSec]);

  useEffect(() => {
    if (!isOpen || !track) {
      setPosterBlob(null);
      setPosterPreviewUrl(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setIsGeneratingPoster(true);
    setShareError(null);

    const originHost =
      typeof window !== 'undefined' ? window.location.host : 'zunelora.app';

    renderTrackPosterBlob(track, senderName, originHost)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPosterBlob(blob);
        setPosterPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setPosterBlob(null);
          setPosterPreviewUrl(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsGeneratingPoster(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isOpen, track?.id, senderName]);

  if (!isOpen || !track || typeof document === 'undefined') return null;

  const getPosterFile = async (): Promise<File | undefined> => {
    let blob = posterBlob;
    if (!blob) {
      try {
        blob = await renderTrackPosterBlob(
          track,
          senderName,
          typeof window !== 'undefined' ? window.location.host : 'zunelora.app'
        );
      } catch {
        blob = null;
      }
    }
    if (!blob) return undefined;
    const safeName = track.title.replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_').slice(0, 32) || 'track';
    return new File([blob], `${safeName}_ZUNELORA_Poster.png`, { type: 'image/png' });
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleNativeShare = async () => {
    setIsSharing(true);
    setShareError(null);
    try {
      const posterFile = await getPosterFile();
      if (
        posterFile &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [posterFile] })
      ) {
        await navigator.share({
          title: `${track.title} — ${track.artist} | ZUNELORA`,
          text: shareText,
          url: shareUrl,
          files: [posterFile],
        });
        return;
      }
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: `${track.title} — ${track.artist} | ZUNELORA`,
          text: shareText,
          url: shareUrl,
        });
        return;
      }
      await handleCopyLink();
      setShareError(
        isBn
          ? 'এই ব্রাউজারে সিস্টেম শেয়ার শীট নেই—লিংক কপি হয়েছে, নিচের অ্যাপ বাটনগুলো ব্যবহার করুন।'
          : 'System Share Sheet is unavailable in this browser—message copied, use any app button below.'
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setShareError(
          isBn
            ? 'সরাসরি শেয়ার শীট খোলা যায়নি, নিচের WhatsApp / Messenger / Telegram বাটন ব্যবহার করুন।'
            : 'Could not open system share sheet—use WhatsApp, Messenger, or Telegram below.'
        );
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleMessengerPrepare = async () => {
    if (posterBlob) {
      const imgCopied = await copyImageBlobToClipboard(posterBlob);
      if (imgCopied) {
        setCopiedImgNotice(true);
        setTimeout(() => setCopiedImgNotice(false), 3000);
      }
    }
    try {
      await navigator.clipboard?.writeText(`${shareText}\n${shareUrl}`);
    } catch {
      // ignore
    }
  };

  const handleDownloadPoster = async () => {
    const file = await getPosterFile();
    if (!file) return;
    const url = window.URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `${shareText}\n\n${shareUrl}`
  )}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
    shareUrl
  )}&text=${encodeURIComponent(shareText)}`;
  const messengerHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}&quote=${encodeURIComponent(shareText)}`;
  const twitterHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareText
  )}&url=${encodeURIComponent(shareUrl)}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-5 bg-black/82 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'গান ও পোস্টার শেয়ার করুন' : 'Share Song & Poster'}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-[#121217] border border-white/[0.12] rounded-3xl shadow-2xl overflow-hidden p-5 sm:p-6 text-white space-y-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/35 flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4 text-[#FF3358]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold truncate">
                {isBn ? 'গান ও পোস্টার শেয়ার করুন' : 'Share Track & Poster'}
              </h2>
              <p className="text-[11px] text-[#9E9EA9] truncate">
                {isBn
                  ? 'কভার ফটো, প্রেরকের নাম ও ক্লিক-টু-প্লে লিংকসহ'
                  : 'Includes cover poster, sender credit & instant play link'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="p-2 text-zinc-400 hover:text-white rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Rich Live Poster Preview */}
        <div className="rounded-2xl overflow-hidden bg-[#0A0A0E] border border-white/[0.09] p-3.5 flex items-center gap-4 shadow-xl">
          <div className="relative w-20 h-24 rounded-xl overflow-hidden shrink-0 border border-white/[0.1] bg-[#17171F] flex items-center justify-center">
            {isGeneratingPoster ? (
              <Loader2 className="w-5 h-5 text-[#FF3358] animate-spin" />
            ) : posterPreviewUrl ? (
              <img
                src={posterPreviewUrl}
                alt={`${track.title} share poster`}
                className="w-full h-full object-cover"
              />
            ) : (
              <CoverArt src={track.coverUrl} alt={track.title} className="w-full h-full object-cover" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#FF6B84] uppercase tracking-wider">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>ZUNELORA Card Ready</span>
            </div>
            <h3
              data-no-translate="true"
              translate="no"
              className="font-display font-bold text-sm sm:text-base truncate text-white"
            >
              {track.title}
            </h3>
            <p
              data-no-translate="true"
              translate="no"
              className="text-xs text-[#C5C5CE] truncate"
            >
              {track.artist}
            </p>
            <p className="text-[11px] text-[#8E8E9B] truncate">
              {isBn ? `প্রেরক: ${senderName} · ZUNELORA` : `Sent by ${senderName} · Click link to listen`}
            </p>
          </div>
        </div>

        {/* Timestamp Share Option (starts friend right at your favorite moment!) */}
        {canAttachTimestamp && (
          <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#17171F] border border-white/[0.08] text-xs cursor-pointer select-none">
            <span className="flex items-center gap-2 text-[#D4D4DC]">
              <Clock className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>
                {isBn
                  ? `নির্দিষ্ট মুহূর্ত (${formatDuration(currentTime)}) থেকে শুরু করুন`
                  : `Start playback at current moment (${formatDuration(currentTime)})`}
              </span>
            </span>
            <input
              type="checkbox"
              checked={includeTimestamp}
              onChange={(e) => setIncludeTimestamp(e.target.checked)}
              className="w-4 h-4 accent-[#FF3358] rounded cursor-pointer"
            />
          </label>
        )}

        {shareError && (
          <div className="p-3 rounded-xl bg-[#FF3358]/10 border border-[#FF3358]/30 text-xs text-[#FF8599]">
            {shareError}
          </div>
        )}

        {copiedImgNotice && (
          <div className="p-2.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 text-xs text-[#34D399]">
            {isBn
              ? 'পোস্টার ছবি ও লিংক ক্লিপবোর্ডে কপি হয়েছে—চ্যাটে পেস্ট করুন!'
              : 'Poster & link copied—paste straight into your chat!'}
          </div>
        )}

        {/* Primary System Share Sheet (opens WhatsApp, Messenger, Telegram, Instagram, etc. with Poster PNG!) */}
        <button
          type="button"
          onClick={handleNativeShare}
          disabled={isSharing}
          className="w-full py-3.5 px-4 bg-[#FF3358] hover:bg-[#E6294B] text-white font-bold rounded-2xl transition-all shadow-lg shadow-[#FF3358]/25 flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer disabled:opacity-60"
        >
          {isSharing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Share2 className="w-4 h-4" />
          )}
          <span>
            {isSharing
              ? isBn
                ? 'পোস্টার ও লিংক প্রস্তুত হচ্ছে...'
                : 'Preparing Poster & Link...'
              : isBn
              ? 'সব শেয়ার অ্যাপ খুলুন (ছবি + লিংক)'
              : 'Share Poster & Link (All Apps)'}
          </span>
        </button>

        {/* Direct Messaging & Social Apps Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/40 text-[#4ADE80] font-semibold rounded-xl text-xs transition-colors"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>WhatsApp</span>
          </a>

          <a
            href={telegramHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#229ED9]/15 hover:bg-[#229ED9]/25 border border-[#229ED9]/40 text-[#5CC3F7] font-semibold rounded-xl text-xs transition-colors"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>Telegram</span>
          </a>

          <a
            href={messengerHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void handleMessengerPrepare()}
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#0084FF]/15 hover:bg-[#0084FF]/25 border border-[#0084FF]/40 text-[#60A5FA] font-semibold rounded-xl text-xs transition-colors"
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>Messenger / FB</span>
          </a>

          <a
            href={twitterHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-white font-semibold rounded-xl text-xs transition-colors"
          >
            <Globe className="w-4 h-4 text-[#FF3358] shrink-0" />
            <span>X / Twitter</span>
          </a>
        </div>

        {/* Link Copy & Branded Poster PNG Download */}
        <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Playable share link"
              data-no-translate="true"
              translate="no"
              className="flex-1 min-w-0 bg-black/45 border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-zinc-300 font-mono truncate"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadPoster}
            className="w-full py-2.5 px-3 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 hover:text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer border border-white/[0.08]"
          >
            <Download className="w-4 h-4 text-[#FF3358]" />
            <span>{isBn ? 'ব্র্যান্ডেড পোস্টার ছবি ডাউনলোড (.png)' : 'Download Poster Image (.png)'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
