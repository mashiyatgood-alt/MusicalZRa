import type { Track, ListeningEvent, ListeningReport, ReportPeriod } from '../types.ts';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}
export function computeSleepTimerRemainingSeconds(targetTimeMs: number | null, nowMs: number = Date.now()): number {
  if (!targetTimeMs || typeof targetTimeMs !== 'number') return 0;
  const remainingMs = targetTimeMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.floor(remainingMs / 1000);
}
export function parseDurationSeconds(label: string): number {
  if (!label || typeof label !== 'string') return 0;
  const parts = label
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function prefersFullStreamEngine(track: Track): boolean {
  if (track.isFullTrack && track.audioUrl) return false;
  return true;
}

const KNOWN_LABELS = [
  'zee music company',
  't-series',
  'tseries',
  'sony music india',
  'sonymusicindiavevo',
  'yrf',
  'tips official',
  'tips music',
  'speed records',
  'eros now',
  'geet mp3',
  'white hill music',
  'saregama',
  'venus',
  'svf',
  'times music',
  'aditya music',
  'lahari music',
  'youtube music',
  't-series apna punjab',
  'rajshri',
  'shemaroo',
  'drj records',
  'desi music factory',
  'dm - desi music factory',
  't-series bhakti sagar',
  'republic records',
  'atlantic records',
  'interscope records',
  'universal music',
  'warner music',
  'coke studio bangla',
];

const GENERIC_ARTIST_PLACEHOLDERS = new Set([
  'unknown artist',
  'youtube music',
  'global streaming',
  'global artist',
  'studio artist',
  'independent artist',
  'soundcloud artist',
  'global music',
]);

export function cleanLyricsQuery(title: string, artist: string): { title: string; artist: string } {
  let cleanArtist = (artist || '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  let cleanTitle = (title || '').trim();

  const lowerArtist = cleanArtist.toLowerCase();
  const isLabel =
    KNOWN_LABELS.some((l) => lowerArtist === l || lowerArtist.includes(l)) ||
    /\b(records|music company|official channel|entertainment)\b/i.test(cleanArtist) ||
    GENERIC_ARTIST_PLACEHOLDERS.has(lowerArtist);

  if (isLabel) {
    cleanArtist = '';
  }

  // Look for separators in title: "Song Name | Artist"
  const pipeParts = cleanTitle.split(/\s*(?:\|\||\|)\s*/);
  if (pipeParts.length > 1) {
    cleanTitle = pipeParts[0];
    if (!cleanArtist && pipeParts[1]) {
      const candidateArtist = pipeParts[1].replace(/^(?:ft\.?|feat\.?|singer:?)\s*/i, '').trim();
      if (!KNOWN_LABELS.some((l) => candidateArtist.toLowerCase().includes(l))) {
        cleanArtist = candidateArtist;
      }
    }
  }

  cleanTitle = cleanTitle
    .replace(/\(.*?(official|lyric|lyrical|video|audio|hd|4k|live|remix|cover).*?\)/gi, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\b(official\s+(?:music\s+)?video|lyrical\s+video|full\s+song|audio|title\s+track)\b/gi, '')
    .replace(/[\s\-_:]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // If title was "Artist - Song" and cleanArtist is missing
  if (cleanTitle.includes(' - ') && !cleanArtist) {
    const dashParts = cleanTitle.split(/\s+-\s+/);
    if (dashParts.length === 2) {
      cleanArtist = dashParts[0].trim();
      cleanTitle = dashParts[1].trim();
    }
  }

  return {
    title: cleanTitle || title.trim(),
    artist: cleanArtist || (isLabel ? '' : artist.trim()),
  };
}

export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(Math.floor(count));
}

export function isTrackDurationCompatible(
  durationA?: number,
  durationB?: number,
  toleranceSeconds = 15
): boolean {
  const a = Number(durationA || 0);
  const b = Number(durationB || 0);
  // Skip check when either duration is missing or a 30s preview clip
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 45 || b <= 45) return true;
  return Math.abs(a - b) <= toleranceSeconds;
}

export function getLyricOffsetStorageKey(
  trackId: string,
  mode: 'audio' | 'video',
  youtubeId?: string | null
): string {
  const safeId = (trackId || '').trim();
  const suffix = mode === 'video' && youtubeId ? `video:${youtubeId}` : mode;
  return `zunelora_lyric_offset:${safeId}:${suffix}`;
}

function getEffectiveDurationSeconds(track: Pick<Track, 'durationSeconds' | 'duration'>): number {
  if (track.durationSeconds && track.durationSeconds > 0) return track.durationSeconds;
  return parseDurationSeconds(track.duration || '');
}

export function normalizeTrackKey(title: string, artist: string): string {
  const cleanTitle = (s: string) =>
    (s || '')
      .toLowerCase()
      .split(/\s*(?:\|\||\|)\s*/)[0]
      .replace(/\(.*?\)|\[.*?\]/g, '')
      .replace(/\s*-\s*from\s+["'“”]?[^"'“”]+["'“”]?/gi, '')
      .replace(/[^a-z0-9\u0980-\u09FF]+/g, ' ')
      .trim();

  const cleanArtist = (s: string) => {
    const cleaned = (s || '')
      .toLowerCase()
      .replace(/\s*-\s*topic$/i, '')
      .replace(/\s*\(.*?\)|\s*\[.*?\]/g, '')
      .replace(/\b(feat|ft)\.?\s+/gi, ',')
      .replace(/[^a-z0-9,\u0980-\u09FF]+/g, ' ');
    const tokens = Array.from(
      new Set(
        cleaned
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean)
      )
    ).sort();
    // Preserve full sorted artist set so distinct collaborations never collide
    return tokens.length > 0 ? tokens.join('|') : cleaned.trim();
  };

  return `${cleanTitle(title)}::${cleanArtist(artist)}`;
}

export function deduplicateTracks(tracks: Track[]): Track[] {
  const map = new Map<string, Track>();
  for (const track of tracks) {
    const key = normalizeTrackKey(track.title, track.artist);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, track);
      continue;
    }
    const trackDur = getEffectiveDurationSeconds(track);
    const existingDur = getEffectiveDurationSeconds(existing);
    const durationsMatch = isTrackDurationCompatible(trackDur, existingDur, 15);

    const currentScore =
      (track.isFullTrack && track.audioUrl ? 8 : 0) +
      (track.audioUrl ? 3 : 0) +
      (track.youtubeId ? 2 : 0) +
      (track.coverUrl ? 1 : 0);
    const existingScore =
      (existing.isFullTrack && existing.audioUrl ? 8 : 0) +
      (existing.audioUrl ? 3 : 0) +
      (existing.youtubeId ? 2 : 0) +
      (existing.coverUrl ? 1 : 0);
    if (currentScore > existingScore) {
      map.set(key, {
        ...track,
        audioUrl: track.audioUrl || (durationsMatch ? existing.audioUrl : ''),
        youtubeId: track.youtubeId || (durationsMatch ? existing.youtubeId : undefined),
        hypeCount: Math.max(track.hypeCount, existing.hypeCount),
      });
    } else {
      map.set(key, {
        ...existing,
        audioUrl: existing.audioUrl || (durationsMatch ? track.audioUrl : ''),
        youtubeId: existing.youtubeId || (durationsMatch ? track.youtubeId : undefined),
        hypeCount: Math.max(track.hypeCount, existing.hypeCount),
      });
    }
  }
  return Array.from(map.values());
}

export function sortTracksByHype(tracks: Track[]): Track[] {
  return [...tracks].sort((a, b) => b.hypeCount - a.hypeCount);
}

export function filterTracks(tracks: Track[], query: string, genre: string): Track[] {
  const q = query.trim().toLowerCase();
  const g = genre.trim().toLowerCase();
  return tracks.filter((track) => {
    const matchesQuery =
      !q ||
      track.title.toLowerCase().includes(q) ||
      track.artist.toLowerCase().includes(q) ||
      track.album.toLowerCase().includes(q) ||
      track.genre.toLowerCase().includes(q);
    const matchesGenre = !g || g === 'all' || track.genre.toLowerCase().includes(g);
    return matchesQuery && matchesGenre;
  });
}

export function validateProfileUpdate(
  displayName: string,
  username: string
): { valid: boolean; error?: string } {
  const cleanName = displayName.trim();
  const cleanUsername = username.trim().replace(/^@/, '');
  if (cleanName.length < 2) {
    return { valid: false, error: 'Display name must be at least 2 characters.' };
  }
  if (!/^[a-zA-Z0-9_.-]{3,24}$/.test(cleanUsername)) {
    return {
      valid: false,
      error: 'Username must be 3–24 characters (letters, numbers, _, ., -).',
    };
  }
  return { valid: true };
}

export function getNextTrackIndex(
  currentIndex: number,
  queueLength: number,
  isShuffle: boolean,
  rng: () => number = Math.random
): number {
  if (queueLength <= 0) return -1;
  if (queueLength === 1) return 0;
  if (isShuffle) {
    let candidate = Math.floor(rng() * queueLength);
    if (candidate === currentIndex) {
      candidate = (currentIndex + 1) % queueLength;
    }
    return candidate;
  }
  return (currentIndex + 1) % queueLength;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function calculateStoragePercent(usedBytes: number, quotaBytes: number | null): number {
  if (!quotaBytes || quotaBytes <= 0 || !Number.isFinite(usedBytes) || usedBytes <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((usedBytes / quotaBytes) * 1000) / 10));
}

