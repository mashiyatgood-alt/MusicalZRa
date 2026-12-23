import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Megaphone,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { useMusic } from '../context/MusicContext';
import type { AdCampaign, AdCampaignType, AdDeliveryMode } from '../types';
import {
  CREATOR_GENRES,
  DEFAULT_STUDIO_COVER,
  computeCampaignMetrics,
  formatLocalDateInput,
  normalizeAdCampaignFormats,
} from '../utils/studioLogic';
import { CoverArt } from './CoverArt';

interface StudioAdsTabProps {
  mode: 'ads' | 'analytics';
  initialLinkedTrackId?: string;
  initialTitle?: string;
  initialCoverUrl?: string;
  onClearPrefill?: () => void;
}

const AD_TYPE_LABELS: Record<AdCampaignType, { en: string; bn: string; badgeClass: string }> = {
  audio_preroll: {
    en: 'Audio Ad',
    bn: 'অডিও অ্যাড',
    badgeClass: 'bg-[#FF3358]/15 text-[#FF8FA3] border-[#FF3358]/30',
  },
  video_preroll: {
    en: 'Video Ad',
    bn: 'ভিডিও অ্যাড',
    badgeClass: 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/30',
  },
  banner: {
    en: 'Banner',
    bn: 'ব্যানার অ্যাড',
    badgeClass: 'bg-[#A855F7]/15 text-[#D8B4FE] border-[#A855F7]/30',
  },
  popup: {
    en: 'Pop-up',
    bn: 'পপ-আপ',
    badgeClass: 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/30',
  },
};

const DELIVERY_MODE_LABELS: Record<AdDeliveryMode, { en: string; bn: string }> = {
  both: { en: 'Both Audio & Video Listeners', bn: 'অডিও ও ভিডিও দুই মোডেই চলবে' },
  audio_only: { en: 'Audio Mode Only', bn: 'শুধু অডিও মোডে চলবে' },
  video_only: { en: 'Video Mode Only', bn: 'শুধু ভিডিও মোডে চলবে' },
};

