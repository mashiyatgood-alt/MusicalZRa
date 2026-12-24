import path from 'path';
import fs from 'fs';
import http from 'http';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { spawn } from 'child_process';
import { GoogleGenAI, Type } from '@google/genai';
import {
  applyLiveSignalCountsToTracks,
  cleanLyricsQuery,
  computeLiveHypeScore,
  computeRankDeltas,
  deduplicateTracks,
  doesYoutubeTitleMatchTrack,
  extractExpressionSearchQuery,
  formatDuration,
  isCleanOfficialArtistTrack,
  isExpiredSignedPreviewUrl,
  isTrackDurationCompatible,
  mergeHypeLeaderboardEntries,
  normalizeLeaderboardKey,
  normalizeSearchQueryTypos,
  parseDurationSeconds,
  parseGeminiErrorMessage,
  pickBestLrclibMatch,
  rankSearchResults,
  scoreTrackMatch,
  selectVerifiedYoutubeMatches,
  type HypeActivityEvent,
  type HypeLeaderboardEntry,
  type HypeLeaderboardRowMeta,
} from './src/utils/musicLogic.ts';
import {
  ADMIN_EMAILS,
  emailToStaffDocId,
  isPrimarySuperAdminEmail,
  resolveEffectiveStaffRole,
} from './src/utils/studioLogic.ts';
import { hasStaffPermission } from './src/utils/adminLogic.ts';
import type { StaffPermissionKey, StaffRole, Track } from './src/types.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '10mb' }));

const PORT = process.env.PORT || 3000;

const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

async function generateWithModelFallback(
  contents: string | { parts: any[] },
  responseSchema: any,
  timeoutMs = 11000
): Promise<string> {
  if (!ai) {
    throw new Error('Gemini API key is not configured.');
  }
  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError: any = null;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          abortSignal: controller.signal,
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
      return (response.text ?? '[]').trim();
    } catch (err: any) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
};

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, headers: FETCH_HEADERS });
  } finally {
    clearTimeout(timer);
  }
}

// Fast bounded TTL cache so prefetching & repeated plays/searches resolve in <5ms
const apiResultCache = new Map<string, { value: any; expiresAt: number }>();

function getCachedApi<T>(key: string): T | null {
  const hit = apiResultCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    apiResultCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCachedApi(key: string, value: any, ttlMs = 10 * 60_000): void {
  if (apiResultCache.size >= 800) {
    const oldestKey = apiResultCache.keys().next().value;
    if (oldestKey) apiResultCache.delete(oldestKey);
  }
  apiResultCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

// =========================================================================
// SoundCloud Dynamic Client ID & Full-Length HLS Stream Cache
// =========================================================================
let cachedScClientId = 'EIaYzZALUWVfppZ7Y5MXb70vtNM4b2D3';
let scClientIdFetchedAt = 0;
const scTranscodingMap = new Map<string, string>();

async function getSoundCloudClientId(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && cachedScClientId && now - scClientIdFetchedAt < 3600_000) {
    return cachedScClientId;
  }
  try {
    const html = await fetchWithTimeout('https://soundcloud.com/', 5000).then((r) => r.text());
    const scriptMatches = [...html.matchAll(/https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js/g)].map(
      (m) => m[0]
    );
    for (const scriptUrl of scriptMatches.slice(-4)) {
      const js = await fetchWithTimeout(scriptUrl, 5000).then((r) => r.text());
      const m = js.match(/client_id:"([a-zA-Z0-9]{32})"/);
      if (m) {
        cachedScClientId = m[1];
        scClientIdFetchedAt = now;
        return cachedScClientId;
      }
    }
  } catch {
    // keep fallback client id
  }
  return cachedScClientId;
}

async function searchSoundCloud(query: string, limit = 10): Promise<Track[]> {
  try {
    let clientId = await getSoundCloudClientId();
    const runSearch = async (cid: string) =>
      fetchWithTimeout(
        `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${cid}&limit=${limit}`,
        6000
      );

    let res = await runSearch(clientId);
    if (res.status === 401 || res.status === 403) {
      clientId = await getSoundCloudClientId(true);
      res = await runSearch(clientId);
    }
    if (!res.ok) return [];
    const data = await res.json();
    const collection = Array.isArray(data?.collection) ? data.collection : [];

    const tracks: Track[] = [];
    for (const r of collection) {
      const durMs = Number(r.duration || 0);
      // Only use full-length SoundCloud tracks (skip 30s SNIP previews)
      if (r.policy !== 'ALLOW' || durMs < 45_000) continue;

      const transcodings = Array.isArray(r.media?.transcodings) ? r.media.transcodings : [];
      const hls =
        transcodings.find(
          (t: any) => t.format?.protocol === 'hls' && String(t.preset || '').includes('aac')
        ) || transcodings.find((t: any) => t.format?.protocol === 'hls');
      const progressive = transcodings.find((t: any) => t.format?.protocol === 'progressive');

      if (!hls && !progressive) continue;

      const scId = String(r.id);
      if (hls?.url) {
        scTranscodingMap.set(scId, hls.url);
      } else if (progressive?.url) {
        scTranscodingMap.set(scId, progressive.url);
      }

      if (scTranscodingMap.size > 400) {
        const firstKey = scTranscodingMap.keys().next().value;
        if (firstKey) scTranscodingMap.delete(firstKey);
      }

      const durSec = Math.round(durMs / 1000);
      const art = typeof r.artwork_url === 'string' ? r.artwork_url.replace('-large', '-t500x500') : '';

      tracks.push({
        id: `sc-${scId}`,
        title: r.title || 'Untitled Track',
        artist: r.user?.username || r.user?.full_name || 'SoundCloud Artist',
        album: r.genre ? `${r.genre} Session` : 'Full-Length Audio',
        genre: r.genre || 'Global Streaming',
        duration: formatDuration(durSec),
        durationSeconds: durSec,
        coverUrl: art,
        audioUrl: `/api/music/sc-hls/${scId}/playlist.m3u8`,
        source: 'soundcloud',
        isFullTrack: true,
        lyrics: '',
        hypeCount: Math.min(9500, Math.max(150, Math.round(Number(r.likes_count || 300) / 10))),
        likesCount: Math.min(4500, Math.max(50, Math.round(Number(r.likes_count || 120) / 25))),
        year: r.created_at ? new Date(r.created_at).getFullYear() : 2025,
        isLiked: false,
      });
    }
    return tracks;
  } catch {
    return [];
  }
}

// =========================================================================
// JioSaavn Studio Full-Length Audio Provider (320kbps aac.saavncdn.com)
// =========================================================================
function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function resolveSaavnStreamUrl(encryptedMediaUrl: string): Promise<string> {
  try {
    const authUrl = `https://www.jiosaavn.com/api.php?__call=song.generateAuthToken&url=${encodeURIComponent(
      encryptedMediaUrl
    )}&bitrate=320&api_version=4&_format=json&ctx=web6dot0&_marker=0`;
    const res = await fetchWithTimeout(authUrl, 4500);
    if (!res.ok) return '';
    const data = await res.json();
    const rawUrl = String(data?.auth_url || '');
    if (!rawUrl) return '';
    return rawUrl.split('?')[0].replace('web.saavncdn.com', 'aac.saavncdn.com');
  } catch {
    return '';
  }
}

async function searchJioSaavn(query: string, limit = 6): Promise<Track[]> {
  try {
    const url = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetchWithTimeout(url, 5500);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results.slice(0, limit) : [];

    const resolved = await Promise.all(
      results.map(async (r: any) => {
        if (!r.encrypted_media_url || !r.song) return null;
        const durSec = Number(r.duration || 0);
        if (durSec < 45) return null;
        const streamUrl = await resolveSaavnStreamUrl(r.encrypted_media_url);
        if (!streamUrl) return null;

        const art = typeof r.image === 'string' ? r.image.replace('150x150', '500x500') : '';
        return {
          id: `saavn-${r.id}`,
          title: decodeHtmlEntities(String(r.song)),
          artist: decodeHtmlEntities(String(r.primary_artists || r.singers || 'Studio Artist')),
          album: decodeHtmlEntities(String(r.album || 'Studio Single')),
          genre: String(r.language || 'Global Studio').replace(/^[a-z]/, (c) => c.toUpperCase()),
          duration: formatDuration(durSec),
          durationSeconds: durSec,
          coverUrl: art,
          audioUrl: streamUrl,
          source: 'jiosaavn' as const,
          isFullTrack: true,
          lyrics: '',
          hypeCount: Math.min(8800, Math.max(220, Math.round(Number(r.play_count || 50000) / 400))),
          likesCount: Math.min(4200, Math.max(90, Math.round(Number(r.play_count || 20000) / 900))),
          year: Number(r.year) || 2025,
          isLiked: false,
        } as Track;
      })
    );

    return resolved.filter((t): t is Track => t !== null);
  } catch {
    return [];
  }
}

async function searchItunes(query: string, limit = 12): Promise<Track[]> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    return results
      .filter((r: any) => r.previewUrl && r.trackName)
      .map((r: any) => {
        const durSec = Math.round((r.trackTimeMillis || 180000) / 1000);
        const hiResArt =
          typeof r.artworkUrl100 === 'string' ? r.artworkUrl100.replace('100x100bb', '600x600bb') : '';
        return {
          id: `itunes-${r.trackId}`,
          title: r.trackName,
          artist: r.artistName || 'Unknown Artist',
          album: r.collectionName || 'Single',
          genre: r.primaryGenreName || 'Global Music',
          duration: formatDuration(durSec),
          durationSeconds: durSec,
          coverUrl: hiResArt,
          audioUrl: r.previewUrl,
          source: 'itunes' as const,
          isFullTrack: false,
          lyrics: '',
          hypeCount: Math.floor(180 + (Number(r.trackId || 100) % 900)),
          likesCount: Math.floor(60 + (Number(r.trackId || 100) % 350)),
          year: r.releaseDate ? new Date(r.releaseDate).getFullYear() : 2025,
          isLiked: false,
        };
      });
  } catch {
    return [];
  }
}

async function searchDeezer(query: string, limit = 12): Promise<Track[]> {
  try {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.data) ? data.data : [];
    return results
      .filter((r: any) => r.preview && r.title)
      .map((r: any) => {
        const durSec = Number(r.duration || 180);
        return {
          id: `deezer-${r.id}`,
          title: r.title_short || r.title,
          artist: r.artist?.name || 'Unknown Artist',
          album: r.album?.title || 'Single',
          genre: 'Global Streaming',
          duration: formatDuration(durSec),
          durationSeconds: durSec,
          coverUrl: r.album?.cover_big || r.album?.cover_medium || '',
          audioUrl: r.preview,
          source: 'deezer' as const,
          isFullTrack: false,
          lyrics: '',
          hypeCount: Math.min(4800, Math.max(120, Math.round((r.rank || 100000) / 300))),
          likesCount: Math.min(2400, Math.max(40, Math.round((r.rank || 50000) / 700))),
          year: 2025,
          isLiked: false,
        };
      });
  } catch {
    return [];
  }
}

async function searchAudius(query: string, limit = 8): Promise<Track[]> {
  try {
    const url = `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=ZUNELORA`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.data) ? data.data.slice(0, limit) : [];
    return results
      .filter((r: any) => r.id && r.title)
      .map((r: any) => {
        const durSec = Number(r.duration || 200);
        return {
          id: `audius-${r.id}`,
          title: r.title,
          artist: r.user?.name || r.user?.handle || 'Independent Artist',
          album: r.genre ? `${r.genre} Sessions` : 'Audius Stream',
          genre: r.genre || 'Independent',
          duration: formatDuration(durSec),
          durationSeconds: durSec,
          coverUrl: r.artwork?.['480x480'] || r.artwork?.['150x150'] || '',
          audioUrl: `https://discoveryprovider.audius.co/v1/tracks/${r.id}/stream?app_name=ZUNELORA`,
          source: 'audius' as const,
          isFullTrack: true,
          lyrics: '',
          hypeCount: Math.max(100, Number(r.favorite_count || r.play_count || 250)),
          likesCount: Math.max(30, Number(r.favorite_count || 80)),
          year: r.release_date ? new Date(r.release_date).getFullYear() : 2025,
          isLiked: false,
        };
      });
  } catch {
    return [];
  }
}

async function searchYouTubeTracks(query: string, limit = 8): Promise<Track[]> {
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query + ' song')}`;
    const res = await fetchWithTimeout(url, 6000);
    if (!res.ok) return [];
    const html = await res.text();
    const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
    if (!m) return [];
    const data = JSON.parse(m[1]);
    const contents =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents?.[0]?.itemSectionRenderer?.contents || [];

    const tracks: Track[] = [];
    for (const item of contents) {
      const v = item?.videoRenderer;
      if (!v || !v.videoId) continue;
      const rawTitle = v.title?.runs?.[0]?.text || '';
      const channel = v.ownerText?.runs?.[0]?.text || 'YouTube Music';
      const durLabel = v.lengthText?.simpleText || '';
      const durSec = parseDurationSeconds(durLabel);
      if (!rawTitle || durSec <= 0 || durSec > 3600) continue;

      const thumbs = v.thumbnail?.thumbnails || [];
      const coverUrl = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;

      tracks.push({
        id: `yt-${v.videoId}`,
        title: rawTitle,
        artist: channel.replace(/ - Topic$/i, ''),
        album: 'Full-Length Stream',
        genre: 'Global Streaming',
        duration: durLabel,
        durationSeconds: durSec,
        coverUrl,
        audioUrl: '',
        youtubeId: v.videoId,
        source: 'youtube',
        isFullTrack: true,
        lyrics: '',
        hypeCount: 420 + tracks.length * 47,
        likesCount: 160 + tracks.length * 19,
        year: 2026,
        isLiked: false,
      });
      if (tracks.length >= limit) break;
    }
    return tracks;
  } catch {
    return [];
  }
}

async function scrapeYouTubeVideoId(
  query: string,
  target?: { title?: string; artist?: string; durationSeconds?: number }
): Promise<{
  videoId: string;
  alternativeIds: string[];
  title: string;
  durationSeconds: number;
  verified: boolean;
} | null> {
  try {
    const cleanTargetTitle = (target?.title || '').trim();
    const cleanTargetArtist = (target?.artist || '').trim();
    const targetDuration = Number(target?.durationSeconds || 0);

    if (cleanTargetTitle) {
      const cleaned = cleanLyricsQuery(cleanTargetTitle, cleanTargetArtist);
      const searchQ = [cleaned.artist, cleaned.title].filter(Boolean).join(' ').trim() || query;
      const [primaryHits, officialAudioHits] = await Promise.all([
        searchYouTubeTracks(searchQ, 12),
        searchYouTubeTracks(`${searchQ} official`, 8),
      ]);
      const combined = [...primaryHits, ...officialAudioHits];
      const verified = selectVerifiedYoutubeMatches(
        combined,
        cleanTargetTitle,
        cleanTargetArtist,
        targetDuration,
        4
      );
      if (!verified) return null;
      return { ...verified, verified: true };
    }

    const ytTracks = await searchYouTubeTracks(query, 10);
    if (ytTracks.length === 0) return null;
    const ids = ytTracks.map((t) => t.youtubeId).filter((id): id is string => Boolean(id));
    if (ids.length === 0) return null;
    return {
      videoId: ids[0],
      alternativeIds: ids.slice(1, 5),
      title: ytTracks[0].title || query,
      durationSeconds: ytTracks[0].durationSeconds || 0,
      verified: false,
    };
  } catch {
    return null;
  }
}

// =========================================================================
// SoundCloud HLS Proxy Endpoints (Full-Length Native HTML5 Audio Support)
// =========================================================================
const ALLOWED_SC_HOST_SUFFIXES = ['.soundcloud.cloud', '.sndcdn.com', '.soundcloud.com'];

function isAllowedSoundCloudHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_SC_HOST_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

app.get('/api/music/sc-hls/:id/playlist.m3u8', async (req, res) => {
  try {
    const scId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!scId) return res.status(400).send('Invalid track id');

    let clientId = await getSoundCloudClientId();
    let transUrl = scTranscodingMap.get(scId);

    if (!transUrl) {
      const trackRes = await fetchWithTimeout(
        `https://api-v2.soundcloud.com/tracks/${scId}?client_id=${clientId}`,
        5000
      );
      if (trackRes.ok) {
        const trackJson = await trackRes.json();
        const trans = Array.isArray(trackJson?.media?.transcodings) ? trackJson.media.transcodings : [];
        const hls =
          trans.find((t: any) => t.format?.protocol === 'hls' && String(t.preset || '').includes('aac')) ||
          trans.find((t: any) => t.format?.protocol === 'hls');
        if (hls?.url) {
          transUrl = hls.url;
          scTranscodingMap.set(scId, hls.url);
        }
      }
    }

    if (!transUrl) return res.status(404).send('Track stream unavailable');

    let signRes = await fetchWithTimeout(`${transUrl}?client_id=${clientId}`, 5000);
    if (signRes.status === 401 || signRes.status === 403) {
      clientId = await getSoundCloudClientId(true);
      signRes = await fetchWithTimeout(`${transUrl}?client_id=${clientId}`, 5000);
    }
    if (!signRes.ok) return res.status(502).send('Failed to authorize stream');

    const signJson = await signRes.json();
    const m3u8Url = String(signJson?.url || '');
    if (!m3u8Url) return res.status(404).send('Playlist URL missing');

    const playlistRes = await fetchWithTimeout(m3u8Url, 5000);
    if (!playlistRes.ok) return res.status(502).send('Failed to load playlist');
    const rawM3u8 = await playlistRes.text();

    // Rewrite segment and EXT-X-MAP URIs through our local proxy to avoid CDN CORS blocks
    const rewritten = rawM3u8
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.includes('URI="https://')) {
          return line.replace(/URI="(https:\/\/[^"]+)"/g, (_, uri) => {
            return `URI="/api/music/sc-seg?u=${encodeURIComponent(uri)}"`;
          });
        }
        if (trimmed.startsWith('https://')) {
          return `/api/music/sc-seg?u=${encodeURIComponent(trimmed)}`;
        }
        return line;
      })
      .join('\n');

    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store');
    res.send(rewritten);
  } catch (err: any) {
    res.status(500).send(err.message || 'HLS playlist error');
  }
});

