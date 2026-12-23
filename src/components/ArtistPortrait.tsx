import React, { useEffect, useState } from 'react';
import { extractPrimaryArtistName } from '../utils/musicLogic';

const STORAGE_KEY = 'zunelora_artist_portraits_v1';

const portraitMemoryCache = new Map<string, string>();
const missedCache = new Set<string>();
const pendingBatch = new Map<string, string>(); // lowerKey -> originalName
let batchTimer: ReturnType<typeof setTimeout> | null = null;
const subscribers = new Set<() => void>();

// Hydrate cached artist portraits per browser session for zero-flicker navigation
try {
  if (typeof sessionStorage !== 'undefined') {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v) {
          portraitMemoryCache.set(k.toLowerCase(), v);
        }
      }
    }
  }
} catch {
  // ignore sessionStorage errors
}

function persistPortraitCache() {
  try {
    if (typeof sessionStorage === 'undefined') return;
    const entries = Array.from(portraitMemoryCache.entries()).slice(-120);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
  }
}

function notifySubscribers() {
  subscribers.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore
    }
  });
}

async function flushPortraitBatch() {
  batchTimer = null;
  if (pendingBatch.size === 0) return;

  const batchEntries = Array.from(pendingBatch.entries()).slice(0, 30);
  for (const [k] of batchEntries) {
    pendingBatch.delete(k);
  }

  // If more remain beyond 30, schedule next flush cleanly
  if (pendingBatch.size > 0 && !batchTimer) {
    batchTimer = setTimeout(flushPortraitBatch, 80);
  }

  const names = batchEntries.map(([, original]) => original);
  try {
    const res = await fetch('/api/music/artist-portraits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names }),
    });
    if (!res.ok) throw new Error('Batch lookup failed');
    const data = await res.json();
    const map = (data?.portraits && typeof data.portraits === 'object' ? data.portraits : {}) as Record<string, string>;

    for (const [lowerKey, originalName] of batchEntries) {
      const url = map[originalName] || map[lowerKey] || '';
      if (url) {
        portraitMemoryCache.set(lowerKey, url);
        missedCache.delete(lowerKey);
      } else {
        missedCache.add(lowerKey);
      }
    }
    persistPortraitCache();
    notifySubscribers();
  } catch {
    for (const [lowerKey] of batchEntries) {
      missedCache.add(lowerKey);
    }
  }
}

function queuePortraitResolution(rawName: string) {
  const clean = extractPrimaryArtistName(rawName) || rawName.trim();
  if (!clean || clean.length < 2) return;
  const key = clean.toLowerCase();
  if (portraitMemoryCache.has(key) || missedCache.has(key) || pendingBatch.has(key)) return;

  pendingBatch.set(key, clean);
  if (!batchTimer) {
    batchTimer = setTimeout(flushPortraitBatch, 45);
  }
}

export function primeArtistPortraitCache(artistName: string, portraitUrl: string) {
  const clean = extractPrimaryArtistName(artistName) || artistName.trim();
  if (!clean || !portraitUrl) return;
  portraitMemoryCache.set(clean.toLowerCase(), portraitUrl);
  missedCache.delete(clean.toLowerCase());
  persistPortraitCache();
  notifySubscribers();
}

export function useArtistPortraitUrl(artistName?: string, initialSrc?: string): string {
  const clean = artistName ? extractPrimaryArtistName(artistName) || artistName.trim() : '';
  const key = clean.toLowerCase();

  const [, setTick] = useState(0);

  useEffect(() => {
    const onUpdate = () => setTick((t) => t + 1);
    subscribers.add(onUpdate);
    if (clean && !portraitMemoryCache.has(key) && !initialSrc) {
      queuePortraitResolution(clean);
    }
    return () => {
      subscribers.delete(onUpdate);
    };
  }, [key, clean, initialSrc]);

  if (key && portraitMemoryCache.has(key)) {
    return portraitMemoryCache.get(key) || '';
  }
  return initialSrc || '';
}

function getArtistInitials(name: string): string {
  const words = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'AR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();
}

interface ArtistPortraitProps {
  artistName: string;
  initialSrc?: string;
  alt?: string;
  className?: string;
  fallbackTextClassName?: string;
}

export const ArtistPortrait: React.FC<ArtistPortraitProps> = ({
  artistName,
  initialSrc,
  alt,
  className = 'w-10 h-10 rounded-lg object-cover object-top shrink-0',
  fallbackTextClassName = 'text-xs',
}) => {
  const resolvedUrl = useArtistPortraitUrl(artistName, initialSrc);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !imgFailed) {
    return (
      <img
        src={resolvedUrl}
        alt={alt || artistName}
        referrerPolicy="no-referrer"
        onError={() => {
          setImgFailed(true);
          if (artistName) queuePortraitResolution(artistName);
        }}
        className={className}
      />
    );
  }

  return (
    <div
      className={`bg-gradient-to-br from-[#281822] via-[#191924] to-[#101016] border border-white/[0.1] flex items-center justify-center font-display font-bold tracking-wide text-[#FF859D] select-none ${fallbackTextClassName} ${className}`}
      aria-label={alt || artistName}
    >
      {getArtistInitials(artistName)}
    </div>
  );
};
