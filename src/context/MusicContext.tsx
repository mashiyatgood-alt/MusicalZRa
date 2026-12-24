import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import Hls from 'hls.js';
import {
  Track,
  Playlist,
  Comment,
  User,
  EQPreset,
  SignUpPayload,
  ExpressionMatch,
  ArtistProfile,
  ListeningEvent,
  AmbientSoundType,
  MoodCapsule,
  JamRoomState,
  ContextRoutine,
  AudioStylePreset,
} from '../types';
import { INITIAL_TRACKS, INITIAL_PLAYLISTS, INITIAL_COMMENTS, DEFAULT_USER_AVATAR } from '../data/mockMusic';
import { MUSIC_CATEGORIES } from '../data/tasteCatalog';
import {
  getNextTrackIndex,
  prefersFullStreamEngine,
  buildAdaptiveRecommendationQueries,
  rankTracksForUserAdaptive,
  getCircadianState,
  computeListeningReport,
  createReverbImpulseSamples,
  createLocalAudioTrack,
  applyLiveSignalCountsToTracks,
  deduplicateTracks,
  isTrackDurationCompatible,
  updateListeningEventDuration,
  type HypeActivityEvent,
  type HypeLeaderboardRowMeta,
} from '../utils/musicLogic';
import { ambientSoundEngine } from '../utils/ambientSound';
import {
  OfflineTrackMeta,
  OfflineStorageSummary,
  saveOfflineTrack,
  getAllOfflineMeta,
  getOfflineTrackAudioUrl,
  deleteOfflineTrack,
  clearAllOfflineTracks,
  getOfflineStorageSummary,
} from '../utils/offlineVault';
import { findWorldLanguage } from '../data/worldLanguages';
import { applyLiveSiteTranslation } from '../utils/siteTranslator';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  buildCloudLibraryPayload,
  buildCloudProfilePayload,
  formatFirebaseAuthError,
  sanitizeAvatarForCloud,
  sanitizeHandleForCloud,
} from '../utils/cloudSyncSanitizers';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface StoredAccount {
  id: string;
  email: string;
  password: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  favoriteGenres: string[];
  favoriteCreators: string[];
}

export type SleepTimerMode = 'duration' | 'end_of_track' | null;

interface MusicContextType {
  user: User | null;
  signIn: (email: string, password: string) => { ok: boolean; error?: string };
  signUp: (payload: SignUpPayload) => { ok: boolean; error?: string };
  logout: () => void;
  updateProfile: (updated: Partial<User>) => void;
  updateTastePreferences: (favoriteGenres: string[], favoriteCreators: string[]) => Promise<void>;

  tracks: Track[];
  recommendedTracks: Track[];
  isLoadingRecommendations: boolean;
  handpickedUpdatedAt: number | null;
  handpickedBasisLabel: string;
  loadPersonalizedRecommendations: (
    targetUser?: User | null,
    options?: { silent?: boolean; force?: boolean }
  ) => Promise<void>;

  globalSearchResults: Track[];
  isSearchingGlobal: boolean;
  searchError: string | null;
  searchCorrectedQuery: string | null;
  searchGlobalMusic: (query: string, source?: string) => Promise<void>;

  expressionResults: ExpressionMatch[];
  isSearchingExpression: boolean;
  expressionError: string | null;
  searchByExpression: (description: string, cues: string[]) => Promise<void>;

  chartTracks: Track[];
  isLoadingCharts: boolean;
  chartsUpdatedAt: number | null;
  chartsSourceLabel: string;
  chartsError: string | null;
  loadGlobalCharts: (
    country?: string,
    options?: { silent?: boolean; force?: boolean }
  ) => Promise<void>;

  hypeLeaderboard: Track[];
  hypeMetaById: Record<string, HypeLeaderboardRowMeta>;
  hypeActivityFeed: HypeActivityEvent[];
  hypeLiveStatus: 'connecting' | 'live' | 'reconnecting';
  isLoadingHype: boolean;
  hypeStats: { updatedAt: number | null; totalSignals: number };
  loadHypeLeaderboard: (options?: { silent?: boolean; refresh?: boolean }) => Promise<void>;

  recentlyPlayed: Track[];
  playlists: Playlist[];
  comments: Comment[];

  currentTrack: Track | null;
  isPlaying: boolean;
  isResolvingStream: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isShuffle: boolean;
  isRepeat: boolean;
  queue: Track[];
  eqPreset: EQPreset;
  setEqPreset: (preset: EQPreset) => void;
  eqBands: { subBass: number; bass: number; mid: number; treble: number; brilliance: number };
  setEqBand: (band: 'subBass' | 'bass' | 'mid' | 'treble' | 'brilliance', val: number) => void;
  isSpatialAudio: boolean;
  toggleSpatialAudio: () => void;
  isVolumeNormalized: boolean;
  toggleVolumeNormalization: () => void;
  audioStylePreset: AudioStylePreset;
  setAudioStylePreset: (preset: AudioStylePreset) => void;
  playbackSpeed: number;
  setPlaybackSpeed: (speed: number) => void;

  // Enhanced Sleep Timer: duration countdown or end-of-track auto-pause
  sleepTimerMinutes: number | null;
  setSleepTimer: (mins: number | null) => void;
  sleepTimerMode: SleepTimerMode;
  setSleepTimerMode: (mode: SleepTimerMode) => void;
  sleepTimerTargetTimeMs: number | null;

  playbackMode: 'audio' | 'video';
  switchToAudioMode: () => Promise<void>;
  switchToVideoMode: (track?: Track) => Promise<void>;
  videoBlockedNotice: string | null;

  isCinemaOpen: boolean;
  setIsCinemaOpen: (open: boolean) => void;
  activeYoutubeId: string | null;

  playTrack: (track: Track, queueList?: Track[], startSeconds?: number) => void;
  playTrackNext: (track: Track) => void;
  addTrackToQueue: (track: Track) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (trackId: string) => void;
  resolveFullAudioForTrack: (track: Track) => Promise<Partial<Track> | null>;
  togglePlay: () => void;
  seekTo: (time: number) => void;
  setVolume: (vol: number) => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  playNext: () => void;
  playPrev: () => void;

