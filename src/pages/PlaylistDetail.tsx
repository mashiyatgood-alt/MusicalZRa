import React, { useState } from 'react';
import { useMusic } from '../context/MusicContext';
import { Play, ArrowLeft, Trash2, Plus, Music, LayoutGrid } from 'lucide-react';
import { CoverArt } from '../components/CoverArt';
import { CollageReceiptModal } from '../components/CollageReceiptModal';

export const PlaylistDetail: React.FC = () => {
  const {
    selectedPlaylistDetail,
    playlists,
    tracks,
    recommendedTracks,
    recentlyPlayed,
    globalSearchResults,
    playTrack,
    deletePlaylist,
    removeTrackFromPlaylist,
    addTrackToPlaylist,
    setActiveTab,
    setSelectedPlaylistDetail,
    uiLang,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [showAddModal, setShowAddModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [collageOpen, setCollageOpen] = useState(false);

  if (!selectedPlaylistDetail) return null;

  const livePlaylist =
    playlists.find((p) => p.id === selectedPlaylistDetail.id) || selectedPlaylistDetail;

  const allKnownTracksMap = new Map<string, typeof tracks[number]>();
  for (const t of [...tracks, ...recommendedTracks, ...recentlyPlayed, ...globalSearchResults]) {
    if (!allKnownTracksMap.has(t.id)) allKnownTracksMap.set(t.id, t);
  }
  const allKnownTracks = Array.from(allKnownTracksMap.values());

  const playlistTracks = allKnownTracks.filter((t) => livePlaylist.trackIds.includes(t.id));
  const availableTracks = allKnownTracks.filter((t) => !livePlaylist.trackIds.includes(t.id));

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-36">
      <button
        type="button"
        onClick={() => {
          setSelectedPlaylistDetail(null);
          setActiveTab('library');
        }}
        className="inline-flex items-center gap-2 text-[#9E9EA9] hover:text-white transition-colors text-xs font-semibold cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Library</span>
      </button>

      {/* Playlist Header */}
      <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center gap-8">
        <div className="w-48 h-48 md:w-56 md:h-56 rounded-xl overflow-hidden shrink-0 border border-white/[0.1]">
          <CoverArt
            src={livePlaylist.coverUrl}
            alt={livePlaylist.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="flex-1 space-y-3 text-center md:text-left min-w-0">
          <div className="text-xs text-[#9E9EA9]">
            Playlist · {livePlaylist.creatorName} · {playlistTracks.length} tracks
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-white leading-tight">
            {livePlaylist.title}
          </h1>
          <p className="text-sm text-[#A8A8B3] leading-relaxed">{livePlaylist.description}</p>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
            {playlistTracks.length > 0 && (
              <button
                type="button"
                onClick={() => playTrack(playlistTracks[0], playlistTracks)}
                className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-6 py-2.5 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play All</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-white font-medium px-5 py-2.5 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Songs</span>
            </button>

            <button
              type="button"
              onClick={() => setCollageOpen(true)}
              className="bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-white font-medium px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer"
            >
              <LayoutGrid className="w-4 h-4 text-[#FF3358]" />
              <span>{isBn ? '২x২ কোলাজ পোস্টার' : '2x2 Collage Poster'}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="bg-white/[0.04] hover:bg-[#FF3358]/15 border border-white/[0.08] hover:border-[#FF3358]/40 text-[#C5C5CE] hover:text-[#FF6B84] font-medium px-4 py-2.5 rounded-xl flex items-center gap-2 text-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Playlist</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 bg-[#1A1216] border border-[#FF3358]/40 rounded-xl px-3 py-1.5">
                <span className="text-xs text-[#F5F4F0]">Delete entire playlist?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    deletePlaylist(livePlaylist.id);
                  }}
                  className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-3 py-1 rounded-lg text-xs cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-[#9E9EA9] hover:text-white px-2 py-1 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tracks List */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-white">Tracks</h2>

        {playlistTracks.length === 0 ? (
          <div className="bg-[#121217] border border-white/[0.07] rounded-2xl p-12 text-center">
            <Music className="w-10 h-10 text-[#5C5C66] mx-auto mb-3" />
            <h3 className="font-display font-bold text-base text-white">This playlist has no tracks yet</h3>
            <p className="text-xs text-[#9E9EA9] mt-1 mb-4">
              Add songs from your catalog or search global music and press +.
            </p>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-5 py-2 rounded-xl text-xs cursor-pointer"
            >
              Add Songs
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {playlistTracks.map((track, idx) => (
              <div
                key={track.id}
                className="bg-[#121217] hover:bg-[#181820] border border-white/[0.07] rounded-xl px-4 py-2.5 flex items-center justify-between gap-4 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => playTrack(track, playlistTracks)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="font-mono text-xs tabular-nums text-[#73737E] w-6 text-right shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <CoverArt
                    src={track.coverUrl}
                    alt={track.title}
                    className="w-10 h-10 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-white truncate">{track.title}</div>
                    <div className="text-xs text-[#9E9EA9] truncate">
                      {track.artist} · {track.album}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-xs tabular-nums text-[#73737E] hidden sm:inline">
                    {track.duration}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeTrackFromPlaylist(livePlaylist.id, track.id)}
                    aria-label={`Remove ${track.title} from playlist`}
                    className="p-2 rounded-lg text-[#73737E] hover:text-[#FF3358] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/85 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-songs-title"
        >
          <div className="w-full max-w-lg bg-[#121217] border border-white/[0.1] rounded-2xl p-6 shadow-2xl text-[#F5F4F0] max-h-[80vh] flex flex-col">
            <h3 id="add-songs-title" className="font-display text-lg font-bold mb-4">
              Add Songs to {livePlaylist.title}
            </h3>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {availableTracks.length === 0 ? (
                <p className="text-center text-xs text-[#73737E] py-8">
                  All catalog songs are already in this playlist. Search any global song to add more.
                </p>
              ) : (
                availableTracks.map((track) => (
                  <div
                    key={track.id}
                    className="bg-[#0A0A0D] p-3 rounded-xl border border-white/[0.07] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CoverArt src={track.coverUrl} alt={track.title} className="w-10 h-10 rounded-lg object-cover" />
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-white truncate">{track.title}</div>
                        <div className="text-[11px] text-[#9E9EA9] truncate">{track.artist}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addTrackToPlaylist(livePlaylist.id, track)}
                      className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-3 py-1.5 rounded-lg text-xs shrink-0 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-white/[0.08] flex justify-end">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold px-5 py-2 rounded-xl text-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <CollageReceiptModal
        isOpen={collageOpen}
        onClose={() => setCollageOpen(false)}
        mode="collage"
        title={livePlaylist.title}
        creatorName={livePlaylist.creatorName}
        tracks={playlistTracks}
        isBn={isBn}
      />
    </div>
  );
};
