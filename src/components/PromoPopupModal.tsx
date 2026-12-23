import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Music2, Play, Sparkles, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { useMusic } from '../context/MusicContext';
import {
  getCampaignContentVersionKey,
  sanitizeSafeUrl,
} from '../utils/studioLogic';

const POPUP_IMP_SESSION_PREFIX = 'zunelora_popup_imp_v3_';

export const PromoPopupModal: React.FC = () => {
  const {
    isAdmin,
    pendingPopupCampaign,
    dismissPopupCampaign,
    approvedPlayableTracks,
    recordAdMetric,
  } = useStudio();
  const { user, tracks, playTrack, isDrivingMode, uiLang } = useMusic();
  const isBn = uiLang === 'bn';
  const trackedKeyRef = useRef<string | null>(null);
  const [dwellReady, setDwellReady] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const contentKey = pendingPopupCampaign
    ? getCampaignContentVersionKey(pendingPopupCampaign)
    : '';
  const hasEntryAccess = Boolean(user) || isAdmin;

  useEffect(() => {
    setImgFailed(false);
  }, [pendingPopupCampaign?.coverUrl]);

  useEffect(() => {
    if (!hasEntryAccess) {
      setDwellReady(false);
      return;
    }
    const timer = window.setTimeout(() => setDwellReady(true), 2500);
    return () => window.clearTimeout(timer);
  }, [hasEntryAccess]);

  const canShowPopup =
    Boolean(pendingPopupCampaign) && !isDrivingMode && hasEntryAccess && dwellReady;

  useEffect(() => {
    if (!canShowPopup || !pendingPopupCampaign || !contentKey) return;
    if (trackedKeyRef.current === contentKey) return;
    trackedKeyRef.current = contentKey;
    try {
      const impKey = `${POPUP_IMP_SESSION_PREFIX}${contentKey}`;
      if (window.sessionStorage.getItem(impKey) === '1') return;
      window.sessionStorage.setItem(impKey, '1');
    } catch {
      // ignore sessionStorage failure
    }
    void recordAdMetric(pendingPopupCampaign.id, 'impressions');
  }, [canShowPopup, pendingPopupCampaign, contentKey, recordAdMetric]);

  useEffect(() => {
    if (!canShowPopup || !pendingPopupCampaign || !contentKey) return;
    const dismissNow = () => dismissPopupCampaign(pendingPopupCampaign.id, contentKey);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissNow();
      }
    };
    const onPopState = () => {
      dismissNow();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
    };
  }, [canShowPopup, pendingPopupCampaign, contentKey, dismissPopupCampaign]);

  if (!canShowPopup || !pendingPopupCampaign) return null;

  const closePopup = () => dismissPopupCampaign(pendingPopupCampaign.id, contentKey);

  const handleLinkedTrack = () => {
    void recordAdMetric(pendingPopupCampaign.id, 'clicks');
    closePopup();
    if (pendingPopupCampaign.linkedTrackId) {
      const target =
        approvedPlayableTracks.find((t) => t.id === pendingPopupCampaign.linkedTrackId) ||
        tracks.find((t) => t.id === pendingPopupCampaign.linkedTrackId);
      if (target) {
        playTrack(target);
      }
    }
  };

  const safeUrl = sanitizeSafeUrl(pendingPopupCampaign.ctaUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={pendingPopupCampaign.title}
      onClick={closePopup}
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#121218] border border-white/[0.14] rounded-2xl overflow-hidden shadow-2xl"
      >
        <div className="relative h-52 bg-gradient-to-br from-[#2B0F1A] via-[#171324] to-[#0D101B] overflow-hidden">
          {pendingPopupCampaign.coverUrl && !imgFailed ? (
            <img
              src={pendingPopupCampaign.coverUrl}
              alt={pendingPopupCampaign.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-6 text-center bg-[radial-gradient(circle_at_30%_25%,rgba(255,51,88,0.28),transparent_58%),radial-gradient(circle_at_80%_75%,rgba(129,140,248,0.22),transparent_55%)]">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center text-[#FF6B84] shadow-lg">
                <Music2 className="w-6 h-6" />
              </div>
              <span className="text-[11px] font-medium text-white/75">
                {pendingPopupCampaign.sponsorName || 'Featured Update'}
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#121218] via-transparent to-black/30 pointer-events-none" />
          <button
            type="button"
            onClick={closePopup}
            aria-label="Close promotion popup"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 left-4 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FF3358] text-[10px] font-bold uppercase tracking-wider text-white">
            <Sparkles className="w-3 h-3" />
            <span>{pendingPopupCampaign.sponsorName || 'Featured Drop'}</span>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-white leading-tight">
              {pendingPopupCampaign.title}
            </h2>
            {pendingPopupCampaign.description && (
              <p className="text-xs sm:text-sm text-[#A8A8B3] leading-relaxed">
                {pendingPopupCampaign.description}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {pendingPopupCampaign.linkedTrackId ? (
              <button
                type="button"
                onClick={handleLinkedTrack}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{pendingPopupCampaign.ctaLabel || (isBn ? 'এখনই শুনুন' : 'Listen Now')}</span>
              </button>
            ) : safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void recordAdMetric(pendingPopupCampaign.id, 'clicks');
                  closePopup();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{pendingPopupCampaign.ctaLabel || (isBn ? 'বিস্তারিত দেখুন' : 'Learn More')}</span>
              </a>
            ) : null}
            <button
              type="button"
              onClick={closePopup}
              className="py-2.5 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[#D4D4DC] text-xs font-medium cursor-pointer"
            >
              {isBn ? 'পরে দেখবো' : 'Dismiss'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