export function validateSignUpStep1(
  displayName: string,
  username: string,
  email: string,
  password: string
): { valid: boolean; error?: string } {
  const cleanEmail = email.trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  const profileCheck = validateProfileUpdate(displayName, username);
  if (!profileCheck.valid) {
    return profileCheck;
  }
  if (!password || password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters.' };
  }
  return { valid: true };
}

export function validatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3;
  label: 'Too short' | 'Weak' | 'Good' | 'Strong';
} {
  if (password.length < 6) return { score: 0, label: 'Too short' };
  let points = 1;
  if (password.length >= 8) points++;
  if (/[A-Z]/.test(password) && /[0-9!@#$%^&*]/.test(password)) points++;
  if (points >= 3) return { score: 3, label: 'Strong' };
  if (points === 2) return { score: 2, label: 'Good' };
  return { score: 1, label: 'Weak' };
}

export function filterCreatorsDirectory<
  T extends { name: string; genre: string; region: string; tagline?: string }
>(creators: T[], query: string, preferredCategories: string[] = []): T[] {
  const q = query.trim().toLowerCase();
  const catLower = preferredCategories.map((c) => c.toLowerCase());

  const filtered = creators.filter((c) => {
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.genre.toLowerCase().includes(q) ||
      c.region.toLowerCase().includes(q) ||
      (c.tagline ? c.tagline.toLowerCase().includes(q) : false)
    );
  });

  if (catLower.length === 0) return filtered;

  return [...filtered].sort((a, b) => {
    const aMatch = catLower.some((cat) => a.genre.toLowerCase().includes(cat) || cat.includes(a.genre.toLowerCase()));
    const bMatch = catLower.some((cat) => b.genre.toLowerCase().includes(cat) || cat.includes(b.genre.toLowerCase()));
    if (aMatch === bMatch) return 0;
    return aMatch ? -1 : 1;
  });
}

export function buildRecommendationQueries(
  favoriteGenres: string[],
  favoriteCreators: string[],
  categoryQueryLookup: Record<string, string> = {}
): string[] {
  const queries: string[] = [];
  for (const creator of favoriteCreators.slice(0, 3)) {
    const clean = creator.trim();
    if (clean) queries.push(clean);
  }
  for (const genre of favoriteGenres.slice(0, 3)) {
    const mapped = categoryQueryLookup[genre] || genre;
    const clean = mapped.trim();
    if (clean && !queries.includes(clean)) {
      queries.push(clean);
    }
  }
  if (queries.length === 0) {
    queries.push('Global Top Hits 2026', 'Coke Studio Bangla');
  }
  return queries.slice(0, 4);
}

export function rankTracksForUser(
  tracks: Track[],
  favoriteGenres: string[],
  favoriteCreators: string[]
): Track[] {
  const creatorsLower = favoriteCreators.map((c) => c.trim().toLowerCase()).filter(Boolean);
  const genresLower = favoriteGenres
    .flatMap((g) => g.toLowerCase().split(/[&,]/))
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);

  const scoreTrack = (t: Track): number => {
    let score = 0;
    const artistLower = t.artist.toLowerCase();
    const titleLower = t.title.toLowerCase();
    const genreLower = t.genre.toLowerCase();
    const albumLower = t.album.toLowerCase();

    for (const c of creatorsLower) {
      if (artistLower.includes(c) || titleLower.includes(c)) {
        score += 100;
      }
    }
    for (const g of genresLower) {
      if (genreLower.includes(g) || albumLower.includes(g) || titleLower.includes(g)) {
        score += 25;
      }
    }
    if (t.isFullTrack && t.audioUrl) score += 10;
    return score;
  };

  return [...tracks].sort((a, b) => {
    const diff = scoreTrack(b) - scoreTrack(a);
    if (diff !== 0) return diff;
    return b.hypeCount - a.hypeCount;
  });
}

const MEMORY_STOPWORDS = new Set([
  'that', 'this', 'with', 'from', 'starts', 'start', 'opening', 'song', 'music',
  'track', 'feeling', 'felt', 'about', 'very', 'like', 'some', 'line', 'lines',
  'lyrics', 'lyric', 'says', 'said', 'followed', 'emotional', 'slow', 'fast',
  'into', 'then', 'when', 'where', 'what', 'which', 'have', 'been', 'they',
  'একটা', 'গান', 'গানটা', 'দিয়ে', 'শুরু', 'হয়েছিল', 'ছিল', 'লাইন', 'মনে', 'আছে', 'খুব',
]);

export function extractExpressionSearchQuery(description: string, cues: string[] = []): string {
  const quotedMatch = description.match(/['"“‘]([^'"”’]{3,60})['"”’]/);
  if (quotedMatch?.[1]) {
    return quotedMatch[1].trim();
  }
  const tokens = description
    .replace(/[^\p{L}\p{N}\s'-]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !MEMORY_STOPWORDS.has(w.toLowerCase()));

  const cueTokens = cues
    .flatMap((c) => c.split(/[\s/&]+/))
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !MEMORY_STOPWORDS.has(w.toLowerCase()));

  const merged = Array.from(new Set([...tokens.slice(0, 6), ...cueTokens.slice(0, 2)]));
  return merged.join(' ').trim() || description.trim().slice(0, 60);
}

export function parseGeminiErrorMessage(rawMessage: string): string {
  const trimmed = (rawMessage || '').trim();
  if (!trimmed) return 'Memory search is temporarily unavailable. Please try again.';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const msg = parsed?.error?.message || parsed?.message;
      if (typeof msg === 'string' && msg.trim()) {
        return msg.trim();
      }
    } catch {
      // fall through to raw string cleanup
    }
  }
  return trimmed;
}

const VARIANT_MODIFIER_REGEX =
  /\b(remix|lofi|lo-fi|slowed|reverb|nightcore|techno|instrumental|karaoke|cover|unplugged|mashup|sped\s*up|8d|bootleg|tribute|flip|ringtone|piano\s*version|guitar\s*version|dance\s*mix|acapella|orchestral|synthwave)\b/i;

const TITLE_NOISE_WORDS = new Set([
  'official',
  'video',
  'audio',
  'song',
  'lyrics',
  'lyrical',
  'music',
  'full',
  'hd',
  '4k',
  'mv',
  'ft',
  'feat',
]);

export function tokenizeMatchText(input: string): string[] {
  return (input || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !TITLE_NOISE_WORDS.has(w));
}

