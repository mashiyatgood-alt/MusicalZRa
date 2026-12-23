import React from 'react';
import { motion } from 'motion/react';
import { useMusic } from '../context/MusicContext';
import { useStudio } from '../context/StudioContext';
import { Home, Search, Library, Sparkles, ListMusic, Compass, Disc3, User, Upload } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { SPRING_SNAPPY } from './MotionPrimitives';

export const Sidebar: React.FC<{ onOpenAIModal: () => void }> = ({ onOpenAIModal }) => {
  const {
    activeTab,
    setActiveTab,
    playlists,
    selectedPlaylistDetail,
    setSelectedPlaylistDetail,
    setSelectedTrackDetail,
    setSearchInitialMode,
    offlineRecords,
    isPlaying,
  } = useMusic();
  const { isAdmin, pendingCount } = useStudio();

  const navItems = [
    { id: 'home', label: 'Discover', icon: Home },
    { id: 'search', label: 'Global Search', icon: Search },
    { id: 'explore', label: 'Top Charts', icon: Compass },
    { id: 'studio', label: isAdmin ? 'Admin Studio' : 'Upload Music', icon: Upload },
    { id: 'library', label: 'Your Library', icon: Library },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const navigate = (tabId: string) => {
    if (tabId === 'search') {
      setSearchInitialMode('title');
    }
    setActiveTab(tabId);
    setSelectedPlaylistDetail(null);
    setSelectedTrackDetail(null);
  };

  return (
    <aside className="relative z-20 md:w-56 lg:w-64 bg-[#0B0B10]/90 backdrop-blur-xl border-r border-white/[0.065] flex-col h-screen select-none shrink-0 hidden md:flex">
      <div className="px-5 h-16 flex items-center gap-3 border-b border-white/[0.055]">
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => navigate('home')}
          aria-label="ZUNELORA Home"
          className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF3358] to-[#D91B42] flex items-center justify-center text-white shrink-0 shadow-[0_6px_20px_rgba(255,51,88,0.34)] cursor-pointer"
        >
          <Disc3 className={`w-4.5 h-4.5 ${isPlaying ? 'zn-spin-vinyl' : ''}`} />
        </motion.button>
        <div className="min-w-0 leading-tight">
          <span className="block font-display font-extrabold text-[19px] tracking-tight text-[#F5F4F0] whitespace-nowrap leading-none">
            ZUNELORA
          </span>
          <span className="block text-[10px] tracking-[0.06em] text-[#8E8E9B] whitespace-nowrap mt-1 leading-none">
            Beyond the Sound.
          </span>
        </div>
      </div>

      <nav className="p-3 space-y-0.5" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => navigate(item.id)}
              className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isActive ? 'text-white' : 'text-[#9696A3] hover:text-white'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-xl bg-white/[0.085] border border-white/[0.07]"
                />
              )}
              <Icon
                className={`relative z-10 w-4 h-4 shrink-0 transition-colors ${
                  isActive ? 'text-[#FF3358]' : ''
                }`}
              />
              <span className="relative z-10 flex-1 text-left">{item.label}</span>
              {item.id === 'library' && offlineRecords.length > 0 && (
                <span className="relative z-10 font-mono text-[11px] tabular-nums text-[#9E9EA9]">
                  {offlineRecords.length}
                </span>
              )}
              {item.id === 'studio' && isAdmin && pendingCount > 0 && (
                <span className="relative z-10 px-1.5 py-0.5 rounded-md bg-[#FF3358] text-[10px] font-bold font-mono tabular-nums text-white shadow-[0_2px_10px_rgba(255,51,88,0.4)]">
                  {pendingCount}
                </span>
              )}
            </motion.button>
          );
        })}
      </nav>

      <div className="px-3 py-2 space-y-2">
        <motion.button
          type="button"
          whileHover={{ y: -1 }}
          whileTap={{ scale: 0.98 }}
          onClick={onOpenAIModal}
          className="zn-card-sheen w-full bg-gradient-to-r from-[#1A1318] via-[#17141F] to-[#14141D] hover:border-[#FF3358]/40 border border-white/[0.09] text-[#F5F4F0] font-semibold py-2.5 px-3.5 rounded-xl flex items-center gap-2.5 transition-colors text-sm whitespace-nowrap cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[#FF3358] shrink-0" />
          <span>AI DJ Curator</span>
        </motion.button>
        <PWAInstallButton />
      </div>

      <div className="mt-4 px-5 pt-4 border-t border-white/[0.055] flex-1 overflow-y-auto pb-28">
        <div className="text-[11px] font-semibold text-[#7A7A86] mb-2.5 tracking-wide">
          Playlists
        </div>
        <div className="space-y-0.5">
          {playlists.map((pl) => {
            const isSelected = activeTab === 'playlist' && selectedPlaylistDetail?.id === pl.id;
            return (
              <motion.button
                key={pl.id}
                type="button"
                whileHover={{ x: 3 }}
                onClick={() => {
                  setSelectedPlaylistDetail(pl);
                  setSelectedTrackDetail(null);
                  setActiveTab('playlist');
                }}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-[13px] truncate transition-colors flex items-center gap-2.5 cursor-pointer ${
                  isSelected
                    ? 'bg-white/[0.08] text-white font-semibold'
                    : 'text-[#9696A3] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <ListMusic
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSelected ? 'text-[#FF3358]' : 'text-[#6A6A76]'
                  }`}
                />
                <span className="truncate">{pl.title}</span>
              </motion.button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
