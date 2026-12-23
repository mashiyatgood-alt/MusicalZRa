import React from 'react';
import { WifiOff, HardDrive } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useMusic } from '../context/MusicContext';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { setActiveTab, setSelectedPlaylistDetail, setSelectedTrackDetail, offlineRecords } = useMusic();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="bg-[#18131A] border-b border-[#FF3358]/35 px-4 md:px-8 py-2 flex items-center justify-between gap-3 text-xs font-medium text-[#F5F4F0] shrink-0"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-3.5 h-3.5 text-[#FF3358] shrink-0" />
        <span className="truncate">
          Offline Mode · {offlineRecords.length} {offlineRecords.length === 1 ? 'song' : 'songs'} saved in app
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          setSelectedPlaylistDetail(null);
          setSelectedTrackDetail(null);
          setActiveTab('library');
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] px-2.5 py-1 text-[11px] font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
      >
        <HardDrive className="w-3 h-3" />
        <span>Open Vault</span>
      </button>
    </div>
  );
};