function editDistanceOneOrZero(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

export function hasUnwantedVariant(candidate: Pick<Track, 'title' | 'artist' | 'album' | 'coverUrl'>, targetTitle: string): boolean {
  const targetLower = (targetTitle || '').toLowerCase();
  const candMeta = `${candidate.title || ''} ${candidate.album || ''}`.toLowerCase();

  // Check explicit variant tags like (Techno), (Nightcore), (Lofi), Instrumental, Remix, Cover, Mashup
  const candVariantMatch = candMeta.match(VARIANT_MODIFIER_REGEX);
  if (candVariantMatch && !targetLower.includes(candVariantMatch[1].toLowerCase())) {
    return true;
  }

  // Check coverUrl filename hints like "Instrumental" or "Lofi" when target doesn't ask for them
  const coverLower = (candidate.coverUrl || '').toLowerCase();
  if (
    (coverLower.includes('instrumental') || coverLower.includes('nightcore') || coverLower.includes('karaoke') || coverLower.includes('lofi')) &&
    !VARIANT_MODIFIER_REGEX.test(targetLower)
  ) {
    return true;
  }

  // Check mashup separator " x " in title (e.g. "Pal Pal X Haseen") when target doesn't have " x "
  if (/\s+x\s+/i.test(candidate.title || '') && !/\s+x\s+/i.test(targetTitle || '')) {
    return true;
  }

  return false;
}

export function scoreTrackMatch(
  candidate: Track,
  targetTitle: string,
  targetArtist: string,
  targetDurationSeconds = 0
): number {
  if (!candidate || !candidate.title) return 0;
  if (hasUnwantedVariant(candidate, targetTitle)) return 0;

  const targetTokens = tokenizeMatchText(targetTitle);
  const candTitleTokens = tokenizeMatchText(candidate.title);
  if (targetTokens.length === 0 || candTitleTokens.length === 0) return 0;

  // Artist verification (mandatory whenever targetArtist is meaningful)
  const cleanArtistInput = (targetArtist || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
  const artistLower = cleanArtistInput.toLowerCase();
  const hasMeaningfulArtist =
    Boolean(cleanArtistInput) &&
    !GENERIC_ARTIST_PLACEHOLDERS.has(artistLower) &&
    !KNOWN_LABELS.some((l) => artistLower === l);

  let artistMatched = false;
  if (hasMeaningfulArtist) {
    const targetArtistTokens = tokenizeMatchText(cleanArtistInput);
    const candArtistTokens = tokenizeMatchText(`${candidate.artist} ${candidate.title}`);
    if (targetArtistTokens.length > 0) {
      artistMatched = targetArtistTokens.some((aTok) =>
        candArtistTokens.some((cTok) => cTok === aTok || editDistanceOneOrZero(aTok, cTok))
      );
      if (!artistMatched) {
        return 0;
      }
    }
  }

  // Whole-token title matching (no substring false positives)
  let titleHits = 0;
  for (const tok of targetTokens) {
    const matched = candTitleTokens.some(
      (cTok) => cTok === tok || (artistMatched && editDistanceOneOrZero(tok, cTok))
    );
    if (matched) titleHits++;
  }

  const titleRatio = titleHits / targetTokens.length;
  const minTitleRatio = artistMatched ? 0.8 : 0.9;
  if (titleRatio < minTitleRatio) return 0;

  // Reject bloated mashup titles like "Pal Pal ... Jukebox" when candidate has too many extra words
  if (candTitleTokens.length > targetTokens.length + 3 && !artistMatched) {
    return 0;
  }

  // Strict duration sanity check (±15s blocks wrong edits, extended mixes, and different songs)
  let durationBonus = 0;
  const candDuration = getEffectiveDurationSeconds(candidate);
  if (targetDurationSeconds > 45 && candDuration > 0) {
    const diff = Math.abs(candDuration - targetDurationSeconds);
    if (diff > 15) return 0;
    if (diff <= 5) durationBonus = 0.35;
    else if (diff <= 10) durationBonus = 0.2;
  }

  const extraWordPenalty = Math.max(0, candTitleTokens.length - targetTokens.length) * 0.05;
  const sourceBonus = candidate.source === 'jiosaavn' ? 0.12 : 0.06;
  const exactBonus = targetTokens.join(' ') === candTitleTokens.join(' ') ? 0.35 : 0;

  return Math.max(0, titleRatio + (artistMatched ? 0.45 : 0) + durationBonus + sourceBonus + exactBonus - extraWordPenalty);
}

export function rankSearchResults(tracks: Track[], query: string): Track[] {
  const qTokens = tokenizeMatchText(query);
  const queryHasVariant = VARIANT_MODIFIER_REGEX.test(query);

  const computeRank = (t: Track): number => {
    let score = 0;
    const titleTokens = tokenizeMatchText(t.title);
    const artistTokens = tokenizeMatchText(t.artist);
    const combinedSet = new Set([...titleTokens, ...artistTokens]);

    if (qTokens.length > 0) {
      let matches = 0;
      for (const q of qTokens) {
        if (combinedSet.has(q) || [...combinedSet].some((tok) => editDistanceOneOrZero(q, tok))) {
          matches++;
        }
      }
      score += (matches / qTokens.length) * 100;
    }

    if (!queryHasVariant && hasUnwantedVariant(t, query)) {
      score -= 85;
    }

    if (t.isFullTrack && t.audioUrl) score += 12;
    else if (t.source === 'youtube') score += 10;
    else if (t.audioUrl) score += 4;

    if (t.coverUrl) score += 2;
    return score;
  };

  return [...tracks].sort((a, b) => {
    const diff = computeRank(b) - computeRank(a);
    if (Math.abs(diff) > 0.01) return diff;
    return (b.hypeCount || 0) - (a.hypeCount || 0);
  });
}

const NON_SONG_VIDEO_REGEX =
  /\b(reaction|review|breakdown|explained|whatsapp\s*status|status\s*video|teaser|trailer|behind\s*the\s*scenes|making\s*of|interview|podcast|tutorial|lesson|chord|guitar\s*tab|piano\s*tutorial|jukebox|full\s*album|playlist|shorts|fan\s*edit|amv|live\s*at|live\s*performance|live\s*concert|concert\s*film|acoustic\s*live)\b/i;

export function doesYoutubeTitleMatchTrack(
  ytTitle: string,
  ytChannel: string,
  track: Track,
  ytDurationSeconds = 0
): boolean {
  if (hasUnwantedVariant({ title: ytTitle, artist: ytChannel, album: '', coverUrl: '' }, track.title)) return false;
  const nonSongMatch = `${ytTitle}`.match(NON_SONG_VIDEO_REGEX);
  if (nonSongMatch && !track.title.toLowerCase().includes(nonSongMatch[1].toLowerCase())) {
    return false;
  }
  const trackDur = getEffectiveDurationSeconds(track);
  if (!isTrackDurationCompatible(trackDur, ytDurationSeconds, 22)) {
    return false;
  }
  const cleaned = cleanLyricsQuery(track.title, track.artist);
  const targetTokens = tokenizeMatchText(cleaned.title || track.title);
  const ytCombined = `${ytTitle} ${ytChannel}`;
  const ytTokens = tokenizeMatchText(ytCombined);
  if (targetTokens.length === 0 || ytTokens.length === 0) return false;
  const ytSet = new Set(ytTokens);
  const hits = targetTokens.filter((t) => ytSet.has(t) || ytTokens.some((y) => editDistanceOneOrZero(t, y))).length;
  if (hits / targetTokens.length < 0.78) return false;

  const cleanArtist = (cleaned.artist || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
  const artistLower = cleanArtist.toLowerCase();
  const hasMeaningfulArtist =
    Boolean(cleanArtist) &&
    !GENERIC_ARTIST_PLACEHOLDERS.has(artistLower) &&
    !KNOWN_LABELS.some((l) => artistLower === l);

  if (hasMeaningfulArtist) {
    const artistTokens = tokenizeMatchText(cleanArtist);
    const ytCompact = ytCombined.toLowerCase().replace(/[^a-z0-9\p{L}\p{N}]/gu, '');
    const artistMatched =
      artistTokens.length === 0 ||
      artistTokens.some(
        (aTok) =>
          ytSet.has(aTok) ||
          ytTokens.some((y) => editDistanceOneOrZero(aTok, y)) ||
          (aTok.length >= 6 && ytCompact.includes(aTok))
      );
    if (!artistMatched) return false;
  }

  return true;
}

export function scoreYoutubeCandidate(
  candidate: Track,
  targetTitle: string,
  targetArtist: string,
  targetDurationSeconds = 0
): number {
  if (!candidate || !candidate.youtubeId || !candidate.title) return 0;

  // Reject remixes, covers, slowed/reverb, mashups, karaoke, instrumental, etc. unless asked for in targetTitle
  if (hasUnwantedVariant(candidate, targetTitle)) return 0;

  // Reject reactions, reviews, status videos, teasers, trailers, tutorials, jukeboxes, podcasts, etc.
  const candTitleLower = candidate.title.toLowerCase();
  const targetTitleLower = (targetTitle || '').toLowerCase();
  const nonSongMatch = candTitleLower.match(NON_SONG_VIDEO_REGEX);
  if (nonSongMatch && !targetTitleLower.includes(nonSongMatch[1].toLowerCase())) {
    return 0;
  }

  const cleanedTarget = cleanLyricsQuery(targetTitle, targetArtist);
  const effectiveTitle = cleanedTarget.title || targetTitle;
  const targetTokens = tokenizeMatchText(effectiveTitle);
  if (targetTokens.length === 0) return 0;

  // Clean candidate title & keep raw channel for artist / VEVO / Topic matching
  const rawCandArtist = candidate.artist || '';
  const cleanedCand = cleanLyricsQuery(candidate.title, rawCandArtist);
  const candTitleTokens = tokenizeMatchText(cleanedCand.title || candidate.title);
  const ytCombined = `${candidate.title} ${rawCandArtist}`;
  const ytTokens = tokenizeMatchText(ytCombined);
  const ytSet = new Set(ytTokens);
  const ytCompact = ytCombined.toLowerCase().replace(/[^a-z0-9\p{L}\p{N}]/gu, '');

  // Mandatory artist verification when targetArtist is meaningful
  const cleanArtistInput = (cleanedTarget.artist || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
  const artistLower = cleanArtistInput.toLowerCase();
  const hasMeaningfulArtist =
    Boolean(cleanArtistInput) &&
    !GENERIC_ARTIST_PLACEHOLDERS.has(artistLower) &&
    !KNOWN_LABELS.some((l) => artistLower === l);

  let artistMatched = false;
  if (hasMeaningfulArtist) {
    const artistTokens = tokenizeMatchText(cleanArtistInput);
    if (artistTokens.length > 0) {
      artistMatched = artistTokens.some(
        (aTok) =>
          ytSet.has(aTok) ||
          ytTokens.some((y) => editDistanceOneOrZero(aTok, y)) ||
          (aTok.length >= 6 && ytCompact.includes(aTok))
      );
      if (!artistMatched) return 0;
    }
  }

  // Whole-token title verification against cleaned video title (fallback to full title tokens for "Artist - Song | Movie" formats)
  const titlePool = candTitleTokens.length > 0 ? candTitleTokens : ytTokens;
  let titleHits = 0;
  for (const tok of targetTokens) {
    const matched = titlePool.some(
      (cTok) => cTok === tok || (artistMatched && editDistanceOneOrZero(tok, cTok))
    );
    if (matched) titleHits++;
  }
  const titleRatio = titleHits / targetTokens.length;
  const minTitleRatio = artistMatched && targetTokens.length >= 3 ? 0.72 : 0.8;
  if (titleRatio < minTitleRatio) return 0;

  // Reject bloated unrelated titles (e.g. compilations / mashups)
  if (titlePool.length > targetTokens.length + 5) return 0;

  // Tighter duration sanity check (±22s blocks wrong cuts/versions and heavy dialogue intros)
  let durationBonus = 0;
  const candDuration = getEffectiveDurationSeconds(candidate);
  if (targetDurationSeconds > 45 && candDuration > 0) {
    const diff = Math.abs(candDuration - targetDurationSeconds);
    if (diff > 22) return 0;
    if (diff <= 5) durationBonus = 0.38;
    else if (diff <= 12) durationBonus = 0.25;
    else if (diff <= 18) durationBonus = 0.1;
  }

  // Prefer Topic / Official Audio / VEVO uploads that stay tightly aligned with studio audio timing
  let officialBonus = 0;
  if (/\bofficial\s+audio\b/i.test(candidate.title)) officialBonus += 0.22;
  else if (/\bofficial\s+(music\s+)?video\b/i.test(candidate.title)) officialBonus += 0.18;
  else if (/\blyric(s|al)?\b/i.test(candidate.title)) officialBonus += 0.1;
  if (/-\s*topic$/i.test(rawCandArtist)) officialBonus += 0.2;
  else if (/\bvevo\b/i.test(rawCandArtist)) officialBonus += 0.18;
  else if (KNOWN_LABELS.some((l) => rawCandArtist.toLowerCase().includes(l))) officialBonus += 0.1;

  const extraWordPenalty = Math.max(0, titlePool.length - targetTokens.length) * 0.04;
  const exactBonus = targetTokens.join(' ') === titlePool.join(' ') ? 0.3 : 0;

  return Math.max(
    0,
    titleRatio + (artistMatched ? 0.5 : 0) + durationBonus + officialBonus + exactBonus - extraWordPenalty
  );
}

export function selectVerifiedYoutubeMatches(
  candidates: Track[],
  targetTitle: string,
  targetArtist: string,
  targetDurationSeconds = 0,
  maxAlternatives = 4
): { videoId: string; alternativeIds: string[]; title: string; durationSeconds: number } | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  const cleanedTarget = cleanLyricsQuery(targetTitle, targetArtist);
  const cleanArtistInput = (cleanedTarget.artist || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim();
  const artistLower = cleanArtistInput.toLowerCase();
  const hasMeaningfulArtist =
    Boolean(cleanArtistInput) &&
    !GENERIC_ARTIST_PLACEHOLDERS.has(artistLower) &&
    !KNOWN_LABELS.some((l) => artistLower === l);

  const minScore = hasMeaningfulArtist ? 1.2 : 0.85;
  const seen = new Set<string>();

  const scored = candidates
    .filter((c) => {
      if (!c?.youtubeId || seen.has(c.youtubeId)) return false;
      seen.add(c.youtubeId);
      return true;
    })
    .map((c) => ({
      track: c,
      score: scoreYoutubeCandidate(c, targetTitle, targetArtist, targetDurationSeconds),
    }))
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return null;

  const primary = scored[0].track;
  if (!primary.youtubeId) return null;

  return {
    videoId: primary.youtubeId,
    alternativeIds: scored
      .slice(1, 1 + maxAlternatives)
      .map((item) => item.track.youtubeId)
      .filter((id): id is string => Boolean(id)),
    title: primary.title || targetTitle,
    durationSeconds: getEffectiveDurationSeconds(primary),
  };
}

export interface LrclibHit {
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string;
  plainLyrics?: string;
}

export function pickBestLrclibMatch(
  hits: LrclibHit[],
  targetTitle: string,
  targetArtist: string,
  targetDurationSeconds = 0,
  maxDurationDiffSeconds = 15
): LrclibHit | null {
  if (!Array.isArray(hits) || hits.length === 0) return null;

  const cleanedTarget = cleanLyricsQuery(targetTitle, targetArtist);
  const effectiveTitle = cleanedTarget.title || targetTitle;
  const targetTitleTokens = tokenizeMatchText(effectiveTitle);
  if (targetTitleTokens.length === 0) return null;

  // Preserve ALL co-artists (e.g. "Mithoon, Arijit Singh") so composer-first credits still match LRCLIB singer entries
  const rawArtistSegments = (targetArtist || '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
    .map((seg) =>
      seg
        .replace(/\s*-\s*Topic$/i, '')
        .replace(/VEVO$/i, '')
        .trim()
    )
    .filter((seg) => {
      const lower = seg.toLowerCase();
      return (
        Boolean(seg) &&
        !GENERIC_ARTIST_PLACEHOLDERS.has(lower) &&
        !KNOWN_LABELS.some((l) => lower === l)
      );
    });
  if (cleanedTarget.artist) {
    const cleanFirst = cleanedTarget.artist
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/VEVO$/i, '')
      .trim();
    if (cleanFirst && !rawArtistSegments.some((s) => s.toLowerCase() === cleanFirst.toLowerCase())) {
      rawArtistSegments.unshift(cleanFirst);
    }
  }
  const hasMeaningfulArtist = rawArtistSegments.length > 0;
  const targetArtistTokens = hasMeaningfulArtist
    ? Array.from(new Set(rawArtistSegments.flatMap((seg) => tokenizeMatchText(seg))))
    : [];

  let bestHit: LrclibHit | null = null;
  let bestScore = -1;

  for (const hit of hits) {
    if (!hit) continue;
    const synced = typeof hit.syncedLyrics === 'string' ? hit.syncedLyrics.trim() : '';
    const plain = typeof hit.plainLyrics === 'string' ? hit.plainLyrics.trim() : '';
    if (!synced && !plain) continue;

    const hitTitle = String(hit.trackName || '').trim();
    const hitArtist = String(hit.artistName || '').trim();
    const hitAlbum = String(hit.albumName || '').trim();

    if (hasUnwantedVariant({ title: hitTitle, artist: hitArtist, album: hitAlbum, coverUrl: '' }, targetTitle)) {
      continue;
    }

    const hitTitleTokens = tokenizeMatchText(hitTitle);
    if (hitTitleTokens.length === 0) continue;

    let artistMatched = false;
    if (targetArtistTokens.length > 0) {
      const hitArtistTokens = tokenizeMatchText(hitArtist);
      artistMatched = targetArtistTokens.some((aTok) =>
        hitArtistTokens.some((hTok) => hTok === aTok || editDistanceOneOrZero(aTok, hTok))
      );
      if (!artistMatched) continue;
    }

    let titleHits = 0;
    for (const tok of targetTitleTokens) {
      if (hitTitleTokens.some((hTok) => hTok === tok || editDistanceOneOrZero(tok, hTok))) {
        titleHits++;
      }
    }
    const titleRatio = titleHits / targetTitleTokens.length;
    if (titleRatio < 0.8) continue;

    const hitDur = Number(hit.duration || 0);
    let durationBonus = 0;
    if (targetDurationSeconds > 45 && hitDur > 0) {
      const diff = Math.abs(hitDur - targetDurationSeconds);
      if (diff > maxDurationDiffSeconds) continue;
      durationBonus = Math.max(0, (maxDurationDiffSeconds - diff) / maxDurationDiffSeconds) * 0.6;
    }

    const exactBonus = targetTitleTokens.join(' ') === hitTitleTokens.join(' ') ? 0.35 : 0;
    const syncedBonus = synced ? 0.5 : 0;
    const extraWordPenalty = Math.max(0, hitTitleTokens.length - targetTitleTokens.length) * 0.05;
    const score =
      titleRatio + (artistMatched ? 0.45 : 0) + durationBonus + exactBonus + syncedBonus - extraWordPenalty;

    if (score > bestScore) {
      bestScore = score;
      bestHit = hit;
    }
  }

  return bestHit;
}

export function computeListeningReport(
  events: ListeningEvent[],
  nowMs: number = Date.now(),
  period: ReportPeriod = 'week'
): ListeningReport {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const windowDays = period === 'week' ? 7 : period === 'month' ? 30 : 365;
  const cutoff = nowMs - windowDays * DAY_MS;

  const inRange = events.filter((e) => e.playedAt >= cutoff && e.playedAt <= nowMs + 60_000);

  const trackMap = new Map<
    string,
    { trackId: string; title: string; artist: string; coverUrl: string; plays: number; seconds: number }
  >();
  const artistMap = new Map<string, { name: string; plays: number; seconds: number; coverUrl: string }>();
  const genreMap = new Map<string, number>();
  const hourBuckets = { Morning: 0, Afternoon: 0, Evening: 0, 'Late Night': 0 };

  let totalSeconds = 0;
  for (const ev of inRange) {
    const dur = Math.max(0, Number(ev.durationSeconds) || 0);
    totalSeconds += dur;

    const existingTrack = trackMap.get(ev.trackId);
    if (existingTrack) {
      existingTrack.plays += 1;
      existingTrack.seconds += dur;
    } else {
      trackMap.set(ev.trackId, {
        trackId: ev.trackId,
        title: ev.title,
        artist: ev.artist,
        coverUrl: ev.coverUrl,
        plays: 1,
        seconds: dur,
      });
    }

    const primaryArtist = (ev.artist || 'Unknown Artist').split(',')[0].trim() || 'Unknown Artist';
    const existingArtist = artistMap.get(primaryArtist.toLowerCase());
    if (existingArtist) {
      existingArtist.plays += 1;
      existingArtist.seconds += dur;
    } else {
      artistMap.set(primaryArtist.toLowerCase(), {
        name: primaryArtist,
        plays: 1,
        seconds: dur,
        coverUrl: ev.coverUrl,
      });
    }

    const g = (ev.genre || 'Global Streaming').trim() || 'Global Streaming';
    genreMap.set(g, (genreMap.get(g) || 0) + 1);

    const h = new Date(ev.playedAt).getHours();
    if (h >= 5 && h < 12) hourBuckets.Morning += 1;
    else if (h >= 12 && h < 17) hourBuckets.Afternoon += 1;
    else if (h >= 17 && h < 22) hourBuckets.Evening += 1;
    else hourBuckets['Late Night'] += 1;
  }

  // Consecutive listening streak up to today across all events
  const activeDayKeys = new Set<string>();
  const toDayKey = (ms: number) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  for (const ev of events) {
    activeDayKeys.add(toDayKey(ev.playedAt));
  }
  let streakDays = 0;
  let cursor = nowMs;
  if (!activeDayKeys.has(toDayKey(cursor))) {
    cursor -= DAY_MS;
  }
  while (activeDayKeys.has(toDayKey(cursor)) && streakDays < 365) {
    streakDays += 1;
    cursor -= DAY_MS;
  }

  let peakWindow = 'Evening';
  let peakCount = -1;
  for (const [label, count] of Object.entries(hourBuckets)) {
    if (count > peakCount) {
      peakCount = count;
      peakWindow = count > 0 ? label : 'No activity yet';
    }
  }

  const totalPlays = inRange.length;
  const topTracks = Array.from(trackMap.values())
    .sort((a, b) => b.plays - a.plays || b.seconds - a.seconds)
    .slice(0, 5);
  const topArtists = Array.from(artistMap.values())
    .sort((a, b) => b.plays - a.plays || b.seconds - a.seconds)
    .slice(0, 4);
  const topGenres = Array.from(genreMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([genre, plays]) => ({
      genre,
      plays,
      percent: totalPlays > 0 ? Math.round((plays / totalPlays) * 100) : 0,
    }));

  // Daily / period buckets
  const dailyBuckets: Array<{ label: string; plays: number; minutes: number }> = [];
  if (period === 'week') {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let offset = 6; offset >= 0; offset--) {
      const targetMs = nowMs - offset * DAY_MS;
      const key = toDayKey(targetMs);
      const dayEvents = inRange.filter((e) => toDayKey(e.playedAt) === key);
      const mins = Math.round(dayEvents.reduce((acc, e) => acc + (e.durationSeconds || 0), 0) / 60);
      dailyBuckets.push({
        label: dayNames[new Date(targetMs).getDay()],
        plays: dayEvents.length,
        minutes: mins,
      });
    }
  } else if (period === 'month') {
    for (let w = 3; w >= 0; w--) {
      const end = nowMs - w * 7 * DAY_MS;
      const start = end - 7 * DAY_MS;
      const weekEvents = inRange.filter((e) => e.playedAt >= start && e.playedAt < end + 60_000);
      const mins = Math.round(weekEvents.reduce((acc, e) => acc + (e.durationSeconds || 0), 0) / 60);
      dailyBuckets.push({
        label: `Wk ${4 - w}`,
        plays: weekEvents.length,
        minutes: mins,
      });
    }
  } else {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const nowDate = new Date(nowMs);
    for (let m = 5; m >= 0; m--) {
      const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - m, 1);
      const mEvents = inRange.filter((e) => {
        const ed = new Date(e.playedAt);
        return ed.getFullYear() === d.getFullYear() && ed.getMonth() === d.getMonth();
      });
      const mins = Math.round(mEvents.reduce((acc, e) => acc + (e.durationSeconds || 0), 0) / 60);
      dailyBuckets.push({
        label: monthNames[d.getMonth()],
        plays: mEvents.length,
        minutes: mins,
      });
    }
  }

  return {
    period,
    totalPlays,
    totalSeconds,
    uniqueTracks: trackMap.size,
    uniqueArtists: artistMap.size,
    streakDays,
    peakWindow,
    topTracks,
    topArtists,
    topGenres,
    dailyBuckets,
  };
}

export function getCircadianState(hour: number = new Date().getHours()): {
  windowId: 'morning' | 'afternoon' | 'evening' | 'night';
  greetingLabel: string;
  moodSubtitle: string;
  recommendedMoodId: string;
  glowGradient: string;
} {
  if (hour >= 5 && hour < 12) {
    return {
      windowId: 'morning',
      greetingLabel: 'Morning Clarity',
      moodSubtitle: 'Ease into the day with crisp acoustics and calm momentum.',
      recommendedMoodId: 'deep-focus',
      glowGradient: 'radial-gradient(circle at 85% 15%, rgba(56, 189, 248, 0.14), transparent 55%)',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      windowId: 'afternoon',
      greetingLabel: 'Afternoon Flow',
      moodSubtitle: 'Steady rhythm to lock in and keep every thought moving.',
      recommendedMoodId: 'deep-focus',
      glowGradient: 'radial-gradient(circle at 85% 15%, rgba(16, 185, 129, 0.12), transparent 55%)',
    };
  }
  if (hour >= 17 && hour < 22) {
    return {
      windowId: 'evening',
      greetingLabel: 'Evening Unwind',
      moodSubtitle: 'Let the day slow down—warm vocals, rain textures & familiar chords.',
      recommendedMoodId: 'rain-nostalgia',
      glowGradient: 'radial-gradient(circle at 85% 15%, rgba(255, 51, 88, 0.16), transparent 55%)',
    };
  }
  return {
    windowId: 'night',
    greetingLabel: 'Late-Night Session',
    moodSubtitle: 'Low lights, rich sub-bass, and unbroken silence outside your headphones.',
    recommendedMoodId: 'late-night',
    glowGradient: 'radial-gradient(circle at 85% 15%, rgba(167, 139, 250, 0.16), transparent 55%)',
  };
}

export function computeTodayListeningStats(
  events: ListeningEvent[],
  nowMs: number = Date.now(),
  goalMinutes = 30
): { minutesToday: number; playsToday: number; goalMinutes: number; goalPercent: number } {
  const nowDate = new Date(nowMs);
  const startOfDay = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  let totalSecs = 0;
  let playsToday = 0;
  for (const ev of events) {
    if (ev.playedAt >= startOfDay && ev.playedAt <= nowMs + 60_000) {
      playsToday += 1;
      totalSecs += Math.max(0, Number(ev.durationSeconds) || 0);
    }
  }
  const minutesToday = Math.round(totalSecs / 60);
  const goalPercent = goalMinutes > 0 ? Math.min(100, Math.round((minutesToday / goalMinutes) * 100)) : 0;
  return { minutesToday, playsToday, goalMinutes, goalPercent };
}

export function parseLrcLyrics(lrc: string): Array<{ time: number; text: string }> {
  if (!lrc || typeof lrc !== 'string') return [];
  const lines = lrc.split(/\r?\n/);
  const parsed: Array<{ time: number; text: string }> = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const matches = [...rawLine.matchAll(tagRegex)];
    if (matches.length === 0) continue;
    const text = rawLine.replace(tagRegex, '').trim();
    if (!text) continue;

    for (const m of matches) {
      const mins = Number(m[1] || 0);
      const secs = Number(m[2] || 0);
      const fracRaw = m[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      const time = Number((mins * 60 + secs + frac).toFixed(2));
      parsed.push({ time, text });
    }
  }

  return parsed.sort((a, b) => a.time - b.time);
}

export function findActiveLyricIndex(
  lines: Array<{ time: number; text: string }>,
  currentTimeSeconds: number,
  leadSeconds = 0
): number {
  if (!lines || lines.length === 0) return -1;
  const effectiveTime = currentTimeSeconds + (Number.isFinite(leadSeconds) ? leadSeconds : 0);
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= effectiveTime) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

const ARTIST_TYPO_DICTIONARY: Array<[RegExp, string]> = [
  [/\btahsn\b/gi, 'tahsan'],
  [/\barijt\b/gi, 'arijit'],
  [/\barjit\b/gi, 'arijit'],
  [/\bartcel\b/gi, 'artcell'],
  [/\bartcelll\b/gi, 'artcell'],
  [/\bwarfa[sz]e\b/gi, 'warfaze'],
  [/\bweeknd\b/gi, 'weeknd'],
  [/\bweke?nd\b/gi, 'weeknd'],
  [/\bcoke\s*stdu?io\b/gi, 'coke studio'],
  [/\bcok\s*studio\b/gi, 'coke studio'],
  [/\batf\s*aslam\b/gi, 'atif aslam'],
  [/\batif\s*aslm\b/gi, 'atif aslam'],
  [/\bpritm\b/gi, 'pritam'],
  [/\bshreya\s*ghosal\b/gi, 'shreya ghoshal'],
  [/\bar\s*rahmn\b/gi, 'ar rahman'],
  [/\bhavib\b/gi, 'habib'],
  [/\bminar\s*rahmna\b/gi, 'minar rahman'],
  [/\bonikt\b/gi, 'oniket'],
  [/\blofi\b/gi, 'lo-fi'],
  [/\bcoldply\b/gi, 'coldplay'],
  [/\bimagene\s*dragons\b/gi, 'imagine dragons'],
  [/\btylor\s*swift\b/gi, 'taylor swift'],
  [/\bed\s*sheran\b/gi, 'ed sheeran'],
];

export function normalizeSearchQueryTypos(query: string): {
  normalized: string;
  wasCorrected: boolean;
} {
  const original = (query || '').trim().replace(/\s+/g, ' ');
  if (!original) return { normalized: '', wasCorrected: false };

  let next = original;
  for (const [pattern, replacement] of ARTIST_TYPO_DICTIONARY) {
    next = next.replace(pattern, replacement);
  }
  // Collapse triple+ repeated ASCII letters down to two (e.g., "tahsaan" or "aloool") except roman numerals
  next = next.replace(/([a-zA-Z])\1{2,}/g, '$1$1').trim();

  return {
    normalized: next,
    wasCorrected: next.toLowerCase() !== original.toLowerCase(),
  };
}

export function createReverbImpulseSamples(
  sampleRate: number,
  durationSeconds = 2.4,
  decay = 2.6
): Float32Array {
  const length = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const impulse = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const n = i / length;
    const envelope = Math.pow(1 - n, decay);
    impulse[i] = (Math.random() * 2 - 1) * envelope;
  }
  return impulse;
}

export function encodeWavBytes(
  channels: Float32Array[],
  sampleRate: number
): Uint8Array {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const numSamples = channels[0]?.length || 0;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

export function applyLyricTimeOffset(
  lines: Array<{ time: number; text: string }>,
  offsetSeconds: number
): Array<{ time: number; text: string }> {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  const safeOffset = Number.isFinite(offsetSeconds) ? offsetSeconds : 0;
  return lines.map((line) => ({
    ...line,
    time: Number(Math.max(0, line.time + safeOffset).toFixed(2)),
  }));
}

export type LibrarySortMode = 'recent' | 'title' | 'artist' | 'hype';

export function filterAndSortLibraryTracks(
  tracks: Track[],
  query = '',
  genre = 'All',
  sortBy: LibrarySortMode = 'recent'
): Track[] {
  const filtered = filterTracks(tracks, query, genre);
  if (sortBy === 'recent') return filtered;
  return [...filtered].sort((a, b) => {
    if (sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }
    if (sortBy === 'artist') {
      return a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title);
    }
    return (b.hypeCount || 0) - (a.hypeCount || 0);
  });
}

export function createLocalAudioTrack(
  id: string,
  fileName: string,
  objectUrl: string,
  durationSeconds = 0,
  sizeBytes = 0
): Track {
  const cleanedName = (fileName || 'Audio Track')
    .replace(/\.[^/.]+$/, '')
    .replace(/_/g, ' ')
    .trim();
  const dashSplit = cleanedName.split(/\s+-\s+/);
  const hasArtistPrefix = dashSplit.length >= 2 && dashSplit[0].trim().length > 0 && dashSplit[1].trim().length > 0;
  const artist = hasArtistPrefix ? dashSplit[0].trim() : 'Local Device File';
  const title = hasArtistPrefix ? dashSplit.slice(1).join(' - ').trim() : cleanedName || 'Audio Track';
  const safeDur = Number.isFinite(durationSeconds) && durationSeconds > 0 ? Math.round(durationSeconds) : 0;

  return {
    id,
    title,
    artist,
    album: sizeBytes > 0 ? `Local File · ${formatBytes(sizeBytes)}` : 'Local Audio File',
    genre: 'Local Upload',
    duration: safeDur > 0 ? formatDuration(safeDur) : '0:00',
    durationSeconds: safeDur,
    coverUrl: '/src/assets/images/cover_midnight_vinyl_1796479487604.jpg',
    audioUrl: objectUrl,
    source: 'local',
    isFullTrack: true,
    lyrics: '',
    hypeCount: 1,
    likesCount: 1,
    year: new Date().getFullYear(),
    isLiked: true,
  };
}

export interface AdaptiveRecommendationParams {
  favoriteGenres?: string[];
  favoriteCreators?: string[];
  categoryQueryLookup?: Record<string, string>;
  listeningHistory?: ListeningEvent[];
  likedTracks?: Track[];
  followedArtistNames?: string[];
  circadianWindow?: 'morning' | 'afternoon' | 'evening' | 'night';
  seedIndex?: number;
}

const CIRCADIAN_QUERY_HINTS: Record<'morning' | 'afternoon' | 'evening' | 'night', string> = {
  morning: 'Morning Acoustic Indie Calm Hits',
  afternoon: 'Afternoon Pop Indie Flow',
  evening: 'Evening Soulful Romantic Acoustics',
  night: 'Late Night Lo-Fi Chill Deep Vocals',
};

export function buildAdaptiveRecommendationQueries(
  params: AdaptiveRecommendationParams
): { queries: string[]; basisLabel: string; topLiveArtists: string[]; topLiveGenres: string[] } {
  const {
    favoriteGenres = [],
    favoriteCreators = [],
    categoryQueryLookup = {},
    listeningHistory = [],
    likedTracks = [],
    followedArtistNames = [],
    circadianWindow = 'evening',
    seedIndex = 0,
  } = params;

  const artistWeights = new Map<string, { label: string; score: number }>();
  const genreWeights = new Map<string, { label: string; score: number }>();

  const boostArtist = (rawArtist: string, weight: number) => {
    const primary = (rawArtist || '').split(',')[0].replace(/\s*-\s*Topic$/i, '').trim();
    if (!primary || primary.length < 2 || /unknown|local device/i.test(primary)) return;
    const key = primary.toLowerCase();
    const cur = artistWeights.get(key);
    if (cur) cur.score += weight;
    else artistWeights.set(key, { label: primary, score: weight });
  };

  const boostGenre = (rawGenre: string, weight: number) => {
    const clean = (rawGenre || '').trim();
    if (!clean || /local upload|global streaming|all/i.test(clean)) return;
    const key = clean.toLowerCase();
    const cur = genreWeights.get(key);
    if (cur) cur.score += weight;
    else genreWeights.set(key, { label: clean, score: weight });
  };

  // Weight recent listening history with recency decay (latest plays carry highest weight)
  listeningHistory.slice(0, 20).forEach((ev, idx) => {
    const recencyWeight = Math.max(2, 16 - idx);
    boostArtist(ev.artist, recencyWeight);
    boostGenre(ev.genre, Math.max(1, Math.round(recencyWeight * 0.55)));
  });

  // Explicit liked songs reflect persistent affinity
  for (const t of likedTracks.slice(0, 15)) {
    if (t.isLiked) {
      boostArtist(t.artist, 11);
      boostGenre(t.genre, 6);
    }
  }

  // Explicitly followed artists
  for (const name of followedArtistNames.slice(0, 6)) {
    boostArtist(name, 10);
  }

  // Profile creators & genres baseline
  for (const creator of favoriteCreators.slice(0, 6)) {
    boostArtist(creator, 8);
  }
  for (const genre of favoriteGenres.slice(0, 6)) {
    boostGenre(genre, 7);
  }

  const rankedArtists = Array.from(artistWeights.values())
    .sort((a, b) => b.score - a.score)
    .map((x) => x.label);

  const rankedGenres = Array.from(genreWeights.values())
    .sort((a, b) => b.score - a.score)
    .map((x) => x.label);

  const candidateQueries: string[] = [];
  const pushUniqueQuery = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    const lower = clean.toLowerCase();
    if (!candidateQueries.some((existing) => existing.toLowerCase() === lower)) {
      candidateQueries.push(clean);
    }
  };

  // Include top live + profile artists (rotate slight tail on seedIndex > 0 so refreshes yield fresh discoveries)
  const primaryArtists = rankedArtists.slice(0, 2);
  primaryArtists.forEach(pushUniqueQuery);

  if (rankedArtists.length > 2) {
    const rotatingIdx = 2 + (Math.abs(seedIndex) % Math.max(1, rankedArtists.length - 2));
    pushUniqueQuery(rankedArtists[rotatingIdx]);
  }

  for (const g of rankedGenres.slice(0, 2)) {
    pushUniqueQuery(categoryQueryLookup[g] || g);
  }

  // Anchor with current circadian time-of-day vibe when seed moves or when slots remain
  const circadianHint = CIRCADIAN_QUERY_HINTS[circadianWindow] || CIRCADIAN_QUERY_HINTS.evening;
  if (candidateQueries.length < 4 || seedIndex % 2 === 1) {
    pushUniqueQuery(circadianHint);
  }

  if (candidateQueries.length === 0) {
    pushUniqueQuery('Global Top Hits');
    pushUniqueQuery('Coke Studio Bangla');
    pushUniqueQuery(circadianHint);
  }

  const topHighlight = rankedArtists.slice(0, 2);
  const windowLabel =
    circadianWindow === 'morning'
      ? 'Morning'
      : circadianWindow === 'afternoon'
      ? 'Afternoon'
      : circadianWindow === 'night'
      ? 'Late-Night'
      : 'Evening';

  const basisLabel =
    listeningHistory.length > 0 && topHighlight.length > 0
      ? `Continuously adapting to ${topHighlight.join(' & ')} and your ${windowLabel} session`
      : topHighlight.length > 0
      ? `Shaped live by ${topHighlight.join(', ')} & ${windowLabel} picks`
      : `Continuously evolving with ${windowLabel} global discoveries`;

  return {
    queries: candidateQueries.slice(0, 4),
    basisLabel,
    topLiveArtists: rankedArtists.slice(0, 4),
    topLiveGenres: rankedGenres.slice(0, 4),
  };
}

