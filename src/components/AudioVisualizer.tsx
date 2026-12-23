import React, { useEffect, useRef } from 'react';

interface AudioVisualizerProps {
  isPlaying: boolean;
  barCount?: number;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ isPlaying, barCount = 44 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      if (isPlaying) {
        phaseRef.current += 0.085;
      }

      const gap = 4;
      const barWidth = Math.max(3, (width - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i++) {
        const norm = i / barCount;
        const waveA = Math.sin(phaseRef.current + i * 0.35);
        const waveB = Math.cos(phaseRef.current * 1.4 - i * 0.22);
        const envelope = Math.sin(norm * Math.PI);
        const rawAmplitude = isPlaying
          ? (0.28 + 0.36 * (waveA * 0.5 + 0.5) + 0.36 * (waveB * 0.5 + 0.5)) * (0.45 + 0.55 * envelope)
          : 0.08 + 0.04 * Math.sin(i * 0.6);

        const barHeight = Math.max(4, rawAmplitude * (height - 8));
        const x = i * (barWidth + gap);
        const y = height - barHeight;

        ctx.fillStyle = isPlaying
          ? i % 3 === 0
            ? '#FF3358'
            : 'rgba(245, 244, 240, 0.72)'
          : 'rgba(255, 255, 255, 0.16)';

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      if (isPlaying) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, barCount]);

  return (
    <canvas
      ref={canvasRef}
      width={480}
      height={88}
      className="w-full h-20 block"
      aria-label="Audio spectrum visualizer"
    />
  );
};
