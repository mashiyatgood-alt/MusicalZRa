import type {
  AdCampaign,
  AdminUserSummary,
  AuditLogEntry,
  CreatorTrack,
  PlatformConfig,
  StaffPermissionKey,
  StaffRole,
  UserModerationStatus,
} from '../types';
import { computeCampaignMetrics } from './studioLogic';

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  id: 'global',
  adsEnabled: true,
  globalFrequencyCap: 1,
  maintenanceMode: false,
  maintenanceMessage:
    'ZUNELORA is undergoing scheduled maintenance to improve audio quality and stability. Please check back shortly.',
  uploadsEnabled: true,
  allowHypeSignals: true,
  updatedBy: 'system',
  updatedAtMs: 0,
};

export const STAFF_ROLE_META: Record<
  StaffRole,
  {
    label: string;
    description: string;
    rank: number;
    badgeClass: string;
    permissions: StaffPermissionKey[];
  }
> = {
  super_admin: {
    label: 'Super Admin',
    description: 'Full platform ownership: team roles, kill-switches, ads, users, charts & moderation.',
    rank: 5,
    badgeClass: 'bg-[#FF3358]/20 text-[#FF8FA3] border-[#FF3358]/40',
    permissions: [
      'viewOverview',
      'moderateTracks',
      'uploadTracks',
      'manageUsers',
      'manageAds',
      'manageCharts',
      'manageAnnouncements',
      'manageFlags',
      'manageStaff',
      'viewAuditLogs',
    ],
  },
  admin: {
    label: 'Admin',
    description: 'Full operations & team invitations (add admins/mods, run ads, flags, charts & moderation).',
    rank: 4,
    badgeClass: 'bg-[#A855F7]/20 text-[#D8B4FE] border-[#A855F7]/40',
    permissions: [
      'viewOverview',
      'moderateTracks',
      'uploadTracks',
      'manageUsers',
      'manageAds',
      'manageCharts',
      'manageAnnouncements',
      'manageFlags',
      'manageStaff',
      'viewAuditLogs',
    ],
  },
  manager: {
    label: 'Manager',
    description: 'Ad monetization campaigns, featured catalog, charts sync, announcements & user moderation.',
    rank: 3,
    badgeClass: 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/40',
    permissions: [
      'viewOverview',
      'moderateTracks',
      'uploadTracks',
      'manageUsers',
      'manageAds',
      'manageCharts',
      'manageAnnouncements',
      'viewAuditLogs',
    ],
  },
  moderator: {
    label: 'Moderator',
    description: 'Review pending track submissions, verify/warn/suspend users, and inspect audit logs.',
    rank: 2,
    badgeClass: 'bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/40',
    permissions: ['viewOverview', 'moderateTracks', 'manageUsers', 'viewAuditLogs'],
  },
  staff: {
    label: 'Staff',
    description: 'Assist with pending track moderation queue and catalog inspection.',
    rank: 1,
    badgeClass: 'bg-[#10B981]/20 text-[#6EE7B7] border-[#10B981]/40',
    permissions: ['viewOverview', 'moderateTracks'],
  },
};

export const ALL_STAFF_ROLES: readonly StaffRole[] = [
  'super_admin',
  'admin',
  'manager',
  'moderator',
  'staff',
];

export function hasStaffPermission(
  role: StaffRole | null | undefined,
  perm: StaffPermissionKey
): boolean {
  if (!role) return false;
  const meta = STAFF_ROLE_META[role];
  return Boolean(meta && meta.permissions.includes(perm));
}

export function canAssignStaffRole(
  actorRole: StaffRole | null | undefined,
  targetRole: StaffRole
): boolean {
  if (!actorRole) return false;
  if (actorRole === 'super_admin') return true;
  if (actorRole === 'admin') {
    // Admins can invite & manage Admin, Manager, Moderator, and Staff, while only Super Admins assign Super Admin
    return targetRole !== 'super_admin';
  }
  return false;
}