export function rankTracksForUserAdaptive(
  tracks: Track[],
  params: {
    favoriteGenres?: string[];
    favoriteCreators?: string[];
    listeningHistory?: ListeningEvent[];
    likedTracks?: Track[];
  }
): Track[] {
  const {
    favoriteGenres = [],
    favoriteCreators = [],
    listeningHistory = [],
    likedTracks = [],
  } = params;

  const recentArtists = listeningHistory.slice(0, 10).map((e, i) => ({
    name: e.artist.split(',')[0].trim().toLowerCase(),
    weight: Math.max(15, 70 - i * 5),
  }));
  const likedArtists = new Set(
    likedTracks
      .filter((t) => t.isLiked)
      .map((t) => t.artist.split(',')[0].trim().toLowerCase())
      .filter(Boolean)
  );
  const creatorsLower = favoriteCreators.map((c) => c.trim().toLowerCase()).filter(Boolean);
  const genresLower = favoriteGenres
    .flatMap((g) => g.toLowerCase().split(/[&,]/))
    .map((token) => token.trim())
    .filter((token) => token.length >= 3);

  const scoreTrack = (t: Track): number => {
    let score = 0;
    const artistLower = t.artist.toLowerCase();
    const titleLower = t.title.toLowerCase();
    const genreLower = t.genre.toLowerCase();
    const albumLower = t.album.toLowerCase();

    for (const c of creatorsLower) {
      if (artistLower.includes(c) || titleLower.includes(c)) score += 95;
    }
    for (const ra of recentArtists) {
      if (ra.name && artistLower.includes(ra.name)) score += ra.weight;
    }
    for (const la of likedArtists) {
      if (la && artistLower.includes(la)) score += 45;
    }
    for (const g of genresLower) {
      if (genreLower.includes(g) || albumLower.includes(g) || titleLower.includes(g)) {
        score += 22;
      }
    }
    if (t.isFullTrack && t.audioUrl) score += 12;
    return score;
  };

  return [...tracks].sort((a, b) => {
    const diff = scoreTrack(b) - scoreTrack(a);
    if (diff !== 0) return diff;
    return (b.hypeCount || 0) - (a.hypeCount || 0);
  });
}