app.get('/api/music/sc-seg', async (req, res) => {
  try {
    const raw = String(req.query.u || '');
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || !isAllowedSoundCloudHost(parsed.hostname)) {
      return res.status(403).send('Forbidden segment host');
    }
    const segRes = await fetchWithTimeout(parsed.toString(), 8000);
    if (!segRes.ok) return res.status(segRes.status).send('Segment fetch failed');

    const ct = segRes.headers.get('content-type') || 'audio/mp4';
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    const buf = Buffer.from(await segRes.arrayBuffer());
    res.send(buf);
  } catch {
    res.status(400).send('Invalid segment request');
  }
});

// =========================================================================
// Offline Download Endpoints (Single Playable Audio & Cover Blob for IndexedDB)
// =========================================================================
const ALLOWED_AUDIO_DOWNLOAD_HOSTS = [
  '.saavncdn.com',
  '.audius.co',
  'www.soundhelix.com',
  'soundhelix.com',
  'audio-ssl.itunes.apple.com',
  '.dzcdn.net',
  '.sndcdn.com',
  '.soundcloud.cloud',
  '.mzstatic.com',
];

const ALLOWED_IMAGE_DOWNLOAD_HOSTS = [
  '.saavncdn.com',
  '.mzstatic.com',
  '.dzcdn.net',
  '.sndcdn.com',
  '.audius.co',
  '.ytimg.com',
  '.ggpht.com',
];

function isAllowedHostSuffix(hostname: string, suffixes: string[]): boolean {
  const lower = hostname.toLowerCase();
  return suffixes.some((s) => (s.startsWith('.') ? lower.endsWith(s) || lower === s.slice(1) : lower === s));
}

async function resolveSignedSoundCloudM3u8(scId: string): Promise<string | null> {
  let clientId = await getSoundCloudClientId();
  let transUrl = scTranscodingMap.get(scId);

  if (!transUrl) {
    const trackRes = await fetchWithTimeout(
      `https://api-v2.soundcloud.com/tracks/${scId}?client_id=${clientId}`,
      5000
    );
    if (trackRes.ok) {
      const trackJson = await trackRes.json();
      const trans = Array.isArray(trackJson?.media?.transcodings) ? trackJson.media.transcodings : [];
      const hls =
        trans.find((t: any) => t.format?.protocol === 'hls' && String(t.preset || '').includes('aac')) ||
        trans.find((t: any) => t.format?.protocol === 'hls');
      if (hls?.url) {
        transUrl = hls.url;
        scTranscodingMap.set(scId, hls.url);
      }
    }
  }

  if (!transUrl) return null;

  let signRes = await fetchWithTimeout(`${transUrl}?client_id=${clientId}`, 5000);
  if (signRes.status === 401 || signRes.status === 403) {
    clientId = await getSoundCloudClientId(true);
    signRes = await fetchWithTimeout(`${transUrl}?client_id=${clientId}`, 5000);
  }
  if (!signRes.ok) return null;

  const signJson = await signRes.json();
  return String(signJson?.url || '') || null;
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    if (
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host.startsWith('10.') ||
      host.startsWith('127.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^\[?(fc|fd|fe80)/i.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

app.get('/api/music/download', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
    const scMatch = rawUrl.match(/^\/api\/music\/sc-hls\/([a-zA-Z0-9_-]+)\/playlist\.m3u8$/);
    const scId = String(req.query.scId || (scMatch ? scMatch[1] : '')).replace(/[^a-zA-Z0-9_-]/g, '');

    if (scId) {
      const m3u8Url = await resolveSignedSoundCloudM3u8(scId);
      if (!m3u8Url) {
        return res.status(404).json({ error: 'SoundCloud stream unavailable for offline download' });
      }
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Access-Control-Allow-Origin', '*');

      const ff = spawn('ffmpeg', [
        '-loglevel',
        'error',
        '-i',
        m3u8Url,
        '-vn',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '128k',
        '-f',
        'mp3',
        'pipe:1',
      ]);

      req.on('close', () => {
        if (!ff.killed) ff.kill('SIGKILL');
      });

      ff.stdout.pipe(res);
      ff.on('error', () => {
        if (!res.headersSent) res.status(500).json({ error: 'Offline transcoding failed' });
      });
      return;
    }

    if (!rawUrl) {
      return res.status(400).json({ error: 'Missing url parameter' });
    }

    if (!isSafePublicHttpsUrl(rawUrl)) {
      return res.status(403).json({ error: 'Host not permitted for audio download' });
    }

    const reqHeaders: Record<string, string> = { ...FETCH_HEADERS };
    if (typeof req.headers.range === 'string' && req.headers.range.trim()) {
      reqHeaders.Range = req.headers.range.trim();
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const upstream = await fetch(rawUrl, {
      headers: reqHeaders,
      redirect: 'follow',
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).json({ error: 'Failed to fetch audio file' });
    }

    if (upstream.url && !isSafePublicHttpsUrl(upstream.url)) {
      return res.status(403).json({ error: 'Redirect target not permitted' });
    }

    const ct = upstream.headers.get('content-type') || 'audio/mp4';
    if (ct.includes('text/html')) {
      return res.status(502).json({ error: 'Upstream URL did not return valid audio data' });
    }

    const cl = upstream.headers.get('content-length');
    const cr = upstream.headers.get('content-range');
    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', ct);
    if (cl) res.setHeader('Content-Length', cl);
    if (cr) res.setHeader('Content-Range', cr);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');

    const reader = upstream.body.getReader();
    req.on('close', () => {
      reader.cancel().catch(() => {});
    });

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err: any) {
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'Download failed' });
    }
  }
});

app.get('/api/music/download-cover', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) return res.status(400).send('Missing url');
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || !isAllowedHostSuffix(parsed.hostname, ALLOWED_IMAGE_DOWNLOAD_HOSTS)) {
      return res.status(403).send('Forbidden image host');
    }
    const imgRes = await fetchWithTimeout(parsed.toString(), 5000);
    if (!imgRes.ok) return res.status(imgRes.status).send('Image unavailable');
    res.setHeader('Content-Type', imgRes.headers.get('content-type') || 'image/jpeg');
    res.send(Buffer.from(await imgRes.arrayBuffer()));
  } catch {
    res.status(400).send('Invalid cover request');
  }
});

// =========================================================================
// On-Demand Full-Length Audio Resolver (Strict Title + Artist + Duration Verified)
// =========================================================================
app.get('/api/music/full-audio', async (req, res) => {
  try {
    const rawQ = String(req.query.q || '').trim();
    const title = String(req.query.title || '').trim();
    const artist = String(req.query.artist || '').trim();
    const targetDuration = Number(req.query.duration || 0);
    const cleaned = title && artist ? cleanLyricsQuery(title, artist) : { title: rawQ, artist: '' };
    const searchQ = [cleaned.artist, cleaned.title].filter(Boolean).join(' ').trim() || rawQ;

    if (!searchQ) {
      return res.status(400).json({ error: 'Missing query parameter' });
    }

    const cacheKey = `full:${searchQ.toLowerCase()}:${Math.round(targetDuration / 10)}`;
    const cached = getCachedApi<any>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const titleOnly = cleaned.title;
    const [saavnHits1, saavnHits2, scHits, audiusHits] = await Promise.all([
      searchJioSaavn(searchQ, 6),
      titleOnly && titleOnly !== searchQ ? searchJioSaavn(titleOnly, 6) : Promise.resolve([]),
      searchSoundCloud(searchQ, 8),
      searchAudius(searchQ, 4),
    ]);

    const candidates = deduplicateTracks([
      ...saavnHits1,
      ...saavnHits2,
      ...scHits,
      ...audiusHits,
    ]).filter((t) => t.isFullTrack && Boolean(t.audioUrl));

    if (candidates.length === 0) {
      return res.status(404).json({ error: 'No full-length audio stream found' });
    }

    const minScore = cleaned.artist ? 1.15 : 0.92;
    const scored = candidates
      .map((c) => ({
        track: c,
        score: scoreTrackMatch(c, cleaned.title || rawQ, cleaned.artist, targetDuration),
      }))
      .filter((item) => item.score >= minScore)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      return res.status(404).json({ error: 'No verified audio stream matched this song and artist' });
    }

    const best = scored[0].track;

    const payload = {
      audioUrl: best.audioUrl,
      durationSeconds: best.durationSeconds || 0,
      duration: best.duration,
      isFullTrack: true,
      source: best.source,
      coverUrl: best.coverUrl,
      verifiedTitle: best.title,
      verifiedArtist: best.artist,
    };
    setCachedApi(cacheKey, payload, 15 * 60_000);
    res.json(payload);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Full audio resolution failed' });
  }
});

// =========================================================================
// Multi-Source Global Music Search Engine
// =========================================================================
app.get('/api/music/search', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();
    const source = String(req.query.source || 'all').toLowerCase();

    if (!query) {
      return res.json({ tracks: [], youtubeMatch: null });
    }

    const cacheKey = `search:${source}:${query.toLowerCase()}`;
    const cached = getCachedApi<any>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const tasks: Promise<Track[]>[] = [];
    if (source === 'all' || source === 'jiosaavn') tasks.push(searchJioSaavn(query, 6));
    if (source === 'all' || source === 'soundcloud') tasks.push(searchSoundCloud(query, 8));
    if (source === 'all' || source === 'youtube') tasks.push(searchYouTubeTracks(query, 8));
    if (source === 'all' || source === 'audius') tasks.push(searchAudius(query, 6));
    if (source === 'all' || source === 'itunes') tasks.push(searchItunes(query, 8));
    if (source === 'all' || source === 'deezer') tasks.push(searchDeezer(query, 8));

    const [trackArrays, ytMatch] = await Promise.all([
      Promise.all(tasks),
      scrapeYouTubeVideoId(query),
    ]);

    const rawTracks = trackArrays.flat();
    let ytCandidatePool = rawTracks.filter((t) => t.source === 'youtube' && Boolean(t.youtubeId));
    const merged = deduplicateTracks(rawTracks);
    let ranked = rankSearchResults(merged, query);
    let correctedQuery: string | null = null;
    let finalYtMatch = ytMatch;

    if (ranked.length === 0) {
      const typoCheck = normalizeSearchQueryTypos(query);
      if (typoCheck.wasCorrected && typoCheck.normalized) {
        correctedQuery = typoCheck.normalized;
        const retryTasks: Promise<Track[]>[] = [];
        if (source === 'all' || source === 'jiosaavn') retryTasks.push(searchJioSaavn(correctedQuery, 6));
        if (source === 'all' || source === 'soundcloud') retryTasks.push(searchSoundCloud(correctedQuery, 8));
        if (source === 'all' || source === 'youtube') retryTasks.push(searchYouTubeTracks(correctedQuery, 8));
        if (source === 'all' || source === 'audius') retryTasks.push(searchAudius(correctedQuery, 6));
        if (source === 'all' || source === 'itunes') retryTasks.push(searchItunes(correctedQuery, 8));
        if (source === 'all' || source === 'deezer') retryTasks.push(searchDeezer(correctedQuery, 8));

        const [retryArrays, retryYt] = await Promise.all([
          Promise.all(retryTasks),
          scrapeYouTubeVideoId(correctedQuery),
        ]);
        const retryRaw = retryArrays.flat();
        const retryMerged = deduplicateTracks(retryRaw);
        if (retryMerged.length > 0) {
          ytCandidatePool = retryRaw.filter((t) => t.source === 'youtube' && Boolean(t.youtubeId));
          ranked = rankSearchResults(retryMerged, correctedQuery);
          finalYtMatch = retryYt || ytMatch;
        }
      }
    }

    // Attach verified matching YouTube Video ID ONLY when title, artist, and duration match
    if (ranked.length > 0 && !ranked[0].youtubeId) {
      const topTarget = ranked[0];
      const topDur = topTarget.durationSeconds || parseDurationSeconds(topTarget.duration || '') || 0;
      const verifiedFromPool = selectVerifiedYoutubeMatches(
        ytCandidatePool,
        topTarget.title,
        topTarget.artist,
        topDur,
        2
      );
      if (verifiedFromPool) {
        ranked[0] = {
          ...topTarget,
          youtubeId: verifiedFromPool.videoId,
          youtubeTitle: verifiedFromPool.title,
          youtubeDurationSeconds: verifiedFromPool.durationSeconds || undefined,
        };
      } else if (
        finalYtMatch &&
        finalYtMatch.verified &&
        doesYoutubeTitleMatchTrack(finalYtMatch.title, '', topTarget, finalYtMatch.durationSeconds)
      ) {
        ranked[0] = {
          ...topTarget,
          youtubeId: finalYtMatch.videoId,
          youtubeTitle: finalYtMatch.title,
          youtubeDurationSeconds: finalYtMatch.durationSeconds || undefined,
        };
      }
    }

    const payload = { tracks: ranked, youtubeMatch: finalYtMatch, correctedQuery };
    setCachedApi(cacheKey, payload, 8 * 60_000);
    res.json(payload);
  } catch (error: any) {
    console.error('Global Search Error:', error);
    res.status(500).json({ error: error.message || 'Search failed' });
  }
});

// Resolve verified YouTube full-track stream videoId for Video Mode on demand
app.get('/api/music/youtube', async (req, res) => {
  try {
    const rawQ = String(req.query.q || '').trim();
    const title = String(req.query.title || '').trim();
    const artist = String(req.query.artist || '').trim();
    const durationSeconds = Number(req.query.duration || 0);
    const cleaned = title ? cleanLyricsQuery(title, artist) : { title: rawQ, artist: '' };
    const query = [cleaned.artist, cleaned.title].filter(Boolean).join(' ').trim() || rawQ;

    if (!query) {
      return res.status(400).json({ error: 'Missing query parameter q' });
    }

    const cacheKey = `yt:v2:${title.toLowerCase()}:${artist.toLowerCase()}:${Math.round(
      durationSeconds / 15
    )}:${query.toLowerCase()}`;
    const cached = getCachedApi<any>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const ytMatch = await scrapeYouTubeVideoId(query, {
      title: title || rawQ,
      artist,
      durationSeconds,
    });
    if (!ytMatch) {
      return res.status(404).json({ error: 'No verified YouTube stream matched this track and artist' });
    }
    setCachedApi(cacheKey, ytMatch, 15 * 60_000);
    res.json(ytMatch);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'YouTube resolver failed' });
  }
});

