import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install ZUNELORA App"
        className={
          compact
            ? 'flex items-center gap-1.5 rounded-lg bg-[#FF3358] hover:bg-[#E6294B] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer'
            : 'w-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.09] text-[#F5F4F0] font-medium py-2.5 px-3.5 rounded-xl flex items-center gap-2.5 transition-colors text-sm whitespace-nowrap cursor-pointer'
        }
      >
        <Download className="w-4 h-4 text-[#FF3358] shrink-0" />
        <span>{compact ? 'Install' : 'Install Offline App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install on iPhone or iPad"
          className={
            compact
              ? 'flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#15151B] px-2.5 py-1.5 text-xs font-medium text-[#F5F4F0] cursor-pointer'
              : 'w-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-[#F5F4F0] font-medium py-2.5 px-3.5 rounded-xl flex items-center gap-2.5 transition-colors text-sm whitespace-nowrap cursor-pointer'
          }
        >
          <Smartphone className="w-4 h-4 text-[#FF3358] shrink-0" />
          <span>{compact ? 'Install App' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/85 backdrop-blur-md p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install ZUNELORA on iOS"
          >
            <div className="w-full max-w-sm rounded-2xl bg-[#121217] border border-white/[0.1] p-6 shadow-2xl text-[#F5F4F0]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-lg font-bold">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="p-1.5 rounded-lg text-[#9E9EA9] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#C5C5CE] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong> to use ZUNELORA as an offline app.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#FF3358] hover:bg-[#E6294B] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