export interface HypeLeaderboardEntry {
  id: string;
  track: Track;
  playsCount: number;
  likesCount: number;
  hypeCount: number;
  baseMomentum: number;
  liveScore: number;
  lastActivityAt: number;
}

export interface HypeLeaderboardRowMeta {
  rank: number;
  id: string;
  playsCount: number;
  likesCount: number;
  hypeCount: number;
  liveScore: number;
  lastActivityAt: number;
  rankDelta: number;
  isNew: boolean;
}

export interface HypeActivityEvent {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  action: 'play' | 'like' | 'hype';
  rank?: number;
  at: number;
}

export function normalizeLeaderboardKey(title: string, artist: string): string {
  const cleanPart = (val: string) =>
    (val || '')
      .toLowerCase()
      .split(/\s*(?:\|\||\|)\s*/)[0]
      .replace(/\(.*?\)|\[.*?\]/g, '')
      .replace(/[^a-z0-9\u0980-\u09FF]+/g, ' ')
      .trim();
  return `${cleanPart(title)}__${cleanPart(artist)}`;
}

export function isExpiredSignedPreviewUrl(url: string | undefined, nowMs: number = Date.now()): boolean {
  if (!url || typeof url !== 'string') return false;
  const match = url.match(/hdnea=[^&]*exp=(\d{9,12})/i);
  if (!match) return false;
  const expSec = Number(match[1]);
  if (!Number.isFinite(expSec) || expSec <= 0) return false;
  return expSec * 1000 <= nowMs + 15_000;
}

