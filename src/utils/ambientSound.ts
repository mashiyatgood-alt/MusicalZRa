import { AmbientSoundType } from '../types';

/**
 * Procedural Web Audio API soundscape generator (Soft Rain, Warm Vinyl, Night Breeze).
 * Uses zero network files or external assets, runs offline, and smoothly fades gain
 * to deepen listener flow state without ear fatigue.
 */
class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private currentType: AmbientSoundType = 'none';
  private volume = 0.25;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildNoiseBuffer(ctx: AudioContext, mode: Exclude<AmbientSoundType, 'none'>): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const durationSecs = 4;
    const length = sampleRate * durationSecs;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (mode === 'rain') {
        // Pink-weighted soft rainfall texture
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
          b6 = white * 0.115926;
          data[i] = Math.max(-0.8, Math.min(0.8, pink));
        }
      } else if (mode === 'vinyl') {
        // Analog turntable warmth + gentle organic micro-crackle
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          const crackle = Math.random() < 0.00045 ? (Math.random() * 0.35 - 0.175) : 0;
          data[i] = Math.max(-0.8, Math.min(0.8, lastOut * 0.65 + crackle));
        }
      } else {
        // Deep brown noise night room ambiance
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.015 * white) / 1.015;
          data[i] = Math.max(-0.8, Math.min(0.8, lastOut * 1.4));
        }
      }
    }
    return buffer;
  }

  public setSound(mode: AmbientSoundType, level: number = this.volume): void {
    this.volume = Math.max(0, Math.min(1, level));
    if (mode === 'none') {
      this.stop();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (this.currentType !== mode || !this.activeSource) {
      this.teardownSource();
      const buffer = this.buildNoiseBuffer(ctx, mode);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      if (mode === 'rain') {
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        filter.Q.value = 0.55;
      } else if (mode === 'vinyl') {
        filter.type = 'lowpass';
        filter.frequency.value = 2400;
      } else {
        filter.type = 'lowpass';
        filter.frequency.value = 420;
      }

      src.connect(filter);
      filter.connect(this.masterGain);
      src.start();
      this.activeSource = src;
      this.filterNode = filter;
      this.currentType = mode;
    }

    const now = ctx.currentTime;
    const scaledGain = this.volume * (mode === 'night' ? 0.5 : 0.35);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(scaledGain, now, 0.18);
  }

  public setVolume(level: number): void {
    this.volume = Math.max(0, Math.min(1, level));
    if (this.currentType !== 'none') {
      this.setSound(this.currentType, this.volume);
    }
  }

  private teardownSource(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    if (this.filterNode) {
      try {
        this.filterNode.disconnect();
      } catch {
        // ignore
      }
      this.filterNode = null;
    }
  }

  public stop(): void {
    this.currentType = 'none';
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.12);
    }
    setTimeout(() => {
      if (this.currentType === 'none') {
        this.teardownSource();
      }
    }, 350);
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();
