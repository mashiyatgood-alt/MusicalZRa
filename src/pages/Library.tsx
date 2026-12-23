import React, { useMemo, useRef, useState } from 'react';
import { useMusic } from '../context/MusicContext';
import { Heart, ListMusic, Plus, Clock, HardDrive, Trash2, Play, Pause, Upload, Search, LayoutGrid, FileAudio } from 'lucide-react';
import { CoverArt } from '../components/CoverArt';
import { TrackRow } from '../components/TrackRow';
import { PromoBanner } from '../components/PromoBanner';
import { CollageReceiptModal } from '../components/CollageReceiptModal';
import { formatBytes, calculateStoragePercent, filterAndSortLibraryTracks, LibrarySortMode } from '../utils/musicLogic';
import { Track } from '../types';

export const Library: React.FC = () => {
  const {
    tracks,
    recentlyPlayed,
    playlists,
    createPlaylist,
    deletePlaylist,
    setSelectedPlaylistDetail,
    setActiveTab,
    offlineRecords,
    offlineStorageSummary,
    removeOfflineTrack,
    clearOfflineVault,
    playTrack,
    togglePlay,
    currentTrack,
    isPlaying,
    localTracks,
    addLocalAudioFiles,
    removeLocalTrack,
    recommendedTracks,
    globalSearchResults,
    user,
    uiLang,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmDeletePlaylistId, setConfirmDeletePlaylistId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [libQuery, setLibQuery] = useState('');
  const [libGenre, setLibGenre] = useState('All');
  const [libSort, setLibSort] = useState<LibrarySortMode>('recent');
  const [isDraggingAudio, setIsDraggingAudio] = useState(false);
  const [collageModal, setCollageModal] = useState<{
    title: string;
    creatorName: string;
    tracks: Track[];
  } | null>(null);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);

  const likedTracks = tracks.filter((t) => t.isLiked);
  const offlineTracksQueue = offlineRecords.map((r) => r.track);
  const storagePercent = calculateStoragePercent(
    offlineStorageSummary.trackBytes,
    offlineStorageSummary.quotaBytes
  );

  const availableGenres = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const t of [...likedTracks, ...localTracks]) {
      if (t.genre) set.add(t.genre);
    }
    return Array.from(set).slice(0, 10);
  }, [likedTracks, localTracks]);

  const filteredLikedTracks = useMemo(
    () => filterAndSortLibraryTracks(likedTracks, libQuery, libGenre, libSort),
    [likedTracks, libQuery, libGenre, libSort]
  );

  const filteredLocalTracks = useMemo(
    () => filterAndSortLibraryTracks(localTracks, libQuery, libGenre, libSort),
    [localTracks, libQuery, libGenre, libSort]
  );

  const allKnownTracksMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of [...tracks, ...localTracks, ...recommendedTracks, ...recentlyPlayed, ...globalSearchResults]) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return map;
  }, [tracks, localTracks, recommendedTracks, recentlyPlayed, globalSearchResults]);

  const handleLocalFilesSelected = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    await addLocalAudioFiles(files);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createPlaylist(title, description, coverUrl);
    setTitle('');
    setDescription('');
    setCoverUrl('');
    setShowCreateModal(false);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-36">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F4F0]">Your Library</h1>
          <p className="text-xs md:text-sm text-[#9E9EA9] mt-1">
            Offline downloads, device storage manager, playlists, and liked recordings
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Playlist</span>
        </button>
      </div>

      <PromoBanner />

      {/* Local Audio Files Upload & Player */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingAudio(true);
        }}
        onDragLeave={() => setIsDraggingAudio(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingAudio(false);
          if (e.dataTransfer?.files) {
            void handleLocalFilesSelected(e.dataTransfer.files);
          }
        }}
        className={`bg-[#121217] border rounded-2xl p-5 md:p-6 space-y-4 transition-colors ${
          isDraggingAudio ? 'border-[#FF3358] bg-[#FF3358]/5' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/30 flex items-center justify-center text-[#FF3358] shrink-0">
              <FileAudio className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#F5F4F0]">
                {isBn ? `নিজের অডিও ফাইল চালান (${localTracks.length})` : `Local Audio Files (${localTracks.length})`}
              </h2>
              <p className="text-xs text-[#9E9EA9]">
                {isBn
                  ? 'আপনার ফোন বা পিসির MP3, WAV, M4A, OGG গান যোগ করে EQ, Reverb ও ভিজ্যুয়ালাইজার দিয়ে শুনুন'
                  : 'Drop or pick MP3, WAV, M4A, or OGG files from your device—plays through ZUNELORA EQ & Slowed+Reverb'}
              </p>
            </div>
          </div>

          <input
            ref={localFileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
            multiple
            className="hidden"
            aria-label="Upload local audio files"
            onChange={(e) => {
              void handleLocalFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => localFileInputRef.current?.click()}
            className="px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.1] text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>{isBn ? 'অডিও ফাইল যোগ করুন' : 'Upload MP3 / WAV / M4A'}</span>
          </button>
        </div>

        {localTracks.length > 0 && (
          <div className="space-y-2">
            {filteredLocalTracks.map((lt, idx) => (
              <div key={lt.id} className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <TrackRow track={lt} index={idx} queueContext={filteredLocalTracks} />
                </div>
                <button
                  type="button"
                  onClick={() => removeLocalTrack(lt.id)}
                  aria-label={`Remove local track ${lt.title}`}
                  className="p-2.5 rounded-xl bg-[#0A0A0D]/70 hover:bg-[#FF3358]/15 border border-white/[0.06] text-[#9E9EA9] hover:text-[#FF3358] transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Offline Vault & Device Storage Manager */}
      <section className="bg-[#121217] border border-white/[0.08] rounded-2xl p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/30 flex items-center justify-center text-[#FF3358] shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#F5F4F0]">
                Offline Downloads ({offlineRecords.length})
              </h2>
              <p className="text-xs text-[#9E9EA9]">
                Saved inside your device&apos;s app storage for offline playback ·{' '}
                <span className="font-mono text-[#D4D4DC] tabular-nums">
                  {formatBytes(offlineStorageSummary.trackBytes)}
                </span>{' '}
                used
                {offlineStorageSummary.quotaBytes
                  ? ` of ${formatBytes(offlineStorageSummary.quotaBytes)} available`
                  : ''}
              </p>
            </div>
          </div>

          {offlineRecords.length > 0 && (
            <button
              type="button"
              onClick={clearOfflineVault}
              className="px-3.5 py-2 rounded-xl bg-white/[0.05] hover:bg-[#FF3358]/20 border border-white/[0.08] text-xs font-semibold text-[#C5C5CE] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>Clear All Storage</span>
            </button>
          )}
        </div>

        {/* Storage Usage Progress Bar */}
        <div className="space-y-1.5">
          <div className="w-full h-2 rounded-full bg-white/[0.07] overflow-hidden">
            <div
              className="h-full bg-[#FF3358] transition-all duration-300"
              style={{
                width: `${
                  offlineRecords.length > 0 ? Math.max(2, storagePercent) : 0
                }%`,
              }}
            />
          </div>
          <p className="text-[11px] text-[#73737E]">
            Downloads stay locally on your device inside ZUNELORA. Delete any track below anytime to free up storage.
          </p>
        </div>

        {offlineRecords.length === 0 ? (
          <div className="bg-[#0A0A0D]/70 border border-white/[0.06] rounded-xl p-6 text-center">
            <p className="text-xs text-[#9E9EA9]">
              No offline songs downloaded yet. Tap the download icon on any song to store it locally for offline playback.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {offlineRecords.map((rec, idx) => {
              const isCurrent = currentTrack?.id === rec.track.id;
              return (
                <div
                  key={rec.id}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-colors ${
                    isCurrent
                      ? 'bg-white/[0.08] border-white/[0.15]'
                      : 'bg-[#0A0A0D]/70 hover:bg-[#171720] border-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-6 text-right font-mono text-xs tabular-nums text-[#73737E] shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        isCurrent ? togglePlay() : playTrack(rec.track, offlineTracksQueue)
                      }
                      aria-label={
                        isCurrent && isPlaying
                          ? `Pause ${rec.track.title}`
                          : `Play offline ${rec.track.title}`
                      }
                      className="relative w-11 h-11 rounded-lg bg-[#1C1C24] overflow-hidden shrink-0 cursor-pointer"
                    >
                      <CoverArt
                        src={rec.track.coverUrl}
                        alt={rec.track.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                        {isCurrent && isPlaying ? (
                          <Pause className="w-4 h-4 text-[#FF3358] fill-current" />
                        ) : (
                          <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                        )}
                      </div>
                    </button>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-semibold truncate ${
                          isCurrent ? 'text-[#FF3358]' : 'text-[#F5F4F0]'
                        }`}
                      >
                        {rec.track.title}
                      </div>
                      <div className="text-xs text-[#9E9EA9] flex items-center gap-1.5 min-w-0">
                        <span className="truncate min-w-0">{rec.track.artist}</span>
                        <span aria-hidden="true" className="shrink-0">·</span>
                        <span className="font-mono tabular-nums text-[#10B981] shrink-0">
                          {formatBytes(rec.sizeBytes)}
                        </span>
                        <span aria-hidden="true" className="hidden sm:inline shrink-0">·</span>
                        <span className="hidden sm:inline shrink-0">Offline Ready</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs tabular-nums text-[#73737E] hidden sm:inline">
                      {rec.track.duration}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeOfflineTrack(rec.id)}
                      aria-label={`Delete ${rec.track.title} from offline storage`}
                      title="Delete download to free storage"
                      className="p-2 rounded-lg text-[#9E9EA9] hover:text-[#FF3358] hover:bg-[#FF3358]/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Playlists */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-[#FF3358]" />
          <h2 className="font-display text-lg font-bold text-[#F5F4F0]">
            Playlists ({playlists.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {playlists.map((pl) => {
            const isConfirming = confirmDeletePlaylistId === pl.id;
            return (
              <div
                key={pl.id}
                className="group bg-[#121217] hover:bg-[#191921] border border-white/[0.07] rounded-2xl p-4 transition-colors flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistDetail(pl);
                    setActiveTab('playlist');
                  }}
                  className="text-left flex-1 flex flex-col cursor-pointer"
                >
                  <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden mb-3">
                    <CoverArt
                      src={pl.coverUrl}
                      alt={pl.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <h3 className="font-display font-bold text-base text-[#F5F4F0] group-hover:text-[#FF3358] transition-colors">
                    {pl.title}
                  </h3>
                  <p className="text-xs text-[#9E9EA9] mt-1 line-clamp-2">{pl.description}</p>
                </button>
                <div className="mt-3 pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2 text-xs text-[#73737E] tabular-nums w-full">
                  <span className="truncate">
                    {pl.trackIds.length} tracks · {pl.creatorName}
                  </span>
                    <button
                      type="button"
                      onClick={() => {
                        const plTracks = pl.trackIds
                          .map((tid) => allKnownTracksMap.get(tid))
                          .filter((t): t is Track => Boolean(t));
                        setCollageModal({
                          title: pl.title,
                          creatorName: pl.creatorName || user?.displayName || 'ZUNELORA',
                          tracks: plTracks.length > 0 ? plTracks : likedTracks,
                        });
                      }}
                      aria-label={`Share 2x2 collage poster for ${pl.title}`}
                      title={isBn ? '২x২ কভার কোলাজ পোস্টার' : '2x2 Collage Poster'}
                      className="p-1.5 rounded-lg text-[#9E9EA9] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0 cursor-pointer ml-auto"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                  {!isConfirming ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlaylistId(pl.id)}
                      aria-label={`Delete playlist ${pl.title}`}
                      className="p-1.5 rounded-lg text-[#73737E] hover:text-[#FF3358] hover:bg-[#FF3358]/10 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeletePlaylistId(null);
                          deletePlaylist(pl.id);
                        }}
                        className="px-2 py-1 rounded-md bg-[#FF3358] text-white font-semibold text-[11px] cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePlaylistId(null)}
                        className="px-2 py-1 rounded-md text-[#9E9EA9] hover:text-white text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Liked Songs with Search, Genre Filter, Sort & 2x2 Collage Poster */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-[#FF3358] fill-current" />
            <h2 className="font-display text-lg font-bold text-[#F5F4F0]">
              Liked Songs ({filteredLikedTracks.length}
              {filteredLikedTracks.length !== likedTracks.length ? ` / ${likedTracks.length}` : ''})
            </h2>
          </div>

          {likedTracks.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setCollageModal({
                  title: isBn ? 'আমার প্রিয় গানের সংগ্রহ' : 'My Liked Favorites',
                  creatorName: user?.displayName || 'Listener',
                  tracks: filteredLikedTracks,
                })
              }
              className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? '২x২ কোলাজ পোস্টার' : '2x2 Collage Poster'}</span>
            </button>
          )}
        </div>

        {(likedTracks.length > 0 || localTracks.length > 0) && (
          <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#73737E]" />
                <input
                  type="search"
                  value={libQuery}
                  onChange={(e) => setLibQuery(e.target.value)}
                  aria-label="Filter library songs"
                  placeholder={isBn ? 'লাইব্রেরির গান, শিল্পী বা অ্যালবাম খুঁজুন...' : 'Filter liked or local tracks by title, artist, album...'}
                  className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                />
              </div>
              <select
                aria-label="Sort library tracks"
                value={libSort}
                onChange={(e) => setLibSort(e.target.value as LibrarySortMode)}
                className="bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs font-medium text-white focus:outline-none focus:border-[#FF3358] cursor-pointer"
              >
                <option value="recent">{isBn ? 'সর্বশেষ যোগ করা' : 'Sort: Recent'}</option>
                <option value="title">{isBn ? 'শিরোনাম (A–Z)' : 'Sort: Title (A–Z)'}</option>
                <option value="artist">{isBn ? 'শিল্পী অনুযায়ী' : 'Sort: Artist'}</option>
                <option value="hype">{isBn ? 'সবচেয়ে জনপ্রিয়' : 'Sort: Most Hyped'}</option>
              </select>
            </div>

            {availableGenres.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {availableGenres.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setLibGenre(genre)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                      libGenre === genre
                        ? 'bg-[#FF3358] border-[#FF3358] text-white'
                        : 'bg-[#0A0A0D] border-white/[0.08] text-[#9E9EA9] hover:text-white'
                    }`}
                  >
                    {genre}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {likedTracks.length === 0 ? (
          <div className="bg-[#121217] border border-white/[0.07] rounded-2xl p-8 text-center">
            <p className="text-xs text-[#9E9EA9]">
              No liked songs yet. Tap the heart icon on any track to keep it here.
            </p>
          </div>
        ) : filteredLikedTracks.length === 0 ? (
          <div className="bg-[#121217] border border-white/[0.07] rounded-2xl p-6 text-center">
            <p className="text-xs text-[#9E9EA9]">
              {isBn ? 'এই ফিল্টারে কোনো গান মেলেনি।' : 'No liked songs matched that filter.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredLikedTracks.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} queueContext={filteredLikedTracks} />
            ))}
          </div>
        )}
      </section>

      {/* Recently Played History */}
      {recentlyPlayed.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#9E9EA9]" />
            <h2 className="font-display text-lg font-bold text-[#F5F4F0]">
              Recently Played ({recentlyPlayed.length})
            </h2>
          </div>
          <div className="space-y-2">
            {recentlyPlayed.map((track, idx) => (
              <TrackRow key={`recent-${track.id}`} track={track} index={idx} queueContext={recentlyPlayed} />
            ))}
          </div>
        </section>
      )}

      {/* Create Playlist Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/85 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-pl-title"
        >
          <div className="w-full max-w-md bg-[#121217] border border-white/[0.1] rounded-2xl p-6 shadow-2xl text-[#F5F4F0]">
            <h3 id="create-pl-title" className="font-display text-xl font-bold mb-4">
              Create New Playlist
            </h3>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label htmlFor="pl-title-input" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                  Playlist title
                </label>
                <input
                  id="pl-title-input"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Midnight Drive"
                  className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                />
              </div>
              <div>
                <label htmlFor="pl-desc-input" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                  Description
                </label>
                <textarea
                  id="pl-desc-input"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Late night rhythms and vocals..."
                  className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                />
              </div>
              <div>
                <label htmlFor="pl-cover-input" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                  Cover image URL (optional)
                </label>
                <input
                  id="pl-cover-input"
                  type="url"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#5C5C66] focus:outline-none focus:border-[#FF3358]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-[#9E9EA9] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-5 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Create Playlist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {collageModal && (
        <CollageReceiptModal
          isOpen={Boolean(collageModal)}
          onClose={() => setCollageModal(null)}
          mode="collage"
          title={collageModal.title}
          creatorName={collageModal.creatorName}
          tracks={collageModal.tracks}
          isBn={isBn}
        />
      )}
    </div>
  );
};