export function computeRankDeltas(
  previousRanks: Record<string, number>,
  orderedIds: string[]
): Record<string, { rankDelta: number; isNew: boolean }> {
  const hadPriorSnapshot = Object.keys(previousRanks).length > 0;
  const result: Record<string, { rankDelta: number; isNew: boolean }> = {};
  orderedIds.forEach((id, idx) => {
    const newRank = idx + 1;
    const prevRank = previousRanks[id];
    if (typeof prevRank === 'number' && prevRank > 0) {
      result[id] = { rankDelta: prevRank - newRank, isNew: false };
    } else {
      result[id] = { rankDelta: 0, isNew: hadPriorSnapshot };
    }
  });
  return result;
}

export function applyLiveSignalCountsToTracks(
  tracks: Track[],
  entries: Array<{ id: string; title?: string; artist?: string; hypeCount: number; likesCount: number }>
): Track[] {
  if (!Array.isArray(tracks) || tracks.length === 0 || !Array.isArray(entries) || entries.length === 0) {
    return tracks;
  }
  const byId = new Map<string, { hypeCount: number; likesCount: number }>();
  const byKey = new Map<string, { hypeCount: number; likesCount: number }>();
  for (const e of entries) {
    if (!e?.id) continue;
    const counts = {
      hypeCount: Math.max(0, Math.round(Number(e.hypeCount || 0))),
      likesCount: Math.max(0, Math.round(Number(e.likesCount || 0))),
    };
    byId.set(e.id, counts);
    if (e.title && e.artist) {
      const k = normalizeLeaderboardKey(e.title, e.artist);
      if (k !== '__' && !byKey.has(k)) byKey.set(k, counts);
    }
  }
  return tracks.map((t) => {
    const direct = byId.get(t.id) || byKey.get(normalizeLeaderboardKey(t.title, t.artist));
    if (!direct) return t;
    return {
      ...t,
      hypeCount: direct.hypeCount,
      likesCount: direct.likesCount,
    };
  });
}

