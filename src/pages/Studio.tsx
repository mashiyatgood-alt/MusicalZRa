import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { SPRING_SNAPPY } from '../components/MotionPrimitives';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Cloud,
  Film,
  Loader2,
  Megaphone,
  Music,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  XCircle,
  AlertCircle,
  ChevronDown,
  Pencil,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { useMusic } from '../context/MusicContext';
import type { CreatorTrack, CreatorTrackStatus } from '../types';
import {
  CREATOR_GENRES,
  creatorTrackToPlayableTrack,
  DEFAULT_STUDIO_COVER,
  sanitizeSafeUrl,
} from '../utils/studioLogic';
import { CoverArt } from '../components/CoverArt';
import { StudioAdsTab } from '../components/StudioAdsTab';

type StudioTab = 'submit' | 'my-uploads' | 'approvals' | 'ads' | 'analytics';

const STATUS_BADGE: Record<CreatorTrackStatus, { labelEn: string; labelBn: string; cls: string }> = {
  pending: {
    labelEn: 'Pending Review',
    labelBn: 'অনুমোদনের অপেক্ষায়',
    cls: 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FBBF24]',
  },
  changes_requested: {
    labelEn: 'Changes Requested',
    labelBn: 'পরিবর্তন প্রয়োজন',
    cls: 'bg-[#38BDF8]/15 border-[#38BDF8]/40 text-[#7DD3FC]',
  },
  approved: {
    labelEn: 'Live',
    labelBn: 'লাইভ',
    cls: 'bg-[#10B981]/15 border-[#10B981]/40 text-[#34D399]',
  },
  rejected: {
    labelEn: 'Rejected',
    labelBn: 'বাতিল',
    cls: 'bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FF8FA3]',
  },
};

