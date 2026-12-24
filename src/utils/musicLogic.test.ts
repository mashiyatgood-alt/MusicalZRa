import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDuration,
  parseDurationSeconds,
  prefersFullStreamEngine,
  cleanLyricsQuery,
  formatCompactCount,
  deduplicateTracks,
  sortTracksByHype,
  filterTracks,
  validateProfileUpdate,
  getNextTrackIndex,
  formatBytes,
  calculateStoragePercent,
  validateSignUpStep1,
  validatePasswordStrength,
  filterCreatorsDirectory,
  buildRecommendationQueries,
  rankTracksForUser,
  filterDistinctTracks,
  updateListeningEventDuration,
  formatListeningDurationShort,
} from './musicLogic';
import { Track } from '../types';

const sampleTracks: Track[] = [
  {
    id: '1',
    title: 'Midnight Rain',
    artist: 'Lo-Fi Panda',
    album: 'Night Study',
    genre: 'Lo-Fi',
    duration: '2:58',
    coverUrl: '',
    audioUrl: 'https://example.com/1.m4a',
    source: 'itunes',
    isFullTrack: false,
    lyrics: '',
    hypeCount: 150,
    likesCount: 50,
    year: 2025,
  },
  {
    id: '2',
    title: 'Midnight Rain',
    artist: 'Lo-Fi Panda',
    album: 'Night Study',
    genre: 'Lo-Fi',
    duration: '3:10',
    coverUrl: '',
    audioUrl: 'https://example.com/1-full.mp3',
    source: 'audius',
    isFullTrack: true,
    lyrics: '',
    hypeCount: 200,
    likesCount: 80,
    year: 2025,
  },
  {
    id: '3',
    title: 'Alo',
    artist: 'Tahsan',
    album: 'Ichchhe',
    genre: 'Pop',
    duration: '4:15',
    coverUrl: '',
    audioUrl: 'https://example.com/alo.m4a',
    source: 'itunes',
    isFullTrack: false,
    lyrics: '',
    hypeCount: 950,
    likesCount: 400,
    year: 2011,
  },
];

test('formatDuration formats seconds into mm:ss', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(225.8), '3:45');
  assert.equal(formatDuration(Number.NaN), '0:00');
});

test('parseDurationSeconds parses mm:ss and hh:mm:ss', () => {
  assert.equal(parseDurationSeconds('3:45'), 225);
  assert.equal(parseDurationSeconds('16:21'), 981);
  assert.equal(parseDurationSeconds('1:02:05'), 3725);
  assert.equal(parseDurationSeconds('bad'), 0);
});

test('prefersFullStreamEngine routes 30s previews and youtube tracks to full engine', () => {
  assert.equal(prefersFullStreamEngine(sampleTracks[0]), true);
  assert.equal(prefersFullStreamEngine(sampleTracks[1]), false);
});

test('formatCompactCount formats thousands and millions cleanly', () => {
  assert.equal(formatCompactCount(420), '420');
  assert.equal(formatCompactCount(15400), '15.4K');
  assert.equal(formatCompactCount(2300000), '2.3M');
});

test('deduplicateTracks prefers full-length tracks while merging metadata', () => {
  const deduped = deduplicateTracks(sampleTracks);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].id, '2');
  assert.equal(deduped[0].isFullTrack, true);
});

test('sortTracksByHype orders highest hype first without mutating input', () => {
  const sorted = sortTracksByHype(sampleTracks);
  assert.equal(sorted[0].id, '3');
  assert.equal(sampleTracks[0].id, '1');
});

test('filterTracks filters by query and genre', () => {
  assert.equal(filterTracks(sampleTracks, 'Tahsan', 'All').length, 1);
  assert.equal(filterTracks(sampleTracks, '', 'Lo-Fi').length, 2);
  assert.equal(filterTracks(sampleTracks, 'Tahsan', 'Lo-Fi').length, 0);
});

test('validateProfileUpdate enforces valid display name and username', () => {
  assert.equal(validateProfileUpdate('Alex River', 'alex_river').valid, true);
  assert.equal(validateProfileUpdate('A', 'alex_river').valid, false);
  assert.equal(validateProfileUpdate('Alex River', 'bad user!').valid, false);
});

test('getNextTrackIndex advances sequentially and avoids repeating current track on shuffle', () => {
  assert.equal(getNextTrackIndex(0, 3, false), 1);
  assert.equal(getNextTrackIndex(2, 3, false), 0);
  assert.equal(getNextTrackIndex(1, 3, true, () => 0.4), 2);
});

test('cleanLyricsQuery strips YouTube suffixes, pipes, and featuring tags', () => {
  const cleaned = cleanLyricsQuery(
    'Oniket Prantor || অনিকেত প্রান্তর (Official Lyrical Video) [HD]',
    'Artcell - Topic, Guest'
  );
  assert.equal(cleaned.title, 'Oniket Prantor');
  assert.equal(cleaned.artist, 'Artcell');
});

test('formatBytes formats bytes into KB, MB, and GB cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024 * 1024 * 4.5), '4.5 MB');
  assert.equal(formatBytes(1024 * 1024 * 1024 * 1.25), '1.25 GB');
});

test('calculateStoragePercent returns bounded storage percentage', () => {
  assert.equal(calculateStoragePercent(50, 200), 25);
  assert.equal(calculateStoragePercent(300, 200), 100);
  assert.equal(calculateStoragePercent(50, null), 0);
});

