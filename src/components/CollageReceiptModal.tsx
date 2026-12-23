import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Share2,
  Download,
  Copy,
  Check,
  Loader2,
  MessageCircle,
  Send,
  Receipt,
  LayoutGrid,
} from 'lucide-react';
import { ListeningReport, Track } from '../types';
import {
  renderMusicReceiptBlob,
  renderPlaylistCollageBlob,
  copyImageBlobToClipboard,
} from '../utils/shareGraphics';

interface CollageReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'receipt' | 'collage';
  title: string;
  creatorName: string;
  report?: ListeningReport;
  tracks?: Track[];
  isBn?: boolean;
}

export const CollageReceiptModal: React.FC<CollageReceiptModalProps> = ({
  isOpen,
  onClose,
  mode,
  title,
  creatorName,
  report,
  tracks = [],
  isBn = false,
}) => {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoading(true);
    setNotice(null);

    const originHost = typeof window !== 'undefined' ? window.location.host : 'zunelora.app';
    const renderPromise =
      mode === 'receipt' && report
        ? renderMusicReceiptBlob(report, creatorName, originHost)
        : renderPlaylistCollageBlob(title, tracks, creatorName, originHost);

    renderPromise
      .then((b) => {
        if (cancelled) return;
        setBlob(b);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(b);
        });
      })
      .catch(() => {
        if (!cancelled) {
          setNotice(isBn ? 'ইমেজ তৈরি করতে সমস্যা হয়েছে।' : 'Could not render poster image.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, title, creatorName, tracks.length, report?.totalPlays]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen || typeof document === 'undefined') return null;

  const fileSlug = mode === 'receipt' ? 'ZUNELORA_Audio_Receipt.png' : 'ZUNELORA_2x2_Collage.png';
  const shareCaption =
    mode === 'receipt'
      ? `${creatorName}'s ZUNELORA Audio Receipt (${window.location.origin})`
      : `${title} — 2x2 Cover Collage on ZUNELORA (${window.location.origin})`;

  const handleNativeShare = async () => {
    if (!blob) return;
    const file = new File([blob], fileSlug, { type: 'image/png' });
    try {
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: mode === 'receipt' ? 'ZUNELORA Audio Receipt' : `${title} Collage`,
          text: shareCaption,
          files: [file],
        });
        return;
      }
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: mode === 'receipt' ? 'ZUNELORA Audio Receipt' : title,
          text: shareCaption,
          url: window.location.origin,
        });
        return;
      }
      const ok = await copyImageBlobToClipboard(blob);
      setNotice(
        ok
          ? isBn
            ? 'ছবি কপি হয়েছে—যেকোনো চ্যাটে Paste করুন!'
            : 'Poster copied—paste into WhatsApp, Messenger, or Telegram!'
          : isBn
          ? 'নিচের Save PNG দিয়ে ডাউনলোড করে শেয়ার করুন।'
          : 'Download PNG below to share anywhere.'
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setNotice(isBn ? 'ডাউনলোড বা কপি বাটন ব্যবহার করুন।' : 'Use Copy Image or Save PNG below.');
      }
    }
  };

  const handleCopy = async () => {
    if (!blob) return;
    const ok = await copyImageBlobToClipboard(blob);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } else {
      navigator.clipboard?.writeText(shareCaption).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleDownload = () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileSlug;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[94] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'receipt' ? 'Music Receipt Poster' : '2x2 Cover Collage Poster'}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-[#121217] border border-white/[0.12] rounded-3xl shadow-2xl overflow-hidden p-5 sm:p-6 text-white space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/35 flex items-center justify-center shrink-0">
              {mode === 'receipt' ? (
                <Receipt className="w-4 h-4 text-[#FF3358]" />
              ) : (
                <LayoutGrid className="w-4 h-4 text-[#FF3358]" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base truncate">
                {mode === 'receipt'
                  ? isBn
                    ? 'আপনার মিউজিক রসিদ পোস্টার'
                    : 'Music Receipt Poster'
                  : isBn
                  ? '২x২ অ্যালবাম কভার কোলাজ পোস্টার'
                  : '2x2 Cover Collage Poster'}
              </h3>
              <p className="text-[11px] text-[#9E9EA9] truncate">{title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close poster modal"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl overflow-hidden bg-[#08080C] border border-white/[0.1] flex items-center justify-center max-h-[50vh]">
          {loading || !previewUrl ? (
            <div className="py-16 flex flex-col items-center gap-2 text-xs text-[#9E9EA9]">
              <Loader2 className="w-6 h-6 text-[#FF3358] animate-spin" />
              <span>{isBn ? 'এইচডি পোস্টার তৈরি হচ্ছে...' : 'Rendering HD 1080x1350 PNG...'}</span>
            </div>
          ) : (
            <img
              src={previewUrl}
              alt={mode === 'receipt' ? 'ZUNELORA Audio Receipt' : '2x2 Playlist Collage'}
              className="w-full h-auto max-h-[50vh] object-contain"
            />
          )}
        </div>

        {notice && (
          <div className="p-2.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 text-xs text-[#34D399]">
            {notice}
          </div>
        )}

        <button
          type="button"
          onClick={handleNativeShare}
          disabled={loading || !blob}
          className="w-full py-3 px-4 bg-[#FF3358] hover:bg-[#E6294B] text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Share2 className="w-4 h-4" />
          <span>{isBn ? 'পোস্টার শেয়ার করুন (WhatsApp / Telegram)' : 'Share Poster (All Apps)'}</span>
        </button>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!blob}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.1] rounded-xl text-xs font-semibold text-white cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5 text-[#FF3358]" />}
            <span>{copied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'ছবি কপি' : 'Copy PNG'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!blob}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.1] rounded-xl text-xs font-semibold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>{isBn ? 'সেভ (.png)' : 'Save PNG'}</span>
          </button>

          <a
            href={`https://api.whatsapp.com/send?text=${encodeURIComponent(shareCaption)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (blob) void copyImageBlobToClipboard(blob);
            }}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/35 rounded-xl text-xs font-semibold text-[#4ADE80]"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>

          <a
            href={`https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(shareCaption)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (blob) void copyImageBlobToClipboard(blob);
            }}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#229ED9]/15 hover:bg-[#229ED9]/25 border border-[#229ED9]/35 rounded-xl text-xs font-semibold text-[#5CC3F7]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Telegram</span>
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
};
