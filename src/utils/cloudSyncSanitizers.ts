import type { ListeningEvent, Playlist, Track, User } from '../types';

export function sanitizeHandleForCloud(handle: string): string {
  const clean = (handle || '').replace(/[^a-zA-Z0-9_.\-]+/g, '').slice(0, 40);
  return clean.length >= 1 ? clean : 'listener';
}

export function sanitizeAvatarForCloud(url: string, fallbackUrl: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.length > 512) {
    return fallbackUrl.slice(0, 512);
  }
  return trimmed;
}

export function sanitizeStringArrayForCloud(items: unknown, maxItems: number, maxLen = 80): string[] {
  if (!Array.isArray(items)) return [];
  const out: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim().slice(0, maxLen);
    if (!clean) continue;
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export interface CloudProfileEditablePayload {
  displayName: string;
  username: string;
  avatarUrl: string;
  bio: string;
  favoriteGenres: string[];
  favoriteCreators: string[];
  uiLang: 'en' | 'bn';
  siteLang: string;
  isDataSaver: boolean;
}

export function buildCloudProfilePayload(
  user: User,
  uiLang: 'en' | 'bn',
  siteLang: string,
  isDataSaver: boolean,
  fallbackAvatar: string
): CloudProfileEditablePayload {
  const cleanDisplayName = String(user.displayName || '').trim().slice(0, 80) || 'Listener';
  const cleanSiteLang = String(siteLang || 'en').trim().slice(0, 12);
  return {
    displayName: cleanDisplayName,
    username: sanitizeHandleForCloud(user.username),
    avatarUrl: sanitizeAvatarForCloud(user.avatarUrl, fallbackAvatar),
    bio: String(user.bio || '').slice(0, 300),
    favoriteGenres: sanitizeStringArrayForCloud(user.favoriteGenres, 20, 60),
    favoriteCreators: sanitizeStringArrayForCloud(user.favoriteCreators, 30, 80),
    uiLang: uiLang === 'bn' ? 'bn' : 'en',
    siteLang: cleanSiteLang.length >= 2 ? cleanSiteLang : 'en',
    isDataSaver: Boolean(isDataSaver),
  };
}

export function buildCompactTrackForCloud(t: Track) {
  const safeDurationSeconds = Number.isFinite(Number(t.durationSeconds))
    ? Math.max(0, Math.round(Number(t.durationSeconds)))
    : 0;
  const safeHype = Number.isFinite(Number(t.hypeCount))
    ? Math.max(0, Math.round(Number(t.hypeCount)))
    : 0;
  const safeLikes = Number.isFinite(Number(t.likesCount))
    ? Math.max(0, Math.round(Number(t.likesCount)))
    : 0;
  const safeYear = Number.isFinite(Number(t.year)) && Number(t.year) > 0 ? Math.round(Number(t.year)) : 2025;
  const rawCover = String(t.coverUrl || '').trim();
  const rawAudio = String(t.audioUrl || '').trim();

  return {
    id: String(t.id || 'track').slice(0, 120),
    title: String(t.title || 'Untitled').slice(0, 160),
    artist: String(t.artist || 'Artist').slice(0, 140),
    album: String(t.album || 'Single').slice(0, 140),
    genre: String(t.genre || 'Global').slice(0, 80),
    duration: String(t.duration || '3:00').slice(0, 20),
    durationSeconds: safeDurationSeconds,
    coverUrl: rawCover && !rawCover.startsWith('data:') && !rawCover.startsWith('blob:') ? rawCover.slice(0, 500) : '',
    audioUrl: rawAudio && !rawAudio.startsWith('blob:') && !rawAudio.startsWith('data:') ? rawAudio.slice(0, 500) : '',
    youtubeId: t.youtubeId ? String(t.youtubeId).slice(0, 40) : '',
    source: String(t.source || 'itunes').slice(0, 24),
    isFullTrack: Boolean(t.isFullTrack),
    lyrics: '',
    hypeCount: safeHype,
    likesCount: safeLikes,
    year: safeYear,
    isLiked: Boolean(t.isLiked),
  };
}

export function buildCloudPlaylistItem(pl: Playlist) {
  const rawCover = String(pl.coverUrl || '').trim();
  return {
    id: String(pl.id || `pl-${Date.now()}`).slice(0, 120),
    title: String(pl.title || 'Untitled Playlist').slice(0, 140),
    description: String(pl.description || '').slice(0, 300),
    coverUrl: rawCover && !rawCover.startsWith('data:') && !rawCover.startsWith('blob:') ? rawCover.slice(0, 500) : '',
    creatorId: String(pl.creatorId || 'listener').slice(0, 128),
    creatorName: String(pl.creatorName || 'Listener').slice(0, 100),
    trackIds: sanitizeStringArrayForCloud(pl.trackIds, 200, 120),
    isPublic: Boolean(pl.isPublic),
    likesCount: Number.isFinite(Number(pl.likesCount)) ? Math.max(0, Math.round(Number(pl.likesCount))) : 0,
  };
}

export function buildCloudListeningEvent(ev: ListeningEvent) {
  const rawCover = String(ev.coverUrl || '').trim();
  return {
    id: String(ev.id || `ev-${Date.now()}`).slice(0, 120),
    trackId: String(ev.trackId || '').slice(0, 120),
    title: String(ev.title || 'Untitled').slice(0, 160),
    artist: String(ev.artist || 'Artist').slice(0, 140),
    genre: String(ev.genre || 'Global').slice(0, 80),
    coverUrl: rawCover && !rawCover.startsWith('data:') && !rawCover.startsWith('blob:') ? rawCover.slice(0, 500) : '',
    durationSeconds: Number.isFinite(Number(ev.durationSeconds))
      ? Math.max(0, Math.round(Number(ev.durationSeconds)))
      : 0,
    playedAt: Number.isFinite(Number(ev.playedAt)) ? Math.round(Number(ev.playedAt)) : Date.now(),
  };
}

export function buildCloudLibraryPayload(
  tracks: Track[],
  playlists: Playlist[],
  listeningHistory: ListeningEvent[],
  followedArtistIds: string[]
) {
  return {
    likedTracks: tracks
      .filter((t) => Boolean(t?.isLiked) && t.source !== 'local')
      .slice(0, 150)
      .map(buildCompactTrackForCloud),
    playlists: (playlists || []).slice(0, 40).map(buildCloudPlaylistItem),
    listeningHistory: (listeningHistory || []).slice(0, 200).map(buildCloudListeningEvent),
    followedArtistIds: sanitizeStringArrayForCloud(followedArtistIds, 80, 120),
  };
}

export function formatFirebaseAuthError(err: unknown, hostname = ''): string {
  const code = typeof (err as any)?.code === 'string' ? (err as any).code : '';
  const message = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in window is already open or was interrupted. Please try again.';
    case 'auth/unauthorized-domain':
      return hostname
        ? `This domain (${hostname}) is not authorized in Firebase Authentication yet. Add it under Firebase Console > Authentication > Settings > Authorized domains.`
        : 'This domain is not yet authorized for Google Sign-In in Firebase Authentication.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Popup sign-in is restricted in this embedded frame. Open the app in a standalone browser tab to sign in with Google.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google Sign-In. Please check your internet connection.';
    default:
      return message || 'Google sign-in could not complete.';
  }
}
