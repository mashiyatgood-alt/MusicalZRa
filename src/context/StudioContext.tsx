import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdCampaign,
  AdCampaignStatus,
  AdCampaignType,
  AdDeliveryMode,
  AdminHealthSnapshot,
  AdminUserAccountStatus,
  AdminUserSummary,
  AnnouncementTone,
  AuditLogCategory,
  AuditLogEntry,
  BroadcastAnnouncement,
  CreatorTrack,
  CreatorTrackStatus,
  PlatformConfig,
  StaffPermissionKey,
  StaffRole,
  StaffRoleMember,
  Track,
  UserModerationStatus,
} from '../types';
import {
  AdCampaignInput,
  CreatorSubmissionInput,
  creatorTrackToPlayableTrack,
  emailToStaffDocId,
  formatMmSs,
  getCampaignContentVersionKey,
  isPrimarySuperAdminEmail,
  isStudioAdmin,
  makeSafeDocId,
  normalizeAdCampaignFormats,
  normalizeStaffEmail,
  pickBestCampaign,
  resolveAdBreakFormat,
  resolveEffectiveStaffRole,
  sanitizeSafeUrl,
  sanitizeUsernameForRule,
  shouldTriggerAdBreak,
  validateAdCampaign,
  validateCreatorSubmission,
} from '../utils/studioLogic';
import {
  canAssignStaffRole,
  DEFAULT_PLATFORM_CONFIG,
  hasStaffPermission,
} from '../utils/adminLogic';

const AD_FREE_STORAGE_KEY = 'zunelora_ad_free_until_v1';
const POPUP_TAB_SESSION_PREFIX = 'zunelora_popup_tab_seen_v3_';
const LEGACY_POPUP_LS_PREFIX = 'zunelora_popup_v2_shown_';

function toMs(val: any): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val.seconds === 'number') return val.seconds * 1000;
  return 0;
}

function mapCreatorTrackDoc(id: string, d: Record<string, any>): CreatorTrack {
  return {
    id,
    ownerId: String(d.ownerId || ''),
    ownerName: String(d.ownerName || 'Creator'),
    ownerUsername: String(d.ownerUsername || 'creator'),
    ownerAvatar: String(d.ownerAvatar || ''),
    title: String(d.title || 'Untitled'),
    artist: String(d.artist || 'Unknown Artist'),
    album: String(d.album || 'Original Release'),
    genre: String(d.genre || 'Global Pop'),
    mediaType: d.mediaType === 'video' ? 'video' : 'audio',
    duration: String(d.duration || '3:00'),
    durationSeconds: Number(d.durationSeconds || 0),
    coverUrl: String(d.coverUrl || ''),
    audioUrl: String(d.audioUrl || ''),
    videoUrl: String(d.videoUrl || ''),
    youtubeId: String(d.youtubeId || ''),
    lyrics: String(d.lyrics || ''),
    copyrightConfirmed: Boolean(d.copyrightConfirmed),
    status: (['pending', 'changes_requested', 'approved', 'rejected'].includes(d.status)
      ? d.status
      : 'pending') as CreatorTrackStatus,
    reviewNote: String(d.reviewNote || ''),
    reviewedBy: String(d.reviewedBy || ''),
    isPromoted: Boolean(d.isPromoted),
    isFeatured: Boolean(d.isFeatured),
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
  };
}

function mapAdCampaignDoc(id: string, d: Record<string, any>): AdCampaign {
  const fallbackType = (['audio_preroll', 'video_preroll', 'banner', 'popup'].includes(d.type)
    ? d.type
    : 'banner') as AdCampaign['type'];
  const formats = normalizeAdCampaignFormats({
    type: fallbackType,
    formats: Array.isArray(d.formats) ? d.formats : undefined,
  });
  const deliveryModes: AdDeliveryMode =
    d.deliveryModes === 'audio_only' || d.deliveryModes === 'video_only' ? d.deliveryModes : 'both';

  return {
    id,
    title: String(d.title || 'Sponsored Release'),
    description: String(d.description || ''),
    sponsorName: String(d.sponsorName || 'ZUNELORA'),
    type: fallbackType,
    formats,
    deliveryModes,
    mediaUrl: String(d.mediaUrl || ''),
    audioMediaUrl: String(d.audioMediaUrl || ''),
    videoMediaUrl: String(d.videoMediaUrl || ''),
    youtubeId: String(d.youtubeId || ''),
    coverUrl: String(d.coverUrl || ''),
    ctaLabel: String(d.ctaLabel || 'Listen Now'),
    ctaUrl: String(d.ctaUrl || ''),
    linkedTrackId: String(d.linkedTrackId || ''),
    targetGenre: String(d.targetGenre || 'all'),
    skipAfterSeconds: Number(d.skipAfterSeconds ?? 5),
    frequencyEveryTracks: Math.max(1, Number(d.frequencyEveryTracks ?? 1)),
    priority: Number(d.priority ?? 5),
    startAtMs: Number(d.startAtMs || 0),
    endAtMs: Number(d.endAtMs || 0),
    status: (['active', 'paused', 'ended'].includes(d.status)
      ? d.status
      : 'active') as AdCampaignStatus,
    impressions: Number(d.impressions || 0),
    plays: Number(d.plays || 0),
    clicks: Number(d.clicks || 0),
    skips: Number(d.skips || 0),
    completes: Number(d.completes || 0),
    createdAtMs: toMs(d.createdAt),
    updatedAtMs: toMs(d.updatedAt),
  };
}

