export type TrackSource =
  | 'local'
  | 'audius'
  | 'itunes'
  | 'deezer'
  | 'youtube'
  | 'jiosaavn'
  | 'soundcloud'
  | 'studio';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  duration: string;
  durationSeconds?: number;
  coverUrl: string;
  audioUrl: string;
  videoUrl?: string;
  youtubeId?: string;
  youtubeTitle?: string;
  audioDurationSeconds?: number;
  youtubeDurationSeconds?: number;
  source?: TrackSource;
  isFullTrack?: boolean;
  lyrics: string;
  syncedLyrics?: string;
  lyricSource?: 'lrclib' | 'youtube' | 'jiosaavn' | 'ovh' | 'lyrist' | 'web' | 'none';
  lyricDurationSeconds?: number;
  lyricMode?: 'audio' | 'video';
  lyricDurationMismatchSeconds?: number;
  hypeCount: number;
  likesCount: number;
  year: number;
  isLiked?: boolean;
  mediaType?: 'audio' | 'video';
  isCreatorUpload?: boolean;
  uploadedByUid?: string;
  uploadedByName?: string;
  uploadedByUsername?: string;
  uploadedByAvatar?: string;
  isPromoted?: boolean;
  isFeatured?: boolean;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string;
  bio: string;
  favoriteGenres: string[];
  favoriteCreators: string[];
  isVerified?: boolean;
}

export interface SignUpPayload {
  email: string;
  password: string;
  username: string;
  displayName: string;
  favoriteGenres: string[];
  favoriteCreators: string[];
}

export interface CategoryOption {
  id: string;
  label: string;
  subtitle: string;
  searchQuery: string;
}

export interface CreatorOption {
  id: string;
  name: string;
  genre: string;
  region: string;
  tagline: string;
  avatarUrl?: string;
}

export interface ExpressionMatch {
  track: Track;
  matchedLyric: string;
  matchReason: string;
  vibeTag: string;
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  creatorId: string;
  creatorName: string;
  trackIds: string[];
  isPublic: boolean;
  likesCount: number;
}

export interface Comment {
  id: string;
  trackId: string;
  userId: string;
  userName: string;
  userAvatar: string;
  content: string;
  timestamp: string;
  likesCount: number;
}

export type EQPreset = 'flat' | 'bass' | 'vocal' | 'electronic' | 'latenight';

export interface ArtistProfile {
  id: string;
  name: string;
  genre: string;
  avatarUrl: string;
  bannerUrl: string;
  bio: string;
  followersCount: number;
  monthlyListeners: number;
  isVerified: boolean;
  topSongIds: string[];
}

export type ReportPeriod = 'week' | 'month' | 'year';

export interface ListeningEvent {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  genre: string;
  coverUrl: string;
  durationSeconds: number;
  playedAt: number;
}

export interface ListeningReport {
  period: ReportPeriod;
  totalPlays: number;
  totalSeconds: number;
  uniqueTracks: number;
  uniqueArtists: number;
  streakDays: number;
  peakWindow: string;
  topTracks: Array<{
    trackId: string;
    title: string;
    artist: string;
    coverUrl: string;
    plays: number;
    seconds: number;
  }>;
  topArtists: Array<{
    name: string;
    plays: number;
    seconds: number;
    coverUrl: string;
  }>;
  topGenres: Array<{
    genre: string;
    plays: number;
    percent: number;
  }>;
  dailyBuckets: Array<{
    label: string;
    plays: number;
    minutes: number;
  }>;
}

export type AmbientSoundType = 'none' | 'rain' | 'vinyl' | 'night';

export interface MoodCapsule {
  id: string;
  label: string;
  tagline: string;
  query: string;
  accentColor: string;
  ambientHint: AmbientSoundType;
}

export interface CircadianState {
  windowId: 'morning' | 'afternoon' | 'evening' | 'night';
  greetingLabel: string;
  moodSubtitle: string;
  recommendedMoodId: string;
  glowGradient: string;
}

export interface SyncedLyricLine {
  time: number;
  text: string;
}

export type AudioStylePreset = 'normal' | 'slowed-reverb' | 'nightcore';

export interface JamReaction {
  id: string;
  emoji: string;
  user: string;
  at: number;
}