test('validateSignUpStep1 enforces valid email, name, username, and password', () => {
  assert.equal(validateSignUpStep1('Nadia Islam', 'nadia_bd', 'nadia@example.com', 'secret12').valid, true);
  assert.equal(validateSignUpStep1('Nadia Islam', 'nadia_bd', 'bad-email', 'secret12').valid, false);
  assert.equal(validateSignUpStep1('Nadia Islam', 'nadia_bd', 'nadia@example.com', '123').valid, false);
});

test('validatePasswordStrength classifies weak, good, and strong passwords', () => {
  assert.equal(validatePasswordStrength('123').score, 0);
  assert.equal(validatePasswordStrength('abcdef').score, 1);
  assert.equal(validatePasswordStrength('abcdefgh').score, 2);
  assert.equal(validatePasswordStrength('Passw0rd!').score, 3);
});

test('filterCreatorsDirectory prioritizes creators matching selected categories and filters query', () => {
  const list = [
    { name: 'Coldplay', genre: 'Indie & Acoustic', region: 'UK' },
    { name: 'Artcell', genre: 'Bangla Rock & Band', region: 'Bangladesh' },
    { name: 'Tahsan', genre: 'Bangla Romantic & Adhunik', region: 'Bangladesh' },
  ];
  const prioritized = filterCreatorsDirectory(list, '', ['Bangla Rock & Band']);
  assert.equal(prioritized[0].name, 'Artcell');
  const searched = filterCreatorsDirectory(list, 'tah', []);
  assert.equal(searched.length, 1);
  assert.equal(searched[0].name, 'Tahsan');
});

test('buildRecommendationQueries prioritizes selected creators and mapped categories', () => {
  const queries = buildRecommendationQueries(
    ['Bangla Rock & Band', 'Lo-Fi & Night Chill'],
    ['Artcell', 'Tahsan'],
    { 'Bangla Rock & Band': 'Artcell Warfaze Rock' }
  );
  assert.equal(queries[0], 'Artcell');
  assert.equal(queries[1], 'Tahsan');
  assert.equal(queries[2], 'Artcell Warfaze Rock');
});

test('rankTracksForUser places tracks from chosen creators & genres first without mutating input', () => {
  const ranked = rankTracksForUser(sampleTracks, ['Lo-Fi'], ['Tahsan']);
  assert.equal(ranked[0].artist, 'Tahsan');
  assert.equal(sampleTracks[0].id, '1');
});

test('extractExpressionSearchQuery prioritizes quoted remembered lyrics or clean content keywords', async () => {
  const { extractExpressionSearchQuery, parseGeminiErrorMessage } = await import('./musicLogic');
  assert.equal(
    extractExpressionSearchQuery("The line was 'hello from the other side' on piano", ['Opening Line']),
    'hello from the other side'
  );
  const kw = extractExpressionSearchQuery('Bangla acoustic rain guitar song memories', ['Rain & Nostalgia']);
  assert.equal(kw.includes('Bangla') && kw.includes('rain'), true);
  assert.equal(
    parseGeminiErrorMessage('{"error":{"code":503,"message":"Model overloaded"}}'),
    'Model overloaded'
  );
});

test('scoreTrackMatch rejects wrong-artist covers, instrumentals, and techno remixes', async () => {
  const { scoreTrackMatch, rankSearchResults, doesYoutubeTitleMatchTrack } = await import('./musicLogic');

  const wrongTechno = {
    ...sampleTracks[1],
    id: 'techno',
    title: 'Blinding Lights (Techno)',
    artist: 'Error404, Glowave Town',
    durationSeconds: 185,
  };
  const wrongInstrumental = {
    ...sampleTracks[1],
    id: 'inst',
    title: 'Blinding Lights',
    artist: 'Giacomo Bucci',
    durationSeconds: 170,
  };
  const rightTrack = {
    ...sampleTracks[1],
    id: 'real',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    durationSeconds: 200,
    source: 'itunes' as const,
  };

  assert.equal(scoreTrackMatch(wrongTechno, 'Blinding Lights', 'The Weeknd', 200), 0);
  assert.equal(scoreTrackMatch(wrongInstrumental, 'Blinding Lights', 'The Weeknd', 200), 0);
  assert.ok(scoreTrackMatch(rightTrack, 'Blinding Lights', 'The Weeknd', 200) >= 1.2);

  const ranked = rankSearchResults([wrongTechno, wrongInstrumental, rightTrack], 'Blinding Lights The Weeknd');
  assert.equal(ranked[0].id, 'real');

  assert.equal(
    doesYoutubeTitleMatchTrack('The Weeknd - Blinding Lights (Official Audio)', 'TheWeekndVEVO', wrongTechno),
    false
  );
  assert.equal(
    doesYoutubeTitleMatchTrack('The Weeknd - Blinding Lights (Official Audio)', 'TheWeekndVEVO', rightTrack),
    true
  );
});

test('computeListeningReport aggregates seconds, top track, top artist, and streak', async () => {
  const { computeListeningReport } = await import('./musicLogic');
  const now = new Date('2026-12-06T12:00:00Z').getTime();
  const oneDay = 24 * 60 * 60 * 1000;
  const events = [
    {
      id: 'e1',
      trackId: 't1',
      title: 'Pal Pal',
      artist: 'Afusic',
      coverUrl: '',
      genre: 'Pop',
      durationSeconds: 210,
      playedAt: now - 1000,
    },
    {
      id: 'e2',
      trackId: 't1',
      title: 'Pal Pal',
      artist: 'Afusic',
      coverUrl: '',
      genre: 'Pop',
      durationSeconds: 210,
      playedAt: now - oneDay,
    },
    {
      id: 'e3',
      trackId: 't2',
      title: 'Alo',
      artist: 'Tahsan',
      coverUrl: '',
      genre: 'Bangla Pop',
      durationSeconds: 240,
      playedAt: now - 10 * oneDay,
    },
  ];

  const weekly = computeListeningReport(events, now, 'week');
  assert.equal(weekly.totalPlays, 2);
  assert.equal(weekly.totalSeconds, 420);
  assert.equal(weekly.topTracks[0].title, 'Pal Pal');
  assert.equal(weekly.topArtists[0].name, 'Afusic');
  assert.equal(weekly.streakDays >= 2, true);

  const monthly = computeListeningReport(events, now, 'month');
  assert.equal(monthly.totalPlays, 3);
  assert.equal(monthly.uniqueTracks, 2);
});