export interface StudioContextType {
  fbUser: FirebaseUser | null;
  authReady: boolean;
  isAdmin: boolean;
  staffRole: StaffRole | null;
  hasPermission: (perm: StaffPermissionKey) => boolean;
  staffMembers: StaffRoleMember[];
  saveStaffMember: (input: {
    email: string;
    role: StaffRole;
    displayName: string;
    active: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  removeStaffMember: (id: string, email: string) => Promise<{ ok: boolean; error?: string }>;
  approvedCreatorTracks: CreatorTrack[];
  approvedPlayableTracks: Track[];
  mySubmissions: CreatorTrack[];
  myUserStatus: UserModerationStatus | null;
  adminAllTracks: CreatorTrack[];
  adminUsers: AdminUserSummary[];
  adminUserStatuses: Record<string, UserModerationStatus>;
  adminUserNotes: Record<string, string>;
  auditLogs: AuditLogEntry[];
  activeAnnouncements: BroadcastAnnouncement[];
  allAnnouncements: BroadcastAnnouncement[];
  platformConfig: PlatformConfig;
  pendingCount: number;
  adCampaigns: AdCampaign[];
  activeBannerCampaign: AdCampaign | null;
  pendingPopupCampaign: AdCampaign | null;
  activeAdBreak: { campaign: AdCampaign; isPreview?: boolean; resolvedFormat?: 'audio_preroll' | 'video_preroll' } | null;
  adFreeUntilMs: number;
  dismissPopupCampaign: (campaignId: string, contentKey?: string) => void;
  previewCampaign: (campaign: AdCampaign, preferredFormat?: AdCampaignType) => void;
  closeAdBreak: (wasSkipped: boolean) => void;
  checkAndTriggerAdBreak: (opts: {
    playbackMode: 'audio' | 'video';
    trackGenre?: string;
    sleepTimerActive: boolean;
    isDrivingMode: boolean;
    onResume: () => void;
  }) => boolean;
  activateAdFreeReward: (minutes?: number) => void;
  uploadMediaFile: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>;
  submitCreatorTrack: (
    input: CreatorSubmissionInput,
    profileMeta: { displayName: string; username: string; avatarUrl: string },
    options?: { publishDirectly?: boolean }
  ) => Promise<{ ok: boolean; error?: string; id?: string }>;
  resubmitCreatorTrack: (
    track: CreatorTrack,
    input: CreatorSubmissionInput
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteCreatorTrack: (trackId: string) => Promise<{ ok: boolean; error?: string }>;
  reviewCreatorTrack: (
    trackId: string,
    patch: {
      status?: CreatorTrackStatus;
      reviewNote?: string;
      isPromoted?: boolean;
      isFeatured?: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateCreatorTrackMetadata: (
    trackId: string,
    patch: {
      title: string;
      artist: string;
      album: string;
      genre: string;
      lyrics: string;
      coverUrl: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  bulkReviewCreatorTracks: (
    trackIds: string[],
    status: CreatorTrackStatus,
    reviewNote: string
  ) => Promise<{ ok: boolean; updated: number; error?: string }>;
  updateUserModeration: (
    uid: string,
    patch: {
      isVerified?: boolean;
      status?: AdminUserAccountStatus;
      publicReason?: string;
    },
    targetLabel?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  saveAdminUserNote: (
    uid: string,
    note: string,
    targetLabel?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  saveAnnouncement: (
    input: {
      title: string;
      message: string;
      tone: AnnouncementTone;
      ctaLabel: string;
      ctaUrl: string;
      active: boolean;
    },
    existing?: BroadcastAnnouncement | null
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleAnnouncementActive: (id: string, active: boolean, title?: string) => Promise<{ ok: boolean; error?: string }>;
  deleteAnnouncement: (id: string, title?: string) => Promise<{ ok: boolean; error?: string }>;
  savePlatformConfig: (patch: Partial<PlatformConfig>) => Promise<{ ok: boolean; error?: string }>;
  fetchAdminHealth: () => Promise<{ ok: boolean; data?: AdminHealthSnapshot; error?: string }>;
  forceSyncGlobalCharts: () => Promise<{ ok: boolean; clearedCacheKeys?: number; error?: string }>;
  moderateHypeEntry: (
    trackId: string,
    action: 'boost' | 'reset' | 'remove',
    targetLabel?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  saveAdCampaign: (
    input: AdCampaignInput,
    existingCampaign?: AdCampaign | null
  ) => Promise<{ ok: boolean; error?: string; id?: string }>;
  setAdCampaignStatus: (
    campaignId: string,
    status: AdCampaignStatus
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteAdCampaign: (campaignId: string) => Promise<{ ok: boolean; error?: string }>;
  recordAdMetric: (
    campaignId: string,
    metric: 'impressions' | 'plays' | 'clicks' | 'skips' | 'completes'
  ) => Promise<void>;
}

const StudioContext = createContext<StudioContextType | undefined>(undefined);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [myStaffRoleDoc, setMyStaffRoleDoc] = useState<{
    email?: string;
    role?: StaffRole;
    active?: boolean;
  } | null>(null);
  const [staffMembers, setStaffMembers] = useState<StaffRoleMember[]>([]);

  const [approvedCreatorTracks, setApprovedCreatorTracks] = useState<CreatorTrack[]>([]);
  const [mySubmissions, setMySubmissions] = useState<CreatorTrack[]>([]);
  const [myUserStatus, setMyUserStatus] = useState<UserModerationStatus | null>(null);
  const [adminAllTracks, setAdminAllTracks] = useState<CreatorTrack[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>([]);
  const [adminUserStatuses, setAdminUserStatuses] = useState<Record<string, UserModerationStatus>>({});
  const [adminUserNotes, setAdminUserNotes] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [activeAnnouncements, setActiveAnnouncements] = useState<BroadcastAnnouncement[]>([]);
  const [allAnnouncements, setAllAnnouncements] = useState<BroadcastAnnouncement[]>([]);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>([]);

  const [activeAdBreak, setActiveAdBreak] = useState<{
    campaign: AdCampaign;
    isPreview?: boolean;
    resolvedFormat?: 'audio_preroll' | 'video_preroll';
  } | null>(null);
  const [previewPopupCampaign, setPreviewPopupCampaign] = useState<AdCampaign | null>(null);
  const [dismissedPopupKeys, setDismissedPopupKeys] = useState<string[]>([]);
  const [scheduleTick, setScheduleTick] = useState<number>(() => Date.now());

  const resumeAfterAdRef = useRef<(() => void) | null>(null);
  const tracksSinceLastAdRef = useRef<number>(0);

  const [adFreeUntilMs, setAdFreeUntilMs] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(AD_FREE_STORAGE_KEY) || 0);
      return Number.isFinite(saved) && saved > Date.now() ? saved : 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    try {
      const staleKeys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(LEGACY_POPUP_LS_PREFIX)) {
          staleKeys.push(k);
        }
      }
      staleKeys.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // ignore storage cleanup errors
    }
    const timer = setInterval(() => setScheduleTick(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (nextUser && !nextUser.isAnonymous && nextUser.emailVerified) {
        setFbUser(nextUser);
        try {
          const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
          setHasAdminDoc(adminSnap.exists());
        } catch {
          setHasAdminDoc(false);
        }
      } else {
        setFbUser(null);
        setHasAdminDoc(false);
        setMyStaffRoleDoc(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Real-time live subscription to the current user's assigned staff role doc (by verified email)
  useEffect(() => {
    const email = fbUser?.email;
    const verified = fbUser?.emailVerified;
    if (!authReady || !email || !verified) {
      setMyStaffRoleDoc(null);
      return;
    }
    const staffDocId = emailToStaffDocId(email);
    if (!staffDocId) {
      setMyStaffRoleDoc(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'staffRoles', staffDocId),
      (snap) => {
        if (!snap.exists()) {
          setMyStaffRoleDoc(null);
          return;
        }
        const d = snap.data() as Record<string, any>;
        const roleVal = String(d.role || '') as StaffRole;
        setMyStaffRoleDoc({
          email: String(d.email || ''),
          role: ['super_admin', 'admin', 'manager', 'moderator', 'staff'].includes(roleVal)
            ? roleVal
            : undefined,
          active: Boolean(d.active),
        });
      },
      () => {
        setMyStaffRoleDoc(null);
      }
    );
    return unsub;
  }, [authReady, fbUser?.email, fbUser?.emailVerified]);

  const staffRole = useMemo(
    () =>
      resolveEffectiveStaffRole({
        email: fbUser?.email,
        emailVerified: fbUser?.emailVerified,
        hasAdminDoc,
        staffRoleDoc: myStaffRoleDoc,
      }),
    [fbUser?.email, fbUser?.emailVerified, hasAdminDoc, myStaffRoleDoc]
  );

  const isAdmin = useMemo(
    () => isStudioAdmin(fbUser?.email, fbUser?.emailVerified, hasAdminDoc, staffRole),
    [fbUser?.email, fbUser?.emailVerified, hasAdminDoc, staffRole]
  );

  const hasPermission = useCallback(
    (perm: StaffPermissionKey) => hasStaffPermission(staffRole, perm),
    [staffRole]
  );

  // Publicly approved creator & admin tracks (live sync)
  useEffect(() => {
    const path = 'creatorTracks';
    const q = query(
      collection(db, path),
      where('status', '==', 'approved'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapCreatorTrackDoc(d.id, d.data() as Record<string, any>))
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setApprovedCreatorTracks(list);
      },
      (err) => {
        console.warn('Creator tracks public feed unavailable:', err?.message || err);
      }
    );
    return unsub;
  }, []);

  // Current user's own submissions (pending, changes_requested, approved, rejected)
  useEffect(() => {
    const uid = fbUser?.uid;
    if (!authReady || !uid) {
      setMySubmissions([]);
      return;
    }
    const path = 'creatorTracks';
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapCreatorTrackDoc(d.id, d.data() as Record<string, any>))
          .sort((a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0));
        setMySubmissions(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, fbUser?.uid]);

  // Admin full approval & catalog queue
  useEffect(() => {
    if (!authReady || !fbUser?.uid || !isAdmin) {
      setAdminAllTracks([]);
      return;
    }
    const path = 'creatorTracks';
    const q = query(collection(db, path), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapCreatorTrackDoc(d.id, d.data() as Record<string, any>))
          .sort((a, b) => {
            if (a.status === 'pending' && b.status !== 'pending') return -1;
            if (b.status === 'pending' && a.status !== 'pending') return 1;
            return (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0);
          });
        setAdminAllTracks(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, fbUser?.uid, isAdmin]);

  // Ad campaigns (all for Admin, active-only for listeners/guests)
  useEffect(() => {
    const path = 'adCampaigns';
    const q =
      authReady && isAdmin
        ? query(collection(db, path), limit(60))
        : query(collection(db, path), where('status', '==', 'active'), limit(30));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapAdCampaignDoc(d.id, d.data() as Record<string, any>))
          .sort((a, b) => (b.priority || 0) - (a.priority || 0));
        setAdCampaigns(list);
      },
      (err) => {
        console.warn('Ad campaigns listener unavailable:', err?.message || err);
      }
    );
    return unsub;
  }, [authReady, isAdmin]);

  // Global platform config (public read for kill-switch, frequency cap & maintenance mode)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'platformConfig', 'global'),
      (snap) => {
        if (!snap.exists()) {
          setPlatformConfig(DEFAULT_PLATFORM_CONFIG);
          return;
        }
        const d = snap.data() as Record<string, any>;
        setPlatformConfig({
          id: 'global',
          adsEnabled: d.adsEnabled !== false,
          globalFrequencyCap: Math.max(1, Math.min(20, Number(d.globalFrequencyCap ?? 1))),
          maintenanceMode: Boolean(d.maintenanceMode),
          maintenanceMessage: String(d.maintenanceMessage || DEFAULT_PLATFORM_CONFIG.maintenanceMessage),
          uploadsEnabled: d.uploadsEnabled !== false,
          allowHypeSignals: d.allowHypeSignals !== false,
          updatedBy: String(d.updatedBy || ''),
          updatedAtMs: toMs(d.updatedAt),
        });
      },
      () => {
        // Fallback silently to defaults if doc doesn't exist yet
      }
    );
    return unsub;
  }, []);

  // Signed-in user's moderation/verification status
  useEffect(() => {
    const uid = fbUser?.uid;
    if (!authReady || !uid) {
      setMyUserStatus(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'userStatus', uid),
      (snap) => {
        if (!snap.exists()) {
          setMyUserStatus(null);
          return;
        }
        const d = snap.data() as Record<string, any>;
        setMyUserStatus({
          uid: String(d.uid || uid),
          isVerified: Boolean(d.isVerified),
          status: (['active', 'warned', 'suspended'].includes(d.status)
            ? d.status
            : 'active') as AdminUserAccountStatus,
          publicReason: String(d.publicReason || ''),
          updatedBy: String(d.updatedBy || ''),
          updatedAtMs: toMs(d.updatedAt),
        });
      },
      () => setMyUserStatus(null)
    );
    return unsub;
  }, [authReady, fbUser?.uid]);

  // Broadcast announcements (public sees active only; Admin sees all)
  useEffect(() => {
    const q =
      authReady && isAdmin
        ? query(collection(db, 'announcements'), limit(40))
        : query(collection(db, 'announcements'), where('active', '==', true), limit(10));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: BroadcastAnnouncement[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data() as Record<string, any>;
            return {
              id: docSnap.id,
              title: String(d.title || ''),
              message: String(d.message || ''),
              tone: (['info', 'promo', 'warning'].includes(d.tone) ? d.tone : 'info') as AnnouncementTone,
              ctaLabel: String(d.ctaLabel || ''),
              ctaUrl: String(d.ctaUrl || ''),
              active: Boolean(d.active),
              createdBy: String(d.createdBy || ''),
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
          .sort((a, b) => (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs));
        if (isAdmin) {
          setAllAnnouncements(list);
          setActiveAnnouncements(list.filter((a) => a.active));
        } else {
          setActiveAnnouncements(list);
          setAllAnnouncements([]);
        }
      },
      () => {
        // optional announcements feed
      }
    );
    return unsub;
  }, [authReady, isAdmin]);

  // Admin-only listeners: user directory, moderation statuses, internal notes, audit logs, staff roles
  useEffect(() => {
    if (!authReady || !fbUser?.uid || !isAdmin) {
      setAdminUsers([]);
      setAdminUserStatuses({});
      setAdminUserNotes({});
      setAuditLogs([]);
      setStaffMembers([]);
      return;
    }

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), limit(120)),
      (snap) => {
        const list: AdminUserSummary[] = snap.docs.map((docSnap) => {
          const d = docSnap.data() as Record<string, any>;
          return {
            uid: String(d.uid || docSnap.id),
            displayName: String(d.displayName || 'Listener'),
            username: String(d.username || 'listener'),
            avatarUrl: String(d.avatarUrl || ''),
            bio: String(d.bio || ''),
            favoriteGenres: Array.isArray(d.favoriteGenres)
              ? d.favoriteGenres.map((g) => String(g)).slice(0, 10)
              : [],
            uiLang: d.uiLang === 'bn' ? 'bn' : 'en',
            siteLang: String(d.siteLang || 'en'),
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        setAdminUsers(list);
      },
      (err) => console.warn('Admin users directory unavailable:', err?.message || err)
    );

    const unsubStatuses = onSnapshot(
      query(collection(db, 'userStatus'), limit(150)),
      (snap) => {
        const next: Record<string, UserModerationStatus> = {};
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, any>;
          next[docSnap.id] = {
            uid: String(d.uid || docSnap.id),
            isVerified: Boolean(d.isVerified),
            status: (['active', 'warned', 'suspended'].includes(d.status)
              ? d.status
              : 'active') as AdminUserAccountStatus,
            publicReason: String(d.publicReason || ''),
            updatedBy: String(d.updatedBy || ''),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        setAdminUserStatuses(next);
      },
      (err) => console.warn('Admin userStatus unavailable:', err?.message || err)
    );

    const unsubNotes = onSnapshot(
      query(collection(db, 'adminUserNotes'), limit(150)),
      (snap) => {
        const next: Record<string, string> = {};
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, any>;
          next[docSnap.id] = String(d.note || '');
        });
        setAdminUserNotes(next);
      },
      (err) => console.warn('Admin notes unavailable:', err?.message || err)
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'auditLogs'), limit(80)),
      (snap) => {
        const list: AuditLogEntry[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data() as Record<string, any>;
            return {
              id: docSnap.id,
              actorUid: String(d.actorUid || ''),
              actorEmail: String(d.actorEmail || ''),
              category: ([
                'track',
                'ad',
                'user',
                'announcement',
                'config',
                'chart',
                'staff',
                'system',
              ].includes(d.category)
                ? d.category
                : 'system') as AuditLogCategory,
              action: String(d.action || ''),
              targetId: String(d.targetId || ''),
              targetLabel: String(d.targetLabel || ''),
              details: String(d.details || ''),
              createdAtMs: toMs(d.createdAt),
            };
          })
          .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setAuditLogs(list);
      },
      (err) => console.warn('Audit logs unavailable:', err?.message || err)
    );

    const unsubStaff = onSnapshot(
      query(collection(db, 'staffRoles'), limit(80)),
      (snap) => {
        const list: StaffRoleMember[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data() as Record<string, any>;
            const r = String(d.role || 'staff') as StaffRole;
            return {
              id: docSnap.id,
              email: String(d.email || ''),
              role: ['super_admin', 'admin', 'manager', 'moderator', 'staff'].includes(r) ? r : 'staff',
              displayName: String(d.displayName || ''),
              active: Boolean(d.active),
              addedBy: String(d.addedBy || ''),
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
          .sort((a, b) => (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs));
        setStaffMembers(list);
      },
      (err) => console.warn('Staff roles directory unavailable:', err?.message || err)
    );

    return () => {
      unsubUsers();
      unsubStatuses();
      unsubNotes();
      unsubLogs();
      unsubStaff();
    };
  }, [authReady, fbUser?.uid, isAdmin]);

  const approvedPlayableTracks = useMemo(
    () => approvedCreatorTracks.map(creatorTrackToPlayableTrack),
    [approvedCreatorTracks]
  );

  const pendingCount = useMemo(
    () => adminAllTracks.filter((t) => t.status === 'pending').length,
    [adminAllTracks]
  );

  const activeBannerCampaign = useMemo(
    () => (platformConfig.adsEnabled ? pickBestCampaign(adCampaigns, 'banner', scheduleTick) : null),
    [adCampaigns, platformConfig.adsEnabled, scheduleTick]
  );

  const pendingPopupCampaign = useMemo(() => {
    if (previewPopupCampaign) return previewPopupCampaign;
    if (!platformConfig.adsEnabled) return null;
    if (adFreeUntilMs > scheduleTick) return null;
    const activePopups = adCampaigns.filter((c) => {
      const versionKey = getCampaignContentVersionKey(c);
      if (dismissedPopupKeys.includes(versionKey)) return false;
      try {
        if (window.sessionStorage.getItem(`${POPUP_TAB_SESSION_PREFIX}${versionKey}`) === '1') {
          return false;
        }
      } catch {
        // ignore storage error
      }
      return true;
    });
    return pickBestCampaign(activePopups, 'popup', scheduleTick);
  }, [adCampaigns, dismissedPopupKeys, previewPopupCampaign, adFreeUntilMs, platformConfig.adsEnabled, scheduleTick]);

  const dismissPopupCampaign = useCallback(
    (campaignId: string, explicitKey?: string) => {
      if (previewPopupCampaign?.id === campaignId) {
        setPreviewPopupCampaign(null);
        return;
      }
      const matched = adCampaigns.find((c) => c.id === campaignId);
      const versionKey = explicitKey || (matched ? getCampaignContentVersionKey(matched) : campaignId);
      setDismissedPopupKeys((prev) => (prev.includes(versionKey) ? prev : [...prev, versionKey]));
      try {
        window.sessionStorage.setItem(`${POPUP_TAB_SESSION_PREFIX}${versionKey}`, '1');
      } catch {
        // ignore
      }
    },
    [previewPopupCampaign?.id, adCampaigns]
  );

  const recordAdMetrics = useCallback(
    async (
      campaignId: string,
      metrics: Array<'impressions' | 'plays' | 'clicks' | 'skips' | 'completes'>
    ) => {
      if (!fbUser || !campaignId || metrics.length === 0) return;
      try {
        const patch: Record<string, any> = { updatedAt: serverTimestamp() };
        for (const m of metrics) {
          patch[m] = increment(1);
        }
        await updateDoc(doc(db, 'adCampaigns', campaignId), patch);
      } catch {
        // Metric writes are best-effort and never interrupt playback
      }
    },
    [fbUser]
  );

  const recordAdMetric = useCallback(
    async (
      campaignId: string,
      metric: 'impressions' | 'plays' | 'clicks' | 'skips' | 'completes'
    ) => {
      await recordAdMetrics(campaignId, [metric]);
    },
    [recordAdMetrics]
  );

  const previewCampaign = useCallback((campaign: AdCampaign, preferredFormat?: AdCampaignType) => {
    const formats = normalizeAdCampaignFormats(campaign);
    const chosenFormat = preferredFormat && formats.includes(preferredFormat) ? preferredFormat : formats[0] || campaign.type;
    if (chosenFormat === 'popup') {
      setPreviewPopupCampaign(campaign);
    } else if (chosenFormat === 'audio_preroll' || chosenFormat === 'video_preroll') {
      resumeAfterAdRef.current = null;
      setActiveAdBreak({ campaign, isPreview: true, resolvedFormat: chosenFormat });
    }
  }, []);

  const closeAdBreak = useCallback(
    (wasSkipped: boolean) => {
      const active = activeAdBreak;
      setActiveAdBreak(null);
      if (active && !active.isPreview) {
        void recordAdMetric(active.campaign.id, wasSkipped ? 'skips' : 'completes');
      }
      const resumeFn = resumeAfterAdRef.current;
      resumeAfterAdRef.current = null;
      if (resumeFn) resumeFn();
    },
    [activeAdBreak, recordAdMetric]
  );

  const checkAndTriggerAdBreak = useCallback(
    (opts: {
      playbackMode: 'audio' | 'video';
      trackGenre?: string;
      sleepTimerActive: boolean;
      isDrivingMode: boolean;
      onResume: () => void;
    }): boolean => {
      if (isAdmin || !platformConfig.adsEnabled) return false;
      tracksSinceLastAdRef.current += 1;
      const cappedCampaigns = adCampaigns.map((c) => ({
        ...c,
        frequencyEveryTracks: Math.max(c.frequencyEveryTracks || 1, platformConfig.globalFrequencyCap || 1),
      }));
      const chosen = shouldTriggerAdBreak({
        campaigns: cappedCampaigns,
        playbackMode: opts.playbackMode,
        tracksSinceLastAd: tracksSinceLastAdRef.current,
        sleepTimerActive: opts.sleepTimerActive,
        isDrivingMode: opts.isDrivingMode,
        adFreeUntilMs,
        nowMs: Date.now(),
        trackGenre: opts.trackGenre,
      });
      if (!chosen) return false;
      tracksSinceLastAdRef.current = 0;
      resumeAfterAdRef.current = opts.onResume;
      const resolvedFormat = resolveAdBreakFormat(chosen, opts.playbackMode);
      setActiveAdBreak({ campaign: chosen, isPreview: false, resolvedFormat });
      void recordAdMetrics(chosen.id, ['impressions', 'plays']);
      return true;
    },
    [adCampaigns, adFreeUntilMs, isAdmin, platformConfig.adsEnabled, platformConfig.globalFrequencyCap, recordAdMetrics]
  );

  const appendAuditLog = useCallback(
    async (
      category: AuditLogCategory,
      action: string,
      targetId: string,
      targetLabel: string,
      details = ''
    ) => {
      if (!fbUser || !isAdmin) return;
      const logId = makeSafeDocId('log');
      try {
        await setDoc(doc(db, 'auditLogs', logId), {
          id: logId,
          actorUid: fbUser.uid,
          actorEmail: String(fbUser.email || '').slice(0, 128),
          category,
          action: action.slice(0, 80),
          targetId: targetId.slice(0, 128),
          targetLabel: targetLabel.slice(0, 160),
          details: details.slice(0, 400),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Audit log errors should not break completed admin workflows
      }
    },
    [fbUser, isAdmin]
  );

  const activateAdFreeReward = useCallback((minutes = 30) => {
    const until = Date.now() + minutes * 60 * 1000;
    setAdFreeUntilMs(until);
    try {
      localStorage.setItem(AD_FREE_STORAGE_KEY, String(until));
    } catch {
      // ignore
    }
  }, []);

  const uploadMediaFile = useCallback(
    async (file: File): Promise<{ ok: boolean; url?: string; error?: string }> => {
      const current = auth.currentUser;
      if (!current || !current.emailVerified) {
        return { ok: false, error: 'Please sign in with a verified Google account to upload files.' };
      }
      if (!isAdmin && myUserStatus?.status === 'suspended') {
        return { ok: false, error: 'Your account is currently suspended from uploading.' };
      }
      if (!hasPermission('uploadTracks') && !platformConfig.uploadsEnabled) {
        return { ok: false, error: 'Creator uploads are temporarily paused by Admin.' };
      }
      try {
        const idToken = await current.getIdToken();
        const res = await fetch('/api/studio/upload', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': file.type || 'application/octet-stream',
            'X-File-Name': file.name,
          },
          body: file,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data?.error || `Upload failed (${res.status}).` };
        }
        return { ok: true, url: String(data.url || '') };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Upload failed. Please check your connection.' };
      }
    },
    [isAdmin, myUserStatus?.status, hasPermission, platformConfig.uploadsEnabled]
  );

  const submitCreatorTrack = useCallback(
    async (
      input: CreatorSubmissionInput,
      profileMeta: { displayName: string; username: string; avatarUrl: string },
      options?: { publishDirectly?: boolean }
    ): Promise<{ ok: boolean; error?: string; id?: string }> => {
      if (!fbUser) {
        return { ok: false, error: 'Please sign in with Google to submit a track.' };
      }
      if (!isAdmin && myUserStatus?.status === 'suspended') {
        return {
          ok: false,
          error: myUserStatus.publicReason
            ? `Account suspended: ${myUserStatus.publicReason}`
            : 'Your account is currently suspended from uploading.',
        };
      }
      if (!isAdmin && !platformConfig.uploadsEnabled) {
        return { ok: false, error: 'Creator uploads are temporarily paused by Admin.' };
      }
      const checked = validateCreatorSubmission(input);
      if (!checked.ok || !checked.value) {
        return { ok: false, error: checked.error };
      }
      const v = checked.value;
      const trackId = makeSafeDocId('ct');
      const publishNow = Boolean(hasPermission('moderateTracks') && options?.publishDirectly);

      const payload = {
        id: trackId,
        ownerId: fbUser.uid,
        ownerName: String(profileMeta.displayName || fbUser.displayName || 'Creator').slice(0, 80),
        ownerUsername: sanitizeUsernameForRule(profileMeta.username || fbUser.email?.split('@')[0] || 'creator'),
        ownerAvatar: String(profileMeta.avatarUrl || fbUser.photoURL || '').slice(0, 512),
        title: v.title,
        artist: v.artist,
        album: v.album,
        genre: v.genre,
        mediaType: v.mediaType,
        duration: v.durationSeconds > 0 ? formatMmSs(v.durationSeconds) : '3:00',
        durationSeconds: v.durationSeconds,
        coverUrl: v.coverUrl,
        audioUrl: v.audioUrl,
        videoUrl: v.videoUrl,
        youtubeId: v.youtubeId,
        lyrics: v.lyrics,
        copyrightConfirmed: true,
        status: (publishNow ? 'approved' : 'pending') as CreatorTrackStatus,
        reviewNote: '',
        reviewedBy: publishNow ? String(fbUser.email || fbUser.uid) : '',
        isPromoted: false,
        isFeatured: publishNow,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'creatorTracks', trackId), payload);
        if (isAdmin) {
          void appendAuditLog(
            'track',
            publishNow ? 'Published Track Directly' : 'Created Track Submission',
            trackId,
            `${v.title} — ${v.artist}`,
            `media=${v.mediaType}`
          );
        }
        return { ok: true, id: trackId };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.CREATE, `creatorTracks/${trackId}`);
        return { ok: false, error: err?.message || 'Failed to submit track.' };
      }
    },
    [fbUser, isAdmin, hasPermission, myUserStatus, platformConfig.uploadsEnabled, appendAuditLog]
  );

  const resubmitCreatorTrack = useCallback(
    async (
      track: CreatorTrack,
      input: CreatorSubmissionInput
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser) return { ok: false, error: 'Please sign in with Google first.' };
      if (!isAdmin && myUserStatus?.status === 'suspended') {
        return {
          ok: false,
          error: myUserStatus.publicReason
            ? `Account suspended: ${myUserStatus.publicReason}`
            : 'Your account is currently suspended from submitting updates.',
        };
      }
      if (!isAdmin && !platformConfig.uploadsEnabled) {
        return { ok: false, error: 'Creator uploads are temporarily paused by Admin.' };
      }
      const checked = validateCreatorSubmission(input);
      if (!checked.ok || !checked.value) return { ok: false, error: checked.error };
      const v = checked.value;
      try {
        await updateDoc(doc(db, 'creatorTracks', track.id), {
          title: v.title,
          artist: v.artist,
          album: v.album,
          genre: v.genre,
          mediaType: v.mediaType,
          duration: v.durationSeconds > 0 ? formatMmSs(v.durationSeconds) : track.duration,
          durationSeconds: v.durationSeconds,
          coverUrl: v.coverUrl,
          audioUrl: v.audioUrl,
          videoUrl: v.videoUrl,
          youtubeId: v.youtubeId,
          lyrics: v.lyrics,
          copyrightConfirmed: true,
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.UPDATE, `creatorTracks/${track.id}`);
        return { ok: false, error: err?.message || 'Failed to resubmit track.' };
      }
    },
    [fbUser, isAdmin, myUserStatus, platformConfig.uploadsEnabled]
  );

  const deleteCreatorTrack = useCallback(
    async (trackId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser) return { ok: false, error: 'Please sign in with Google first.' };
      const existingTrack = adminAllTracks.find((t) => t.id === trackId);
      try {
        await deleteDoc(doc(db, 'creatorTracks', trackId));
        if (isAdmin) {
          void appendAuditLog('track', 'Deleted Track', trackId, existingTrack?.title || trackId);
        }
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.DELETE, `creatorTracks/${trackId}`);
        return { ok: false, error: err?.message || 'Failed to delete track.' };
      }
    },
    [fbUser, isAdmin, adminAllTracks, appendAuditLog]
  );