export function computeLiveHypeScore(entry: {
  playsCount?: number;
  likesCount?: number;
  hypeCount?: number;
  baseMomentum?: number;
}): number {
  const plays = Math.max(0, Number(entry.playsCount || 0));
  const likes = Math.max(0, Number(entry.likesCount || 0));
  const hypes = Math.max(0, Number(entry.hypeCount || 0));
  const base = Math.max(0, Number(entry.baseMomentum || 0));
  return Math.round(base + plays * 3 + likes * 6 + hypes * 10);
}

export function mergeHypeLeaderboardEntries(entries: HypeLeaderboardEntry[]): HypeLeaderboardEntry[] {
  const byKey = new Map<string, HypeLeaderboardEntry>();

  for (const item of entries) {
    if (!item?.track?.title || !item?.track?.artist) continue;
    const dedupeKey = normalizeLeaderboardKey(item.track.title, item.track.artist);
    const existing = byKey.get(dedupeKey);
    const normalizedScore = computeLiveHypeScore(item);

    if (!existing) {
      byKey.set(dedupeKey, {
        ...item,
        liveScore: normalizedScore,
      });
    } else {
      const mergedPlays = Math.max(existing.playsCount, item.playsCount);
      const mergedLikes = Math.max(existing.likesCount, item.likesCount);
      const mergedHypes = Math.max(existing.hypeCount, item.hypeCount);
      const mergedBase = Math.max(existing.baseMomentum, item.baseMomentum);
      const bestTrack =
        item.track.isFullTrack && !existing.track.isFullTrack
          ? { ...item.track, hypeCount: mergedHypes, likesCount: mergedLikes }
          : { ...existing.track, hypeCount: mergedHypes, likesCount: mergedLikes };

      byKey.set(dedupeKey, {
        id: bestTrack.id,
        track: bestTrack,
        playsCount: mergedPlays,
        likesCount: mergedLikes,
        hypeCount: mergedHypes,
        baseMomentum: mergedBase,
        liveScore: computeLiveHypeScore({
          playsCount: mergedPlays,
          likesCount: mergedLikes,
          hypeCount: mergedHypes,
          baseMomentum: mergedBase,
        }),
        lastActivityAt: Math.max(existing.lastActivityAt, item.lastActivityAt),
      });
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) => b.liveScore - a.liveScore || b.hypeCount - a.hypeCount || b.lastActivityAt - a.lastActivityAt
  );
}

const SPOOF_PARODY_TITLE_REGEX =
  /\b(masala|parody|tribute|karaoke|ringtone|8d|mashup|megamix|remix\s+mix|type\s+beat|cover\s+by|spoof|funny\s+version|dj\s+mix|non\s*stop|made\s+famous\s+by|in\s+the\s+style\s+of)\b/i;

export function extractPrimaryArtistName(rawArtist: string): string {
  const cleaned = (rawArtist || '')
    .split(/,|;|\bfeat\.?\b|\bft\.?\b/i)[0]
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 2) return '';
  const lower = cleaned.toLowerCase();
  if (GENERIC_ARTIST_PLACEHOLDERS.has(lower) || /local device|unknown artist|various artists/i.test(lower)) {
    return '';
  }
  return cleaned;
}

export function isCleanOfficialArtistTrack(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'coverUrl'>,
  artistName?: string
): boolean {
  if (!track || !track.title) return false;
  const titleAndAlbum = `${track.title} ${track.album || ''}`;
  if (SPOOF_PARODY_TITLE_REGEX.test(titleAndAlbum)) {
    return false;
  }
  if (hasUnwantedVariant(track, '')) {
    return false;
  }
  if (!artistName || !artistName.trim()) {
    return true;
  }

  const targetLower = artistName.trim().toLowerCase();
  const trackArtistPrimary = extractPrimaryArtistName(track.artist).toLowerCase();
  const trackArtistFull = (track.artist || '').toLowerCase();
  const targetTokens = tokenizeMatchText(targetLower);
  const artistTokens = tokenizeMatchText(trackArtistFull);

  // Check artist affiliation cleanly (either substring match on artist field or whole-token overlap)
  const directArtistMatch =
    (trackArtistPrimary && (trackArtistPrimary === targetLower || trackArtistFull.includes(targetLower) || targetLower.includes(trackArtistPrimary))) ||
    (targetTokens.length > 0 && targetTokens.every((t) => artistTokens.includes(t)));

  if (!directArtistMatch) {
    return false;
  }

  // Reject spam titles that cram the artist name into a meme/compilation title while claiming to be the artist
  if (/\b(meme|roast|reaction|tik\s*tok|reels|status|dialogue)\b/i.test(titleAndAlbum)) {
    return false;
  }

  return true;
}

