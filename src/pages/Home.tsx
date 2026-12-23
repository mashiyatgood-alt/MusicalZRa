import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useMusic } from '../context/MusicContext';
import type { Track } from '../types';
import {
  Play,
  Sparkles,
  ArrowRight,
  Sliders,
  Brain,
  Loader2,
  Flame,
  Radio,
  RotateCcw,
  X,
  Users,
  Wand2,
} from 'lucide-react';
import { HERO_BANNER_IMAGE } from '../data/mockMusic';
import { MOOD_CAPSULES, CONTEXT_ROUTINES } from '../data/tasteCatalog';
import { CoverArt } from '../components/CoverArt';
import { ArtistPortrait, primeArtistPortraitCache, useArtistPortraitUrl } from '../components/ArtistPortrait';
import { TrackRow } from '../components/TrackRow';
import { TasteEditorModal } from '../components/TasteEditorModal';
import { WeeklyReportCard } from '../components/WeeklyReportCard';
import { PromoBanner } from '../components/PromoBanner';
import { useStudio } from '../context/StudioContext';
import {
  EqualizerBars,
  SPRING_SNAPPY,
  StageReveal,
  STUDIO_EASE,
} from '../components/MotionPrimitives';
import {
  computeListeningReport,
  computeObsessedArtistProfile,
  computeTodayListeningStats,
  filterDistinctTracks,
  formatCompactCount,
  formatDuration,
  getCircadianState,
  pickCleanHeroTrackForArtist,
  rankTracksForUserAdaptive,
} from '../utils/musicLogic';

