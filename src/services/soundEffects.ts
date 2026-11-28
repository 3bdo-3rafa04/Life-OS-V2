// Web Audio API spatial & tactile UI sound synthesizer + reactive animation event bus
// Zero external audio asset dependencies, instant playback, respects mute & volume settings.

export type SoundEffectType =
  | 'click'
  | 'toggleOn'
  | 'toggleOff'
  | 'dialTick'
  | 'navigate'
  | 'success'
  | 'hover'
  | 'alert';

export interface SoundEventPayload {
  id: number;
  type: SoundEffectType;
  timestamp: number;
  x?: number;
  y?: number;
  intensity: number; // 0.2 - 1.0
  isChord: boolean;
}

type SoundListener = (event: SoundEventPayload) => void;

class LifeOSSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.45;
  private lastHoverAt = 0;
  private lastPlayedAt = 0;
  private lastOrigin: { x: number; y: number; at: number } | null = null;
  private eventSeq = 1;
  private listeners = new Set<SoundListener>();

  constructor() {
    try {
      const savedEnabled = localStorage.getItem('lifeos_sound_enabled');
      if (savedEnabled !== null) {
        this.enabled = savedEnabled === 'true';
      }
      const savedVol = localStorage.getItem('lifeos_sound_volume');
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (!Number.isNaN(parsed)) this.volume = Math.max(0, Math.min(1, parsed));
      }
    } catch {
      // ignore storage errors
    }
  }

  public subscribe(listener: SoundListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setLastPointerOrigin(x: number, y: number): void {
    this.lastOrigin = { x, y, at: performance.now() };
  }

  public getLastPlayedAgeMs(): number {
    return performance.now() - this.lastPlayedAt;
  }

  private emit(
    type: SoundEffectType,
    intensity: number,
    isChord: boolean,
    explicitX?: number,
    explicitY?: number
  ): void {
    const nowPerf = performance.now();
    const useOrigin =
      this.lastOrigin && nowPerf - this.lastOrigin.at < 260 ? this.lastOrigin : null;

    const payload: SoundEventPayload = {
      id: this.eventSeq++,
      type,
      timestamp: nowPerf,
      x: explicitX ?? useOrigin?.x,
      y: explicitY ?? useOrigin?.y,
      intensity,
      isChord,
    };

    this.listeners.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // ignore listener errors
      }
    });
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    try {
      localStorage.setItem('lifeos_sound_enabled', String(val));
    } catch {
      // ignore
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    try {
      localStorage.setItem('lifeos_sound_volume', String(this.volume));
    } catch {
      // ignore
    }
  }

  public play(type: SoundEffectType, explicitX?: number, explicitY?: number): void {
    if (!this.enabled || this.volume <= 0.01) return;

    const nowPerf = performance.now();
    // Rate-limit hover sounds so scrubbing charts sounds crisp, never noisy
    if (type === 'hover') {
      if (nowPerf - this.lastHoverAt < 55) return;
      this.lastHoverAt = nowPerf;
    } else {
      this.lastPlayedAt = nowPerf;
    }

    // Emit visual sound animation event immediately
    const intensityMap: Record<SoundEffectType, number> = {
      click: 0.55,
      toggleOn: 0.72,
      toggleOff: 0.6,
      dialTick: 0.45,
      navigate: 0.78,
      success: 1.0,
      hover: 0.25,
      alert: 0.92,
    };
    this.emit(
      type,
      intensityMap[type],
      type === 'success' || type === 'alert',
      explicitX,
      explicitY
    );

    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const masterGain = this.volume * 0.22;

    switch (type) {
      case 'click': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(masterGain * 0.75, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }

      case 'toggleOn': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(masterGain * 0.85, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.075);
        break;
      }

      case 'toggleOff': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(580, now);
        osc.frequency.exponentialRampToValueAtTime(310, now + 0.055);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(masterGain * 0.7, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.07);
        break;
      }

      case 'dialTick': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(980, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.02);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(masterGain * 0.55, now + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.03);
        break;
      }

      case 'hover': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(720, now);
        osc.frequency.exponentialRampToValueAtTime(540, now + 0.018);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(masterGain * 0.22, now + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.026);
        break;
      }

      case 'navigate': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(510, now + 0.08);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(masterGain * 0.5, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
        break;
      }

      case 'success': {
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
          const start = now + idx * 0.055;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(masterGain * 0.65, start + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.26);
        });
        break;
      }

      case 'alert': {
        const notes = [659.25, 880];
        notes.forEach((freq, idx) => {
          const start = now + idx * 0.09;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(masterGain * 0.7, start + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.24);
        });
        break;
      }
    }
  }
}

export const soundEngine = new LifeOSSoundEngine();

export const playUiSound = (type: SoundEffectType, x?: number, y?: number) => {
  soundEngine.play(type, x, y);
};