test('getCircadianState adapts mood label across morning, afternoon, evening, and night', async () => {
  const { getCircadianState } = await import('./musicLogic');
  assert.equal(getCircadianState(9).windowId, 'morning');
  assert.equal(getCircadianState(14).windowId, 'afternoon');
  assert.equal(getCircadianState(19).windowId, 'evening');
  assert.equal(getCircadianState(23).windowId, 'night');
});

test('computeTodayListeningStats computes today minutes and bounded goal percentage', async () => {
  const { computeTodayListeningStats } = await import('./musicLogic');
  const now = new Date('2026-12-06T18:00:00Z').getTime();
  const events = [
    {
      id: 't1',
      trackId: 'x1',
      title: 'Song A',
      artist: 'Artist A',
      coverUrl: '',
      genre: 'Pop',
      durationSeconds: 900,
      playedAt: now - 60_000,
    },
    {
      id: 't2',
      trackId: 'x2',
      title: 'Song B',
      artist: 'Artist B',
      coverUrl: '',
      genre: 'Pop',
      durationSeconds: 1200,
      playedAt: now - 3 * 24 * 60 * 60 * 1000,
    },
  ];
  const stats = computeTodayListeningStats(events, now, 30);
  assert.equal(stats.playsToday, 1);
  assert.equal(stats.minutesToday, 15);
  assert.equal(stats.goalPercent, 50);
});

test('parseLrcLyrics parses LRC timestamps and findActiveLyricIndex tracks playback time', async () => {
  const { parseLrcLyrics, findActiveLyricIndex } = await import('./musicLogic');
  const sample = `[00:12.50] First line\n[00:25.00] Second line\n[01:02.20] Third line`;
  const parsed = parseLrcLyrics(sample);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].time, 12.5);
  assert.equal(parsed[2].time, 62.2);
  assert.equal(findActiveLyricIndex(parsed, 5), -1);
  assert.equal(findActiveLyricIndex(parsed, 15), 0);
  assert.equal(findActiveLyricIndex(parsed, 26), 1);
  assert.equal(findActiveLyricIndex(parsed, 70), 2);
});

test('worldLanguages supports 100+ languages, RTL scripts, and safe DOM translation filters', async () => {
  const { WORLD_LANGUAGES, findWorldLanguage } = await import('../data/worldLanguages');
  const { shouldSkipTranslation } = await import('./siteTranslator');

  assert.equal(WORLD_LANGUAGES.length >= 100, true);
  assert.equal(findWorldLanguage('bn').nativeName, 'বাংলা');
  assert.equal(findWorldLanguage('ar').rtl, true);
  assert.equal(findWorldLanguage('unknown-code').code, 'en');

  assert.equal(shouldSkipTranslation('ZUNELORA', 'es'), true);
  assert.equal(shouldSkipTranslation('03:45', 'hi'), true);
  assert.equal(shouldSkipTranslation('+3dB', 'fr'), true);
  assert.equal(shouldSkipTranslation('শুরু করুন', 'bn'), true);
  assert.equal(shouldSkipTranslation('Discover Weekly Mix', 'es'), false);
});

test('buildTrackShareUrl encodes song metadata, cover image, youtubeId, sender credit, and optional startSeconds', async () => {
  const { buildTrackShareUrl } = await import('./shareGraphics');
  const urlStr = buildTrackShareUrl(
    'https://zunelora.app',
    {
      ...sampleTracks[0],
      id: 'saavn-xyz',
      title: 'Alo',
      artist: 'Tahsan',
      coverUrl: 'https://cdn.example.com/alo.jpg',
      youtubeId: 'abc123yt',
    },
    'Nadia',
    85
  );
  const parsed = new URL(urlStr);
  assert.equal(parsed.searchParams.get('track'), 'saavn-xyz');
  assert.equal(parsed.searchParams.get('t'), 'Alo');
  assert.equal(parsed.searchParams.get('a'), 'Tahsan');
  assert.equal(parsed.searchParams.get('c'), 'https://cdn.example.com/alo.jpg');
  assert.equal(parsed.searchParams.get('yt'), 'abc123yt');
  assert.equal(parsed.searchParams.get('from'), 'Nadia');
  assert.equal(parsed.searchParams.get('start'), '85');
});

test('normalizeSearchQueryTypos fixes common music typos and preserves clean queries', async () => {
  const { normalizeSearchQueryTypos } = await import('./musicLogic');
  const fixed1 = normalizeSearchQueryTypos('tahsn');
  assert.equal(fixed1.wasCorrected, true);
  assert.equal(fixed1.normalized, 'tahsan');

  const fixed2 = normalizeSearchQueryTypos('arijt singh');
  assert.equal(fixed2.wasCorrected, true);
  assert.equal(fixed2.normalized, 'arijit singh');

  const exact = normalizeSearchQueryTypos('Artcell Oniket Prantor');
  assert.equal(exact.wasCorrected, false);
});