// Infinite Smart Radio / Mood Capsule Station Builder
app.get('/api/music/radio', async (req, res) => {
  try {
    const seed = String(req.query.q || '').trim();
    const excludeRaw = String(req.query.exclude || '').trim();
    const excludeSet = new Set(excludeRaw ? excludeRaw.split(',').map((s) => s.trim()) : []);
    const q = seed || 'Global Top Acoustic Midnight Flow';
    const cacheKey = `radio:${q.toLowerCase()}`;
    let pool = getCachedApi<Track[]>(cacheKey);

    if (!pool) {
      const [saavnHits, scHits, itunesHits] = await Promise.all([
        searchJioSaavn(q, 8),
        searchSoundCloud(q, 6),
        searchItunes(q, 6),
      ]);
      pool = rankSearchResults(deduplicateTracks([...saavnHits, ...scHits, ...itunesHits]), q);
      setCachedApi(cacheKey, pool, 10 * 60_000);
    }

    const filtered = pool.filter((t) => !excludeSet.has(t.id)).slice(0, 12);
    res.json({ tracks: filtered.length > 0 ? filtered : pool.slice(0, 10) });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Radio station unavailable', tracks: [] });
  }
});

// =========================================================================
// Shared Persistent Community Hype Leaderboard + Live Chart Signal Engine
// =========================================================================
const HYPE_STORE_DIR = path.join(process.cwd(), '.runtime');
const HYPE_STORE_FILE = path.join(HYPE_STORE_DIR, 'hype-leaderboard.json');

interface HypeStoreDiskShape {
  updatedAt: number;
  totalSignals: number;
  entries: HypeLeaderboardEntry[];
  activityFeed?: HypeActivityEvent[];
  previousRanks?: Record<string, number>;
}

const hypeStoreMap = new Map<string, HypeLeaderboardEntry>();
let hypeStoreTotalSignals = 0;
let hypeStoreUpdatedAt = Date.now();
let hypeLastLiveSeedAt = 0;
let hypeDiskWriteTimer: ReturnType<typeof setTimeout> | null = null;
let hypeInitPromise: Promise<void> | null = null;
let hypePreviousRanks: Record<string, number> = {};
let hypeActivityFeed: HypeActivityEvent[] = [];
const hypeSseClients = new Set<express.Response>();

function sanitizeShortText(raw: unknown, maxLen: number, fallback: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function sanitizeHttpUrl(raw: unknown, maxLen = 700): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/api/') || s.startsWith('/src/assets/')) return s.slice(0, maxLen);
  if (/^https?:\/\//i.test(s)) return s.slice(0, maxLen);
  return '';
}

function sanitizeIncomingTrack(raw: any): Track | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = sanitizeShortText(raw.id, 120, '');
  const title = sanitizeShortText(raw.title, 180, '');
  const artist = sanitizeShortText(raw.artist, 140, '');
  if (!id || !title || !artist) return null;
  if (id.startsWith('local-')) return null;

  const allowedSources = new Set(['audius', 'itunes', 'deezer', 'youtube', 'jiosaavn', 'soundcloud', 'studio']);
  const source = allowedSources.has(String(raw.source || ''))
    ? (String(raw.source) as Track['source'])
    : 'deezer';

  const durSec = Math.min(7200, Math.max(0, Math.round(Number(raw.durationSeconds || 0)) || 0));
  const yearNum = Math.min(2030, Math.max(1950, Math.round(Number(raw.year || 2026)) || 2026));

  return {
    id,
    title,
    artist,
    album: sanitizeShortText(raw.album, 160, 'Global Release'),
    genre: sanitizeShortText(raw.genre, 80, 'Global Streaming'),
    duration: sanitizeShortText(raw.duration, 20, durSec > 0 ? formatDuration(durSec) : '3:15'),
    durationSeconds: durSec || 195,
    coverUrl: sanitizeHttpUrl(raw.coverUrl, 600),
    audioUrl: sanitizeHttpUrl(raw.audioUrl, 800),
    videoUrl: sanitizeHttpUrl(raw.videoUrl, 800) || undefined,
    youtubeId: raw.youtubeId ? sanitizeShortText(raw.youtubeId, 32, '') : undefined,
    source,
    isFullTrack: Boolean(raw.isFullTrack),
    lyrics: '',
    hypeCount: Math.min(500_000, Math.max(0, Math.round(Number(raw.hypeCount || 0)) || 0)),
    likesCount: Math.min(500_000, Math.max(0, Math.round(Number(raw.likesCount || 0)) || 0)),
    year: yearNum,
    isLiked: Boolean(raw.isLiked),
    isCreatorUpload: raw.isCreatorUpload ? true : undefined,
    uploadedByName: raw.uploadedByName ? sanitizeShortText(raw.uploadedByName, 80, '') : undefined,
    uploadedByAvatar: sanitizeHttpUrl(raw.uploadedByAvatar, 500) || undefined,
  };
}

function scheduleHypeStoreFlush(): void {
  if (hypeDiskWriteTimer) clearTimeout(hypeDiskWriteTimer);
  hypeDiskWriteTimer = setTimeout(() => {
    try {
      fs.mkdirSync(HYPE_STORE_DIR, { recursive: true });
      const payload: HypeStoreDiskShape = {
        updatedAt: hypeStoreUpdatedAt,
        totalSignals: hypeStoreTotalSignals,
        entries: Array.from(hypeStoreMap.values()).slice(0, 120),
        activityFeed: hypeActivityFeed.slice(0, 15),
        previousRanks: hypePreviousRanks,
      };
      const tmpPath = `${HYPE_STORE_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmpPath, HYPE_STORE_FILE);
    } catch (err) {
      console.error('Failed to persist hype leaderboard:', err);
    }
  }, 350);
}

function loadHypeStoreFromDisk(): void {
  try {
    if (!fs.existsSync(HYPE_STORE_FILE)) return;
    const raw = fs.readFileSync(HYPE_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<HypeStoreDiskShape>;
    if (Array.isArray(parsed?.entries)) {
      for (const item of parsed.entries) {
        if (!item?.id || !item?.track?.title) continue;
        const score = computeLiveHypeScore(item);
        hypeStoreMap.set(item.id, { ...item, liveScore: score });
      }
    }
    if (typeof parsed?.totalSignals === 'number' && parsed.totalSignals >= 0) {
      hypeStoreTotalSignals = parsed.totalSignals;
    }
    if (typeof parsed?.updatedAt === 'number' && parsed.updatedAt > 0) {
      hypeStoreUpdatedAt = parsed.updatedAt;
    }
    if (Array.isArray(parsed?.activityFeed)) {
      hypeActivityFeed = parsed.activityFeed.slice(0, 15);
    }
    if (parsed?.previousRanks && typeof parsed.previousRanks === 'object') {
      hypePreviousRanks = parsed.previousRanks;
    }
  } catch {
    // start clean if corrupted
  }
}

loadHypeStoreFromDisk();

async function fetchAudiusTrending(limit = 16): Promise<Track[]> {
  try {
    const url = `https://discoveryprovider.audius.co/v1/tracks/trending?app_name=ZUNELORA&limit=${limit}`;
    const res = await fetchWithTimeout(url, 6000);
    if (!res.ok) return [];
    const data = await res.json();
    const results = Array.isArray(data?.data) ? data.data : [];
    return results
      .filter((r: any) => r.id && r.title)
      .map((r: any, idx: number) => {
        const durSec = Number(r.duration || 200);
        const favs = Number(r.favorite_count || 120);
        const plays = Number(r.play_count || 1000);
        return {
          id: `audius-${r.id}`,
          title: String(r.title),
          artist: String(r.user?.name || r.user?.handle || 'Independent Artist'),
          album: r.genre ? `${r.genre} Trending` : 'Audius Live Trending',
          genre: String(r.genre || 'Trending'),
          duration: formatDuration(durSec),
          durationSeconds: durSec,
          coverUrl: r.artwork?.['480x480'] || r.artwork?.['150x150'] || '',
          audioUrl: `https://discoveryprovider.audius.co/v1/tracks/${r.id}/stream?app_name=ZUNELORA`,
          source: 'audius' as const,
          isFullTrack: true,
          lyrics: '',
          hypeCount: Math.max(350, Math.min(9800, favs + Math.round(plays / 20) + (limit - idx) * 65)),
          likesCount: Math.max(90, Math.min(4800, favs)),
          year: r.release_date ? new Date(r.release_date).getFullYear() : 2026,
          isLiked: false,
        };
      });
  } catch {
    return [];
  }
}

async function fetchDeezerGlobalChart(limit = 22): Promise<Track[]> {
  try {
    const chartRes = await fetchWithTimeout(`https://api.deezer.com/chart/0/tracks?limit=${limit}`, 6000);
    if (!chartRes.ok) return [];
    const data = await chartRes.json();
    const items = Array.isArray(data?.data) ? data.data : [];
    return items
      .filter((r: any) => r.preview && r.title)
      .map((r: any, idx: number) => ({
        id: `chart-deezer-${r.id}`,
        title: r.title_short || r.title,
        artist: r.artist?.name || 'Global Artist',
        album: r.album?.title || 'Global Top Chart',
        genre: 'Global Top 50',
        duration: formatDuration(Number(r.duration || 195)),
        durationSeconds: Number(r.duration || 195),
        coverUrl: r.album?.cover_big || r.album?.cover_medium || '',
        audioUrl: r.preview,
        source: 'deezer' as const,
        isFullTrack: false,
        lyrics: '',
        hypeCount: Math.max(600, 6500 - idx * 210),
        likesCount: Math.max(240, 3200 - idx * 105),
        year: 2026,
        isLiked: false,
      }));
  } catch {
    return [];
  }
}

async function fetchDeezerPlaylistTracks(playlistId: string, genreLabel: string, limit = 20): Promise<Track[]> {
  try {
    const res = await fetchWithTimeout(`https://api.deezer.com/playlist/${playlistId}/tracks?limit=${limit}`, 6000);
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.data) ? data.data : [];
    return items
      .filter((r: any) => r.preview && r.title)
      .map((r: any, idx: number) => ({
        id: `dzpl-${r.id}`,
        title: r.title_short || r.title,
        artist: r.artist?.name || 'Chart Artist',
        album: r.album?.title || genreLabel,
        genre: genreLabel,
        duration: formatDuration(Number(r.duration || 190)),
        durationSeconds: Number(r.duration || 190),
        coverUrl: r.album?.cover_big || r.album?.cover_medium || '',
        audioUrl: r.preview,
        source: 'deezer' as const,
        isFullTrack: false,
        lyrics: '',
        hypeCount: Math.max(480, 5600 - idx * 190),
        likesCount: Math.max(190, 2700 - idx * 90),
        year: 2026,
        isLiked: false,
      }));
  } catch {
    return [];
  }
}

async function fetchItunesCountryChart(countryCode: string, genreFallback: string, limit = 20): Promise<Track[]> {
  try {
    const res = await fetchWithTimeout(
      `https://itunes.apple.com/${encodeURIComponent(countryCode)}/rss/topsongs/limit=${limit}/json`,
      6000
    );
    if (!res.ok) return [];
    const data = await res.json();
    const entries = Array.isArray(data?.feed?.entry) ? data.feed.entry : [];
    const tracks: Track[] = [];
    for (let idx = 0; idx < entries.length; idx++) {
      const e = entries[idx];
      const title = String(e?.['im:name']?.label || '').trim();
      const artist = String(e?.['im:artist']?.label || '').trim();
      const rawId = String(e?.id?.attributes?.['im:id'] || `${countryCode}-${idx}`).trim();
      const links = Array.isArray(e?.link) ? e.link : [];
      const audioLink = links.find((l: any) => String(l?.attributes?.type || '').includes('audio'))?.attributes?.href;
      if (!title || !artist || !audioLink) continue;

      const imgs = Array.isArray(e?.['im:image']) ? e['im:image'] : [];
      const rawArt = String(imgs[imgs.length - 1]?.label || imgs[0]?.label || '');
      const hiResArt = rawArt ? rawArt.replace(/\d+x\d+bb/, '600x600bb') : '';
      const rawDurMs = Number(links.find((l: any) => l?.['im:duration']?.label)?.['im:duration']?.label || 195000);
      const durSec = Math.max(30, Math.round(rawDurMs / 1000));
      const releaseDate = String(e?.['im:releaseDate']?.label || '');
      const year = releaseDate ? new Date(releaseDate).getFullYear() : 2026;

      tracks.push({
        id: `itunes-chart-${countryCode}-${rawId}`,
        title,
        artist,
        album: String(e?.['im:collection']?.['im:name']?.label || `${countryCode.toUpperCase()} Top Chart`),
        genre: String(e?.category?.attributes?.label || genreFallback),
        duration: formatDuration(durSec),
        durationSeconds: durSec,
        coverUrl: hiResArt,
        audioUrl: String(audioLink),
        source: 'itunes',
        isFullTrack: false,
        lyrics: '',
        hypeCount: Math.max(450, 5800 - idx * 200),
        likesCount: Math.max(180, 2900 - idx * 95),
        year: Number.isFinite(year) ? year : 2026,
        isLiked: false,
      });
    }
    return tracks;
  } catch {
    return [];
  }
}

async function fetchJioSaavnLiveChartPlaylist(limit = 16): Promise<Track[]> {
  try {
    const launchRes = await fetchWithTimeout(
      'https://www.jiosaavn.com/api.php?__call=webapi.getLaunchData&api_version=4&_format=json&_marker=0&ctx=web6dot0',
      5500
    );
    let playlistId = '1134548194';
    if (launchRes.ok) {
      const launchData = await launchRes.json();
      const firstChart = Array.isArray(launchData?.charts) ? launchData.charts[0] : null;
      if (firstChart?.id) playlistId = String(firstChart.id);
    }

    const plRes = await fetchWithTimeout(
      `https://www.jiosaavn.com/api.php?__call=playlist.getDetails&listid=${encodeURIComponent(
        playlistId
      )}&api_version=4&_format=json&_marker=0&ctx=web6dot0`,
      6000
    );
    if (!plRes.ok) return [];
    const plData = await plRes.json();
    const list = Array.isArray(plData?.list) ? plData.list.slice(0, limit) : [];

    const resolved = await Promise.all(
      list.map(async (r: any, idx: number) => {
        const encUrl = r?.more_info?.encrypted_media_url || r?.encrypted_media_url;
        if (!encUrl || !r?.title) return null;
        const durSec = Number(r?.more_info?.duration || r?.duration || 210);
        if (durSec < 45) return null;
        const streamUrl = await resolveSaavnStreamUrl(encUrl);
        if (!streamUrl) return null;
        const art = typeof r.image === 'string' ? r.image.replace('150x150', '500x500') : '';
        const primaryArtists =
          r?.more_info?.artistMap?.primary_artists?.map((a: any) => a.name).filter(Boolean).join(', ') ||
          r?.subtitle ||
          'Chart Artist';
        return {
          id: `saavn-${r.id}`,
          title: decodeHtmlEntities(String(r.title)),
          artist: decodeHtmlEntities(String(primaryArtists)),
          album: decodeHtmlEntities(String(r?.more_info?.album || plData?.title || 'India Superhits Top 50')),
          genre: String(r.language || 'Hindi').replace(/^[a-z]/, (c) => c.toUpperCase()),
          duration: formatDuration(durSec),
          durationSeconds: durSec,
          coverUrl: art,
          audioUrl: streamUrl,
          source: 'jiosaavn' as const,
          isFullTrack: true,
          lyrics: '',
          hypeCount: Math.max(700, 6200 - idx * 210),
          likesCount: Math.max(250, 3100 - idx * 105),
          year: Number(r?.more_info?.year || 2026),
          isLiked: false,
        } as Track;
      })
    );
    return resolved.filter((t): t is Track => t !== null);
  } catch {
    return [];
  }
}

function buildHypeSnapshotPayload(updateRankMemory = false): {
  tracks: Track[];
  entries: HypeLeaderboardRowMeta[];
  updatedAt: number;
  totalSignals: number;
  activityFeed: HypeActivityEvent[];
} {
  const ranked = mergeHypeLeaderboardEntries(Array.from(hypeStoreMap.values())).slice(0, 30);
  const orderedIds = ranked.map((e) => e.id);
  const deltas = computeRankDeltas(hypePreviousRanks, orderedIds);

  if (updateRankMemory && orderedIds.length > 0) {
    const nextRanks: Record<string, number> = { ...hypePreviousRanks };
    orderedIds.forEach((id, idx) => {
      nextRanks[id] = idx + 1;
    });
    hypePreviousRanks = nextRanks;
  }

  const tracks: Track[] = ranked.map((e) => ({
    ...e.track,
    hypeCount: e.hypeCount,
    likesCount: e.likesCount,
  }));

  const entries: HypeLeaderboardRowMeta[] = ranked.map((e, idx) => ({
    rank: idx + 1,
    id: e.id,
    playsCount: e.playsCount,
    likesCount: e.likesCount,
    hypeCount: e.hypeCount,
    liveScore: e.liveScore,
    lastActivityAt: e.lastActivityAt,
    rankDelta: deltas[e.id]?.rankDelta ?? 0,
    isNew: Boolean(deltas[e.id]?.isNew),
  }));

  return {
    tracks,
    entries,
    updatedAt: hypeStoreUpdatedAt,
    totalSignals: hypeStoreTotalSignals,
    activityFeed: hypeActivityFeed.slice(0, 12),
  };
}

function broadcastHypeSnapshot(updateRankMemory = false): ReturnType<typeof buildHypeSnapshotPayload> {
  const snapshot = buildHypeSnapshotPayload(updateRankMemory);
  if (hypeSseClients.size === 0) return snapshot;
  const serialized = `event: hype\ndata: ${JSON.stringify(snapshot)}\n\n`;
  for (const client of hypeSseClients) {
    try {
      client.write(serialized);
    } catch {
      hypeSseClients.delete(client);
    }
  }
  return snapshot;
}

function overlayHypeSignalsOnTracks(list: Track[]): Track[] {
  const entries = Array.from(hypeStoreMap.values()).map((e) => ({
    id: e.id,
    title: e.track.title,
    artist: e.track.artist,
    hypeCount: e.hypeCount,
    likesCount: e.likesCount,
  }));
  return applyLiveSignalCountsToTracks(list, entries);
}

async function seedHypeStoreFromLiveCharts(force = false): Promise<void> {
  const now = Date.now();
  if (!force && hypeStoreMap.size >= 12 && now - hypeLastLiveSeedAt < 10 * 60_000) {
    return;
  }
  if (hypeInitPromise) {
    return hypeInitPromise;
  }
  hypeInitPromise = (async () => {
    try {
      const [dzTracks, audiusTracks, saavnTracks] = await Promise.all([
        fetchDeezerGlobalChart(15),
        fetchAudiusTrending(10),
        fetchJioSaavnLiveChartPlaylist(8),
      ]);
      const combined = deduplicateTracks([...saavnTracks, ...dzTracks, ...audiusTracks]).slice(0, 26);
      combined.forEach((t, idx) => {
        const existing = hypeStoreMap.get(t.id);
        const seededMomentum = Math.max(120, Math.round(t.hypeCount * 0.6) + (26 - idx) * 28);
        if (!existing) {
          const entry: HypeLeaderboardEntry = {
            id: t.id,
            track: t,
            playsCount: Math.max(8, 36 - idx),
            likesCount: Math.max(5, Math.round(t.likesCount / 55)),
            hypeCount: t.hypeCount,
            baseMomentum: seededMomentum,
            liveScore: 0,
            lastActivityAt: now - idx * 35_000,
          };
          entry.liveScore = computeLiveHypeScore(entry);
          hypeStoreMap.set(t.id, entry);
        } else {
          // Gently keep live track metadata & refresh expired signed preview URLs without erasing listener signals
          existing.baseMomentum = Math.max(existing.baseMomentum, seededMomentum);
          if (t.coverUrl && !existing.track.coverUrl) existing.track.coverUrl = t.coverUrl;
          if (t.audioUrl && (!existing.track.audioUrl || isExpiredSignedPreviewUrl(existing.track.audioUrl, now))) {
            existing.track.audioUrl = t.audioUrl;
          }
          existing.liveScore = computeLiveHypeScore(existing);
        }
      });
      hypeLastLiveSeedAt = Date.now();
      hypeStoreUpdatedAt = Date.now();
      scheduleHypeStoreFlush();
      if (force) {
        broadcastHypeSnapshot(true);
      }
    } finally {
      hypeInitPromise = null;
    }
  })();
  return hypeInitPromise;
}

// Warm up live hype leaderboard on boot so first load is instant
seedHypeStoreFromLiveCharts(false).catch(() => {});

// Real-time Server-Sent Events stream for instant community leaderboard updates
app.get('/api/music/hype-stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  hypeSseClients.add(res);
  try {
    await seedHypeStoreFromLiveCharts(false);
    const snapshot = buildHypeSnapshotPayload(false);
    res.write(`event: hype\ndata: ${JSON.stringify(snapshot)}\n\n`);
  } catch {
    // client can wait for next broadcast or reconnect
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      hypeSseClients.delete(res);
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    hypeSseClients.delete(res);
  });
});

