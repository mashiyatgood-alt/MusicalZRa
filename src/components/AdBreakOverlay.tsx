import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Play,
  ShieldCheck,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { useMusic } from '../context/MusicContext';
import { CoverArt } from './CoverArt';
import {
  DEFAULT_STUDIO_COVER,
  resolveAdBreakFormat,
  sanitizeSafeUrl,
} from '../utils/studioLogic';

export const AdBreakOverlay: React.FC = () => {
  const {
    activeAdBreak,
    closeAdBreak,
    recordAdMetric,
    approvedPlayableTracks,
    activateAdFreeReward,
  } = useStudio();
  const { tracks, playTrack, playbackMode, showToast, uiLang } = useMusic();
  const isBn = uiLang === 'bn';

  const mediaRef = useRef<HTMLAudioElement | HTMLVideoElement | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [durationSec, setDurationSec] = useState(15);
  const [isMuted, setIsMuted] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [mediaLoadError, setMediaLoadError] = useState(false);

  const campaign = activeAdBreak?.campaign || null;
  const isPreview = Boolean(activeAdBreak?.isPreview);
  const activeFormat = campaign
    ? activeAdBreak?.resolvedFormat || resolveAdBreakFormat(campaign, playbackMode)
    : 'audio_preroll';
  const isVideo = activeFormat === 'video_preroll';

  const rawNativeUrl = campaign
    ? isVideo
      ? campaign.videoMediaUrl || campaign.mediaUrl
      : campaign.audioMediaUrl || campaign.mediaUrl
    : '';
  const safeMediaUrl = sanitizeSafeUrl(rawNativeUrl);
  const hasNativeMedia = Boolean(safeMediaUrl) && !mediaLoadError;
  const hasYoutube = Boolean(campaign?.youtubeId) && !hasNativeMedia;

  useEffect(() => {
    setElapsedSec(0);
    setDurationSec(15);
    setIsMuted(false);
    setNeedsTapToPlay(false);
    setMediaLoadError(false);
  }, [campaign?.id, activeFormat]);

  // Attempt explicit playback on native audio/video media with safe fallback prompt if blocked
  useEffect(() => {
    if (!campaign || !hasNativeMedia) return;
    const el = mediaRef.current;
    if (!el) return;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        setNeedsTapToPlay(true);
      });
    }
  }, [campaign?.id, safeMediaUrl, hasNativeMedia, activeFormat]);

  // Resilient timer for YouTube embed ads, cover-only ads, or browsers blocking unmuted autoplay
  useEffect(() => {
    if (!campaign) return;
    const timer = window.setInterval(() => {
      const el = mediaRef.current;
      const activelyPlayingNative = Boolean(hasNativeMedia && el && !el.paused && !el.ended);
      if (activelyPlayingNative) return;
      setElapsedSec((prev) => {
        const next = prev + 0.5;
        if (!hasNativeMedia && !hasYoutube && next >= 15) {
          window.clearInterval(timer);
          return 15;
        }
        return next;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [campaign?.id, hasNativeMedia, hasYoutube]);

  if (!campaign) return null;

  const skipAfter = Math.max(0, campaign.skipAfterSeconds ?? 5);
  const remainingToSkip = Math.max(0, Math.ceil(skipAfter - elapsedSec));
  const canSkip = remainingToSkip <= 0;
  const progressPct = durationSec > 0 ? Math.min(100, (elapsedSec / durationSec) * 100) : 0;

  const handleManualPlay = () => {
    const el = mediaRef.current;
    if (!el) return;
    el.muted = isMuted;
    el.play()
      .then(() => {
        setNeedsTapToPlay(false);
      })
      .catch(() => {
        el.muted = true;
        setIsMuted(true);
        el.play()
          .then(() => setNeedsTapToPlay(false))
          .catch(() => setNeedsTapToPlay(false));
      });
  };

  const handleLinkedTrackCta = () => {
    if (!isPreview) void recordAdMetric(campaign.id, 'clicks');
    closeAdBreak(true);
    if (campaign.linkedTrackId) {
      const target =
        approvedPlayableTracks.find((t) => t.id === campaign.linkedTrackId) ||
        tracks.find((t) => t.id === campaign.linkedTrackId);
      if (target) {
        playTrack(target);
      }
    }
  };

  const handleCompleteWithReward = () => {
    if (!isPreview) {
      activateAdFreeReward(30);
      showToast(
        isBn
          ? 'ধন্যবাদ! পরবর্তী ৩০ মিনিট কোনো অ্যাড ছাড়াই গান শুনুন।'
          : 'Reward unlocked: 30 minutes of ad-free listening.'
      );
    }
    closeAdBreak(false);
  };

  const safeCtaUrl = sanitizeSafeUrl(campaign.ctaUrl);
  const hasLinkedTrack = Boolean(campaign.linkedTrackId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Sponsored ad: ${campaign.title}`}
      className="fixed inset-0 z-[95] bg-[#07070A]/92 backdrop-blur-xl flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-[#121218] border border-white/[0.12] rounded-2xl overflow-hidden shadow-2xl">
        {/* Top bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-[#FF3358]/20 border border-[#FF3358]/40 text-[10px] font-bold uppercase tracking-wider text-[#FF6B84] shrink-0">
              {isPreview
                ? isBn
                  ? 'অ্যাড প্রিভিউ'
                  : 'Ad Preview'
                : isVideo
                ? isBn
                  ? 'ভিডিও অ্যাড'
                  : 'Video Ad'
                : isBn
                ? 'অডিও অ্যাড'
                : 'Audio Ad'}
            </span>
            <span className="text-xs text-[#A8A8B3] truncate">
              {campaign.sponsorName || 'ZUNELORA'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {needsTapToPlay && hasNativeMedia && (
              <button
                type="button"
                onClick={handleManualPlay}
                className="px-2.5 py-1 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isBn ? 'অ্যাড চালু করুন' : 'Play Ad'}</span>
              </button>
            )}
            {hasNativeMedia && (
              <button
                type="button"
                onClick={() => {
                  const next = !isMuted;
                  setIsMuted(next);
                  if (mediaRef.current) mediaRef.current.muted = next;
                }}
                aria-label={isMuted ? 'Unmute ad' : 'Mute ad'}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            {isPreview && (
              <button
                type="button"
                onClick={() => closeAdBreak(true)}
                aria-label="Close preview"
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Media Surface */}
        <div className="relative bg-[#09090D]">
          {isVideo && hasNativeMedia ? (
            <video
              ref={mediaRef as React.RefObject<HTMLVideoElement>}
              src={safeMediaUrl}
              autoPlay
              playsInline
              muted={isMuted}
              onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 15)}
              onTimeUpdate={(e) => setElapsedSec(e.currentTarget.currentTime)}
              onError={() => setMediaLoadError(true)}
              onEnded={handleCompleteWithReward}
              className="w-full max-h-[340px] object-contain bg-black"
            />
          ) : isVideo && hasYoutube ? (
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${campaign.youtubeId}?autoplay=1&rel=0&modestbranding=1`}
                title={campaign.title}
                className="w-full h-full"
                allow="autoplay; encrypted-media; picture-in-picture"
              />
            </div>
          ) : (
            <div className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-5">
              <CoverArt
                src={campaign.coverUrl || DEFAULT_STUDIO_COVER}
                alt={campaign.title}
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl object-cover shrink-0 border border-white/[0.1]"
              />
              <div className="min-w-0 text-center sm:text-left space-y-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                  {campaign.title}
                </h2>
                {campaign.description && (
                  <p className="text-xs sm:text-sm text-[#A8A8B3] leading-relaxed">
                    {campaign.description}
                  </p>
                )}
                {hasNativeMedia && (
                  <audio
                    ref={mediaRef as React.RefObject<HTMLAudioElement>}
                    src={safeMediaUrl}
                    autoPlay
                    muted={isMuted}
                    onLoadedMetadata={(e) => setDurationSec(e.currentTarget.duration || 15)}
                    onTimeUpdate={(e) => setElapsedSec(e.currentTarget.currentTime)}
                    onError={() => setMediaLoadError(true)}
                    onEnded={() => closeAdBreak(false)}
                    className="hidden"
                  />
                )}
                {!hasNativeMedia && hasYoutube && (
                  <iframe
                    src={`https://www.youtube.com/embed/${campaign.youtubeId}?autoplay=1&rel=0&modestbranding=1`}
                    title={campaign.title}
                    className="w-1 h-1 opacity-0 pointer-events-none absolute"
                    allow="autoplay; encrypted-media"
                  />
                )}
              </div>
            </div>
          )}

          {/* Progress rail */}
          <div className="h-1 w-full bg-white/[0.08]">
            <div
              className="h-full bg-[#FF3358] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {hasLinkedTrack ? (
              <button
                type="button"
                onClick={handleLinkedTrackCta}
                className="px-4 py-2.5 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{campaign.ctaLabel || 'Listen Now'}</span>
              </button>
            ) : safeCtaUrl ? (
              <a
                href={safeCtaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (!isPreview) void recordAdMetric(campaign.id, 'clicks');
                }}
                className="px-4 py-2.5 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-2"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{campaign.ctaLabel || 'Learn More'}</span>
              </a>
            ) : null}

            {isVideo && !isPreview && elapsedSec >= 10 && (
              <button
                type="button"
                onClick={handleCompleteWithReward}
                className="px-3.5 py-2.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-[#34D399] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{isBn ? '৩০ মিনিট অ্যাড-ফ্রি নিন' : 'Claim 30m Ad-Free'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!canSkip && !isPreview}
            onClick={() => closeAdBreak(true)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              canSkip || isPreview
                ? 'bg-white/[0.1] hover:bg-white/[0.18] border-white/[0.2] text-white cursor-pointer'
                : 'bg-white/[0.04] border-white/[0.08] text-[#8E8E9A] cursor-not-allowed'
            }`}
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>
              {canSkip || isPreview
                ? isBn
                  ? 'অ্যাড স্কিপ করুন'
                  : 'Skip Ad'
                : isBn
                ? `${remainingToSkip} সেকেন্ডে স্কিপ`
                : `Skip in ${remainingToSkip}s`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
