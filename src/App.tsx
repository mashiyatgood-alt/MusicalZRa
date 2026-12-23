import React, { useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { MusicProvider, useMusic } from './context/MusicContext';
import { StudioProvider, useStudio } from './context/StudioContext';
import { Sidebar } from './components/Sidebar';
import { Navbar } from './components/Navbar';
import { PlayerBar } from './components/PlayerBar';
import { MobileNav } from './components/MobileNav';
import { AuthModal } from './components/AuthModal';
import { AIPromptModal } from './components/AIPromptModal';
import { CinemaPlayerModal } from './components/CinemaPlayerModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BeginnerGuideModal } from './components/BeginnerGuideModal';
import { JamModal } from './components/JamModal';
import { DrivingModeModal } from './components/DrivingModeModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdBreakOverlay } from './components/AdBreakOverlay';
import { PromoPopupModal } from './components/PromoPopupModal';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import { AdminDashboardShell } from './components/admin/AdminDashboardShell';
import { AmbientStageGlow, SPRING_SNAPPY, STUDIO_EASE } from './components/MotionPrimitives';

import { Home } from './pages/Home';
import { Search } from './pages/Search';
import { Explore } from './pages/Explore';
import { Library } from './pages/Library';
import { Profile } from './pages/Profile';
import { Studio } from './pages/Studio';
import { TrackDetail } from './pages/TrackDetail';
import { PlaylistDetail } from './pages/PlaylistDetail';
import { ArtistDetail } from './pages/ArtistDetail';
import { ShareModal } from './components/ShareModal';

const MainContent: React.FC = () => {
  const {
    activeTab,
    selectedTrackDetail,
    selectedPlaylistDetail,
    selectedArtistId,
    sharingTrack,
    closeShareModal,
    isCinemaOpen,
    playbackMode,
    videoBlockedNotice,
    offlineError,
    clearOfflineError,
    toastMessage,
    dismissToast,
    currentTrack,
    isPlaying,
    togglePlay,
    setExternalPlaybackHold,
    resumeHeldPlayback,
    setAllowHypeSignals,
    showToast,
    uiLang,
    sleepTimerMode,
    isDrivingMode,
  } = useMusic();
  const { checkAndTriggerAdBreak, activeAdBreak, isAdmin, staffRole, myUserStatus, platformConfig } =
    useStudio();
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const mainRef = React.useRef<HTMLElement | null>(null);
  const lastAdCheckedTrackRef = React.useRef<string | null>(null);
  const isPlayingRef = React.useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const prevStaffRoleRef = React.useRef<string | null | undefined>(undefined);
  const prevModKeyRef = React.useRef<string | undefined>(undefined);

  // Sync admin hype-signals flag into MusicContext in real time
  React.useEffect(() => {
    setAllowHypeSignals(platformConfig.allowHypeSignals !== false);
  }, [platformConfig.allowHypeSignals]);

  // Synchronize external playback hold whenever an ad break is open or closed
  React.useEffect(() => {
    setExternalPlaybackHold(Boolean(activeAdBreak));
  }, [Boolean(activeAdBreak)]);

  // Live toast alert when user's verification badge, account status, or staff role changes in real time
  React.useEffect(() => {
    if (prevStaffRoleRef.current === undefined) {
      prevStaffRoleRef.current = staffRole;
      return;
    }
    if (prevStaffRoleRef.current !== staffRole) {
      if (staffRole) {
        showToast(
          uiLang === 'bn'
            ? `আপনার অ্যাকাউন্টে "${staffRole.replace('_', ' ')}" অ্যাক্সেস যুক্ত হয়েছে!`
            : `Live update: ${staffRole.replace('_', ' ')} dashboard access granted!`
        );
      } else {
        showToast(
          uiLang === 'bn'
            ? 'আপনার স্টাফ/অ্যাডমিন অ্যাক্সেস সরানো হয়েছে।'
            : 'Staff access permissions were updated.'
        );
      }
      prevStaffRoleRef.current = staffRole;
    }
  }, [staffRole, uiLang]);

  React.useEffect(() => {
    if (!myUserStatus) {
      prevModKeyRef.current = undefined;
      return;
    }
    const key = `${myUserStatus.isVerified}:${myUserStatus.status}:${myUserStatus.publicReason}`;
    if (prevModKeyRef.current === undefined) {
      prevModKeyRef.current = key;
      return;
    }
    if (prevModKeyRef.current !== key) {
      prevModKeyRef.current = key;
      if (myUserStatus.status === 'suspended') {
        showToast(
          uiLang === 'bn'
            ? 'সতর্কতা: অ্যাডমিন আপনার আপলোড সুবিধা স্থগিত করেছেন।'
            : `Account uploads suspended${myUserStatus.publicReason ? `: ${myUserStatus.publicReason}` : '.'}`
        );
      } else if (myUserStatus.status === 'warned') {
        showToast(
          uiLang === 'bn'
            ? `অ্যাডমিন সতর্কবার্তা: ${myUserStatus.publicReason || 'গাইডলাইন অনুসরণ করুন।'}`
            : `Admin warning${myUserStatus.publicReason ? `: ${myUserStatus.publicReason}` : ''}`
        );
      } else if (myUserStatus.isVerified) {
        showToast(
          uiLang === 'bn'
            ? 'অভিনন্দন! আপনার ক্রিয়েটর অ্যাকাউন্ট ভেরিফাইড হয়েছে।'
            : 'Your creator account has been verified by Admin!'
        );
      }
    }
  }, [myUserStatus, uiLang]);

  // Immediately stop any active consumer stream when an Admin signs in
  React.useEffect(() => {
    if (isAdmin && isPlayingRef.current) {
      togglePlay();
    }
  }, [isAdmin]);

  // Trigger skippable audio/video pre-roll ads between songs while holding async track playback until ad ends
  React.useEffect(() => {
    if (isAdmin) return;
    const trackId = currentTrack?.id || null;
    if (!trackId || trackId === lastAdCheckedTrackRef.current) return;
    lastAdCheckedTrackRef.current = trackId;

    const triggered = checkAndTriggerAdBreak({
      playbackMode,
      trackGenre: currentTrack?.genre,
      sleepTimerActive: Boolean(sleepTimerMode),
      isDrivingMode,
      onResume: () => {
        resumeHeldPlayback();
      },
    });

    if (triggered) {
      setExternalPlaybackHold(true);
    }
  }, [currentTrack?.id]);

  React.useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab, selectedTrackDetail?.id, selectedPlaylistDetail?.id, selectedArtistId]);

  const pageTransitionKey = `${activeTab}:${selectedTrackDetail?.id || ''}:${selectedPlaylistDetail?.id || ''}:${selectedArtistId || ''}`;

  const renderTab = () => {
    switch (activeTab) {
      case 'home':
        return <Home onOpenAIModal={() => setIsAIModalOpen(true)} />;
      case 'search':
        return <Search onOpenAIModal={() => setIsAIModalOpen(true)} />;
      case 'explore':
        return <Explore />;
      case 'studio':
        return <Studio />;
      case 'library':
        return <Library />;
      case 'profile':
        return <Profile />;
      case 'track-detail':
        return <TrackDetail />;
      case 'playlist':
        return <PlaylistDetail />;
      case 'artist':
        return <ArtistDetail />;
      default:
        return <Home onOpenAIModal={() => setIsAIModalOpen(true)} />;
    }
  };

  const showVideoFrame =
    isCinemaOpen && playbackMode === 'video' && !videoBlockedNotice;

  // Dedicated Next-Level Admin Workspace: completely unmounts consumer player, feed, search, jam, and streaming UI
  if (isAdmin) {
    return <AdminDashboardShell />;
  }

  // Maintenance Mode Gate for non-admin listeners
  if (platformConfig.maintenanceMode) {
    return <MaintenanceScreen />;
  }

  return (
    <div className="relative flex h-screen bg-[#07070A] text-[#F5F4F0] overflow-hidden">
      <AmbientStageGlow />

      <AuthModal />
      <BeginnerGuideModal />
      <JamModal />
      <DrivingModeModal />
      <PromoPopupModal />
      <AdBreakOverlay />
      <ShareModal track={sharingTrack} isOpen={Boolean(sharingTrack)} onClose={closeShareModal} />
      <AIPromptModal isOpen={isAIModalOpen} onClose={() => setIsAIModalOpen(false)} />
      <CinemaPlayerModal />

      <AnimatePresence>
        {offlineError && (
          <motion.div
            key="offline-error"
            role="alert"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            className="fixed bottom-32 md:bottom-24 left-3 right-3 sm:left-auto sm:right-5 z-[70] max-w-sm zn-glass border border-[#FF3358]/45 text-[#F5F4F0] text-xs px-4 py-3 rounded-2xl shadow-2xl flex items-center justify-between gap-3"
          >
            <span>{offlineError}</span>
            <button
              type="button"
              onClick={clearOfflineError}
              className="text-[#FF6B84] font-semibold hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toastMessage && !offlineError && (
          <motion.div
            key="toast-message"
            role="status"
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={dismissToast}
            className={`fixed left-1/2 -translate-x-1/2 z-[70] max-w-[calc(100vw-1.5rem)] truncate zn-glass border border-white/[0.14] text-[#F5F4F0] text-xs font-medium px-4 py-2.5 rounded-full shadow-[0_14px_38px_rgba(0,0,0,0.6)] cursor-pointer ${
              currentTrack ? 'bottom-32 md:bottom-24' : 'bottom-[70px] md:bottom-6'
            }`}
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent YouTube Full-Length Engine Host: hidden off-screen in Audio Mode, pixel-locked inside Cinema Stage slot in Video Mode */}
      <div
        id="globalbeat-yt-stage"
        style={
          showVideoFrame
            ? {
                position: 'fixed',
                top: '0px',
                left: '0px',
                width: '320px',
                height: '180px',
                opacity: 0,
                pointerEvents: 'none',
                zIndex: 55,
                borderRadius: '15px',
                overflow: 'hidden',
                willChange: 'transform',
              }
            : {
                position: 'fixed',
                top: '0px',
                left: '-9999px',
                width: '320px',
                height: '240px',
                opacity: 0,
                pointerEvents: 'none',
                zIndex: -1,
              }
        }
      >
        <div id="globalbeat-yt-embed" className="w-full h-full" />
      </div>

      <Sidebar onOpenAIModal={() => setIsAIModalOpen(true)} />

      <div className="relative z-10 flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Navbar onOpenAIModal={() => setIsAIModalOpen(true)} />
        <AnnouncementBanner />
        <OfflineIndicator />

        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 pt-4 pb-36 sm:px-6 sm:pt-6 sm:pb-36 md:pb-28 lg:px-10 lg:pt-8"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={pageTransitionKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: STUDIO_EASE }}
            >
              {renderTab()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <MobileNav />
      <PlayerBar />
    </div>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <MusicProvider>
          <StudioProvider>
            <MainContent />
          </StudioProvider>
        </MusicProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