// Record live listener signal (play, like, unlike, hype) into shared server leaderboard
app.post('/api/music/signal', async (req, res) => {
  try {
    await seedHypeStoreFromLiveCharts(false);
    const action = String(req.body?.action || '').trim();
    if (!['play', 'like', 'unlike', 'hype'].includes(action)) {
      return res.status(400).json({ error: 'Invalid signal action' });
    }
    if (action === 'hype') {
      const flags = await getEffectiveRuntimeFlags();
      if (!flags.allowHypeSignals) {
        return res.status(403).json({ error: 'Hype signals are currently paused by platform admin.' });
      }
    }
    const cleanTrack = sanitizeIncomingTrack(req.body?.track);
    if (!cleanTrack) {
      return res.status(400).json({ error: 'Valid track payload is required' });
    }

    let entry = hypeStoreMap.get(cleanTrack.id);
    if (!entry) {
      // Match same normalized title+artist key so previews & full streams accumulate unified momentum
      const targetKey = normalizeLeaderboardKey(cleanTrack.title, cleanTrack.artist);
      for (const existing of hypeStoreMap.values()) {
        if (normalizeLeaderboardKey(existing.track.title, existing.track.artist) === targetKey) {
          entry = existing;
          break;
        }
      }
    }

    const now = Date.now();
    if (!entry) {
      // Normalize new unseeded track baseline to match seeded leaderboard scale fairly
      const normalizedSeedLikes = Math.min(40, Math.max(0, Math.round((cleanTrack.likesCount || 0) / 55)));
      const normalizedSeedHype = Math.min(2400, Math.max(120, Math.round(cleanTrack.hypeCount || 180)));
      entry = {
        id: cleanTrack.id,
        track: cleanTrack,
        playsCount: 0,
        likesCount: normalizedSeedLikes,
        hypeCount: normalizedSeedHype,
        baseMomentum: Math.max(120, Math.round(normalizedSeedHype * 0.55)),
        liveScore: 0,
        lastActivityAt: now,
      };
    }

    if (cleanTrack.isFullTrack && !entry.track.isFullTrack) {
      entry.track = {
        ...cleanTrack,
        hypeCount: entry.hypeCount,
        likesCount: entry.likesCount,
      };
    }

    if (action === 'play') {
      entry.playsCount += 1;
      entry.hypeCount += 1;
    } else if (action === 'like') {
      entry.likesCount += 1;
      entry.hypeCount += 2;
    } else if (action === 'unlike') {
      entry.likesCount = Math.max(0, entry.likesCount - 1);
      entry.hypeCount = Math.max(0, entry.hypeCount - 1);
    } else if (action === 'hype') {
      entry.hypeCount += 1;
    }

    entry.lastActivityAt = now;
    entry.liveScore = computeLiveHypeScore(entry);
    entry.track = {
      ...entry.track,
      hypeCount: entry.hypeCount,
      likesCount: entry.likesCount,
    };

    hypeStoreMap.set(entry.id, entry);
    hypeStoreTotalSignals += 1;
    hypeStoreUpdatedAt = now;

    // Pre-compute rank for activity feed before updating previousRanks
    const preRanked = mergeHypeLeaderboardEntries(Array.from(hypeStoreMap.values()));
    const rankIndex = preRanked.findIndex((x) => x.id === entry!.id);
    const liveRank = rankIndex >= 0 ? rankIndex + 1 : preRanked.length;

    if (action === 'play' || action === 'like' || action === 'hype') {
      const event: HypeActivityEvent = {
        id: `act-${now}-${Math.random().toString(36).slice(2, 6)}`,
        trackId: entry.id,
        title: entry.track.title,
        artist: entry.track.artist,
        action,
        rank: liveRank,
        at: now,
      };
      hypeActivityFeed = [event, ...hypeActivityFeed].slice(0, 15);
    }

    const snapshot = broadcastHypeSnapshot(true);
    scheduleHypeStoreFlush();

    res.json({
      ok: true,
      id: entry.id,
      playsCount: entry.playsCount,
      likesCount: entry.likesCount,
      hypeCount: entry.hypeCount,
      liveScore: entry.liveScore,
      rank: liveRank,
      updatedAt: snapshot.updatedAt,
      totalSignals: snapshot.totalSignals,
      activityFeed: snapshot.activityFeed,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Signal update failed' });
  }
});

// Live shared community hype leaderboard
app.get('/api/music/hype-leaderboard', async (req, res) => {
  try {
    const refreshLive = String(req.query.refresh || '') === '1';
    await seedHypeStoreFromLiveCharts(refreshLive);
    res.json(buildHypeSnapshotPayload(false));
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load live hype leaderboard', tracks: [] });
  }
});

// Live global & country charts powered by real streaming chart APIs
app.get('/api/music/charts', async (req, res) => {
  try {
    const country = String(req.query.country || 'global').toLowerCase();
    const forceRefresh = String(req.query.refresh || '') === '1';
    const cacheKey = `charts-v2:${country}`;

    if (!forceRefresh) {
      const cached = getCachedApi<{ tracks: Track[]; updatedAt: number; sourceLabel: string; country: string }>(cacheKey);
      if (cached && cached.tracks.length > 0) {
        return res.json({
          ...cached,
          tracks: overlayHypeSignalsOnTracks(cached.tracks),
        });
      }
    }

    let rawTracks: Track[] = [];
    let sourceLabel = 'Live Global Streaming Charts';

    if (country === 'global') {
      const [dzGlobal, audiusTrending, usApple] = await Promise.all([
        fetchDeezerGlobalChart(20),
        fetchAudiusTrending(10),
        fetchItunesCountryChart('us', 'Pop', 10),
      ]);
      rawTracks = deduplicateTracks([...dzGlobal, ...audiusTrending, ...usApple]).slice(0, 25);
      sourceLabel = 'Deezer Global Chart · Audius Trending · Apple Top Songs';
    } else if (country === 'in') {
      const [saavnChart, inApple] = await Promise.all([
        fetchJioSaavnLiveChartPlaylist(18),
        fetchItunesCountryChart('in', 'Bollywood & Indian Pop', 16),
      ]);
      rawTracks = deduplicateTracks([...saavnChart, ...inApple]).slice(0, 25);
      sourceLabel = 'JioSaavn Superhits Top 50 · Apple Music India';
    } else if (country === 'us') {
      const [usApple, dzSearch] = await Promise.all([
        fetchItunesCountryChart('us', 'US Pop & Hip-Hop', 22),
        searchDeezer('US Top Pop 2026', 8),
      ]);
      rawTracks = deduplicateTracks([...usApple, ...dzSearch]).slice(0, 25);
      sourceLabel = 'Apple Music US Top Songs Live Feed';
    } else if (country === 'gb') {
      const [gbApple, dzSearch] = await Promise.all([
        fetchItunesCountryChart('gb', 'UK Chart', 22),
        searchDeezer('UK Top 40 Hits', 8),
      ]);
      rawTracks = deduplicateTracks([...gbApple, ...dzSearch]).slice(0, 25);
      sourceLabel = 'Apple Music UK Top Songs Live Feed';
    } else if (country === 'kr') {
      const [krDeezer, krYt, krItunes] = await Promise.all([
        fetchDeezerPlaylistTracks('15927738583', 'K-Pop', 20),
        searchYouTubeTracks('K-Pop chart hot hits 2026', 6),
        searchItunes('K-Pop BTS NewJeans aespa SEVENTEEN', 6),
      ]);
      rawTracks = deduplicateTracks([...krDeezer, ...krItunes, ...krYt]).slice(0, 25);
      sourceLabel = 'Deezer South Korea Top 50 · YouTube K-Pop Live';
    } else if (country === 'bd') {
      const bdQueries = [
        'Coke Studio Bangla trending hits',
        'Bengali new songs 2026 Pritom Hasan Tahsan',
        'Bangla top romantic acoustic hits',
      ];
      const [saavnBd1, saavnBd2, ytBd, itunesBd] = await Promise.all([
        searchJioSaavn(bdQueries[0], 8),
        searchJioSaavn(bdQueries[1], 8),
        searchYouTubeTracks('Bangla trending song Coke Studio Bangla Pritom Hasan', 8),
        searchItunes('Coke Studio Bangla Tahsan Pritom Hasan', 6),
      ]);
      rawTracks = deduplicateTracks([...saavnBd1, ...saavnBd2, ...itunesBd, ...ytBd]).slice(0, 25);
      sourceLabel = 'JioSaavn Bengali Live · YouTube Bangla Trending';
    } else {
      const [dzGlobal, saavnTop] = await Promise.all([
        fetchDeezerGlobalChart(15),
        searchJioSaavn('Top Hits 2026', 8),
      ]);
      rawTracks = deduplicateTracks([...dzGlobal, ...saavnTop]).slice(0, 25);
      sourceLabel = 'Global Multi-Source Live Charts';
    }

    const updatedAt = Date.now();
    const payload = {
      country,
      sourceLabel,
      updatedAt,
      tracks: overlayHypeSignalsOnTracks(rawTracks),
    };
    if (rawTracks.length > 0) {
      setCachedApi(cacheKey, payload, 4 * 60_000);
    }
    res.json(payload);
  } catch (error: any) {
    console.error('Charts Error:', error);
    res.status(500).json({ error: error.message || 'Failed to load global charts' });
  }
});

function formatLrcTimestamp(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((safeMs % 1000) / 10);
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
}

async function fetchJioSaavnLyrics(rawTrackId: string, artist: string, title: string): Promise<string> {
  try {
    let saavnId = rawTrackId.startsWith('saavn-') ? rawTrackId.replace(/^saavn-/, '') : '';
    if (!saavnId) {
      const searchUrl = `https://www.jiosaavn.com/api.php?__call=search.getResults&_format=json&_marker=0&cc=in&includeMetaTags=1&q=${encodeURIComponent(
        `${artist} ${title}`
      )}`;
      const res = await fetchWithTimeout(searchUrl, 4000);
      if (res.ok) {
        const data = await res.json();
        const hit = Array.isArray(data?.results)
          ? data.results.find((r: any) => String(r?.has_lyrics) === 'true') || data.results[0]
          : null;
        if (hit?.id && String(hit.has_lyrics) === 'true') {
          saavnId = String(hit.id);
        }
      }
    }
    if (!saavnId) return '';
    const lyrUrl = `https://www.jiosaavn.com/api.php?__call=lyrics.getLyrics&lyrics_id=${encodeURIComponent(
      saavnId
    )}&_format=json&_marker=0&ctx=web6dot0`;
    const lyrRes = await fetchWithTimeout(lyrUrl, 4000);
    if (!lyrRes.ok) return '';
    const lyrData = await lyrRes.json();
    const rawLyrics = typeof lyrData?.lyrics === 'string' ? lyrData.lyrics : '';
    if (!rawLyrics) return '';
    return decodeHtmlEntities(rawLyrics.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[^>]+(>|$)/g, '')).trim();
  } catch {
    return '';
  }
}

async function fetchYouTubeCaptionLyrics(
  youtubeIdHint: string
): Promise<{ plain: string; synced: string }> {
  try {
    // Only read timed captions from the exact video currently playing — never substitute a random lyric video
    const videoId = youtubeIdHint.trim();
    if (!videoId) return { plain: '', synced: '' };

    const watchRes = await fetchWithTimeout(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, 4500);
    if (!watchRes.ok) return { plain: '', synced: '' };
    const html = await watchRes.text();
    const markerIdx = html.indexOf('"captionTracks":[');
    if (markerIdx === -1) return { plain: '', synced: '' };
    const arrStart = markerIdx + '"captionTracks":'.length;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let arrEnd = -1;
    for (let i = arrStart; i < html.length && i < arrStart + 40000; i++) {
      const ch = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '[') depth += 1;
        else if (ch === ']') {
          depth -= 1;
          if (depth === 0) {
            arrEnd = i + 1;
            break;
          }
        }
      }
    }
    if (arrEnd === -1) return { plain: '', synced: '' };

    const tracks = JSON.parse(html.slice(arrStart, arrEnd));
    if (!Array.isArray(tracks) || tracks.length === 0) return { plain: '', synced: '' };
    const chosen =
      tracks.find((t: any) => t?.kind !== 'asr' && /^bn|^en|^hi/i.test(String(t?.languageCode || ''))) ||
      tracks.find((t: any) => t?.kind !== 'asr') ||
      tracks[0];
    if (!chosen?.baseUrl) return { plain: '', synced: '' };

    const capUrl = new URL(String(chosen.baseUrl));
    capUrl.searchParams.set('fmt', 'json3');
    const capRes = await fetchWithTimeout(capUrl.toString(), 4000);
    if (!capRes.ok) return { plain: '', synced: '' };
    const capData = await capRes.json();
    const events = Array.isArray(capData?.events) ? capData.events : [];

    const lrcLines: string[] = [];
    const plainLines: string[] = [];
    for (const ev of events) {
      if (!Array.isArray(ev?.segs) || typeof ev?.tStartMs !== 'number') continue;
      const lineText = ev.segs
        .map((s: any) => String(s?.utf8 || ''))
        .join('')
        .replace(/\n+/g, ' ')
        .trim();
      if (!lineText || /^\[?(music|applause|laughter|♪)\]?$/i.test(lineText)) continue;
      lrcLines.push(`${formatLrcTimestamp(ev.tStartMs)} ${lineText}`);
      plainLines.push(lineText);
    }
    if (plainLines.length < 3) return { plain: '', synced: '' };
    return {
      synced: lrcLines.join('\n'),
      plain: plainLines.join('\n'),
    };
  } catch {
    return { plain: '', synced: '' };
  }
}

