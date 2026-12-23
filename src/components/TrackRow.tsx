import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Track } from '../types';
import { useMusic } from '../context/MusicContext';
import {
  Play,
  Pause,
  Heart,
  Flame,
  Youtube,
  Check,
  Download,
  CheckCircle2,
  Loader2,
  HardDriveDownload,
  Share2,
  MoreHorizontal,
  User,
  ListPlus,
  ListEnd,
  Users,
} from 'lucide-react';
import { CoverArt } from './CoverArt';
import { formatCompactCount } from '../utils/musicLogic';
import { EqualizerBars, SPRING_SNAPPY, STUDIO_EASE } from './MotionPrimitives';

interface TrackRowProps {
  track: Track;
  index: number;
  queueContext: Track[];
  showIndex?: boolean;
}

export const TrackRow: React.FC<TrackRowProps> = ({ track, index, queueContext, showIndex = true }) => {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlay,
    toggleLikeTrack,
    hypeTrack,
    playlists,
    addTrackToPlaylist,
    switchToVideoMode,
    setSelectedTrackDetail,
    setActiveTab,
    isTrackSavedOffline,
    downloadingTrackIds,
    downloadTrackForOffline,
    downloadTrackToDevice,
    removeOfflineTrack,
    openShareModal,
    navigateToArtist,
    playTrackNext,
    addTrackToQueue,
    jamRoom,
    addTrackToJamQueue,
  } = useMusic();

  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!showMoreMenu) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMoreMenu(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showMoreMenu]);

  const isCurrent = currentTrack?.id === track.id;
  const isSavedOffline = isTrackSavedOffline(track.id);
  const downloadProgress = downloadingTrackIds[track.id];
  const isDownloading = downloadProgress !== undefined;

  const handlePlayClick = () => {
    if (isCurrent) {
      togglePlay();
    } else {
      playTrack(track, queueContext);
    }
  };

  const handleAdd = (playlistId: string, playlistTitle: string) => {
    addTrackToPlaylist(playlistId, track);
    setAddedFeedback(playlistTitle);
    setShowMoreMenu(false);
    setTimeout(() => setAddedFeedback(null), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.03, 0.24), ease: STUDIO_EASE }}
      className={`group relative flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-4 py-2.5 rounded-xl transition-colors duration-150 ${
        isCurrent
          ? 'bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(255,51,88,0.28)]'
          : 'hover:bg-white/[0.045] border-b border-white/[0.045] last:border-b-0'
      }`}
    >
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
        {showIndex && (
          <div className="hidden sm:flex w-6 items-center justify-end shrink-0">
            {isCurrent ? (
              <EqualizerBars active={isPlaying} className="h-3.5" />
            ) : (
              <span className="font-mono text-xs tabular-nums text-[#6E6E7B] group-hover:text-[#B4B4C0] transition-colors">
                {String(index + 1).padStart(2, '0')}
              </span>
            )}
          </div>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          onClick={handlePlayClick}
          aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className="relative w-11 h-11 rounded-lg bg-[#1A1A23] overflow-hidden shrink-0 cursor-pointer shadow-sm"
        >
          <CoverArt
            src={track.coverUrl}
            alt={track.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div
            className={`absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center transition-opacity duration-150 ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause className="w-4 h-4 text-[#FF3358] fill-current" />
            ) : (
              <Play className="w-4 h-4 text-white fill-current ml-0.5" />
            )}
          </div>
        </motion.button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              setSelectedTrackDetail(track);
              setActiveTab('track-detail');
            }}
            data-no-translate="true"
            translate="no"
            className={`text-[13.5px] sm:text-sm font-semibold truncate block max-w-full text-left hover:underline cursor-pointer transition-colors ${
              isCurrent ? 'text-[#FF6B84]' : 'text-[#F5F4F0] group-hover:text-white'
            }`}
          >
            {track.title}
          </button>
          <div className="text-xs text-[#8E8E9B] truncate flex items-center gap-1.5 min-w-0 mt-0.5">
            <button
              type="button"
              onClick={() => navigateToArtist(track.artist, track.coverUrl, track.genre)}
              data-no-translate="true"
              translate="no"
              className="truncate hover:text-white hover:underline cursor-pointer text-left max-w-[160px] sm:max-w-none transition-colors"
            >
              {track.artist}
            </button>
            <span aria-hidden="true" className="hidden sm:inline shrink-0 text-[#5C5C68]">·</span>
            <span data-no-translate="true" translate="no" className="truncate hidden sm:inline">
              {track.album}
            </span>
            <span aria-hidden="true" className="hidden lg:inline shrink-0 text-[#5C5C68]">·</span>
            <span className="hidden lg:inline text-[#737382] shrink-0">
              {track.isCreatorUpload && track.uploadedByUsername
                ? `by @${track.uploadedByUsername}`
                : 'Audio + Video'}
            </span>
            {track.isPromoted && (
              <span className="text-[11px] font-semibold text-[#FF6B84] shrink-0">
                · Promoted
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 sm:gap-1 shrink-0">
        {addedFeedback && (
          <span className="text-[11px] text-[#34D399] font-medium hidden md:inline-flex items-center gap-1 mr-1">
            <Check className="w-3 h-3" /> Added
          </span>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={() => switchToVideoMode(track)}
          aria-label={`Watch video for ${track.title}`}
          title="Watch video"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-white/[0.045] hover:bg-white/[0.11] text-xs font-medium text-[#C5C5CE] hover:text-white transition-colors cursor-pointer min-h-[36px] min-w-[36px] justify-center"
        >
          <Youtube className="w-3.5 h-3.5 text-[#FF3358]" />
          <span className="hidden lg:inline">Video</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => hypeTrack(track)}
          aria-label={`Hype ${track.title}`}
          title="Boost track hype"
          className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/[0.04] hover:bg-white/[0.1] text-xs font-medium text-[#E5E4DF] tabular-nums transition-colors cursor-pointer min-h-[36px]"
        >
          <Flame className="w-3.5 h-3.5 text-[#FF3358]" />
          <span data-no-translate="true" translate="no">{formatCompactCount(track.hypeCount)}</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.82 }}
          onClick={() => toggleLikeTrack(track)}
          aria-label={track.isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
          className={`p-2 rounded-full transition-colors cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center ${
            track.isLiked
              ? 'text-[#FF3358]'
              : 'text-[#8E8E9B] hover:text-white hover:bg-white/[0.06]'
          }`}
        >
          <Heart className={`w-4 h-4 ${track.isLiked ? 'fill-current' : ''}`} />
        </motion.button>

        {isDownloading ? (
          <span
            title={`Downloading offline (${downloadProgress}%)`}
            className="hidden sm:inline-flex items-center justify-center min-w-[36px] min-h-[36px]"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#FF3358]" />
          </span>
        ) : isSavedOffline ? (
          <span
            title="Saved offline in app"
            className="hidden sm:inline-flex items-center justify-center text-[#34D399] min-w-[28px] min-h-[36px]"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
          </span>
        ) : null}

        {/* Unified More Actions Menu (Desktop & Mobile) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowMoreMenu((s) => !s)}
            aria-label={`More actions for ${track.title}`}
            aria-expanded={showMoreMenu}
            title="More options"
            className="p-2 rounded-full text-[#9E9EA9] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {showMoreMenu && (
            <div
              className="fixed inset-0 z-20"
              onClick={() => setShowMoreMenu(false)}
              aria-hidden="true"
            />
          )}
          <AnimatePresence>
            {showMoreMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  className="absolute right-0 top-10 w-60 zn-glass border border-white/[0.12] rounded-2xl shadow-2xl p-2 z-30 space-y-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      playTrackNext(track);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#F5F4F0] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <ListEnd className="w-3.5 h-3.5 text-[#FF3358]" />
                    <span>Play Next</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      addTrackToQueue(track);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#F5F4F0] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <ListPlus className="w-3.5 h-3.5 text-[#9E9EA9]" />
                    <span>Add to Queue</span>
                  </button>
                  {jamRoom && (
                    <button
                      type="button"
                      onClick={() => {
                        addTrackToJamQueue(track);
                        setShowMoreMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#FF8599] hover:bg-white/[0.08] cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-[#FF3358]" />
                      <span>Queue in Jam Party</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      hypeTrack(track);
                      setShowMoreMenu(false);
                    }}
                    className="md:hidden w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs text-[#F5F4F0] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Flame className="w-3.5 h-3.5 text-[#FF3358]" /> Hype Track
                    </span>
                    <span className="font-mono text-[#9E9EA9] tabular-nums">{formatCompactCount(track.hypeCount)}</span>
                  </button>
                  <div className="my-1 border-t border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => {
                      isSavedOffline ? removeOfflineTrack(track.id) : downloadTrackForOffline(track);
                      setShowMoreMenu(false);
                    }}
                    disabled={isDownloading}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#F5F4F0] hover:bg-white/[0.08] cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>{isSavedOffline ? 'Remove Offline Copy' : 'Save Offline in App'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadTrackToDevice(track);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#F5F4F0] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <HardDriveDownload className="w-3.5 h-3.5 text-[#FF3358]" />
                    <span>Save MP3 to Device</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openShareModal(track);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#F5F4F0] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#9E9EA9]" />
                    <span>Share Song &amp; Poster</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigateToArtist(track.artist, track.coverUrl, track.genre);
                      setShowMoreMenu(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#F5F4F0] hover:bg-white/[0.08] cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-[#9E9EA9]" />
                    <span>View Artist Profile</span>
                  </button>
                  <div className="pt-1 border-t border-white/[0.08]">
                    <div className="px-3 py-1 text-[10px] font-semibold text-[#73737E]">Add to Playlist</div>
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => handleAdd(pl.id, pl.title)}
                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-[#D4D4DC] hover:bg-white/[0.08] truncate cursor-pointer"
                      >
                        + {pl.title}
                      </button>
                    ))}
                  </div>
                </motion.div>
            )}
          </AnimatePresence>
        </div>

        <span
          data-no-translate="true"
          translate="no"
          className="font-mono text-xs tabular-nums text-[#7A7A86] w-10 text-right hidden sm:inline"
        >
          {track.duration}
        </span>
      </div>
    </motion.div>
  );
};
