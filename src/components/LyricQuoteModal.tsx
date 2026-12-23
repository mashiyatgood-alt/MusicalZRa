import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Track } from '../types';
import { useMusic } from '../context/MusicContext';
import { X, Quote, Share2, Download, Loader2, Check, MessageCircle, Send } from 'lucide-react';
import { parseLrcLyrics } from '../utils/musicLogic';
import {
  buildTrackShareUrl,
  copyImageBlobToClipboard,
  renderLyricQuoteCardBlob,
} from '../utils/shareGraphics';

interface LyricQuoteModalProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
}

export const LyricQuoteModal: React.FC<LyricQuoteModalProps> = ({ track, isOpen, onClose }) => {
  const { user, uiLang, showToast } = useMusic();
  const isBn = uiLang === 'bn';

  const selectableLines = useMemo(() => {
    if (!track) return [];
    const synced = parseLrcLyrics(track.syncedLyrics || '');
    if (synced.length > 0) {
      return synced.map((l) => l.text.trim()).filter(Boolean);
    }
    return (track.lyrics || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('['));
  }, [track?.id, track?.syncedLyrics, track?.lyrics]);

  const [selectedIndices, setSelectedIndices] = useState<number[]>([0, 1]);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  useEffect(() => {
    if (!isOpen || !track) return;
    setSelectedIndices(
      selectableLines.length >= 2 ? [0, 1] : selectableLines.length === 1 ? [0] : []
    );
  }, [isOpen, track?.id, selectableLines.length]);

  const selectedLines = useMemo(
    () =>
      selectedIndices
        .slice()
        .sort((a, b) => a - b)
        .map((idx) => selectableLines[idx])
        .filter(Boolean),
    [selectedIndices, selectableLines]
  );

  const senderName = user?.displayName || 'ZUNELORA Listener';

  useEffect(() => {
    if (!isOpen || !track) {
      setPosterBlob(null);
      setPreviewUrl(null);
      return;
    }

    let cancelled = false;
    let objUrl: string | null = null;
    setIsRendering(true);
    const host = typeof window !== 'undefined' ? window.location.host : 'zunelora.app';

    renderLyricQuoteCardBlob(track, selectedLines, senderName, host)
      .then((blob) => {
        if (cancelled) return;
        objUrl = URL.createObjectURL(blob);
        setPosterBlob(blob);
        setPreviewUrl(objUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setPosterBlob(null);
          setPreviewUrl(null);
        }
      })
      .finally(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [isOpen, track?.id, selectedLines.join('|'), senderName]);

  if (!isOpen || !track || typeof document === 'undefined') return null;

  const toggleLine = (idx: number) => {
    setSelectedIndices((prev) => {
      if (prev.includes(idx)) {
        return prev.length > 1 ? prev.filter((i) => i !== idx) : prev;
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), idx];
      }
      return [...prev, idx];
    });
  };

  const shareUrl =
    typeof window !== 'undefined'
      ? buildTrackShareUrl(window.location.origin, track, senderName)
      : '';
  const quoteText = `"${selectedLines.join(' / ')}" — ${track.title} (${track.artist})`;

  const handleDownload = () => {
    if (!posterBlob) return;
    const url = window.URL.createObjectURL(posterBlob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = track.title.replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_').slice(0, 28) || 'quote';
    a.download = `${safeName}_LyricQuote_ZUNELORA.png`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const handleNativeShare = async () => {
    setIsSharing(true);
    try {
      if (posterBlob) {
        const file = new File([posterBlob], 'ZUNELORA_Lyric_Quote.png', { type: 'image/png' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${track.title} — Lyric Quote`,
            text: quoteText,
            url: shareUrl,
            files: [file],
          });
          return;
        }
      }
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: `${track.title} — Lyric Quote`,
          text: quoteText,
          url: shareUrl,
        });
        return;
      }
      if (posterBlob) {
        await copyImageBlobToClipboard(posterBlob);
      }
      await navigator.clipboard?.writeText(`${quoteText}\n${shareUrl}`);
      showToast(isBn ? 'কোট কার্ড ও লিংক কপি হয়েছে!' : 'Quote card & link copied to clipboard!');
    } catch {
      // user cancelled or clipboard fallback
    } finally {
      setIsSharing(false);
    }
  };

  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${quoteText}\n${shareUrl}`)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(quoteText)}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'লিরিক কোট পোস্টার তৈরি করুন' : 'Create Lyric Quote Card'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#121217] border border-white/[0.12] rounded-3xl shadow-2xl overflow-hidden text-white my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/40 flex items-center justify-center">
              <Quote className="w-4 h-4 text-[#FF3358]" />
            </div>
            <div>
              <h2 className="font-display font-bold text-base">
                {isBn ? 'লিরিক কোট কার্ড বানান (Story Poster)' : 'Lyric Quote Story Card'}
              </h2>
              <p className="text-[11px] text-[#9E9EA9]">
                {isBn ? '১ থেকে ৫টি লাইন বেছে নিন, সুন্দর পোস্টার তৈরি হবে' : 'Select 1–5 lyric lines to generate a shareable PNG card'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Lyric Quote Modal"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Line Selector */}
          <div className="md:col-span-7 space-y-2.5">
            <div className="text-xs font-semibold text-[#D4D4DC]">
              {isBn ? `পছন্দের লাইন বেছে নিন (${selectedIndices.length}/৫)` : `Tap lines to quote (${selectedIndices.length}/5)`}
            </div>
            {selectableLines.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#0B0B10] border border-white/[0.08] text-xs text-[#9E9EA9]">
                {isBn ? 'এই গানের লাইন এখনো পাওয়া যায়নি।' : 'No lines found yet for this song.'}
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                {selectableLines.map((line, idx) => {
                  const active = selectedIndices.includes(idx);
                  return (
                    <button
                      key={`${idx}-${line.slice(0, 12)}`}
                      type="button"
                      onClick={() => toggleLine(idx)}
                      data-no-translate="true"
                      translate="no"
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors flex items-center gap-2.5 border cursor-pointer ${
                        active
                          ? 'bg-[#FF3358]/15 border-[#FF3358]/50 text-white font-semibold'
                          : 'bg-[#0B0B10] border-white/[0.06] text-[#C5C5CE] hover:bg-white/[0.05]'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          active ? 'bg-[#FF3358] border-[#FF3358] text-white' : 'border-white/20'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                      </span>
                      <span className="flex-1 leading-relaxed">{line}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Poster Preview + Share Controls */}
          <div className="md:col-span-5 space-y-3">
            <div className="rounded-2xl overflow-hidden bg-[#08080C] border border-white/[0.1] aspect-[4/5] flex items-center justify-center">
              {isRendering ? (
                <Loader2 className="w-6 h-6 text-[#FF3358] animate-spin" />
              ) : previewUrl ? (
                <img src={previewUrl} alt="Lyric Quote Card Preview" className="w-full h-full object-contain" />
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleNativeShare}
              disabled={!posterBlob || isSharing}
              className="w-full py-2.5 px-4 bg-[#FF3358] hover:bg-[#E6294B] text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Share2 className="w-4 h-4" />
              <span>{isBn ? 'কোট পোস্টার শেয়ার করুন' : 'Share Quote Poster'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#25D366]/15 border border-[#25D366]/40 text-[#4ADE80] text-xs font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
              <a
                href={telegramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#229ED9]/15 border border-[#229ED9]/40 text-[#5CC3F7] text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Telegram</span>
              </a>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!posterBlob}
              className="w-full py-2 px-3 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? 'ছবি ডাউনলোড (.png)' : 'Download Card (.png)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