export const Studio: React.FC = () => {
  const {
    fbUser,
    isAdmin,
    mySubmissions,
    myUserStatus,
    platformConfig,
    adminAllTracks,
    pendingCount,
    uploadMediaFile,
    submitCreatorTrack,
    resubmitCreatorTrack,
    deleteCreatorTrack,
    reviewCreatorTrack,
  } = useStudio();
  const { user, signInWithGoogle, playTrack, showToast, uiLang } = useMusic();
  const isBn = uiLang === 'bn';

  const [tab, setTab] = useState<StudioTab>('submit');
  const [editingTrack, setEditingTrack] = useState<CreatorTrack | null>(null);

  // Submission form state
  const [mediaType, setMediaType] = useState<'audio' | 'video'>('audio');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState(user?.displayName || '');
  const [album, setAlbum] = useState('');
  const [genre, setGenre] = useState<string>(CREATOR_GENRES[0]);
  const [coverUrl, setCoverUrl] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [youtubeUrlOrId, setYoutubeUrlOrId] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [copyrightConfirmed, setCopyrightConfirmed] = useState(false);
  const [publishDirectly, setPublishDirectly] = useState(false);
  const [uploadingField, setUploadingField] = useState<'audio' | 'video' | 'cover' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Admin review state
  const [approvalFilter, setApprovalFilter] = useState<'pending' | 'approved' | 'all'>('pending');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [promotePrefill, setPromotePrefill] = useState<{
    trackId: string;
    title: string;
    coverUrl: string;
  } | null>(null);

  const filteredAdminTracks = useMemo(() => {
    if (approvalFilter === 'all') return adminAllTracks;
    return adminAllTracks.filter((t) => t.status === approvalFilter);
  }, [adminAllTracks, approvalFilter]);

  const resetSubmissionForm = () => {
    setEditingTrack(null);
    setTitle('');
    setAlbum('');
    setCoverUrl('');
    setAudioUrl('');
    setVideoUrl('');
    setYoutubeUrlOrId('');
    setLyrics('');
    setCopyrightConfirmed(false);
    setPublishDirectly(false);
  };

  const handleUpload = async (file: File | undefined, field: 'audio' | 'video' | 'cover') => {
    if (!file) return;
    setFormError(null);
    setUploadingField(field);
    const res = await uploadMediaFile(file);
    setUploadingField(null);
    if (!res.ok || !res.url) {
      setFormError(res.error || 'Upload failed.');
      return;
    }
    if (field === 'audio') setAudioUrl(res.url);
    else if (field === 'video') setVideoUrl(res.url);
    else setCoverUrl(res.url);
    showToast(isBn ? 'ফাইল আপলোড সম্পন্ন' : 'File uploaded');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!fbUser) {
      setFormError(
        isBn
          ? 'গান আপলোড করতে আগে Google অ্যাকাউন্ট দিয়ে লগইন করুন।'
          : 'Please connect your Google account to submit tracks.'
      );
      return;
    }

    setSubmitting(true);
    const payload = {
      title,
      artist,
      album,
      genre,
      mediaType,
      coverUrl,
      audioUrl: mediaType === 'audio' ? audioUrl : '',
      videoUrl: mediaType === 'video' ? videoUrl : '',
      youtubeUrlOrId,
      lyrics,
      copyrightConfirmed,
    };

    const res = editingTrack
      ? await resubmitCreatorTrack(editingTrack, payload)
      : await submitCreatorTrack(
          payload,
          {
            displayName: user?.displayName || fbUser.displayName || 'Creator',
            username: user?.username || fbUser.email?.split('@')[0] || 'creator',
            avatarUrl: user?.avatarUrl || fbUser.photoURL || '',
          },
          { publishDirectly: isAdmin && publishDirectly }
        );
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error || 'Could not submit release.');
      return;
    }

    const wentLive = isAdmin && publishDirectly && !editingTrack;
    setFormSuccess(
      wentLive
        ? isBn
          ? 'গানটি সরাসরি সাইটে লাইভ হয়ে গেছে!'
          : 'Published live immediately under your account!'
        : editingTrack
        ? isBn
          ? 'পরিবর্তনগুলো পুনরায় Pending Review-তে পাঠানো হয়েছে।'
          : 'Resubmitted to Pending Review!'
        : isBn
        ? 'আপনার গান Pending Review-তে জমা হয়েছে। Admin অনুমোদন করলেই আপনার আইডি থেকে লাইভ হবে!'
        : 'Submitted to Pending Review. Once Admin approves, it goes live under your @username!'
    );
    resetSubmissionForm();
    setTab('my-uploads');
  };

  const startResubmit = (t: CreatorTrack) => {
    setEditingTrack(t);
    setMediaType(t.mediaType);
    setTitle(t.title);
    setArtist(t.artist);
    setAlbum(t.album);
    setGenre(t.genre);
    setCoverUrl(t.coverUrl);
    setAudioUrl(t.audioUrl);
    setVideoUrl(t.videoUrl);
    setYoutubeUrlOrId(t.youtubeId);
    setLyrics(t.lyrics);
    setCopyrightConfirmed(true);
    setFormError(null);
    setFormSuccess(null);
    setTab('submit');
  };

  const renderAdminPreviewMedia = (t: CreatorTrack) => {
    const safeAudio = sanitizeSafeUrl(t.audioUrl);
    const safeVideo = sanitizeSafeUrl(t.videoUrl);
    if (t.mediaType === 'video' && safeVideo) {
      return (
        <video
          src={safeVideo}
          controls
          preload="metadata"
          className="w-full max-h-56 rounded-xl bg-black border border-white/[0.08]"
        />
      );
    }
    if (t.youtubeId) {
      return (
        <div className="aspect-video max-w-md rounded-xl overflow-hidden bg-black border border-white/[0.08]">
          <iframe
            src={`https://www.youtube.com/embed/${t.youtubeId}?rel=0`}
            title={`Preview ${t.title}`}
            className="w-full h-full"
            allow="encrypted-media; picture-in-picture"
          />
        </div>
      );
    }
    if (safeAudio) {
      return <audio src={safeAudio} controls preload="metadata" className="w-full h-9" />;
    }
    return null;
  };

  const tabItems: Array<{ id: StudioTab; label: string; icon: React.ComponentType<any>; badge?: number }> = [
    { id: 'submit', label: isBn ? 'গান আপলোড' : 'Upload Track', icon: Upload },
    { id: 'my-uploads', label: isBn ? 'আমার আপলোড' : 'My Uploads', icon: Clock, badge: mySubmissions.length || undefined },
    ...(isAdmin
      ? [
          {
            id: 'approvals' as StudioTab,
            label: isBn ? 'অ্যাপ্রুভাল কিউ' : 'Approvals',
            icon: ShieldCheck,
            badge: pendingCount || undefined,
          },
          { id: 'ads' as StudioTab, label: isBn ? 'অ্যাড ও প্রোমো' : 'Ads Manager', icon: Megaphone },
          { id: 'analytics' as StudioTab, label: isBn ? 'এনালিটিক্স' : 'Analytics', icon: BarChart3 },
        ]
      : []),
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-36">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FF6B84]">
            {isAdmin ? <ShieldCheck className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
            <span>
              {isAdmin
                ? isBn
                  ? 'অ্যাডমিন ও মনিটাইজেশন স্টুডিও'
                  : 'Admin & Monetization Studio'
                : isBn
                ? 'ক্রিয়েটর আপলোড পোর্টাল'
                : 'Creator Upload Studio'}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F4F0]">
            {isBn ? 'ZUNELORA Studio' : 'ZUNELORA Studio'}
          </h1>
          <p className="text-xs sm:text-sm text-[#9E9EA9] max-w-2xl">
            {isBn
              ? 'অডিও বা ভিডিও গান আপলোড করুন। ইউজারের আপলোডগুলো Pending Review-তে যাবে; Admin শুনে Approve করলেই ইউজারের আইডি থেকে সঙ্গে সঙ্গে লাইভ হবে।'
              : 'Upload audio or video tracks. User submissions enter Pending Review and go live immediately under the creator’s @username once approved by an Admin.'}
          </p>
        </div>

        {!fbUser && (
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-4 py-2.5 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Cloud className="w-4 h-4" />
            <span>{isBn ? 'Google দিয়ে লগইন করুন' : 'Connect Google Account'}</span>
          </button>
        )}
        {fbUser && myUserStatus?.isVerified && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-xs font-semibold text-[#7DD3FC] shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isBn ? 'ভেরিফাইড ক্রিয়েটর' : 'Verified Creator'}</span>
          </span>
        )}
      </div>

      {!isAdmin && myUserStatus?.status === 'suspended' && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/40 text-xs text-[#FF8FA3] flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {isBn
              ? `আপনার ক্রিয়েটর আপলোড সুবিধা সাময়িকভাবে স্থগিত রয়েছে।${myUserStatus.publicReason ? ` (${myUserStatus.publicReason})` : ''}`
              : `Your creator uploads are currently suspended.${myUserStatus.publicReason ? ` Reason: ${myUserStatus.publicReason}` : ''}`}
          </span>
        </div>
      )}

      {!isAdmin && !platformConfig.uploadsEnabled && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-xs text-[#FCD34D] flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {isBn
              ? 'অ্যাডমিন সাময়িকভাবে নতুন গান আপলোড বন্ধ রেখেছেন। কিছুক্ষণ পর চেষ্টা করুন।'
              : 'Creator track uploads are temporarily paused by Platform Admin.'}
          </span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.07] pb-3.5">
        {tabItems.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'text-white'
                  : 'text-[#9E9EA9] hover:text-white bg-white/[0.04] hover:bg-white/[0.08]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="studio-active-tab"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-full bg-[#FF3358] shadow-[0_6px_20px_rgba(255,51,88,0.3)]"
                />
              )}
              <Icon className="relative z-10 w-3.5 h-3.5 shrink-0" />
              <span className="relative z-10">{t.label}</span>
              {typeof t.badge === 'number' && t.badge > 0 && (
                <span
                  className={`relative z-10 px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                    active ? 'bg-black/25 text-white' : 'bg-[#FF3358]/20 text-[#FF6B84]'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Upload / Submit Tab */}
      {tab === 'submit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="zn-stage-surface lg:col-span-8 border border-white/[0.075] rounded-2xl p-5 sm:p-7 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-white">
              {editingTrack
                ? isBn
                  ? `সংশোধন ও পুনরায় জমা: ${editingTrack.title}`
                  : `Revise & Resubmit: ${editingTrack.title}`
                : isBn
                ? 'নতুন অডিও / ভিডিও গান আপলোড করুন'
                : 'Submit New Audio or Video Release'}
            </h2>
            {editingTrack && (
              <button
                type="button"
                onClick={resetSubmissionForm}
                className="text-xs text-[#9E9EA9] hover:text-white underline cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>

          {!fbUser && (
            <div className="p-4 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/35 text-xs text-[#FCD34D] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  {isBn
                    ? 'গান আপলোড ও সাবমিট করতে আপনার Google অ্যাকাউন্ট সংযুক্ত করুন।'
                    : 'Connect a verified Google account to unlock file uploads and submit releases.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-3.5 py-2 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>{isBn ? 'লগইন করুন' : 'Connect Google'}</span>
              </button>
            </div>
          )}

          {fbUser && !platformConfig.uploadsEnabled && !isAdmin && (
            <div role="alert" className="p-3.5 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/35 text-xs text-[#FCD34D] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                {isBn
                  ? 'অ্যাডমিন সাময়িকভাবে নতুন গান আপলোড বন্ধ রেখেছেন। অনুগ্রহ করে পরে আবার চেষ্টা করুন।'
                  : 'Creator uploads are temporarily paused by Admin. Please check back later.'}
              </span>
            </div>
          )}

          {fbUser && myUserStatus?.status === 'suspended' && (
            <div role="alert" className="p-3.5 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/40 text-xs text-[#FF8FA3] flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>
                {isBn
                  ? `আপনার আপলোড সুবিধা স্থগিত করা হয়েছে। ${myUserStatus.publicReason || ''}`
                  : `Your upload privileges are currently suspended. ${myUserStatus.publicReason || ''}`}
              </span>
            </div>
          )}

          {fbUser && myUserStatus?.status === 'warned' && (
            <div role="status" className="p-3.5 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/35 text-xs text-[#FCD34D] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                {isBn
                  ? `সতর্কবার্তা: ${myUserStatus.publicReason || 'অনুগ্রহ করে আপলোড গাইডলাইন মেনে চলুন।'}`
                  : `Account notice: ${myUserStatus.publicReason || 'Please review our community upload guidelines.'}`}
              </span>
            </div>
          )}

          {formError && (
            <div role="alert" className="p-3 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/40 text-xs text-[#FF8FA3]">
              {formError}
            </div>
          )}
          {formSuccess && (
            <div role="status" className="p-3 rounded-xl bg-[#10B981]/15 border border-[#10B981]/40 text-xs text-[#34D399] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          <fieldset disabled={!fbUser} className={!fbUser ? 'space-y-5 opacity-55' : 'space-y-5'}>
          {/* Media Type Switcher */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMediaType('audio')}
              className={`p-3.5 rounded-xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                mediaType === 'audio'
                  ? 'bg-[#FF3358]/15 border-[#FF3358] text-white'
                  : 'bg-[#0A0A0D] border-white/[0.1] text-[#9E9EA9] hover:text-white'
              }`}
            >
              <Music className="w-4 h-4 text-[#FF3358]" />
              <span>{isBn ? 'অডিও ট্র্যাক' : 'Audio Track'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMediaType('video')}
              className={`p-3.5 rounded-xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                mediaType === 'video'
                  ? 'bg-[#FF3358]/15 border-[#FF3358] text-white'
                  : 'bg-[#0A0A0D] border-white/[0.1] text-[#9E9EA9] hover:text-white'
              }`}
            >
              <Film className="w-4 h-4 text-[#FF3358]" />
              <span>{isBn ? 'ভিডিও ট্র্যাক' : 'Video Release'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="studio-title" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                {isBn ? 'গানের নাম *' : 'Track Title *'}
              </label>
              <input
                id="studio-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Moner Majhe"
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>

            <div>
              <label htmlFor="studio-artist" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                {isBn ? 'শিল্পীর নাম *' : 'Artist / Creator Name *'}
              </label>
              <input
                id="studio-artist"
                type="text"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="e.g., Rafi Ahmed"
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>

            <div>
              <label htmlFor="studio-album" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                {isBn ? 'অ্যালবাম / EP' : 'Album / Single'}
              </label>
              <input
                id="studio-album"
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                placeholder="Original Release"
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>

            <div>
              <label htmlFor="studio-genre" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
                {isBn ? 'জঁরা / ক্যাটাগরি *' : 'Genre *'}
              </label>
              <div className="relative">
                <select
                  id="studio-genre"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full appearance-none bg-[#0A0A0D] border border-white/[0.1] rounded-xl pl-4 pr-10 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF3358]"
                >
                  {CREATOR_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none w-4 h-4 text-[#9E9EA9] absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          {/* Media Upload / URL */}
          <div className="p-4 rounded-xl bg-[#0A0A0D] border border-white/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="studio-media-url" className="text-xs font-semibold text-[#F5F4F0]">
                {mediaType === 'audio'
                  ? isBn
                    ? 'অডিও ফাইল আপলোড বা লিংক (MP3/M4A/WAV) *'
                    : 'Audio File Upload or Direct URL (MP3/M4A/WAV) *'
                  : isBn
                  ? 'ভিডিও ফাইল আপলোড বা লিংক (MP4/WebM) *'
                  : 'Video File Upload or Direct URL (MP4/WebM) *'}
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white cursor-pointer">
                {uploadingField === mediaType ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#FF3358]" />
                )}
                <span>{isBn ? 'ফাইল বাছাই করুন' : 'Upload File'}</span>
                <input
                  type="file"
                  accept={
                    mediaType === 'audio'
                      ? 'audio/mpeg,audio/mp4,audio/wav,audio/ogg'
                      : 'video/mp4,video/webm'
                  }
                  onChange={(e) => void handleUpload(e.target.files?.[0], mediaType)}
                  className="hidden"
                />
              </label>
            </div>
            <input
              id="studio-media-url"
              type="text"
              value={mediaType === 'audio' ? audioUrl : videoUrl}
              onChange={(e) =>
                mediaType === 'audio' ? setAudioUrl(e.target.value) : setVideoUrl(e.target.value)
              }
              placeholder={mediaType === 'audio' ? 'https://.../song.mp3' : 'https://.../video.mp4'}
              className="w-full bg-[#121218] border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
            <div>
              <label htmlFor="studio-yt" className="block text-[11px] text-[#9E9EA9] mb-1">
                {isBn ? 'অথবা YouTube লিংক / Video ID দিন' : 'Or paste YouTube link / Video ID'}
              </label>
              <input
                id="studio-yt"
                type="text"
                value={youtubeUrlOrId}
                onChange={(e) => setYoutubeUrlOrId(e.target.value)}
                placeholder="https://youtu.be/..."
                className="w-full bg-[#121218] border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
          </div>

          {/* Cover Upload / URL */}
          <div className="p-4 rounded-xl bg-[#0A0A0D] border border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="studio-cover-url" className="text-xs font-semibold text-[#F5F4F0]">
                {isBn ? 'কভার ইমেজ (ঐচ্ছিক)' : 'Cover Artwork (optional)'}
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white cursor-pointer">
                {uploadingField === 'cover' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#FF3358]" />
                )}
                <span>{isBn ? 'ছবি আপলোড' : 'Upload Cover'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleUpload(e.target.files?.[0], 'cover')}
                  className="hidden"
                />
              </label>
            </div>
            <input
              id="studio-cover-url"
              type="text"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://.../cover.jpg"
              className="w-full bg-[#121218] border border-white/[0.08] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div>
            <label htmlFor="studio-lyrics" className="block text-xs font-medium text-[#C5C5CE] mb-1.5">
              {isBn ? 'লিরিক্স (ঐচ্ছিক)' : 'Lyrics (optional)'}
            </label>
            <textarea
              id="studio-lyrics"
              rows={3}
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              placeholder="Paste song lyrics here..."
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl p-3.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 text-xs text-[#D4D4DC] cursor-pointer">
              <input
                type="checkbox"
                checked={copyrightConfirmed}
                onChange={(e) => setCopyrightConfirmed(e.target.checked)}
                className="mt-0.5 accent-[#FF3358]"
              />
              <span>
                {isBn
                  ? 'আমি নিশ্চিত করছি যে এই গান/ভিডিও আপলোড ও প্রচার করার অধিকার আমার রয়েছে।'
                  : 'I confirm I own the rights or have permission to upload and share this release on ZUNELORA.'}
              </span>
            </label>

            {isAdmin && !editingTrack && (
              <label className="flex items-center gap-2.5 text-xs text-[#34D399] cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishDirectly}
                  onChange={(e) => setPublishDirectly(e.target.checked)}
                  className="accent-[#10B981]"
                />
                <span>
                  {isBn
                    ? 'অ্যাডমিন শর্টকাট: পেন্ডিং না রেখে সরাসরি লাইভ প্রকাশ করুন'
                    : 'Admin shortcut: publish live immediately (skip Pending Review)'}
                </span>
              </label>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || Boolean(uploadingField)}
            className="w-full py-3 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>
              {editingTrack
                ? isBn
                  ? 'পুনরায় Pending-এ জমা দিন'
                  : 'Resubmit for Approval'
                : isAdmin && publishDirectly
                ? isBn
                  ? 'সরাসরি লাইভ প্রকাশ করুন'
                  : 'Publish Live Now'
                : isBn
                ? 'অনুমোদনের জন্য জমা দিন (Pending)'
                : 'Submit for Admin Approval'}
            </span>
          </button>
          </fieldset>
        </form>

        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-sm font-bold text-white">
              {isBn ? 'কীভাবে অনুমোদন কাজ করে' : 'How Release Review Works'}
            </h3>
            <ol className="space-y-3 text-xs text-[#A8A8B3]">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-md bg-[#FF3358]/15 border border-[#FF3358]/35 text-[#FF6B84] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  {isBn
                    ? 'অডিও (MP3/M4A/WAV) বা ভিডিও (MP4/WebM/YouTube) ফাইল বা লিংক দিয়ে জমা দিন।'
                    : 'Upload an audio (MP3/M4A/WAV) or video (MP4/WebM/YouTube) track with optional cover art and lyrics.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FBBF24] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  {isBn
                    ? 'আপনার আপলোড Pending Review-তে যাবে। কেবল আপনি ও Admin সেটি দেখতে ও শুনতে পারবেন।'
                    : 'Submissions enter Pending Review — visible only to you and Admins with a built-in preview player.'}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-md bg-[#10B981]/15 border border-[#10B981]/35 text-[#34D399] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  {isBn
                    ? 'Admin Approve করলেই গানটি সাথে সাথে আপনার @username সহ পুরো সাইটে লাইভ হয়ে যাবে।'
                    : 'Once approved, the release goes live across ZUNELORA credited to your @username.'}
                </span>
              </li>
            </ol>
          </div>

          <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-5 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-white">
              {isBn ? 'ফাইল সীমা ও ফরম্যাট' : 'Accepted Formats & Limits'}
            </h3>
            <div className="space-y-2 text-xs text-[#9E9EA9]">
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.06]">
                <span>{isBn ? 'অডিও ফাইল' : 'Audio file'}</span>
                <span className="text-[#E2E2E8] font-mono text-[11px]">MP3/M4A/WAV · 40MB</span>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.06]">
                <span>{isBn ? 'ভিডিও ফাইল' : 'Video file'}</span>
                <span className="text-[#E2E2E8] font-mono text-[11px]">MP4/WebM · 45MB</span>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5">
                <span>{isBn ? 'কভার ছবি' : 'Cover artwork'}</span>
                <span className="text-[#E2E2E8] font-mono text-[11px]">JPG/PNG/WebP · 5MB</span>
              </div>
            </div>
          </div>
        </aside>
        </div>
      )}

      {/* My Uploads Tab */}
      {tab === 'my-uploads' && (
        <div className="space-y-3">
          {mySubmissions.length === 0 ? (
            <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-10 text-center space-y-2">
              <Music className="w-8 h-8 text-[#73737E] mx-auto" />
              <div className="text-sm font-semibold text-white">
                {isBn ? 'এখনও কোনো গান আপলোড করেননি' : 'No uploads yet'}
              </div>
              <p className="text-xs text-[#9E9EA9]">
                {isBn
                  ? 'আপলোড করা প্রতিটি গান এখানে Pending / Live / Rejected স্ট্যাটাসসহ দেখাবে।'
                  : 'Tracks you submit appear here with live Pending Review, Live, or Rejected status.'}
              </p>
            </div>
          ) : (
            mySubmissions.map((t) => {
              const badge = STATUS_BADGE[t.status];
              return (
                <div
                  key={t.id}
                  className="bg-[#121217] border border-white/[0.08] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CoverArt
                      src={t.coverUrl || DEFAULT_STUDIO_COVER}
                      alt={t.title}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-white/[0.08]"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-white truncate">{t.title}</span>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.cls}`}>
                          {isBn ? badge.labelBn : badge.labelEn}
                        </span>
                        <span className="text-[10px] text-[#9E9EA9] uppercase">{t.mediaType}</span>
                      </div>
                      <div className="text-xs text-[#9E9EA9] truncate">
                        {t.artist} · {t.genre} · @{t.ownerUsername}
                      </div>
                      {t.reviewNote && (
                        <div className="text-[11px] text-[#FCD34D]">
                          Admin note: {t.reviewNote}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {t.status === 'approved' ? (
                      <button
                        type="button"
                        onClick={() => playTrack(creatorTrackToPlayableTrack(t))}
                        className="px-3.5 py-2 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isBn ? 'চালান' : 'Play Live'}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startResubmit(t)}
                          className="px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteCreatorTrack(t.id)}
                          aria-label={`Delete ${t.title}`}
                          className="p-2 rounded-xl bg-[#FF3358]/10 hover:bg-[#FF3358]/25 text-[#FF6B84] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Admin Approval Queue Tab */}
      {tab === 'approvals' && isAdmin && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['pending', 'approved', 'all'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setApprovalFilter(f)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  approvalFilter === f
                    ? 'bg-white/[0.14] text-white'
                    : 'bg-[#121217] text-[#9E9EA9] hover:text-white'
                }`}
              >
                {f} {f === 'pending' ? `(${pendingCount})` : ''}
              </button>
            ))}
          </div>

          {filteredAdminTracks.length === 0 ? (
            <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-10 text-center text-sm text-[#8E8E9A]">
              {approvalFilter === 'pending'
                ? isBn
                  ? 'এই মুহূর্তে কোনো Pending গান নেই!'
                  : 'All caught up — no pending submissions right now.'
                : 'No releases found for this filter.'}
            </div>
          ) : (
            filteredAdminTracks.map((t) => {
              const badge = STATUS_BADGE[t.status];
              return (
                <div
                  key={t.id}
                  className="bg-[#121217] border border-white/[0.08] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <CoverArt
                        src={t.coverUrl || DEFAULT_STUDIO_COVER}
                        alt={t.title}
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-white/[0.1]"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display font-bold text-base text-white">{t.title}</h3>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.cls}`}>
                            {badge.labelEn}
                          </span>
                          {t.isFeatured && (
                            <span className="px-2 py-0.5 rounded-md bg-[#F59E0B]/15 text-[#FBBF24] text-[10px] font-bold">
                              Featured
                            </span>
                          )}
                          {t.isPromoted && (
                            <span className="px-2 py-0.5 rounded-md bg-[#FF3358]/20 text-[#FF6B84] text-[10px] font-bold">
                              Promoted
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#C5C5CE]">
                          {t.artist} · {t.genre} · <span className="uppercase">{t.mediaType}</span>
                        </div>
                        <div className="text-[11px] text-[#9E9EA9]">
                          Uploaded by <span className="text-white font-semibold">{t.ownerName}</span> (@{t.ownerUsername})
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void deleteCreatorTrack(t.id)}
                      aria-label={`Delete ${t.title}`}
                      className="p-2 rounded-lg bg-[#FF3358]/10 hover:bg-[#FF3358]/25 text-[#FF6B84] cursor-pointer self-start"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Built-in Preview Player so Admin can listen/watch before approving */}
                  {renderAdminPreviewMedia(t)}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={reviewNotes[t.id] ?? t.reviewNote}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder={isBn ? 'রিভিউ নোট (ঐচ্ছিক)...' : 'Optional feedback note for creator...'}
                      className="flex-1 bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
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
                          }).then(() => showToast(`${t.title} approved & LIVE!`))
                        }
                        className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isBn ? 'Approve ও Live করুন' : 'Approve & Go Live'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void reviewCreatorTrack(t.id, {
                          status: 'changes_requested',
                          reviewNote: reviewNotes[t.id] || 'Please review media quality or cover artwork.',
                        }).then(() => showToast('Changes requested'))
                      }
                      className="px-3.5 py-2 rounded-xl bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 border border-[#38BDF8]/35 text-[#7DD3FC] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{isBn ? 'পরিবর্তন চান' : 'Request Changes'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void reviewCreatorTrack(t.id, {
                          status: 'rejected',
                          reviewNote: reviewNotes[t.id] || 'Does not meet publishing guidelines.',
                        }).then(() => showToast('Submission rejected'))
                      }
                      className="px-3.5 py-2 rounded-xl bg-[#FF3358]/15 hover:bg-[#FF3358]/25 border border-[#FF3358]/35 text-[#FF8FA3] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{isBn ? 'বাতিল করুন' : 'Reject'}</span>
                    </button>

                    {t.status === 'approved' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void reviewCreatorTrack(t.id, { isFeatured: !t.isFeatured })
                          }
                          className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                            t.isFeatured
                              ? 'bg-[#F59E0B]/20 border-[#F59E0B]/40 text-[#FBBF24]'
                              : 'bg-white/[0.05] border-white/[0.1] text-[#D4D4DC]'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>{t.isFeatured ? 'Featured' : 'Feature'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void reviewCreatorTrack(t.id, { isPromoted: true });
                            setPromotePrefill({
                              trackId: t.id,
                              title: `Featured Drop: ${t.title}`,
                              coverUrl: t.coverUrl || '',
                            });
                            setTab('ads');
                          }}
                          className="px-3 py-2 rounded-xl bg-[#FF3358]/15 hover:bg-[#FF3358]/25 border border-[#FF3358]/35 text-[#FF6B84] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Megaphone className="w-3.5 h-3.5" />
                          <span>{isBn ? 'অ্যাডে প্রোমোট করুন' : 'Promote in Ads'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Admin Ads & Analytics */}
      {tab === 'ads' && isAdmin && (
        <StudioAdsTab
          mode="ads"
          initialLinkedTrackId={promotePrefill?.trackId}
          initialTitle={promotePrefill?.title}
          initialCoverUrl={promotePrefill?.coverUrl}
          onClearPrefill={() => setPromotePrefill(null)}
        />
      )}
      {tab === 'analytics' && isAdmin && <StudioAdsTab mode="analytics" />}
    </div>
  );
};
