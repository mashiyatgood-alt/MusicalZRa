import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useMusic } from '../context/MusicContext';
import { Search, LogOut, Disc3, Sparkles, X, HelpCircle, Mic, Square, Loader2, Users } from 'lucide-react';
import { CoverArt } from './CoverArt';
import { PWAInstallButton } from './PWAInstallButton';
import { LanguagePicker } from './LanguagePicker';
import { STUDIO_EASE } from './MotionPrimitives';
import {
  startVoiceRecognition,
  VoiceCaptureStage,
  VoiceSessionController,
} from '../utils/voiceSearch';

export const Navbar: React.FC<{ onOpenAIModal: () => void }> = ({ onOpenAIModal }) => {
  const {
    user,
    logout,
    activeTab,
    setActiveTab,
    setSelectedPlaylistDetail,
    setSelectedTrackDetail,
    searchQueryInput,
    setSearchQueryInput,
    setSearchInitialMode,
    searchGlobalMusic,
    uiLang,
    setIsGuideOpen,
    jamRoom,
    setIsJamModalOpen,
    isPlaying,
  } = useMusic();

  const isBn = uiLang === 'bn';

  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [voiceStage, setVoiceStage] = useState<VoiceCaptureStage | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const voiceControllerRef = useRef<VoiceSessionController | null>(null);

  useEffect(() => {
    return () => {
      voiceControllerRef.current?.cancel();
    };
  }, []);

  const handleVoiceToggle = () => {
    if (voiceStage === 'listening') {
      voiceControllerRef.current?.stopAndTranscribe();
      return;
    }
    if (voiceStage === 'transcribing') {
      return;
    }

    setVoiceNotice(null);
    setVoiceStage('listening');
    voiceControllerRef.current = startVoiceRecognition({
      lang: 'auto',
      onStageChange: (stage) => {
        setVoiceStage(stage);
      },
      onResult: (transcript) => {
        setSearchQueryInput(transcript);
        setSelectedPlaylistDetail(null);
        setSelectedTrackDetail(null);
        setSearchInitialMode('title');
        setActiveTab('search');
        setShowMobileSearch(false);
        searchGlobalMusic(transcript, 'all');
      },
      onError: (msg) => {
        setVoiceNotice(msg);
      },
      onEnd: () => {
        setVoiceStage(null);
        voiceControllerRef.current = null;
      },
    });
  };

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQueryInput.trim()) return;
    setSelectedPlaylistDetail(null);
    setSelectedTrackDetail(null);
    setSearchInitialMode('title');
    setActiveTab('search');
    setShowMobileSearch(false);
    searchGlobalMusic(searchQueryInput, 'all');
  };

  const micIcon =
    voiceStage === 'transcribing' ? (
      <Loader2 className="w-4 h-4 animate-spin text-[#FF3358]" />
    ) : voiceStage === 'listening' ? (
      <Square className="w-3.5 h-3.5 fill-current" />
    ) : (
      <Mic className="w-4 h-4" />
    );

  return (
    <header className="zn-glass border-b border-white/[0.065] sticky top-0 z-30 shrink-0">
      <div className="h-14 sm:h-16 px-2.5 sm:px-6 lg:px-10 flex items-center justify-between gap-1.5 sm:gap-5">
        {/* Mobile Brand */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={() => {
            setActiveTab('home');
            setSelectedPlaylistDetail(null);
            setSelectedTrackDetail(null);
          }}
          className="flex items-center gap-2 md:hidden shrink-0 cursor-pointer"
          aria-label="Go to Home"
        >
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#FF3358] to-[#D91B42] flex items-center justify-center text-white shadow-[0_4px_12px_rgba(255,51,88,0.3)]">
            <Disc3 className={`w-4 h-4 ${isPlaying ? 'zn-spin-vinyl' : ''}`} />
          </div>
          <span className="font-display font-extrabold text-sm tracking-tight text-[#F5F4F0] whitespace-nowrap">
            ZUNELORA
          </span>
        </motion.button>

        {/* Global Search Bar (hidden on Search page to avoid duplicate inputs) */}
        {activeTab !== 'search' ? (
        <form
          onSubmit={handleQuickSearch}
          className="hidden sm:flex flex-1 max-w-xl items-center gap-2 bg-white/[0.045] hover:bg-white/[0.065] focus-within:bg-[#13131A] border border-white/[0.08] focus-within:border-[#FF3358]/65 focus-within:shadow-[0_0_0_3px_rgba(255,51,88,0.12)] rounded-full pl-4 pr-1.5 py-1 min-w-0 transition-all duration-200"
        >
          <label htmlFor="topbar-global-search" className="sr-only">
            Search any song or artist worldwide
          </label>
          <Search className="w-4 h-4 text-[#828290] shrink-0" />
          <input
            id="topbar-global-search"
            type="search"
            value={searchQueryInput}
            onChange={(e) => setSearchQueryInput(e.target.value)}
            placeholder={
              voiceStage === 'listening'
                ? isBn
                  ? 'যেকোনো ভাষায় বলুন (শেষ হলে আবার চাপুন)...'
                  : 'Speak in any language (tap stop when done)...'
                : voiceStage === 'transcribing'
                ? isBn
                  ? 'ভয়েস বুঝে নিচ্ছি...'
                  : 'Processing your voice...'
                : isBn
                ? 'যেকোনো গান বা শিল্পীর নাম লিখে বা মুখে বলুন...'
                : 'Search songs, artists, or speak with mic...'
            }
            className="flex-1 min-w-0 bg-transparent py-1.5 text-[13px] text-[#F5F4F0] placeholder-[#737382] focus:outline-none"
          />
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={handleVoiceToggle}
            disabled={voiceStage === 'transcribing'}
            aria-label={isBn ? 'মুখে বলে গান খুঁজুন' : 'Voice search in any language'}
            title={
              voiceStage === 'listening'
                ? isBn
                  ? 'বলা শেষ হলে চাপুন'
                  : 'Tap to finish speaking'
                : isBn
                ? 'যেকোনো ভাষায় মুখে বলে খুঁজুন'
                : 'Voice Search (All Languages)'
            }
            className={`p-1.5 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
              voiceStage === 'listening'
                ? 'bg-[#FF3358] text-white'
                : 'text-[#9E9EA9] hover:text-white hover:bg-white/[0.08]'
            }`}
          >
            {micIcon}
          </motion.button>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.95 }}
            className="bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold px-4 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isBn ? 'খুঁজুন' : 'Search'}
          </motion.button>
        </form>
        ) : (
          <div className="hidden sm:block flex-1" />
        )}

        <div className="flex items-center gap-1 sm:gap-2 shrink-0 ml-auto">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => setIsJamModalOpen(true)}
            aria-label={isBn ? 'বন্ধুদের সাথে একসাথে গান শুনুন (Jam Party)' : 'Live Listening Party (Jam Room)'}
            title={isBn ? 'একসাথে শুনুন (Jam)' : 'Live Jam Party'}
            className={`p-1.5 sm:px-3 sm:py-1.5 rounded-full cursor-pointer min-w-[34px] min-h-[34px] sm:min-h-[36px] flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap border transition-colors ${
              jamRoom
                ? 'bg-[#FF3358]/18 border-[#FF3358]/45 text-[#FF8599]'
                : 'bg-white/[0.045] hover:bg-white/[0.09] border-white/[0.08] text-[#D4D4DC] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#FF3358]" />
            <span className="hidden lg:inline">
              {jamRoom ? `Jam · ${jamRoom.code}` : isBn ? 'একসাথে শুনুন' : 'Jam Party'}
            </span>
          </motion.button>
          <LanguagePicker compact />
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => setIsGuideOpen(true)}
            aria-label={isBn ? 'কীভাবে ব্যবহার করবেন গাইড দেখুন' : 'Open Beginner Guide'}
            title={isBn ? 'সহজ গাইড' : 'How to use'}
            className="hidden sm:flex bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.08] text-[#D4D4DC] hover:text-white p-1.5 sm:px-3 sm:py-1.5 rounded-full cursor-pointer min-w-[34px] min-h-[34px] sm:min-h-[36px] items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#FF3358]" />
            <span className="hidden lg:inline">{isBn ? 'সহজ গাইড' : 'Guide'}</span>
          </motion.button>
          <button
            type="button"
            onClick={() => setShowMobileSearch((v) => !v)}
            className="sm:hidden p-2 rounded-full bg-white/[0.05] border border-white/[0.09] text-[#F5F4F0] cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
            aria-label={showMobileSearch ? 'Close search bar' : 'Open Global Search'}
          >
            {showMobileSearch ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenAIModal}
            className="hidden sm:flex md:hidden bg-white/[0.05] border border-white/[0.09] text-[#F5F4F0] p-2 rounded-full cursor-pointer min-w-[36px] min-h-[36px] items-center justify-center"
            aria-label="Open AI DJ"
          >
            <Sparkles className="w-4 h-4 text-[#FF3358]" />
          </button>
          <div className="hidden sm:block md:hidden">
            <PWAInstallButton compact />
          </div>

          {user && (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setSelectedPlaylistDetail(null);
                  setSelectedTrackDetail(null);
                  setActiveTab('profile');
                }}
                aria-label={`Open ${user.displayName} profile`}
                className="flex items-center gap-2 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] p-0.5 sm:py-1 sm:px-1.5 sm:pr-3 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CoverArt
                  src={user.avatarUrl}
                  alt={user.displayName}
                  className="w-7 h-7 rounded-full object-cover shrink-0"
                />
                <span className="text-xs font-semibold text-[#F5F4F0] hidden sm:inline max-w-[120px] truncate">
                  {user.displayName}
                </span>
              </motion.button>
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="hidden sm:flex p-2 rounded-full text-[#9E9EA9] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer min-w-[36px] min-h-[36px] items-center justify-center"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Expandable Mobile Search Row */}
      <AnimatePresence>
        {showMobileSearch && (
          <motion.form
            onSubmit={handleQuickSearch}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: STUDIO_EASE }}
            className="sm:hidden px-3 pb-3 flex items-center gap-2"
          >
            <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-[#13131A] border border-white/[0.1] focus-within:border-[#FF3358] rounded-full pl-3.5 pr-1.5 py-1">
              <Search className="w-4 h-4 text-[#73737E] shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchQueryInput}
                onChange={(e) => setSearchQueryInput(e.target.value)}
                placeholder={
                  voiceStage === 'listening'
                    ? isBn
                      ? 'শুনছি, বলুন...'
                      : 'Listening...'
                    : voiceStage === 'transcribing'
                    ? isBn
                      ? 'বুঝে নিচ্ছি...'
                      : 'Transcribing...'
                    : isBn
                    ? 'যেকোনো গান বা শিল্পী খুঁজুন...'
                    : 'Search any song or artist...'
                }
                className="flex-1 min-w-0 bg-transparent py-1 text-sm text-[#F5F4F0] placeholder-[#6B6B76] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleVoiceToggle}
                disabled={voiceStage === 'transcribing'}
                aria-label={isBn ? 'মুখে বলে গান খুঁজুন' : 'Voice search'}
                className={`p-1.5 rounded-full shrink-0 cursor-pointer ${
                  voiceStage === 'listening' ? 'bg-[#FF3358] text-white' : 'text-[#9E9EA9] hover:text-white'
                }`}
              >
                {micIcon}
              </button>
            </div>
            <button
              type="submit"
              className="bg-[#FF3358] hover:bg-[#E6294B] text-white text-xs font-semibold px-4 py-2.5 rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isBn ? 'খুঁজুন' : 'Search'}
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Voice Search Permission / Status Helper Notice */}
      <AnimatePresence>
        {voiceNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="px-3 sm:px-6 lg:px-10 pb-2.5 flex items-center justify-between gap-2 text-xs text-[#FF8599]"
          >
            <span>{voiceNotice}</span>
            <button
              type="button"
              onClick={() => setVoiceNotice(null)}
              className="text-white/70 hover:text-white underline cursor-pointer shrink-0"
            >
              {isBn ? 'বন্ধ' : 'Dismiss'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
