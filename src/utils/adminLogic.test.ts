import test from 'node:test';
import assert from 'node:assert/strict';
import type { AdCampaign, AdminUserSummary, CreatorTrack, UserModerationStatus } from '../types';
import {
  DEFAULT_PLATFORM_CONFIG,
  buildGenreBreakdown,
  buildTracksCsv,
  canAssignStaffRole,
  computeAdminOverviewKpis,
  escapeCsvCell,
  filterCreatorTracksForAdmin,
  filterUsersForAdmin,
  formatUptime,
  hasStaffPermission,
  joinAdminUsers,
} from './adminLogic';

const sampleTracks: CreatorTrack[] = [
  {
    id: 't1',
    ownerId: 'u1',
    ownerName: 'Rafi',
    ownerUsername: 'rafi',
    ownerAvatar: '',
    title: 'Dhaka Rain',
    artist: 'Rafi Ahmed',
    album: 'Single',
    genre: 'Bangla Acoustic',
    mediaType: 'audio',
    duration: '3:15',
    durationSeconds: 195,
    coverUrl: '',
    audioUrl: 'https://example.com/a.mp3',
    videoUrl: '',
    youtubeId: '',
    lyrics: '',
    copyrightConfirmed: true,
    status: 'pending',
    reviewNote: '',
    reviewedBy: '',
    isPromoted: false,
    isFeatured: false,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  },
  {
    id: 't2',
    ownerId: 'u1',
    ownerName: 'Rafi',
    ownerUsername: 'rafi',
    ownerAvatar: '',
    title: 'Neon Highway',
    artist: 'Rafi Ahmed',
    album: 'Night Drive',
    genre: 'Global Pop',
    mediaType: 'video',
    duration: '2:50',
    durationSeconds: 170,
    coverUrl: '',
    audioUrl: '',
    videoUrl: 'https://example.com/v.mp4',
    youtubeId: '',
    lyrics: '',
    copyrightConfirmed: true,
    status: 'approved',
    reviewNote: '',
    reviewedBy: 'admin',
    isPromoted: true,
    isFeatured: true,
    createdAtMs: 2000,
    updatedAtMs: 3000,
  },
];

const sampleCampaigns: AdCampaign[] = [
  {
    id: 'ad1',
    title: 'Summer Launch',
    description: '',
    sponsorName: 'ZUNELORA',
    type: 'audio_preroll',
    mediaUrl: 'https://example.com/ad.mp3',
    youtubeId: '',
    coverUrl: '',
    ctaLabel: 'Listen',
    ctaUrl: '',
    linkedTrackId: 't2',
    targetGenre: 'all',
    skipAfterSeconds: 5,
    frequencyEveryTracks: 3,
    priority: 8,
    startAtMs: 0,
    endAtMs: 0,
    status: 'active',
    impressions: 100,
    plays: 80,
    clicks: 12,
    skips: 20,
    completes: 60,
  },
];

const sampleUsers: AdminUserSummary[] = [
  {
    uid: 'u1',
    displayName: 'Rafi Ahmed',
    username: 'rafi',
    avatarUrl: '',
    bio: 'Indie musician',
    favoriteGenres: ['Bangla Acoustic'],
    uiLang: 'bn',
    siteLang: 'bn',
    createdAtMs: 100,
    updatedAtMs: 200,
  },
  {
    uid: 'u2',
    displayName: 'Nadia Karim',
    username: 'nadia',
    avatarUrl: '',
    bio: '',
    favoriteGenres: ['Global Pop'],
    uiLang: 'en',
    siteLang: 'en',
    createdAtMs: 150,
    updatedAtMs: 500,
  },
];

const sampleStatuses: Record<string, UserModerationStatus> = {
  u1: {
    uid: 'u1',
    isVerified: true,
    status: 'active',
    publicReason: '',
    updatedBy: 'admin',
    updatedAtMs: 300,
  },
  u2: {
    uid: 'u2',
    isVerified: false,
    status: 'suspended',
    publicReason: 'Repeated spam uploads',
    updatedBy: 'admin',
    updatedAtMs: 400,
  },
};

test('computeAdminOverviewKpis aggregates catalog, ads, and user moderation accurately', () => {
  const kpis = computeAdminOverviewKpis({
    tracks: sampleTracks,
    campaigns: sampleCampaigns,
    users: sampleUsers,
    userStatuses: sampleStatuses,
  });

  assert.equal(kpis.totalTracks, 2);
  assert.equal(kpis.pendingTracks, 1);
  assert.equal(kpis.approvedTracks, 1);
  assert.equal(kpis.featuredTracks, 1);
  assert.equal(kpis.promotedTracks, 1);
  assert.equal(kpis.activeCampaigns, 1);
  assert.equal(kpis.totalImpressions, 100);
  assert.equal(kpis.ctrPercent, 12);
  assert.equal(kpis.skipRatePercent, 25);
  assert.equal(kpis.completionRatePercent, 75);
  assert.equal(kpis.totalUsers, 2);
  assert.equal(kpis.verifiedCreators, 1);
  assert.equal(kpis.suspendedUsers, 1);
});

