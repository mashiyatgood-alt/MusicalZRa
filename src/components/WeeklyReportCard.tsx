import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { createPortal } from 'react-dom';
import { STUDIO_EASE } from './MotionPrimitives';
import { useMusic } from '../context/MusicContext';
import { computeListeningReport } from '../utils/musicLogic';
import { ReportPeriod } from '../types';
import {
  BarChart3,
  Play,
  Share2,
  Check,
  Flame,
  Clock,
  ArrowRight,
  Download,
  Loader2,
  X,
  MessageCircle,
  Send,
  Copy,
  Receipt,
} from 'lucide-react';
import { CoverArt } from './CoverArt';
import { ArtistPortrait } from './ArtistPortrait';
import { CollageReceiptModal } from './CollageReceiptModal';
import {
  copyImageBlobToClipboard,
  renderListeningReportChartBlob,
} from '../utils/shareGraphics';

interface WeeklyReportCardProps {
  compact?: boolean;
}

export const WeeklyReportCard: React.FC<WeeklyReportCardProps> = ({ compact = false }) => {
  const {
    listeningHistory,
    tracks,
    playTrack,
    playWeeklyMix,
    setActiveTab,
    navigateToArtist,
    user,
    uiLang,
  } = useMusic();

  const isBn = uiLang === 'bn';
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [sharedCopied, setSharedCopied] = useState(false);
  const [isGeneratingChart, setIsGeneratingChart] = useState(false);
  const [chartModalOpen, setChartModalOpen] = useState(false);
  const [chartBlob, setChartBlob] = useState<Blob | null>(null);
  const [chartPreviewUrl, setChartPreviewUrl] = useState<string | null>(null);
  const [chartNotice, setChartNotice] = useState<string | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);

  const report = useMemo(
    () => computeListeningReport(listeningHistory, Date.now(), period),
    [listeningHistory, period]
  );

  useEffect(() => {
    return () => {
      if (chartPreviewUrl) URL.revokeObjectURL(chartPreviewUrl);
    };
  }, [chartPreviewUrl]);

  const formatListeningTime = (secs: number): string => {
    if (!secs || secs <= 0) return '0m';
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${Math.max(1, mins)}m`;
  };

  const maxBucketPlays = Math.max(1, ...report.dailyBuckets.map((b) => b.plays));

  const getSummaryText = () => {
    const periodLabel = period === 'week' ? 'Weekly' : period === 'month' ? '30-Day' : 'Yearly';
    const topSongLine = report.topTracks[0]
      ? `Top Song: ${report.topTracks[0].title} — ${report.topTracks[0].artist}`
      : 'Exploring new tracks on ZUNELORA';
    const topArtistLine = report.topArtists[0] ? `Top Artist: ${report.topArtists[0].name}` : '';
    return [
      `${user?.displayName || 'Listener'}'s ZUNELORA ${periodLabel} Listening Chart`,
      `Time: ${formatListeningTime(report.totalSeconds)} · ${report.totalPlays} plays · ${report.streakDays}-day streak`,
      topSongLine,
      topArtistLine,
      typeof window !== 'undefined' ? window.location.origin : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleOpenChartShareModal = async () => {
    setIsGeneratingChart(true);
    setChartNotice(null);
    setChartModalOpen(true);
    try {
      const originHost =
        typeof window !== 'undefined' ? window.location.host : 'zunelora.app';
      const blob = await renderListeningReportChartBlob(
        report,
        period,
        user?.displayName || 'Listener',
        originHost
      );
      if (chartPreviewUrl) URL.revokeObjectURL(chartPreviewUrl);
      setChartBlob(blob);
      setChartPreviewUrl(URL.createObjectURL(blob));
    } catch {
      setChartNotice(
        isBn ? 'চার্ট ইমেজ তৈরি করা যায়নি, টেক্সট শেয়ার ব্যবহার করুন।' : 'Could not render chart image; use text copy below.'
      );
    } finally {
      setIsGeneratingChart(false);
    }
  };

  const handleNativeChartShare = async () => {
    if (!chartBlob) return;
    setChartNotice(null);
    const periodLabel = period === 'week' ? 'Weekly' : period === 'month' ? '30-Day' : 'Yearly';
    const chartFile = new File(
      [chartBlob],
      `ZUNELORA_${periodLabel}_Chart_Report.png`,
      { type: 'image/png' }
    );
    const summaryText = getSummaryText();
    try {
      if (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [chartFile] })
      ) {
        await navigator.share({
          title: `ZUNELORA ${periodLabel} Listening Chart`,
          text: summaryText,
          files: [chartFile],
        });
        return;
      }
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: `ZUNELORA ${periodLabel} Listening Chart`,
          text: summaryText,
          url: window.location.origin,
        });
        return;
      }
      const imgCopied = await copyImageBlobToClipboard(chartBlob);
      if (imgCopied) {
        setChartNotice(
          isBn
            ? 'চার্টের ছবি ক্লিপবোর্ডে কপি হয়েছে! এখন WhatsApp/Messenger/Telegram-এ Paste করলেই ছবি চলে যাবে।'
            : 'Chart image copied! Paste straight into WhatsApp, Messenger, or Telegram.'
        );
      } else {
        await navigator.clipboard?.writeText(summaryText);
        setSharedCopied(true);
        setTimeout(() => setSharedCopied(false), 2200);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setChartNotice(
          isBn
            ? 'নিচে থেকে ছবিটি কপি বা ডাউনলোড করে পাঠাতে পারবেন।'
            : 'Copy or download the chart image below to share in any app.'
        );
      }
    }
  };

  const handleCopyChartImage = async () => {
    if (chartBlob) {
      const ok = await copyImageBlobToClipboard(chartBlob);
      if (ok) {
        setSharedCopied(true);
        setChartNotice(
          isBn
            ? 'চার্ট ছবি কপি হয়েছে—যেকোনো চ্যাটে Paste করুন!'
            : 'Full chart PNG copied—paste it into WhatsApp, Messenger, or Telegram!'
        );
        setTimeout(() => setSharedCopied(false), 2500);
        return;
      }
    }
    try {
      await navigator.clipboard?.writeText(getSummaryText());
      setSharedCopied(true);
      setTimeout(() => setSharedCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleDownloadChartImage = () => {
    if (!chartBlob) return;
    const url = URL.createObjectURL(chartBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ZUNELORA_${period}_Listening_Chart.png`;
    document.body.appendChild(a);
    a.click();
    URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const handlePlayTopTrack = (trackId: string) => {
    const match = tracks.find((t) => t.id === trackId);
    if (match) {
      playTrack(match);
    } else {
      playWeeklyMix();
    }
  };

  const summaryText = getSummaryText();
  const originHref = typeof window !== 'undefined' ? window.location.origin : '';
  const whatsappChartHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(summaryText)}`;
  const telegramChartHref = `https://t.me/share/url?url=${encodeURIComponent(originHref)}&text=${encodeURIComponent(summaryText)}`;

  const chartShareModal =
    chartModalOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[92] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={isBn ? 'লিসেনিং চার্ট ইমেজ শেয়ার' : 'Share Listening Chart Image'}
            onClick={() => setChartModalOpen(false)}
          >
            <div
              className="relative w-full max-w-lg bg-[#121217] border border-white/[0.12] rounded-3xl shadow-2xl overflow-hidden p-5 sm:p-6 text-white space-y-4 my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#FF3358]/15 border border-[#FF3358]/35 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4 text-[#FF3358]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-base truncate">
                      {isBn ? 'আপনার ৪-অংশের চার্ট ইমেজ প্রস্তুত' : 'Your 4-Part Listening Chart Card'}
                    </h3>
                    <p className="text-[11px] text-[#9E9EA9] truncate">
                      {isBn
                        ? 'KPI, অ্যাক্টিভিটি গ্রাফ, সেরা গান, শিল্পী ও জঁরা এক ছবিতে'
                        : 'KPI stats, activity bar chart, top tracks, artists & genres in one HD image'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setChartModalOpen(false)}
                  aria-label="Close chart share preview"
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Rendered Chart Image Preview */}
              <div className="rounded-2xl overflow-hidden bg-[#08080C] border border-white/[0.1] flex items-center justify-center max-h-[48vh]">
                {isGeneratingChart || !chartPreviewUrl ? (
                  <div className="py-16 flex flex-col items-center gap-2.5 text-xs text-[#9E9EA9]">
                    <Loader2 className="w-6 h-6 text-[#FF3358] animate-spin" />
                    <span>{isBn ? 'সুন্দর চার্ট ইমেজ তৈরি হচ্ছে...' : 'Rendering your HD chart poster...'}</span>
                  </div>
                ) : (
                  <img
                    src={chartPreviewUrl}
                    alt="Listening Report Chart Poster"
                    className="w-full h-auto max-h-[48vh] object-contain"
                  />
                )}
              </div>

              {chartNotice && (
                <div className="p-2.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 text-xs text-[#34D399]">
                  {chartNotice}
                </div>
              )}

              <button
                type="button"
                onClick={handleNativeChartShare}
                disabled={isGeneratingChart || !chartBlob}
                className="w-full py-3.5 px-4 bg-[#FF3358] hover:bg-[#E6294B] text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#FF3358]/25 cursor-pointer disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" />
                <span>
                  {isBn
                    ? 'সব অ্যাপে চার্টের ছবি শেয়ার করুন (WhatsApp / Messenger / Telegram)'
                    : 'Share Chart Image (All Apps)'}
                </span>
              </button>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={handleCopyChartImage}
                  disabled={!chartBlob}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.1] rounded-xl text-xs font-semibold text-white cursor-pointer"
                >
                  {sharedCopied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5 text-[#FF3358]" />}
                  <span>{sharedCopied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'ছবি কপি' : 'Copy Image'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadChartImage}
                  disabled={!chartBlob}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.1] rounded-xl text-xs font-semibold text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF3358]" />
                  <span>{isBn ? 'সেভ (.png)' : 'Save PNG'}</span>
                </button>

                <a
                  href={whatsappChartHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (chartBlob) void copyImageBlobToClipboard(chartBlob);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/35 rounded-xl text-xs font-semibold text-[#4ADE80]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={telegramChartHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (chartBlob) void copyImageBlobToClipboard(chartBlob);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#229ED9]/15 hover:bg-[#229ED9]/25 border border-[#229ED9]/35 rounded-xl text-xs font-semibold text-[#5CC3F7]"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Telegram</span>
                </a>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (compact) {
    return (
      <section className="zn-stage-surface border border-white/[0.075] rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/30 flex items-center justify-center text-[#FF3358] shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#F5F4F0]">
                Your Weekly Report
              </h2>
              <p className="text-xs text-[#9E9EA9]">
                {report.totalPlays > 0
                  ? `${formatListeningTime(report.totalSeconds)} listened · ${report.totalPlays} plays · ${report.streakDays}d streak`
                  : 'Play songs to build your weekly sound breakdown'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {report.totalPlays > 0 && (
              <button
                type="button"
                onClick={playWeeklyMix}
                className="px-3.5 py-2 rounded-xl bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Weekly Mix</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenChartShareModal}
              className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? 'চার্ট ছবি শেয়ার' : 'Share Chart'}</span>
            </button>
            <button
              type="button"
              onClick={() => setReceiptModalOpen(true)}
              className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Receipt className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>{isBn ? 'রিসিপ্ট কার্ড' : 'Receipt Card'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-[#D4D4DC] hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Full Report</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] border-t border-white/[0.07] pt-4">
          <div className="py-2 sm:py-0 sm:pr-4">
            <div className="text-[11px] text-[#8E8E9B]">Listening Time</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-white tabular-nums mt-0.5">
              {formatListeningTime(report.totalSeconds)}
            </div>
          </div>
          <div className="py-2 sm:py-0 sm:px-4">
            <div className="text-[11px] text-[#8E8E9B]">Tracks Played</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-white tabular-nums mt-0.5">
              {report.totalPlays}
            </div>
          </div>
          <div className="py-2 sm:py-0 sm:px-4">
            <div className="text-[11px] text-[#8E8E9B]">Top Genre</div>
            <div className="font-display text-base sm:text-lg font-bold text-[#FF6B84] truncate mt-1">
              {report.topGenres[0]?.genre || '—'}
            </div>
          </div>
          <div className="py-2 sm:py-0 sm:pl-4">
            <div className="text-[11px] text-[#8E8E9B]">Peak Window</div>
            <div className="font-display text-base sm:text-lg font-bold text-white truncate mt-1">
              {report.peakWindow}
            </div>
          </div>
        </div>
        {chartShareModal}
        <CollageReceiptModal
          isOpen={receiptModalOpen}
          onClose={() => setReceiptModalOpen(false)}
          mode="receipt"
          title={isBn ? 'মিউজিক রিসিপ্ট' : 'ZUNELORA Music Receipt'}
          creatorName={user?.displayName || 'Listener'}
          report={report}
          isBn={isBn}
        />
      </section>
    );
  }

  return (
    <section className="bg-[#121217] border border-white/[0.08] rounded-2xl p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FF3358]/15 border border-[#FF3358]/30 flex items-center justify-center text-[#FF3358] shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5F4F0]">
              Listening Report
            </h2>
            <p className="text-xs text-[#9E9EA9]">
              Your real listening hours, favorite artists, genres, and daily streak
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#0A0A0D] border border-white/[0.08] rounded-xl">
            {(
              [
                { id: 'week', label: 'Week' },
                { id: 'month', label: '30 Days' },
                { id: 'year', label: 'Year' },
              ] as Array<{ id: ReportPeriod; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  period === opt.id ? 'bg-white text-black' : 'text-[#9E9EA9] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleOpenChartShareModal}
            className="px-3.5 py-2 rounded-xl bg-[#FF3358]/15 hover:bg-[#FF3358]/25 border border-[#FF3358]/40 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>{isBn ? 'চার্ট ইমেজ শেয়ার' : 'Share Chart Image'}</span>
          </button>

          <button
            type="button"
            onClick={() => setReceiptModalOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>{isBn ? 'রিসিপ্ট পোস্টার' : 'Music Receipt'}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#0A0A0D]/75 border border-white/[0.07] rounded-xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9E9EA9]">
            <Clock className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>Time Listened</span>
          </div>
          <div className="font-display text-2xl font-bold text-white tabular-nums">
            {formatListeningTime(report.totalSeconds)}
          </div>
          <div className="text-[11px] text-[#73737E] tabular-nums">
            {report.uniqueTracks} unique songs
          </div>
        </div>

        <div className="bg-[#0A0A0D]/75 border border-white/[0.07] rounded-xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9E9EA9]">
            <Play className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>Total Plays</span>
          </div>
          <div className="font-display text-2xl font-bold text-white tabular-nums">
            {report.totalPlays}
          </div>
          <div className="text-[11px] text-[#73737E] tabular-nums">
            {report.uniqueArtists} artists heard
          </div>
        </div>

        <div className="bg-[#0A0A0D]/75 border border-white/[0.07] rounded-xl p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9E9EA9]">
            <Flame className="w-3.5 h-3.5 text-[#FF3358]" />
            <span>Active Streak</span>
          </div>
          <div className="font-display text-2xl font-bold text-white tabular-nums">
            {report.streakDays} {report.streakDays === 1 ? 'day' : 'days'}
          </div>
          <div className="text-[11px] text-[#73737E]">Consecutive listening</div>
        </div>

        <div className="bg-[#0A0A0D]/75 border border-white/[0.07] rounded-xl p-3.5 space-y-1">
          <div className="text-[11px] text-[#9E9EA9]">Peak Session</div>
          <div className="font-display text-lg sm:text-xl font-bold text-[#FF6B84] truncate pt-0.5">
            {report.peakWindow}
          </div>
          <div className="text-[11px] text-[#73737E]">Most active hours</div>
        </div>
      </div>

      {/* Activity Bar Chart */}
      <div className="bg-[#0A0A0D]/60 border border-white/[0.06] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#D4D4DC]">
            {period === 'week' ? 'Last 7 Days Activity' : period === 'month' ? 'Weekly Breakdown (30d)' : 'Recent Months'}
          </span>
          <span className="text-[#73737E] tabular-nums">Plays per bucket</span>
        </div>

        <div className="grid grid-cols-7 sm:flex sm:items-end gap-2 h-28 pt-2">
          {report.dailyBuckets.map((bucket, bIdx) => {
            const pct = Math.max(8, Math.round((bucket.plays / maxBucketPlays) * 100));
            return (
              <div
                key={bucket.label}
                className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group"
                title={`${bucket.label}: ${bucket.plays} plays (${bucket.minutes}m)`}
              >
                <span className="text-[10px] font-mono tabular-nums text-[#9E9EA9] opacity-80">
                  {bucket.plays > 0 ? bucket.plays : ''}
                </span>
                <div className="w-full flex-1 flex items-end">
                  <motion.div
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.45, delay: bIdx * 0.04, ease: STUDIO_EASE }}
                    className={`w-full origin-bottom rounded-t-md transition-colors ${
                      bucket.plays > 0 ? 'bg-gradient-to-t from-[#E62348] to-[#FF6B84] group-hover:from-[#FF3358]' : 'bg-white/[0.07]'
                    }`}
                    style={{ height: `${bucket.plays > 0 ? pct : 8}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-[#73737E] truncate max-w-full">
                  {bucket.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {report.totalPlays === 0 ? (
        <div className="bg-[#0A0A0D]/50 border border-white/[0.06] rounded-xl p-6 text-center space-y-2">
          <p className="text-xs sm:text-sm text-[#C5C5CE] font-medium">
            No listening sessions recorded for this period yet.
          </p>
          <p className="text-xs text-[#73737E]">
            Play any track from Discover, Search, or Charts and your live Weekly Report updates automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Top Tracks */}
          <div className="bg-[#0A0A0D]/60 border border-white/[0.06] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#D4D4DC]">Top Played Tracks</h3>
              <button
                type="button"
                onClick={playWeeklyMix}
                className="text-[11px] font-semibold text-[#FF6B84] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Play Mix</span>
              </button>
            </div>
            <div className="space-y-2">
              {report.topTracks.map((t, i) => (
                <button
                  key={t.trackId}
                  type="button"
                  onClick={() => handlePlayTopTrack(t.trackId)}
                  className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-white/[0.05] text-left transition-colors cursor-pointer"
                >
                  <span className="font-mono text-xs text-[#73737E] w-4 tabular-nums">
                    {i + 1}
                  </span>
                  <CoverArt src={t.coverUrl} alt={t.title} className="w-9 h-9 rounded-md object-cover shrink-0" />
                  <div data-no-translate="true" translate="no" className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{t.title}</div>
                    <div className="text-[11px] text-[#9E9EA9] truncate">{t.artist}</div>
                  </div>
                  <span data-no-translate="true" translate="no" className="font-mono text-[11px] text-[#C5C5CE] tabular-nums shrink-0">
                    {t.plays}x
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Top Artists & Genre Share */}
          <div className="space-y-4">
            <div className="bg-[#0A0A0D]/60 border border-white/[0.06] rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-semibold text-[#D4D4DC]">Top Artists</h3>
              <div className="grid grid-cols-2 gap-2">
                {report.topArtists.map((a) => (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => navigateToArtist(a.name, a.coverUrl)}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-[#121217] hover:bg-[#191922] border border-white/[0.06] text-left transition-colors cursor-pointer min-w-0"
                  >
                    <ArtistPortrait
                      artistName={a.name}
                      className="w-8 h-8 rounded-md object-cover object-top shrink-0"
                      fallbackTextClassName="text-[10px]"
                    />
                    <div className="min-w-0">
                      <div data-no-translate="true" translate="no" className="text-xs font-semibold text-white truncate">{a.name}</div>
                      <div className="text-[10px] text-[#9E9EA9] tabular-nums">{a.plays} plays</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#0A0A0D]/60 border border-white/[0.06] rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#D4D4DC]">Top Genres</h3>
              <div className="space-y-2">
                {report.topGenres.map((g) => (
                  <div key={g.genre} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#D4D4DC] truncate">{g.genre}</span>
                      <span className="font-mono text-[#9E9EA9] tabular-nums">{g.percent}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        whileInView={{ scaleX: 1 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.55, ease: STUDIO_EASE }}
                        className="h-full origin-left bg-gradient-to-r from-[#FF3358] to-[#FF6B84] rounded-full"
                        style={{ width: `${Math.max(4, g.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {chartShareModal}
      <CollageReceiptModal
        isOpen={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        mode="receipt"
        title={isBn ? 'মিউজিক রিসিপ্ট' : 'ZUNELORA Music Receipt'}
        creatorName={user?.displayName || 'Listener'}
        report={report}
        isBn={isBn}
      />
    </section>
  );
};
