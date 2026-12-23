import React, { useEffect, useRef } from 'react';
import { ExternalLink, Play, Sparkles } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { useMusic } from '../context/MusicContext';
import { CoverArt } from './CoverArt';
import {
  DEFAULT_STUDIO_COVER,
  getCampaignContentVersionKey,
  sanitizeSafeUrl,
} from '../utils/studioLogic';

const BANNER_IMP_SESSION_PREFIX = 'zunelora_banner_imp_v3_';

export const PromoBanner: React.FC = () => {
  const { activeBannerCampaign, approvedPlayableTracks, recordAdMetric } = useStudio();
  const { tracks, playTrack, uiLang } = useMusic();
  const isBn = uiLang === 'bn';
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeBannerCampaign) return;
    const versionKey = getCampaignContentVersionKey(activeBannerCampaign);
    if (trackedRef.current === versionKey) return;
    trackedRef.current = versionKey;
    try {
      const impKey = `${BANNER_IMP_SESSION_PREFIX}${versionKey}`;
      if (window.sessionStorage.getItem(impKey) === '1') return;
      window.sessionStorage.setItem(impKey, '1');
    } catch {
      // ignore sessionStorage failure
    }
    void recordAdMetric(activeBannerCampaign.id, 'impressions');
  }, [activeBannerCampaign, recordAdMetric]);

  if (!activeBannerCampaign) return null;

  const handleLinkedTrack = () => {
    void recordAdMetric(activeBannerCampaign.id, 'clicks');
    if (activeBannerCampaign.linkedTrackId) {
      const target =
        approvedPlayableTracks.find((t) => t.id === activeBannerCampaign.linkedTrackId) ||
        tracks.find((t) => t.id === activeBannerCampaign.linkedTrackId);
      if (target) {
        playTrack(target);
      }
    }
  };

  const safeUrl = sanitizeSafeUrl(activeBannerCampaign.ctaUrl);

  return (
    <section
      aria-label="Featured promotion banner"
      className="relative rounded-2xl overflow-hidden border border-[#FF3358]/30 bg-gradient-to-r from-[#1A1016] via-[#13131A] to-[#11151E] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg"
    >
      <div className="flex items-center gap-4 min-w-0">
        <CoverArt
          src={activeBannerCampaign.coverUrl || DEFAULT_STUDIO_COVER}
          alt={activeBannerCampaign.title}
          className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 border border-white/[0.1]"
        />
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#FF6B84]">
            <Sparkles className="w-3 h-3" />
            <span>{isBn ? 'প্রোমোটেড রিলিজ' : 'Sponsored'}</span>
            {activeBannerCampaign.sponsorName && (
              <span className="text-[#9E9EA9] font-medium normal-case">
                · {activeBannerCampaign.sponsorName}
              </span>
            )}
          </div>
          <h3 className="font-display font-bold text-base sm:text-lg text-white truncate">
            {activeBannerCampaign.title}
          </h3>
          {activeBannerCampaign.description && (
            <p className="text-xs text-[#A8A8B3] line-clamp-2 max-w-xl">
              {activeBannerCampaign.description}
            </p>
          )}
        </div>
      </div>

      {activeBannerCampaign.linkedTrackId ? (
        <button
          type="button"
          onClick={handleLinkedTrack}
          className="px-4 py-2.5 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{activeBannerCampaign.ctaLabel || (isBn ? 'এখনই শুনুন' : 'Listen Now')}</span>
        </button>
      ) : safeUrl ? (
        <a
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            void recordAdMetric(activeBannerCampaign.id, 'clicks');
          }}
          className="px-4 py-2.5 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>{activeBannerCampaign.ctaLabel || (isBn ? 'এখনই দেখুন' : 'Learn More')}</span>
        </a>
      ) : null}
    </section>
  );
};
