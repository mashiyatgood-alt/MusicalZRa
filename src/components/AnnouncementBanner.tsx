import React, { useState } from 'react';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { sanitizeSafeUrl } from '../utils/studioLogic';

export const AnnouncementBanner: React.FC = () => {
  const { activeAnnouncements } = useStudio();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const visible = activeAnnouncements.find((a) => !dismissedIds.includes(a.id));
  if (!visible) return null;

  const toneClasses =
    visible.tone === 'warning'
      ? 'bg-[#F59E0B]/12 border-[#F59E0B]/30 text-[#FDE68A]'
      : visible.tone === 'promo'
      ? 'bg-[#FF3358]/12 border-[#FF3358]/30 text-[#FFD0D9]'
      : 'bg-[#38BDF8]/10 border-[#38BDF8]/25 text-[#BAE6FD]';

  const safeUrl = sanitizeSafeUrl(visible.ctaUrl, 500);

  return (
    <div
      role="status"
      className={`border-b px-4 py-2 text-xs flex items-center justify-between gap-3 ${toneClasses}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Megaphone className="w-3.5 h-3.5 shrink-0" />
        <span className="font-semibold shrink-0">{visible.title}</span>
        <span className="opacity-85 truncate">{visible.message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {visible.ctaLabel && safeUrl && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-2 inline-flex items-center gap-1 hover:text-white whitespace-nowrap"
          >
            <span>{visible.ctaLabel}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
        <button
          type="button"
          onClick={() => setDismissedIds((prev) => [...prev, visible.id])}
          aria-label="Dismiss announcement"
          className="p-1 rounded hover:bg-white/[0.1] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
