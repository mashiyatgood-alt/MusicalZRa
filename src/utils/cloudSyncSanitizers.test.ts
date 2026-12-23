import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudLibraryPayload,
  buildCloudProfilePayload,
  formatFirebaseAuthError,
  sanitizeHandleForCloud,
} from './cloudSyncSanitizers';
import type { ListeningEvent, Playlist, Track, User } from '../types';

function assertNoUndefinedDeep(value: unknown, trail = 'root'): void {
  assert.notEqual(value, undefined, `Found undefined at ${trail}`);
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `Found non-finite number at ${trail}`);
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertNoUndefinedDeep(item, `${trail}[${i}]`));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      assertNoUndefinedDeep(v, `${trail}.${k}`);
    }
  }
}

test('sanitizeHandleForCloud produces valid non-empty rule-compliant username', () => {
  assert.equal(sanitizeHandleForCloud('মাশিয়াথ!'), 'listener');
  assert.equal(sanitizeHandleForCloud('Alex_River.2026!@#'), 'Alex_River.2026');
  assert.match(sanitizeHandleForCloud('user+test@domain'), /^[a-zA-Z0-9_.-]+$/);
});

test('buildCloudProfilePayload enforces firestore.rules bounds and strips data URIs', () => {
  const user: User = {
    id: 'uid-1',
    username: 'invalid handle!!',
    displayName: '   ',
    email: 'a@b.com',
    avatarUrl: 'data:image/png;base64,AAAA',
    bio: 'x'.repeat(500),
    favoriteGenres: ['Lo-Fi', '', 'Rock'],
    favoriteCreators: ['Artcell'],
    isVerified: true,
  };

  const payload = buildCloudProfilePayload(user, 'bn', 'x', true, '/default-avatar.jpg');
  assertNoUndefinedDeep(payload);
  assert.equal(payload.displayName, 'Listener');
  assert.equal(payload.username, 'invalidhandle');
  assert.equal(payload.avatarUrl, '/default-avatar.jpg');
  assert.equal(payload.bio.length, 300);
  assert.deepEqual(payload.favoriteGenres, ['Lo-Fi', 'Rock']);
  assert.equal(payload.uiLang, 'bn');
  assert.equal(payload.siteLang, 'en');
  assert.equal(payload.isDataSaver, true);
});

test('buildCloudLibraryPayload strips undefined fields, data URIs, and local tracks', () => {
  const tracks: Track[] = [
    {
      id: 'local-1',
      title: 'Local MP3',
      artist: 'Me',
      album: 'Local',
      genre: 'Local',
      duration: '3:00',
      coverUrl: 'data:image/png;base64,123',
      audioUrl: 'blob:http://localhost/123',
      source: 'local',
      lyrics: 'long lyrics',
      hypeCount: NaN,
      likesCount: 5,
      year: 2026,
      isLiked: true,
    },
    {
      id: 'cloud-1',
      title: 'Rain on Ginza Glass',
      artist: 'Nori & Tape',
      album: 'Espresso',
      genre: 'Lo-Fi',
      duration: '2:58',
      coverUrl: 'https://example.com/c.jpg',
      audioUrl: 'https://example.com/a.mp3',
      source: 'itunes',
      lyrics: 'keep empty in cloud',
      hypeCount: 10,
      likesCount: 2,
      year: 2026,
      isLiked: true,
    },
  ];
  const playlists = [
    {
      id: 'pl-1',
      title: 'Night',
      description: undefined as unknown as string,
      coverUrl: 'data:image/jpeg;base64,BBB',
      creatorId: 'uid-1',
      creatorName: 'Alex',
      trackIds: ['cloud-1', ''],
      isPublic: true,
      likesCount: undefined as unknown as number,
    } as Playlist,
  ];
  const history = [
    {
      id: 'ev-1',
      trackId: 'cloud-1',
      title: 'Rain',
      artist: 'Nori',
      genre: undefined as unknown as string,
      coverUrl: 'blob:http://localhost/abc',
      durationSeconds: NaN,
      playedAt: 1700000000000,
    } as ListeningEvent,
  ];

  const lib = buildCloudLibraryPayload(tracks, playlists, history, ['artist-1', '']);
  assertNoUndefinedDeep(lib);
  assert.equal(lib.likedTracks.length, 1);
  assert.equal(lib.likedTracks[0].id, 'cloud-1');
  assert.equal(lib.likedTracks[0].lyrics, '');
  assert.equal(lib.playlists[0].coverUrl, '');
  assert.equal(lib.playlists[0].description, '');
  assert.deepEqual(lib.playlists[0].trackIds, ['cloud-1']);
  assert.equal(lib.listeningHistory[0].genre, 'Global');
  assert.equal(lib.listeningHistory[0].durationSeconds, 0);
  assert.deepEqual(lib.followedArtistIds, ['artist-1']);
});

test('formatFirebaseAuthError maps common auth error codes to actionable guidance', () => {
  const domainMsg = formatFirebaseAuthError({ code: 'auth/unauthorized-domain' }, 'ais-dev.run.app');
  assert.match(domainMsg, /ais-dev\.run\.app/);
  assert.match(formatFirebaseAuthError({ code: 'auth/popup-blocked' }), /blocked/i);
});