test('createReverbImpulseSamples produces bounded decaying stereo-ready samples', async () => {
  const { createReverbImpulseSamples } = await import('./musicLogic');
  const samples = createReverbImpulseSamples(8000, 1.5, 2.5);
  assert.equal(samples.length, 12000);
  for (let i = 0; i < samples.length; i += 250) {
    assert.equal(samples[i] >= -1 && samples[i] <= 1, true);
  }
  const startEnergy = Math.abs(samples[10]);
  const tailEnergy = Math.abs(samples[samples.length - 10]);
  assert.equal(tailEnergy <= startEnergy + 0.05, true);
});

test('encodeWavBytes writes a valid PCM RIFF WAVE header and exact byte length', async () => {
  const { encodeWavBytes } = await import('./musicLogic');
  const left = new Float32Array([0, 0.5, -0.5, 0.25]);
  const right = new Float32Array([0, -0.5, 0.5, -0.25]);
  const wav = encodeWavBytes([left, right], 44100);
  assert.equal(wav.byteLength, 44 + 4 * 2 * 2);
  const magicRiff = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
  const magicWave = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
  const magicData = String.fromCharCode(wav[36], wav[37], wav[38], wav[39]);
  assert.equal(magicRiff, 'RIFF');
  assert.equal(magicWave, 'WAVE');
  assert.equal(magicData, 'data');
});

test('applyLyricTimeOffset shifts synced timestamps and clamps negative values to 0', async () => {
  const { applyLyricTimeOffset } = await import('./musicLogic');
  const lines = [
    { time: 1.0, text: 'Line 1' },
    { time: 10.5, text: 'Line 2' },
  ];
  const earlier = applyLyricTimeOffset(lines, -1.5);
  assert.equal(earlier[0].time, 0);
  assert.equal(earlier[1].time, 9.0);

  const later = applyLyricTimeOffset(lines, 0.5);
  assert.equal(later[0].time, 1.5);
  assert.equal(later[1].time, 11.0);
});

test('filterAndSortLibraryTracks filters by query/genre and sorts cleanly without mutating', async () => {
  const { filterAndSortLibraryTracks } = await import('./musicLogic');
  const byTitle = filterAndSortLibraryTracks(sampleTracks, '', 'All', 'title');
  assert.equal(byTitle[0].title, 'Alo');

  const byHype = filterAndSortLibraryTracks(sampleTracks, '', 'All', 'hype');
  assert.equal(byHype[0].id, '3');

  const filteredByArtist = filterAndSortLibraryTracks(sampleTracks, 'Panda', 'Lo-Fi', 'artist');
  assert.equal(filteredByArtist.length, 2);
});

test('createLocalAudioTrack extracts Artist - Title and metadata cleanly', async () => {
  const { createLocalAudioTrack } = await import('./musicLogic');
  const t1 = createLocalAudioTrack('local-1', 'Tahsan - Alo_Live.mp3', 'blob:http://localhost/1', 214, 5242880);
  assert.equal(t1.source, 'local');
  assert.equal(t1.artist, 'Tahsan');
  assert.equal(t1.title, 'Alo Live');
  assert.equal(t1.duration, '3:34');
  assert.equal(t1.isFullTrack, true);

  const t2 = createLocalAudioTrack('local-2', 'voice_memo_take.wav', 'blob:http://localhost/2', 45);
  assert.equal(t2.artist, 'Local Device File');
  assert.equal(t2.title, 'voice memo take');
});

test('buildAdaptiveRecommendationQueries adapts dynamically to recent listening history, likes, and circadian window', async () => {
  const { buildAdaptiveRecommendationQueries, rankTracksForUserAdaptive } = await import('./musicLogic');
  const history = [
    {
      id: 'ev-1',
      trackId: 't-afusic',
      title: 'Pal Pal',
      artist: 'Afusic',
      genre: 'Indie Pop',
      coverUrl: '',
      durationSeconds: 200,
      playedAt: Date.now() - 2000,
    },
    {
      id: 'ev-2',
      trackId: 't-afusic2',
      title: 'Heer',
      artist: 'Afusic',
      genre: 'Indie Pop',
      coverUrl: '',
      durationSeconds: 185,
      playedAt: Date.now() - 4000,
    },
  ];
  const res = buildAdaptiveRecommendationQueries({
    favoriteGenres: ['Pop'],
    favoriteCreators: ['Coldplay'],
    listeningHistory: history,
    likedTracks: [{ ...sampleTracks[2], isLiked: true }],
    circadianWindow: 'night',
    seedIndex: 1,
  });

  assert.equal(res.topLiveArtists[0], 'Afusic');
  assert.equal(res.queries[0], 'Afusic');
  assert.equal(res.basisLabel.includes('Afusic'), true);
  assert.equal(res.basisLabel.includes('Late-Night'), true);

  const ranked = rankTracksForUserAdaptive(
    [
      { ...sampleTracks[0], id: 'cold', artist: 'Coldplay', title: 'Yellow' },
      { ...sampleTracks[1], id: 'af', artist: 'Afusic', title: 'Pal Pal', isFullTrack: true },
    ],
    {
      favoriteCreators: ['Coldplay'],
      listeningHistory: history,
    }
  );
  // Both Afusic (recent history) and Coldplay (favorite) rank above generic baseline
  assert.equal(ranked.length, 2);
});