async function fetchWebGroundedLyrics(artist: string, title: string): Promise<string> {
  if (!ai) return '';
  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  const prompt =
    `Find and provide the complete, authentic lyrics for the song "${title}" by "${artist}". ` +
    `Use the original language of the song (for example Bengali, Hindi, English, Arabic, Korean, etc.). ` +
    `Format cleanly with line breaks separating verses and choruses. Do not include any preamble, apology, URL links, or commentary—only output the lyrics themselves. ` +
    `If this specific recording is purely instrumental with zero sung vocals anywhere, output: "Instrumental composition — listen and feel the melody, rhythm, and studio textures of ${title} by ${artist}."`;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          abortSignal: controller.signal,
          tools: [{ googleSearch: {} }],
        },
      });
      const text = (response.text ?? '').trim();
      if (text && text.length > 20) {
        return text;
      }
    } catch {
      // try next model cleanly
    } finally {
      clearTimeout(timer);
    }
  }
  return '';
}

// Guaranteed Multi-Layer Duration- & Mode-Aware Lyrics Engine
app.get('/api/music/lyrics', async (req, res) => {
  try {
    const rawArtist = String(req.query.artist || '').trim();
    const rawTitle = String(req.query.title || '').trim();
    const trackId = String(req.query.trackId || '').trim();
    const youtubeIdHint = String(req.query.youtubeId || '').trim();
    const rawDuration = Number(req.query.duration || 0);
    const targetDuration = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : 0;
    const rawYtDuration = Number(req.query.youtubeDuration || 0);
    const youtubeDuration = Number.isFinite(rawYtDuration) && rawYtDuration > 0 ? Math.round(rawYtDuration) : 0;
    const mode: 'audio' | 'video' = String(req.query.mode || 'audio').toLowerCase() === 'video' ? 'video' : 'audio';

    if (!rawArtist || !rawTitle) {
      return res.json({
        lyrics: '',
        syncedLyrics: '',
        lyricSource: 'none',
        lyricDurationSeconds: 0,
        durationMismatchSeconds: 0,
      });
    }

    const cleaned = cleanLyricsQuery(rawTitle, rawArtist);
    const coArtists = rawArtist
      .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
      .map((s) => s.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim())
      .filter((s) => s.length >= 2);
    const lrclibArtists = Array.from(
      new Set([cleaned.artist, ...coArtists].filter((a) => Boolean(a && a.trim())))
    ).slice(0, 3);
    const durBucket = targetDuration > 30 ? Math.round(targetDuration / 5) : 0;
    const cacheKey = `lyrics:v4:${rawArtist.toLowerCase()}::${cleaned.title.toLowerCase()}::${mode}::${
      mode === 'video' ? youtubeIdHint : ''
    }::${durBucket}`;
    const cached = getCachedApi<{
      lyrics: string;
      syncedLyrics: string;
      lyricSource: string;
      lyricDurationSeconds: number;
      durationMismatchSeconds: number;
    }>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    let plainLyrics = '';
    let syncedLyrics = '';
    let lyricSource: 'lrclib' | 'youtube' | 'jiosaavn' | 'ovh' | 'lyrist' | 'web' | 'none' = 'none';
    let lyricDurationSeconds = 0;

    // In Video Mode, prefer exact captions from the playing YouTube video first so MV intros stay in sync
    if (mode === 'video' && youtubeIdHint) {
      const ytCap = await fetchYouTubeCaptionLyrics(youtubeIdHint);
      if (ytCap.synced) {
        syncedLyrics = ytCap.synced;
        plainLyrics = ytCap.plain;
        lyricSource = 'youtube';
        lyricDurationSeconds = targetDuration || youtubeDuration;
      } else if (ytCap.plain && !plainLyrics) {
        plainLyrics = ytCap.plain;
      }
    }

    // Layer 1: LRCLIB synced Karaoke timestamps + plain lyrics (strictly duration- & co-artist-verified)
    if (!syncedLyrics) {
      try {
        for (const artistCandidate of lrclibArtists) {
          const getParams = new URLSearchParams({
            artist_name: artistCandidate,
            track_name: cleaned.title,
          });
          if (targetDuration > 30) {
            getParams.set('duration', String(targetDuration));
          }
          const lrcRes = await fetchWithTimeout(`https://lrclib.net/api/get?${getParams.toString()}`, 3500);
          if (lrcRes.ok) {
            const lrcData = await lrcRes.json();
            const verifiedDirect = pickBestLrclibMatch(
              [lrcData],
              cleaned.title,
              rawArtist,
              targetDuration,
              15
            );
            if (verifiedDirect) {
              syncedLyrics =
                typeof verifiedDirect.syncedLyrics === 'string' ? verifiedDirect.syncedLyrics.trim() : '';
              plainLyrics =
                (typeof verifiedDirect.plainLyrics === 'string' ? verifiedDirect.plainLyrics.trim() : '') ||
                plainLyrics;
              lyricDurationSeconds = Math.round(Number(verifiedDirect.duration || 0));
              if (syncedLyrics || plainLyrics) lyricSource = 'lrclib';
              if (syncedLyrics) break;
            }
          }
        }
        if (!syncedLyrics) {
          const queries = Array.from(
            new Set([
              ...lrclibArtists.map((a) => `${cleaned.title} ${a}`.trim()),
              cleaned.title,
            ])
          ).filter(Boolean);
          for (const q of queries) {
            const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
            const searchRes = await fetchWithTimeout(searchUrl, 3800);
            if (searchRes.ok) {
              const hits = await searchRes.json();
              const best = Array.isArray(hits)
                ? pickBestLrclibMatch(hits, cleaned.title, rawArtist, targetDuration, 15)
                : null;
              if (best) {
                syncedLyrics = typeof best.syncedLyrics === 'string' ? best.syncedLyrics.trim() : '';
                plainLyrics =
                  (typeof best.plainLyrics === 'string' ? best.plainLyrics.trim() : '') || plainLyrics;
                lyricDurationSeconds = Math.round(Number(best.duration || 0));
                if (syncedLyrics || plainLyrics) {
                  lyricSource = 'lrclib';
                  if (syncedLyrics) break;
                }
              }
            }
          }
        }
      } catch {
        // continue waterfall
      }
    }

    // Layer 2 & 3: Parallel JioSaavn Lyrics (huge for Bangla/Hindi), lyrics.ovh, & Lyrist (plain text only)
    if (!plainLyrics && !syncedLyrics) {
      const [saavnLyr, ovhLyr, lyristLyr] = await Promise.all([
        fetchJioSaavnLyrics(trackId, cleaned.artist, cleaned.title),
        fetchWithTimeout(
          `https://api.lyrics.ovh/v1/${encodeURIComponent(cleaned.artist)}/${encodeURIComponent(cleaned.title)}`,
          3500
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => (typeof d?.lyrics === 'string' ? d.lyrics.trim() : ''))
          .catch(() => ''),
        fetchWithTimeout(
          `https://lyrist.vercel.app/api/${encodeURIComponent(cleaned.title)}/${encodeURIComponent(cleaned.artist)}`,
          3500
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => (typeof d?.lyrics === 'string' ? d.lyrics.trim() : ''))
          .catch(() => ''),
      ]);
      if (saavnLyr) {
        plainLyrics = saavnLyr;
        lyricSource = 'jiosaavn';
      } else if (lyristLyr) {
        plainLyrics = lyristLyr;
        lyricSource = 'lyrist';
      } else if (ovhLyr) {
        plainLyrics = ovhLyr;
        lyricSource = 'ovh';
      }
    }

    // Layer 4: Exact YouTube TimedText Captions in Audio Mode ONLY when the video duration matches the audio
    if (
      !syncedLyrics &&
      mode === 'audio' &&
      youtubeIdHint &&
      youtubeDuration > 45 &&
      isTrackDurationCompatible(targetDuration, youtubeDuration, 12)
    ) {
      const ytCap = await fetchYouTubeCaptionLyrics(youtubeIdHint);
      if (ytCap.synced) {
        syncedLyrics = ytCap.synced;
        lyricSource = 'youtube';
        lyricDurationSeconds = youtubeDuration;
      }
      if (!plainLyrics && ytCap.plain) {
        plainLyrics = ytCap.plain;
      }
    }

    // Layer 5: Gemini Web-Grounded Real Lyrics Lookup (covers rare regional/Bangla/indie releases)
    if (!plainLyrics && !syncedLyrics) {
      const webText = await fetchWebGroundedLyrics(cleaned.artist, cleaned.title);
      if (webText) {
        plainLyrics = webText;
        lyricSource = 'web';
      }
    }

    const cleanPlain = (
      plainLyrics || syncedLyrics.replace(/\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]/g, '')
    ).trim();

    const durationMismatchSeconds =
      syncedLyrics && targetDuration > 45 && lyricDurationSeconds > 45
        ? Math.round(targetDuration - lyricDurationSeconds)
        : 0;

    const result = {
      lyrics:
        cleanPlain ||
        `${cleaned.title} — ${cleaned.artist}\n\n(No published lyric sheet was available for this instrumental/live recording — enjoy the studio sound, equalizer, and ambient mixer.)`,
      syncedLyrics,
      lyricSource,
      lyricDurationSeconds,
      durationMismatchSeconds,
    };

    if (cleanPlain || syncedLyrics) {
      setCachedApi(cacheKey, result, 30 * 60_000);
    }
    res.json(result);
  } catch {
    res.json({
      lyrics: '',
      syncedLyrics: '',
      lyricSource: 'none',
      lyricDurationSeconds: 0,
      durationMismatchSeconds: 0,
    });
  }
});

// Whole-Site Dynamic Translation Endpoint for Any World Language
app.post('/api/translate-batch', async (req, res) => {
  try {
    const { targetLangCode, targetLangName, texts } = req.body || {};
    if (!targetLangCode || !Array.isArray(texts) || texts.length === 0) {
      return res.json({ translations: [] });
    }
    const items = texts.slice(0, 60).map((t: any) => String(t ?? ''));
    if (!ai) {
      return res.status(400).json({
        error: 'Gemini API key is not configured for live website translation.',
        translations: items,
      });
    }

    const cacheKey = `i18n:${targetLangCode}:${items.join('|').slice(0, 220)}:${items.length}`;
    const cached = getCachedApi<string[]>(cacheKey);
    if (cached && cached.length === items.length) {
      return res.json({ translations: cached });
    }

    const numberedInput = items.map((t, i) => `${i}: ${JSON.stringify(t)}`).join('\n');
    const prompt =
      `Translate every UI text string below accurately and naturally into ${targetLangName || targetLangCode} (ISO code: ${targetLangCode}). ` +
      `Rules: Keep "ZUNELORA" unchanged, preserve numbers/symbols/emojis/timecodes (like "15m", "60Hz", "+3dB"), keep UI button labels concise, and return an array of strings with the EXACT SAME length (${items.length}) in exact matching order.\n\n` +
      numberedInput;

    const rawJson = await generateWithModelFallback(prompt, {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    });
    const parsed = JSON.parse(rawJson);
    const translations = Array.isArray(parsed)
      ? items.map((orig, i) => (typeof parsed[i] === 'string' && parsed[i].trim() ? parsed[i] : orig))
      : items;

    setCachedApi(cacheKey, translations, 60 * 60_000);
    res.json({ translations });
  } catch (error: any) {
    console.error('Translate Batch Error:', error);
    const fallback = Array.isArray(req.body?.texts) ? req.body.texts : [];
    res.json({ translations: fallback });
  }
});

// Live Lyrics Translator & Song Meaning Explainer
app.post('/api/music/translate-lyrics', async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const artist = String(req.body?.artist || '').trim();
    const rawLyrics = String(req.body?.lyrics || '').trim();
    const targetLangCode = String(req.body?.targetLangCode || 'bn').trim();
    const targetLangName = String(req.body?.targetLangName || 'Bengali').trim();

    if (!rawLyrics) {
      return res.status(400).json({ error: 'No lyrics provided to translate.' });
    }
    if (!ai) {
      return res.status(400).json({
        error: 'Gemini API key is not configured for live lyrics translation.',
      });
    }

    const lines = rawLyrics
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 90);

    const cacheKey = `lyrtr:v1:${targetLangCode}:${title.toLowerCase()}::${artist.toLowerCase()}:${lines.length}`;
    const cached = getCachedApi<{ summary: string; translatedLines: string[] }>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const numbered = lines.map((l, i) => `${i}: ${l}`).join('\n');
    const prompt =
      `You are a poetic music translator and lyric interpreter.\n` +
      `Song: "${title}" by "${artist}".\n` +
      `Target Language: ${targetLangName} (ISO: ${targetLangCode}).\n\n` +
      `1. Write a concise 1–2 sentence emotional meaning summary of this song in ${targetLangName}.\n` +
      `2. Translate EVERY numbered lyric line below faithfully and poetically into ${targetLangName}, returning an array of strings with the EXACT SAME length (${lines.length}) in exact order.\n\n` +
      numbered;

    const rawJson = await generateWithModelFallback(
      prompt,
      {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          translatedLines: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['summary', 'translatedLines'],
      },
      15000
    );

    const parsed = JSON.parse(rawJson);
    const summary = typeof parsed?.summary === 'string' ? parsed.summary.trim() : '';
    const translatedLines = Array.isArray(parsed?.translatedLines)
      ? lines.map((orig, i) =>
          typeof parsed.translatedLines[i] === 'string' && parsed.translatedLines[i].trim()
            ? parsed.translatedLines[i].trim()
            : orig
        )
      : lines;

    const payload = { summary, translatedLines };
    setCachedApi(cacheKey, payload, 60 * 60_000);
    res.json(payload);
  } catch (error: any) {
    console.error('Translate Lyrics Error:', error);
    res.status(500).json({
      error: parseGeminiErrorMessage(error?.message || 'Could not translate lyrics right now.'),
    });
  }
});