export interface AdminJoinedUserRow extends AdminUserSummary {
  isVerified: boolean;
  accountStatus: UserModerationStatus['status'];
  publicReason: string;
  adminNote: string;
  totalUploads: number;
  approvedUploads: number;
  pendingUploads: number;
}

export interface AdminOverviewKpis {
  totalTracks: number;
  pendingTracks: number;
  changesRequestedTracks: number;
  approvedTracks: number;
  rejectedTracks: number;
  featuredTracks: number;
  promotedTracks: number;
  activeCampaigns: number;
  totalImpressions: number;
  totalPlays: number;
  totalClicks: number;
  totalSkips: number;
  totalCompletes: number;
  ctrPercent: number;
  skipRatePercent: number;
  completionRatePercent: number;
  totalUsers: number;
  verifiedCreators: number;
  suspendedUsers: number;
}

export function computeAdminOverviewKpis(params: {
  tracks: CreatorTrack[];
  campaigns: AdCampaign[];
  users: AdminUserSummary[];
  userStatuses: Record<string, UserModerationStatus>;
}): AdminOverviewKpis {
  const { tracks, campaigns, users, userStatuses } = params;
  const adSums = campaigns.reduce(
    (acc, c) => ({
      impressions: acc.impressions + (c.impressions || 0),
      plays: acc.plays + (c.plays || 0),
      clicks: acc.clicks + (c.clicks || 0),
      skips: acc.skips + (c.skips || 0),
      completes: acc.completes + (c.completes || 0),
    }),
    { impressions: 0, plays: 0, clicks: 0, skips: 0, completes: 0 }
  );
  const rates = computeCampaignMetrics(adSums);
  const statusList = Object.values(userStatuses);

  return {
    totalTracks: tracks.length,
    pendingTracks: tracks.filter((t) => t.status === 'pending').length,
    changesRequestedTracks: tracks.filter((t) => t.status === 'changes_requested').length,
    approvedTracks: tracks.filter((t) => t.status === 'approved').length,
    rejectedTracks: tracks.filter((t) => t.status === 'rejected').length,
    featuredTracks: tracks.filter((t) => t.isFeatured).length,
    promotedTracks: tracks.filter((t) => t.isPromoted).length,
    activeCampaigns: campaigns.filter((c) => c.status === 'active').length,
    totalImpressions: adSums.impressions,
    totalPlays: adSums.plays,
    totalClicks: adSums.clicks,
    totalSkips: adSums.skips,
    totalCompletes: adSums.completes,
    ctrPercent: rates.ctrPercent,
    skipRatePercent: rates.skipRatePercent,
    completionRatePercent: rates.completionRatePercent,
    totalUsers: users.length,
    verifiedCreators: statusList.filter((s) => s.isVerified).length,
    suspendedUsers: statusList.filter((s) => s.status === 'suspended').length,
  };
}

export function joinAdminUsers(params: {
  users: AdminUserSummary[];
  userStatuses: Record<string, UserModerationStatus>;
  adminNotes: Record<string, string>;
  tracks: CreatorTrack[];
}): AdminJoinedUserRow[] {
  const { users, userStatuses, adminNotes, tracks } = params;
  const uploadCounts = new Map<string, { total: number; approved: number; pending: number }>();

  for (const t of tracks) {
    const prev = uploadCounts.get(t.ownerId) || { total: 0, approved: 0, pending: 0 };
    prev.total += 1;
    if (t.status === 'approved') prev.approved += 1;
    if (t.status === 'pending') prev.pending += 1;
    uploadCounts.set(t.ownerId, prev);
  }

  return users
    .map((u) => {
      const mod = userStatuses[u.uid];
      const counts = uploadCounts.get(u.uid) || { total: 0, approved: 0, pending: 0 };
      return {
        ...u,
        isVerified: Boolean(mod?.isVerified),
        accountStatus: mod?.status || 'active',
        publicReason: mod?.publicReason || '',
        adminNote: adminNotes[u.uid] || '',
        totalUploads: counts.total,
        approvedUploads: counts.approved,
        pendingUploads: counts.pending,
      };
    })
    .sort((a, b) => (b.updatedAtMs || b.createdAtMs) - (a.updatedAtMs || a.createdAtMs));
}