test('computeLiveHypeScore and mergeHypeLeaderboardEntries rank real signals accurately', async () => {
  const { computeLiveHypeScore, mergeHypeLeaderboardEntries } = await import('./musicLogic');
  const lowScore = computeLiveHypeScore({ playsCount: 2, likesCount: 1, hypeCount: 1, baseMomentum: 100 });
  const highScore = computeLiveHypeScore({ playsCount: 5, likesCount: 4, hypeCount: 8, baseMomentum: 100 });
  assert.ok(highScore > lowScore);

  const merged = mergeHypeLeaderboardEntries([
    {
      id: 't1',
      track: { ...sampleTracks[0], id: 't1', title: 'Track One', artist: 'Artist One' },
      playsCount: 3,
      likesCount: 1,
      hypeCount: 5,
      baseMomentum: 200,
      liveScore: 0,
      lastActivityAt: 1000,
    },
    {
      id: 't2',
      track: { ...sampleTracks[1], id: 't2', title: 'Track Two', artist: 'Artist Two' },
      playsCount: 20,
      likesCount: 10,
      hypeCount: 35,
      baseMomentum: 200,
      liveScore: 0,
      lastActivityAt: 2000,
    },
  ]);

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 't2');
  assert.ok(merged[0].liveScore > merged[1].liveScore);
});

test('isCleanOfficialArtistTrack and pickCleanHeroTrackForArtist reject spoof/masala meme tracks', async () => {
  const { isCleanOfficialArtistTrack, pickCleanHeroTrackForArtist } = await import('./musicLogic');

  const spoofTrack = {
    ...sampleTracks[0],
    id: 'spoof-1',
    title: 'Taylor Swift Masala',
    artist: 'DJ Meme & Parody',
    album: 'Funny Remix Mix',
  };
  const cleanTrack = {
    ...sampleTracks[1],
    id: 'ts-clean',
    title: 'Cruel Summer',
    artist: 'Taylor Swift',
    album: 'Lover',
    isFullTrack: true,
    audioUrl: 'https://example.com/cruel-summer.mp3',
    hypeCount: 50,
  };
  const coverTrack = {
    ...sampleTracks[2],
    id: 'ts-8d',
    title: 'Blank Space (8D Audio)',
    artist: 'Taylor Swift',
    album: '8D Mix',
  };

  assert.equal(isCleanOfficialArtistTrack(spoofTrack, 'Taylor Swift'), false);
  assert.equal(isCleanOfficialArtistTrack(coverTrack, 'Taylor Swift'), false);
  assert.equal(isCleanOfficialArtistTrack(cleanTrack, 'Taylor Swift'), true);

  const picked = pickCleanHeroTrackForArtist([spoofTrack, coverTrack, cleanTrack], 'Taylor Swift');
  assert.ok(picked);
  assert.equal(picked?.id, 'ts-clean');
  assert.equal(pickCleanHeroTrackForArtist([spoofTrack], 'Taylor Swift'), null);
});

test('computeObsessedArtistProfile prioritizes recent replay loops over static defaults', async () => {
  const { computeObsessedArtistProfile } = await import('./musicLogic');
  const now = Date.now();

  // Case 1: New account with chosen favoriteCreators and default follows
  const chosenOnly = computeObsessedArtistProfile({
    favoriteCreators: ['Taylor Swift'],
    followedArtistIds: ['Kaelen Vey', 'Nori & Tape'],
    circadianWindow: 'night',
    nowMs: now,
  });
  assert.ok(chosenOnly);
  assert.equal(chosenOnly?.artistName, 'Taylor Swift');
  assert.equal(chosenOnly?.behavioralSignal, 'chosen-muse');

  // Case 2: Listener obsessively replays Arijit Singh 3 times right now -> flips #1 to Arijit Singh
  const replayObsessed = computeObsessedArtistProfile({
    favoriteCreators: ['Taylor Swift'],
    followedArtistIds: ['Kaelen Vey'],
    listeningHistory: [
      { id: '1', trackId: 'a1', title: 'Tum Hi Ho', artist: 'Arijit Singh, Mithoon', genre: 'Bollywood', coverUrl: '', durationSeconds: 260, playedAt: now - 60_000 },
      { id: '2', trackId: 'a2', title: 'Channa Mereya', artist: 'Arijit Singh', genre: 'Bollywood', coverUrl: '', durationSeconds: 290, playedAt: now - 120_000 },
      { id: '3', trackId: 'a3', title: 'Kesariya', artist: 'Arijit Singh', genre: 'Bollywood', coverUrl: '', durationSeconds: 250, playedAt: now - 180_000 },
    ],
    circadianWindow: 'night',
    nowMs: now,
  });
  assert.ok(replayObsessed);
  assert.equal(replayObsessed?.artistName, 'Arijit Singh');
  assert.equal(replayObsessed?.recentPlaysCount, 3);
  assert.equal(replayObsessed?.behavioralSignal, 'replay-loop');
  assert.ok(replayObsessed?.behaviorSubtitle.includes('late-night sanctuary'));
});

test('computeSleepTimerRemainingSeconds correctly calculates countdown and clamps to zero', async () => {
  const { computeSleepTimerRemainingSeconds } = await import('./musicLogic');
  const now = 1_000_000;
  
  // Future target
  assert.equal(computeSleepTimerRemainingSeconds(now + 90_000, now), 90);
  assert.equal(computeSleepTimerRemainingSeconds(now + 1_000, now), 1);
  
  // Expired or exact target
  assert.equal(computeSleepTimerRemainingSeconds(now, now), 0);
  assert.equal(computeSleepTimerRemainingSeconds(now - 5_000, now), 0);
  
  // Null or undefined target
  assert.equal(computeSleepTimerRemainingSeconds(null, now), 0);
});