export interface ObsessedArtistParams {
  listeningHistory?: ListeningEvent[];
  likedTracks?: Track[];
  recentlyPlayed?: Track[];
  followedArtistIds?: string[];
  favoriteCreators?: string[];
  circadianWindow?: 'morning' | 'afternoon' | 'evening' | 'night';
  nowMs?: number;
}

export interface ObsessedArtistProfile {
  artistName: string;
  score: number;
  recentPlaysCount: number;
  likedCount: number;
  dominancePercent: number;
  behavioralSignal: 'replay-loop' | 'emotional-anchor' | 'immersion' | 'chosen-muse';
  behaviorSubtitle: string;
  moodTag: string;
}

const CIRCADIAN_SANCTUARY_PHRASE: Record<'morning' | 'afternoon' | 'evening' | 'night', string> = {
  morning: 'morning focus',
  afternoon: 'daytime flow',
  evening: 'evening wind-down',
  night: 'late-night sanctuary',
};

export function computeObsessedArtistProfile(params: ObsessedArtistParams): ObsessedArtistProfile | null {
  const {
    listeningHistory = [],
    likedTracks = [],
    recentlyPlayed = [],
    followedArtistIds = [],
    favoriteCreators = [],
    circadianWindow = 'evening',
    nowMs = Date.now(),
  } = params;

  const map = new Map<
    string,
    {
      name: string;
      score: number;
      recentPlaysCount: number;
      likedCount: number;
      consecutiveStreak: number;
      hasReplaySignal: boolean;
    }
  >();

  const ensureEntry = (rawName: string) => {
    const clean = extractPrimaryArtistName(rawName);
    if (!clean) return null;
    const key = clean.toLowerCase();
    let entry = map.get(key);
    if (!entry) {
      entry = {
        name: clean,
        score: 0,
        recentPlaysCount: 0,
        likedCount: 0,
        consecutiveStreak: 0,
        hasReplaySignal: false,
      };
      map.set(key, entry);
    }
    return entry;
  };

  // 1. Behavioral Recency + Dopamine Replay Loop over actual listening history
  const recentWindowCutoff = nowMs - 7 * 24 * 3600_000;
  let lastArtistKey = '';
  const sortedHistory = [...listeningHistory]
    .filter((ev) => ev && ev.playedAt <= nowMs + 60_000)
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, 60);

  sortedHistory.forEach((ev, idx) => {
    const entry = ensureEntry(ev.artist);
    if (!entry) return;
    const ageHours = Math.max(0, (nowMs - ev.playedAt) / 3600_000);
    // Exponential recency decay (~18h half-life mood anchor)
    const recencyWeight = 16 * Math.exp(-ageHours / 18) + 4;
    entry.score += recencyWeight;

    if (ev.playedAt >= recentWindowCutoff || idx < 15) {
      entry.recentPlaysCount += 1;
    }

    const key = entry.name.toLowerCase();
    // Consecutive replay streak bonus (Peak-End & earworm fixation)
    if (idx < 8 && lastArtistKey === key) {
      entry.consecutiveStreak += 1;
      entry.score += 10;
      entry.hasReplaySignal = true;
    } else if (entry.recentPlaysCount >= 2) {
      entry.score += 6;
      entry.hasReplaySignal = true;
    }
    lastArtistKey = key;
  });

  // Gentle reinforcement from recentlyPlayed if listeningHistory is sparse
  if (sortedHistory.length === 0) {
    recentlyPlayed.slice(0, 8).forEach((t, idx) => {
      const entry = ensureEntry(t.artist);
      if (!entry) return;
      entry.score += Math.max(8, 22 - idx * 2);
      entry.recentPlaysCount += 1;
    });
  }

  // 2. Emotional Ownership: explicitly liked tracks signal deep attachment
  for (const t of likedTracks) {
    if (!t?.isLiked) continue;
    const entry = ensureEntry(t.artist);
    if (!entry) continue;
    entry.likedCount += 1;
    entry.score += 14;
  }

  // 3. Explicit Chosen Creators (Taste Profile baseline)
  favoriteCreators.forEach((creator, idx) => {
    const entry = ensureEntry(creator);
    if (!entry) return;
    entry.score += 18 + (idx === 0 ? 6 : 0);
  });

  // 4. Followed Artist profiles (moderate baseline so explicit creators/plays win naturally)
  for (const id of followedArtistIds) {
    const entry = ensureEntry(id);
    if (!entry) continue;
    entry.score += 7;
  }

  const ranked = Array.from(map.values()).sort(
    (a, b) =>
      b.score - a.score ||
      b.recentPlaysCount - a.recentPlaysCount ||
      b.likedCount - a.likedCount ||
      a.name.localeCompare(b.name)
  );

  const winner = ranked[0];
  if (!winner) return null;

  const totalScore = ranked.reduce((acc, item) => acc + item.score, 0);
  const dominancePercent = totalScore > 0 ? Math.min(99, Math.max(12, Math.round((winner.score / totalScore) * 100))) : 100;
  const circadianPhrase = CIRCADIAN_SANCTUARY_PHRASE[circadianWindow] || 'listening sanctuary';

  let behavioralSignal: ObsessedArtistProfile['behavioralSignal'] = 'chosen-muse';
  let behaviorSubtitle = `Tuned to your chosen signature voice — unbroken audio, video & mood radio.`;
  let moodTag = 'Chosen Muse';

  if (winner.recentPlaysCount >= 3 || winner.hasReplaySignal) {
    behavioralSignal = 'replay-loop';
    moodTag = `${winner.recentPlaysCount}x Replay Loop`;
    behaviorSubtitle = `Your #1 vocal fixation right now — ${winner.recentPlaysCount} recent plays anchoring your ${circadianPhrase}.`;
  } else if (winner.recentPlaysCount >= 1 && winner.likedCount >= 1) {
    behavioralSignal = 'emotional-anchor';
    moodTag = 'Emotional Anchor';
    behaviorSubtitle = `${winner.recentPlaysCount} recent play${winner.recentPlaysCount > 1 ? 's' : ''} & ${winner.likedCount} saved favorite${winner.likedCount > 1 ? 's' : ''} shaping your ${circadianPhrase}.`;
  } else if (winner.recentPlaysCount >= 1) {
    behavioralSignal = 'immersion';
    moodTag = `${dominancePercent}% Session Share`;
    behaviorSubtitle = `Leading your current listening momentum (${dominancePercent}% focus) in this ${circadianPhrase}.`;
  } else if (winner.likedCount >= 1) {
    behavioralSignal = 'emotional-anchor';
    moodTag = `${winner.likedCount} Saved`;
    behaviorSubtitle = `Anchored by your saved favorites — queued cleanly around ${winner.name}.`;
  }

  return {
    artistName: winner.name,
    score: Math.round(winner.score * 10) / 10,
    recentPlaysCount: winner.recentPlaysCount,
    likedCount: winner.likedCount,
    dominancePercent,
    behavioralSignal,
    behaviorSubtitle,
    moodTag,
  };
}

export function pickCleanHeroTrackForArtist(tracks: Track[], artistName: string): Track | null {
  if (!Array.isArray(tracks) || tracks.length === 0 || !artistName.trim()) return null;

  const cleanCandidates = tracks.filter((t) => isCleanOfficialArtistTrack(t, artistName));
  if (cleanCandidates.length === 0) return null;

  const scoreCandidate = (t: Track): number => {
    let s = 0;
    if (t.isFullTrack && t.audioUrl) s += 45;
    else if (t.audioUrl) s += 20;
    if (t.coverUrl) s += 12;
    if (t.youtubeId) s += 8;
    // Prefer crisp single titles without noisy brackets
    if (!/[()[\]]/.test(t.title)) s += 15;
    s += Math.min(25, Math.floor((t.hypeCount || 0) / 10));
    s += Math.min(15, Math.floor((t.likesCount || 0) / 5));
    return s;
  };

  return [...cleanCandidates].sort((a, b) => scoreCandidate(b) - scoreCandidate(a))[0] || null;
}

export function filterDistinctTracks(excludeTracks: Track[], candidates: Track[]): Track[] {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];
  const seenIds = new Set(excludeTracks.map((t) => t.id));
  const seenKeys = new Set(excludeTracks.map((t) => normalizeTrackKey(t.title, t.artist)));
  const unique = candidates.filter(
    (t) => !seenIds.has(t.id) && !seenKeys.has(normalizeTrackKey(t.title, t.artist))
  );
  return unique.length > 0 ? unique : candidates;
}

export function updateListeningEventDuration(
  events: ListeningEvent[],
  eventId: string,
  listenedSeconds: number,
  maxDurationSeconds = 0
): ListeningEvent[] {
  if (!eventId || !Array.isArray(events) || events.length === 0) return events;
  const raw = Math.max(0, Math.floor(Number.isFinite(listenedSeconds) ? listenedSeconds : 0));
  const capped = maxDurationSeconds > 0 ? Math.min(raw, Math.ceil(maxDurationSeconds)) : raw;
  let changed = false;
  const next = events.map((ev) => {
    if (ev.id !== eventId) return ev;
    if (capped <= ev.durationSeconds) return ev;
    changed = true;
    return { ...ev, durationSeconds: capped };
  });
  return changed ? next : events;
}

export function formatListeningDurationShort(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return '0m';
  const total = Math.floor(secs);
  if (total < 60) return `${total}s`;
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}