// Universal Multilingual Voice Search Transcription (Supports Bangla, English, Hindi, Arabic, K-Pop, etc.)
app.post('/api/music/voice-transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType, languageHint } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'No audio recording was received.' });
    }
    if (!ai) {
      return res.status(400).json({
        error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const rawBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    if (!rawBase64 || rawBase64.length < 100) {
      return res.status(400).json({ error: 'Audio clip was empty. Please speak clearly.' });
    }

    const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    const hintText =
      languageHint && languageHint !== 'auto'
        ? `Preferred language hint: ${languageHint}, though the speaker may mix languages or name global artists.`
        : 'The speaker may speak in Bengali (Bangla), English, Hindi, Urdu, Arabic, Korean, Japanese, Spanish, or mixed languages.';

    const promptText =
      `Transcribe the user's spoken music search query accurately into plain text. ` +
      `${hintText} ` +
      `Preserve exact song titles, lyrics lines, or artist names in their natural script or spelling. ` +
      `Return ONLY the transcribed query text with no quotes, no markdown, and no explanation. ` +
      `If only silence or background noise is audible with zero speech, return exactly SILENCE.`;

    const models = ['gemini-3.5-transcribe', 'gemini-4-hydrogen'];
    let transcript = '';
    let lastError: any = null;

    for (const model of models) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        const response = await ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: rawBase64,
                },
              },
              { text: promptText },
            ],
          },
          config: {
            abortSignal: controller.signal,
          },
        });
        transcript = (response.text ?? '').trim();
        if (transcript) break;
      } catch (err: any) {
        lastError = err;
      } finally {
        clearTimeout(timer);
      }
    }

    if (!transcript && lastError) {
      throw lastError;
    }

    const cleaned = transcript
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .replace(/\.+$/, '')
      .trim();

    if (!cleaned || /^SILENCE$/i.test(cleaned)) {
      return res.json({ text: '' });
    }

    res.json({ text: cleaned });
  } catch (error: any) {
    console.error('Voice Transcribe Error:', error);
    res.status(500).json({
      error: parseGeminiErrorMessage(error?.message || 'Could not transcribe voice recording.'),
    });
  }
});

// Gemini AI DJ Curator with full-length audio stream enrichment
app.post('/api/ai-dj', async (req, res) => {
  try {
    const { prompt, mood } = req.body;
    if (!ai) {
      return res.status(400).json({
        error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const rawText = await generateWithModelFallback(
      `You are ZUNELORA AI Music Curator. Recommend 6 real, well-known songs matching the user request: "${prompt}" and mood: "${mood}". Return real existing song titles and real artist names so our streaming engine can find and play them.`,
      {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            artist: { type: Type.STRING },
            genre: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ['title', 'artist', 'genre'],
        },
      }
    );

    const suggestions: Array<{ title: string; artist: string; genre: string }> = JSON.parse(rawText);

    const enriched = await Promise.all(
      suggestions.slice(0, 6).map(async (item, idx) => {
        const q = `${item.title} ${item.artist}`;
        const [saavnHits, scHits, itunesHits] = await Promise.all([
          searchJioSaavn(q, 5),
          searchSoundCloud(q, 4),
          searchItunes(q, 5),
        ]);
        const scoredPool = [...saavnHits, ...scHits, ...itunesHits]
          .map((t) => ({ track: t, score: scoreTrackMatch(t, item.title, item.artist) }))
          .sort((a, b) => b.score - a.score);
        let match = scoredPool.find((c) => c.score >= 0.75)?.track;
        if (!match) {
          const ytHits = await searchYouTubeTracks(q, 2);
          match = ytHits[0] || itunesHits[0];
        }
        if (match) {
          return {
            ...match,
            id: `ai-track-${Date.now()}-${idx}`,
            genre: item.genre || match.genre,
          };
        }
        return null;
      })
    );

    const playableTracks = enriched.filter((t): t is Track => t !== null);
    res.json({ tracks: playableTracks });
  } catch (error: any) {
    console.error('AI DJ Error:', error);
    res.status(500).json({ error: parseGeminiErrorMessage(error?.message || 'Failed to generate AI DJ playlist') });
  }
});

const ZUNELORA_HOUSE_ARTIST_ART: Record<string, string> = {
  'kaelen vey': '/src/assets/images/cover_midnight_vinyl_1796479487604.jpg',
  'nori & tape': '/src/assets/images/cover_lofi_rain_1796479488137.jpg',
  'maren solis': '/src/assets/images/cover_acoustic_gold_1796479488294.jpg',
};

function isValidArtistPortraitUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.startsWith('http')) return false;
  if (url.includes('/artist//') || url.includes('d41d8cd98f00b204e9800998ecf8427e')) return false;
  return true;
}

async function fetchArtistHdPortrait(rawName: string): Promise<{ name: string; portraitUrl: string }> {
  const cleanName = String(rawName || '')
    .split(/,|;|\bfeat\.?\b|\bft\.?\b/i)[0]
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .trim()
    .slice(0, 120);

  if (!cleanName || cleanName.length < 2 || /unknown artist|local device/i.test(cleanName)) {
    return { name: cleanName || 'Artist', portraitUrl: '' };
  }

  const lower = cleanName.toLowerCase();
  if (ZUNELORA_HOUSE_ARTIST_ART[lower]) {
    return { name: cleanName, portraitUrl: ZUNELORA_HOUSE_ARTIST_ART[lower] };
  }

  const cacheKey = `artist-portrait:${lower}`;
  const cached = getCachedApi<{ name: string; portraitUrl: string }>(cacheKey);
  if (cached) return cached;

  let portraitUrl = '';
  let resolvedName = cleanName;

  // 1. Primary: Deezer Artist Search API returns crisp 1000x1000 HD artist portraits (picture_xl)
  try {
    const res = await fetchWithTimeout(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanName)}&limit=6`,
      4500
    );
    if (res.ok) {
      const data = await res.json();
      const artists = Array.isArray(data?.data) ? data.data : [];
      const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0980-\u09FF]+/g, ' ').trim();
      const targetNorm = normalize(cleanName);

      interface ScoredArtistCandidate {
        name: string;
        url: string;
        score: number;
      }

      const scored: ScoredArtistCandidate[] = artists
        .map((a: any): ScoredArtistCandidate | null => {
          const candUrl = a.picture_xl || a.picture_big || a.picture_medium || '';
          if (!isValidArtistPortraitUrl(candUrl)) return null;
          const aName = String(a.name || '').trim();
          const aNorm = normalize(aName);
          if (!aNorm) return null;

          let score = 0;
          if (aNorm === targetNorm) score += 1000;
          else if (aNorm.startsWith(targetNorm) || targetNorm.startsWith(aNorm)) score += 450;
          else if (aNorm.includes(targetNorm) || targetNorm.includes(aNorm)) score += 260;

          if (/\b(tribute|karaoke|parody|cover|type beat|instrumental)\b/i.test(aName)) {
            score -= 900;
          }
          const fans = Math.max(10, Number(a.nb_fan || 10));
          score += Math.round(Math.log10(fans) * 45);
          return { name: aName, url: candUrl, score };
        })
        .filter((x: ScoredArtistCandidate | null): x is ScoredArtistCandidate => x !== null)
        .sort((a: ScoredArtistCandidate, b: ScoredArtistCandidate) => b.score - a.score);

      if (scored[0] && scored[0].score > 0) {
        portraitUrl = scored[0].url;
        resolvedName = scored[0].name;
      }
    }
  } catch {
    // ignore and try fallback
  }

  // 2. Fallback: clean official single/album art from iTunes if Deezer lacks a portrait photo
  if (!portraitUrl) {
    try {
      const itunesTracks = await searchItunes(cleanName, 6);
      const cleanTrack = itunesTracks.find((t) => isCleanOfficialArtistTrack(t, cleanName) && t.coverUrl);
      if (cleanTrack?.coverUrl) {
        portraitUrl = cleanTrack.coverUrl;
      }
    } catch {
      // ignore
    }
  }

  const result = { name: resolvedName, portraitUrl };
  setCachedApi(cacheKey, result, portraitUrl ? 12 * 3600_000 : 15 * 60_000);
  return result;
}

// Single Artist HD Portrait (+ optional clean official catalog tracks for Hero Spotlight)
app.get('/api/music/artist-portrait', async (req, res) => {
  try {
    const name = String(req.query.name || '').trim().slice(0, 120);
    const withTracks = String(req.query.withTracks || '') === '1';
    if (!name || name.length < 2) {
      return res.json({ name: '', portraitUrl: '', topTracks: [] });
    }

    const portraitPromise = fetchArtistHdPortrait(name);
    const tracksPromise = withTracks
      ? (async (): Promise<Track[]> => {
          const trackCacheKey = `artist-clean-tracks:${name.toLowerCase()}`;
          const hit = getCachedApi<Track[]>(trackCacheKey);
          if (hit) return hit;

          const [saavn, deezer, itunes] = await Promise.all([
            searchJioSaavn(name, 8),
            searchDeezer(name, 8),
            searchItunes(name, 8),
          ]);
          const merged = deduplicateTracks([...saavn, ...deezer, ...itunes]);
          const clean = merged.filter((t) => isCleanOfficialArtistTrack(t, name)).slice(0, 12);
          setCachedApi(trackCacheKey, clean, 10 * 60_000);
          return clean;
        })()
      : Promise.resolve<Track[]>([]);

    const [portrait, topTracks] = await Promise.all([portraitPromise, tracksPromise]);
    res.json({
      name: portrait.name,
      portraitUrl: portrait.portraitUrl,
      topTracks,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Artist portrait lookup failed', portraitUrl: '', topTracks: [] });
  }
});

// Batch Artist Portraits (resolves Voices You Follow & Creator Picker photos cleanly)
app.post('/api/music/artist-portraits', async (req, res) => {
  try {
    const rawNames = Array.isArray(req.body?.names) ? req.body.names : [];
    const uniqueNames: string[] = Array.from(
      new Set<string>(
        rawNames
          .map((n: unknown) => String(n || '').trim().slice(0, 120))
          .filter((n: string) => n.length >= 2)
      )
    ).slice(0, 30);

    const resolved = await Promise.all(
      uniqueNames.map(async (name: string) => {
        const result = await fetchArtistHdPortrait(name);
        return [name, result.portraitUrl] as const;
      })
    );

    const portraits: Record<string, string> = {};
    for (const [name, url] of resolved) {
      if (url) portraits[name] = url;
    }

    res.json({ portraits });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Batch artist portrait lookup failed', portraits: {} });
  }
});

// Live Creator / Artist Search Directory (for Sign Up & Taste Customization)
app.get('/api/music/creators', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q || q.length < 2) {
      return res.json({ creators: [] });
    }

    const [itunesRes, saavnTracks, scTracks] = await Promise.all([
      fetchWithTimeout(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicArtist&limit=6`,
        4500
      )
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .catch(() => ({ results: [] })),
      searchJioSaavn(q, 4),
      searchSoundCloud(q, 4),
    ]);

    const seen = new Set<string>();
    const creators: Array<{
      id: string;
      name: string;
      genre: string;
      region: string;
      tagline: string;
      avatarUrl?: string;
    }> = [];

    const pushCreator = (name: string, genre: string, region: string, tagline: string, avatarUrl?: string) => {
      const cleanName = name.trim();
      const key = cleanName.toLowerCase();
      if (!cleanName || seen.has(key)) return;
      seen.add(key);
      creators.push({
        id: `live-cr-${key.replace(/[^a-z0-9]+/g, '-')}`,
        name: cleanName,
        genre: genre || 'Global Music',
        region: region || 'Global',
        tagline,
        avatarUrl,
      });
    };

    const itunesArtists = Array.isArray(itunesRes?.results) ? itunesRes.results : [];
    for (const a of itunesArtists) {
      if (a.artistName) {
        pushCreator(
          String(a.artistName),
          String(a.primaryGenreName || 'Global Music'),
          'Global Catalog',
          'Verified streaming artist'
        );
      }
    }

    for (const t of [...saavnTracks, ...scTracks]) {
      const primary = t.artist.split(',')[0]?.trim() || t.artist;
      pushCreator(primary, t.genre || 'Streaming Artist', 'Global Stream', `Known for "${t.title}"`, t.coverUrl);
    }

    const sliced = creators.slice(0, 12);
    const enrichedCreators = await Promise.all(
      sliced.map(async (cr) => {
        const hd = await fetchArtistHdPortrait(cr.name);
        return {
          ...cr,
          avatarUrl: hd.portraitUrl || cr.avatarUrl,
        };
      })
    );

    res.json({ creators: enrichedCreators });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Creator search failed', creators: [] });
  }
});

// Personalized Home Feed Builder based on live taste, recent listening & time of day
app.get('/api/music/for-you', async (req, res) => {
  try {
    const rawQueries = String(req.query.queries || '').trim();
    const seed = Math.max(0, Number(req.query.seed || 0) || 0);
    const forceRefresh = String(req.query.refresh || '') === '1';

    const queryList = rawQueries
      ? rawQueries
          .split('||')
          .map((q) => q.trim())
          .filter(Boolean)
          .slice(0, 4)
      : ['Global Top Hits 2026', 'Coke Studio Bangla'];

    const cacheKey = `for-you:${queryList.join('||').toLowerCase()}:${seed % 4}`;
    if (!forceRefresh) {
      const cached = getCachedApi<{ tracks: Track[]; updatedAt: number }>(cacheKey);
      if (cached && cached.tracks.length > 0) {
        return res.json({
          ...cached,
          tracks: overlayHypeSignalsOnTracks(cached.tracks),
        });
      }
    }

    const [perQuery, audiusPulse] = await Promise.all([
      Promise.all(
        queryList.map(async (q) => {
          const [saavn, sc, itunes, deezer, audius] = await Promise.all([
            searchJioSaavn(q, 4),
            searchSoundCloud(q, 3),
            searchItunes(q, 3),
            searchDeezer(q, 3),
            searchAudius(q, 3),
          ]);
          return [...saavn, ...sc, ...audius, ...deezer, ...itunes];
        })
      ),
      seed % 2 === 1 ? fetchAudiusTrending(6) : fetchDeezerGlobalChart(6),
    ]);

    const pool = deduplicateTracks([...perQuery.flat(), ...audiusPulse]);
    // Gentle deterministic rotation for variety on continuous updates while keeping top picks prominent
    let finalTracks = pool.slice(0, 20);
    if (seed > 0 && finalTracks.length > 6) {
      const topPinned = finalTracks.slice(0, 3);
      const rotatable = finalTracks.slice(3);
      const shift = (seed * 2) % rotatable.length;
      finalTracks = [...topPinned, ...rotatable.slice(shift), ...rotatable.slice(0, shift)];
    }

    const updatedAt = Date.now();
    const resultTracks = overlayHypeSignalsOnTracks(finalTracks.slice(0, 18));
    setCachedApi(cacheKey, { tracks: resultTracks, updatedAt }, 3 * 60_000);
    res.json({ tracks: resultTracks, updatedAt });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to build personalized feed', tracks: [] });
  }
});

// =========================================================================
// Live Listening Party / Jam Sync Rooms (Share Link & Sync Friends Playback)
// =========================================================================
interface JamRoomEntry {
  code: string;
  hostName: string;
  track: Track | null;
  isPlaying: boolean;
  position: number;
  updatedAt: number;
  reactions: Array<{ id: string; emoji: string; user: string; at: number }>;
  queue: Track[];
  messages: Array<{ id: string; user: string; text: string; at: number }>;
}

