import type {
  AdCampaign,
  AdCampaignStatus,
  AdCampaignType,
  AdDeliveryMode,
  CreatorTrack,
  CreatorTrackStatus,
  StaffRole,
  Track,
} from '../types';

export const ADMIN_EMAILS: readonly string[] = ['mashiyathi@gmail.com'];

export const CREATOR_GENRES: readonly string[] = [
  'Global Pop',
  'Bangla Rock & Band',
  'Bangla Acoustic',
  'Hip-Hop & Rap',
  'Lo-Fi & Chill',
  'Electronic & EDM',
  'Indie & Alternative',
  'R&B & Soul',
  'Bollywood & South Asian',
  'Classical & Instrumental',
  'Podcast & Spoken',
];

export const DEFAULT_STUDIO_COVER =
  'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=800&q=80';

export function isPrimarySuperAdminEmail(email?: string | null): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  return Boolean(normalized && ADMIN_EMAILS.includes(normalized));
}

export function normalizeStaffEmail(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

export function emailToStaffDocId(email?: string | null): string {
  const normalized = normalizeStaffEmail(email);
  if (!normalized) return '';
  const sanitized = normalized.replace(/[^a-z0-9_-]/g, '_');
  return `sr_${sanitized}`.slice(0, 124);
}

export function resolveEffectiveStaffRole(params: {
  email?: string | null;
  emailVerified?: boolean | null;
  hasAdminDoc?: boolean;
  staffRoleDoc?: { email?: string; role?: StaffRole; active?: boolean } | null;
}): StaffRole | null {
  if (!params.emailVerified) return null;
  const emailLower = normalizeStaffEmail(params.email);
  if (isPrimarySuperAdminEmail(emailLower)) return 'super_admin';
  if (
    params.staffRoleDoc &&
    params.staffRoleDoc.active === true &&
    normalizeStaffEmail(params.staffRoleDoc.email) === emailLower &&
    params.staffRoleDoc.role
  ) {
    return params.staffRoleDoc.role;
  }
  if (params.hasAdminDoc) return 'admin';
  return null;
}

export function isStudioAdmin(
  email?: string | null,
  emailVerified?: boolean | null,
  hasAdminDoc = false,
  staffRole: StaffRole | null = null
): boolean {
  if (!emailVerified) return false;
  if (hasAdminDoc || Boolean(staffRole)) return true;
  return isPrimarySuperAdminEmail(email);
}

export function sanitizeSafeUrl(rawUrl: unknown, maxLen = 800): string {
  const s = String(rawUrl ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/api/studio/media/') || s.startsWith('/src/assets/')) {
    return s.slice(0, maxLen);
  }
  if (/^https?:\/\//i.test(s)) {
    return s.slice(0, maxLen);
  }
  return '';
}

export function extractYoutubeVideoId(input: unknown): string {
  const s = String(input ?? '').trim();
  if (!s) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (host.endsWith('youtube.com')) {
      const v = u.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (markerIdx >= 0 && /^[a-zA-Z0-9_-]{11}$/.test(parts[markerIdx + 1] || '')) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    return '';
  }
  return '';
}

export function makeSafeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'item';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`;
}

export function sanitizeUsernameForRule(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_.\-]/g, '_')
    .slice(0, 40);
  return cleaned || 'listener';
}

export interface CreatorSubmissionInput {
  title: string;
  artist: string;
  album?: string;
  genre: string;
  mediaType: 'audio' | 'video';
  durationSeconds?: number;
  coverUrl?: string;
  audioUrl?: string;
  videoUrl?: string;
  youtubeUrlOrId?: string;
  lyrics?: string;
  copyrightConfirmed: boolean;
}

export interface ValidationResult<T> {
  ok: boolean;
  error?: string;
  value?: T;
}

export function validateCreatorSubmission(
  input: CreatorSubmissionInput
): ValidationResult<{
  title: string;
  artist: string;
  album: string;
  genre: string;
  mediaType: 'audio' | 'video';
  durationSeconds: number;
  coverUrl: string;
  audioUrl: string;
  videoUrl: string;
  youtubeId: string;
  lyrics: string;
  copyrightConfirmed: boolean;
}> {
  const title = String(input.title || '').trim().slice(0, 160);
  const artist = String(input.artist || '').trim().slice(0, 120);
  const album = String(input.album || '').trim().slice(0, 140) || 'Original Release';
  const genre = String(input.genre || '').trim().slice(0, 60);
  const mediaType = input.mediaType === 'video' ? 'video' : 'audio';
  const durationSeconds = Math.max(0, Math.min(14400, Math.round(Number(input.durationSeconds || 0)) || 0));
  const coverUrl = sanitizeSafeUrl(input.coverUrl, 700);
  const audioUrl = sanitizeSafeUrl(input.audioUrl, 800);
  const videoUrl = sanitizeSafeUrl(input.videoUrl, 800);
  const youtubeId = extractYoutubeVideoId(input.youtubeUrlOrId || '');
  const lyrics = String(input.lyrics || '').trim().slice(0, 8000);

  if (title.length < 2) {
    return { ok: false, error: 'Please enter a track title (at least 2 characters).' };
  }
  if (artist.length < 2) {
    return { ok: false, error: 'Please enter the artist or creator name.' };
  }
  if (!genre) {
    return { ok: false, error: 'Please select a genre.' };
  }
  if (mediaType === 'audio' && !audioUrl && !youtubeId) {
    return { ok: false, error: 'Upload an audio file or provide a valid MP3/M4A/WAV URL (or YouTube link).' };
  }
  if (mediaType === 'video' && !videoUrl && !youtubeId) {
    return { ok: false, error: 'Upload an MP4/WebM video file or provide a valid video / YouTube URL.' };
  }
  if (!input.copyrightConfirmed) {
    return { ok: false, error: 'Please confirm that you have the rights to upload and share this release.' };
  }

  return {
    ok: true,
    value: {
      title,
      artist,
      album,
      genre,
      mediaType,
      durationSeconds,
      coverUrl,
      audioUrl,
      videoUrl,
      youtubeId,
      lyrics,
      copyrightConfirmed: true,
    },
  };
}

export interface AdCampaignInput {
  title: string;
  description?: string;
  sponsorName?: string;
  type: AdCampaignType;
  formats?: AdCampaignType[];
  deliveryModes?: AdDeliveryMode;
  mediaUrl?: string;
  audioMediaUrl?: string;
  videoMediaUrl?: string;
  youtubeUrlOrId?: string;
  coverUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  linkedTrackId?: string;
  targetGenre?: string;
  skipAfterSeconds: number;
  frequencyEveryTracks: number;
  priority: number;
  startAtMs?: number;
  endAtMs?: number;
  status?: AdCampaignStatus;
}

const VALID_AD_FORMATS: readonly AdCampaignType[] = [
  'audio_preroll',
  'video_preroll',
  'banner',
  'popup',
];

export function normalizeAdCampaignFormats(
  campaign: Pick<AdCampaign, 'type' | 'formats'>
): AdCampaignType[] {
  const fromArr = Array.isArray(campaign.formats)
    ? campaign.formats.filter((f): f is AdCampaignType => VALID_AD_FORMATS.includes(f))
    : [];
  const merged = fromArr.length > 0 ? Array.from(new Set(fromArr)) : [campaign.type];
  return merged.length > 0 ? merged : ['banner'];
}

export function resolveAdBreakFormat(
  campaign: Pick<AdCampaign, 'type' | 'formats' | 'audioMediaUrl' | 'videoMediaUrl' | 'mediaUrl' | 'youtubeId'>,
  playbackMode: 'audio' | 'video'
): 'audio_preroll' | 'video_preroll' {
  const formats = normalizeAdCampaignFormats(campaign);
  const hasAudio = formats.includes('audio_preroll');
  const hasVideo = formats.includes('video_preroll');
  if (playbackMode === 'video') {
    if (hasVideo) return 'video_preroll';
    if (hasAudio) return 'audio_preroll';
  } else {
    if (hasAudio) return 'audio_preroll';
    if (hasVideo) return 'video_preroll';
  }
  return campaign.videoMediaUrl || campaign.youtubeId ? 'video_preroll' : 'audio_preroll';
}

export function validateAdCampaign(
  input: AdCampaignInput
): ValidationResult<{
  title: string;
  description: string;
  sponsorName: string;
  type: AdCampaignType;
  formats: AdCampaignType[];
  deliveryModes: AdDeliveryMode;
  mediaUrl: string;
  audioMediaUrl: string;
  videoMediaUrl: string;
  youtubeId: string;
  coverUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  linkedTrackId: string;
  targetGenre: string;
  skipAfterSeconds: number;
  frequencyEveryTracks: number;
  priority: number;
  startAtMs: number;
  endAtMs: number;
  status: AdCampaignStatus;
}> {
  const title = String(input.title || '').trim().slice(0, 120);
  const description = String(input.description || '').trim().slice(0, 360);
  const sponsorName = String(input.sponsorName || 'ZUNELORA').trim().slice(0, 80);
  const rawFormats = Array.isArray(input.formats)
    ? input.formats.filter((f): f is AdCampaignType => VALID_AD_FORMATS.includes(f))
    : [];
  const formats: AdCampaignType[] =
    rawFormats.length > 0
      ? Array.from(new Set(rawFormats))
      : VALID_AD_FORMATS.includes(input.type)
      ? [input.type]
      : ['audio_preroll'];
  const type = formats[0];
  const deliveryModes: AdDeliveryMode =
    input.deliveryModes === 'audio_only' || input.deliveryModes === 'video_only'
      ? input.deliveryModes
      : 'both';
  const mediaUrl = sanitizeSafeUrl(input.mediaUrl, 800);
  const audioMediaUrl = sanitizeSafeUrl(input.audioMediaUrl, 800);
  const videoMediaUrl = sanitizeSafeUrl(input.videoMediaUrl, 800);
  const youtubeId = extractYoutubeVideoId(input.youtubeUrlOrId || '');
  const coverUrl = sanitizeSafeUrl(input.coverUrl, 700);
  const ctaLabel = String(input.ctaLabel || 'Listen Now').trim().slice(0, 40) || 'Listen Now';
  const ctaUrl = sanitizeSafeUrl(input.ctaUrl, 700);
  const linkedTrackId = String(input.linkedTrackId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const targetGenre = String(input.targetGenre || 'all').trim().slice(0, 60) || 'all';
  const skipAfterSeconds = Math.max(0, Math.min(60, Math.round(Number(input.skipAfterSeconds ?? 5))));
  const frequencyEveryTracks = Math.max(1, Math.min(20, Math.round(Number(input.frequencyEveryTracks ?? 1))));
  const priority = Math.max(1, Math.min(10, Math.round(Number(input.priority ?? 5))));
  const startAtMs = Number.isFinite(input.startAtMs) ? Number(input.startAtMs) : 0;
  const endAtMs = Number.isFinite(input.endAtMs) ? Number(input.endAtMs) : 0;
  const status: AdCampaignStatus =
    input.status === 'paused' || input.status === 'ended' ? input.status : 'active';

  if (title.length < 2) {
    return { ok: false, error: 'Please enter a campaign title.' };
  }
  const wantsAudio = formats.includes('audio_preroll');
  const wantsVideo = formats.includes('video_preroll');
  const effectiveAudioUrl = audioMediaUrl || (type === 'audio_preroll' || !wantsVideo ? mediaUrl : '');
  const effectiveVideoUrl = videoMediaUrl || (type === 'video_preroll' || !wantsAudio ? mediaUrl : '');

  if (wantsAudio && !effectiveAudioUrl && !youtubeId && !coverUrl) {
    return { ok: false, error: 'For an Audio Ad, upload an audio file or provide an Audio/Cover URL.' };
  }
  if (wantsVideo && !effectiveVideoUrl && !youtubeId) {
    return { ok: false, error: 'For a Video Ad, upload MP4/WebM video or provide a Video/YouTube URL.' };
  }
  if (endAtMs > 0 && startAtMs > 0 && endAtMs <= startAtMs) {
    return { ok: false, error: 'Campaign end date must be after the start date.' };
  }
  if (input.ctaUrl && input.ctaUrl.trim() && !ctaUrl) {
    return { ok: false, error: 'CTA URL must start with https:// or http://.' };
  }

  const canonicalMediaUrl = mediaUrl || effectiveVideoUrl || effectiveAudioUrl;

  return {
    ok: true,
    value: {
      title,
      description,
      sponsorName,
      type,
      formats,
      deliveryModes,
      mediaUrl: canonicalMediaUrl,
      audioMediaUrl: effectiveAudioUrl,
      videoMediaUrl: effectiveVideoUrl,
      youtubeId,
      coverUrl,
      ctaLabel,
      ctaUrl,
      linkedTrackId,
      targetGenre,
      skipAfterSeconds,
      frequencyEveryTracks,
      priority,
      startAtMs,
      endAtMs,
      status,
    },
  };
}

export function canUserTransitionTrackStatus(
  role: 'admin' | 'user',
  currentStatus: CreatorTrackStatus,
  nextStatus: CreatorTrackStatus
): boolean {
  if (role === 'admin') return true;
  if (currentStatus === 'approved') return false;
  return nextStatus === 'pending';
}

export function formatMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.round(Number(totalSec || 0)));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function creatorTrackToPlayableTrack(ct: CreatorTrack): Track {
  const durSec = ct.durationSeconds && ct.durationSeconds > 0 ? ct.durationSeconds : 0;
  return {
    id: ct.id,
    title: ct.title,
    artist: ct.artist,
    album: ct.album || 'Original Release',
    genre: ct.genre || 'Global Pop',
    duration: ct.duration || (durSec > 0 ? formatMmSs(durSec) : '3:00'),
    durationSeconds: durSec || 180,
    coverUrl: ct.coverUrl || DEFAULT_STUDIO_COVER,
    audioUrl: ct.audioUrl || '',
    videoUrl: ct.videoUrl || '',
    youtubeId: ct.youtubeId || undefined,
    source: 'studio',
    isFullTrack: true,
    lyrics: ct.lyrics || '',
    hypeCount: ct.isPromoted ? 2400 : ct.isFeatured ? 1600 : 420,
    likesCount: ct.isFeatured ? 780 : 140,
    year: new Date(ct.createdAtMs || Date.now()).getFullYear(),
    isLiked: false,
    mediaType: ct.mediaType,
    isCreatorUpload: true,
    uploadedByUid: ct.ownerId,
    uploadedByName: ct.ownerName,
    uploadedByUsername: ct.ownerUsername,
    uploadedByAvatar: ct.ownerAvatar,
    isPromoted: ct.isPromoted,
    isFeatured: ct.isFeatured,
  };
}

export function isCampaignScheduledNow(campaign: AdCampaign, nowMs: number): boolean {
  if (campaign.status !== 'active') return false;
  if (campaign.startAtMs > 0 && nowMs < campaign.startAtMs) return false;
  if (campaign.endAtMs > 0 && nowMs > campaign.endAtMs) return false;
  return true;
}

export function pickBestCampaign(
  campaigns: AdCampaign[],
  type: AdCampaignType,
  nowMs: number,
  options?: { trackGenre?: string; excludeIds?: string[] }
): AdCampaign | null {
  const excluded = new Set(options?.excludeIds || []);
  const genreLower = String(options?.trackGenre || '').trim().toLowerCase();

  const eligible = campaigns.filter(
    (c) =>
      normalizeAdCampaignFormats(c).includes(type) &&
      !excluded.has(c.id) &&
      isCampaignScheduledNow(c, nowMs)
  );
  if (eligible.length === 0) return null;

  return eligible.sort((a, b) => {
    const aGenreMatch =
      a.targetGenre && a.targetGenre !== 'all' && genreLower.includes(a.targetGenre.toLowerCase())
        ? 1
        : 0;
    const bGenreMatch =
      b.targetGenre && b.targetGenre !== 'all' && genreLower.includes(b.targetGenre.toLowerCase())
        ? 1
        : 0;
    if (aGenreMatch !== bGenreMatch) return bGenreMatch - aGenreMatch;
    if (a.priority !== b.priority) return b.priority - a.priority;
    return (a.impressions || 0) - (b.impressions || 0);
  })[0];
}

export interface AdBreakDecisionContext {
  campaigns: AdCampaign[];
  playbackMode: 'audio' | 'video';
  tracksSinceLastAd: number;
  sleepTimerActive: boolean;
  isDrivingMode: boolean;
  adFreeUntilMs: number;
  nowMs: number;
  trackGenre?: string;
}

export function shouldTriggerAdBreak(ctx: AdBreakDecisionContext): AdCampaign | null {
  if (ctx.sleepTimerActive) return null;
  if (ctx.isDrivingMode) return null;
  if (ctx.adFreeUntilMs > ctx.nowMs) return null;

  const modeFiltered = ctx.campaigns.filter((c) => {
    const dm = c.deliveryModes || 'both';
    if (ctx.playbackMode === 'audio' && dm === 'video_only') return false;
    if (ctx.playbackMode === 'video' && dm === 'audio_only') return false;
    return true;
  });

  const primaryType: AdCampaignType =
    ctx.playbackMode === 'video' ? 'video_preroll' : 'audio_preroll';
  const secondaryType: AdCampaignType =
    ctx.playbackMode === 'video' ? 'audio_preroll' : 'video_preroll';

  const primaryCandidate = pickBestCampaign(modeFiltered, primaryType, ctx.nowMs, {
    trackGenre: ctx.trackGenre,
  });

  const crossModeEligible = modeFiltered.filter((c) => (c.deliveryModes || 'both') === 'both');
  const secondaryCandidate = pickBestCampaign(crossModeEligible, secondaryType, ctx.nowMs, {
    trackGenre: ctx.trackGenre,
  });

  const candidate = primaryCandidate || secondaryCandidate;
  if (!candidate) return null;

  const requiredEvery = Math.max(1, candidate.frequencyEveryTracks || 1);
  if (ctx.tracksSinceLastAd < requiredEvery) return null;

  return candidate;
}

export function computeCampaignMetrics(campaign: Pick<
  AdCampaign,
  'impressions' | 'plays' | 'clicks' | 'skips' | 'completes'
>): {
  ctrPercent: number;
  skipRatePercent: number;
  completionRatePercent: number;
} {
  const impressions = Math.max(0, Number(campaign.impressions || 0));
  const plays = Math.max(0, Number(campaign.plays || 0));
  const clicks = Math.max(0, Number(campaign.clicks || 0));
  const skips = Math.max(0, Number(campaign.skips || 0));
  const completes = Math.max(0, Number(campaign.completes || 0));

  const ctrBase = Math.max(impressions, plays);
  const ctrPercent = ctrBase > 0 ? Math.min(100, Math.round((clicks / ctrBase) * 1000) / 10) : 0;
  const playBase = plays || skips + completes;
  const skipRatePercent = playBase > 0 ? Math.min(100, Math.round((skips / playBase) * 1000) / 10) : 0;
  const completionRatePercent =
    playBase > 0 ? Math.min(100, Math.round((completes / playBase) * 1000) / 10) : 0;

  return { ctrPercent, skipRatePercent, completionRatePercent };
}

/**
 * Generates a deterministic content/schedule fingerprint for a campaign.
 * Intentionally ignores metric counters and `updatedAtMs` so live metric writes
 * (`impressions`, `clicks`, etc.) never cause dismissed pop-ups or banners to flicker back.
 */
export function getCampaignContentVersionKey(
  campaign: Pick<
    AdCampaign,
    | 'id'
    | 'title'
    | 'description'
    | 'sponsorName'
    | 'type'
    | 'formats'
    | 'coverUrl'
    | 'ctaLabel'
    | 'ctaUrl'
    | 'linkedTrackId'
    | 'startAtMs'
    | 'endAtMs'
  >
): string {
  const formatsSorted = normalizeAdCampaignFormats(campaign).slice().sort().join(',');
  const raw = [
    campaign.title || '',
    campaign.description || '',
    campaign.sponsorName || '',
    formatsSorted,
    campaign.coverUrl || '',
    campaign.ctaLabel || '',
    campaign.ctaUrl || '',
    campaign.linkedTrackId || '',
    String(campaign.startAtMs || 0),
    String(campaign.endAtMs || 0),
  ].join('\u0001');

  // 32-bit FNV-1a hash
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `${campaign.id}_${hex}`;
}

export function formatLocalDateInput(timestampMs?: number): string {
  if (!timestampMs || !Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

