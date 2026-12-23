import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserTransitionTrackStatus,
  computeCampaignMetrics,
  creatorTrackToPlayableTrack,
  emailToStaffDocId,
  extractYoutubeVideoId,
  formatLocalDateInput,
  getCampaignContentVersionKey,
  isPrimarySuperAdminEmail,
  isStudioAdmin,
  normalizeAdCampaignFormats,
  pickBestCampaign,
  resolveAdBreakFormat,
  resolveEffectiveStaffRole,
  sanitizeSafeUrl,
  shouldTriggerAdBreak,
  validateAdCampaign,
  validateCreatorSubmission,
} from './studioLogic';
import type { AdCampaign, CreatorTrack } from '../types';

test('isStudioAdmin enforces verified email and allows admin doc lookup', () => {
  assert.equal(isStudioAdmin('mashiyathi@gmail.com', true, false), true);
  assert.equal(isStudioAdmin('MASHIYATHI@gmail.com', true, false), true);
  assert.equal(isStudioAdmin('mashiyathi@gmail.com', false, false), false);
  assert.equal(isStudioAdmin('other@example.com', true, false), false);
  assert.equal(isStudioAdmin('other@example.com', true, true), true);
  assert.equal(isStudioAdmin('other@example.com', false, true), false);
});

test('sanitizeSafeUrl allows safe http/https and studio media paths while blocking javascript/data schemes', () => {
  assert.equal(sanitizeSafeUrl('https://cdn.example.com/song.mp3'), 'https://cdn.example.com/song.mp3');
  assert.equal(sanitizeSafeUrl('/api/studio/media/track_123.mp3'), '/api/studio/media/track_123.mp3');
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), '');
});