const jamRooms = new Map<string, JamRoomEntry>();

function pruneExpiredJamRooms() {
  const cutoff = Date.now() - 4 * 3600_000;
  for (const [k, room] of jamRooms.entries()) {
    if (room.updatedAt < cutoff) jamRooms.delete(k);
  }
  while (jamRooms.size > 150) {
    const first = jamRooms.keys().next().value;
    if (first) jamRooms.delete(first);
    else break;
  }
}

app.post('/api/jam/create', (req, res) => {
  pruneExpiredJamRooms();
  const hostName = String(req.body?.hostName || 'Listener').trim().slice(0, 40) || 'Listener';
  const track = req.body?.track && typeof req.body.track === 'object' ? (req.body.track as Track) : null;
  const position = Math.max(0, Number(req.body?.position || 0));
  const isPlaying = Boolean(req.body?.isPlaying);
  const code = Math.random().toString(36).substring(2, 8).toUpperCase();

  const room: JamRoomEntry = {
    code,
    hostName,
    track,
    isPlaying,
    position,
    updatedAt: Date.now(),
    reactions: [],
    queue: [],
    messages: [],
  };
  jamRooms.set(code, room);
  res.json({ room });
});

app.get('/api/jam/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = jamRooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Jam room not found or expired.' });
  }
  res.json({ room });
});

app.post('/api/jam/:code/sync', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = jamRooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Jam room not found or expired.' });
  }
  if (req.body?.track && typeof req.body.track === 'object') {
    room.track = req.body.track as Track;
  }
  if (typeof req.body?.isPlaying === 'boolean') {
    room.isPlaying = req.body.isPlaying;
  }
  if (typeof req.body?.position === 'number' && Number.isFinite(req.body.position)) {
    room.position = Math.max(0, req.body.position);
  }
  room.updatedAt = Date.now();
  res.json({ room });
});

app.post('/api/jam/:code/react', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = jamRooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Jam room not found or expired.' });
  }
  const emoji = String(req.body?.emoji || '🔥').trim().slice(0, 8) || '🔥';
  const user = String(req.body?.user || 'Friend').trim().slice(0, 32) || 'Friend';
  room.reactions = [
    ...room.reactions.slice(-14),
    { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, emoji, user, at: Date.now() },
  ];
  room.updatedAt = Date.now();
  res.json({ room });
});

app.post('/api/jam/:code/queue', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = jamRooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Jam room not found or expired.' });
  }
  const action = String(req.body?.action || 'add').toLowerCase();
  const track = req.body?.track && typeof req.body.track === 'object' ? (req.body.track as Track) : null;
  const trackId = String(req.body?.trackId || track?.id || '').trim();

  if (action === 'remove' && trackId) {
    room.queue = room.queue.filter((t) => t.id !== trackId);
  } else if (action === 'play' && track) {
    room.track = track;
    room.position = 0;
    room.isPlaying = true;
    room.queue = room.queue.filter((t) => t.id !== track.id);
  } else if (track && track.id) {
    if (!room.queue.some((t) => t.id === track.id)) {
      room.queue = [...room.queue.slice(-39), track];
    }
  }

  room.updatedAt = Date.now();
  res.json({ room });
});

app.post('/api/jam/:code/chat', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = jamRooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Jam room not found or expired.' });
  }
  const text = String(req.body?.text || '').trim().slice(0, 220);
  const user = String(req.body?.user || 'Friend').trim().slice(0, 32) || 'Friend';
  if (!text) {
    return res.status(400).json({ error: 'Message cannot be empty.' });
  }
  room.messages = [
    ...room.messages.slice(-39),
    { id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, user, text, at: Date.now() },
  ];
  room.updatedAt = Date.now();
  res.json({ room });
});

// Hum / Live Ambient Song Recognition powered by Gemini Multimodal Audio + Global Catalogs
app.post('/api/music/identify-audio', async (req, res) => {
  try {
    const audioBase64 = String(req.body?.audioBase64 || '').trim();
    const rawMime = String(req.body?.mimeType || 'audio/webm').split(';')[0].trim();
    const mimeType = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';

    if (!audioBase64 || audioBase64.length < 200) {
      return res.status(400).json({ error: 'Please hum, sing, or hold your mic near a song for a few seconds.' });
    }
    if (!ai) {
      return res.status(400).json({
        error: 'Gemini API key is not configured for live audio recognition.',
      });
    }

    const promptText = `Listen carefully to this short audio clip. The listener is either:
1. Playing music near their microphone (Bengali, Hindi, English, K-Pop, Arabic, or any global song), OR
2. Humming, whistling, or singing a fragment of a song melody/lyrics.

Identify the most likely real existing song and artist. If uncertain, give the closest real iconic match for the melody/words you hear. Only set found=false if there is pure silence or unusable noise.`;

    const rawJson = await generateWithModelFallback(
      {
        parts: [
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
          { text: promptText },
        ],
      },
      {
        type: Type.OBJECT,
        properties: {
          found: { type: Type.BOOLEAN },
          detectedTitle: { type: Type.STRING },
          detectedArtist: { type: Type.STRING },
          genre: { type: Type.STRING },
          confidenceNote: { type: Type.STRING },
        },
        required: ['found', 'detectedTitle', 'detectedArtist', 'genre', 'confidenceNote'],
      },
      15000
    );

    const parsed = JSON.parse(rawJson);
    const detectedTitle = String(parsed?.detectedTitle || '').trim();
    const detectedArtist = String(parsed?.detectedArtist || '').trim();
    const found = Boolean(parsed?.found && (detectedTitle || detectedArtist));

    if (!found) {
      return res.json({
        found: false,
        detectedTitle: '',
        detectedArtist: '',
        confidenceNote:
          parsed?.confidenceNote ||
          'Could not hear a clear melody or song. Try humming a little louder or closer to the mic.',
        tracks: [],
      });
    }

    const searchQ = `${detectedTitle} ${detectedArtist}`.trim();
    const [saavnHits, scHits, itunesHits, ytHits] = await Promise.all([
      searchJioSaavn(searchQ, 5),
      searchSoundCloud(searchQ, 4),
      searchItunes(searchQ, 5),
      searchYouTubeTracks(searchQ, 3),
    ]);

    const combined = deduplicateTracks([...saavnHits, ...scHits, ...itunesHits, ...ytHits]);
    const ranked = rankSearchResults(combined, searchQ).slice(0, 6);

    return res.json({
      found: true,
      detectedTitle,
      detectedArtist,
      genre: String(parsed?.genre || ''),
      confidenceNote: String(parsed?.confidenceNote || 'Matched from your audio sample.'),
      tracks: ranked,
    });
  } catch (error: any) {
    console.error('Audio Identify Error:', error);
    res.status(500).json({ error: parseGeminiErrorMessage(error?.message || 'Audio identification failed.') });
  }
});

// Expression / Memory / Remembered-Lyric Song Search powered by Gemini + Live Stream Enrichment
app.post('/api/music/expression-search', async (req, res) => {
  try {
    const description = String(req.body?.description || '').trim();
    const cues = Array.isArray(req.body?.cues)
      ? req.body.cues.map((c: any) => String(c).trim()).filter(Boolean)
      : [];

    if (description.length < 3 && cues.length === 0) {
      return res.status(400).json({
        error: 'Please describe how the song felt, how it started, or a few remembered words.',
      });
    }

    if (!ai) {
      return res.status(400).json({
        error: 'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to use Memory & Feeling Search.',
      });
    }

    const cueBlock = cues.length > 0 ? `Memory & Sonic Cues: ${cues.join(', ')}.` : '';
    const promptText = `You are a world-class music detective who recognizes songs across English, Bengali (Bangla/Banglish), Hindi, Korean, and global catalogs from vague listener memories.
Listener memory / feeling / remembered opening or lyric lines: "${description}"
${cueBlock}

Identify up to 6 real, existing songs that best match this memory, opening feel, partial lyric, or emotional description.
For each match return:
- title: exact song title
- artist: primary artist name
- genre: concise genre label
- matchedLyric: an authentic memorable line or opening lyric/hook phrase from that song (or concise description of its opening if instrumental)
- matchReason: 1 short sentence explaining why this matches the listener's remembered feeling or words
- vibeTag: 2-3 word mood label`;

    let candidates: Array<{
      title: string;
      artist: string;
      genre: string;
      matchedLyric: string;
      matchReason: string;
      vibeTag: string;
    }> = [];
    let geminiUnavailableReason: string | null = null;

    try {
      const rawText = await generateWithModelFallback(promptText, {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            artist: { type: Type.STRING },
            genre: { type: Type.STRING },
            matchedLyric: { type: Type.STRING },
            matchReason: { type: Type.STRING },
            vibeTag: { type: Type.STRING },
          },
          required: ['title', 'artist', 'genre', 'matchedLyric', 'matchReason', 'vibeTag'],
        },
      });
      candidates = JSON.parse(rawText);
    } catch (aiErr: any) {
      geminiUnavailableReason = parseGeminiErrorMessage(aiErr?.message || '');
    }

    if (candidates.length > 0) {
      const enriched = await Promise.all(
        candidates.slice(0, 6).map(async (item, idx) => {
          const q = `${item.title} ${item.artist}`;
          const [saavnHits, scHits, itunesHits] = await Promise.all([
            searchJioSaavn(q, 5),
            searchSoundCloud(q, 4),
            searchItunes(q, 5),
          ]);
          const scoredPool = [...saavnHits, ...scHits, ...itunesHits]
            .map((t) => ({ track: t, score: scoreTrackMatch(t, item.title, item.artist) }))
            .sort((a, b) => b.score - a.score);
          let match = scoredPool.find((c) => c.score >= 0.75)?.track;
          if (!match) {
            const ytHits = await searchYouTubeTracks(q, 2);
            match = ytHits[0] || itunesHits[0];
          }
          if (!match) return null;
          return {
            track: {
              ...match,
              id: `expr-${Date.now()}-${idx}-${match.id}`,
              genre: item.genre || match.genre,
            },
            matchedLyric: item.matchedLyric,
            matchReason: item.matchReason,
            vibeTag: item.vibeTag,
          };
        })
      );

      const matches = enriched.filter((m): m is NonNullable<typeof m> => m !== null);
      return res.json({ matches });
    }

    // Resilient catalog & lyric-phrase search when Gemini models experience temporary 503 spikes
    const keywordQuery = extractExpressionSearchQuery(description, cues);
    const [saavnFallback, scFallback, itunesFallback] = await Promise.all([
      searchJioSaavn(keywordQuery, 4),
      searchSoundCloud(keywordQuery, 4),
      searchItunes(keywordQuery, 4),
    ]);
    const fallbackTracks = deduplicateTracks([...saavnFallback, ...scFallback, ...itunesFallback]).slice(0, 6);

    if (fallbackTracks.length === 0) {
      return res.status(503).json({
        error: geminiUnavailableReason || 'Memory & Feeling search is busy right now. Please try again in a moment.',
      });
    }

    const fallbackMatches = fallbackTracks.map((track, idx) => ({
      track: {
        ...track,
        id: `expr-kw-${Date.now()}-${idx}-${track.id}`,
      },
      matchedLyric: keywordQuery,
      matchReason: `Matched directly from global audio catalogs using your remembered words and cues (${cues[0] || track.genre}).`,
      vibeTag: cues[0] || track.genre || 'Memory Match',
    }));

    return res.json({ matches: fallbackMatches });
  } catch (error: any) {
    console.error('Expression Search Error:', error);
    res.status(500).json({ error: parseGeminiErrorMessage(error?.message || 'Memory & Feeling search failed') });
  }
});

// Resolve any shared song link across global streaming catalogs so friends can play it instantly
app.get('/api/music/share-track', async (req, res) => {
  try {
    const id = String(req.query.id || '').trim();
    const title = String(req.query.title || '').trim();
    const artist = String(req.query.artist || '').trim();
    const cover = String(req.query.cover || '').trim();
    const yt = String(req.query.yt || '').trim();

    if (!title && !artist && !yt) {
      return res.json({ track: null });
    }

    const q = `${title} ${artist}`.trim();
    const [saavnHits, scHits, itunesHits, ytHits] = await Promise.all([
      searchJioSaavn(q, 5),
      searchSoundCloud(q, 4),
      searchItunes(q, 4),
      yt ? Promise.resolve([]) : searchYouTubeTracks(q, 2),
    ]);

    const pool = [...saavnHits, ...scHits, ...itunesHits, ...ytHits];
    const scored = pool
      .map((t) => ({ track: t, score: scoreTrackMatch(t, title || q, artist) }))
      .sort((a, b) => b.score - a.score);

    const best = scored[0]?.track;
    if (best) {
      return res.json({
        track: {
          ...best,
          id: id || best.id,
          coverUrl: best.coverUrl || cover,
          youtubeId: best.youtubeId || yt || undefined,
        },
      });
    }

    return res.json({
      track: {
        id: id || `shared-${Date.now()}`,
        title: title || 'Shared Track',
        artist: artist || 'ZUNELORA Artist',
        album: 'Shared via ZUNELORA',
        genre: 'Global',
        year: new Date().getFullYear(),
        duration: '3:30',
        durationSeconds: 210,
        coverUrl: cover || '/src/assets/images/cover_midnight_vinyl_1796479487604.jpg',
        audioUrl: '',
        youtubeId: yt || undefined,
        lyrics: '',
        likesCount: 0,
        hypeCount: 1,
        isLiked: false,
      } satisfies Track,
    });
  } catch {
    res.json({ track: null });
  }
});

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectDynamicShareMeta(html: string, req: express.Request): string {
  const trackParam = String(req.query.track || '').trim();
  const titleParam = String(req.query.t || '').trim();
  const artistParam = String(req.query.a || '').trim();
  const coverParam = String(req.query.c || '').trim();
  const fromParam = String(req.query.from || '').trim();
  const jamParam = String(req.query.jam || '').trim();

  if (!trackParam && !jamParam) return html;

  let ogTitle = 'ZUNELORA — Beyond the Sound.';
  let ogDesc = 'More than a place to listen. A place to feel. Stream full songs, music videos, and synced lyrics on ZUNELORA.';
  let ogImage = '';

  if (trackParam && titleParam) {
    ogTitle = artistParam
      ? `♪ ${titleParam} — ${artistParam} | ZUNELORA`
      : `♪ ${titleParam} | ZUNELORA`;
    ogDesc = fromParam
      ? `Sent by ${fromParam} via ZUNELORA — Beyond the Sound. Tap to listen to "${titleParam}" now.`
      : `Tap to listen to "${titleParam}"${artistParam ? ` by ${artistParam}` : ''} on ZUNELORA.`;
    if (/^https?:\/\//i.test(coverParam)) {
      ogImage = coverParam;
    }
  } else if (jamParam) {
    const room = jamRooms.get(jamParam.toUpperCase());
    ogTitle = room?.track
      ? `Join Jam Party (${jamParam.toUpperCase()}) · ${room.track.title} | ZUNELORA`
      : `Join Live Jam Party (${jamParam.toUpperCase()}) | ZUNELORA`;
    ogDesc = room
      ? `${room.hostName} invited you to listen together live on ZUNELORA.`
      : 'Listen together in real time on ZUNELORA Jam Party.';
    if (room?.track?.coverUrl && /^https?:\/\//i.test(room.track.coverUrl)) {
      ogImage = room.track.coverUrl;
    }
  }

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(ogTitle)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${escapeHtmlAttr(ogDesc)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtmlAttr(ogTitle)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtmlAttr(ogDesc)}" />`
    );

  if (ogImage) {
    const imageMeta =
      `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />\n` +
      `    <meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`;
    out = out.replace('</head>', `    ${imageMeta}\n  </head>`);
  }
  return out;
}

