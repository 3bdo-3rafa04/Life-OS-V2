import React, { useEffect, useState, useRef } from 'react';
import { soundEngine, SoundEffectType } from '../services/soundEffects';
import { useAppearance } from '../context/AppearanceContext';

interface AcousticRipple {
  id: number;
  x: number;
  y: number;
  type: SoundEffectType;
  isChord: boolean;
}

/**
 * Global acoustic ripple overlay:
 * Whenever any tactile sound plays, expanding concentric soundwaves radiate from the interaction point.
 */
export const SoundAnimationsOverlay: React.FC = () => {
  const { soundEnabled } = useAppearance();
  const [ripples, setRipples] = useState<AcousticRipple[]>([]);

  useEffect(() => {
    const unsubscribe = soundEngine.subscribe((evt) => {
      if (!soundEnabled || evt.type === 'hover') return;
      if (evt.x === undefined || evt.y === undefined) return;

      const ripple: AcousticRipple = {
        id: evt.id,
        x: evt.x,
        y: evt.y,
        type: evt.type,
        isChord: evt.isChord,
      };
      setRipples((prev) => [...prev.slice(-7), ripple]);

      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== ripple.id));
      }, 650);
    });

    return unsubscribe;
  }, [soundEnabled]);

  if (!soundEnabled || ripples.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
      aria-hidden="true"
    >
      {ripples.map((r) => {
        const ringColor =
          r.type === 'success'
            ? '#2E7D5B'
            : r.type === 'alert'
            ? '#E5B962'
            : 'var(--accent)';

        return (
          <div
            key={r.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${r.x}px`, top: `${r.y}px` }}
          >
            <span
              className="block rounded-full border-2 animate-acoustic-wave"
              style={{
                width: r.isChord ? '72px' : '46px',
                height: r.isChord ? '72px' : '46px',
                borderColor: ringColor,
              }}
            />
            {(r.isChord || r.type === 'toggleOn' || r.type === 'navigate') && (
              <span
                className="block rounded-full border animate-acoustic-wave-delayed absolute inset-0"
                style={{
                  borderColor: ringColor,
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

/**
 * Live Reactive Audio Equalizer & Harmonic Wave Visualizer:
 * Responds dynamically to every UI sound event and active ambient/focus sessions.
 */
export const ReactiveSoundVisualizer: React.FC<{
  variant?: 'compact' | 'studio';
  activeAmbient?: boolean;
  label?: string;
}> = ({ variant = 'compact', activeAmbient = false, label }) => {
  const { soundEnabled } = useAppearance();
  const barCount = variant === 'studio' ? 20 : 5;
  const [levels, setLevels] = useState<number[]>(() =>
    Array.from({ length: barCount }, () => 0.2)
  );
  const [lastSoundType, setLastSoundType] = useState<SoundEffectType | null>(null);
  const decayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLevels(Array.from({ length: barCount }, () => (activeAmbient ? 0.35 : 0.18)));
  }, [barCount, activeAmbient]);

  // Gently animate ambient breathing when Focus ambient sound is playing
  useEffect(() => {
    if (!activeAmbient || !soundEnabled) return;
    const interval = window.setInterval(() => {
      setLevels((prev) =>
        prev.map((_, i) => {
          const phase = Date.now() / 320 + i * 0.55;
          return 0.28 + Math.abs(Math.sin(phase)) * 0.42;
        })
      );
    }, 110);
    return () => window.clearInterval(interval);
  }, [activeAmbient, soundEnabled]);

  useEffect(() => {
    const unsubscribe = soundEngine.subscribe((evt) => {
      if (!soundEnabled) return;
      setLastSoundType(evt.type);

      // Compute frequency bar profile tailored to the sound's acoustic signature
      setLevels(
        Array.from({ length: barCount }, (_, idx) => {
          const norm = idx / Math.max(1, barCount - 1);
          if (evt.type === 'dialTick') {
            return norm > 0.55 ? 0.85 * evt.intensity + Math.random() * 0.15 : 0.25;
          }
          if (evt.type === 'toggleOn') {
            return Math.min(1, (0.35 + norm * 0.65) * evt.intensity);
          }
          if (evt.type === 'toggleOff') {
            return Math.min(1, (1 - norm * 0.65) * evt.intensity);
          }
          if (evt.type === 'success' || evt.type === 'alert') {
            const wave = Math.abs(Math.sin(norm * Math.PI * 2.2));
            return Math.min(1, 0.35 + wave * 0.65);
          }
          if (evt.type === 'navigate') {
            const bell = Math.exp(-Math.pow((norm - 0.5) * 2.5, 2));
            return Math.min(1, 0.25 + bell * 0.75);
          }
          const centerBell = Math.exp(-Math.pow((norm - 0.45) * 2.8, 2));
          return Math.min(1, 0.22 + centerBell * evt.intensity * 0.75);
        })
      );

      if (decayTimerRef.current) window.clearTimeout(decayTimerRef.current);
      decayTimerRef.current = window.setTimeout(() => {
        setLevels(Array.from({ length: barCount }, () => (activeAmbient ? 0.3 : 0.18)));
      }, 240);
    });

    return () => {
      unsubscribe();
      if (decayTimerRef.current) window.clearTimeout(decayTimerRef.current);
    };
  }, [barCount, soundEnabled, activeAmbient]);

  if (variant === 'compact') {
    return (
      <span className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
        {levels.map((lv, idx) => (
          <span
            key={idx}
            className="w-[2.5px] rounded-full transition-all duration-150"
            style={{
              height: soundEnabled ? `${Math.round(lv * 100)}%` : '22%',
              backgroundColor: soundEnabled ? 'var(--accent)' : 'var(--text-muted)',
              opacity: soundEnabled ? 0.95 : 0.45,
            }}
          />
        ))}
      </span>
    );
  }

  // Studio Mode: Full interactive multi-bar frequency spectrum + wave state label
  return (
    <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[var(--text-primary)]">
          {label || 'Live Sound Spectrum'}
        </span>
        <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase">
          {!soundEnabled
            ? 'Muted'
            : lastSoundType
            ? `Wave · ${lastSoundType}`
            : activeAmbient
            ? 'Ambient Active'
            : 'Ready'}
        </span>
      </div>

      <div className="h-12 flex items-end gap-1 px-1">
        {levels.map((lv, idx) => (
          <div
            key={idx}
            className="flex-1 rounded-t-md transition-all duration-150"
            style={{
              height: soundEnabled ? `${Math.max(12, Math.round(lv * 100))}%` : '14%',
              backgroundColor:
                !soundEnabled
                  ? 'var(--border-glass)'
                  : lv > 0.7
                  ? 'var(--accent)'
                  : 'color-mix(in srgb, var(--accent) 55%, var(--bg-secondary))',
            }}
          />
        ))}
      </div>
    </div>
  );
};