export interface JamMessage {
  id: string;
  user: string;
  text: string;
  at: number;
}

export interface JamRoomState {
  code: string;
  hostName: string;
  track: Track | null;
  isPlaying: boolean;
  position: number;
  updatedAt: number;
  reactions: JamReaction[];
  queue?: Track[];
  messages?: JamMessage[];
}

export interface ContextRoutine {
  id: string;
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  query: string;
  ambientSound: AmbientSoundType;
  enableCrossfade: boolean;
  accentColor: string;
}

export type CreatorTrackStatus = 'pending' | 'changes_requested' | 'approved' | 'rejected';

export interface CreatorTrack {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerUsername: string;
  ownerAvatar: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  mediaType: 'audio' | 'video';
  duration: string;
  durationSeconds: number;
  coverUrl: string;
  audioUrl: string;
  videoUrl: string;
  youtubeId: string;
  lyrics: string;
  copyrightConfirmed: boolean;
  status: CreatorTrackStatus;
  reviewNote: string;
  reviewedBy: string;
  isPromoted: boolean;
  isFeatured: boolean;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export type AdCampaignType = 'audio_preroll' | 'video_preroll' | 'banner' | 'popup';
export type AdCampaignStatus = 'active' | 'paused' | 'ended';
export type AdDeliveryMode = 'both' | 'audio_only' | 'video_only';

export interface AdCampaign {
  id: string;
  title: string;
  description: string;
  sponsorName: string;
  type: AdCampaignType;
  formats?: AdCampaignType[];
  deliveryModes?: AdDeliveryMode;
  mediaUrl: string;
  audioMediaUrl?: string;
  videoMediaUrl?: string;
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
  impressions: number;
  plays: number;
  clicks: number;
  skips: number;
  completes: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export type StaffRole = 'super_admin' | 'admin' | 'manager' | 'moderator' | 'staff';

export type StaffPermissionKey =
  | 'viewOverview'
  | 'moderateTracks'
  | 'uploadTracks'
  | 'manageUsers'
  | 'manageAds'
  | 'manageCharts'
  | 'manageAnnouncements'
  | 'manageFlags'
  | 'manageStaff'
  | 'viewAuditLogs';

export interface StaffRoleMember {
  id: string;
  email: string;
  role: StaffRole;
  displayName: string;
  active: boolean;
  addedBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type AdminUserAccountStatus = 'active' | 'warned' | 'suspended';

export interface AdminUserSummary {
  uid: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  bio: string;
  favoriteGenres: string[];
  uiLang: 'en' | 'bn';
  siteLang: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserModerationStatus {
  uid: string;
  isVerified: boolean;
  status: AdminUserAccountStatus;
  publicReason: string;
  updatedBy: string;
  updatedAtMs: number;
}

export interface AdminUserNote {
  uid: string;
  note: string;
  updatedBy: string;
  updatedAtMs: number;
}

export type AuditLogCategory =
  | 'track'
  | 'ad'
  | 'user'
  | 'announcement'
  | 'config'
  | 'chart'
  | 'staff'
  | 'system';

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  category: AuditLogCategory;
  action: string;
  targetId: string;
  targetLabel: string;
  details: string;
  createdAtMs: number;
}

export type AnnouncementTone = 'info' | 'promo' | 'warning';

export interface BroadcastAnnouncement {
  id: string;
  title: string;
  message: string;
  tone: AnnouncementTone;
  ctaLabel: string;
  ctaUrl: string;
  active: boolean;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PlatformConfig {
  id: 'global';
  adsEnabled: boolean;
  globalFrequencyCap: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  uploadsEnabled: boolean;
  allowHypeSignals: boolean;
  updatedBy: string;
  updatedAtMs: number;
}

export interface AdminHealthSnapshot {
  ok: boolean;
  uptimeSeconds: number;
  nodeVersion: string;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  sseClientCount: number;
  hypeEntryCount: number;
  hypeTotalSignals: number;
  apiCacheEntries: number;
  studioUploadFiles: number;
  studioUploadMb: number;
  serverTimeMs: number;
}

export type AdminSectionId =
  | 'overview'
  | 'moderation'
  | 'catalog'
  | 'upload'
  | 'users'
  | 'team'
  | 'ads'
  | 'charts'
  | 'operations';