  toggleLikeTrack: (track: Track | string) => void;
  hypeTrack: (track: Track | string) => void;
  addComment: (trackId: string, content: string) => void;
  createPlaylist: (title: string, description: string, coverUrl?: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  fetchLyricsForTrack: (
    track: Track,
    options?: {
      mode?: 'audio' | 'video';
      youtubeId?: string | null;
      durationSeconds?: number;
      force?: boolean;
    }
  ) => Promise<string>;

  generateAIDJPlaylist: (prompt: string, mood?: string) => Promise<void>;
  isGeneratingAI: boolean;
  aiError: string | null;

  activeTab: string;
  setActiveTab: (tab: string) => void;
  searchQueryInput: string;
  setSearchQueryInput: (q: string) => void;
  searchInitialMode: 'title' | 'memory';
  setSearchInitialMode: (m: 'title' | 'memory') => void;
  selectedTrackDetail: Track | null;
  setSelectedTrackDetail: (track: Track | null) => void;
  selectedPlaylistDetail: Playlist | null;
  setSelectedPlaylistDetail: (pl: Playlist | null) => void;

  offlineRecords: OfflineTrackMeta[];
  downloadingTrackIds: Record<string, number>;
  offlineStorageSummary: OfflineStorageSummary;
  offlineError: string | null;
  clearOfflineError: () => void;
  isTrackSavedOffline: (trackId: string) => boolean;
  downloadTrackForOffline: (track: Track) => Promise<void>;
  downloadTrackToDevice: (track: Track) => Promise<void>;
  removeOfflineTrack: (trackId: string) => Promise<void>;
  clearOfflineVault: () => Promise<void>;

  sharingTrack: Track | null;
  openShareModal: (track: Track) => void;
  closeShareModal: () => void;

  artistProfiles: Record<string, ArtistProfile>;
  followedArtistIds: string[];
  selectedArtistId: string | null;
  setSelectedArtistId: (id: string | null) => void;
  toggleFollowArtist: (artistId: string) => void;
  getOrCreateArtistProfile: (artistName: string) => ArtistProfile;
  navigateToArtist: (artistName: string, coverUrl?: string, genre?: string) => void;

  listeningHistory: ListeningEvent[];
  playWeeklyMix: () => void;

  continueAsGuest: (categories?: string[], creators?: string[]) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  dismissToast: () => void;
  isAutoRadioEnabled: boolean;
  toggleAutoRadio: () => void;
  isDataSaver: boolean;
  toggleDataSaver: () => void;
  activeMoodLabel: string | null;
  launchMoodCapsule: (capsule: MoodCapsule) => Promise<void>;
  resumableSession: { track: Track; position: number } | null;
  resumeLastSession: () => void;
  dismissResumeSession: () => void;
  ambientSound: AmbientSoundType;
  setAmbientSound: (sound: AmbientSoundType) => void;
  ambientVolume: number;
  setAmbientVolume: (vol: number) => void;

  uiLang: 'en' | 'bn';
  setUiLang: (lang: 'en' | 'bn') => void;
  siteLang: string;
  setSiteLang: (code: string) => void;
  isTranslatingSite: boolean;
  isGuideOpen: boolean;
  setIsGuideOpen: (open: boolean) => void;
  savedDeviceProfiles: Array<{ email: string; displayName: string; avatarUrl: string }>;

  isKaraokeVocalSoften: boolean;
  toggleKaraokeVocalSoften: () => void;
  isCrossfadeEnabled: boolean;
  toggleCrossfade: () => void;
  launchContextRoutine: (routine: ContextRoutine) => Promise<void>;
  exportAccountBackup: () => string;
  importAccountBackup: (rawJson: string) => { ok: boolean; error?: string; summary?: string };
  jamRoom: JamRoomState | null;
  isJamHost: boolean;
  isJamModalOpen: boolean;
  setIsJamModalOpen: (open: boolean) => void;
  createJamRoom: () => Promise<JamRoomState | null>;
  joinJamRoom: (code: string) => Promise<{ ok: boolean; error?: string }>;
  leaveJamRoom: () => void;
  sendJamReaction: (emoji: string) => Promise<void>;
  addTrackToJamQueue: (track: Track) => Promise<void>;
  removeTrackFromJamQueue: (trackId: string) => Promise<void>;
  playTrackFromJamQueue: (track: Track) => Promise<void>;
  sendJamChatMessage: (text: string) => Promise<void>;

  localTracks: Track[];
  addLocalAudioFiles: (files: FileList | File[]) => Promise<number>;
  removeLocalTrack: (trackId: string) => void;
  isDrivingMode: boolean;
  setIsDrivingMode: (open: boolean) => void;
  firebaseUid: string | null;
  isSyncingCloud: boolean;
  cloudLastSyncedAt: number | null;
  cloudSyncError: string | null;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  syncToCloud: () => Promise<void>;
  setExternalPlaybackHold: (blocked: boolean) => void;
  resumeHeldPlayback: () => void;
  allowHypeSignals: boolean;
  setAllowHypeSignals: (allowed: boolean) => void;
}

const MusicContext = createContext<MusicContextType | undefined>(undefined);

export const MusicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return {
        id: 'u-demo',
        username: 'beatmaster',
        displayName: 'Alex River',
        email: 'demo@zunelora.app',
        avatarUrl: DEFAULT_USER_AVATAR,
        bio: 'Exploring global soundscapes on ZUNELORA — Beyond the Sound.',
        favoriteGenres: ['Lo-Fi & Night Chill', 'Electronic & Synthwave'],
        favoriteCreators: ['Nori & Tape', 'Kaelen Vey', 'Artcell'],
        isVerified: true,
      };
    }
    const saved = localStorage.getItem('globalbeat_user_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...parsed,
          favoriteGenres: Array.isArray(parsed.favoriteGenres) ? parsed.favoriteGenres : [],
          favoriteCreators: Array.isArray(parsed.favoriteCreators) ? parsed.favoriteCreators : [],
        };
      } catch {}
    }
    if (params.get('track') || params.get('jam')) {
      return {
        id: `u-guest-${Date.now()}`,
        username: 'listener',
        displayName: 'Guest Listener',
        email: 'guest@zunelora.app',
        avatarUrl: DEFAULT_USER_AVATAR,
        bio: 'Listening to a shared link on ZUNELORA.',
        favoriteGenres: ['Lo-Fi & Night Chill', 'Global Pop & R&B'],
        favoriteCreators: ['Tahsan', 'Artcell', 'The Weeknd'],
        isVerified: true,
      };
    }
    return null;
  });

  const [tracks, setTracks] = useState<Track[]>(() => {
    const saved = localStorage.getItem('globalbeat_tracks_v3');
    return saved ? JSON.parse(saved) : INITIAL_TRACKS;
  });

  const [recommendedTracks, setRecommendedTracks] = useState<Track[]>(() => {
    try {
      const savedUser = localStorage.getItem('globalbeat_user_v2');
      if (savedUser) {
        const parsedUser = JSON.parse(savedUser);
        const cached = localStorage.getItem(`globalbeat_recs_v3_${parsedUser.id}`);
        if (cached) return JSON.parse(cached);
      }
    } catch {}
    return [];
  });
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);
  const [handpickedUpdatedAt, setHandpickedUpdatedAt] = useState<number | null>(null);
  const [handpickedBasisLabel, setHandpickedBasisLabel] = useState<string>(
    'Continuously adapting to your taste & live listening'
  );
  const handpickedSeedRef = useRef<number>(0);
  const lastAutoRecRefreshAtRef = useRef<number>(0);

  const [globalSearchResults, setGlobalSearchResults] = useState<Track[]>([]);
  const [isSearchingGlobal, setIsSearchingGlobal] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchCorrectedQuery, setSearchCorrectedQuery] = useState<string | null>(null);
  const [searchQueryInput, setSearchQueryInput] = useState('');
  const [searchInitialMode, setSearchInitialMode] = useState<'title' | 'memory'>('title');

  const [expressionResults, setExpressionResults] = useState<ExpressionMatch[]>([]);
  const [isSearchingExpression, setIsSearchingExpression] = useState(false);
  const [expressionError, setExpressionError] = useState<string | null>(null);

  const [chartTracks, setChartTracks] = useState<Track[]>([]);
  const [isLoadingCharts, setIsLoadingCharts] = useState(false);
  const [chartsUpdatedAt, setChartsUpdatedAt] = useState<number | null>(null);
  const [chartsSourceLabel, setChartsSourceLabel] = useState<string>('Deezer Global Chart · Audius Trending');
  const [chartsError, setChartsError] = useState<string | null>(null);
  const chartsRequestSeqRef = useRef(0);

  const [hypeLeaderboard, setHypeLeaderboard] = useState<Track[]>([]);
  const [hypeMetaById, setHypeMetaById] = useState<Record<string, HypeLeaderboardRowMeta>>({});
  const [hypeActivityFeed, setHypeActivityFeed] = useState<HypeActivityEvent[]>([]);
  const [hypeLiveStatus, setHypeLiveStatus] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [isLoadingHype, setIsLoadingHype] = useState(false);
  const [hypeStats, setHypeStats] = useState<{ updatedAt: number | null; totalSignals: number }>({
    updatedAt: null,
    totalSignals: 0,
  });

  const [recentlyPlayed, setRecentlyPlayed] = useState<Track[]>(() => {
    const saved = localStorage.getItem('globalbeat_recent_v3');
    return saved ? JSON.parse(saved) : [];
  });

  const [listeningHistory, setListeningHistory] = useState<ListeningEvent[]>(() => {
    try {
      const saved = localStorage.getItem('globalbeat_history_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    const saved = localStorage.getItem('globalbeat_playlists_v2');
    return saved ? JSON.parse(saved) : INITIAL_PLAYLISTS;
  });

  const [comments, setComments] = useState<Comment[]>(() => {
    const saved = localStorage.getItem('globalbeat_comments_v2');
    return saved ? JSON.parse(saved) : INITIAL_COMMENTS;
  });

  const [artistProfiles, setArtistProfiles] = useState<Record<string, ArtistProfile>>(() => {
    const saved = localStorage.getItem('globalbeat_artist_profiles_v2');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return {
      'Taylor Swift': {
        id: 'Taylor Swift',
        name: 'Taylor Swift',
        genre: 'Pop / Folk',
        avatarUrl: '/src/assets/images/avatar_studio_portrait_1796479489150.jpg',
        bannerUrl: '/src/assets/images/hero_concert_stage_1796479486847.jpg',
        bio: 'Global streaming icon and storytelling songwriter.',
        followersCount: 145000000,
        monthlyListeners: 85000000,
        isVerified: true,
        topSongIds: ['track-1', 'track-2'],
      },
      'Kaelen Vey': {
        id: 'Kaelen Vey',
        name: 'Kaelen Vey',
        genre: 'Electronic',
        avatarUrl: '/src/assets/images/cover_midnight_vinyl_1796479487604.jpg',
        bannerUrl: '/src/assets/images/hero_concert_stage_1796479486847.jpg',
        bio: 'Pioneering obsidian synthwave and nocturnal electronic architecture.',
        followersCount: 24500,
        monthlyListeners: 182000,
        isVerified: true,
        topSongIds: ['track-1'],
      },
      'Nori & Tape': {
        id: 'Nori & Tape',
        name: 'Nori & Tape',
        genre: 'Lo-Fi',
        avatarUrl: '/src/assets/images/cover_lofi_rain_1796479488137.jpg',
        bannerUrl: '/src/assets/images/hero_concert_stage_1796479486847.jpg',
        bio: 'Analog cassette tape recordings captured live in Ginza coffee bars.',
        followersCount: 38900,
        monthlyListeners: 310000,
        isVerified: true,
        topSongIds: ['track-2'],
      },
    };
  });

  const [followedArtistIds, setFollowedArtistIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('globalbeat_followed_artists_v2');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return ['Taylor Swift', 'Kaelen Vey', 'Nori & Tape'];
  });

  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(null);

  const getOrCreateArtistProfile = (artistName: string): ArtistProfile => {
    const key = artistName.trim();
    if (artistProfiles[key]) return artistProfiles[key];
    if (artistProfiles[artistName]) return artistProfiles[artistName];

    const newProfile: ArtistProfile = {
      id: key,
      name: key,
      genre: 'Independent Creator',
      avatarUrl: DEFAULT_USER_AVATAR,
      bannerUrl: '/src/assets/images/hero_concert_stage_1796479486847.jpg',
      bio: 'Dynamic independent creator and recording artist on ZUNELORA.',
      followersCount: 1250,
      monthlyListeners: 8400,
      isVerified: true,
      topSongIds: [],
    };

    setArtistProfiles((prev) => {
      const next = { ...prev, [key]: newProfile };
      localStorage.setItem('globalbeat_artist_profiles_v2', JSON.stringify(next));
      return next;
    });
    return newProfile;
  };

  const toggleFollowArtist = (artistId: string) => {
    getOrCreateArtistProfile(artistId);
    setFollowedArtistIds((prev) => {
      const isFollowing = prev.includes(artistId);
      const next = isFollowing ? prev.filter((id) => id !== artistId) : [...prev, artistId];
      localStorage.setItem('globalbeat_followed_artists_v2', JSON.stringify(next));

      setArtistProfiles((ap) => {
        const target = ap[artistId];
        if (!target) return ap;
        const updated = {
          ...ap,
          [artistId]: {
            ...target,
            followersCount: isFollowing ? Math.max(0, target.followersCount - 1) : target.followersCount + 1,
          },
        };
        localStorage.setItem('globalbeat_artist_profiles_v2', JSON.stringify(updated));
        return updated;
      });

      return next;
    });
  };

  const [sharingTrack, setSharingTrack] = useState<Track | null>(null);
  const openShareModal = (track: Track) => setSharingTrack(track);
  const closeShareModal = () => setSharingTrack(null);

  const [activeTab, setActiveTab] = useState<string>('home');
  const [selectedTrackDetail, setSelectedTrackDetail] = useState<Track | null>(null);
  const [selectedPlaylistDetail, setSelectedPlaylistDetail] = useState<Playlist | null>(null);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isResolvingStream, setIsResolvingStream] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolumeState] = useState<number>(0.8);
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [isRepeat, setIsRepeat] = useState<boolean>(false);
  const [queue, setQueue] = useState<Track[]>(INITIAL_TRACKS);

  const [eqPreset, setEqPreset] = useState<EQPreset>('flat');
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const pannerNodeRef = useRef<StereoPannerNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const convolverRef = useRef<ConvolverNode | null>(null);

  const [eqBands, setEqBands] = useState({
    subBass: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    brilliance: 0,
  });
  const [isSpatialAudio, setIsSpatialAudio] = useState(false);
  const [isVolumeNormalized, setIsVolumeNormalized] = useState(false);
  const [audioStylePreset, setAudioStylePresetState] = useState<AudioStylePreset>('normal');
  const [playbackSpeed, setPlaybackSpeedState] = useState<number>(1.0);
  const playbackSpeedRef = useRef(playbackSpeed);
  const audioStylePresetRef = useRef(audioStylePreset);
  playbackSpeedRef.current = playbackSpeed;
  audioStylePresetRef.current = audioStylePreset;

  // Enhanced Sleep Timer State
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(() => {
    try {
      const s = localStorage.getItem('zunelora_sleep_mins');
      return s ? Number(s) : null;
    } catch {
      return null;
    }
  });
  const [sleepTimerMode, setSleepTimerModeState] = useState<SleepTimerMode>(() => {
    try {
      return (localStorage.getItem('zunelora_sleep_mode') as SleepTimerMode) || null;
    } catch {
      return null;
    }
  });
  const [sleepTimerTargetTimeMs, setSleepTimerTargetTimeMs] = useState<number | null>(() => {
    try {
      const s = localStorage.getItem('zunelora_sleep_target');
      return s ? Number(s) : null;
    } catch {
      return null;
    }
  });

  const sleepTimerModeRef = useRef<SleepTimerMode>(sleepTimerMode);
  sleepTimerModeRef.current = sleepTimerMode;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytReadyRef = useRef<boolean>(false);
  const pendingYtLoadRef = useRef<{ videoId: string; startSeconds: number } | null>(null);
  const engineModeRef = useRef<'html5' | 'youtube'>('html5');
  const playbackModeRef = useRef<'audio' | 'video'>('audio');
  const currentTrackRef = useRef<Track | null>(null);
  const isRepeatRef = useRef<boolean>(false);
  const volumeRef = useRef<number>(0.8);
  const sleepTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ytWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playRequestSeqRef = useRef<number>(0);
  const rescueWithAudioRef = useRef<() => void>(() => {});
  const ytCandidateIdsRef = useRef<string[]>([]);
  const ytCandidateIndexRef = useRef<number>(0);
  const ytStartSecondsRef = useRef<number>(0);
  const tryNextYtOrRescueRef = useRef<() => void>(() => {});
  const prefetchedTrackIdsRef = useRef<Set<string>>(new Set());
  const externalHoldRef = useRef<boolean>(false);
  const pendingResumeAfterHoldRef = useRef<'html5' | 'youtube' | null>(null);
  const [allowHypeSignals, setAllowHypeSignalsState] = useState<boolean>(true);
  const allowHypeSignalsRef = useRef<boolean>(true);
  const activeChartCountryRef = useRef<string>('global');

  const setAllowHypeSignals = (allowed: boolean) => {
    setAllowHypeSignalsState(allowed);
    allowHypeSignalsRef.current = allowed;
  };

  // Web Audio Graph initialization
  useEffect(() => {
    if (!audioRef.current) return;
    const audio = audioRef.current;

    const initAudioGraph = () => {
      if (audioCtxRef.current) {
        if (audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        return;
      }
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();
        audioCtxRef.current = ctx;

        const source = ctx.createMediaElementSource(audio);
        sourceNodeRef.current = source;

        const f1 = ctx.createBiquadFilter();
        f1.type = 'lowshelf';
        f1.frequency.value = 60;

        const f2 = ctx.createBiquadFilter();
        f2.type = 'peaking';
        f2.frequency.value = 250;
        f2.Q.value = 1.0;

        const f3 = ctx.createBiquadFilter();
        f3.type = 'peaking';
        f3.frequency.value = 1000;
        f3.Q.value = 1.0;

        const f4 = ctx.createBiquadFilter();
        f4.type = 'peaking';
        f4.frequency.value = 4000;
        f4.Q.value = 1.0;

        const f5 = ctx.createBiquadFilter();
        f5.type = 'highshelf';
        f5.frequency.value = 12000;

        filtersRef.current = [f1, f2, f3, f4, f5];

        let lastNode: AudioNode = source;
        for (const f of filtersRef.current) {
          lastNode.connect(f);
          lastNode = f;
        }

        if (ctx.createDynamicsCompressor) {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = 0;
          comp.ratio.value = 1;
          compressorRef.current = comp;
          lastNode.connect(comp);
          lastNode = comp;
        }

        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        const style = audioStylePresetRef.current;
        dryGain.gain.value = style === 'slowed-reverb' ? 0.78 : 1.0;
        wetGain.gain.value = style === 'slowed-reverb' ? 0.56 : style === 'nightcore' ? 0.12 : 0.0;
        dryGainRef.current = dryGain;
        wetGainRef.current = wetGain;

        const mergeTarget: AudioNode = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.destination;
        if ('pan' in mergeTarget) {
          (mergeTarget as StereoPannerNode).pan.value = 0;
          pannerNodeRef.current = mergeTarget as StereoPannerNode;
          mergeTarget.connect(ctx.destination);
        }

        lastNode.connect(dryGain);
        dryGain.connect(mergeTarget);

        if (ctx.createConvolver) {
          const convolver = ctx.createConvolver();
          const impulseLen = Math.floor(ctx.sampleRate * 2.4);
          const irBuffer = ctx.createBuffer(2, impulseLen, ctx.sampleRate);
          const leftData = createReverbImpulseSamples(ctx.sampleRate, 2.4, 2.6);
          const rightData = createReverbImpulseSamples(ctx.sampleRate, 2.4, 2.6);
          irBuffer.copyToChannel(new Float32Array(leftData), 0);
          irBuffer.copyToChannel(new Float32Array(rightData), 1);
          convolver.buffer = irBuffer;
          convolverRef.current = convolver;
          lastNode.connect(convolver);
          convolver.connect(wetGain);
          wetGain.connect(mergeTarget);
        }
      } catch (err) {
        console.error('Web Audio API init error:', err);
      }
    };

    const handlePlay = () => {
      initAudioGraph();
    };

    audio.addEventListener('play', handlePlay);
    return () => {
      audio.removeEventListener('play', handlePlay);
    };
  }, []);

  const [isKaraokeVocalSoften, setIsKaraokeVocalSoften] = useState(false);
  const [isCrossfadeEnabled, setIsCrossfadeEnabled] = useState<boolean>(() => {
    return localStorage.getItem('globalbeat_crossfade_v1') !== 'false';
  });
  const isCrossfadeRef = useRef(isCrossfadeEnabled);
  useEffect(() => {
    isCrossfadeRef.current = isCrossfadeEnabled;
  }, [isCrossfadeEnabled]);

  useEffect(() => {
    if (audioRef.current) {
      const safeRate = Math.max(0.75, Math.min(1.5, playbackSpeed));
      audioRef.current.playbackRate = safeRate;
      const preserve = audioStylePreset === 'normal';
      try {
        (audioRef.current as any).preservesPitch = preserve;
        (audioRef.current as any).mozPreservesPitch = preserve;
        (audioRef.current as any).webkitPreservesPitch = preserve;
      } catch {}
    }
    if (dryGainRef.current && wetGainRef.current) {
      dryGainRef.current.gain.value = audioStylePreset === 'slowed-reverb' ? 0.78 : 1.0;
      wetGainRef.current.gain.value =
        audioStylePreset === 'slowed-reverb' ? 0.56 : audioStylePreset === 'nightcore' ? 0.12 : 0.0;
    }
    if (ytReadyRef.current && ytPlayerRef.current?.setPlaybackRate) {
      try {
        const ytRates = [0.75, 1, 1.25, 1.5];
        const closest = ytRates.reduce((prev, curr) =>
          Math.abs(curr - playbackSpeed) < Math.abs(prev - playbackSpeed) ? curr : prev
        );
        ytPlayerRef.current.setPlaybackRate(closest);
      } catch {}
    }
  }, [playbackSpeed, audioStylePreset]);

  useEffect(() => {
    const filters = filtersRef.current;
    if (filters.length === 5) {
      filters[0].gain.value = eqBands.subBass + (isKaraokeVocalSoften ? 2 : 0);
      filters[1].gain.value = eqBands.bass + (isKaraokeVocalSoften ? 1.5 : 0);
      filters[2].gain.value = isKaraokeVocalSoften ? Math.max(-12, eqBands.mid - 10) : eqBands.mid;
      filters[3].gain.value = isKaraokeVocalSoften ? Math.max(-12, eqBands.treble - 6) : eqBands.treble;
      filters[4].gain.value = eqBands.brilliance + (isKaraokeVocalSoften ? 2 : 0);
    }
  }, [eqBands, isKaraokeVocalSoften]);

  useEffect(() => {
    if (compressorRef.current) {
      compressorRef.current.threshold.value = isVolumeNormalized ? -20 : 0;
      compressorRef.current.ratio.value = isVolumeNormalized ? 6 : 1;
    }
  }, [isVolumeNormalized]);

  const handleSetEqPreset = (preset: EQPreset) => {
    setEqPreset(preset);
    switch (preset) {
      case 'bass':
        setEqBands({ subBass: 8, bass: 6, mid: -1, treble: 2, brilliance: 3 });
        break;
      case 'vocal':
        setEqBands({ subBass: -2, bass: -1, mid: 6, treble: 4, brilliance: 2 });
        break;
      case 'electronic':
        setEqBands({ subBass: 7, bass: 5, mid: -2, treble: 5, brilliance: 6 });
        break;
      case 'latenight':
        setEqBands({ subBass: 4, bass: 3, mid: 0, treble: -2, brilliance: -4 });
        break;
      case 'flat':
      default:
        setEqBands({ subBass: 0, bass: 0, mid: 0, treble: 0, brilliance: 0 });
        break;
    }
  };

  const setEqBand = (band: 'subBass' | 'bass' | 'mid' | 'treble' | 'brilliance', val: number) => {
    setEqPreset('flat');
    setEqBands((prev) => ({ ...prev, [band]: val }));
  };

  const toggleSpatialAudio = () => {
    setIsSpatialAudio((prev) => {
      const next = !prev;
      if (pannerNodeRef.current) {
        pannerNodeRef.current.pan.value = next ? 0.35 : 0;
      }
      return next;
    });
  };

  const toggleVolumeNormalization = () => {
    setIsVolumeNormalized((prev) => !prev);
  };

  const toggleKaraokeVocalSoften = () => {
    setIsKaraokeVocalSoften((prev) => {
      const next = !prev;
      showToast(next ? 'Karaoke vocal-soften enabled' : 'Studio full vocals restored');
      return next;
    });
  };

  const toggleCrossfade = () => {
    setIsCrossfadeEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('globalbeat_crossfade_v1', next ? 'true' : 'false');
      if (!next && audioRef.current) {
        audioRef.current.volume = volumeRef.current;
      }
      showToast(next ? 'Smooth DJ Crossfade On' : 'Smooth DJ Crossfade Off');
      return next;
    });
  };

  const setAudioStylePreset = (preset: AudioStylePreset) => {
    setAudioStylePresetState(preset);
    if (preset === 'slowed-reverb') {
      setPlaybackSpeedState(0.85);
      showToast('Slowed + Reverb Vibe On (0.85x)');
    } else if (preset === 'nightcore') {
      setPlaybackSpeedState(1.22);
      showToast('Nightcore / Sped Up On (1.22x)');
    } else {
      setPlaybackSpeedState(1.0);
      showToast('Studio Normal Speed Restored (1.0x)');
    }
  };

  const setPlaybackSpeed = (speed: number) => {
    const clamped = Math.max(0.75, Math.min(1.5, Math.round(speed * 100) / 100));
    setPlaybackSpeedState(clamped);
  };

  const pausePlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (ytReadyRef.current && ytPlayerRef.current?.pauseVideo) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {}
    }
    setIsPlaying(false);
  };

  const resetSleepTimerState = () => {
    if (sleepTimeoutRef.current) {
      clearTimeout(sleepTimeoutRef.current);
      sleepTimeoutRef.current = null;
    }
    setSleepTimerMinutes(null);
    setSleepTimerModeState(null);
    setSleepTimerTargetTimeMs(null);
    try {
      localStorage.removeItem('zunelora_sleep_mins');
      localStorage.removeItem('zunelora_sleep_mode');
      localStorage.removeItem('zunelora_sleep_target');
    } catch {}
  };

  const setSleepTimer = (mins: number | null) => {
    if (sleepTimeoutRef.current) {
      clearTimeout(sleepTimeoutRef.current);
      sleepTimeoutRef.current = null;
    }
    setSleepTimerMinutes(mins);
    if (mins && mins > 0) {
      setSleepTimerModeState('duration');
      const target = Date.now() + mins * 60 * 1000;
      setSleepTimerTargetTimeMs(target);
      try {
        localStorage.setItem('zunelora_sleep_mins', String(mins));
        localStorage.setItem('zunelora_sleep_mode', 'duration');
        localStorage.setItem('zunelora_sleep_target', String(target));
      } catch {}
      showToast(uiLang === 'bn' ? `স্লিপ টাইমার: ${mins} মিনিট পর বন্ধ হবে` : `Sleep timer set for ${mins} mins`);

      sleepTimeoutRef.current = setTimeout(() => {
        pausePlayback();
        resetSleepTimerState();
        showToast(uiLang === 'bn' ? 'স্লিপ টাইমার শেষ। গান বন্ধ করা হয়েছে।' : 'Sleep timer finished. Playback stopped.');
      }, mins * 60 * 1000);
    } else {
      resetSleepTimerState();
      showToast(uiLang === 'bn' ? 'স্লিপ টাইমার বন্ধ করা হয়েছে' : 'Sleep timer turned off');
    }
  };

  const setSleepTimerMode = (mode: SleepTimerMode) => {
    setSleepTimerModeState(mode);
    if (mode === 'end_of_track') {
      if (sleepTimeoutRef.current) {
        clearTimeout(sleepTimeoutRef.current);
        sleepTimeoutRef.current = null;
      }
      setSleepTimerMinutes(null);
      setSleepTimerTargetTimeMs(null);
      try {
        localStorage.setItem('zunelora_sleep_mode', 'end_of_track');
        localStorage.removeItem('zunelora_sleep_mins');
        localStorage.removeItem('zunelora_sleep_target');
      } catch {}
      showToast(uiLang === 'bn' ? 'বর্তমান গান শেষে বন্ধ হবে' : 'Playback will pause at end of track');
    } else if (mode === 'duration') {
      setSleepTimer(sleepTimerMinutes || 15);
    } else {
      setSleepTimer(null);
    }
  };

  // Restore active sleep timer countdown on reload if still within duration
  useEffect(() => {
    if (sleepTimerTargetTimeMs && sleepTimerMode === 'duration') {
      const remaining = sleepTimerTargetTimeMs - Date.now();
      if (remaining <= 0) {
        resetSleepTimerState();
      } else {
        sleepTimeoutRef.current = setTimeout(() => {
          pausePlayback();
          resetSleepTimerState();
          showToast(uiLang === 'bn' ? 'স্লিপ টাইমার শেষ। গান বন্ধ করা হয়েছে।' : 'Sleep timer finished. Playback stopped.');
        }, remaining);
      }
    }
  }, []);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => setToastMessage(null), 2600);
  };
  const dismissToast = () => setToastMessage(null);

  const [isAutoRadioEnabled, setIsAutoRadioEnabled] = useState<boolean>(() => {
    return localStorage.getItem('globalbeat_autoradio_v1') !== 'false';
  });
  const toggleAutoRadio = () => {
    setIsAutoRadioEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('globalbeat_autoradio_v1', String(next));
      showToast(next ? 'Infinite Radio On — music never stops' : 'Infinite Radio Off');
      return next;
    });
  };

  const [isDataSaver, setIsDataSaver] = useState<boolean>(() => {
    return localStorage.getItem('globalbeat_datasaver_v1') === 'true';
  });
  const isDataSaverRef = useRef(isDataSaver);
  isDataSaverRef.current = isDataSaver;
  const toggleDataSaver = () => {
    setIsDataSaver((prev) => {
      const next = !prev;
      localStorage.setItem('globalbeat_datasaver_v1', String(next));
      showToast(next ? 'Data Saver On — next-song preloading paused' : 'Data Saver Off — instant preloading active');
      return next;
    });
  };

  const [activeMoodLabel, setActiveMoodLabel] = useState<string | null>(null);

  const [ambientSound, setAmbientSoundState] = useState<AmbientSoundType>('none');
  const [ambientVolume, setAmbientVolumeState] = useState<number>(0.25);

  const setAmbientSound = (sound: AmbientSoundType) => {
    setAmbientSoundState(sound);
    ambientSoundEngine.setSound(sound, ambientVolume);
    if (sound !== 'none') {
      const labels: Record<Exclude<AmbientSoundType, 'none'>, string> = {
        rain: 'Soft Rain texture blended in',
        vinyl: 'Warm Vinyl atmosphere on',
        night: 'Midnight Room depth on',
      };
      showToast(labels[sound]);
    }
  };

  const setAmbientVolume = (vol: number) => {
    setAmbientVolumeState(vol);
    ambientSoundEngine.setVolume(vol);
  };

  const [resumableSession, setResumableSession] = useState<{ track: Track; position: number } | null>(() => {
    try {
      const raw = localStorage.getItem('globalbeat_resume_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.track?.id && parsed?.track?.title) return parsed;
    } catch {}
    return null;
  });

  const [playbackMode, setPlaybackMode] = useState<'audio' | 'video'>('audio');
  const [videoBlockedNotice, setVideoBlockedNotice] = useState<string | null>(null);
  const [isCinemaOpen, setIsCinemaOpen] = useState(false);
  const [activeYoutubeId, setActiveYoutubeId] = useState<string | null>(null);

  const [siteLang, setSiteLangState] = useState<string>(() => {
    try {
      const savedSite = localStorage.getItem('globalbeat_site_lang_v1');
      if (savedSite) return findWorldLanguage(savedSite).code;
      const savedLegacy = localStorage.getItem('globalbeat_lang_v1');
      if (savedLegacy === 'bn' || savedLegacy === 'en') return savedLegacy;
      if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('bn')) {
        return 'bn';
      }
    } catch {}
    return 'en';
  });
  const [isTranslatingSite, setIsTranslatingSite] = useState(false);

  const [uiLang, setUiLangState] = useState<'en' | 'bn'>(() =>
    siteLang === 'bn' ? 'bn' : 'en'
  );

  const setSiteLang = (code: string) => {
    const resolved = findWorldLanguage(code).code;
    setSiteLangState(resolved);
    const nextUiLang: 'en' | 'bn' = resolved === 'bn' ? 'bn' : 'en';
    setUiLangState(nextUiLang);
    try {
      localStorage.setItem('globalbeat_site_lang_v1', resolved);
      localStorage.setItem('globalbeat_lang_v1', nextUiLang);
    } catch {}
  };

  const setUiLang = (lang: 'en' | 'bn') => {
    setSiteLang(lang);
  };

  useEffect(() => {
    const langObj = findWorldLanguage(siteLang);
    return applyLiveSiteTranslation(langObj, setIsTranslatingSite);
  }, [siteLang]);

  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [isDrivingMode, setIsDrivingMode] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<number | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const cloudReadyRef = useRef(false);
  const profileExistsInCloudRef = useRef(false);
  const libraryExistsInCloudRef = useRef(false);
  const cloudSyncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastSyncedProfileJsonRef = useRef<string>('');
  const lastSyncedLibraryJsonRef = useRef<string>('');

  const [jamRoom, setJamRoom] = useState<JamRoomState | null>(null);
  const [isJamHost, setIsJamHost] = useState(false);
  const [isJamModalOpen, setIsJamModalOpen] = useState(false);
  const jamRoomRef = useRef<JamRoomState | null>(null);
  const isJamHostRef = useRef(false);
  const currentTimeRef = useRef(0);
  const crossfadeFadeInTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);
  useEffect(() => {
    jamRoomRef.current = jamRoom;
  }, [jamRoom]);
  useEffect(() => {
    isJamHostRef.current = isJamHost;
  }, [isJamHost]);

  const [isGeneratingAI, setIsGeneratingAI] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [offlineRecords, setOfflineRecords] = useState<OfflineTrackMeta[]>([]);
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<Record<string, number>>({});
  const [offlineStorageSummary, setOfflineStorageSummary] = useState<OfflineStorageSummary>({
    trackBytes: 0,
    usedBytes: 0,
    quotaBytes: null,
    count: 0,
  });
  const [offlineError, setOfflineError] = useState<string | null>(null);

  currentTrackRef.current = currentTrack;
  isRepeatRef.current = isRepeat;
  volumeRef.current = volume;
  playbackModeRef.current = playbackMode;

  const isAutoRadioRef = useRef<boolean>(isAutoRadioEnabled);
  isAutoRadioRef.current = isAutoRadioEnabled;

  const upsertKnownTrack = (track: Track): Track => {
    let resolved = track;
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === track.id);
      if (idx >= 0) {
        resolved = prev[idx];
        return prev;
      }
      return [track, ...prev];
    });
    return resolved;
  };

  const playNextRef = useRef<() => void>(() => {});

  const destroyHls = () => {
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {}
      hlsRef.current = null;
    }
  };

  const clearYtWatchdog = () => {
    if (ytWatchdogRef.current) {
      clearTimeout(ytWatchdogRef.current);
      ytWatchdogRef.current = null;
    }
  };

  const refreshOfflineVault = async () => {
    const records = await getAllOfflineMeta();
    setOfflineRecords(records);
    const summary = await getOfflineStorageSummary(records);
    setOfflineStorageSummary(summary);
  };

  useEffect(() => {
    refreshOfflineVault();
  }, []);

  // Initialize HTML5 Audio Element with CORS enabled
  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.crossOrigin = 'anonymous';
      audioRef.current.preload = 'metadata';
    }
    const audio = audioRef.current;

    const handleTimeUpdate = () => {
      if (engineModeRef.current === 'html5') {
        const cur = audio.currentTime || 0;
        const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
        setCurrentTime(cur);
        if (!audio.paused) {
          flushActiveListenSeconds(cur);
        }

        if (isCrossfadeRef.current && !isRepeatRef.current && dur > 15 && !crossfadeFadeInTimerRef.current) {
          const remaining = dur - cur;
          if (remaining > 0 && remaining <= 3.5) {
            const ramp = Math.max(0.08, remaining / 3.5);
            audio.volume = Math.max(0, Math.min(1, volumeRef.current * ramp));
          } else {
            audio.volume = volumeRef.current;
          }
        }
      }
    };
    const handleLoadedMetadata = () => {
      if (engineModeRef.current === 'html5' && Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const handlePlaying = () => {
      if (engineModeRef.current === 'html5') {
        setIsPlaying(true);
        if (isCrossfadeRef.current && audio.currentTime < 1.5) {
          if (crossfadeFadeInTimerRef.current) clearInterval(crossfadeFadeInTimerRef.current);
          const targetVol = volumeRef.current;
          audio.volume = Math.min(targetVol, Math.max(0.08, targetVol * 0.15));
          let step = 0;
          crossfadeFadeInTimerRef.current = setInterval(() => {
            step += 1;
            const ratio = Math.min(1, 0.15 + step * 0.12);
            audio.volume = targetVol * ratio;
            if (ratio >= 1 && crossfadeFadeInTimerRef.current) {
              clearInterval(crossfadeFadeInTimerRef.current);
              crossfadeFadeInTimerRef.current = null;
            }
          }, 160);
        }
      }
    };
    const handlePause = () => {
      if (engineModeRef.current === 'html5') {
        setIsPlaying(false);
      }
    };
    const handleEnded = () => {
      if (engineModeRef.current !== 'html5') return;
      // Sleep timer end-of-track check
      if (sleepTimerModeRef.current === 'end_of_track') {
        pausePlayback();
        resetSleepTimerState();
        showToast(uiLang === 'bn' ? 'বর্তমান গান শেষ। স্লিপ টাইমার দ্বারা প্লেব্যাক বন্ধ।' : 'Track ended. Sleep timer stopped playback.');
        return;
      }
      if (isRepeatRef.current) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        playNextRef.current();
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('playing', handlePlaying);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('playing', handlePlaying);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      destroyHls();
      clearYtWatchdog();
    };
  }, [uiLang]);

  // Initialize YouTube IFrame Player API for Video Mode
  useEffect(() => {
    const createYTPlayer = () => {
      if (ytPlayerRef.current || !window.YT?.Player) return;
      const hostEl = document.getElementById('globalbeat-yt-embed');
      if (!hostEl) return;

      ytPlayerRef.current = new window.YT.Player('globalbeat-yt-embed', {
        host: 'https://www.youtube-nocookie.com',
        height: '100%',
        width: '100%',
        playerVars: {
          autoplay: 1,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        },
        events: {
          onReady: (event: any) => {
            ytReadyRef.current = true;
            event.target.setVolume(Math.round(volumeRef.current * 100));
            if (pendingYtLoadRef.current) {
              const { videoId, startSeconds } = pendingYtLoadRef.current;
              pendingYtLoadRef.current = null;
              if (externalHoldRef.current) {
                event.target.cueVideoById({ videoId, startSeconds });
                pendingResumeAfterHoldRef.current = 'youtube';
                setIsPlaying(false);
              } else {
                event.target.loadVideoById({ videoId, startSeconds });
              }
            }
          },
          onStateChange: (event: any) => {
            if (engineModeRef.current !== 'youtube') return;
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;
            if (event.data === YTState.PLAYING) {
              clearYtWatchdog();
              setVideoBlockedNotice(null);
              setIsPlaying(true);
              const d = event.target.getDuration?.() || 0;
              if (d > 0) setDuration(d);
            } else if (event.data === YTState.BUFFERING) {
              clearYtWatchdog();
              setVideoBlockedNotice(null);
            } else if (event.data === YTState.PAUSED) {
              setIsPlaying(false);
            } else if (event.data === YTState.ENDED) {
              if (sleepTimerModeRef.current === 'end_of_track') {
                pausePlayback();
                resetSleepTimerState();
                showToast(uiLang === 'bn' ? 'বর্তমান গান শেষ। স্লিপ টাইমার দ্বারা প্লেব্যাক বন্ধ।' : 'Track ended. Sleep timer stopped playback.');
                return;
              }
              if (isRepeatRef.current) {
                event.target.seekTo(0, true);
                event.target.playVideo();
              } else {
                playNextRef.current();
              }
            }
          },
          onError: () => {
            clearYtWatchdog();
            if (engineModeRef.current !== 'youtube') return;
            tryNextYtOrRescueRef.current();
          },
        },
      });
    };

    if (window.YT?.Player) {
      createYTPlayer();
    } else {
      window.onYouTubeIframeAPIReady = () => {
        createYTPlayer();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.body.appendChild(tag);
      }
    }

    const timer = setInterval(() => {
      if (engineModeRef.current === 'youtube' && ytReadyRef.current && ytPlayerRef.current) {
        try {
          const t = ytPlayerRef.current.getCurrentTime?.() || 0;
          const d = ytPlayerRef.current.getDuration?.() || 0;
          setCurrentTime(t);
          if (d > 0) setDuration(d);
          flushActiveListenSeconds(t);
        } catch {}
      }
    }, 120);

    return () => clearInterval(timer);
  }, [uiLang]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
    if (ytReadyRef.current && ytPlayerRef.current?.setVolume) {
      try {
        ytPlayerRef.current.setVolume(Math.round(volume * 100));
      } catch {}
    }
  }, [volume]);

  useEffect(() => {
    const liked = tracks.filter((t) => t.isLiked);
    const nonLiked = tracks.filter((t) => !t.isLiked);
    const toPersist = [...liked, ...nonLiked].slice(0, 60);
    localStorage.setItem('globalbeat_tracks_v3', JSON.stringify(toPersist));
  }, [tracks]);

  useEffect(() => {
    localStorage.setItem('globalbeat_playlists_v2', JSON.stringify(playlists));
  }, [playlists]);

  useEffect(() => {
    localStorage.setItem('globalbeat_comments_v2', JSON.stringify(comments));
  }, [comments]);

  useEffect(() => {
    localStorage.setItem('globalbeat_recent_v3', JSON.stringify(recentlyPlayed.slice(0, 20)));
  }, [recentlyPlayed]);

  useEffect(() => {
    localStorage.setItem('globalbeat_history_v1', JSON.stringify(listeningHistory.slice(0, 1500)));
  }, [listeningHistory]);

  useEffect(() => {
    if (user) {
      localStorage.setItem('globalbeat_user_v2', JSON.stringify(user));
    } else {
      localStorage.removeItem('globalbeat_user_v2');
    }
  }, [user]);

  const readAccountsRegistry = (): StoredAccount[] => {
    try {
      const raw = localStorage.getItem('globalbeat_accounts_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const writeAccountsRegistry = (accounts: StoredAccount[]) => {
    localStorage.setItem('globalbeat_accounts_v1', JSON.stringify(accounts));
  };

  const categoryQueryLookup: Record<string, string> = Object.fromEntries(
    MUSIC_CATEGORIES.map((c) => [c.label, c.searchQuery])
  );

  const tracksRef = useRef<Track[]>(tracks);
  tracksRef.current = tracks;
  const listeningHistoryRef = useRef<ListeningEvent[]>(listeningHistory);
  listeningHistoryRef.current = listeningHistory;
  const followedArtistsRef = useRef<string[]>(followedArtistIds);
  followedArtistsRef.current = followedArtistIds;
  const activeListenEventRef = useRef<{ id: string; maxDuration: number; lastFlushAtMs: number; lastSec: number } | null>(null);

  const flushActiveListenSeconds = (elapsedSeconds: number, force = false) => {
    const active = activeListenEventRef.current;
    if (!active) return;
    const safeSec = Math.max(0, Math.floor(Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0));
    if (safeSec <= active.lastSec) return;
    const now = Date.now();
    if (!force && now - active.lastFlushAtMs < 4000) return;
    active.lastFlushAtMs = now;
    active.lastSec = safeSec;
    setListeningHistory((prev) => {
      const next = updateListeningEventDuration(prev, active.id, safeSec, active.maxDuration);
      if (next !== prev) {
        listeningHistoryRef.current = next;
      }
      return next;
    });
  };

  const mergeUserLikedState = (incoming: Track[]): Track[] => {
    const likedMap = new Map<string, Track>();
    for (const t of tracksRef.current) {
      if (t.isLiked) likedMap.set(t.id, t);
    }
    return incoming.map((t) => {
      const localLiked = likedMap.get(t.id);
      if (!localLiked) return t;
      return {
        ...t,
        isLiked: true,
        likesCount: Math.max(t.likesCount, localLiked.likesCount),
        hypeCount: Math.max(t.hypeCount, localLiked.hypeCount),
      };
    });
  };

  const loadPersonalizedRecommendations = async (
    targetUser: User | null = user,
    options: { silent?: boolean; force?: boolean } = {}
  ) => {
    if (!targetUser) return;
    const { silent = false, force = false } = options;
    if (!silent) setIsLoadingRecommendations(true);
    try {
      handpickedSeedRef.current += 1;
      const circadian = getCircadianState();
      const likedTracks = tracksRef.current.filter((t) => t.isLiked);
      const { queries, basisLabel } = buildAdaptiveRecommendationQueries({
        favoriteGenres: targetUser.favoriteGenres || [],
        favoriteCreators: targetUser.favoriteCreators || [],
        categoryQueryLookup,
        listeningHistory: listeningHistoryRef.current,
        likedTracks,
        followedArtistNames: followedArtistsRef.current,
        circadianWindow: circadian.windowId,
        seedIndex: handpickedSeedRef.current,
      });
      setHandpickedBasisLabel(basisLabel);

      const url = `/api/music/for-you?queries=${encodeURIComponent(queries.join('||'))}&seed=${
        handpickedSeedRef.current
      }${force ? '&refresh=1' : ''}`;
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok && Array.isArray(data.tracks)) {
        const ranked = rankTracksForUserAdaptive(mergeUserLikedState(data.tracks), {
          favoriteGenres: targetUser.favoriteGenres || [],
          favoriteCreators: targetUser.favoriteCreators || [],
          listeningHistory: listeningHistoryRef.current,
          likedTracks,
        });
        setRecommendedTracks(ranked);
        setHandpickedUpdatedAt(typeof data.updatedAt === 'number' ? data.updatedAt : Date.now());
        lastAutoRecRefreshAtRef.current = Date.now();
        try {
          localStorage.setItem(`globalbeat_recs_v3_${targetUser.id}`, JSON.stringify(ranked));
        } catch {}
      }
    } catch {
    } finally {
      if (!silent) setIsLoadingRecommendations(false);
    }
  };

  const applyHypeSnapshot = (data: any) => {
    if (!data || !Array.isArray(data.tracks)) return;
    const mergedTracks = mergeUserLikedState(data.tracks);
    setHypeLeaderboard(mergedTracks);

    if (Array.isArray(data.entries)) {
      const nextMeta: Record<string, HypeLeaderboardRowMeta> = {};
      for (const row of data.entries) {
        if (row?.id) nextMeta[row.id] = row;
      }
      setHypeMetaById(nextMeta);
    }

    if (Array.isArray(data.activityFeed)) {
      setHypeActivityFeed(data.activityFeed.slice(0, 12));
    }

    setHypeStats({
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
      totalSignals: typeof data.totalSignals === 'number' ? data.totalSignals : 0,
    });

    const overlayEntries = mergedTracks.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      hypeCount: t.hypeCount,
      likesCount: t.likesCount,
    }));
    setChartTracks((prev) => applyLiveSignalCountsToTracks(prev, overlayEntries));
  };

  const loadHypeLeaderboard = async (options: { silent?: boolean; refresh?: boolean } = {}) => {
    const { silent = false, refresh = false } = options;
    if (!silent) setIsLoadingHype(true);
    try {
      const res = await fetch(`/api/music/hype-leaderboard${refresh ? '?refresh=1' : ''}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.tracks)) {
        applyHypeSnapshot(data);
      }
    } catch {
    } finally {
      if (!silent) setIsLoadingHype(false);
    }
  };

  const postMusicSignal = async (
    trackObj: Track | null | undefined,
    action: 'play' | 'like' | 'unlike' | 'hype'
  ) => {
    if (!trackObj || !trackObj.id || trackObj.id.startsWith('local-')) return;
    if (action === 'hype' && !allowHypeSignalsRef.current) return;
    try {
      const res = await fetch('/api/music/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track: trackObj, action }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.hypeCount === 'number' && typeof data.likesCount === 'number') {
        const applyAuthoritativeCounts = (list: Track[]) =>
          list.map((t) =>
            t.id === trackObj.id || t.id === data.id
              ? { ...t, hypeCount: data.hypeCount, likesCount: data.likesCount }
              : t
          );
        setChartTracks(applyAuthoritativeCounts);
        setRecommendedTracks(applyAuthoritativeCounts);
        setHypeLeaderboard(applyAuthoritativeCounts);
        if (Array.isArray(data.activityFeed)) {
          setHypeActivityFeed(data.activityFeed.slice(0, 12));
        }
        if (typeof data.updatedAt === 'number') {
          setHypeStats((prev) => ({
            updatedAt: data.updatedAt,
            totalSignals: typeof data.totalSignals === 'number' ? data.totalSignals : prev.totalSignals + 1,
          }));
        }
      }
    } catch {}
  };

  useEffect(() => {
    loadHypeLeaderboard({ silent: true });
    if (user && recommendedTracks.length === 0) {
      loadPersonalizedRecommendations(user);
    }
  }, [user?.id]);

  // Real-time Server-Sent Events subscription for instant Hype Leaderboard & Chart signal updates
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    let disposed = false;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 2500;

    const connect = () => {
      if (disposed) return;
      if (es) {
        try {
          es.close();
        } catch {}
      }
      setHypeLiveStatus((prev) => (prev === 'live' ? 'reconnecting' : 'connecting'));
      try {
        es = new EventSource('/api/music/hype-stream');
        es.onopen = () => {
          retryDelay = 2500;
          if (!disposed) setHypeLiveStatus('live');
        };
        es.addEventListener('hype', (evt: Event) => {
          if (disposed) return;
          try {
            const parsed = JSON.parse((evt as MessageEvent).data);
            applyHypeSnapshot(parsed);
            setHypeLiveStatus('live');
          } catch {}
        });
        es.addEventListener('chartsSync', () => {
          if (disposed) return;
          loadGlobalCharts(activeChartCountryRef.current || 'global', { silent: true, force: true });
        });
        es.addEventListener('flags', (evt: Event) => {
          if (disposed) return;
          try {
            const parsed = JSON.parse((evt as MessageEvent).data);
            if (typeof parsed?.allowHypeSignals === 'boolean') {
              setAllowHypeSignals(parsed.allowHypeSignals);
            }
          } catch {}
        });
        es.onerror = () => {
          if (disposed) return;
          setHypeLiveStatus('reconnecting');
          try {
            es?.close();
          } catch {}
          es = null;
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connect, retryDelay);
          retryDelay = Math.min(15_000, Math.round(retryDelay * 1.6));
        };
      } catch {
        setHypeLiveStatus('reconnecting');
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connect, retryDelay);
      }
    };

    const onOnline = () => {
      if (!es) connect();
    };
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden && !es) {
        connect();
      }
    };

    connect();
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (es) {
        try {
          es.close();
        } catch {}
      }
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadPersonalizedRecommendations(user, { silent: true });
    }, 4 * 60_000);

    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        if (Date.now() - lastAutoRecRefreshAtRef.current > 2 * 60_000) {
          loadPersonalizedRecommendations(user, { silent: true });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user?.id]);

  const signUp = (payload: SignUpPayload): { ok: boolean; error?: string } => {
    const emailLower = payload.email.trim().toLowerCase();
    const accounts = readAccountsRegistry();
    if (accounts.some((a) => a.email.toLowerCase() === emailLower)) {
      return { ok: false, error: 'An account with this email already exists. Please Sign In instead.' };
    }

    const newAccount: StoredAccount = {
      id: `u-${Date.now()}`,
      email: emailLower,
      password: payload.password,
      username: payload.username.trim().replace(/^@/, ''),
      displayName: payload.displayName.trim(),
      avatarUrl: DEFAULT_USER_AVATAR,
      bio: `Listener tuned into ${payload.favoriteGenres.slice(0, 3).join(', ') || 'global soundscapes'}.`,
      favoriteGenres: payload.favoriteGenres,
      favoriteCreators: payload.favoriteCreators,
    };

    writeAccountsRegistry([newAccount, ...accounts]);

    const loggedUser: User = {
      id: newAccount.id,
      username: newAccount.username,
      displayName: newAccount.displayName,
      email: newAccount.email,
      avatarUrl: newAccount.avatarUrl,
      bio: newAccount.bio,
      favoriteGenres: newAccount.favoriteGenres,
      favoriteCreators: newAccount.favoriteCreators,
      isVerified: true,
    };

    setRecommendedTracks([]);
    setActiveTab('home');
    setUser(loggedUser);
    loadPersonalizedRecommendations(loggedUser);
    return { ok: true };
  };

  const signIn = (email: string, password: string): { ok: boolean; error?: string } => {
    const emailLower = email.trim().toLowerCase();
    if (!emailLower || !password) {
      return { ok: false, error: 'Please enter both your email and password.' };
    }
    const accounts = readAccountsRegistry();
    const match = accounts.find((a) => a.email.toLowerCase() === emailLower);
    if (!match) {
      return {
        ok: false,
        error: 'No account found for this email. Switch to Create Account to personalize your feed.',
      };
    }
    if (match.password !== password) {
      return { ok: false, error: 'Incorrect password. Please try again.' };
    }

    const loggedUser: User = {
      id: match.id,
      username: match.username,
      displayName: match.displayName,
      email: match.email,
      avatarUrl: match.avatarUrl,
      bio: match.bio,
      favoriteGenres: match.favoriteGenres || [],
      favoriteCreators: match.favoriteCreators || [],
      isVerified: true,
    };

    let cachedRecs: Track[] = [];
    try {
      const raw = localStorage.getItem(`globalbeat_recs_v3_${loggedUser.id}`);
      if (raw) cachedRecs = JSON.parse(raw);
    } catch {
      cachedRecs = [];
    }
    setRecommendedTracks(cachedRecs);
    setActiveTab('home');
    setUser(loggedUser);
    loadPersonalizedRecommendations(loggedUser);
    return { ok: true };
  };

  const continueAsGuest = (
    categories: string[] = ['Lo-Fi & Night Chill', 'Bangla Romantic & Adhunik', 'Global Pop & R&B'],
    creators: string[] = ['Taylor Swift', 'Tahsan', 'The Weeknd']
  ) => {
    const guestUser: User = {
      id: `u-guest-${Date.now()}`,
      username: 'listener',
      displayName: 'Studio Listener',
      email: 'guest@zunelora.app',
      avatarUrl: DEFAULT_USER_AVATAR,
      bio: 'Tuning into global sounds in Studio Mode.',
      favoriteGenres: categories.length > 0 ? categories : ['Lo-Fi & Night Chill'],
      favoriteCreators: creators.length > 0 ? creators : ['Taylor Swift', 'Tahsan'],
      isVerified: true,
    };
    setRecommendedTracks([]);
    setActiveTab('home');
    setUser(guestUser);
    loadPersonalizedRecommendations(guestUser);
    showToast('Welcome to your live stage!');
  };

  const latestCloudSnapshotRef = useRef({
    user,
    tracks,
    playlists,
    listeningHistory,
    followedArtistIds,
    uiLang,
    siteLang,
    isDataSaver,
  });
  useEffect(() => {
    latestCloudSnapshotRef.current = {
      user,
      tracks,
      playlists,
      listeningHistory,
      followedArtistIds,
      uiLang,
      siteLang,
      isDataSaver,
    };
  }, [user, tracks, playlists, listeningHistory, followedArtistIds, uiLang, siteLang, isDataSaver]);

  const executeSerializedCloudWrite = async (
    uid: string,
    explicitToast: boolean,
    overrideUser?: User | null
  ): Promise<void> => {
    const snapState = latestCloudSnapshotRef.current;
    const activeUser = overrideUser || snapState.user;
    if (!uid || !activeUser) return;
    if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
      return;
    }

    setIsSyncingCloud(true);
    setCloudSyncError(null);
    try {
      const profileRef = doc(db, 'users', uid);
      const profileEditable = buildCloudProfilePayload(
        activeUser,
        snapState.uiLang,
        snapState.siteLang,
        snapState.isDataSaver,
        DEFAULT_USER_AVATAR
      );
      const profileFingerprint = JSON.stringify(profileEditable);

      if (!profileExistsInCloudRef.current) {
        try {
          const checkSnap = await getDoc(profileRef);
          profileExistsInCloudRef.current = checkSnap.exists();
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }
      }

      if (!auth.currentUser || auth.currentUser.uid !== uid) return;

      if (!profileExistsInCloudRef.current || lastSyncedProfileJsonRef.current !== profileFingerprint || explicitToast) {
        if (profileExistsInCloudRef.current) {
          try {
            await updateDoc(profileRef, {
              ...profileEditable,
              updatedAt: serverTimestamp(),
            });
          } catch (err: any) {
            if (err?.code === 'not-found') {
              try {
                await setDoc(profileRef, {
                  uid,
                  ...profileEditable,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                profileExistsInCloudRef.current = true;
              } catch (createErr) {
                handleFirestoreError(createErr, OperationType.CREATE, `users/${uid}`);
              }
            } else {
              handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
            }
          }
        } else {
          try {
            await setDoc(profileRef, {
              uid,
              ...profileEditable,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            profileExistsInCloudRef.current = true;
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
          }
        }
        lastSyncedProfileJsonRef.current = profileFingerprint;
      }

      if (!auth.currentUser || auth.currentUser.uid !== uid) return;

      const libRef = doc(db, 'users', uid, 'library', 'state');
      const libEditable = buildCloudLibraryPayload(
        snapState.tracks,
        snapState.playlists,
        snapState.listeningHistory,
        snapState.followedArtistIds
      );
      const libFingerprint = JSON.stringify(libEditable);

      if (!libraryExistsInCloudRef.current) {
        try {
          const checkLibSnap = await getDoc(libRef);
          libraryExistsInCloudRef.current = checkLibSnap.exists();
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${uid}/library/state`);
        }
      }

      if (!auth.currentUser || auth.currentUser.uid !== uid) return;

      if (!libraryExistsInCloudRef.current || lastSyncedLibraryJsonRef.current !== libFingerprint || explicitToast) {
        if (libraryExistsInCloudRef.current) {
          try {
            await updateDoc(libRef, {
              ...libEditable,
              updatedAt: serverTimestamp(),
            });
          } catch (err: any) {
            if (err?.code === 'not-found') {
              try {
                await setDoc(libRef, {
                  ownerId: uid,
                  ...libEditable,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                libraryExistsInCloudRef.current = true;
              } catch (createErr) {
                handleFirestoreError(createErr, OperationType.CREATE, `users/${uid}/library/state`);
              }
            } else {
              handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/library/state`);
            }
          }
        } else {
          try {
            await setDoc(libRef, {
              ownerId: uid,
              ...libEditable,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            libraryExistsInCloudRef.current = true;
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${uid}/library/state`);
          }
        }
        lastSyncedLibraryJsonRef.current = libFingerprint;
      }

      setCloudLastSyncedAt(Date.now());
      if (explicitToast) {
        showToast(snapState.uiLang === 'bn' ? 'ক্লাউডে সব সেভ হয়েছে!' : 'Synced to Cloud!');
      }
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const pushStateToFirestore = (
    uid: string,
    explicitToast = false,
    overrideUser?: User | null
  ): Promise<void> => {
    const task = cloudSyncQueueRef.current.then(() =>
      executeSerializedCloudWrite(uid, explicitToast, overrideUser)
    );
    cloudSyncQueueRef.current = task.catch(() => {});
    return task;
  };

  const extractFriendlySyncError = (err: unknown): string => {
    const fallback = 'Cloud Sync encountered a temporary issue. Please try again.';
    if (!(err instanceof Error)) return fallback;
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota')) {
          return 'Firestore daily quota reached; syncing will resume automatically after reset.';
        }
        return `Cloud Sync notice: ${parsed.error}`;
      }
    } catch {}
    return err.message || fallback;
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || fbUser.isAnonymous || !fbUser.emailVerified) {
        setFirebaseUid(null);
        cloudReadyRef.current = false;
        profileExistsInCloudRef.current = false;
        libraryExistsInCloudRef.current = false;
        lastSyncedProfileJsonRef.current = '';
        lastSyncedLibraryJsonRef.current = '';
        setCloudSyncError(null);
        return;
      }

      const uid = fbUser.uid;
      setFirebaseUid(uid);
      cloudReadyRef.current = false;
      setCloudSyncError(null);

      try {
        let profileSnap;
        try {
          profileSnap = await getDoc(doc(db, 'users', uid));
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        }

        let libSnap;
        try {
          libSnap = await getDoc(doc(db, 'users', uid, 'library', 'state'));
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${uid}/library/state`);
        }

        profileExistsInCloudRef.current = Boolean(profileSnap?.exists());
        libraryExistsInCloudRef.current = Boolean(libSnap?.exists());

        let resolvedUser: User | null = latestCloudSnapshotRef.current.user;

        if (profileSnap?.exists()) {
          const p = profileSnap.data() as Record<string, any>;
          const cloudUser: User = {
            id: uid,
            username: sanitizeHandleForCloud(String(p.username || 'listener')),
            displayName: String(p.displayName || fbUser.displayName || 'Listener'),
            email: fbUser.email || 'google@zunelora.app',
            avatarUrl: sanitizeAvatarForCloud(
              String(p.avatarUrl || fbUser.photoURL || ''),
              DEFAULT_USER_AVATAR
            ),
            bio: String(p.bio || 'Synced listener on ZUNELORA.'),
            favoriteGenres: Array.isArray(p.favoriteGenres) ? p.favoriteGenres : [],
            favoriteCreators: Array.isArray(p.favoriteCreators) ? p.favoriteCreators : [],
            isVerified: true,
          };
          resolvedUser = cloudUser;
          setUser(cloudUser);
          if (typeof p.siteLang === 'string' && p.siteLang.length >= 2) {
            setSiteLang(p.siteLang);
          }
          if (typeof p.isDataSaver === 'boolean') {
            setIsDataSaver(p.isDataSaver);
          }
          loadPersonalizedRecommendations(cloudUser);
        } else {
          const currentLocal = latestCloudSnapshotRef.current.user;
          const fallbackHandle = sanitizeHandleForCloud(
            (fbUser.email || fbUser.displayName || 'listener').split('@')[0]
          );
          const freshUser: User = {
            id: uid,
            username:
              currentLocal && currentLocal.username && currentLocal.username !== 'listener'
                ? sanitizeHandleForCloud(currentLocal.username)
                : fallbackHandle,
            displayName:
              currentLocal &&
              currentLocal.displayName &&
              !['Studio Listener', 'Alex River'].includes(currentLocal.displayName)
                ? currentLocal.displayName
                : fbUser.displayName || fallbackHandle,
            email: fbUser.email || 'google@zunelora.app',
            avatarUrl: sanitizeAvatarForCloud(
              fbUser.photoURL || currentLocal?.avatarUrl || '',
              DEFAULT_USER_AVATAR
            ),
            bio: currentLocal?.bio || 'Cloud-synced listener on ZUNELORA.',
            favoriteGenres:
              currentLocal?.favoriteGenres?.length
                ? currentLocal.favoriteGenres
                : ['Lo-Fi & Night Chill', 'Bangla Rock & Band', 'Global Pop & R&B'],
            favoriteCreators:
              currentLocal?.favoriteCreators?.length
                ? currentLocal.favoriteCreators
                : ['Taylor Swift', 'Tahsan', 'The Weeknd'],
            isVerified: true,
          };
          resolvedUser = freshUser;
          setUser(freshUser);
          loadPersonalizedRecommendations(freshUser);
        }

        if (libSnap?.exists()) {
          const lib = libSnap.data() as Record<string, any>;
          if (Array.isArray(lib.likedTracks) && lib.likedTracks.length > 0) {
            setTracks((prev) => {
              const cloudMap = new Map<string, Track>();
              for (const ct of lib.likedTracks as Track[]) {
                cloudMap.set(ct.id, { ...ct, isLiked: true });
              }
              const mergedPrev = prev.map((t) => (cloudMap.has(t.id) ? { ...t, isLiked: true } : t));
              const existingIds = new Set(mergedPrev.map((t) => t.id));
              const extraFromCloud = (lib.likedTracks as Track[]).filter((t) => !existingIds.has(t.id));
              return [...extraFromCloud, ...mergedPrev];
            });
          }
          if (Array.isArray(lib.playlists) && lib.playlists.length > 0) {
            setPlaylists(lib.playlists as Playlist[]);
          }
          if (Array.isArray(lib.listeningHistory) && lib.listeningHistory.length > 0) {
            setListeningHistory((prev) => {
              const seen = new Set(prev.map((e) => e.id));
              const extra = (lib.listeningHistory as ListeningEvent[]).filter((e) => !seen.has(e.id));
              return [...prev, ...extra].sort((a, b) => b.playedAt - a.playedAt).slice(0, 1500);
            });
          }
          if (Array.isArray(lib.followedArtistIds) && lib.followedArtistIds.length > 0) {
            setFollowedArtistIds(lib.followedArtistIds as string[]);
          }
          setCloudLastSyncedAt(Date.now());
        }

        cloudReadyRef.current = true;

        if (!profileSnap?.exists() || !libSnap?.exists()) {
          pushStateToFirestore(uid, false, resolvedUser).catch((syncErr) => {
            setCloudSyncError(extractFriendlySyncError(syncErr));
          });
        }
      } catch (err) {
        cloudReadyRef.current = false;
        setCloudSyncError(extractFriendlySyncError(err));
      }
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUid || !user || !cloudReadyRef.current) return;
    const timer = setTimeout(() => {
      pushStateToFirestore(firebaseUid, false).catch((err) => {
        setCloudSyncError(extractFriendlySyncError(err));
      });
    }, 1800);
    return () => clearTimeout(timer);
  }, [
    firebaseUid,
    user?.displayName,
    user?.username,
    user?.bio,
    user?.avatarUrl,
    user?.favoriteGenres,
    user?.favoriteCreators,
    siteLang,
    isDataSaver,
    playlists,
    followedArtistIds,
    listeningHistory.length,
    tracks.filter((t) => t.isLiked).length,
  ]);

  const signInWithGoogle = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        if (!cred.user.emailVerified) {
          await signOut(auth).catch(() => {});
          return {
            ok: false,
            error: 'Please use a verified Google email account to enable Cloud Sync.',
          };
        }
        setCloudSyncError(null);
        showToast(uiLang === 'bn' ? 'Google অ্যাকাউন্ট ও Cloud Sync চালু!' : 'Signed in with Google Cloud Sync!');
        return { ok: true };
      }
      return { ok: false, error: 'Google sign-in did not complete.' };
    } catch (err: unknown) {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      const msg = formatFirebaseAuthError(err, host);
      return { ok: false, error: msg };
    }
  };

  const syncToCloud = async () => {
    if (!firebaseUid || !user) return;
    try {
      await pushStateToFirestore(firebaseUid, true);
    } catch (err) {
      const msg = extractFriendlySyncError(err);
      setCloudSyncError(msg);
      showToast(msg);
    }
  };

  const addLocalAudioFiles = async (files: FileList | File[]): Promise<number> => {
    const list = Array.from(files || []).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac|opus)$/i.test(f.name)
    );
    if (list.length === 0) {
      showToast(uiLang === 'bn' ? 'দয়া করে MP3, WAV বা M4A অডিও ফাইল বাছুন।' : 'Please choose MP3, WAV, M4A, or OGG audio files.');
      return 0;
    }

    const built: Track[] = await Promise.all(
      list.map(
        (file, idx) =>
          new Promise<Track>((resolve) => {
            const objUrl = URL.createObjectURL(file);
            const probe = new Audio();
            probe.preload = 'metadata';
            const done = (dur: number) => {
              probe.src = '';
              resolve(
                createLocalAudioTrack(
                  `local-file-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                  file.name,
                  objUrl,
                  dur,
                  file.size
                )
              );
            };
            const timeout = setTimeout(() => done(0), 1800);
            probe.onloadedmetadata = () => {
              clearTimeout(timeout);
              done(Number.isFinite(probe.duration) ? probe.duration : 0);
            };
            probe.onerror = () => {
              clearTimeout(timeout);
              done(0);
            };
            probe.src = objUrl;
          })
      )
    );

    setLocalTracks((prev) => [...built, ...prev]);
    setTracks((prev) => [...built, ...prev]);
    if (built[0]) {
      playTrack(built[0], [...built, ...localTracks]);
    }
    showToast(
      uiLang === 'bn'
        ? `${built.length}টি অডিও ফাইল আপনার লাইব্রেরিতে যুক্ত হয়েছে!`
        : `Added ${built.length} local audio track${built.length > 1 ? 's' : ''} to Studio!`
    );
    return built.length;
  };

  const removeLocalTrack = (trackId: string) => {
    setLocalTracks((prev) => {
      const target = prev.find((t) => t.id === trackId);
      if (target?.audioUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.audioUrl);
      }
      return prev.filter((t) => t.id !== trackId);
    });
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
  };

  const logout = () => {
    if (firebaseUid) {
      signOut(auth).catch(() => {});
    }
    setUser(null);
    setRecommendedTracks([]);
    destroyHls();
    clearYtWatchdog();
    ambientSoundEngine.stop();
    setAmbientSoundState('none');
    if (audioRef.current) audioRef.current.pause();
    if (ytReadyRef.current && ytPlayerRef.current?.stopVideo) {
      try {
        ytPlayerRef.current.stopVideo();
      } catch {}
    }
    setIsPlaying(false);
    setCurrentTrack(null);
    setIsCinemaOpen(false);
    setIsDrivingMode(false);
    setActiveYoutubeId(null);
    setPlaybackMode('audio');
    setVideoBlockedNotice(null);
    resetSleepTimerState();
  };

  const updateProfile = (updated: Partial<User>) => {
    if (!user) return;
    const nextUser = { ...user, ...updated };
    setUser(nextUser);
    const accounts = readAccountsRegistry();
    writeAccountsRegistry(
      accounts.map((a) =>
        a.id === user.id
          ? {
              ...a,
              displayName: nextUser.displayName,
              username: nextUser.username,
              avatarUrl: nextUser.avatarUrl,
              bio: nextUser.bio,
              favoriteGenres: nextUser.favoriteGenres,
              favoriteCreators: nextUser.favoriteCreators,
            }
          : a
      )
    );
  };

  const updateTastePreferences = async (favoriteGenres: string[], favoriteCreators: string[]) => {
    if (!user) return;
    const nextUser: User = { ...user, favoriteGenres, favoriteCreators };
    updateProfile({ favoriteGenres, favoriteCreators });
    await loadPersonalizedRecommendations(nextUser);
  };

  const resolveFullAudioForTrack = async (track: Track): Promise<Partial<Track> | null> => {
    try {
      const res = await fetch(
        `/api/music/full-audio?title=${encodeURIComponent(track.title)}&artist=${encodeURIComponent(
          track.artist
        )}&duration=${encodeURIComponent(String(track.durationSeconds || 0))}&q=${encodeURIComponent(
          `${track.artist} ${track.title}`
        )}`
      );
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.audioUrl) {
        return {
          audioUrl: data.audioUrl,
          durationSeconds: data.durationSeconds || track.durationSeconds,
          audioDurationSeconds: data.durationSeconds || track.audioDurationSeconds || track.durationSeconds,
          duration: data.duration || track.duration,
          isFullTrack: true,
        };
      }
      return null;
    } catch {
      return null;
    }
  };

  const isAuthoritativeYoutubeTrack = (track: Track): boolean =>
    track.source === 'youtube' ||
    track.id.startsWith('studio-') ||
    track.id.startsWith('shared-');

  const stopLingeringYoutube = () => {
    clearYtWatchdog();
    pendingYtLoadRef.current = null;
    ytCandidateIdsRef.current = [];
    ytCandidateIndexRef.current = 0;
    ytStartSecondsRef.current = 0;
    if (ytReadyRef.current && ytPlayerRef.current?.stopVideo) {
      try {
        ytPlayerRef.current.stopVideo();
      } catch {}
    }
  };

  const resolveYoutubeCandidatesForTrack = async (
    track: Track
  ): Promise<{
    candidates: string[];
    verifiedPrimary?: string;
    verifiedTitle?: string;
    verifiedDurationSeconds?: number;
  }> => {
    const candidates: string[] = [];
    let verifiedPrimary: string | undefined;
    let verifiedTitle: string | undefined;
    let verifiedDurationSeconds: number | undefined;
    const authoritativeExisting = isAuthoritativeYoutubeTrack(track) ? track.youtubeId : undefined;

    if (authoritativeExisting && (track.source === 'youtube' || track.id.startsWith('studio-'))) {
      candidates.push(authoritativeExisting);
      verifiedDurationSeconds = track.youtubeDurationSeconds || track.durationSeconds;
    }

    try {
      const targetDur = track.audioDurationSeconds || track.durationSeconds || 0;
      const params = new URLSearchParams({
        title: track.title || '',
        artist: track.artist || '',
        duration: String(targetDur),
        q: `${track.artist || ''} ${track.title || ''}`.trim(),
      });
      const res = await fetch(`/api/music/youtube?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const isVerified = data?.verified !== false;
        const ytDur = Number(data?.durationSeconds || 0);
        const compatibleWithAudio = isTrackDurationCompatible(targetDur, ytDur, 22);
        if (isVerified && compatibleWithAudio && typeof data?.videoId === 'string' && data.videoId) {
          verifiedPrimary = data.videoId;
          verifiedTitle = typeof data.title === 'string' ? data.title : undefined;
          verifiedDurationSeconds = ytDur > 0 ? ytDur : verifiedDurationSeconds;
          if (!candidates.includes(data.videoId)) {
            candidates.push(data.videoId);
          }
          if (Array.isArray(data.alternativeIds)) {
            for (const alt of data.alternativeIds) {
              if (typeof alt === 'string' && alt && !candidates.includes(alt)) {
                candidates.push(alt);
              }
            }
          }
        }
      }
    } catch {}

    if (candidates.length === 0 && authoritativeExisting) {
      candidates.push(authoritativeExisting);
    }

    return { candidates, verifiedPrimary, verifiedTitle, verifiedDurationSeconds };
  };

  const loadIntoHtml5Audio = (url: string, startSeconds = 0) => {
    stopLingeringYoutube();
    engineModeRef.current = 'html5';

    const audio = audioRef.current;
    if (!audio || !url) return;

    destroyHls();

    if (url.includes('.m3u8') && Hls.isSupported()) {
      const hls = new Hls({
        startPosition: startSeconds > 0 ? startSeconds : -1,
      });
      hlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(audio);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (startSeconds > 0) {
          audio.currentTime = startSeconds;
        }
        if (externalHoldRef.current) {
          pendingResumeAfterHoldRef.current = 'html5';
          setIsPlaying(false);
          return;
        }
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setIsPlaying(false);
        }
      });
    } else {
      const safeProxyFallback =
        url.startsWith('https://') && !url.includes('/api/music/')
          ? `/api/music/download?url=${encodeURIComponent(url)}`
          : '';
      let retriedProxy = false;

      const handleAudioError = () => {
        if (safeProxyFallback && !retriedProxy) {
          retriedProxy = true;
          audio.src = safeProxyFallback;
          if (!externalHoldRef.current) {
            audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
          }
        } else {
          setIsPlaying(false);
        }
      };

      audio.addEventListener('error', handleAudioError, { once: true });
      audio.src = url;
      const attemptPlay = () => {
        if (startSeconds > 0) {
          try {
            audio.currentTime = startSeconds;
          } catch {}
        }
        if (externalHoldRef.current) {
          pendingResumeAfterHoldRef.current = 'html5';
          setIsPlaying(false);
          return;
        }
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            if (safeProxyFallback && !retriedProxy) {
              retriedProxy = true;
              audio.src = safeProxyFallback;
              if (!externalHoldRef.current) {
                audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
              }
            } else {
              setIsPlaying(false);
            }
          });
      };
      if (startSeconds > 0) {
        const onMeta = () => {
          audio.removeEventListener('loadedmetadata', onMeta);
          audio.currentTime = startSeconds;
        };
        audio.addEventListener('loadedmetadata', onMeta);
      }
      attemptPlay();
    }
  };

  rescueWithAudioRef.current = async () => {
    const target = currentTrackRef.current;
    if (!target) return;
    const seq = playRequestSeqRef.current;
    if (target.audioUrl && target.audioUrl !== '') {
      loadIntoHtml5Audio(target.audioUrl, audioRef.current?.currentTime || currentTime || 0);
    } else {
      const fullPatch = await resolveFullAudioForTrack(target);
      if (seq !== playRequestSeqRef.current || currentTrackRef.current?.id !== target.id) return;
      if (fullPatch?.audioUrl) {
        mergeTrackMetadata(target.id, fullPatch);
        loadIntoHtml5Audio(fullPatch.audioUrl, audioRef.current?.currentTime || currentTime || 0);
      }
    }
  };

  const scheduleYtWatchdog = () => {
    clearYtWatchdog();
    ytWatchdogRef.current = setTimeout(() => {
      if (engineModeRef.current !== 'youtube') return;
      try {
        const state = ytPlayerRef.current?.getPlayerState?.();
        const t = ytPlayerRef.current?.getCurrentTime?.() || 0;
        if (state !== 1 && state !== 3 && t < 0.5) {
          tryNextYtOrRescueRef.current();
        }
      } catch {
        tryNextYtOrRescueRef.current();
      }
    }, 6500);
  };

  tryNextYtOrRescueRef.current = () => {
    if (engineModeRef.current !== 'youtube') return;
    const nextIdx = ytCandidateIndexRef.current + 1;
    if (nextIdx < ytCandidateIdsRef.current.length) {
      ytCandidateIndexRef.current = nextIdx;
      const nextId = ytCandidateIdsRef.current[nextIdx];
      setActiveYoutubeId(nextId);
      setVideoBlockedNotice(null);
      if (!externalHoldRef.current) scheduleYtWatchdog();
      if (ytReadyRef.current && ytPlayerRef.current?.loadVideoById) {
        try {
          if (externalHoldRef.current && ytPlayerRef.current?.cueVideoById) {
            ytPlayerRef.current.cueVideoById({
              videoId: nextId,
              startSeconds: ytStartSecondsRef.current,
            });
            pendingResumeAfterHoldRef.current = 'youtube';
            setIsPlaying(false);
          } else {
            ytPlayerRef.current.loadVideoById({
              videoId: nextId,
              startSeconds: ytStartSecondsRef.current,
            });
            setIsPlaying(true);
          }
        } catch {
          pendingYtLoadRef.current = { videoId: nextId, startSeconds: ytStartSecondsRef.current };
        }
      } else {
        pendingYtLoadRef.current = { videoId: nextId, startSeconds: ytStartSecondsRef.current };
      }
      return;
    }

    stopLingeringYoutube();
    if (playbackModeRef.current === 'video') {
      setVideoBlockedNotice(
        'Playback on other websites has been disabled by the video owner. Playing in Lossless Studio Audio mode.'
      );
    }
    rescueWithAudioRef.current();
  };

  const loadIntoYouTubeEngine = (videoIdOrList: string | string[], startSeconds = 0) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const candidates = Array.isArray(videoIdOrList) ? videoIdOrList : [videoIdOrList];
    const primaryId = candidates[0];
    if (!primaryId) return;

    ytCandidateIdsRef.current = candidates;
    ytCandidateIndexRef.current = 0;
    ytStartSecondsRef.current = startSeconds;

    engineModeRef.current = 'youtube';
    setActiveYoutubeId(primaryId);
    setVideoBlockedNotice(null);
    if (!externalHoldRef.current) {
      scheduleYtWatchdog();
    }

    if (ytReadyRef.current && ytPlayerRef.current?.loadVideoById) {
      try {
        if (externalHoldRef.current && ytPlayerRef.current?.cueVideoById) {
          ytPlayerRef.current.cueVideoById({ videoId: primaryId, startSeconds });
          pendingResumeAfterHoldRef.current = 'youtube';
          setIsPlaying(false);
        } else {
          ytPlayerRef.current.loadVideoById({ videoId: primaryId, startSeconds });
          setIsPlaying(true);
        }
      } catch {
        pendingYtLoadRef.current = { videoId: primaryId, startSeconds };
      }
    } else {
      pendingYtLoadRef.current = { videoId: primaryId, startSeconds };
    }
  };

  const mergeTrackMetadata = (trackId: string, patch: Partial<Track>) => {
    setCurrentTrack((prev) => (prev?.id === trackId ? { ...prev, ...patch } : prev));
    setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t)));
    setQueue((prev) => prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t)));
    setRecommendedTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t)));
    setGlobalSearchResults((prev) => prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t)));
    setChartTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, ...patch } : t)));
  };

  const prefetchUpcomingTrack = async (nextTrack: Track | undefined) => {
    if (!nextTrack || isDataSaverRef.current || prefetchedTrackIdsRef.current.has(nextTrack.id)) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    prefetchedTrackIdsRef.current.add(nextTrack.id);

    if (nextTrack.coverUrl) {
      const img = new Image();
      img.src = nextTrack.coverUrl;
    }

    if (prefersFullStreamEngine(nextTrack)) {
      const patch = await resolveFullAudioForTrack(nextTrack);
      if (patch?.audioUrl) {
        mergeTrackMetadata(nextTrack.id, patch);
      } else if (!isAuthoritativeYoutubeTrack(nextTrack)) {
        const ytResult = await resolveYoutubeCandidatesForTrack(nextTrack);
        if (ytResult.verifiedPrimary) {
          mergeTrackMetadata(nextTrack.id, {
            youtubeId: ytResult.verifiedPrimary,
            youtubeTitle: ytResult.verifiedTitle,
            youtubeDurationSeconds: ytResult.verifiedDurationSeconds,
          });
        }
      }
    }
  };

  const playTrack = async (track: Track, queueList?: Track[], startSeconds = 0) => {
    if (!user) return;
    const seq = ++playRequestSeqRef.current;
    // Always stop any previous YouTube video immediately so it never flashes or bleeds into the next track
    stopLingeringYoutube();
    if (audioRef.current) {
      audioRef.current.pause();
    }

    upsertKnownTrack(track);
    const activeQueue = queueList && queueList.length > 0 ? queueList : queue;
    if (queueList && queueList.length > 0) {
      setQueue(queueList);
    }
    setCurrentTrack(track);
    setCurrentTime(startSeconds);
    setDuration(track.durationSeconds || 0);
    setActiveYoutubeId(isAuthoritativeYoutubeTrack(track) ? track.youtubeId || null : null);
    setVideoBlockedNotice(null);
    setOfflineError(null);
    setResumableSession(null);
    setRecentlyPlayed((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 15));

    const idxInQ = activeQueue.findIndex((t) => t.id === track.id);
    if (idxInQ >= 0 && activeQueue.length > 1) {
      const upcoming = activeQueue[(idxInQ + 1) % activeQueue.length];
      setTimeout(() => prefetchUpcomingTrack(upcoming), 1200);
    }

    if (activeListenEventRef.current) {
      const curPlayed =
        engineModeRef.current === 'html5'
          ? audioRef.current?.currentTime || 0
          : ytPlayerRef.current?.getCurrentTime?.() || 0;
      flushActiveListenSeconds(curPlayed, true);
    }

    const newListenId = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    activeListenEventRef.current = {
      id: newListenId,
      maxDuration: track.durationSeconds && track.durationSeconds > 0 ? track.durationSeconds : 0,
      lastFlushAtMs: 0,
      lastSec: 0,
    };

    const playEvent: ListeningEvent = {
      id: newListenId,
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      genre: track.genre || 'Global Streaming',
      coverUrl: track.coverUrl,
      durationSeconds: 0,
      playedAt: Date.now(),
    };
    setListeningHistory((prev) => {
      const next = [playEvent, ...prev].slice(0, 1500);
      listeningHistoryRef.current = next;
      if (next.length === 1 || next.length % 2 === 0) {
        setTimeout(() => {
          loadPersonalizedRecommendations(user, { silent: true });
        }, 1200);
      }
      return next;
    });

    postMusicSignal(track, 'play');

    const offlineAudioUrl = await getOfflineTrackAudioUrl(track.id);
    if (seq !== playRequestSeqRef.current) return;
    if (offlineAudioUrl && (playbackModeRef.current === 'audio' || !navigator.onLine)) {
      if (playbackModeRef.current !== 'audio') {
        setPlaybackMode('audio');
        playbackModeRef.current = 'audio';
      }
      loadIntoHtml5Audio(offlineAudioUrl, startSeconds);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsPlaying(false);
      setOfflineError('You are offline. Download tracks while online to play them offline.');
      return;
    }

    if (playbackModeRef.current === 'video') {
      setIsResolvingStream(true);
      const ytResult = await resolveYoutubeCandidatesForTrack(track);
      if (seq !== playRequestSeqRef.current) return;
      setIsResolvingStream(false);
      if (ytResult.candidates.length > 0) {
        if (
          ytResult.verifiedPrimary &&
          isTrackDurationCompatible(
            track.audioDurationSeconds || track.durationSeconds,
            ytResult.verifiedDurationSeconds,
            22
          )
        ) {
          mergeTrackMetadata(track.id, {
            youtubeId: ytResult.verifiedPrimary,
            youtubeTitle: ytResult.verifiedTitle,
            youtubeDurationSeconds: ytResult.verifiedDurationSeconds,
          });
        }
        loadIntoYouTubeEngine(ytResult.candidates, startSeconds);
        return;
      }
      setPlaybackMode('audio');
      playbackModeRef.current = 'audio';
      setVideoBlockedNotice(
        uiLang === 'bn'
          ? 'এই গানের সাথে মিলছে এমন সঠিক ভিডিও পাওয়া যায়নি — সঠিক অডিও বাজানো হচ্ছে।'
          : 'No verified matching music video was found for this song — playing full audio instead.'
      );
    }

    if (!prefersFullStreamEngine(track)) {
      loadIntoHtml5Audio(track.audioUrl, startSeconds);
      return;
    }

    setIsResolvingStream(true);
    const fullPatch = await resolveFullAudioForTrack(track);
    if (seq !== playRequestSeqRef.current) return;

    if (fullPatch?.audioUrl) {
      setIsResolvingStream(false);
      mergeTrackMetadata(track.id, fullPatch);
      if (fullPatch.durationSeconds) setDuration(fullPatch.durationSeconds);
      loadIntoHtml5Audio(fullPatch.audioUrl, startSeconds);
      return;
    }

    const ytResult = await resolveYoutubeCandidatesForTrack(track);
    if (seq !== playRequestSeqRef.current) return;
    setIsResolvingStream(false);
    if (ytResult.candidates.length > 0) {
      if (ytResult.verifiedPrimary) {
        mergeTrackMetadata(track.id, {
          youtubeId: ytResult.verifiedPrimary,
          youtubeTitle: ytResult.verifiedTitle,
          youtubeDurationSeconds: ytResult.verifiedDurationSeconds,
        });
      }
      loadIntoYouTubeEngine(ytResult.candidates, startSeconds);
      return;
    }

    if (track.audioUrl) {
      loadIntoHtml5Audio(track.audioUrl, startSeconds);
    } else {
      setIsPlaying(false);
      showToast(
        uiLang === 'bn'
          ? 'এই গানটির জন্য সঠিক অডিও বা ভিডিও পাওয়া যায়নি।'
          : 'No verified audio or video stream matched this track.'
      );
    }
  };

  const switchToAudioMode = async () => {
    const seq = ++playRequestSeqRef.current;
    const target = currentTrackRef.current;
    const ytCurrent = ytPlayerRef.current?.getCurrentTime?.() || currentTime || 0;
    const ytDur = ytPlayerRef.current?.getDuration?.() || target?.youtubeDurationSeconds || 0;
    const resumeAt =
      engineModeRef.current === 'youtube'
        ? Math.floor(ytCurrent)
        : Math.floor(audioRef.current?.currentTime || currentTime || 0);

    setPlaybackMode('audio');
    playbackModeRef.current = 'audio';
    setVideoBlockedNotice(null);
    clearYtWatchdog();

    if (!target) return;

    if (engineModeRef.current === 'youtube') {
      if (target.isFullTrack && target.audioUrl) {
        const audioDur = target.audioDurationSeconds || target.durationSeconds || 0;
        const canSeekDirectly = isTrackDurationCompatible(ytDur, audioDur, 15);
        stopLingeringYoutube();
        loadIntoHtml5Audio(target.audioUrl, canSeekDirectly ? resumeAt : 0);
        if (!canSeekDirectly) {
          showToast(
            uiLang === 'bn'
              ? 'ভিডিও ও অডিও সংস্করণের দৈর্ঘ্য ভিন্ন হওয়ায় অডিও শুরু থেকে বাজানো হচ্ছে।'
              : 'Audio and video durations differ — starting audio cleanly from the beginning.'
          );
        }
        return;
      }
      setIsResolvingStream(true);
      const fullPatch = await resolveFullAudioForTrack(target);
      if (seq !== playRequestSeqRef.current) return;
      setIsResolvingStream(false);
      if (fullPatch?.audioUrl && isTrackDurationCompatible(ytDur, fullPatch.durationSeconds, 22)) {
        const canSeekDirectly = isTrackDurationCompatible(ytDur, fullPatch.durationSeconds, 15);
        stopLingeringYoutube();
        mergeTrackMetadata(target.id, fullPatch);
        loadIntoHtml5Audio(fullPatch.audioUrl, canSeekDirectly ? resumeAt : 0);
      } else {
        showToast(
          uiLang === 'bn'
            ? 'এই ভিডিওর সাথে মিলছে এমন আলাদা অডিও পাওয়া যায়নি।'
            : 'No verified matching studio audio was found for this video.'
        );
      }
    }
  };

  const switchToVideoMode = async (track?: Track) => {
    if (!user) return;
    const target = track || currentTrackRef.current;
    const isSameTrack = Boolean(target && currentTrackRef.current?.id === target.id);
    const audioCurrent = audioRef.current?.currentTime || currentTime || 0;
    const audioDur = target?.audioDurationSeconds || audioRef.current?.duration || target?.durationSeconds || 0;
    const resumeAt = isSameTrack ? Math.floor(audioCurrent) : 0;

    setIsCinemaOpen(true);

    if (!target) {
      setPlaybackMode('video');
      playbackModeRef.current = 'video';
      return;
    }

    if (!isSameTrack) {
      setPlaybackMode('video');
      playbackModeRef.current = 'video';
      setVideoBlockedNotice(null);
      await playTrack(target);
      return;
    }

    if (engineModeRef.current === 'html5') {
      const seq = ++playRequestSeqRef.current;
      setIsResolvingStream(true);
      const ytResult = await resolveYoutubeCandidatesForTrack(target);
      if (seq !== playRequestSeqRef.current) return;
      setIsResolvingStream(false);
      if (ytResult.candidates.length > 0) {
        const canSeekDirectly = isTrackDurationCompatible(
          audioDur,
          ytResult.verifiedDurationSeconds,
          15
        );
        setPlaybackMode('video');
        playbackModeRef.current = 'video';
        setVideoBlockedNotice(null);
        if (ytResult.verifiedPrimary) {
          mergeTrackMetadata(target.id, {
            youtubeId: ytResult.verifiedPrimary,
            youtubeTitle: ytResult.verifiedTitle,
            youtubeDurationSeconds: ytResult.verifiedDurationSeconds,
          });
        }
        loadIntoYouTubeEngine(ytResult.candidates, canSeekDirectly ? resumeAt : 0);
        if (!canSeekDirectly) {
          showToast(
            uiLang === 'bn'
              ? 'ভিডিও ও অডিও সংস্করণের দৈর্ঘ্য ভিন্ন হওয়ায় ভিডিও শুরু থেকে চালানো হচ্ছে।'
              : 'Video and audio lengths differ — starting video cleanly from the beginning.'
          );
        }
      } else {
        setPlaybackMode('audio');
        playbackModeRef.current = 'audio';
        setVideoBlockedNotice(
          uiLang === 'bn'
            ? 'এই গানের সাথে শতভাগ মিলছে এমন ভিডিও পাওয়া যায়নি — তাই সঠিক অডিও-ই চালু রাখা হয়েছে।'
            : 'No verified matching music video was found for this exact recording — keeping audio playback active.'
        );
      }
    } else {
      setPlaybackMode('video');
      playbackModeRef.current = 'video';
      setVideoBlockedNotice(null);
    }
  };

  const setExternalPlaybackHold = (blocked: boolean) => {
    externalHoldRef.current = blocked;
    if (blocked) {
      clearYtWatchdog();
      if (engineModeRef.current === 'youtube' && ytReadyRef.current && ytPlayerRef.current?.pauseVideo) {
        try {
          ytPlayerRef.current.pauseVideo();
          pendingResumeAfterHoldRef.current = 'youtube';
        } catch {}
      }
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        pendingResumeAfterHoldRef.current = 'html5';
      }
      setIsPlaying(false);
    }
  };

  const resumeHeldPlayback = () => {
    externalHoldRef.current = false;
    if (!currentTrackRef.current) {
      pendingResumeAfterHoldRef.current = null;
      return;
    }
    const mode = pendingResumeAfterHoldRef.current || engineModeRef.current;
    pendingResumeAfterHoldRef.current = null;
    if (mode === 'youtube') {
      if (ytReadyRef.current && ytPlayerRef.current?.playVideo) {
        try {
          scheduleYtWatchdog();
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
        } catch {}
      } else if (pendingYtLoadRef.current) {
        // will auto-load & play when onReady fires now that externalHoldRef is false
      }
    } else if (audioRef.current && audioRef.current.src) {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const togglePlay = () => {
    if (!currentTrack || !user || externalHoldRef.current) return;
    if (engineModeRef.current === 'youtube' && ytReadyRef.current && ytPlayerRef.current) {
      try {
        if (isPlaying) {
          ytPlayerRef.current.pauseVideo();
          setIsPlaying(false);
        } else {
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
        }
      } catch {}
      return;
    }

    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }
  };

  const seekTo = (time: number) => {
    setCurrentTime(time);
    if (engineModeRef.current === 'youtube' && ytReadyRef.current && ytPlayerRef.current?.seekTo) {
      try {
        ytPlayerRef.current.seekTo(time, true);
      } catch {}
      return;
    }
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  };

  const setVolume = (vol: number) => {
    setVolumeState(vol);
  };

  const toggleShuffle = () => setIsShuffle((s) => !s);
  const toggleRepeat = () => setIsRepeat((r) => !r);

  const playNext = async () => {
    if (!currentTrack || queue.length === 0) return;

    // Check if sleep timer is waiting for track end
    if (sleepTimerModeRef.current === 'end_of_track') {
      pausePlayback();
      resetSleepTimerState();
      showToast(uiLang === 'bn' ? 'বর্তমান গান শেষ। স্লিপ টাইমার দ্বারা প্লেব্যাক বন্ধ।' : 'Track ended. Sleep timer stopped playback.');
      return;
    }

    const currentIndex = queue.findIndex((t) => t.id === currentTrack.id);
    const atEndOfQueue = !isShuffle && currentIndex >= queue.length - 1;

    if (atEndOfQueue && isAutoRadioRef.current && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const exclude = queue.slice(-10).map((t) => t.id).join(',');
        const seed = `${currentTrack.artist} ${currentTrack.genre || ''}`.trim();
        const res = await fetch(
          `/api/music/radio?q=${encodeURIComponent(seed)}&exclude=${encodeURIComponent(exclude)}`
        );
        const data = await res.json();
        if (res.ok && Array.isArray(data.tracks) && data.tracks.length > 0) {
          const fresh = data.tracks.filter((t: Track) => !queue.some((q) => q.id === t.id));
          if (fresh.length > 0) {
            const expanded = [...queue, ...fresh];
            setQueue(expanded);
            showToast(`Auto-Radio: queued similar sounds to ${currentTrack.artist}`);
            playTrack(fresh[0], expanded);
            return;
          }
        }
      } catch {}
    }

    const nextIndex = getNextTrackIndex(currentIndex, queue.length, isShuffle);
    if (nextIndex >= 0 && queue[nextIndex]) {
      playTrack(queue[nextIndex]);
    }
  };

  playNextRef.current = playNext;

  const playPrev = () => {
    if (!currentTrack || queue.length === 0) return;
    if (currentTime > 4) {
      seekTo(0);
      return;
    }
    const currentIndex = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIndex = currentIndex <= 0 ? queue.length - 1 : currentIndex - 1;
    playTrack(queue[prevIndex]);
  };

  const playTrackNext = (track: Track) => {
    upsertKnownTrack(track);
    setQueue((prev) => {
      const cleaned = prev.filter((t) => t.id !== track.id);
      const curIdx = currentTrackRef.current
        ? cleaned.findIndex((t) => t.id === currentTrackRef.current!.id)
        : -1;
      const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
      return [...cleaned.slice(0, insertAt), track, ...cleaned.slice(insertAt)];
    });
    showToast(`Playing Next: ${track.title}`);
  };

  const addTrackToQueue = (track: Track) => {
    upsertKnownTrack(track);
    setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
    showToast(`Added to Queue: ${track.title}`);
  };

  const moveQueueItem = (fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const copy = [...prev];
      const [item] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, item);
      return copy;
    });
  };

  const removeFromQueue = (trackId: string) => {
    if (currentTrackRef.current?.id === trackId) return;
    setQueue((prev) => prev.filter((t) => t.id !== trackId));
  };

  const launchMoodCapsule = async (capsule: MoodCapsule) => {
    if (!user) return;
    setActiveMoodLabel(capsule.label);
    showToast(`Tuning into ${capsule.label}...`);
    try {
      const res = await fetch(`/api/music/radio?q=${encodeURIComponent(capsule.query)}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.tracks) && data.tracks.length > 0) {
        await playTrack(data.tracks[0], data.tracks);
        if (capsule.ambientHint !== 'none' && ambientSound === 'none') {
          setAmbientSound(capsule.ambientHint);
        }
      }
    } catch {
      const fallbackPool = recommendedTracks.length > 0 ? recommendedTracks : tracks;
      if (fallbackPool[0]) {
        playTrack(fallbackPool[0], fallbackPool);
      }
    }
  };

  const launchContextRoutine = async (routine: ContextRoutine) => {
    if (!user) return;
    setActiveMoodLabel(uiLang === 'bn' ? routine.titleBn : routine.titleEn);
    if (routine.enableCrossfade && !isCrossfadeEnabled) {
      setIsCrossfadeEnabled(true);
      localStorage.setItem('globalbeat_crossfade_v1', 'true');
    }
    setAmbientSound(routine.ambientSound);
    showToast(uiLang === 'bn' ? `${routine.titleBn} শুরু হচ্ছে...` : `Starting ${routine.titleEn}...`);
    try {
      const res = await fetch(`/api/music/radio?q=${encodeURIComponent(routine.query)}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.tracks) && data.tracks.length > 0) {
        await playTrack(data.tracks[0], data.tracks);
      }
    } catch {
      const fallbackPool = recommendedTracks.length > 0 ? recommendedTracks : tracks;
      if (fallbackPool[0]) {
        playTrack(fallbackPool[0], fallbackPool);
      }
    }
  };

  const createJamRoom = async (): Promise<JamRoomState | null> => {
    try {
      const res = await fetch('/api/jam/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostName: user?.displayName || 'Listener',
          track: currentTrackRef.current,
          isPlaying,
          position: Math.floor(currentTime || 0),
        }),
      });
      const data = await res.json();
      if (res.ok && data.room) {
        setJamRoom(data.room);
        setIsJamHost(true);
        showToast(`Jam Room ${data.room.code} is live!`);
        return data.room as JamRoomState;
      }
    } catch {
      showToast('Could not create Jam Room right now');
    }
    return null;
  };

  const joinJamRoom = async (code: string): Promise<{ ok: boolean; error?: string }> => {
    const clean = code.trim().toUpperCase();
    if (!clean) return { ok: false, error: 'Enter a valid Jam Room code.' };
    try {
      const res = await fetch(`/api/jam/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok || !data.room) {
        return { ok: false, error: data.error || 'Jam Room not found.' };
      }
      const room = data.room as JamRoomState;
      setJamRoom(room);
      setIsJamHost(false);
      if (room.track) {
        const elapsed = room.isPlaying ? Math.max(0, (Date.now() - room.updatedAt) / 1000) : 0;
        const targetPos = Math.floor((room.position || 0) + elapsed);
        await playTrack(room.track, undefined, targetPos);
      }
      showToast(`Joined ${room.hostName}'s Listening Party`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error joining Jam Room.' };
    }
  };

  const leaveJamRoom = () => {
    setJamRoom(null);
    setIsJamHost(false);
    showToast('Left Listening Party');
  };

  const sendJamReaction = async (emoji: string) => {
    if (!jamRoomRef.current) return;
    try {
      const res = await fetch(`/api/jam/${encodeURIComponent(jamRoomRef.current.code)}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          emoji,
          user: user?.displayName || 'Friend',
        }),
      });
      const data = await res.json();
      if (res.ok && data.room) {
        setJamRoom(data.room);
      }
    } catch {}
  };

  const addTrackToJamQueue = async (track: Track) => {
    if (!jamRoomRef.current) return;
    try {
      const res = await fetch(`/api/jam/${encodeURIComponent(jamRoomRef.current.code)}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add',
          track,
          user: user?.displayName || 'Friend',
        }),
      });
      const data = await res.json();
      if (res.ok && data.room) {
        setJamRoom(data.room);
        showToast(`Queued "${track.title}" in Jam Party`);
      }
    } catch {}
  };

  const removeTrackFromJamQueue = async (trackId: string) => {
    if (!jamRoomRef.current) return;
    try {
      const res = await fetch(`/api/jam/${encodeURIComponent(jamRoomRef.current.code)}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove', trackId }),
      });
      const data = await res.json();
      if (res.ok && data.room) setJamRoom(data.room);
    } catch {}
  };

  const playTrackFromJamQueue = async (track: Track) => {
    if (!jamRoomRef.current) return;
    try {
      const res = await fetch(`/api/jam/${encodeURIComponent(jamRoomRef.current.code)}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'play', track }),
      });
      const data = await res.json();
      if (res.ok && data.room) setJamRoom(data.room);
      await playTrack(track);
    } catch {
      await playTrack(track);
    }
  };

  const sendJamChatMessage = async (text: string) => {
    const clean = text.trim();
    if (!jamRoomRef.current || !clean) return;
    try {
      const res = await fetch(`/api/jam/${encodeURIComponent(jamRoomRef.current.code)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          user: user?.displayName || 'Friend',
        }),
      });
      const data = await res.json();
      if (res.ok && data.room) setJamRoom(data.room);
    } catch {}
  };

  const autoJoinedJamRef = useRef(false);
  const autoOpenedShareRef = useRef(false);
  useEffect(() => {
    if (!user) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const jamCode = params.get('jam');
      if (jamCode && !autoJoinedJamRef.current) {
        autoJoinedJamRef.current = true;
        joinJamRoom(jamCode);
        setIsJamModalOpen(true);
      }

      const trackParam = params.get('track');
      const titleParam = params.get('t') || '';
      const artistParam = params.get('a') || '';
      const coverParam = params.get('c') || '';
      const ytParam = params.get('yt') || '';
      const fromParam = params.get('from') || '';
      const rawStart = Number(params.get('start') || params.get('tpos') || 0);
      const startSeconds = Number.isFinite(rawStart) && rawStart > 0 ? Math.floor(rawStart) : 0;

      if ((trackParam || titleParam) && !autoOpenedShareRef.current) {
        autoOpenedShareRef.current = true;
        const localHit = tracks.find((t) => t.id === trackParam);
        if (localHit) {
          setTimeout(() => {
            playTrack(localHit, undefined, startSeconds);
            setSelectedTrackDetail(localHit);
            setActiveTab('track-detail');
            if (fromParam) {
              showToast(`Sent by ${fromParam} via ZUNELORA`);
            }
          }, 350);
        } else {
          fetch(
            `/api/music/share-track?id=${encodeURIComponent(trackParam || '')}&title=${encodeURIComponent(
              titleParam
            )}&artist=${encodeURIComponent(artistParam)}&cover=${encodeURIComponent(
              coverParam
            )}&yt=${encodeURIComponent(ytParam)}`
          )
            .then((r) => r.json())
            .then((data) => {
              const resolved = data?.track as Track | null;
              if (resolved) {
                setTracks((prev) =>
                  prev.some((x) => x.id === resolved.id) ? prev : [resolved, ...prev]
                );
                playTrack(resolved, undefined, startSeconds);
                setSelectedTrackDetail(resolved);
                setActiveTab('track-detail');
                showToast(
                  fromParam
                    ? `Sent by ${fromParam} via ZUNELORA`
                    : `Playing "${resolved.title}"`
                );
              }
            })
            .catch(() => {});
        }
      }
    } catch {}
  }, [user?.id]);

  useEffect(() => {
    if (!jamRoom) return;
    if (isJamHost) {
      fetch(`/api/jam/${encodeURIComponent(jamRoom.code)}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track: currentTrack,
          isPlaying,
          position: Math.floor(currentTime || 0),
        }),
      }).catch(() => {});
    }
  }, [jamRoom?.code, isJamHost, currentTrack?.id, isPlaying]);

  useEffect(() => {
    if (!jamRoom?.code) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/jam/${encodeURIComponent(jamRoom.code)}`);
        const data = await res.json();
        if (!res.ok || !data.room) return;
        const remote = data.room as JamRoomState;
        setJamRoom(remote);

        if (!isJamHostRef.current && remote.track) {
          const curId = currentTrackRef.current?.id;
          const elapsed = remote.isPlaying ? Math.max(0, (Date.now() - remote.updatedAt) / 1000) : 0;
          const expectedPos = Math.floor((remote.position || 0) + elapsed);
          if (curId !== remote.track.id) {
            await playTrack(remote.track, undefined, expectedPos);
          } else if (Math.abs((currentTimeRef.current || 0) - expectedPos) > 4.5) {
            seekTo(expectedPos);
          }
        }
      } catch {}
    }, 2500);
    return () => clearInterval(interval);
  }, [jamRoom?.code]);

  const resumeLastSession = () => {
    if (!resumableSession) return;
    playTrack(resumableSession.track, undefined, Math.max(0, Math.floor(resumableSession.position || 0)));
    showToast(`Resumed ${resumableSession.track.title}`);
  };

  const dismissResumeSession = () => {
    setResumableSession(null);
    localStorage.removeItem('globalbeat_resume_v1');
  };

  useEffect(() => {
    if (!currentTrack || currentTime < 3) return;
    const sec = Math.floor(currentTime);
    if (sec % 5 === 0) {
      try {
        localStorage.setItem(
          'globalbeat_resume_v1',
          JSON.stringify({ track: currentTrack, position: sec })
        );
      } catch {}
    }
  }, [currentTrack?.id, Math.floor(currentTime / 5)]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator && currentTrack) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album || 'ZUNELORA Studio',
          artwork: currentTrack.coverUrl
            ? [{ src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
            : [],
        });
        navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
        navigator.mediaSession.setActionHandler('play', () => togglePlay());
        navigator.mediaSession.setActionHandler('pause', () => togglePlay());
        navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
        navigator.mediaSession.setActionHandler('nexttrack', () => playNextRef.current());
        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          const skip = details.seekOffset || 10;
          seekTo(Math.max(0, (currentTimeRef.current || 0) - skip));
        });
        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          const skip = details.seekOffset || 10;
          seekTo((currentTimeRef.current || 0) + skip);
        });
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (typeof details.seekTime === 'number') seekTo(details.seekTime);
        });
      } catch {}
    }
  }, [currentTrack?.id, isPlaying]);

  useEffect(() => {
    if (
      typeof navigator !== 'undefined' &&
      'mediaSession' in navigator &&
      typeof navigator.mediaSession.setPositionState === 'function' &&
      currentTrack &&
      duration > 0
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration: Math.max(duration, currentTime),
          playbackRate: Math.max(0.5, playbackSpeed),
          position: Math.max(0, Math.min(currentTime, duration)),
        });
      } catch {}
    }
  }, [currentTrack?.id, Math.floor(currentTime), Math.floor(duration), playbackSpeed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!user || !currentTrackRef.current) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const cur = engineModeRef.current === 'youtube' ? ytPlayerRef.current?.getCurrentTime?.() || 0 : audioRef.current?.currentTime || 0;
        seekTo(cur + 5);
      } else if (e.code === 'ArrowLeft' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const cur = engineModeRef.current === 'youtube' ? ytPlayerRef.current?.getCurrentTime?.() || 0 : audioRef.current?.currentTime || 0;
        seekTo(Math.max(0, cur - 5));
      } else if (e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey) {
        toggleLikeTrack(currentTrackRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user?.id, isPlaying]);

  const toggleLikeTrack = (trackOrId: Track | string) => {
    const id = typeof trackOrId === 'string' ? trackOrId : trackOrId.id;
    const incomingTrack = typeof trackOrId === 'string' ? null : trackOrId;
    const matchedExisting =
      incomingTrack ||
      tracksRef.current.find((t) => t.id === id) ||
      chartTracks.find((t) => t.id === id) ||
      recommendedTracks.find((t) => t.id === id) ||
      hypeLeaderboard.find((t) => t.id === id) ||
      (currentTrack?.id === id ? currentTrack : null);
    let nextLikedState = matchedExisting ? !matchedExisting.isLiked : true;

    const updateList = (list: Track[]) =>
      list.map((t) => {
        if (t.id !== id) return t;
        nextLikedState = !t.isLiked;
        return {
          ...t,
          isLiked: !t.isLiked,
          likesCount: !t.isLiked ? t.likesCount + 1 : Math.max(0, t.likesCount - 1),
        };
      });

    setTracks((prev) => {
      const exists = prev.some((t) => t.id === id);
      if (!exists && incomingTrack) {
        nextLikedState = !incomingTrack.isLiked;
        return [
          { ...incomingTrack, isLiked: nextLikedState, likesCount: incomingTrack.likesCount + 1 },
          ...prev,
        ];
      }
      return updateList(prev);
    });
    setGlobalSearchResults(updateList);
    setRecommendedTracks(updateList);
    setChartTracks(updateList);
    setHypeLeaderboard(updateList);
    setRecentlyPlayed(updateList);

    if (currentTrack?.id === id) {
      setCurrentTrack((prev) =>
        prev
          ? {
              ...prev,
              isLiked: !prev.isLiked,
              likesCount: !prev.isLiked ? prev.likesCount + 1 : Math.max(0, prev.likesCount - 1),
            }
          : null
      );
    }
    if (selectedTrackDetail?.id === id) {
      setSelectedTrackDetail((prev) =>
        prev
          ? {
              ...prev,
              isLiked: !prev.isLiked,
              likesCount: !prev.isLiked ? prev.likesCount + 1 : Math.max(0, prev.likesCount - 1),
            }
          : null
      );
    }
    if (matchedExisting) {
      postMusicSignal(matchedExisting, nextLikedState ? 'like' : 'unlike');
      if (nextLikedState) {
        setTimeout(() => loadPersonalizedRecommendations(user, { silent: true }), 1400);
      }
    }
    showToast(nextLikedState ? 'Saved to Liked Songs' : 'Removed from Liked Songs');
  };

  const hypeTrack = (trackOrId: Track | string) => {
    if (!allowHypeSignalsRef.current) {
      showToast(
        uiLang === 'bn'
          ? 'অ্যাডমিন সাময়িকভাবে হাইপ সিগনাল বন্ধ রেখেছেন।'
          : 'Hype signals are currently paused by platform admin.'
      );
      return;
    }
    const id = typeof trackOrId === 'string' ? trackOrId : trackOrId.id;
    const incomingTrack = typeof trackOrId === 'string' ? null : trackOrId;
    const matchedExisting =
      incomingTrack ||
      tracksRef.current.find((t) => t.id === id) ||
      chartTracks.find((t) => t.id === id) ||
      recommendedTracks.find((t) => t.id === id) ||
      hypeLeaderboard.find((t) => t.id === id) ||
      (currentTrack?.id === id ? currentTrack : null);

    const updateList = (list: Track[]) =>
      list.map((t) => (t.id === id ? { ...t, hypeCount: t.hypeCount + 1 } : t));

    setTracks((prev) => {
      const exists = prev.some((t) => t.id === id);
      if (!exists && incomingTrack) {
        return [{ ...incomingTrack, hypeCount: incomingTrack.hypeCount + 1 }, ...prev];
      }
      return updateList(prev);
    });
    setGlobalSearchResults(updateList);
    setRecommendedTracks(updateList);
    setChartTracks(updateList);
    setHypeLeaderboard((prev) => {
      const exists = prev.some((t) => t.id === id);
      if (exists) return updateList(prev);
      return matchedExisting
        ? [...prev, { ...matchedExisting, hypeCount: matchedExisting.hypeCount + 1 }]
        : prev;
    });

    if (currentTrack?.id === id) {
      setCurrentTrack((prev) => (prev ? { ...prev, hypeCount: prev.hypeCount + 1 } : null));
    }
    if (selectedTrackDetail?.id === id) {
      setSelectedTrackDetail((prev) => (prev ? { ...prev, hypeCount: prev.hypeCount + 1 } : null));
    }
    if (matchedExisting) {
      postMusicSignal(matchedExisting, 'hype');
    }
    showToast('Hyped! Live leaderboard rank updated');
  };

  const addComment = (trackId: string, content: string) => {
    if (!user || !content.trim()) return;
    const newComment: Comment = {
      id: `c-${Date.now()}`,
      trackId,
      userId: user.id,
      userName: user.displayName,
      userAvatar: user.avatarUrl,
      content: content.trim(),
      timestamp: 'Just now',
      likesCount: 0,
    };
    setComments((prev) => [newComment, ...prev]);
  };

  const createPlaylist = (title: string, description: string, coverUrl?: string) => {
    if (!user || !title.trim()) return;
    const newPlaylist: Playlist = {
      id: `pl-${Date.now()}`,
      title: title.trim(),
      description: description?.trim() || 'Custom listener collection.',
      coverUrl: coverUrl?.trim() || '/src/assets/images/playlist_global_hits_1796479488815.jpg',
      creatorId: user.id,
      creatorName: user.displayName,
      trackIds: [],
      isPublic: true,
      likesCount: 1,
    };
    setPlaylists((prev) => [newPlaylist, ...prev]);
  };

  const addTrackToPlaylist = (playlistId: string, track: Track) => {
    setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId && !pl.trackIds.includes(track.id)) {
          const updated = { ...pl, trackIds: [...pl.trackIds, track.id] };
          if (selectedPlaylistDetail?.id === playlistId) {
            setSelectedPlaylistDetail(updated);
          }
          return updated;
        }
        return pl;
      })
    );
  };

  const deletePlaylist = (playlistId: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
    if (selectedPlaylistDetail?.id === playlistId) {
      setSelectedPlaylistDetail(null);
      setActiveTab('library');
    }
  };

  const removeTrackFromPlaylist = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id === playlistId) {
          const updated = { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) };
          if (selectedPlaylistDetail?.id === playlistId) {
            setSelectedPlaylistDetail(updated);
          }
          return updated;
        }
        return pl;
      })
    );
  };

  const searchGlobalMusic = async (query: string, source = 'all') => {
    const clean = query.trim();
    if (!clean) {
      setGlobalSearchResults([]);
      setSearchCorrectedQuery(null);
      return;
    }
    setIsSearchingGlobal(true);
    setSearchError(null);
    setSearchCorrectedQuery(null);
    try {
      const res = await fetch(
        `/api/music/search?q=${encodeURIComponent(clean)}&source=${encodeURIComponent(source)}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to search global catalog');
      }
      setGlobalSearchResults(Array.isArray(data.tracks) ? deduplicateTracks(data.tracks) : []);
      setSearchCorrectedQuery(typeof data.correctedQuery === 'string' ? data.correctedQuery : null);
    } catch (err: any) {
      setSearchError(err.message || 'Search failed');
      setGlobalSearchResults([]);
      setSearchCorrectedQuery(null);
    } finally {
      setIsSearchingGlobal(false);
    }
  };

  const searchByExpression = async (description: string, cues: string[]) => {
    const clean = description.trim();
    if (clean.length < 3 && cues.length === 0) {
      setExpressionError('Describe how the song started, felt, or a line you remember.');
      return;
    }
    setIsSearchingExpression(true);
    setExpressionError(null);
    try {
      const res = await fetch('/api/music/expression-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: clean, cues }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Memory & Feeling search failed');
      }
      setExpressionResults(Array.isArray(data.matches) ? data.matches : []);
    } catch (err: any) {
      setExpressionError(err.message || 'Memory search failed');
      setExpressionResults([]);
    } finally {
      setIsSearchingExpression(false);
    }
  };

  const loadGlobalCharts = async (
    country = 'global',
    options: { silent?: boolean; force?: boolean } = {}
  ) => {
    activeChartCountryRef.current = country;
    const { silent = false, force = false } = options;
    const reqSeq = ++chartsRequestSeqRef.current;
    if (!silent) {
      setIsLoadingCharts(true);
      setChartsError(null);
    }
    try {
      const res = await fetch(
        `/api/music/charts?country=${encodeURIComponent(country)}${force ? '&refresh=1' : ''}`
      );
      const data = await res.json();
      if (reqSeq !== chartsRequestSeqRef.current) return;
      if (res.ok && Array.isArray(data.tracks)) {
        setChartTracks(mergeUserLikedState(data.tracks));
        setChartsUpdatedAt(typeof data.updatedAt === 'number' ? data.updatedAt : Date.now());
        setChartsError(null);
        if (typeof data.sourceLabel === 'string' && data.sourceLabel.trim()) {
          setChartsSourceLabel(data.sourceLabel.trim());
        }
      } else {
        setChartsError(data?.error || 'Could not load regional chart right now.');
      }
    } catch {
      if (reqSeq === chartsRequestSeqRef.current && !silent) {
        setChartsError('Network error while loading live charts. Please retry.');
      }
    } finally {
      if (reqSeq === chartsRequestSeqRef.current && !silent) {
        setIsLoadingCharts(false);
      }
    }
  };

  const fetchLyricsForTrack = async (
    track: Track,
    options?: {
      mode?: 'audio' | 'video';
      youtubeId?: string | null;
      durationSeconds?: number;
      force?: boolean;
    }
  ): Promise<string> => {
    const resolvedMode: 'audio' | 'video' = options?.mode || playbackModeRef.current;
    const resolvedYoutubeId =
      options?.youtubeId !== undefined
        ? options.youtubeId || ''
        : resolvedMode === 'video'
        ? activeYoutubeId || track.youtubeId || ''
        : track.youtubeId || '';
    const resolvedDuration = Math.round(
      options?.durationSeconds ||
        (resolvedMode === 'video'
          ? track.youtubeDurationSeconds || duration || track.durationSeconds
          : track.audioDurationSeconds || duration || track.durationSeconds) ||
        0
    );
    const ytDuration = Math.round(track.youtubeDurationSeconds || 0);

    const hasFreshSyncedForMode =
      !options?.force &&
      Boolean(track.lyrics && track.syncedLyrics) &&
      track.lyricMode === resolvedMode &&
      (resolvedDuration <= 45 ||
        !track.lyricDurationSeconds ||
        Math.abs(resolvedDuration - track.lyricDurationSeconds) <= 8);

    if (hasFreshSyncedForMode) return track.lyrics;

    try {
      const params = new URLSearchParams({
        artist: track.artist,
        title: track.title,
        trackId: track.id,
        youtubeId: resolvedYoutubeId,
        mode: resolvedMode,
      });
      if (resolvedDuration > 0) params.set('duration', String(resolvedDuration));
      if (ytDuration > 0) params.set('youtubeDuration', String(ytDuration));

      const res = await fetch(`/api/music/lyrics?${params.toString()}`);
      const data = await res.json();
      const text = typeof data.lyrics === 'string' ? data.lyrics : '';
      const synced = typeof data.syncedLyrics === 'string' ? data.syncedLyrics : '';
      const lyricSource = typeof data.lyricSource === 'string' ? (data.lyricSource as Track['lyricSource']) : undefined;
      const lyricDurationSeconds =
        typeof data.lyricDurationSeconds === 'number' ? data.lyricDurationSeconds : undefined;
      const lyricDurationMismatchSeconds =
        typeof data.durationMismatchSeconds === 'number' ? data.durationMismatchSeconds : undefined;

      if (text || synced) {
        const finalText = text || track.lyrics || '';
        const patch: Partial<Track> = {
          lyrics: finalText,
          syncedLyrics: synced,
          lyricSource,
          lyricDurationSeconds,
          lyricMode: resolvedMode,
          lyricDurationMismatchSeconds,
        };
        setTracks((prev) => prev.map((t) => (t.id === track.id ? { ...t, ...patch } : t)));
        if (currentTrackRef.current?.id === track.id && playbackModeRef.current === resolvedMode) {
          setCurrentTrack((prev) => (prev ? { ...prev, ...patch } : null));
        }
        if (selectedTrackDetail?.id === track.id) {
          setSelectedTrackDetail((prev) => (prev ? { ...prev, ...patch } : null));
        }
        return finalText;
      }
      return track.lyrics || '';
    } catch {
      return track.lyrics || '';
    }
  };

  const generateAIDJPlaylist = async (prompt: string, mood?: string) => {
    setIsGeneratingAI(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai-dj', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, mood: mood || 'Neural Session' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI DJ playlist');
      }
      if (Array.isArray(data.tracks) && data.tracks.length > 0) {
        const aiTracks: Track[] = data.tracks;
        setTracks((prev) => [...aiTracks, ...prev]);
        if (user) {
          const newPl: Playlist = {
            id: `ai-pl-${Date.now()}`,
            title: `AI Mix: ${prompt.slice(0, 28)}`,
            description: `Curated by ZUNELORA AI DJ for ${mood || 'Neural Session'}`,
            coverUrl: aiTracks[0].coverUrl || '/src/assets/images/cover_midnight_vinyl_1796479487604.jpg',
            creatorId: user.id,
            creatorName: 'ZUNELORA AI DJ',
            trackIds: aiTracks.map((t) => t.id),
            isPublic: true,
            likesCount: 1,
          };
          setPlaylists((prev) => [newPl, ...prev]);
          setSelectedPlaylistDetail(newPl);
          setActiveTab('playlist');
          playTrack(aiTracks[0], aiTracks);
        }
      } else {
        throw new Error('No playable tracks were matched for that prompt. Try a broader query.');
      }
    } catch (err: any) {
      setAiError(err.message || 'AI DJ generation failed');
      throw err;
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const clearOfflineError = () => setOfflineError(null);

  const isTrackSavedOffline = (trackId: string) =>
    offlineRecords.some((rec) => rec.id === trackId);

  const downloadTrackForOffline = async (track: Track) => {
    if (!user) return;
    if (downloadingTrackIds[track.id] !== undefined) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOfflineError('Connect to the internet to download new songs.');
      return;
    }

    setOfflineError(null);
    setDownloadingTrackIds((prev) => ({ ...prev, [track.id]: 0 }));

    try {
      let targetTrack = track;
      const needsFullAudio =
        !targetTrack.audioUrl ||
        targetTrack.audioUrl === '' ||
        (targetTrack.source === 'itunes' && !targetTrack.isFullTrack);

      if (needsFullAudio) {
        const fullPatch = await resolveFullAudioForTrack(targetTrack);
        if (fullPatch?.audioUrl) {
          targetTrack = { ...targetTrack, ...fullPatch };
          mergeTrackMetadata(targetTrack.id, fullPatch);
        } else {
          throw new Error(`Direct audio stream could not be verified for "${targetTrack.title}".`);
        }
      }

      const sourceUrl = targetTrack.audioUrl;
      if (!sourceUrl) {
        throw new Error('No downloadable audio stream available for this track.');
      }

      const fetchEndpoint =
        sourceUrl.startsWith('/api/music/sc-hls/') || sourceUrl.startsWith('https://')
          ? `/api/music/download?url=${encodeURIComponent(sourceUrl)}`
          : sourceUrl;

      const audioRes = await fetch(fetchEndpoint);
      if (!audioRes.ok) {
        throw new Error('Failed to download track audio.');
      }

      const contentType = audioRes.headers.get('content-type') || 'audio/mpeg';
      const contentLengthHeader = audioRes.headers.get('content-length');
      const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

      let audioBlob: Blob;
      if (audioRes.body && typeof audioRes.body.getReader === 'function') {
        const reader = audioRes.body.getReader();
        const chunks: BlobPart[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const pct = totalBytes > 0 ? Math.min(99, Math.round((received / totalBytes) * 100)) : -1;
            setDownloadingTrackIds((prev) => ({ ...prev, [track.id]: pct }));
          }
        }
        audioBlob = new Blob(chunks, { type: contentType });
      } else {
        audioBlob = await audioRes.blob();
      }

      if (audioBlob.size < 1024) {
        throw new Error('Downloaded audio file was empty or incomplete.');
      }

      let coverBlob: Blob | undefined;
      if (targetTrack.coverUrl) {
        try {
          const coverEndpoint = targetTrack.coverUrl.startsWith('https://')
            ? `/api/music/download-cover?url=${encodeURIComponent(targetTrack.coverUrl)}`
            : targetTrack.coverUrl;
          const covRes = await fetch(coverEndpoint);
          if (covRes.ok) {
            coverBlob = await covRes.blob();
          }
        } catch {}
      }

      await saveOfflineTrack(targetTrack, audioBlob, coverBlob);
      try {
        await navigator.storage?.persist?.();
      } catch {}
      await refreshOfflineVault();
    } catch (err: any) {
      setOfflineError(err?.message || 'Offline download failed.');
    } finally {
      setDownloadingTrackIds((prev) => {
        const next = { ...prev };
        delete next[track.id];
        return next;
      });
    }
  };

  const downloadTrackToDevice = async (track: Track) => {
    try {
      let targetTrack = track;
      const needsFullAudio =
        !targetTrack.audioUrl ||
        targetTrack.audioUrl === '' ||
        (targetTrack.source === 'itunes' && !targetTrack.isFullTrack);

      if (needsFullAudio) {
        const fullPatch = await resolveFullAudioForTrack(targetTrack);
        if (fullPatch?.audioUrl) {
          targetTrack = { ...targetTrack, ...fullPatch };
          mergeTrackMetadata(targetTrack.id, fullPatch);
        } else {
          throw new Error(`Direct audio stream could not be verified for "${targetTrack.title}".`);
        }
      }
      const sourceUrl = targetTrack.audioUrl;
      if (!sourceUrl) throw new Error('No audio URL available for this track.');

      const fetchEndpoint =
        sourceUrl.startsWith('/api/music/sc-hls/') || sourceUrl.startsWith('https://')
          ? `/api/music/download?url=${encodeURIComponent(sourceUrl)}`
          : sourceUrl;

      const res = await fetch(fetchEndpoint);
      if (!res.ok) throw new Error('Failed to download audio file');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeTitle = (targetTrack.title || 'track').replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '_');
      const safeArtist = (targetTrack.artist || 'artist').replace(/[^a-zA-Z0-9\u0980-\u09FF]/g, '_');
      a.download = `${safeArtist} - ${safeTitle}.mp3`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setOfflineError(err?.message || 'Device download failed.');
    }
  };

  const removeOfflineTrack = async (trackId: string) => {
    await deleteOfflineTrack(trackId);
    await refreshOfflineVault();
  };

  const clearOfflineVault = async () => {
    await clearAllOfflineTracks();
    await refreshOfflineVault();
  };

  const exportAccountBackup = (): string => {
    const payload = {
      version: 1,
      app: 'ZUNELORA',
      exportedAt: new Date().toISOString(),
      siteLang,
      user,
      tracks: tracks.slice(0, 120),
      playlists,
      comments: comments.slice(0, 300),
      listeningHistory: listeningHistory.slice(0, 1500),
      followedArtistIds,
      artistProfiles,
    };
    return JSON.stringify(payload, null, 2);
  };

  const importAccountBackup = (
    rawJson: string
  ): { ok: boolean; error?: string; summary?: string } => {
    try {
      const parsed = JSON.parse(rawJson);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        (parsed.app !== 'ZUNELORA' && parsed.app !== 'GlobalBeat')
      ) {
        return { ok: false, error: 'Invalid backup file. Please choose a ZUNELORA .json backup.' };
      }

      if (parsed.user && typeof parsed.user === 'object' && parsed.user.displayName) {
        setUser(parsed.user);
      }
      if (Array.isArray(parsed.tracks) && parsed.tracks.length > 0) {
        setTracks(parsed.tracks);
      }
      if (Array.isArray(parsed.playlists)) {
        setPlaylists(parsed.playlists);
      }
      if (Array.isArray(parsed.comments)) {
        setComments(parsed.comments);
      }
      if (Array.isArray(parsed.listeningHistory)) {
        setListeningHistory(parsed.listeningHistory);
      }
      if (Array.isArray(parsed.followedArtistIds)) {
        setFollowedArtistIds(parsed.followedArtistIds);
        localStorage.setItem('globalbeat_followed_artists_v2', JSON.stringify(parsed.followedArtistIds));
      }
      if (parsed.artistProfiles && typeof parsed.artistProfiles === 'object') {
        setArtistProfiles(parsed.artistProfiles);
        localStorage.setItem('globalbeat_artist_profiles_v2', JSON.stringify(parsed.artistProfiles));
      }
      if (typeof parsed.siteLang === 'string') {
        setSiteLang(parsed.siteLang);
      }
      const plCount = Array.isArray(parsed.playlists) ? parsed.playlists.length : playlists.length;
      const evCount = Array.isArray(parsed.listeningHistory)
        ? parsed.listeningHistory.length
        : listeningHistory.length;
      showToast('Library & profile restored cleanly!');
      return {
        ok: true,
        summary: `Restored ${plCount} playlists and ${evCount} listening events.`,
      };
    } catch {
      return { ok: false, error: 'Could not read JSON backup file.' };
    }
  };

  return (
    <MusicContext.Provider
      value={{
        user,
        signIn,
        signUp,
        logout,
        updateProfile,
        updateTastePreferences,
        tracks,
        recommendedTracks,
        isLoadingRecommendations,
        handpickedUpdatedAt,
        handpickedBasisLabel,
        loadPersonalizedRecommendations,
        globalSearchResults,
        isSearchingGlobal,
        searchError,
        searchCorrectedQuery,
        searchGlobalMusic,
        expressionResults,
        isSearchingExpression,
        expressionError,
        searchByExpression,
        chartTracks,
        isLoadingCharts,
        chartsUpdatedAt,
        chartsSourceLabel,
        chartsError,
        loadGlobalCharts,
        hypeLeaderboard,
        hypeMetaById,
        hypeActivityFeed,
        hypeLiveStatus,
        isLoadingHype,
        hypeStats,
        loadHypeLeaderboard,
        recentlyPlayed,
        playlists,
        comments,
        currentTrack,
        isPlaying,
        isResolvingStream,
        currentTime,
        duration,
        volume,
        isShuffle,
        isRepeat,
        queue,
        eqPreset,
        setEqPreset: handleSetEqPreset,
        eqBands,
        setEqBand,
        isSpatialAudio,
        toggleSpatialAudio,
        isVolumeNormalized,
        toggleVolumeNormalization,
        audioStylePreset,
        setAudioStylePreset,
        playbackSpeed,
        setPlaybackSpeed,
        sleepTimerMinutes,
        setSleepTimer,
        sleepTimerMode,
        setSleepTimerMode,
        sleepTimerTargetTimeMs,
        playbackMode,
        switchToAudioMode,
        switchToVideoMode,
        videoBlockedNotice,
        isCinemaOpen,
        setIsCinemaOpen,
        activeYoutubeId,
        playTrack,
        playTrackNext,
        addTrackToQueue,
        moveQueueItem,
        removeFromQueue,
        resolveFullAudioForTrack,
        togglePlay,
        seekTo,
        setVolume,
        toggleShuffle,
        toggleRepeat,
        playNext,
        playPrev,
        toggleLikeTrack,
        hypeTrack,
        addComment,
        createPlaylist,
        deletePlaylist,
        addTrackToPlaylist,
        removeTrackFromPlaylist,
        fetchLyricsForTrack,
        generateAIDJPlaylist,
        isGeneratingAI,
        aiError,
        activeTab,
        setActiveTab,
        searchQueryInput,
        setSearchQueryInput,
        searchInitialMode,
        setSearchInitialMode,
        selectedTrackDetail,
        setSelectedTrackDetail,
        selectedPlaylistDetail,
        setSelectedPlaylistDetail,
        offlineRecords,
        downloadingTrackIds,
        offlineStorageSummary,
        offlineError,
        clearOfflineError,
        isTrackSavedOffline,
        downloadTrackForOffline,
        downloadTrackToDevice,
        removeOfflineTrack,
        clearOfflineVault,
        sharingTrack,
        openShareModal,
        closeShareModal,
        artistProfiles,
        followedArtistIds,
        selectedArtistId,
        setSelectedArtistId,
        toggleFollowArtist,
        getOrCreateArtistProfile,
        navigateToArtist: (artistName: string, coverUrl?: string, genre?: string) => {
          const clean = artistName.split(',')[0].trim() || artistName.trim();
          const profile = getOrCreateArtistProfile(clean);
          if (coverUrl && profile.avatarUrl === DEFAULT_USER_AVATAR) {
            setArtistProfiles((prev) => {
              const next = {
                ...prev,
                [profile.id]: {
                  ...profile,
                  avatarUrl: coverUrl,
                  genre: genre || profile.genre,
                },
              };
              localStorage.setItem('globalbeat_artist_profiles_v2', JSON.stringify(next));
              return next;
            });
          }
          setSelectedArtistId(profile.id);
          setSelectedTrackDetail(null);
          setSelectedPlaylistDetail(null);
          setActiveTab('artist');
        },
        listeningHistory,
        playWeeklyMix: () => {
          const report = computeListeningReport(listeningHistory, Date.now(), 'week');
          const topIds = new Set(report.topTracks.map((t) => t.trackId));
          const poolMap = new Map<string, Track>();
          for (const t of [...tracks, ...recommendedTracks, ...recentlyPlayed]) {
            if (!poolMap.has(t.id)) poolMap.set(t.id, t);
          }
          const mixTracks = Array.from(poolMap.values()).filter((t) => topIds.has(t.id));
          const queueSeed =
            mixTracks.length > 0
              ? mixTracks
              : recentlyPlayed.length > 0
              ? recentlyPlayed
              : tracks.slice(0, 6);
          if (queueSeed.length > 0) {
            playTrack(queueSeed[0], queueSeed);
            showToast('Playing your Weekly Top Mix');
          }
        },
        continueAsGuest,
        toastMessage,
        showToast,
        dismissToast,
        isAutoRadioEnabled,
        toggleAutoRadio,
        isDataSaver,
        toggleDataSaver,
        activeMoodLabel,
        launchMoodCapsule,
        resumableSession,
        resumeLastSession,
        dismissResumeSession,
        ambientSound,
        setAmbientSound,
        ambientVolume,
        setAmbientVolume,
        uiLang,
        setUiLang,
        siteLang,
        setSiteLang,
        isTranslatingSite,
        isGuideOpen,
        setIsGuideOpen,
        savedDeviceProfiles: readAccountsRegistry().map((a) => ({
          email: a.email,
          displayName: a.displayName,
          avatarUrl: a.avatarUrl,
        })),
        isKaraokeVocalSoften,
        toggleKaraokeVocalSoften,
        isCrossfadeEnabled,
        toggleCrossfade,
        launchContextRoutine,
        exportAccountBackup,
        importAccountBackup,
        jamRoom,
        isJamHost,
        isJamModalOpen,
        setIsJamModalOpen,
        createJamRoom,
        joinJamRoom,
        leaveJamRoom,
        sendJamReaction,
        addTrackToJamQueue,
        removeTrackFromJamQueue,
        playTrackFromJamQueue,
        sendJamChatMessage,
        localTracks,
        addLocalAudioFiles,
        removeLocalTrack,
        isDrivingMode,
        setIsDrivingMode,
        firebaseUid,
        isSyncingCloud,
        cloudLastSyncedAt,
        cloudSyncError,
        signInWithGoogle,
        syncToCloud,
        setExternalPlaybackHold,
        resumeHeldPlayback,
        allowHypeSignals,
        setAllowHypeSignals,
      }}
    >
      {children}
    </MusicContext.Provider>
  );
};

export const useMusic = () => {
  const context = useContext(MusicContext);
  if (!context) throw new Error('useMusic must be used within a MusicProvider');
  return context;
};
