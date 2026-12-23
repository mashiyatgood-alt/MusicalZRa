import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Loader2,
  Megaphone,
  Music,
  Pencil,
  Search,
  Star,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { useMusic } from '../../context/MusicContext';
import type { CreatorTrack, CreatorTrackStatus } from '../../types';
import {
  CREATOR_GENRES,
  DEFAULT_STUDIO_COVER,
  sanitizeSafeUrl,
} from '../../utils/studioLogic';
import {
  filterCreatorTracksForAdmin,
  formatRelativeTime,
} from '../../utils/adminLogic';
import { CoverArt } from '../CoverArt';

interface AdminModerationViewProps {
  mode: 'moderation' | 'catalog' | 'upload';
  onPromoteTrack: (prefill: { trackId: string; title: string; coverUrl: string }) => void;
}

const STATUS_META: Record<CreatorTrackStatus, { label: string; colorClass: string }> = {
  pending: { label: 'Pending Review', colorClass: 'text-[#FBBF24]' },
  changes_requested: { label: 'Changes Requested', colorClass: 'text-[#7DD3FC]' },
  approved: { label: 'Live', colorClass: 'text-[#34D399]' },
  rejected: { label: 'Rejected', colorClass: 'text-[#FF8FA3]' },
};

export const AdminModerationView: React.FC<AdminModerationViewProps> = ({
  mode,
  onPromoteTrack,
}) => {
  const {
    fbUser,
    adminAllTracks,
    uploadMediaFile,
    submitCreatorTrack,
    reviewCreatorTrack,
    updateCreatorTrackMetadata,
    bulkReviewCreatorTracks,
    deleteCreatorTrack,
  } = useStudio();
  const { showToast } = useMusic();

  // Filter & selection state
  const [statusFilter, setStatusFilter] = useState<'all' | CreatorTrackStatus>(
    mode === 'moderation' ? 'pending' : 'approved'
  );
  const [mediaFilter, setMediaFilter] = useState<'all' | 'audio' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkNote, setBulkNote] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Sync default filter when mode flips between Moderation and Catalog
  React.useEffect(() => {
    setSelectedIds([]);
    if (mode === 'moderation') setStatusFilter('pending');
    if (mode === 'catalog') setStatusFilter('approved');
  }, [mode]);

  // Inline Metadata Editor modal
  const [editingTrack, setEditingTrack] = useState<CreatorTrack | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editAlbum, setEditAlbum] = useState('');
  const [editGenre, setEditGenre] = useState<string>(CREATOR_GENRES[0]);
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editLyrics, setEditLyrics] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Admin direct upload state
  const [upMediaType, setUpMediaType] = useState<'audio' | 'video'>('audio');
  const [upTitle, setUpTitle] = useState('');
  const [upArtist, setUpArtist] = useState('');
  const [upAlbum, setUpAlbum] = useState('');
  const [upGenre, setUpGenre] = useState<string>(CREATOR_GENRES[0]);
  const [upAudioUrl, setUpAudioUrl] = useState('');
  const [upVideoUrl, setUpVideoUrl] = useState('');
  const [upYoutube, setUpYoutube] = useState('');
  const [upCoverUrl, setUpCoverUrl] = useState('');
  const [upLyrics, setUpLyrics] = useState('');
  const [upPublishNow, setUpPublishNow] = useState(true);
  const [uploadingField, setUploadingField] = useState<'audio' | 'video' | 'cover' | null>(null);
  const [upSubmitting, setUpSubmitting] = useState(false);
  const [upError, setUpError] = useState<string | null>(null);
  const [upSuccess, setUpSuccess] = useState<string | null>(null);

  const filteredTracks = useMemo(
    () =>
      filterCreatorTracksForAdmin(adminAllTracks, {
        status: statusFilter,
        mediaType: mediaFilter,
        query: searchQuery,
      }),
    [adminAllTracks, statusFilter, mediaFilter, searchQuery]
  );

  const counts = useMemo(
    () => ({
      all: adminAllTracks.length,
      pending: adminAllTracks.filter((t) => t.status === 'pending').length,
      changes_requested: adminAllTracks.filter((t) => t.status === 'changes_requested').length,
      approved: adminAllTracks.filter((t) => t.status === 'approved').length,
      rejected: adminAllTracks.filter((t) => t.status === 'rejected').length,
    }),
    [adminAllTracks]
  );

  const openEditor = (t: CreatorTrack) => {
    setEditingTrack(t);
    setEditTitle(t.title);
    setEditArtist(t.artist);
    setEditAlbum(t.album);
    setEditGenre(t.genre);
    setEditCoverUrl(t.coverUrl);
    setEditLyrics(t.lyrics);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrack) return;
    setSavingEdit(true);
    const res = await updateCreatorTrackMetadata(editingTrack.id, {
      title: editTitle,
      artist: editArtist,
      album: editAlbum,
      genre: editGenre,
      coverUrl: editCoverUrl,
      lyrics: editLyrics,
    });
    setSavingEdit(false);
    if (!res.ok) {
      showToast(res.error || 'Failed to save track metadata');
      return;
    }
    showToast(`Saved changes to "${editTitle}"`);
    setEditingTrack(null);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (selectedIds.length === filteredTracks.length && filteredTracks.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTracks.map((t) => t.id));
    }
  };

  const handleBulkAction = async (status: CreatorTrackStatus) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    const res = await bulkReviewCreatorTracks(selectedIds, status, bulkNote);
    setBulkBusy(false);
    if (!res.ok) {
      showToast(res.error || 'Bulk action failed');
      return;
    }
    showToast(`Updated ${res.updated} track(s) to ${status}`);
    setSelectedIds([]);
    setBulkNote('');
  };

  const handleAdminFileUpload = async (file: File | undefined, field: 'audio' | 'video' | 'cover') => {
    if (!file) return;
    setUpError(null);
    setUploadingField(field);
    const res = await uploadMediaFile(file);
    setUploadingField(null);
    if (!res.ok || !res.url) {
      setUpError(res.error || 'Upload failed.');
      return;
    }
    if (field === 'audio') setUpAudioUrl(res.url);
    else if (field === 'video') setUpVideoUrl(res.url);
    else setUpCoverUrl(res.url);
    showToast('Media file uploaded');
  };

  const handleAdminDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpError(null);
    setUpSuccess(null);
    if (!fbUser) return;
    setUpSubmitting(true);
    const res = await submitCreatorTrack(
      {
        title: upTitle,
        artist: upArtist,
        album: upAlbum,
        genre: upGenre,
        mediaType: upMediaType,
        audioUrl: upMediaType === 'audio' ? upAudioUrl : '',
        videoUrl: upMediaType === 'video' ? upVideoUrl : '',
        youtubeUrlOrId: upYoutube,
        coverUrl: upCoverUrl,
        lyrics: upLyrics,
        copyrightConfirmed: true,
      },
      {
        displayName: fbUser.displayName || 'ZUNELORA Official',
        username: 'zunelora_admin',
        avatarUrl: fbUser.photoURL || '',
      },
      { publishDirectly: upPublishNow }
    );
    setUpSubmitting(false);
    if (!res.ok) {
      setUpError(res.error || 'Failed to publish release.');
      return;
    }
    setUpSuccess(
      upPublishNow
        ? 'Release published live to the listener catalog.'
        : 'Release saved into the Pending Review queue.'
    );
    setUpTitle('');
    setUpArtist('');
    setUpAlbum('');
    setUpAudioUrl('');
    setUpVideoUrl('');
    setUpYoutube('');
    setUpCoverUrl('');
    setUpLyrics('');
    showToast(upPublishNow ? 'Published live' : 'Added to queue');
  };

  if (mode === 'upload') {
    return (
      <form
        onSubmit={handleAdminDirectSubmit}
        className="max-w-3xl bg-[#0F0F14] border border-white/[0.08] rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Direct Official Release Upload</h2>
          <p className="text-xs text-[#9E9EA9] mt-1">
            Upload audio or video directly to the platform catalog without using the consumer player.
          </p>
        </div>

        {upError && (
          <div role="alert" className="p-3 rounded-lg bg-[#FF3358]/12 border border-[#FF3358]/35 text-xs text-[#FF8FA3]">
            {upError}
          </div>
        )}
        {upSuccess && (
          <div role="status" className="p-3 rounded-lg bg-[#10B981]/12 border border-[#10B981]/35 text-xs text-[#34D399]">
            {upSuccess}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setUpMediaType('audio')}
            className={`py-2.5 px-4 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
              upMediaType === 'audio'
                ? 'bg-[#FF3358] border-[#FF3358] text-white'
                : 'bg-[#09090D] border-white/[0.1] text-[#A8A8B3] hover:text-white'
            }`}
          >
            <Music className="w-4 h-4" />
            <span>Audio Track</span>
          </button>
          <button
            type="button"
            onClick={() => setUpMediaType('video')}
            className={`py-2.5 px-4 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
              upMediaType === 'video'
                ? 'bg-[#FF3358] border-[#FF3358] text-white'
                : 'bg-[#09090D] border-white/[0.1] text-[#A8A8B3] hover:text-white'
            }`}
          >
            <Film className="w-4 h-4" />
            <span>Video Release</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="adm-up-title" className="block text-xs text-[#C5C5CE] mb-1">Title *</label>
            <input
              id="adm-up-title"
              required
              value={upTitle}
              onChange={(e) => setUpTitle(e.target.value)}
              placeholder="Track title"
              className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>
          <div>
            <label htmlFor="adm-up-artist" className="block text-xs text-[#C5C5CE] mb-1">Artist *</label>
            <input
              id="adm-up-artist"
              required
              value={upArtist}
              onChange={(e) => setUpArtist(e.target.value)}
              placeholder="Artist name"
              className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>
          <div>
            <label htmlFor="adm-up-album" className="block text-xs text-[#C5C5CE] mb-1">Album / Single</label>
            <input
              id="adm-up-album"
              value={upAlbum}
              onChange={(e) => setUpAlbum(e.target.value)}
              placeholder="Original Release"
              className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>
          <div>
            <label htmlFor="adm-up-genre" className="block text-xs text-[#C5C5CE] mb-1">Genre *</label>
            <select
              id="adm-up-genre"
              value={upGenre}
              onChange={(e) => setUpGenre(e.target.value)}
              className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            >
              {CREATOR_GENRES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="adm-up-media" className="text-xs font-medium text-[#C5C5CE]">
              {upMediaType === 'audio' ? 'Audio File / Direct URL' : 'Video File / Direct URL'}
            </label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer">
              {uploadingField === upMediaType ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-[#FF3358]" />}
              <span>Upload file</span>
              <input
                type="file"
                accept={upMediaType === 'audio' ? 'audio/mpeg,audio/mp4,audio/wav,audio/ogg' : 'video/mp4,video/webm'}
                onChange={(e) => void handleAdminFileUpload(e.target.files?.[0], upMediaType)}
                className="hidden"
              />
            </label>
          </div>
          <input
            id="adm-up-media"
            value={upMediaType === 'audio' ? upAudioUrl : upVideoUrl}
            onChange={(e) => (upMediaType === 'audio' ? setUpAudioUrl(e.target.value) : setUpVideoUrl(e.target.value))}
            placeholder={upMediaType === 'audio' ? 'https://.../track.mp3' : 'https://.../video.mp4'}
            className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
          <input
            aria-label="YouTube link or video ID"
            value={upYoutube}
            onChange={(e) => setUpYoutube(e.target.value)}
            placeholder="Or paste YouTube URL / Video ID"
            className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="adm-up-cover" className="text-xs font-medium text-[#C5C5CE]">Cover Artwork (optional)</label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white cursor-pointer">
              {uploadingField === 'cover' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-[#FF3358]" />}
              <span>Upload cover</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleAdminFileUpload(e.target.files?.[0], 'cover')}
                className="hidden"
              />
            </label>
          </div>
          <input
            id="adm-up-cover"
            value={upCoverUrl}
            onChange={(e) => setUpCoverUrl(e.target.value)}
            placeholder="https://.../cover.jpg"
            className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
        </div>

        <div>
          <label htmlFor="adm-up-lyrics" className="block text-xs text-[#C5C5CE] mb-1">Lyrics (optional)</label>
          <textarea
            id="adm-up-lyrics"
            rows={4}
            value={upLyrics}
            onChange={(e) => setUpLyrics(e.target.value)}
            placeholder="Paste lyrics or LRC timestamps..."
            className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          />
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[#34D399] cursor-pointer">
          <input
            type="checkbox"
            checked={upPublishNow}
            onChange={(e) => setUpPublishNow(e.target.checked)}
            className="accent-[#10B981]"
          />
          <span>Publish live immediately (bypass Pending Review)</span>
        </label>

        <button
          type="submit"
          disabled={upSubmitting || Boolean(uploadingField)}
          className="px-5 py-2.5 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {upSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          <span>{upPublishNow ? 'Publish Live Release' : 'Save to Review Queue'}</span>
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: Search + Status Filter + Media Type */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0F0F14] border border-white/[0.08] rounded-lg w-fit">
          {([
            { id: 'pending', label: `Pending (${counts.pending})` },
            { id: 'changes_requested', label: `Needs Edit (${counts.changes_requested})` },
            { id: 'approved', label: `Live (${counts.approved})` },
            { id: 'rejected', label: `Rejected (${counts.rejected})` },
            { id: 'all', label: `All (${counts.all})` },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setSelectedIds([]);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-white/[0.14] text-white'
                  : 'text-[#9E9EA9] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#73737E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, artist, @username..."
              aria-label="Search tracks"
              className="w-full bg-[#0F0F14] border border-white/[0.1] rounded-lg pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>
          <select
            aria-label="Filter by media type"
            value={mediaFilter}
            onChange={(e) => setMediaFilter(e.target.value as 'all' | 'audio' | 'video')}
            className="bg-[#0F0F14] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          >
            <option value="all">All Media</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
          </select>
        </div>
      </div>

      {/* Bulk action bar */}
      {filteredTracks.length > 0 && (
        <div className="bg-[#0F0F14] border border-white/[0.08] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-[#C5C5CE] cursor-pointer">
            <input
              type="checkbox"
              checked={selectedIds.length === filteredTracks.length && filteredTracks.length > 0}
              onChange={toggleSelectAllVisible}
              className="accent-[#FF3358]"
            />
            <span>
              {selectedIds.length > 0
                ? `${selectedIds.length} selected`
                : `Select all ${filteredTracks.length}`}
            </span>
          </label>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="Bulk note (optional)"
                aria-label="Bulk review note"
                className="bg-[#09090D] border border-white/[0.1] rounded-lg px-2.5 py-1 text-xs text-white w-44 focus:outline-none focus:border-[#FF3358]"
              />
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('approved')}
                className="px-3 py-1 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Approve Selected
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('rejected')}
                className="px-3 py-1 rounded-lg bg-[#FF3358]/20 hover:bg-[#FF3358]/35 text-[#FF8FA3] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Reject Selected
              </button>
            </div>
          )}
        </div>
      )}

      {/* Track moderation cards */}
      {filteredTracks.length === 0 ? (
        <div className="bg-[#0F0F14] border border-white/[0.08] rounded-xl p-10 text-center text-sm text-[#8E8E9A]">
          No tracks match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTracks.map((t) => {
            const safeAudio = sanitizeSafeUrl(t.audioUrl);
            const safeVideo = sanitizeSafeUrl(t.videoUrl);
            const meta = STATUS_META[t.status];
            const isChecked = selectedIds.includes(t.id);

            return (
              <article
                key={t.id}
                className={`bg-[#0F0F14] border rounded-xl p-4 sm:p-5 space-y-4 transition-colors ${
                  isChecked ? 'border-[#FF3358]/60' : 'border-white/[0.08]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`Select ${t.title}`}
                      checked={isChecked}
                      onChange={() => toggleSelect(t.id)}
                      className="mt-2 accent-[#FF3358] shrink-0"
                    />
                    <CoverArt
                      src={t.coverUrl || DEFAULT_STUDIO_COVER}
                      alt={t.title}
                      className="w-14 h-14 rounded-lg object-cover shrink-0 border border-white/[0.08]"
                    />
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-display text-base font-semibold text-white truncate">
                        {t.title}
                      </h3>
                      <div className="text-xs text-[#C5C5CE] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{t.artist}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t.genre}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{t.mediaType}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${meta.colorClass}`}>{meta.label}</span>
                        {t.isFeatured && <span className="text-[#FBBF24] font-semibold">· Featured</span>}
                        {t.isPromoted && <span className="text-[#FF6B84] font-semibold">· Promoted</span>}
                      </div>
                      <div className="text-[11px] text-[#8E8E9A] flex flex-wrap items-center gap-x-2">
                        <span>Creator: {t.ownerName} (@{t.ownerUsername})</span>
                        <span>·</span>
                        <span>Rights confirmed: {t.copyrightConfirmed ? 'Yes' : 'No'}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{formatRelativeTime(t.createdAtMs || 0)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={() => openEditor(t)}
                      aria-label={`Edit metadata for ${t.title}`}
                      className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] hover:text-white cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteCreatorTrack(t.id).then((res) =>
                          showToast(res.ok ? 'Track deleted' : res.error || 'Could not delete track')
                        )
                      }
                      aria-label={`Delete ${t.title}`}
                      className="p-2 rounded-lg bg-[#FF3358]/10 hover:bg-[#FF3358]/25 text-[#FF6B84] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Isolated Moderation Review Preview Player (never uses consumer PlayerBar) */}
                {(safeVideo || t.youtubeId || safeAudio) && (
                  <div className="bg-[#08080B] border border-white/[0.06] rounded-lg p-3 space-y-1.5">
                    <div className="text-[11px] text-[#8E8E9A]">
                      Isolated review preview (moderation check only)
                    </div>
                    {t.mediaType === 'video' && safeVideo ? (
                      <video
                        src={safeVideo}
                        controls
                        preload="metadata"
                        className="w-full max-h-56 rounded-lg bg-black"
                      />
                    ) : t.youtubeId ? (
                      <div className="aspect-video max-w-md rounded-lg overflow-hidden bg-black">
                        <iframe
                          src={`https://www.youtube.com/embed/${t.youtubeId}?rel=0`}
                          title={`Moderation preview: ${t.title}`}
                          className="w-full h-full"
                          allow="encrypted-media; picture-in-picture"
                        />
                      </div>
                    ) : safeAudio ? (
                      <audio src={safeAudio} controls preload="metadata" className="w-full h-9" />
                    ) : null}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={reviewNotes[t.id] ?? t.reviewNote}
                    onChange={(e) => setReviewNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
                    placeholder="Moderation note for creator (optional)"
                    aria-label={`Moderation note for ${t.title}`}
                    className="flex-1 bg-[#09090D] border border-white/[0.1] rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {t.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() =>
                        void reviewCreatorTrack(t.id, {
                          status: 'approved',
                          reviewNote: reviewNotes[t.id] || '',
                        }).then((res) =>
                          showToast(
                            res.ok
                              ? `"${t.title}" is now LIVE`
                              : res.error || 'Could not approve track'
                          )
                        )
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve & Live</span>
                    </button>
                  )}

                  {t.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() =>
                        void reviewCreatorTrack(t.id, {
                          status: 'changes_requested',
                          reviewNote: reviewNotes[t.id] || 'Temporarily hidden for review.',
                        }).then((res) =>
                          showToast(
                            res.ok
                              ? `"${t.title}" unpublished from live feed`
                              : res.error || 'Could not unpublish track'
                          )
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[#D4D4DC] text-xs font-medium cursor-pointer"
                    >
                      Unpublish / Hide
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      void reviewCreatorTrack(t.id, {
                        status: 'changes_requested',
                        reviewNote: reviewNotes[t.id] || 'Please improve audio/artwork metadata.',
                      }).then((res) =>
                        showToast(
                          res.ok ? 'Requested changes' : res.error || 'Could not request edits'
                        )
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#38BDF8]/12 hover:bg-[#38BDF8]/22 border border-[#38BDF8]/30 text-[#7DD3FC] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Request Edits</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void reviewCreatorTrack(t.id, {
                        status: 'rejected',
                        reviewNote: reviewNotes[t.id] || 'Does not meet publishing guidelines.',
                      }).then((res) =>
                        showToast(res.ok ? 'Track rejected' : res.error || 'Could not reject track')
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#FF3358]/12 hover:bg-[#FF3358]/22 border border-[#FF3358]/30 text-[#FF8FA3] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>

                  {t.status === 'approved' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void reviewCreatorTrack(t.id, { isFeatured: !t.isFeatured })}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                          t.isFeatured
                            ? 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#FBBF24]'
                            : 'bg-white/[0.04] border-white/[0.1] text-[#D4D4DC] hover:text-white'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                        <span>{t.isFeatured ? 'Featured' : 'Feature'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void reviewCreatorTrack(t.id, { isPromoted: true });
                          onPromoteTrack({
                            trackId: t.id,
                            title: `Featured Drop: ${t.title}`,
                            coverUrl: t.coverUrl || '',
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FF3358]/12 hover:bg-[#FF3358]/22 border border-[#FF3358]/30 text-[#FF6B84] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>Promote in Ads</span>
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Metadata Editor Modal */}
      {editingTrack && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${editingTrack.title}`}
          className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg bg-[#0F0F14] border border-white/[0.12] rounded-xl p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">Edit Track Metadata</h2>
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                aria-label="Close editor"
                className="p-1.5 rounded-lg bg-white/[0.06] text-[#A8A8B3] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ed-title" className="block text-xs text-[#C5C5CE] mb-1">Title</label>
                <input
                  id="ed-title"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                />
              </div>
              <div>
                <label htmlFor="ed-artist" className="block text-xs text-[#C5C5CE] mb-1">Artist</label>
                <input
                  id="ed-artist"
                  required
                  value={editArtist}
                  onChange={(e) => setEditArtist(e.target.value)}
                  className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                />
              </div>
              <div>
                <label htmlFor="ed-album" className="block text-xs text-[#C5C5CE] mb-1">Album</label>
                <input
                  id="ed-album"
                  value={editAlbum}
                  onChange={(e) => setEditAlbum(e.target.value)}
                  className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                />
              </div>
              <div>
                <label htmlFor="ed-genre" className="block text-xs text-[#C5C5CE] mb-1">Genre</label>
                <select
                  id="ed-genre"
                  value={editGenre}
                  onChange={(e) => setEditGenre(e.target.value)}
                  className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
                >
                  {CREATOR_GENRES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="ed-cover" className="block text-xs text-[#C5C5CE] mb-1">Cover URL</label>
              <input
                id="ed-cover"
                value={editCoverUrl}
                onChange={(e) => setEditCoverUrl(e.target.value)}
                className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
            <div>
              <label htmlFor="ed-lyrics" className="block text-xs text-[#C5C5CE] mb-1">Lyrics</label>
              <textarea
                id="ed-lyrics"
                rows={4}
                value={editLyrics}
                onChange={(e) => setEditLyrics(e.target.value)}
                className="w-full bg-[#09090D] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                className="px-4 py-2 rounded-lg bg-white/[0.06] text-xs text-[#D4D4DC] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
