import React from 'react';
import { ShieldCheck, Wrench } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { useMusic } from '../context/MusicContext';

export const MaintenanceScreen: React.FC = () => {
  const { platformConfig } = useStudio();
  const { signInWithGoogle } = useMusic();

  return (
    <div className="min-h-screen bg-[#07070A] text-[#F5F4F0] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[#0F0F14] border border-white/[0.08] rounded-2xl p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#FBBF24] flex items-center justify-center mx-auto">
          <Wrench className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-white">Scheduled Maintenance</h1>
          <p className="text-sm text-[#A8A8B3] leading-relaxed">
            {platformConfig.maintenanceMessage}
          </p>
        </div>
        <div className="pt-4 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="text-xs text-[#9E9EA9] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin Sign In</span>
          </button>
        </div>
      </div>
    </div>
  );
};