test('extractYoutubeVideoId parses watch, youtu.be, shorts, embed, and raw 11-char IDs', () => {
  assert.equal(extractYoutubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
  assert.equal(extractYoutubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYoutubeVideoId('https://example.com/not-youtube'), '');
});

test('validateCreatorSubmission requires media source and copyright attestation', () => {
  const missingRights = validateCreatorSubmission({
    title: 'Midnight Sky',
    artist: 'Aria',
    genre: 'Global Pop',
    mediaType: 'audio',
    audioUrl: 'https://cdn.example.com/sky.mp3',
    copyrightConfirmed: false,
  });
  assert.equal(missingRights.ok, false);

  const missingMedia = validateCreatorSubmission({
    title: 'Silent Track',
    artist: 'Aria',
    genre: 'Global Pop',
    mediaType: 'video',
    copyrightConfirmed: true,
  });
  assert.equal(missingMedia.ok, false);

  const valid = validateCreatorSubmission({
    title: 'Midnight Sky',
    artist: 'Aria',
    genre: 'Global Pop',
    mediaType: 'video',
    youtubeUrlOrId: 'https://youtu.be/dQw4w9WgXcQ',
    copyrightConfirmed: true,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value?.youtubeId, 'dQw4w9WgXcQ');
});

test('canUserTransitionTrackStatus blocks user self-approval and locks approved tracks', () => {
  assert.equal(canUserTransitionTrackStatus('user', 'pending', 'approved'), false);
  assert.equal(canUserTransitionTrackStatus('user', 'changes_requested', 'pending'), true);
  assert.equal(canUserTransitionTrackStatus('user', 'approved', 'pending'), false);
  assert.equal(canUserTransitionTrackStatus('admin', 'pending', 'approved'), true);
  assert.equal(canUserTransitionTrackStatus('admin', 'approved', 'rejected'), true);
});

test('validateAdCampaign enforces media for audio/video ads and safe CTA URL', () => {
  const badCta = validateAdCampaign({
    title: 'Promo Banner',
    type: 'banner',
    ctaUrl: 'javascript:alert(1)',
    skipAfterSeconds: 5,
    frequencyEveryTracks: 3,
    priority: 5,
  });
  assert.equal(badCta.ok, false);

  const badDates = validateAdCampaign({
    title: 'Promo Audio',
    type: 'audio_preroll',
    mediaUrl: 'https://cdn.example.com/ad.mp3',
    skipAfterSeconds: 5,
    frequencyEveryTracks: 3,
    priority: 5,
    startAtMs: 2000,
    endAtMs: 1000,
  });
  assert.equal(badDates.ok, false);

  const ok = validateAdCampaign({
    title: 'Summer Drop',
    type: 'audio_preroll',
    mediaUrl: '/api/studio/media/ad1.mp3',
    skipAfterSeconds: 5,
    frequencyEveryTracks: 3,
    priority: 8,
  });
  assert.equal(ok.ok, true);
});

const baseAd = (overrides: Partial<AdCampaign> = {}): AdCampaign => ({
  id: 'ad_1',
  title: 'Test Ad',
  description: 'Sponsor message',
  sponsorName: 'ZUNELORA',
  type: 'audio_preroll',
  mediaUrl: '/api/studio/media/ad.mp3',
  youtubeId: '',
  coverUrl: '',
  ctaLabel: 'Listen Now',
  ctaUrl: '',
  linkedTrackId: '',
  targetGenre: 'all',
  skipAfterSeconds: 5,
  frequencyEveryTracks: 3,
  priority: 5,
  startAtMs: 0,
  endAtMs: 0,
  status: 'active',
  impressions: 0,
  plays: 0,
  clicks: 0,
  skips: 0,
  completes: 0,
  ...overrides,
});

test('pickBestCampaign prefers matching genre, higher priority, and respects schedule', () => {
  const now = 10000;
  const expired = baseAd({ id: 'exp', priority: 10, endAtMs: 5000 });
  const generic = baseAd({ id: 'gen', priority: 7, targetGenre: 'all' });
  const targeted = baseAd({ id: 'tgt', priority: 4, targetGenre: 'Bangla Rock' });
  assert.equal(
    pickBestCampaign([expired, generic, targeted], 'audio_preroll', now, {
      trackGenre: 'Bangla Rock & Band',
    })?.id,
    'tgt'
  );
  assert.equal(
    pickBestCampaign([expired, generic, targeted], 'audio_preroll', now, {
      trackGenre: 'Classical',
    })?.id,
    'gen'
  );
});

test('shouldTriggerAdBreak honors sleep timer, driving mode, rewarded ad-free window, and frequency cap', () => {
  const ads = [baseAd({ frequencyEveryTracks: 3 })];
  const baseCtx = {
    campaigns: ads,
    playbackMode: 'audio' as const,
    tracksSinceLastAd: 3,
    sleepTimerActive: false,
    isDrivingMode: false,
    adFreeUntilMs: 0,
    nowMs: 5000,
  };

  assert.equal(shouldTriggerAdBreak(baseCtx)?.id, 'ad_1');
  assert.equal(shouldTriggerAdBreak({ ...baseCtx, sleepTimerActive: true }), null);
  assert.equal(shouldTriggerAdBreak({ ...baseCtx, isDrivingMode: true }), null);
  assert.equal(shouldTriggerAdBreak({ ...baseCtx, adFreeUntilMs: 9000 }), null);
  assert.equal(shouldTriggerAdBreak({ ...baseCtx, tracksSinceLastAd: 2 }), null);
});

test('computeCampaignMetrics calculates CTR, skip rate, and completion rate safely', () => {
  assert.deepEqual(
    computeCampaignMetrics({ impressions: 0, plays: 0, clicks: 0, skips: 0, completes: 0 }),
    { ctrPercent: 0, skipRatePercent: 0, completionRatePercent: 0 }
  );
  assert.deepEqual(
    computeCampaignMetrics({ impressions: 200, plays: 100, clicks: 25, skips: 40, completes: 60 }),
    { ctrPercent: 12.5, skipRatePercent: 40, completionRatePercent: 60 }
  );
});

test('creatorTrackToPlayableTrack preserves uploader identity attribution', () => {
  const ct: CreatorTrack = {
    id: 'ct_1',
    ownerId: 'uid_99',
    ownerName: 'Rafi Ahmed',
    ownerUsername: 'rafi_music',
    ownerAvatar: 'https://cdn.example.com/a.jpg',
    title: 'Dhaka Rain',
    artist: 'Rafi',
    album: 'Monsoon Tape',
    genre: 'Bangla Acoustic',
    mediaType: 'audio',
    duration: '3:45',
    durationSeconds: 225,
    coverUrl: 'https://cdn.example.com/c.jpg',
    audioUrl: '/api/studio/media/ct_1.mp3',
    videoUrl: '',
    youtubeId: '',
    lyrics: 'Brishti pore...',
    copyrightConfirmed: true,
    status: 'approved',
    reviewNote: '',
    reviewedBy: 'mashiyathi@gmail.com',
    isPromoted: true,
    isFeatured: false,
  };
  const track = creatorTrackToPlayableTrack(ct);
  assert.equal(track.source, 'studio');
  assert.equal(track.isCreatorUpload, true);
  assert.equal(track.uploadedByUsername, 'rafi_music');
  assert.equal(track.uploadedByUid, 'uid_99');
  assert.equal(track.isPromoted, true);
});

test('emailToStaffDocId & resolveEffectiveStaffRole enforce email verification, active status, and super_admin immutability', () => {
  assert.equal(emailToStaffDocId('Mod.User@Gmail.com '), 'sr_mod_user_gmail_com');
  assert.equal(isPrimarySuperAdminEmail('MASHIYATHI@gmail.com'), true);

  assert.equal(
    resolveEffectiveStaffRole({
      email: 'mashiyathi@gmail.com',
      emailVerified: true,
      staffRoleDoc: { email: 'mashiyathi@gmail.com', role: 'staff', active: false },
    }),
    'super_admin'
  );

  assert.equal(
    resolveEffectiveStaffRole({
      email: 'mod@example.com',
      emailVerified: false,
      staffRoleDoc: { email: 'mod@example.com', role: 'admin', active: true },
    }),
    null
  );

  assert.equal(
    resolveEffectiveStaffRole({
      email: 'mod@example.com',
      emailVerified: true,
      staffRoleDoc: { email: 'mod@example.com', role: 'moderator', active: false },
    }),
    null
  );

  assert.equal(
    resolveEffectiveStaffRole({
      email: 'mod@example.com',
      emailVerified: true,
      staffRoleDoc: { email: 'someoneelse@example.com', role: 'admin', active: true },
    }),
    null
  );

  assert.equal(
    resolveEffectiveStaffRole({
      email: 'mod@example.com',
      emailVerified: true,
      staffRoleDoc: { email: 'MOD@example.com', role: 'manager', active: true },
    }),
    'manager'
  );
});

test('multi-format validateAdCampaign, normalizeAdCampaignFormats, and resolveAdBreakFormat work across audio/video modes', () => {
  const multi = validateAdCampaign({
    title: 'Global Festival Drop',
    type: 'audio_preroll',
    formats: ['audio_preroll', 'video_preroll', 'banner', 'popup'],
    deliveryModes: 'both',
    audioMediaUrl: '/api/studio/media/promo.mp3',
    videoMediaUrl: '/api/studio/media/promo.mp4',
    coverUrl: 'https://cdn.example.com/banner.jpg',
    skipAfterSeconds: 5,
    frequencyEveryTracks: 1,
    priority: 9,
  });
  assert.equal(multi.ok, true);
  assert.deepEqual(multi.value?.formats, ['audio_preroll', 'video_preroll', 'banner', 'popup']);
  assert.equal(multi.value?.frequencyEveryTracks, 1);

  const missingVideoForMulti = validateAdCampaign({
    title: 'Broken Combo',
    type: 'audio_preroll',
    formats: ['audio_preroll', 'video_preroll'],
    audioMediaUrl: '/api/studio/media/promo.mp3',
    skipAfterSeconds: 5,
    frequencyEveryTracks: 1,
    priority: 5,
  });
  assert.equal(missingVideoForMulti.ok, false);

  const c = baseAd({
    type: 'audio_preroll',
    formats: ['audio_preroll', 'video_preroll', 'popup'],
    audioMediaUrl: '/api/studio/media/a.mp3',
    videoMediaUrl: '/api/studio/media/v.mp4',
    frequencyEveryTracks: 1,
  });
  assert.deepEqual(normalizeAdCampaignFormats(c), ['audio_preroll', 'video_preroll', 'popup']);
  assert.equal(resolveAdBreakFormat(c, 'audio'), 'audio_preroll');
  assert.equal(resolveAdBreakFormat(c, 'video'), 'video_preroll');

  // Video-only delivery excludes audio mode even if cross-mode formats exist
  const videoOnlyAd = baseAd({
    id: 'vid_only',
    type: 'video_preroll',
    formats: ['video_preroll'],
    deliveryModes: 'video_only',
    videoMediaUrl: '/api/studio/media/v.mp4',
    frequencyEveryTracks: 1,
  });
  assert.equal(
    shouldTriggerAdBreak({
      campaigns: [videoOnlyAd],
      playbackMode: 'audio',
      tracksSinceLastAd: 1,
      sleepTimerActive: false,
      isDrivingMode: false,
      adFreeUntilMs: 0,
      nowMs: 5000,
    }),
    null
  );
  assert.equal(
    shouldTriggerAdBreak({
      campaigns: [videoOnlyAd],
      playbackMode: 'video',
      tracksSinceLastAd: 1,
      sleepTimerActive: false,
      isDrivingMode: false,
      adFreeUntilMs: 0,
      nowMs: 5000,
    })?.id,
    'vid_only'
  );
});

test('getCampaignContentVersionKey ignores updatedAtMs/metrics and changes on content or schedule edits', () => {
  const initial = baseAd({
    id: 'popup_1',
    type: 'popup',
    formats: ['popup'],
    title: 'Weekend Launch',
    description: 'Listen now.',
    impressions: 0,
    clicks: 0,
    updatedAtMs: 1000,
  });
  const afterMetricWrite = {
    ...initial,
    impressions: 42,
    clicks: 7,
    updatedAtMs: 9999999,
  };
  const afterTitleEdit = {
    ...initial,
    title: 'Weekend Launch v2',
    updatedAtMs: 9999999,
  };

  assert.equal(
    getCampaignContentVersionKey(initial),
    getCampaignContentVersionKey(afterMetricWrite)
  );
  assert.notEqual(
    getCampaignContentVersionKey(initial),
    getCampaignContentVersionKey(afterTitleEdit)
  );
  assert.equal(formatLocalDateInput(0), '');
  assert.match(formatLocalDateInput(Date.UTC(2026, 5, 15, 12, 0, 0)), /^\d{4}-\d{2}-\d{2}$/);
});


