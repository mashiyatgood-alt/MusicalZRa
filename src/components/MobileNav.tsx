import React from 'react';
import { motion } from 'motion/react';
import { useMusic } from '../context/MusicContext';
import { Home, Search, Compass, Library, User, Upload } from 'lucide-react';
import { SPRING_SNAPPY } from './MotionPrimitives';

export const MobileNav: React.FC = () => {
  const { activeTab, setActiveTab, setSelectedPlaylistDetail, setSelectedTrackDetail, uiLang } = useMusic();

  const isBn = uiLang === 'bn';
  const items = [
    { id: 'home', label: isBn ? 'হোম' : 'Home', icon: Home },
    { id: 'search', label: isBn ? 'খুঁজুন' : 'Search', icon: Search },
    { id: 'explore', label: isBn ? 'চার্ট' : 'Charts', icon: Compass },
    { id: 'studio', label: isBn ? 'স্টুডিও' : 'Studio', icon: Upload },
    { id: 'library', label: isBn ? 'লাইব্রেরি' : 'Library', icon: Library },
    { id: 'profile', label: isBn ? 'প্রোফাইল' : 'Profile', icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 zn-glass border-t border-white/[0.08] grid grid-cols-6 items-center h-14 px-0.5"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <motion.button
            key={item.id}
            type="button"
            whileTap={{ scale: 0.92 }}
            aria-label={item.label}
            onClick={() => {
              setSelectedPlaylistDetail(null);
              setSelectedTrackDetail(null);
              setActiveTab(item.id);
            }}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              active ? 'text-white' : 'text-[#8E8E9B] hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId="mobile-nav-indicator"
                transition={SPRING_SNAPPY}
                className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] rounded-full bg-[#FF3358]"
              />
            )}
            <Icon className={`w-[18px] h-[18px] shrink-0 transition-colors ${active ? 'text-[#FF3358]' : ''}`} />
            <span className="truncate max-w-full">{item.label}</span>
          </motion.button>
        );
      })}
    </nav>
  );
};