export const StudioAdsTab: React.FC<StudioAdsTabProps> = ({
  mode,
  initialLinkedTrackId,
  initialTitle,
  initialCoverUrl,
  onClearPrefill,
}) => {
  const {
    adCampaigns,
    approvedCreatorTracks,
    adminAllTracks,
    pendingCount,
    saveAdCampaign,
    setAdCampaignStatus,
    deleteAdCampaign,
    previewCampaign,
    uploadMediaFile,
  } = useStudio();
  const { uiLang, showToast } = useMusic();
  const isBn = uiLang === 'bn';

  const [editing, setEditing] = useState<AdCampaign | null>(null);
  const [title, setTitle] = useState(initialTitle || '');
  const [description, setDescription] = useState('');
  const [sponsorName, setSponsorName] = useState('ZUNELORA');
  const [formats, setFormats] = useState<AdCampaignType[]>(['audio_preroll']);
  const [deliveryModes, setDeliveryModes] = useState<AdDeliveryMode>('both');
  const [audioMediaUrl, setAudioMediaUrl] = useState('');
  const [videoMediaUrl, setVideoMediaUrl] = useState('');
  const [youtubeUrlOrId, setYoutubeUrlOrId] = useState('');
  const [coverUrl, setCoverUrl] = useState(initialCoverUrl || '');
  const [ctaLabel, setCtaLabel] = useState('Listen Now');
  const [ctaUrl, setCtaUrl] = useState('');
  const [linkedTrackId, setLinkedTrackId] = useState(initialLinkedTrackId || '');
  const [targetGenre, setTargetGenre] = useState('all');
  const [skipAfterSeconds, setSkipAfterSeconds] = useState(5);
  const [frequencyEveryTracks, setFrequencyEveryTracks] = useState(1);
  const [priority, setPriority] = useState(6);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [uploadingField, setUploadingField] = useState<'audio' | 'video' | 'cover' | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialLinkedTrackId) setLinkedTrackId(initialLinkedTrackId);
    if (initialTitle) setTitle(initialTitle);
    if (initialCoverUrl) setCoverUrl(initialCoverUrl);
  }, [initialLinkedTrackId, initialTitle, initialCoverUrl]);

  const toggleFormat = (fmt: AdCampaignType) => {
    setFormats((prev) => {
      if (prev.includes(fmt)) {
        if (prev.length === 1) return prev; // Keep at least one active format
        return prev.filter((item) => item !== fmt);
      }
      return [...prev, fmt];
    });
  };

  const resetForm = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setSponsorName('ZUNELORA');
    setFormats(['audio_preroll']);
    setDeliveryModes('both');
    setAudioMediaUrl('');
    setVideoMediaUrl('');
    setYoutubeUrlOrId('');
    setCoverUrl('');
    setCtaLabel('Listen Now');
    setCtaUrl('');
    setLinkedTrackId('');
    setTargetGenre('all');
    setSkipAfterSeconds(5);
    setFrequencyEveryTracks(1);
    setPriority(6);
    setStartDate('');
    setEndDate('');
    setFormError(null);
    onClearPrefill?.();
  };

  const loadForEdit = (c: AdCampaign) => {
    const normalizedFormats = normalizeAdCampaignFormats(c);
    setEditing(c);
    setTitle(c.title);
    setDescription(c.description);
    setSponsorName(c.sponsorName);
    setFormats(normalizedFormats);
    setDeliveryModes(c.deliveryModes || 'both');
    setAudioMediaUrl(
      c.audioMediaUrl || (normalizedFormats.includes('audio_preroll') && c.type === 'audio_preroll' ? c.mediaUrl : '')
    );
    setVideoMediaUrl(
      c.videoMediaUrl || (normalizedFormats.includes('video_preroll') && c.type === 'video_preroll' ? c.mediaUrl : '')
    );
    setYoutubeUrlOrId(c.youtubeId);
    setCoverUrl(c.coverUrl);
    setCtaLabel(c.ctaLabel);
    setCtaUrl(c.ctaUrl);
    setLinkedTrackId(c.linkedTrackId);
    setTargetGenre(c.targetGenre || 'all');
    setSkipAfterSeconds(c.skipAfterSeconds);
    setFrequencyEveryTracks(c.frequencyEveryTracks || 1);
    setPriority(c.priority);
    setStartDate(formatLocalDateInput(c.startAtMs));
    setEndDate(formatLocalDateInput(c.endAtMs));
    setFormError(null);
    setFormSuccess(null);
  };

  const handleFileUpload = async (file: File | undefined, field: 'audio' | 'video' | 'cover') => {
    if (!file) return;
    setFormError(null);
    setUploadingField(field);
    const res = await uploadMediaFile(file);
    setUploadingField(null);
    if (!res.ok || !res.url) {
      setFormError(res.error || 'Upload failed.');
      return;
    }
    if (field === 'audio') setAudioMediaUrl(res.url);
    else if (field === 'video') setVideoMediaUrl(res.url);
    else setCoverUrl(res.url);
    showToast(isBn ? 'ফাইল আপলোড সফল হয়েছে' : 'Media uploaded successfully');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSaving(true);
    const primaryType = formats[0] || 'audio_preroll';
    const canonicalMedia =
      primaryType === 'video_preroll'
        ? videoMediaUrl || audioMediaUrl
        : audioMediaUrl || videoMediaUrl;

    const res = await saveAdCampaign(
      {
        title,
        description,
        sponsorName,
        type: primaryType,
        formats,
        deliveryModes,
        mediaUrl: canonicalMedia,
        audioMediaUrl,
        videoMediaUrl,
        youtubeUrlOrId,
        coverUrl,
        ctaLabel,
        ctaUrl,
        linkedTrackId,
        targetGenre,
        skipAfterSeconds,
        frequencyEveryTracks,
        priority,
        startAtMs: startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0,
        endAtMs: endDate ? new Date(`${endDate}T23:59:59`).getTime() : 0,
        status: editing?.status || 'active',
      },
      editing
    );
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error || 'Could not save campaign.');
      return;
    }
    setFormSuccess(editing ? 'Campaign updated live!' : 'Multi-format campaign launched live!');
    showToast(editing ? 'Campaign updated' : 'Ad campaign launched live');
    resetForm();
  };

  const totals = useMemo(() => {
    const sum = adCampaigns.reduce(
      (acc, c) => ({
        impressions: acc.impressions + (c.impressions || 0),
        plays: acc.plays + (c.plays || 0),
        clicks: acc.clicks + (c.clicks || 0),
        skips: acc.skips + (c.skips || 0),
        completes: acc.completes + (c.completes || 0),
      }),
      { impressions: 0, plays: 0, clicks: 0, skips: 0, completes: 0 }
    );
    return { ...sum, ...computeCampaignMetrics(sum) };
  }, [adCampaigns]);

  if (mode === 'analytics') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: isBn ? 'মোট ইমপ্রেশন' : 'Total Impressions', value: totals.impressions.toLocaleString() },
            { label: isBn ? 'মোট ক্লিক' : 'Total Clicks', value: totals.clicks.toLocaleString() },
            { label: isBn ? 'গড় CTR' : 'Average CTR', value: `${totals.ctrPercent}%` },
            { label: isBn ? 'কমপ্লিশন রেট' : 'Completion Rate', value: `${totals.completionRatePercent}%` },
            { label: isBn ? 'অ্যাড প্লে' : 'Ad Plays', value: totals.plays.toLocaleString() },
            { label: isBn ? 'স্কিপ রেট' : 'Skip Rate', value: `${totals.skipRatePercent}%` },
            { label: isBn ? 'লাইভ ক্রিয়েটর গান' : 'Live Creator Tracks', value: String(approvedCreatorTracks.length) },
            { label: isBn ? 'পেন্ডিং অ্যাপ্রুভাল' : 'Pending Approvals', value: String(pendingCount) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-[#121217] border border-white/[0.08] rounded-2xl p-4 space-y-1"
            >
              <div className="text-[11px] text-[#9E9EA9] font-medium">{stat.label}</div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">{stat.value}</div>
            </div>
          ))}
        </div>

        <section className="bg-[#121217] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#FF3358]" />
            <h2 className="font-display text-base font-bold text-white">
              {isBn ? 'ক্যাম্পেইন পারফরম্যান্স রিপোর্ট' : 'Campaign Performance Breakdown'}
            </h2>
          </div>

          {adCampaigns.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#8E8E9A]">
              {isBn ? 'এখনও কোনো অ্যাড ক্যাম্পেইন তৈরি হয়নি।' : 'No campaigns yet. Launch your first ad campaign in Ads Manager.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.03] text-[#9E9EA9] border-b border-white/[0.06]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Campaign</th>
                    <th className="py-3 px-3 font-semibold">Formats</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-3 font-semibold text-right">Impressions</th>
                    <th className="py-3 px-3 font-semibold text-right">Clicks</th>
                    <th className="py-3 px-3 font-semibold text-right">CTR</th>
                    <th className="py-3 px-3 font-semibold text-right">Skips</th>
                    <th className="py-3 px-3 font-semibold text-right">Completes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {adCampaigns.map((c) => {
                    const m = computeCampaignMetrics(c);
                    const fmts = normalizeAdCampaignFormats(c);
                    return (
                      <tr key={c.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-medium text-white max-w-[200px] truncate">{c.title}</td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap gap-1">
                            {fmts.map((fmt) => (
                              <span
                                key={fmt}
                                className={`px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap ${AD_TYPE_LABELS[fmt].badgeClass}`}
                              >
                                {AD_TYPE_LABELS[fmt].en}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                              c.status === 'active'
                                ? 'bg-[#10B981]/15 text-[#34D399]'
                                : 'bg-white/[0.08] text-[#9E9EA9]'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#D4D4DC]">{c.impressions}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#D4D4DC]">{c.clicks}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#FF6B84]">{m.ctrPercent}%</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#9E9EA9]">{c.skips}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#34D399]">{c.completes}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }

  const wantsAudio = formats.includes('audio_preroll');
  const wantsVideo = formats.includes('video_preroll');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Create / Edit Form */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 bg-[#121217] border border-white/[0.08] rounded-2xl p-5 space-y-4 h-fit"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#FF3358]" />
            <h2 className="font-display text-base font-bold text-white">
              {editing
                ? isBn
                  ? 'ক্যাম্পেইন এডিট করুন'
                  : 'Edit Campaign'
                : isBn
                ? 'নতুন মাল্টি-ফরম্যাট অ্যাড তৈরি করুন'
                : 'New Multi-Format Ad Campaign'}
            </h2>
          </div>
          {editing && (
            <button
              type="button"
              onClick={resetForm}
              aria-label="Cancel editing campaign"
              className="p-1.5 rounded-lg bg-white/[0.06] text-[#9E9EA9] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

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

        {/* Multi-Format Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#C5C5CE]">
            <span className="font-medium flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? 'একসাথে একাধিক ফরম্যাট সিলেক্ট করুন *' : 'Ad Formats (Select 1 or all 4 together) *'}</span>
            </span>
            <span className="text-[11px] font-mono text-[#9E9EA9]">{formats.length}/4 active</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(AD_TYPE_LABELS) as AdCampaignType[]).map((k) => {
              const selected = formats.includes(k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleFormat(k)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
                    selected
                      ? 'bg-[#FF3358] border-[#FF3358] text-white'
                      : 'bg-[#0A0A0D] border-white/[0.1] text-[#A8A8B3] hover:text-white'
                  }`}
                >
                  <span>{isBn ? AD_TYPE_LABELS[k].bn : AD_TYPE_LABELS[k].en}</span>
                  {selected && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Listener Delivery Mode */}
        <div>
          <label htmlFor="ad-delivery-mode" className="block text-xs text-[#C5C5CE] mb-1">
            {isBn ? 'কোথায় অ্যাড চলবে (অডিও / ভিডিও মোড)' : 'Listener Playback Delivery'}
          </label>
          <select
            id="ad-delivery-mode"
            value={deliveryModes}
            onChange={(e) => setDeliveryModes(e.target.value as AdDeliveryMode)}
            className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
          >
            {(Object.keys(DELIVERY_MODE_LABELS) as AdDeliveryMode[]).map((dm) => (
              <option key={dm} value={dm}>
                {isBn ? DELIVERY_MODE_LABELS[dm].bn : DELIVERY_MODE_LABELS[dm].en}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="ad-title" className="block text-xs text-[#C5C5CE] mb-1">
              Campaign Title *
            </label>
            <input
              id="ad-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., New Release: Dhaka Nights"
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-sponsor" className="block text-xs text-[#C5C5CE] mb-1">
                Sponsor / Label
              </label>
              <input
                id="ad-sponsor"
                type="text"
                value={sponsorName}
                onChange={(e) => setSponsorName(e.target.value)}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
            <div>
              <label htmlFor="ad-genre" className="block text-xs text-[#C5C5CE] mb-1">
                Target Genre
              </label>
              <select
                id="ad-genre"
                value={targetGenre}
                onChange={(e) => setTargetGenre(e.target.value)}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              >
                <option value="all">All Listeners</option>
                {CREATOR_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ad-desc" className="block text-xs text-[#C5C5CE] mb-1">
              Message / Description
            </label>
            <textarea
              id="ad-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short promo message listeners will see..."
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          {wantsAudio && (
            <div className="space-y-2 p-3 rounded-xl bg-[#0A0A0D] border border-[#FF3358]/25">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="ad-audio-url" className="text-xs font-medium text-[#C5C5CE] flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#FF3358]" />
                  <span>Audio Ad URL or File *</span>
                </label>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-semibold text-white cursor-pointer">
                  {uploadingField === 'audio' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3 text-[#FF3358]" />
                  )}
                  <span>Upload Audio</span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp4,audio/wav,audio/ogg"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0], 'audio')}
                    className="hidden"
                  />
                </label>
              </div>
              <input
                id="ad-audio-url"
                type="text"
                value={audioMediaUrl}
                onChange={(e) => setAudioMediaUrl(e.target.value)}
                placeholder="https://.../audio-ad.mp3 (or Cover Image for silent visual break)"
                className="w-full bg-[#121218] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
          )}

          {wantsVideo && (
            <div className="space-y-2 p-3 rounded-xl bg-[#0A0A0D] border border-[#38BDF8]/25">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="ad-video-url" className="text-xs font-medium text-[#C5C5CE] flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Video Ad URL / Upload or YouTube *</span>
                </label>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-semibold text-white cursor-pointer">
                  {uploadingField === 'video' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Upload className="w-3 h-3 text-[#38BDF8]" />
                  )}
                  <span>Upload Video</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0], 'video')}
                    className="hidden"
                  />
                </label>
              </div>
              <input
                id="ad-video-url"
                type="text"
                value={videoMediaUrl}
                onChange={(e) => setVideoMediaUrl(e.target.value)}
                placeholder="https://.../video-ad.mp4"
                className="w-full bg-[#121218] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
              <input
                aria-label="YouTube URL or Video ID for video ad"
                type="text"
                value={youtubeUrlOrId}
                onChange={(e) => setYoutubeUrlOrId(e.target.value)}
                placeholder="Or paste YouTube link / Video ID"
                className="w-full bg-[#121218] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
          )}

          <div className="space-y-2 p-3 rounded-xl bg-[#0A0A0D] border border-white/[0.08]">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="ad-cover-url" className="text-xs font-medium text-[#C5C5CE] flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#A855F7]" />
                <span>Banner / Pop-up Artwork Image</span>
              </label>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[11px] font-semibold text-white cursor-pointer">
                {uploadingField === 'cover' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Upload className="w-3 h-3 text-[#FF3358]" />
                )}
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0], 'cover')}
                  className="hidden"
                />
              </label>
            </div>
            <input
              id="ad-cover-url"
              type="text"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://.../cover.jpg"
              className="w-full bg-[#121218] border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-cta-label" className="block text-xs text-[#C5C5CE] mb-1">
                CTA Button Text
              </label>
              <input
                id="ad-cta-label"
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
            <div>
              <label htmlFor="ad-priority" className="block text-xs text-[#C5C5CE] mb-1">
                Priority (1–10)
              </label>
              <input
                id="ad-priority"
                type="number"
                min={1}
                max={10}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value) || 5)}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ad-linked-track" className="block text-xs text-[#C5C5CE] mb-1">
              Promote an Uploaded Track (optional)
            </label>
            <select
              id="ad-linked-track"
              value={linkedTrackId}
              onChange={(e) => setLinkedTrackId(e.target.value)}
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            >
              <option value="">None (use external CTA link)</option>
              {adminAllTracks
                .filter((t) => t.status === 'approved')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {t.artist}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="ad-cta-url" className="block text-xs text-[#C5C5CE] mb-1">
              External CTA URL (optional)
            </label>
            <input
              id="ad-cta-url"
              type="url"
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              placeholder="https://..."
              className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-skip-sec" className="block text-xs text-[#C5C5CE] mb-1">
                Skip After (sec)
              </label>
              <input
                id="ad-skip-sec"
                type="number"
                min={0}
                max={60}
                value={skipAfterSeconds}
                onChange={(e) => setSkipAfterSeconds(Number(e.target.value))}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
            <div>
              <label htmlFor="ad-freq" className="block text-xs text-[#C5C5CE] mb-1">
                Play Every N Songs
              </label>
              <input
                id="ad-freq"
                type="number"
                min={1}
                max={20}
                value={frequencyEveryTracks}
                onChange={(e) => setFrequencyEveryTracks(Number(e.target.value) || 1)}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ad-start" className="block text-xs text-[#C5C5CE] mb-1">
                Start Date (optional)
              </label>
              <input
                id="ad-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
            <div>
              <label htmlFor="ad-end" className="block text-xs text-[#C5C5CE] mb-1">
                End Date (optional)
              </label>
              <input
                id="ad-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-[#0A0A0D] border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FF3358]"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          <span>{editing ? 'Update Campaign Live' : 'Launch Campaign Live'}</span>
        </button>
      </form>

      {/* Campaign List */}
      <div className="lg:col-span-7 space-y-3">
        <h3 className="font-display text-sm font-bold text-[#D4D4DC] uppercase tracking-wider">
          {isBn ? 'চলমান ও সংরক্ষিত ক্যাম্পেইন' : `All Campaigns (${adCampaigns.length})`}
        </h3>

        {adCampaigns.length === 0 ? (
          <div className="bg-[#121217] border border-white/[0.08] rounded-2xl p-8 text-center text-sm text-[#8E8E9A]">
            {isBn
              ? 'এখনও কোনো ক্যাম্পেইন নেই। বাম পাশের ফর্ম দিয়ে অডিও, ভিডিও, ব্যানার ও পপ-আপ একসাথে তৈরি করুন।'
              : 'No campaigns yet. Use the form to launch multi-format audio, video, banner, or pop-up ads.'}
          </div>
        ) : (
          adCampaigns.map((c) => {
            const m = computeCampaignMetrics(c);
            const fmts = normalizeAdCampaignFormats(c);
            const previewableFormats = fmts.filter(
              (f) => f === 'audio_preroll' || f === 'video_preroll' || f === 'popup'
            );
            return (
              <div
                key={c.id}
                className="bg-[#121217] border border-white/[0.08] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CoverArt
                    src={c.coverUrl || DEFAULT_STUDIO_COVER}
                    alt={c.title}
                    className="w-14 h-14 rounded-xl object-cover shrink-0 border border-white/[0.08]"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-sm text-white truncate">{c.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          c.status === 'active'
                            ? 'bg-[#10B981]/15 text-[#34D399]'
                            : 'bg-white/[0.08] text-[#9E9EA9]'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {fmts.map((fmt) => (
                        <span
                          key={fmt}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${AD_TYPE_LABELS[fmt].badgeClass}`}
                        >
                          {AD_TYPE_LABELS[fmt].en}
                        </span>
                      ))}
                      <span className="text-[10px] text-[#8E8E9A] px-1">
                        · {c.deliveryModes === 'audio_only' ? 'Audio Mode' : c.deliveryModes === 'video_only' ? 'Video Mode' : 'Audio & Video'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#9E9EA9] flex flex-wrap items-center gap-x-2">
                      <span>Skip {c.skipAfterSeconds}s</span>
                      <span>· Every {c.frequencyEveryTracks} tracks</span>
                      <span>· P{c.priority}</span>
                      <span className="text-[#C5C5CE] font-mono tabular-nums">
                        · {c.impressions} imp · {c.plays} plays · {c.clicks} clicks · {m.ctrPercent}% CTR
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {previewableFormats.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => previewCampaign(c, fmt)}
                      title={`Preview ${AD_TYPE_LABELS[fmt].en}`}
                      aria-label={`Preview ${c.title} as ${AD_TYPE_LABELS[fmt].en}`}
                      className="px-2 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-[#D4D4DC] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{fmt === 'audio_preroll' ? 'Audio' : fmt === 'video_preroll' ? 'Video' : 'Pop-up'}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      void setAdCampaignStatus(c.id, c.status === 'active' ? 'paused' : 'active')
                    }
                    title={c.status === 'active' ? 'Pause' : 'Resume'}
                    aria-label={c.status === 'active' ? `Pause ${c.title}` : `Resume ${c.title}`}
                    className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] hover:text-white cursor-pointer"
                  >
                    {c.status === 'active' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadForEdit(c)}
                    title="Edit"
                    aria-label={`Edit ${c.title}`}
                    className="p-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#D4D4DC] hover:text-white cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteAdCampaign(c.id)}
                    title="Delete"
                    aria-label={`Delete ${c.title}`}
                    className="p-2 rounded-lg bg-[#FF3358]/10 hover:bg-[#FF3358]/25 text-[#FF6B84] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