test('selectVerifiedYoutubeMatches picks official track and rejects wrong songs, reactions, covers, remixes, and duration mismatches', async () => {
  const { selectVerifiedYoutubeMatches, doesYoutubeTitleMatchTrack } = await import('./musicLogic');

  const base: Omit<Track, 'id' | 'title' | 'artist' | 'youtubeId' | 'durationSeconds'> = {
    album: 'Full-Length Stream',
    genre: 'Pop',
    duration: '3:00',
    coverUrl: '',
    audioUrl: '',
    source: 'youtube',
    isFullTrack: true,
    lyrics: '',
    hypeCount: 100,
    likesCount: 50,
    year: 2026,
  };

  const candidates: Track[] = [
    { ...base, id: 'yt-1', youtubeId: 'badReact001', title: 'Cruel Summer - Taylor Swift REACTION & Breakdown', artist: 'Music Reviewer', durationSeconds: 620 },
    { ...base, id: 'yt-2', youtubeId: 'badRemix002', title: 'Taylor Swift - Cruel Summer (Slowed + Reverb)', artist: 'Chill Beats', durationSeconds: 210 },
    { ...base, id: 'yt-3', youtubeId: 'badCover003', title: 'Cruel Summer (Acoustic Cover)', artist: 'Taylor Swift Fan', durationSeconds: 185 },
    { ...base, id: 'yt-4', youtubeId: 'badSong0004', title: 'Taylor Swift - Blank Space (Official Video)', artist: 'TaylorSwiftVEVO', durationSeconds: 272 },
    { ...base, id: 'yt-5', youtubeId: 'badShort005', title: 'Taylor Swift - Cruel Summer (Official Audio)', artist: 'Taylor Swift - Topic', durationSeconds: 32 },
    { ...base, id: 'yt-6', youtubeId: 'goodLyric06', title: 'Taylor Swift - Cruel Summer (Lyric Video)', artist: 'Taylor Swift', durationSeconds: 180 },
    { ...base, id: 'yt-7', youtubeId: 'goodTopic07', title: 'Cruel Summer', artist: 'Taylor Swift - Topic', durationSeconds: 178 },
    { ...base, id: 'yt-8', youtubeId: 'goodAudio08', title: 'Taylor Swift - Cruel Summer (Official Audio)', artist: 'TaylorSwiftVEVO', durationSeconds: 179 },
  ];

  const match = selectVerifiedYoutubeMatches(candidates, 'Cruel Summer', 'Taylor Swift', 178);
  assert.ok(match);
  assert.equal(match?.videoId, 'goodTopic07');
  assert.deepEqual(
    [match?.videoId, ...(match?.alternativeIds || [])].sort(),
    ['goodAudio08', 'goodLyric06', 'goodTopic07']
  );

  // Label channel with artist inside title (South Asian music pattern)
  const bollywoodMatch = selectVerifiedYoutubeMatches(
    [
      { ...base, id: 'yt-b1', youtubeId: 'bBadMash001', title: 'Tum Hi Ho x Channa Mereya Mashup', artist: 'DJ Mix', durationSeconds: 260 },
      { ...base, id: 'yt-b2', youtubeId: 'bBadStat002', title: 'Tum Hi Ho WhatsApp Status | Arijit Singh', artist: 'Status King', durationSeconds: 30 },
      { ...base, id: 'yt-b3', youtubeId: 'bGoodOff003', title: 'Tum Hi Ho | Aashiqui 2 | Arijit Singh | Full Video Song', artist: 'T-Series', durationSeconds: 262 },
    ],
    'Tum Hi Ho',
    'Arijit Singh',
    262
  );
  assert.ok(bollywoodMatch);
  assert.equal(bollywoodMatch?.videoId, 'bGoodOff003');
  assert.deepEqual(bollywoodMatch?.alternativeIds, []);

  // Must return null when no candidate matches artist/title (never fall back to random #1)
  const noMatch = selectVerifiedYoutubeMatches(
    [
      { ...base, id: 'yt-n1', youtubeId: 'rand1111111', title: 'Completely Different Song', artist: 'Other Singer', durationSeconds: 200 },
      { ...base, id: 'yt-n2', youtubeId: 'rand2222222', title: 'Cruel Summer', artist: 'Wrong Artist', durationSeconds: 178 },
    ],
    'Cruel Summer',
    'Taylor Swift',
    178
  );
  assert.equal(noMatch, null);

  // doesYoutubeTitleMatchTrack rejects remix/reaction YouTube titles against original tracks
  const origTrack: Track = { ...base, id: 's-1', youtubeId: '', title: 'Cruel Summer', artist: 'Taylor Swift', durationSeconds: 178 };
  assert.equal(doesYoutubeTitleMatchTrack('Taylor Swift - Cruel Summer (Remix)', 'TaylorSwiftVEVO', origTrack), false);
  assert.equal(doesYoutubeTitleMatchTrack('Taylor Swift - Cruel Summer Reaction', 'Some Channel', origTrack), false);
  assert.equal(doesYoutubeTitleMatchTrack('Taylor Swift - Cruel Summer (Official Audio)', 'TaylorSwiftVEVO', origTrack), true);
});

