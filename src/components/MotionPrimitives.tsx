import React from 'react';
import { motion } from 'motion/react';

export const STUDIO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85,
};

export const SPRING_SOFT = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 30,
};

/**
 * Live 3-bar compositor-only equalizer indicator used strictly for active audio playback state.
 */
export const EqualizerBars: React.FC<{
  active?: boolean;
  className?: string;
  barClassName?: string;
}> = ({ active = true, className = 'h-3.5', barClassName = 'bg-[#FF3358]' }) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-end gap-[2px] ${className}`}
  >
    <span
      className={`w-[2.5px] h-full rounded-full ${barClassName} ${
        active ? 'zn-eq-1' : 'scale-y-[0.3] opacity-60'
      }`}
    />
    <span
      className={`w-[2.5px] h-full rounded-full ${barClassName} ${
        active ? 'zn-eq-2' : 'scale-y-[0.55] opacity-60'
      }`}
    />
    <span
      className={`w-[2.5px] h-full rounded-full ${barClassName} ${
        active ? 'zn-eq-3' : 'scale-y-[0.35] opacity-60'
      }`}
    />
  </span>
);

/**
 * Smooth section reveal that stays zero-latency accessible and only animates transform + opacity.
 */
export const StageReveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}> = ({ children, delay = 0, y = 16, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.08 }}
    transition={{ duration: 0.48, delay, ease: STUDIO_EASE }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Ambient low-contrast background lighting anchored behind the stage without distracting from readability.
 */
export const AmbientStageGlow: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none fixed inset-0 overflow-hidden z-0 ${className}`}
  >
    <div className="zn-ambient-blob absolute -top-36 left-[18%] h-[420px] w-[420px] rounded-full bg-[#FF3358]/[0.065] blur-[110px]" />
    <div className="zn-ambient-blob-alt absolute top-[35%] -right-28 h-[380px] w-[380px] rounded-full bg-[#6366F1]/[0.055] blur-[120px]" />
  </div>
);