// =========================================================================
// Studio Media Upload & Range Streaming (Firebase ID-token verified)
// =========================================================================
const STUDIO_UPLOAD_DIR = path.resolve(process.cwd(), '.runtime', 'studio-uploads');
const STUDIO_MEDIA_MIME_BY_EXT: Record<string, { mime: string; kind: 'audio' | 'video' | 'image'; maxBytes: number }> = {
  '.mp3': { mime: 'audio/mpeg', kind: 'audio', maxBytes: 40 * 1024 * 1024 },
  '.m4a': { mime: 'audio/mp4', kind: 'audio', maxBytes: 40 * 1024 * 1024 },
  '.wav': { mime: 'audio/wav', kind: 'audio', maxBytes: 40 * 1024 * 1024 },
  '.ogg': { mime: 'audio/ogg', kind: 'audio', maxBytes: 40 * 1024 * 1024 },
  '.mp4': { mime: 'video/mp4', kind: 'video', maxBytes: 45 * 1024 * 1024 },
  '.webm': { mime: 'video/webm', kind: 'video', maxBytes: 45 * 1024 * 1024 },
  '.jpg': { mime: 'image/jpeg', kind: 'image', maxBytes: 5 * 1024 * 1024 },
  '.jpeg': { mime: 'image/jpeg', kind: 'image', maxBytes: 5 * 1024 * 1024 },
  '.png': { mime: 'image/png', kind: 'image', maxBytes: 5 * 1024 * 1024 },
  '.webp': { mime: 'image/webp', kind: 'image', maxBytes: 5 * 1024 * 1024 },
};

interface FirebaseClientCfg {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

function readFirebaseConfig(): FirebaseClientCfg {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      return {
        apiKey: String(cfg.apiKey || '').trim(),
        projectId: String(cfg.projectId || '').trim(),
        firestoreDatabaseId: String(cfg.firestoreDatabaseId || '(default)').trim(),
      };
    }
  } catch {
    // ignore
  }
  return { apiKey: '', projectId: '', firestoreDatabaseId: '(default)' };
}

interface VerifiedBearerUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<VerifiedBearerUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;
  const cfg = readFirebaseConfig();
  if (!cfg.apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user?.localId || !user?.emailVerified) return null;
    return {
      uid: String(user.localId),
      email: String(user.email || '').toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
      idToken,
    };
  } catch {
    return null;
  }
}

async function fetchFirestoreDocumentRest(
  collectionPath: string,
  docId: string,
  idToken?: string
): Promise<Record<string, any> | null> {
  const cfg = readFirebaseConfig();
  if (!cfg.projectId || !cfg.firestoreDatabaseId || !docId) return null;
  try {
    const headers: Record<string, string> = {};
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/${collectionPath}/${encodeURIComponent(docId)}`;
    const res = await fetch(url, { headers });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.fields || null;
  } catch {
    return null;
  }
}

interface RuntimeFlagsState {
  allowHypeSignals: boolean;
  uploadsEnabled: boolean;
  hydratedAtMs: number;
}

const runtimeFlagsState: RuntimeFlagsState = {
  allowHypeSignals: true,
  uploadsEnabled: true,
  hydratedAtMs: 0,
};

async function getEffectiveRuntimeFlags(forceRefresh = false): Promise<{ allowHypeSignals: boolean; uploadsEnabled: boolean }> {
  const now = Date.now();
  if (!forceRefresh && runtimeFlagsState.hydratedAtMs > 0 && now - runtimeFlagsState.hydratedAtMs < 5000) {
    return {
      allowHypeSignals: runtimeFlagsState.allowHypeSignals,
      uploadsEnabled: runtimeFlagsState.uploadsEnabled,
    };
  }
  const fields = await fetchFirestoreDocumentRest('platformConfig', 'global');
  if (fields) {
    if (typeof fields.allowHypeSignals?.booleanValue === 'boolean') {
      runtimeFlagsState.allowHypeSignals = fields.allowHypeSignals.booleanValue;
    }
    if (typeof fields.uploadsEnabled?.booleanValue === 'boolean') {
      runtimeFlagsState.uploadsEnabled = fields.uploadsEnabled.booleanValue;
    }
  }
  runtimeFlagsState.hydratedAtMs = now;
  return {
    allowHypeSignals: runtimeFlagsState.allowHypeSignals,
    uploadsEnabled: runtimeFlagsState.uploadsEnabled,
  };
}

async function resolveVerifiedUserStaffRole(authUser: VerifiedBearerUser): Promise<StaffRole | null> {
  if (isPrimarySuperAdminEmail(authUser.email) || ADMIN_EMAILS.includes(authUser.email.toLowerCase())) {
    return 'super_admin';
  }
  const staffDocId = emailToStaffDocId(authUser.email);
  let staffRoleDoc: { email?: string; role?: StaffRole; active?: boolean } | null = null;
  if (staffDocId) {
    const fields = await fetchFirestoreDocumentRest('staffRoles', staffDocId, authUser.idToken);
    if (fields) {
      const roleRaw = String(fields.role?.stringValue || '') as StaffRole;
      staffRoleDoc = {
        email: String(fields.email?.stringValue || ''),
        role: ['super_admin', 'admin', 'manager', 'moderator', 'staff'].includes(roleRaw) ? roleRaw : undefined,
        active: Boolean(fields.active?.booleanValue),
      };
    }
  }
  let hasAdminDoc = false;
  if (!staffRoleDoc?.active) {
    const adminFields = await fetchFirestoreDocumentRest('admins', authUser.uid, authUser.idToken);
    hasAdminDoc = Boolean(adminFields);
  }
  return resolveEffectiveStaffRole({
    email: authUser.email,
    emailVerified: authUser.emailVerified,
    hasAdminDoc,
    staffRoleDoc,
  });
}

app.get('/api/music/runtime-flags', async (_req, res) => {
  const flags = await getEffectiveRuntimeFlags();
  res.json(flags);
});

app.post(
  '/api/studio/upload',
  express.raw({ type: ['audio/*', 'video/*', 'image/*', 'application/octet-stream'], limit: '45mb' }),
  async (req, res) => {
    try {
      const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!authUser) {
        return res.status(401).json({ error: 'Please sign in with a verified Google account before uploading files.' });
      }

      const [flags, staffRole, statusFields] = await Promise.all([
        getEffectiveRuntimeFlags(),
        resolveVerifiedUserStaffRole(authUser),
        fetchFirestoreDocumentRest('userStatus', authUser.uid, authUser.idToken),
      ]);

      if (statusFields?.status?.stringValue === 'suspended') {
        return res.status(403).json({ error: 'Your account is currently suspended from uploading.' });
      }
      if (!flags.uploadsEnabled && !hasStaffPermission(staffRole, 'uploadTracks')) {
        return res.status(403).json({ error: 'Creator uploads are temporarily paused by platform admin.' });
      }

      const rawName = String(req.headers['x-file-name'] || req.query.filename || '').trim();
      const safeBase = path.basename(rawName);
      const ext = path.extname(safeBase).toLowerCase();
      const spec = STUDIO_MEDIA_MIME_BY_EXT[ext];
      if (!spec) {
        return res.status(400).json({
          error: 'Unsupported file type. Allowed: MP3, M4A, WAV, OGG, MP4, WebM, JPG, PNG, WebP.',
        });
      }

      const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (bodyBuf.length === 0) {
        return res.status(400).json({ error: 'Uploaded file is empty.' });
      }
      if (bodyBuf.length > spec.maxBytes) {
        return res.status(413).json({
          error: `File is too large. Max allowed for ${spec.kind} is ${Math.round(spec.maxBytes / (1024 * 1024))} MB.`,
        });
      }

      fs.mkdirSync(STUDIO_UPLOAD_DIR, { recursive: true });
      const uniqueName = `${spec.kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}${ext}`;
      const targetPath = path.resolve(STUDIO_UPLOAD_DIR, uniqueName);
      if (!targetPath.startsWith(STUDIO_UPLOAD_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload path.' });
      }

      fs.writeFileSync(targetPath, bodyBuf);
      return res.status(201).json({
        url: `/api/studio/media/${uniqueName}`,
        filename: uniqueName,
        kind: spec.kind,
        mime: spec.mime,
        sizeBytes: bodyBuf.length,
        uploadedBy: authUser.uid,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Upload failed' });
    }
  }
);

app.get('/api/studio/media/:filename', (req, res) => {
  try {
    const filename = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9_-]+\.(mp3|m4a|wav|ogg|mp4|webm|jpg|jpeg|png|webp)$/.test(filename)) {
      return res.status(400).send('Invalid media filename');
    }
    const targetPath = path.resolve(STUDIO_UPLOAD_DIR, filename);
    if (!targetPath.startsWith(STUDIO_UPLOAD_DIR + path.sep) || !fs.existsSync(targetPath)) {
      return res.status(404).send('Media not found');
    }

    const ext = path.extname(filename).toLowerCase();
    const spec = STUDIO_MEDIA_MIME_BY_EXT[ext];
    const stat = fs.statSync(targetPath);
    const total = stat.size;
    const range = req.headers.range;

    res.setHeader('Content-Type', spec?.mime || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (range && (spec?.kind === 'audio' || spec?.kind === 'video')) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (m) {
        const start = m[1] ? Math.min(total - 1, Number(m[1])) : 0;
        const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
        if (start <= end && start >= 0) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          return fs.createReadStream(targetPath, { start, end }).pipe(res);
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    return fs.createReadStream(targetPath).pipe(res);
  } catch {
    return res.status(500).send('Failed to stream media');
  }
});

// =========================================================================
// Protected Admin Command Center API Routes (Firebase ID-token + RBAC gate)
// =========================================================================
async function requireVerifiedAdmin(
  req: express.Request,
  res: express.Response,
  requiredPermission?: StaffPermissionKey
): Promise<{ uid: string; email: string; role: StaffRole } | null> {
  const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in as Staff or Admin.' });
    return null;
  }
  const role = await resolveVerifiedUserStaffRole(authUser);
  if (!role) {
    res.status(403).json({ error: 'Admin or Staff role required.' });
    return null;
  }
  if (requiredPermission && !hasStaffPermission(role, requiredPermission)) {
    res.status(403).json({ error: `Permission '${requiredPermission}' required.` });
    return null;
  }
  return { uid: authUser.uid, email: authUser.email, role };
}

app.get('/api/admin/health', async (req, res) => {
  const adminUser = await requireVerifiedAdmin(req, res, 'viewOverview');
  if (!adminUser) return;

  try {
    let studioUploadFiles = 0;
    let studioUploadBytes = 0;
    if (fs.existsSync(STUDIO_UPLOAD_DIR)) {
      const files = fs.readdirSync(STUDIO_UPLOAD_DIR);
      for (const f of files) {
        const full = path.resolve(STUDIO_UPLOAD_DIR, f);
        if (!full.startsWith(STUDIO_UPLOAD_DIR + path.sep)) continue;
        const stat = fs.statSync(full);
        if (stat.isFile()) {
          studioUploadFiles += 1;
          studioUploadBytes += stat.size;
        }
      }
    }
    const mem = process.memoryUsage();
    return res.json({
      ok: true,
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      memoryRssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
      memoryHeapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
      sseClientCount: hypeSseClients.size,
      hypeEntryCount: hypeStoreMap.size,
      hypeTotalSignals: hypeStoreTotalSignals,
      apiCacheEntries: apiResultCache.size,
      studioUploadFiles,
      studioUploadMb: Math.round((studioUploadBytes / (1024 * 1024)) * 100) / 100,
      serverTimeMs: Date.now(),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Health check failed' });
  }
});

app.post('/api/admin/flags', async (req, res) => {
  const adminUser = await requireVerifiedAdmin(req, res, 'manageFlags');
  if (!adminUser) return;

  try {
    if (typeof req.body?.allowHypeSignals === 'boolean') {
      runtimeFlagsState.allowHypeSignals = req.body.allowHypeSignals;
    }
    if (typeof req.body?.uploadsEnabled === 'boolean') {
      runtimeFlagsState.uploadsEnabled = req.body.uploadsEnabled;
    }
    runtimeFlagsState.hydratedAtMs = Date.now();
    const payload = {
      allowHypeSignals: runtimeFlagsState.allowHypeSignals,
      uploadsEnabled: runtimeFlagsState.uploadsEnabled,
      updatedAt: Date.now(),
    };
    const sseMsg = `event: flags\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of Array.from(hypeSseClients)) {
      try {
        client.write(sseMsg);
      } catch {
        hypeSseClients.delete(client);
      }
    }
    return res.json({ ok: true, ...payload });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Failed to sync runtime flags' });
  }
});

app.post('/api/admin/charts/force-sync', async (req, res) => {
  const adminUser = await requireVerifiedAdmin(req, res, 'manageCharts');
  if (!adminUser) return;

  try {
    let clearedKeys = 0;
    for (const key of Array.from(apiResultCache.keys())) {
      if (key.startsWith('charts-v2:')) {
        apiResultCache.delete(key);
        clearedKeys += 1;
      }
    }
    await seedHypeStoreFromLiveCharts(true);
    const snapshot = broadcastHypeSnapshot(true);
    const chartsEvent = `event: chartsSync\ndata: ${JSON.stringify({ updatedAt: snapshot.updatedAt })}\n\n`;
    for (const client of Array.from(hypeSseClients)) {
      try {
        client.write(chartsEvent);
      } catch {
        hypeSseClients.delete(client);
      }
    }
    return res.json({
      ok: true,
      clearedCacheKeys: clearedKeys,
      hypeEntryCount: hypeStoreMap.size,
      updatedAt: snapshot.updatedAt,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Force sync failed' });
  }
});

app.post('/api/admin/hype/moderate', async (req, res) => {
  const adminUser = await requireVerifiedAdmin(req, res, 'manageCharts');
  if (!adminUser) return;

  try {
    const trackId = String(req.body?.trackId || '').trim();
    const action = String(req.body?.action || '').trim();
    if (!trackId || trackId.length > 160) {
      return res.status(400).json({ error: 'Valid trackId is required' });
    }
    if (!['boost', 'reset', 'remove'].includes(action)) {
      return res.status(400).json({ error: 'Invalid moderation action' });
    }
    const existing = hypeStoreMap.get(trackId);
    if (!existing) {
      return res.status(404).json({ error: 'Track not found in live leaderboard' });
    }

    if (action === 'remove') {
      hypeStoreMap.delete(trackId);
    } else if (action === 'boost') {
      existing.hypeCount += 100;
      existing.baseMomentum += 120;
      existing.lastActivityAt = Date.now();
      existing.liveScore = computeLiveHypeScore(existing);
      existing.track = { ...existing.track, hypeCount: existing.hypeCount };
      hypeStoreMap.set(trackId, existing);
    } else if (action === 'reset') {
      existing.playsCount = 0;
      existing.likesCount = 0;
      existing.hypeCount = Math.min(existing.hypeCount, 120);
      existing.baseMomentum = 120;
      existing.lastActivityAt = Date.now();
      existing.liveScore = computeLiveHypeScore(existing);
      existing.track = { ...existing.track, hypeCount: existing.hypeCount, likesCount: 0 };
      hypeStoreMap.set(trackId, existing);
    }

    hypeStoreUpdatedAt = Date.now();
    scheduleHypeStoreFlush();
    const snapshot = broadcastHypeSnapshot(true);

    return res.json({
      ok: true,
      action,
      trackId,
      hypeEntryCount: hypeStoreMap.size,
      updatedAt: snapshot.updatedAt,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Leaderboard moderation failed' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve('dist');
  const httpServer = http.createServer(app);

  if (isProd && fs.existsSync(path.join(distPath, 'index.html'))) {
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      const rawHtml = fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');
      res.status(200).set({ 'Content-Type': 'text/html' }).send(injectDynamicShareMeta(rawHtml, req));
    });
  } else {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: !hmrDisabled,
      },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      const hasShareQuery = Boolean(req.query?.track || req.query?.jam);
      if (
        req.method === 'GET' &&
        hasShareQuery &&
        !req.path.startsWith('/api/') &&
        !req.path.includes('.')
      ) {
        try {
          const template = fs.readFileSync(path.resolve('index.html'), 'utf8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, template);
          const withOg = injectDynamicShareMeta(transformed, req);
          return res.status(200).set({ 'Content-Type': 'text/html' }).end(withOg);
        } catch {
          return next();
        }
      }
      return next();
    });

    app.use(vite.middlewares);
  }

  httpServer.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