test('joinAdminUsers enriches user profiles with counts, verified status, and notes', () => {
  const rows = joinAdminUsers({
    users: sampleUsers,
    userStatuses: sampleStatuses,
    adminNotes: { u1: 'Trusted songwriter' },
    tracks: sampleTracks,
  });

  assert.equal(rows[0].uid, 'u2');
  assert.equal(rows[0].accountStatus, 'suspended');
  assert.equal(rows[1].uid, 'u1');
  assert.equal(rows[1].isVerified, true);
  assert.equal(rows[1].totalUploads, 2);
  assert.equal(rows[1].approvedUploads, 1);
  assert.equal(rows[1].pendingUploads, 1);
  assert.equal(rows[1].adminNote, 'Trusted songwriter');
});

test('filterCreatorTracksForAdmin filters by status, media type, and search query', () => {
  assert.equal(filterCreatorTracksForAdmin(sampleTracks, { status: 'pending' }).length, 1);
  assert.equal(filterCreatorTracksForAdmin(sampleTracks, { mediaType: 'video' }).length, 1);
  assert.equal(filterCreatorTracksForAdmin(sampleTracks, { query: 'neon' })[0].id, 't2');
  assert.equal(filterCreatorTracksForAdmin(sampleTracks, { query: 'nonexistent' }).length, 0);
});

test('filterUsersForAdmin filters by verified and account status', () => {
  const rows = joinAdminUsers({
    users: sampleUsers,
    userStatuses: sampleStatuses,
    adminNotes: {},
    tracks: sampleTracks,
  });
  assert.equal(filterUsersForAdmin(rows, { status: 'verified' }).length, 1);
  assert.equal(filterUsersForAdmin(rows, { status: 'suspended' })[0].uid, 'u2');
  assert.equal(filterUsersForAdmin(rows, { query: 'acoustic' })[0].uid, 'u1');
});

test('buildGenreBreakdown computes percentages cleanly', () => {
  const breakdown = buildGenreBreakdown(sampleTracks);
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].percent, 50);
  assert.deepEqual(buildGenreBreakdown([]), []);
});

test('escapeCsvCell neutralizes formula injection and escapes quotes/commas', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+123'), `'+123`);
  assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
  assert.equal(escapeCsvCell('Normal'), 'Normal');
});

test('buildTracksCsv outputs header and safe data rows', () => {
  const csv = buildTracksCsv(sampleTracks);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('ID,Title,Artist'));
  assert.ok(lines[1].includes('Dhaka Rain'));
});

test('formatUptime formats seconds, hours, and days cleanly', () => {
  assert.equal(formatUptime(45), '0m 45s');
  assert.equal(formatUptime(3725), '1h 2m');
  assert.equal(formatUptime(90061), '1d 1h 1m');
});

test('5-tier staff RBAC matrix enforces permissions and role assignment hierarchy', () => {
  assert.equal(DEFAULT_PLATFORM_CONFIG.globalFrequencyCap, 1);

  assert.equal(hasStaffPermission('super_admin', 'manageStaff'), true);
  assert.equal(hasStaffPermission('admin', 'manageStaff'), true);
  assert.equal(hasStaffPermission('manager', 'manageAds'), true);
  assert.equal(hasStaffPermission('manager', 'manageFlags'), false);
  assert.equal(hasStaffPermission('moderator', 'manageUsers'), true);
  assert.equal(hasStaffPermission('moderator', 'manageAds'), false);
  assert.equal(hasStaffPermission('staff', 'moderateTracks'), true);
  assert.equal(hasStaffPermission('staff', 'manageUsers'), false);
  assert.equal(hasStaffPermission(null, 'viewOverview'), false);

  assert.equal(canAssignStaffRole('super_admin', 'super_admin'), true);
  assert.equal(canAssignStaffRole('admin', 'super_admin'), false);
  assert.equal(canAssignStaffRole('admin', 'admin'), true);
  assert.equal(canAssignStaffRole('admin', 'moderator'), true);
  assert.equal(canAssignStaffRole('manager', 'staff'), false);
  assert.equal(canAssignStaffRole('moderator', 'staff'), false);
});