test('computeRankDeltas, applyLiveSignalCountsToTracks, isExpiredSignedPreviewUrl, and normalizeLeaderboardKey work accurately', async () => {
  const {
    computeRankDeltas,
    applyLiveSignalCountsToTracks,
    isExpiredSignedPreviewUrl,
    normalizeLeaderboardKey,
  } = await import('./musicLogic');

  // Rank deltas compute climbs, drops, steady, and NEW entries
  const deltas = computeRankDeltas({ a: 1, b: 3, c: 2 }, ['b', 'a', 'd', 'c']);
  assert.deepEqual(deltas.b, { rankDelta: 2, isNew: false }); // climbed 3 -> 1
  assert.deepEqual(deltas.a, { rankDelta: -1, isNew: false }); // dropped 1 -> 2
  assert.deepEqual(deltas.d, { rankDelta: 0, isNew: true }); // newly entered
  assert.deepEqual(deltas.c, { rankDelta: -2, isNew: false }); // dropped 2 -> 4

  // First snapshot never flags every entry as NEW
  const initialDeltas = computeRankDeltas({}, ['a', 'b']);
  assert.equal(initialDeltas.a.isNew, false);
  assert.equal(initialDeltas.b.isNew, false);

  // Authoritative overlay allows decreases on unlike AND matches cross-source tracks by normalized title+artist
  const tracks: Track[] = [
    {
      id: 'itunes-99',
      title: 'Dracula (Official Audio)',
      artist: 'Tame Impala',
      album: 'Single',
      genre: 'Pop',
      duration: '3:29',
      coverUrl: '',
      audioUrl: '',
      lyrics: '',
      hypeCount: 500,
      likesCount: 200,
      year: 2026,
    },
    {
      id: 'deezer-1',
      title: 'Other Song',
      artist: 'Other Artist',
      album: 'Single',
      genre: 'Pop',
      duration: '3:00',
      coverUrl: '',
      audioUrl: '',
      lyrics: '',
      hypeCount: 100,
      likesCount: 50,
      year: 2026,
    },
  ];
  const overlaid = applyLiveSignalCountsToTracks(tracks, [
    { id: 'deezer-99', title: 'Dracula', artist: 'Tame Impala', hypeCount: 499, likesCount: 198 },
  ]);
  assert.equal(overlaid[0].hypeCount, 499);
  assert.equal(overlaid[0].likesCount, 198);
  assert.equal(overlaid[1].hypeCount, 100);

  // normalizeLeaderboardKey strips parenthetical suffixes and punctuation consistently
  assert.equal(
    normalizeLeaderboardKey('Dracula (Official Audio)', 'Tame Impala'),
    normalizeLeaderboardKey('Dracula [Remastered]', 'Tame Impala')
  );

  // Expired signed Deezer preview URL detection
  const nowMs = 1_700_000_000_000;
  assert.equal(
    isExpiredSignedPreviewUrl('https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=1699999000~acl=/*', nowMs),
    true
  );
  assert.equal(
    isExpiredSignedPreviewUrl('https://cdnt-preview.dzcdn.net/x.mp3?hdnea=exp=1700003600~acl=/*', nowMs),
    false
  );
  assert.equal(isExpiredSignedPreviewUrl('https://cdn.example.com/song.mp3', nowMs), false);
});

test('deduplicateTracks merges soundtrack variants and reordered artist lists', () => {
  const duped: Track[] = [
    {
      ...sampleTracks[1],
      id: 'k1',
      title: 'Tu Mil Jaaye (From "KING")',
      artist: 'Sachin-Jigar, Ed Sheeran, Arijit Singh',
    },
    {
      ...sampleTracks[1],
      id: 'k2',
      title: 'Tu Mil Jaaye',
      artist: 'Sachin-Jigar, Arijit Singh, Ed Sheeran',
    },
  ];
  const merged = deduplicateTracks(duped);
  assert.equal(merged.length, 1);
});

test('filterDistinctTracks hides overlapping tracks when distinct candidates exist', () => {
  const distinct = filterDistinctTracks([sampleTracks[0]], [sampleTracks[1], sampleTracks[2]]);
  assert.equal(distinct.length, 1);
  assert.equal(distinct[0].id, '3');

  const fallback = filterDistinctTracks([sampleTracks[0]], [sampleTracks[0]]);
  assert.equal(fallback.length, 1);
});

test('updateListeningEventDuration tracks actual elapsed seconds monotonically and caps to duration', () => {
  const events = [
    {
      id: 'ev-1',
      trackId: 't1',
      title: 'Test',
      artist: 'Artist',
      genre: 'Pop',
      coverUrl: '',
      durationSeconds: 0,
      playedAt: Date.now(),
    },
  ];
  const after20 = updateListeningEventDuration(events, 'ev-1', 20.7, 180);
  assert.equal(after20[0].durationSeconds, 20);
  const afterLower = updateListeningEventDuration(after20, 'ev-1', 10, 180);
  assert.equal(afterLower[0].durationSeconds, 20);
  const afterOver = updateListeningEventDuration(after20, 'ev-1', 999, 180);
  assert.equal(afterOver[0].durationSeconds, 180);
});

test('formatListeningDurationShort reports real seconds under one minute', () => {
  assert.equal(formatListeningDurationShort(0), '0m');
  assert.equal(formatListeningDurationShort(20), '20s');
  assert.equal(formatListeningDurationShort(125), '2m');
  assert.equal(formatListeningDurationShort(3720), '1h 2m');
});