  const reviewCreatorTrack = useCallback(
    async (
      trackId: string,
      patch: {
        status?: CreatorTrackStatus;
        reviewNote?: string;
        isPromoted?: boolean;
        isFeatured?: boolean;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('moderateTracks')) {
        return { ok: false, error: 'Moderator or Admin permission required.' };
      }
      const updatePayload: Record<string, any> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.status) {
        updatePayload.status = patch.status;
        updatePayload.reviewedBy = String(fbUser.email || fbUser.uid).slice(0, 128);
      }
      if (typeof patch.reviewNote === 'string') {
        updatePayload.reviewNote = patch.reviewNote.trim().slice(0, 400);
      }
      if (typeof patch.isPromoted === 'boolean') {
        updatePayload.isPromoted = patch.isPromoted;
      }
      if (typeof patch.isFeatured === 'boolean') {
        updatePayload.isFeatured = patch.isFeatured;
      }
      try {
        await updateDoc(doc(db, 'creatorTracks', trackId), updatePayload);
        const target = adminAllTracks.find((t) => t.id === trackId);
        const parts: string[] = [];
        if (patch.status) parts.push(`status=${patch.status}`);
        if (typeof patch.isFeatured === 'boolean') parts.push(`featured=${patch.isFeatured}`);
        if (typeof patch.isPromoted === 'boolean') parts.push(`promoted=${patch.isPromoted}`);
        void appendAuditLog(
          'track',
          patch.status ? `Status → ${patch.status}` : 'Updated Track Flags',
          trackId,
          target?.title || trackId,
          parts.join(', ')
        );
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.UPDATE, `creatorTracks/${trackId}`);
        return { ok: false, error: err?.message || 'Failed to update review status.' };
      }
    },
    [fbUser, hasPermission, adminAllTracks, appendAuditLog]
  );

  const updateCreatorTrackMetadata = useCallback(
    async (
      trackId: string,
      patch: {
        title: string;
        artist: string;
        album: string;
        genre: string;
        lyrics: string;
        coverUrl: string;
      }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('moderateTracks')) {
        return { ok: false, error: 'Moderator or Admin permission required.' };
      }
      const title = patch.title.trim().slice(0, 160);
      const artist = patch.artist.trim().slice(0, 120);
      if (title.length < 2 || artist.length < 2) {
        return { ok: false, error: 'Title and artist must each be at least 2 characters.' };
      }
      try {
        await updateDoc(doc(db, 'creatorTracks', trackId), {
          title,
          artist,
          album: patch.album.trim().slice(0, 140) || 'Original Release',
          genre: patch.genre.trim().slice(0, 60) || 'Global Pop',
          lyrics: patch.lyrics.trim().slice(0, 8000),
          coverUrl: sanitizeSafeUrl(patch.coverUrl, 700),
          updatedAt: serverTimestamp(),
        });
        void appendAuditLog('track', 'Edited Track Metadata', trackId, `${title} — ${artist}`);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.UPDATE, `creatorTracks/${trackId}`);
        return { ok: false, error: err?.message || 'Failed to update metadata.' };
      }
    },
    [fbUser, hasPermission, appendAuditLog]
  );

  const bulkReviewCreatorTracks = useCallback(
    async (
      trackIds: string[],
      status: CreatorTrackStatus,
      reviewNote: string
    ): Promise<{ ok: boolean; updated: number; error?: string }> => {
      if (!fbUser || !hasPermission('moderateTracks')) {
        return { ok: false, updated: 0, error: 'Moderator or Admin permission required.' };
      }
      const uniqueIds = Array.from(new Set(trackIds.filter(Boolean))).slice(0, 50);
      let updated = 0;
      for (const id of uniqueIds) {
        try {
          await updateDoc(doc(db, 'creatorTracks', id), {
            status,
            reviewNote: reviewNote.trim().slice(0, 400),
            reviewedBy: String(fbUser.email || fbUser.uid).slice(0, 128),
            updatedAt: serverTimestamp(),
          });
          updated += 1;
        } catch {
          // continue remaining batch items
        }
      }
      void appendAuditLog(
        'track',
        `Bulk Review → ${status}`,
        `batch_${uniqueIds.length}`,
        `${updated}/${uniqueIds.length} tracks`,
        reviewNote.trim().slice(0, 200)
      );
      return { ok: updated > 0, updated, error: updated === 0 ? 'No tracks were updated.' : undefined };
    },
    [fbUser, hasPermission, appendAuditLog]
  );

  const updateUserModeration = useCallback(
    async (
      uid: string,
      patch: {
        isVerified?: boolean;
        status?: AdminUserAccountStatus;
        publicReason?: string;
      },
      targetLabel?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('manageUsers')) {
        return { ok: false, error: 'Moderator or Admin permission required.' };
      }
      const existing = adminUserStatuses[uid];
      const nextVerified = typeof patch.isVerified === 'boolean' ? patch.isVerified : Boolean(existing?.isVerified);
      const nextStatus: AdminUserAccountStatus = patch.status || existing?.status || 'active';
      const nextReason =
        typeof patch.publicReason === 'string'
          ? patch.publicReason.trim().slice(0, 240)
          : existing?.publicReason || '';
      try {
        await setDoc(doc(db, 'userStatus', uid), {
          uid,
          isVerified: nextVerified,
          status: nextStatus,
          publicReason: nextReason,
          updatedBy: String(fbUser.email || fbUser.uid).slice(0, 128),
          updatedAt: serverTimestamp(),
        });
        void appendAuditLog(
          'user',
          `User → ${nextStatus}${nextVerified ? ' (Verified)' : ''}`,
          uid,
          targetLabel || uid,
          nextReason
        );
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `userStatus/${uid}`);
        return { ok: false, error: err?.message || 'Failed to update user status.' };
      }
    },
    [fbUser, hasPermission, adminUserStatuses, appendAuditLog]
  );

  const saveAdminUserNote = useCallback(
    async (uid: string, note: string, targetLabel?: string): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('manageUsers')) {
        return { ok: false, error: 'Moderator or Admin permission required.' };
      }
      try {
        await setDoc(doc(db, 'adminUserNotes', uid), {
          uid,
          note: note.trim().slice(0, 1000),
          updatedBy: String(fbUser.email || fbUser.uid).slice(0, 128),
          updatedAt: serverTimestamp(),
        });
        void appendAuditLog('user', 'Updated Internal Note', uid, targetLabel || uid);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `adminUserNotes/${uid}`);
        return { ok: false, error: err?.message || 'Failed to save internal note.' };
      }
    },
    [fbUser, isAdmin, appendAuditLog]
  );

  const saveAnnouncement = useCallback(
    async (
      input: {
        title: string;
        message: string;
        tone: AnnouncementTone;
        ctaLabel: string;
        ctaUrl: string;
        active: boolean;
      },
      existing?: BroadcastAnnouncement | null
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !isAdmin) return { ok: false, error: 'Admin permission required.' };
      const title = input.title.trim().slice(0, 120);
      const message = input.message.trim().slice(0, 360);
      if (title.length < 2 || message.length < 2) {
        return { ok: false, error: 'Announcement title and message are required.' };
      }
      const ctaUrl = sanitizeSafeUrl(input.ctaUrl, 500);
      const id = existing?.id || makeSafeDocId('ann');
      try {
        if (existing) {
          await updateDoc(doc(db, 'announcements', id), {
            title,
            message,
            tone: input.tone,
            ctaLabel: input.ctaLabel.trim().slice(0, 40),
            ctaUrl,
            active: input.active,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'announcements', id), {
            id,
            title,
            message,
            tone: input.tone,
            ctaLabel: input.ctaLabel.trim().slice(0, 40),
            ctaUrl,
            active: input.active,
            createdBy: String(fbUser.email || fbUser.uid).slice(0, 128),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        void appendAuditLog('announcement', existing ? 'Updated Announcement' : 'Created Announcement', id, title);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `announcements/${id}`);
        return { ok: false, error: err?.message || 'Failed to save announcement.' };
      }
    },
    [fbUser, isAdmin, appendAuditLog]
  );

  const toggleAnnouncementActive = useCallback(
    async (id: string, active: boolean, title?: string): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !isAdmin) return { ok: false, error: 'Admin permission required.' };
      try {
        await updateDoc(doc(db, 'announcements', id), { active, updatedAt: serverTimestamp() });
        void appendAuditLog('announcement', active ? 'Activated Announcement' : 'Paused Announcement', id, title || id);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.UPDATE, `announcements/${id}`);
        return { ok: false, error: err?.message || 'Failed to update announcement.' };
      }
    },
    [fbUser, isAdmin, appendAuditLog]
  );

  const deleteAnnouncement = useCallback(
    async (id: string, title?: string): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !isAdmin) return { ok: false, error: 'Admin permission required.' };
      try {
        await deleteDoc(doc(db, 'announcements', id));
        void appendAuditLog('announcement', 'Deleted Announcement', id, title || id);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
        return { ok: false, error: err?.message || 'Failed to delete announcement.' };
      }
    },
    [fbUser, isAdmin, appendAuditLog]
  );

  const savePlatformConfig = useCallback(
    async (patch: Partial<PlatformConfig>): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('manageFlags')) {
        return { ok: false, error: 'Admin permission required to update platform flags.' };
      }
      const next: PlatformConfig = {
        ...platformConfig,
        ...patch,
        id: 'global',
        globalFrequencyCap: Math.max(
          1,
          Math.min(20, Math.round(Number(patch.globalFrequencyCap ?? platformConfig.globalFrequencyCap ?? 1)))
        ),
        maintenanceMessage: String(patch.maintenanceMessage ?? platformConfig.maintenanceMessage).slice(0, 400),
      };
      try {
        await setDoc(doc(db, 'platformConfig', 'global'), {
          id: 'global',
          adsEnabled: Boolean(next.adsEnabled),
          globalFrequencyCap: next.globalFrequencyCap,
          maintenanceMode: Boolean(next.maintenanceMode),
          maintenanceMessage: next.maintenanceMessage,
          uploadsEnabled: Boolean(next.uploadsEnabled),
          allowHypeSignals: Boolean(next.allowHypeSignals),
          updatedBy: String(fbUser.email || fbUser.uid).slice(0, 128),
          updatedAt: serverTimestamp(),
        });
        // Push runtime flags immediately to the backend server & SSE stream
        try {
          const token = await auth.currentUser?.getIdToken();
          if (token) {
            await fetch('/api/admin/flags', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                allowHypeSignals: Boolean(next.allowHypeSignals),
                uploadsEnabled: Boolean(next.uploadsEnabled),
              }),
            });
          }
        } catch {
          // Backend also re-reads Firestore platformConfig/global automatically
        }
        void appendAuditLog(
          'config',
          'Updated Platform Flags',
          'global',
          'Global Config',
          `ads=${next.adsEnabled}, freq=${next.globalFrequencyCap}, maint=${next.maintenanceMode}, uploads=${next.uploadsEnabled}, hype=${next.allowHypeSignals}`
        );
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, 'platformConfig/global');
        return { ok: false, error: err?.message || 'Failed to save platform settings.' };
      }
    },
    [fbUser, hasPermission, platformConfig, appendAuditLog]
  );

  const callAdminApi = useCallback(
    async (endpoint: string, init?: RequestInit): Promise<{ ok: boolean; data?: any; error?: string }> => {
      const current = auth.currentUser;
      if (!current || !isAdmin) return { ok: false, error: 'Admin sign-in required.' };
      try {
        const token = await current.getIdToken();
        const res = await fetch(endpoint, {
          ...init,
          headers: {
            Authorization: `Bearer ${token}`,
            ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
            ...(init?.headers || {}),
          },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data?.error || `Request failed (${res.status})` };
        return { ok: true, data };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Network error calling admin API.' };
      }
    },
    [isAdmin]
  );

  const fetchAdminHealth = useCallback(async () => {
    const res = await callAdminApi('/api/admin/health');
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, data: res.data as AdminHealthSnapshot };
  }, [callAdminApi]);

  const forceSyncGlobalCharts = useCallback(async () => {
    const res = await callAdminApi('/api/admin/charts/force-sync', { method: 'POST' });
    if (!res.ok) return { ok: false, error: res.error };
    void appendAuditLog('chart', 'Forced Global Chart Sync', 'charts-v2', 'Global Charts', `cleared=${res.data?.clearedCacheKeys ?? 0}`);
    return { ok: true, clearedCacheKeys: res.data?.clearedCacheKeys };
  }, [callAdminApi, appendAuditLog]);

  const moderateHypeEntry = useCallback(
    async (trackId: string, action: 'boost' | 'reset' | 'remove', targetLabel?: string) => {
      const res = await callAdminApi('/api/admin/hype/moderate', {
        method: 'POST',
        body: JSON.stringify({ trackId, action }),
      });
      if (!res.ok) return { ok: false, error: res.error };
      void appendAuditLog('chart', `Leaderboard ${action}`, trackId, targetLabel || trackId);
      return { ok: true };
    },
    [callAdminApi, appendAuditLog]
  );

  const saveStaffMember = useCallback(
    async (input: {
      email: string;
      role: StaffRole;
      displayName: string;
      active: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('manageStaff')) {
        return { ok: false, error: 'Only Admins or Super Admins can manage team roles.' };
      }
      const cleanEmail = normalizeStaffEmail(input.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 120) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (isPrimarySuperAdminEmail(cleanEmail)) {
        return { ok: false, error: 'Primary Super Admin is permanently protected and cannot be modified.' };
      }
      if (!canAssignStaffRole(staffRole, input.role)) {
        return { ok: false, error: 'Only a Super Admin can assign the Super Admin role.' };
      }
      const id = emailToStaffDocId(cleanEmail);
      const cleanName = String(input.displayName || '').trim().slice(0, 80);
      const existing = staffMembers.find((m) => m.id === id);
      if (existing && existing.role === 'super_admin' && staffRole !== 'super_admin') {
        return { ok: false, error: 'Only a Super Admin can edit another Super Admin.' };
      }

      try {
        if (existing) {
          await updateDoc(doc(db, 'staffRoles', id), {
            role: input.role,
            displayName: cleanName,
            active: Boolean(input.active),
            addedBy: String(fbUser.email || fbUser.uid).slice(0, 160),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'staffRoles', id), {
            id,
            email: cleanEmail,
            role: input.role,
            displayName: cleanName,
            active: Boolean(input.active),
            addedBy: String(fbUser.email || fbUser.uid).slice(0, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        void appendAuditLog(
          'staff',
          existing ? `Updated Staff Role → ${input.role}` : `Added Staff Member → ${input.role}`,
          id,
          cleanEmail,
          `active=${Boolean(input.active)}`
        );
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, existing ? OperationType.UPDATE : OperationType.CREATE, `staffRoles/${id}`);
        return { ok: false, error: err?.message || 'Failed to save staff member.' };
      }
    },
    [fbUser, hasPermission, staffRole, staffMembers, appendAuditLog]
  );

  const removeStaffMember = useCallback(
    async (id: string, email: string): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('manageStaff')) {
        return { ok: false, error: 'Only Admins or Super Admins can remove team roles.' };
      }
      if (isPrimarySuperAdminEmail(email)) {
        return { ok: false, error: 'Primary Super Admin cannot be removed.' };
      }
      const existing = staffMembers.find((m) => m.id === id);
      if (existing?.role === 'super_admin' && staffRole !== 'super_admin') {
        return { ok: false, error: 'Only a Super Admin can remove a Super Admin.' };
      }
      try {
        await deleteDoc(doc(db, 'staffRoles', id));
        void appendAuditLog('staff', 'Removed Staff Member', id, email);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.DELETE, `staffRoles/${id}`);
        return { ok: false, error: err?.message || 'Failed to remove staff member.' };
      }
    },
    [fbUser, hasPermission, staffMembers, staffRole, appendAuditLog]
  );

  const saveAdCampaign = useCallback(
    async (
      input: AdCampaignInput,
      existingCampaign?: AdCampaign | null
    ): Promise<{ ok: boolean; error?: string; id?: string }> => {
      if (!fbUser || !hasPermission('manageAds')) {
        return { ok: false, error: 'Manager or Admin permission required.' };
      }
      const checked = validateAdCampaign(input);
      if (!checked.ok || !checked.value) return { ok: false, error: checked.error };
      const v = checked.value;
      const campaignId = existingCampaign?.id || makeSafeDocId('ad');

      try {
        if (existingCampaign) {
          await updateDoc(doc(db, 'adCampaigns', campaignId), {
            title: v.title,
            description: v.description,
            sponsorName: v.sponsorName,
            type: v.type,
            formats: v.formats,
            deliveryModes: v.deliveryModes,
            mediaUrl: v.mediaUrl,
            audioMediaUrl: v.audioMediaUrl,
            videoMediaUrl: v.videoMediaUrl,
            youtubeId: v.youtubeId,
            coverUrl: v.coverUrl,
            ctaLabel: v.ctaLabel,
            ctaUrl: v.ctaUrl,
            linkedTrackId: v.linkedTrackId,
            targetGenre: v.targetGenre,
            skipAfterSeconds: v.skipAfterSeconds,
            frequencyEveryTracks: v.frequencyEveryTracks,
            priority: v.priority,
            startAtMs: v.startAtMs,
            endAtMs: v.endAtMs,
            status: v.status,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'adCampaigns', campaignId), {
            id: campaignId,
            title: v.title,
            description: v.description,
            sponsorName: v.sponsorName,
            type: v.type,
            formats: v.formats,
            deliveryModes: v.deliveryModes,
            mediaUrl: v.mediaUrl,
            audioMediaUrl: v.audioMediaUrl,
            videoMediaUrl: v.videoMediaUrl,
            youtubeId: v.youtubeId,
            coverUrl: v.coverUrl,
            ctaLabel: v.ctaLabel,
            ctaUrl: v.ctaUrl,
            linkedTrackId: v.linkedTrackId,
            targetGenre: v.targetGenre,
            skipAfterSeconds: v.skipAfterSeconds,
            frequencyEveryTracks: v.frequencyEveryTracks,
            priority: v.priority,
            startAtMs: v.startAtMs,
            endAtMs: v.endAtMs,
            status: v.status,
            impressions: 0,
            plays: 0,
            clicks: 0,
            skips: 0,
            completes: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        void appendAuditLog(
          'ad',
          existingCampaign ? 'Updated Ad Campaign' : 'Launched Ad Campaign',
          campaignId,
          v.title,
          `formats=${v.formats.join('+')}, delivery=${v.deliveryModes}, status=${v.status}`
        );
        return { ok: true, id: campaignId };
      } catch (err: any) {
        handleFirestoreError(
          err,
          existingCampaign ? OperationType.UPDATE : OperationType.CREATE,
          `adCampaigns/${campaignId}`
        );
        return { ok: false, error: err?.message || 'Failed to save ad campaign.' };
      }
    },
    [fbUser, hasPermission, appendAuditLog]
  );

  const setAdCampaignStatus = useCallback(
    async (campaignId: string, status: AdCampaignStatus): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('manageAds')) return { ok: false, error: 'Manager or Admin permission required.' };
      const existing = adCampaigns.find((c) => c.id === campaignId);
      try {
        await updateDoc(doc(db, 'adCampaigns', campaignId), {
          status,
          updatedAt: serverTimestamp(),
        });
        void appendAuditLog('ad', `Campaign → ${status}`, campaignId, existing?.title || campaignId);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.UPDATE, `adCampaigns/${campaignId}`);
        return { ok: false, error: err?.message || 'Failed to update campaign status.' };
      }
    },
    [fbUser, hasPermission, adCampaigns, appendAuditLog]
  );

  const deleteAdCampaign = useCallback(
    async (campaignId: string): Promise<{ ok: boolean; error?: string }> => {
      if (!fbUser || !hasPermission('manageAds')) return { ok: false, error: 'Manager or Admin permission required.' };
      const existing = adCampaigns.find((c) => c.id === campaignId);
      try {
        await deleteDoc(doc(db, 'adCampaigns', campaignId));
        void appendAuditLog('ad', 'Deleted Ad Campaign', campaignId, existing?.title || campaignId);
        return { ok: true };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.DELETE, `adCampaigns/${campaignId}`);
        return { ok: false, error: err?.message || 'Failed to delete campaign.' };
      }
    },
    [fbUser, hasPermission, adCampaigns, appendAuditLog]
  );

  return (
    <StudioContext.Provider
      value={{
        fbUser,
        authReady,
        isAdmin,
        staffRole,
        hasPermission,
        staffMembers,
        saveStaffMember,
        removeStaffMember,
        approvedCreatorTracks,
        approvedPlayableTracks,
        mySubmissions,
        myUserStatus,
        adminAllTracks,
        adminUsers,
        adminUserStatuses,
        adminUserNotes,
        auditLogs,
        activeAnnouncements,
        allAnnouncements,
        platformConfig,
        pendingCount,
        adCampaigns,
        activeBannerCampaign,
        pendingPopupCampaign,
        activeAdBreak,
        adFreeUntilMs,
        dismissPopupCampaign,
        previewCampaign,
        closeAdBreak,
        checkAndTriggerAdBreak,
        activateAdFreeReward,
        uploadMediaFile,
        submitCreatorTrack,
        resubmitCreatorTrack,
        deleteCreatorTrack,
        reviewCreatorTrack,
        updateCreatorTrackMetadata,
        bulkReviewCreatorTracks,
        updateUserModeration,
        saveAdminUserNote,
        saveAnnouncement,
        toggleAnnouncementActive,
        deleteAnnouncement,
        savePlatformConfig,
        fetchAdminHealth,
        forceSyncGlobalCharts,
        moderateHypeEntry,
        saveAdCampaign,
        setAdCampaignStatus,
        deleteAdCampaign,
        recordAdMetric,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
};

export function useStudio(): StudioContextType {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