export const Home: React.FC<{ onOpenAIModal: () => void }> = ({ onOpenAIModal }) => {
  const {
    user,
    tracks,
    recommendedTracks,
    isLoadingRecommendations,
    handpickedUpdatedAt,
    handpickedBasisLabel,
    loadPersonalizedRecommendations,
    chartTracks,
    chartsUpdatedAt,
    chartsSourceLabel,
    loadGlobalCharts,
    recentlyPlayed,
    listeningHistory,
    playlists,
    currentTrack,
    isPlaying,
    playTrack,
    setSelectedPlaylistDetail,
    setActiveTab,
    setSearchQueryInput,
    setSearchInitialMode,
    searchGlobalMusic,
    launchMoodCapsule,
    activeMoodLabel,
    resumableSession,
    resumeLastSession,
    dismissResumeSession,
    isAutoRadioEnabled,
    toggleAutoRadio,
    uiLang,
    setIsGuideOpen,
    launchContextRoutine,
    setIsJamModalOpen,
    jamRoom,
    followedArtistIds,
  } = useMusic();
  const { approvedPlayableTracks } = useStudio();

  const isBn = uiLang === 'bn';
  const [tasteFilter, setTasteFilter] = useState<string>('all');
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);
  const [hideStarterCard, setHideStarterCard] = useState<boolean>(() => {
    try {
      return localStorage.getItem('globalbeat_hide_starter_v1') === '1';
    } catch {
      return false;
    }
  });

  const circadian = useMemo(() => getCircadianState(), []);
  const todayStats = useMemo(
    () => computeTodayListeningStats(listeningHistory),
    [listeningHistory]
  );
  const weekReport = useMemo(
    () => computeListeningReport(listeningHistory, Date.now(), 'week'),
    [listeningHistory]
  );

  useEffect(() => {
    if (chartTracks.length === 0) {
      loadGlobalCharts('global');
    }
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadGlobalCharts('global', { silent: true });
    }, 75_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setTasteFilter('all');
  }, [user?.id]);

  const genres = user?.favoriteGenres || [];
  const creators = user?.favoriteCreators || [];
  const likedTracksList = useMemo(() => tracks.filter((t) => t.isLiked), [tracks]);

  const personalizedQueue = useMemo(() => {
    const base = recommendedTracks.length > 0 ? recommendedTracks : tracks;
    return rankTracksForUserAdaptive(base, {
      favoriteGenres: genres,
      favoriteCreators: creators,
      listeningHistory,
      likedTracks: likedTracksList,
    });
  }, [recommendedTracks, tracks, genres, creators, listeningHistory, likedTracksList]);

  const filteredPersonalTracks = useMemo(() => {
    if (tasteFilter === 'all') return personalizedQueue.slice(0, 8);
    const fLower = tasteFilter.toLowerCase();
    const matched = personalizedQueue.filter(
      (t) =>
        t.artist.toLowerCase().includes(fLower) ||
        t.title.toLowerCase().includes(fLower) ||
        t.genre.toLowerCase().includes(fLower) ||
        t.album.toLowerCase().includes(fLower) ||
        fLower.includes(t.genre.toLowerCase())
    );
    return (matched.length > 0 ? matched : personalizedQueue).slice(0, 8);
  }, [personalizedQueue, tasteFilter]);

  const obsessedArtist = useMemo(
    () =>
      computeObsessedArtistProfile({
        listeningHistory,
        likedTracks: likedTracksList,
        recentlyPlayed,
        followedArtistIds,
        favoriteCreators: creators,
        circadianWindow: circadian.windowId,
      }),
    [listeningHistory, likedTracksList, recentlyPlayed, followedArtistIds, creators, circadian.windowId]
  );

  const [heroPortraitUrl, setHeroPortraitUrl] = useState<string>('');
  const [obsessedOfficialTracks, setObsessedOfficialTracks] = useState<Track[]>([]);
  const cachedObsessedPortrait = useArtistPortraitUrl(obsessedArtist?.artistName);

  useEffect(() => {
    const artistName = obsessedArtist?.artistName;
    if (!artistName) {
      setHeroPortraitUrl('');
      setObsessedOfficialTracks([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/music/artist-portrait?name=${encodeURIComponent(artistName)}&withTracks=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (typeof data.portraitUrl === 'string' && data.portraitUrl) {
          setHeroPortraitUrl(data.portraitUrl);
          primeArtistPortraitCache(artistName, data.portraitUrl);
        } else {
          setHeroPortraitUrl('');
        }
        if (Array.isArray(data.topTracks)) {
          setObsessedOfficialTracks(data.topTracks);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [obsessedArtist?.artistName]);

  const heroTrack = useMemo(() => {
    const pool = [...obsessedOfficialTracks, ...personalizedQueue, ...tracks];
    if (obsessedArtist?.artistName) {
      const cleanOfficialPick = pickCleanHeroTrackForArtist(pool, obsessedArtist.artistName);
      if (cleanOfficialPick) return cleanOfficialPick;
    }
    return (
      personalizedQueue.find(
        (t) => !/\b(masala|parody|tribute|karaoke|8d|mashup|megamix|type\s+beat)\b/i.test(t.title)
      ) ||
      personalizedQueue[0] ||
      tracks[0]
    );
  }, [obsessedOfficialTracks, personalizedQueue, tracks, obsessedArtist?.artistName]);

  const heroMatchesObsessed = useMemo(() => {
    if (!obsessedArtist?.artistName) return false;
    if (heroPortraitUrl || cachedObsessedPortrait) return true;
    if (!heroTrack?.artist) return false;
    const target = obsessedArtist.artistName.toLowerCase();
    return heroTrack.artist.toLowerCase().includes(target) || heroTrack.title.toLowerCase().includes(target);
  }, [obsessedArtist?.artistName, heroPortraitUrl, cachedObsessedPortrait, heroTrack]);

  const heroArt = heroPortraitUrl || cachedObsessedPortrait || heroTrack?.coverUrl || HERO_BANNER_IMAGE;
  const heroQueue = useMemo(() => {
    if (obsessedOfficialTracks.length > 0 && heroTrack) {
      return [heroTrack, ...obsessedOfficialTracks.filter((t) => t.id !== heroTrack.id), ...personalizedQueue];
    }
    return personalizedQueue;
  }, [obsessedOfficialTracks, heroTrack, personalizedQueue]);

  const spotlightList = useMemo(() => {
    const source = chartTracks.length > 0 ? chartTracks : tracks;
    const ranked = rankTracksForUserAdaptive(source, {
      favoriteGenres: genres,
      favoriteCreators: creators,
      listeningHistory,
      likedTracks: likedTracksList,
    });
    return filterDistinctTracks(filteredPersonalTracks, ranked).slice(0, 6);
  }, [chartTracks, tracks, genres, creators, listeningHistory, likedTracksList, filteredPersonalTracks]);

  const filterChips = useMemo(() => {
    const items = [...creators.slice(0, 3), ...genres.slice(0, 3)];
    return Array.from(new Set(items));
  }, [creators, genres]);

  const anchorRecent = recentlyPlayed[0];

  const handleOpenMemorySearch = () => {
    setSearchInitialMode('memory');
    setActiveTab('search');
  };

  const handleCreatorExplore = (creatorName: string) => {
    setSearchInitialMode('title');
    setSearchQueryInput(creatorName);
    setActiveTab('search');
    searchGlobalMusic(creatorName, 'all');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-12 sm:space-y-14 pb-36">
      <TasteEditorModal isOpen={isTasteModalOpen} onClose={() => setIsTasteModalOpen(false)} />

      {/* First-Time Listener Quick Start Bar (compact on mobile so hero stays above the fold) */}
      {!hideStarterCard && recentlyPlayed.length === 0 && !currentTrack && heroTrack && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: STUDIO_EASE }}
          className="zn-card-sheen bg-gradient-to-r from-[#1A1218] via-[#13131B] to-[#12121A] border border-[#FF3358]/28 rounded-2xl px-3.5 py-2.5 sm:px-6 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-4 shadow-[0_12px_40px_rgba(0,0,0,0.35)]"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] sm:text-xs font-semibold text-[#FF6B84]">
              {isBn ? 'নতুন এসেছেন? এক চাপে শুনুন' : 'New here? One-tap start'}
            </div>
            <h2 className="hidden sm:block font-display font-bold text-base sm:text-lg text-white">
              {isBn
                ? 'কোনো সেটিং ছাড়াই নিচের বাটনে চাপ দিয়ে গান চালু করুন — অথবা ১ মিনিটের গাইড দেখুন।'
                : 'Tap Play to start an instant music mix, or open the 1-minute visual guide.'}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => playTrack(heroTrack, heroQueue)}
              className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-3 sm:px-4 py-2 rounded-full text-xs flex items-center gap-1.5 cursor-pointer shadow-[0_6px_22px_rgba(255,51,88,0.34)] whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isBn ? 'শুনুন' : 'Play Mix'}</span>
            </motion.button>
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="hidden sm:inline-flex bg-white/[0.07] hover:bg-white/[0.13] text-white font-semibold px-4 py-2 rounded-full text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              {isBn ? 'কীভাবে চালাবো?' : 'How It Works'}
            </button>
            <button
              type="button"
              onClick={() => {
                setHideStarterCard(true);
                try {
                  localStorage.setItem('globalbeat_hide_starter_v1', '1');
                } catch {}
              }}
              aria-label="Dismiss starter guide"
              className="p-2 rounded-full text-[#9E9EA9] hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}

      {/* Jump Back In: Resumable Last Session Bar */}
      {resumableSession && !currentTrack && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: STUDIO_EASE }}
          className="zn-glass border border-white/[0.1] rounded-2xl p-3 sm:p-4 flex items-center justify-between gap-3 shadow-xl"
        >
          <button
            type="button"
            onClick={resumeLastSession}
            className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <CoverArt
              src={resumableSession.track.coverUrl}
              alt={resumableSession.track.title}
              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/[0.1]"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#FF6B84] flex items-center gap-1.5">
                <RotateCcw className="w-3 h-3" />
                <span>Pick up where you paused · {formatDuration(resumableSession.position)}</span>
              </div>
              <div
                data-no-translate="true"
                translate="no"
                className="text-sm font-bold text-white truncate group-hover:text-[#FF6B84] transition-colors"
              >
                {resumableSession.track.title} — {resumableSession.track.artist}
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={resumeLastSession}
              className="bg-[#FF3358] hover:bg-[#E6294B] text-white font-semibold px-4 py-2 rounded-full text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Resume</span>
            </motion.button>
            <button
              type="button"
              onClick={dismissResumeSession}
              aria-label="Dismiss resume prompt"
              className="p-2 rounded-full text-[#9E9EA9] hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}

      {/* Flagship Editorial Circadian Sanctuary Hero */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.52, ease: STUDIO_EASE }}
        className="relative rounded-[28px] overflow-hidden border border-white/[0.08] bg-[#0E0E15] shadow-[0_28px_80px_rgba(0,0,0,0.48)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-no-repeat bg-cover opacity-85"
          style={{ backgroundImage: circadian.glowGradient }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#FF3358]/[0.1] via-transparent to-[#0E0E15]/80"
        />
        <div
          aria-hidden="true"
          className="zn-ambient-blob pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#FF3358]/[0.16] blur-[90px]"
        />
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-9 lg:p-12 flex flex-col justify-between gap-7 relative z-10">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-medium text-[#E4E4EA] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[#FF6B84] font-semibold">
                    {circadian.greetingLabel} for {user?.displayName || 'Listener'}
                  </span>
                  {obsessedArtist && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span className="text-[#DCD6EE]">{obsessedArtist.moodTag}</span>
                    </>
                  )}
                  {genres.length > 0 && (
                    <>
                      <span aria-hidden="true" className="text-white/30">·</span>
                      <span className="text-[#A8A8B3]">{genres.slice(0, 2).join(' / ')}</span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#C5C5CE] hover:text-white transition-colors cursor-pointer"
                  title="View full Listening Report"
                >
                  <Flame className="w-3.5 h-3.5 text-[#FF3358]" />
                  <span>{todayStats.minutesToday}/{todayStats.goalMinutes}m today</span>
                  {weekReport.streakDays > 0 && (
                    <span className="text-[#9E9EA9]">· {weekReport.streakDays}d streak</span>
                  )}
                </button>
              </div>

              <h1 className="font-display text-[clamp(1.85rem,4.3vw,3.45rem)] font-extrabold text-[#F5F4F0] leading-[1.06] tracking-[-0.03em]">
                {heroMatchesObsessed && obsessedArtist
                  ? `Your room is tuned to ${obsessedArtist.artistName}.`
                  : `Settle in, ${user?.displayName || 'Listener'}.`}
              </h1>
              <p className="text-sm sm:text-[15px] text-[#B4B4C0] max-w-xl leading-relaxed">
                {heroMatchesObsessed && obsessedArtist ? obsessedArtist.behaviorSubtitle : circadian.moodSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => playTrack(heroTrack, heroQueue)}
                className="zn-card-sheen bg-gradient-to-r from-[#FF3358] to-[#E62348] text-white font-semibold px-6 py-3 rounded-full flex items-center gap-2.5 text-sm max-w-full cursor-pointer shadow-[0_10px_30px_rgba(255,51,88,0.34)]"
              >
                {currentTrack?.id === heroTrack?.id && isPlaying ? (
                  <EqualizerBars active barClassName="bg-white" className="h-3.5" />
                ) : (
                  <Play className="w-4 h-4 fill-current shrink-0" />
                )}
                <span className="truncate">
                  Play <span data-no-translate="true" translate="no">{heroTrack.title}</span>
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleOpenMemorySearch}
                className="bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.1] text-[#F5F4F0] font-medium px-5 py-3 rounded-full flex items-center gap-2 transition-colors text-xs sm:text-sm whitespace-nowrap cursor-pointer"
              >
                <Brain className="w-4 h-4 text-[#FF6B84]" />
                <span>Find a Song in Your Head</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setIsTasteModalOpen(true)}
                className="text-[#C5C5CE] hover:text-white font-medium px-3.5 py-2.5 rounded-full hover:bg-white/[0.06] flex items-center gap-1.5 transition-colors text-xs sm:text-sm whitespace-nowrap cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[#9E9EA9]" />
                <span>Tune Taste</span>
              </motion.button>
            </div>
          </div>

          <div className="lg:col-span-5 relative h-52 sm:h-72 lg:h-auto lg:min-h-[370px] overflow-hidden">
            <motion.div
              initial={{ scale: 1.07, opacity: 0.85 }}
              animate={{ scale: 1.02, opacity: 1 }}
              transition={{ duration: 0.9, ease: STUDIO_EASE }}
              className="w-full h-full"
            >
              <CoverArt
                src={heroArt}
                alt={heroMatchesObsessed && obsessedArtist ? obsessedArtist.artistName : heroTrack?.title || 'Personalized studio stage'}
                className="w-full h-full object-cover object-[50%_18%]"
              />
            </motion.div>
            <div className="hidden lg:block absolute inset-0 bg-gradient-to-l from-transparent via-[#0E0E15]/30 to-[#0E0E15]" />
            <div className="lg:hidden absolute inset-0 bg-gradient-to-b from-[#0E0E15] via-transparent to-[#0E0E15]/45" />
          </div>
        </div>
      </motion.section>

      {/* Native Sponsored Promotion Banner */}
      <StageReveal delay={0.04}>
        <PromoBanner />
      </StageReveal>

      {/* Live Community & Admin Approved Releases */}
      {approvedPlayableTracks.length > 0 && (
        <StageReveal>
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F4F0]">
                  {isBn ? 'কমিউনিটি ও অরিজিনাল ড্রপস' : 'Community & Original Drops'}
                </h2>
                <p className="text-xs sm:text-[13px] text-[#9696A3] mt-0.5">
                  {isBn
                    ? 'অ্যাডমিন অনুমোদিত শিল্পী ও ক্রিয়েটরদের নতুন লাইভ রিলিজ'
                    : 'Fresh approved audio & video releases published by creators and admins'}
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setActiveTab('studio')}
                className="px-4 py-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
              >
                {isBn ? 'আপনার গান জমা দিন' : 'Upload Yours'}
              </motion.button>
            </div>
            <div className="bg-[#0F0F15]/80 border border-white/[0.06] rounded-2xl p-2 sm:p-3">
              {approvedPlayableTracks.slice(0, 6).map((track, idx) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  index={idx}
                  queueContext={approvedPlayableTracks}
                />
              ))}
            </div>
          </section>
        </StageReveal>
      )}

      {/* MOOD & STATE RADIO CAPSULES */}
      <StageReveal>
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F4F0]">
                Soundtrack Your Current Mood
              </h2>
              <p className="text-xs sm:text-[13px] text-[#9696A3] mt-0.5">
                Tap how you feel right now for an endless, gapless stream matched to the moment
              </p>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={toggleAutoRadio}
              aria-pressed={isAutoRadioEnabled}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                isAutoRadioEnabled
                  ? 'bg-[#FF3358]/15 border-[#FF3358]/40 text-[#FF8599]'
                  : 'bg-white/[0.04] border-white/[0.08] text-[#9E9EA9] hover:text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Infinite Radio {isAutoRadioEnabled ? 'On' : 'Off'}</span>
            </motion.button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {MOOD_CAPSULES.map((capsule) => {
              const isSelected = activeMoodLabel === capsule.label;
              const isCircadianSuggested = circadian.recommendedMoodId === capsule.id;
              return (
                <motion.button
                  key={capsule.id}
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => launchMoodCapsule(capsule)}
                  className={`zn-card-sheen group text-left p-4 sm:p-5 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-[#1A131C] border-[#FF3358]/55 shadow-[0_12px_36px_rgba(255,51,88,0.16)]'
                      : 'bg-[#101016]/85 hover:bg-[#171721] border-white/[0.065] hover:border-white/[0.13]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-1.5 h-4 rounded-full shrink-0 opacity-85"
                        style={{ backgroundColor: capsule.accentColor }}
                      />
                      <span className="font-display font-bold text-[15px] text-white group-hover:text-[#FF8599] transition-colors truncate">
                        {capsule.label}
                      </span>
                      {isCircadianSuggested && (
                        <span className="text-[11px] font-medium text-[#FF6B84] shrink-0">
                          · Now
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#8E8E9B] truncate pl-3.5">{capsule.tagline}</p>
                  </div>
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#FF3358] text-white scale-105 shadow-[0_4px_16px_rgba(255,51,88,0.4)]'
                        : 'bg-white/[0.05] text-[#C5C5CE] group-hover:bg-[#FF3358] group-hover:text-white group-hover:scale-105'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      </StageReveal>

      {/* SMART 1-TAP CONTEXT ROUTINES */}
      <StageReveal>
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F4F0] flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[#FF3358]" />
                <span>{isBn ? 'সময় ও কাজ অনুযায়ী ১-ট্যাপ মোড' : 'Smart 1-Tap Daily Routines'}</span>
              </h2>
              <p className="text-xs sm:text-[13px] text-[#9696A3] mt-0.5">
                {isBn
                  ? 'এক চাপে অটোমেটিক গান, ব্যাকগ্রাউন্ড সাউন্ড এবং স্মুথ ক্রসফেড সেট হয়ে যাবে'
                  : 'Auto-tunes your radio, room ambience, and seamless DJ crossfade in one tap'}
              </p>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setIsJamModalOpen(true)}
              className="px-4 py-1.5 rounded-full text-xs font-semibold border bg-white/[0.045] hover:bg-white/[0.1] border-white/[0.09] text-[#E5E4DF] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-[#FF3358]" />
              <span>
                {jamRoom
                  ? `Jam · ${jamRoom.code}`
                  : isBn
                  ? 'বন্ধুদের সাথে একসাথে শুনুন'
                  : 'Start Jam Party'}
              </span>
            </motion.button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {CONTEXT_ROUTINES.map((routine) => {
              const title = isBn ? routine.titleBn : routine.titleEn;
              const subtitle = isBn ? routine.subtitleBn : routine.subtitleEn;
              const isActive = activeMoodLabel === title;
              return (
                <motion.button
                  key={routine.id}
                  type="button"
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => launchContextRoutine(routine)}
                  style={{
                    backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${routine.accentColor}22 0%, transparent 55%)`,
                  }}
                  className={`zn-card-sheen group text-left p-5 rounded-2xl border transition-all flex flex-col justify-between gap-5 cursor-pointer ${
                    isActive
                      ? 'bg-[#1A131C] border-[#FF3358]/55 shadow-[0_14px_34px_rgba(255,51,88,0.16)]'
                      : 'bg-[#101016]/90 hover:bg-[#171721] border-white/[0.065] hover:border-white/[0.14]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-[#A8A8B3]">
                      {routine.enableCrossfade ? 'DJ Crossfade' : 'Auto Mix'}
                    </div>
                    <h3 className="font-display font-bold text-base text-white group-hover:text-[#FF8599] transition-colors">
                      {title}
                    </h3>
                    <p className="text-xs text-[#9696A3] leading-relaxed">{subtitle}</p>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FF6B84] group-hover:translate-x-0.5 transition-transform">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isBn ? 'এখনই চালু করুন' : 'Launch Routine'}</span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      </StageReveal>

      {/* PERSONALIZED RECOMMENDATIONS */}
      <StageReveal>
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F4F0]">
                Handpicked for {user?.displayName || 'You'}
              </h2>
              <p className="text-xs sm:text-[13px] text-[#9696A3] mt-0.5 tabular-nums">
                {anchorRecent
                  ? `Adapting live to your recent listen (${anchorRecent.artist}) & taste`
                  : handpickedBasisLabel}
                {handpickedUpdatedAt
                  ? ` · Updated ${new Date(handpickedUpdatedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadPersonalizedRecommendations(user, { force: true })}
                className="text-xs font-semibold text-[#C5C5CE] hover:text-white px-3.5 py-1.5 rounded-full bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.08] whitespace-nowrap transition-colors cursor-pointer"
              >
                Refresh Mix
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={onOpenAIModal}
                className="text-xs font-semibold text-[#FF8599] hover:text-white px-3.5 py-1.5 rounded-full bg-[#FF3358]/12 hover:bg-[#FF3358]/24 border border-[#FF3358]/30 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI DJ</span>
              </motion.button>
            </div>
          </div>

          {filterChips.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {[{ id: 'all', label: 'All For You' }, ...filterChips.map((c) => ({ id: c, label: c }))].map(
                (chip) => {
                  const active = tasteFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setTasteFilter(chip.id)}
                      className={`relative px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active ? 'text-[#07070A] font-semibold' : 'text-[#9E9EA9] hover:text-white bg-white/[0.04] hover:bg-white/[0.08]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="home-taste-chip"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-full bg-white"
                        />
                      )}
                      <span className="relative z-10">{chip.label}</span>
                    </button>
                  );
                }
              )}
            </div>
          )}

          {isLoadingRecommendations && recommendedTracks.length === 0 ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2.5 bg-[#101016]/80 rounded-2xl border border-white/[0.06]">
              <Loader2 className="w-6 h-6 animate-spin text-[#FF3358]" />
              <p className="text-xs text-[#9E9EA9]">
                Curating your room from {creators.slice(0, 2).join(', ') || 'global catalogs'}...
              </p>
            </div>
          ) : (
            <div className="bg-[#0F0F15]/80 border border-white/[0.06] rounded-2xl p-2 sm:p-3">
              {filteredPersonalTracks.map((track, idx) => (
                <TrackRow
                  key={`rec-${track.id}`}
                  track={track}
                  index={idx}
                  queueContext={filteredPersonalTracks}
                />
              ))}
            </div>
          )}
        </section>
      </StageReveal>

      {/* Voices You Follow Strip */}
      {(creators.length > 0 || obsessedArtist) && (
        <StageReveal>
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F5F4F0]">Voices You Follow</h2>
                <p className="text-xs sm:text-[13px] text-[#9696A3] mt-0.5">
                  Tap any artist to step into their complete catalog
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTasteModalOpen(true)}
                className="text-xs font-semibold text-[#C5C5CE] hover:text-white whitespace-nowrap transition-colors cursor-pointer"
              >
                Manage artists
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {Array.from(
                new Set([
                  ...(obsessedArtist ? [obsessedArtist.artistName] : []),
                  ...creators,
                ])
              ).map((creator) => (
                <motion.button
                  key={creator}
                  type="button"
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => handleCreatorExplore(creator)}
                  className="group text-left bg-[#101016]/85 hover:bg-[#181822] border border-white/[0.065] hover:border-white/[0.14] rounded-2xl p-3 transition-colors flex items-center gap-3 cursor-pointer"
                >
                  <ArtistPortrait
                    artistName={creator}
                    className="w-11 h-11 rounded-full object-cover object-top shrink-0 ring-1 ring-white/[0.1]"
                    fallbackTextClassName="text-xs"
                  />
                  <div className="min-w-0">
                    <div
                      data-no-translate="true"
                      translate="no"
                      className="text-xs font-semibold text-white group-hover:text-[#FF6B84] transition-colors truncate"
                    >
                      {creator}
                    </div>
                    <div className="text-[11px] text-[#828290] truncate">Open catalog</div>
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        </StageReveal>
      )}

      {/* Recently Heard */}
      {recentlyPlayed.length > 0 && (
        <StageReveal>
          <section className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F5F4F0]">Recently Heard</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">
              {recentlyPlayed.slice(0, 5).map((track) => (
                <motion.button
                  key={track.id}
                  type="button"
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => playTrack(track, recentlyPlayed)}
                  className="group text-left bg-[#101016]/80 hover:bg-[#171721] border border-white/[0.06] hover:border-white/[0.13] rounded-2xl p-3 transition-colors cursor-pointer"
                >
                  <div className="relative aspect-square rounded-xl overflow-hidden mb-3">
                    <CoverArt
                      src={track.coverUrl}
                      alt={track.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full bg-[#FF3358] text-white flex items-center justify-center shadow-lg opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div
                    data-no-translate="true"
                    translate="no"
                    className="font-semibold text-sm text-[#F5F4F0] truncate"
                  >
                    {track.title}
                  </div>
                  <div
                    data-no-translate="true"
                    translate="no"
                    className="text-xs text-[#8E8E9B] truncate mt-0.5"
                  >
                    {track.artist}
                  </div>
                </motion.button>
              ))}
            </div>
          </section>
        </StageReveal>
      )}

      {/* Weekly Listening Report */}
      <StageReveal>
        <WeeklyReportCard compact />
      </StageReveal>

      {/* Live Global Trending */}
      <StageReveal>
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F4F0]">
                World Pulse Right Now
              </h2>
              <p className="text-xs sm:text-[13px] text-[#9696A3] mt-0.5 tabular-nums">
                {chartsSourceLabel}
                {chartsUpdatedAt
                  ? ` · Updated ${new Date(chartsUpdatedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className="group text-xs font-semibold text-[#C5C5CE] hover:text-white flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
            >
              <span>Explore charts</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          <div className="bg-[#0F0F15]/80 border border-white/[0.06] rounded-2xl p-2 sm:p-3">
            {spotlightList.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} queueContext={spotlightList} />
            ))}
          </div>
        </section>
      </StageReveal>

      {/* Curated Editorial Playlists */}
      <StageReveal>
        <section className="space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5F4F0]">
            Collections Worth Keeping
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {playlists.map((pl) => (
              <motion.button
                key={pl.id}
                type="button"
                whileHover={{ y: -5 }}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_SNAPPY}
                onClick={() => {
                  setSelectedPlaylistDetail(pl);
                  setActiveTab('playlist');
                }}
                className="zn-card-sheen group text-left bg-[#101016]/85 hover:bg-[#171721] border border-white/[0.065] hover:border-white/[0.14] rounded-2xl p-4 transition-colors flex flex-col cursor-pointer"
              >
                <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden mb-4">
                  <CoverArt
                    src={pl.coverUrl}
                    alt={pl.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  <div className="absolute right-3 bottom-3 w-10 h-10 rounded-full bg-[#FF3358] text-white flex items-center justify-center shadow-lg opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </div>
                </div>
                <h3 className="font-display font-bold text-base text-[#F5F4F0] group-hover:text-[#FF8599] transition-colors">
                  {pl.title}
                </h3>
                <p className="text-xs text-[#9696A3] mt-1 line-clamp-2 leading-relaxed">
                  {pl.description}
                </p>
                <div className="mt-4 pt-3 border-t border-white/[0.065] flex items-center justify-between text-xs text-[#7A7A86] tabular-nums w-full">
                  <span>
                    {pl.trackIds.length} tracks · {pl.creatorName}
                  </span>
                  <span>{formatCompactCount(pl.likesCount)} likes</span>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      </StageReveal>

      {/* Brand Philosophy */}
      <StageReveal>
        <section
          aria-labelledby="brand-philosophy-heading"
          className="zn-stage-surface relative overflow-hidden rounded-[28px] border border-white/[0.075] p-7 sm:p-10 lg:p-12"
        >
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#FF6B84] uppercase">
                Music · Discovery · Experience
              </p>
              <div className="space-y-1">
                <div className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                  ZUNELORA
                </div>
                <p className="text-sm sm:text-base font-medium text-[#D4D4DC]">
                  Beyond the Sound.
                </p>
              </div>
              <div className="w-12 h-px bg-white/[0.16]" />
              <p className="font-display text-lg sm:text-xl font-bold text-[#F5F4F0] leading-snug">
                More than a place to listen. A place to feel.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-4 lg:pl-10 lg:border-l lg:border-white/[0.07]">
              <h2
                id="brand-philosophy-heading"
                className="font-display text-xl sm:text-2xl font-bold text-[#F5F4F0] tracking-tight"
              >
                The Brand Philosophy
              </h2>
              <div className="space-y-3.5 text-sm sm:text-[15px] text-[#C5C5CE] leading-relaxed max-w-2xl">
                <p>
                  Music is more than something we hear. It is something we feel, remember, and carry with us.
                </p>
                <p>
                  ZUNELORA was imagined around one simple belief: every sound has the power to create a feeling, every melody has a story, and every listener has a world of their own.
                </p>
                <p>
                  We bring music, discovery, and people together in one beautiful experience.
                </p>
              </div>
              <p className="pt-4 border-t border-white/[0.07] font-display text-base sm:text-lg font-bold text-white tracking-tight">
                Not just music. A world beyond sound.
              </p>
            </div>
          </div>
        </section>
      </StageReveal>
    </div>
  );
};