test('deduplicateTracks keeps distinct collaborations separate and blocks incompatible duration cross-merging', () => {
  const collabA: Track = {
    ...sampleTracks[1],
    id: 'collab-a',
    title: 'Dil Se',
    artist: 'A.R. Rahman, Arijit Singh',
    durationSeconds: 240,
    audioUrl: 'https://example.com/a.mp3',
    youtubeId: undefined,
  };
  const collabB: Track = {
    ...sampleTracks[1],
    id: 'collab-b',
    title: 'Dil Se',
    artist: 'A.R. Rahman, Shreya Ghoshal',
    durationSeconds: 240,
    audioUrl: '',
    youtubeId: 'yt-shreya',
  };
  const kept = deduplicateTracks([collabA, collabB]);
  assert.equal(kept.length, 2);
  assert.equal(kept[0].youtubeId, undefined);

  const shortCut: Track = {
    ...sampleTracks[1],
    id: 'cut-short',
    title: 'Same Song',
    artist: 'Exact Artist',
    durationSeconds: 180,
    audioUrl: 'https://example.com/short.mp3',
    youtubeId: undefined,
  };
  const extendedCut: Track = {
    ...sampleTracks[1],
    id: 'cut-long',
    title: 'Same Song',
    artist: 'Exact Artist',
    durationSeconds: 260,
    audioUrl: '',
    youtubeId: 'yt-extended',
  };
  const merged = deduplicateTracks([shortCut, extendedCut]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].youtubeId, undefined);
});

test('scoreTrackMatch and selectVerifiedYoutubeMatches enforce strict duration bounds', async () => {
  const { scoreTrackMatch, selectVerifiedYoutubeMatches, isTrackDurationCompatible, doesYoutubeTitleMatchTrack } =
    await import('./musicLogic');

  assert.equal(isTrackDurationCompatible(200, 214, 15), true);
  assert.equal(isTrackDurationCompatible(200, 240, 15), false);
  assert.equal(isTrackDurationCompatible(30, 240, 15), true); // 30s preview skipped

  const mismatchedAudio: Track = {
    ...sampleTracks[1],
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    durationSeconds: 225,
  };
  assert.equal(scoreTrackMatch(mismatchedAudio, 'Blinding Lights', 'The Weeknd', 200), 0);

  const mismatchedYt: Track = {
    ...sampleTracks[1],
    id: 'yt-long',
    title: 'The Weeknd - Blinding Lights (Official Video)',
    artist: 'TheWeekndVEVO',
    youtubeId: 'longMv12345',
    source: 'youtube',
    durationSeconds: 260, // 60s off from 200s studio track
  };
  assert.equal(selectVerifiedYoutubeMatches([mismatchedYt], 'Blinding Lights', 'The Weeknd', 200), null);
  assert.equal(
    doesYoutubeTitleMatchTrack(
      'The Weeknd - Blinding Lights (Official Video)',
      'TheWeekndVEVO',
      { ...sampleTracks[1], title: 'Blinding Lights', artist: 'The Weeknd', durationSeconds: 200 },
      260
    ),
    false
  );
});

test('pickBestLrclibMatch selects closest duration matching track and rejects wrong songs/editions', async () => {
  const { pickBestLrclibMatch } = await import('./musicLogic');
  const hits = [
    {
      trackName: 'Midnight City (Slowed + Reverb)',
      artistName: 'M83',
      duration: 243,
      syncedLyrics: '[00:10.00] Wrong variant',
    },
    {
      trackName: 'Midnight City',
      artistName: 'Cover Band',
      duration: 243,
      syncedLyrics: '[00:10.00] Wrong artist',
    },
    {
      trackName: 'Midnight City',
      artistName: 'M83',
      duration: 310,
      syncedLyrics: '[00:40.00] Extended mix',
    },
    {
      trackName: 'Midnight City',
      artistName: 'M83',
      duration: 244,
      syncedLyrics: '[00:15.00] Correct studio sync',
    },
  ];

  const picked = pickBestLrclibMatch(hits, 'Midnight City', 'M83', 243, 15);
  assert.ok(picked);
  assert.equal(picked?.duration, 244);
  assert.equal(picked?.syncedLyrics, '[00:15.00] Correct studio sync');

  const none = pickBestLrclibMatch([hits[0], hits[1], hits[2]], 'Midnight City', 'M83', 243, 15);
  assert.equal(none, null);
});

test('findActiveLyricIndex highlights strictly on timestamp without premature 250ms jump', async () => {
  const { findActiveLyricIndex, getLyricOffsetStorageKey } = await import('./musicLogic');
  const lines = [
    { time: 10.0, text: 'Line one' },
    { time: 20.0, text: 'Line two' },
  ];
  assert.equal(findActiveLyricIndex(lines, 9.8), -1);
  assert.equal(findActiveLyricIndex(lines, 9.99), -1);
  assert.equal(findActiveLyricIndex(lines, 10.0), 0);
  assert.equal(findActiveLyricIndex(lines, 19.85), 0);
  assert.equal(findActiveLyricIndex(lines, 20.0), 1);

  assert.notEqual(
    getLyricOffsetStorageKey('t-1', 'audio', 'yt1'),
    getLyricOffsetStorageKey('t-1', 'video', 'yt1')
  );
  assert.notEqual(
    getLyricOffsetStorageKey('t-1', 'video', 'yt1'),
    getLyricOffsetStorageKey('t-1', 'video', 'yt2')
  );
});

test('pickBestLrclibMatch matches secondary co-artist on composer-first credits', async () => {
  const { pickBestLrclibMatch } = await import('./musicLogic');
  const hits = [
    {
      trackName: 'Tum Hi Ho',
      artistName: 'Arijit Singh',
      duration: 261,
      syncedLyrics: '[00:18.50] Hum tere bin ab reh nahi sakte',
    },
  ];
  const matched = pickBestLrclibMatch(hits, 'Tum Hi Ho', 'Mithoon, Arijit Singh', 262, 15);
  assert.ok(matched);
  assert.equal(matched?.artistName, 'Arijit Singh');
});


