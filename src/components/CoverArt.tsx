import React, { useEffect, useState } from 'react';
import { Music2 } from 'lucide-react';

interface CoverArtProps {
  src?: string;
  alt: string;
  className?: string;
}

export const CoverArt: React.FC<CoverArtProps> = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    const initial = alt.trim().charAt(0).toUpperCase() || 'M';
    return (
      <div
        className={`bg-gradient-to-br from-[#1C1C26] via-[#14141B] to-[#0A0A0D] flex flex-col items-center justify-center border border-white/[0.08] text-[#F5F4F0] select-none ${className}`}
        aria-label={alt}
      >
        <Music2 className="w-1/3 h-1/3 text-white/40 mb-0.5" />
        <span className="font-display font-bold text-[11px] tracking-wider text-white/65">{initial}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