export function filterCreatorTracksForAdmin(
  tracks: CreatorTrack[],
  filter: {
    status?: 'all' | CreatorTrack['status'];
    mediaType?: 'all' | 'audio' | 'video';
    query?: string;
  }
): CreatorTrack[] {
  const q = String(filter.query || '').trim().toLowerCase();
  return tracks.filter((t) => {
    if (filter.status && filter.status !== 'all' && t.status !== filter.status) {
      return false;
    }
    if (filter.mediaType && filter.mediaType !== 'all' && t.mediaType !== filter.mediaType) {
      return false;
    }
    if (!q) return true;
    const haystack = `${t.title} ${t.artist} ${t.album} ${t.genre} ${t.ownerName} ${t.ownerUsername}`.toLowerCase();
    return haystack.includes(q);
  });
}

export function filterUsersForAdmin(
  rows: AdminJoinedUserRow[],
  filter: {
    status?: 'all' | 'active' | 'warned' | 'suspended' | 'verified';
    query?: string;
  }
): AdminJoinedUserRow[] {
  const q = String(filter.query || '').trim().toLowerCase();
  return rows.filter((u) => {
    if (filter.status === 'verified' && !u.isVerified) return false;
    if (
      filter.status &&
      filter.status !== 'all' &&
      filter.status !== 'verified' &&
      u.accountStatus !== filter.status
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = `${u.displayName} ${u.username} ${u.uid} ${u.favoriteGenres.join(' ')}`.toLowerCase();
    return haystack.includes(q);
  });
}

export function buildGenreBreakdown(
  tracks: CreatorTrack[],
  limit = 6
): Array<{ genre: string; count: number; percent: number }> {
  if (tracks.length === 0) return [];
  const counts = new Map<string, number>();
  for (const t of tracks) {
    const key = (t.genre || 'Other').trim() || 'Other';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const sorted = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
  return sorted.map(([genre, count]) => ({
    genre,
    count,
    percent: Math.round((count / tracks.length) * 100),
  }));
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeToCsv(headers: string[], rows: unknown[][]): string {
  const headLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headLine, ...dataLines].join('\r\n');
}

export function formatUptime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${s % 60}s`;
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return '—';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestampMs).toISOString().slice(0, 10);
}

export function buildAuditLogsCsv(logs: AuditLogEntry[]): string {
  return serializeToCsv(
    ['Timestamp', 'Actor', 'Category', 'Action', 'Target ID', 'Target', 'Details'],
    logs.map((l) => [
      l.createdAtMs ? new Date(l.createdAtMs).toISOString() : '',
      l.actorEmail || l.actorUid,
      l.category,
      l.action,
      l.targetId,
      l.targetLabel,
      l.details,
    ])
  );
}

export function buildTracksCsv(tracks: CreatorTrack[]): string {
  return serializeToCsv(
    ['ID', 'Title', 'Artist', 'Genre', 'Type', 'Status', 'Featured', 'Promoted', 'Creator', 'Created'],
    tracks.map((t) => [
      t.id,
      t.title,
      t.artist,
      t.genre,
      t.mediaType,
      t.status,
      t.isFeatured ? 'yes' : 'no',
      t.isPromoted ? 'yes' : 'no',
      `@${t.ownerUsername}`,
      t.createdAtMs ? new Date(t.createdAtMs).toISOString() : '',
    ])
  );
}

export function buildCampaignsCsv(campaigns: AdCampaign[]): string {
  return serializeToCsv(
    ['ID', 'Title', 'Sponsor', 'Type', 'Status', 'Impressions', 'Plays', 'Clicks', 'CTR %', 'Skips', 'Completes'],
    campaigns.map((c) => {
      const m = computeCampaignMetrics(c);
      return [
        c.id,
        c.title,
        c.sponsorName,
        c.type,
        c.status,
        c.impressions,
        c.plays,
        c.clicks,
        m.ctrPercent,
        c.skips,
        c.completes,
      ];
    })
  );
}
