import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { soundEngine, SoundEffectType } from '../services/soundEffects';

export type ThemeMode = 'light' | 'dark' | 'system';
export type PaletteId = 'hovra' | 'harbour' | 'ember' | 'grove' | 'slate';
export type GlassTint = 'neutral' | 'cool' | 'warm';
export type RoundnessLevel = 'rounded' | 'soft' | 'crisp';

export interface PalettePreset {
  id: PaletteId;
  name: string;
  swatchColor: string;
  accentLight: string;
  accentDark: string;
  accentDeep: string;
  secondaryLight: string;
  secondaryDark: string;
}

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'hovra',
    name: 'Hovra',
    swatchColor: '#315C4C',
    accentLight: '#315C4C',
    accentDark: '#73C29B',
    accentDeep: '#203F35',
    secondaryLight: '#DCE8DC',
    secondaryDark: '#233A31',
  },
  {
    id: 'harbour',
    name: 'Harbour',
    swatchColor: '#1C7C86',
    accentLight: '#1C7C86',
    accentDark: '#56C2CE',
    accentDeep: '#12535A',
    secondaryLight: '#D8ECEE',
    secondaryDark: '#1E3539',
  },
  {
    id: 'ember',
    name: 'Ember',
    swatchColor: '#C46D28',
    accentLight: '#C46D28',
    accentDark: '#E59A54',
    accentDeep: '#8E4B17',
    secondaryLight: '#F3E3D3',
    secondaryDark: '#36291E',
  },
  {
    id: 'grove',
    name: 'Grove',
    swatchColor: '#257A4B',
    accentLight: '#257A4B',
    accentDark: '#5ED08F',
    accentDeep: '#175232',
    secondaryLight: '#D9EDE1',
    secondaryDark: '#1C3627',
  },
  {
    id: 'slate',
    name: 'Slate',
    swatchColor: '#4A5B6C',
    accentLight: '#4A5B6C',
    accentDark: '#94A8BD',
    accentDeep: '#2E3A46',
    secondaryLight: '#E1E6EB',
    secondaryDark: '#242D36',
  },
];

interface AppearanceContextValue {
  themeMode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setThemeMode: (m: ThemeMode) => void;
  palette: PaletteId;
  setPalette: (p: PaletteId) => void;
  customAccent: string;
  setCustomAccent: (hex: string) => void;
  glassTint: GlassTint;
  setGlassTint: (g: GlassTint) => void;
  roundness: RoundnessLevel;
  setRoundness: (r: RoundnessLevel) => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  soundVolume: number;
  setSoundVolume: (vol: number) => void;
  playSound: (type: SoundEffectType) => void;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export const AppearanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('lifeos_theme_mode');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
      const legacy = localStorage.getItem('lifeos_theme_calm_v2');
      if (legacy === 'light' || legacy === 'dark') return legacy;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  );

  const [palette, setPaletteState] = useState<PaletteId>(() => {
    try {
      const saved = localStorage.getItem('lifeos_palette') as PaletteId | null;
      if (saved && PALETTE_PRESETS.some((p) => p.id === saved)) return saved;
    } catch {
      // ignore
    }
    return 'hovra';
  });

  const [customAccent, setCustomAccentState] = useState<string>(() => {
    try {
      return localStorage.getItem('lifeos_custom_accent') || '';
    } catch {
      return '';
    }
  });

  const [glassTint, setGlassTintState] = useState<GlassTint>(() => {
    try {
      const saved = localStorage.getItem('lifeos_glass_tint') as GlassTint | null;
      if (saved === 'neutral' || saved === 'cool' || saved === 'warm') return saved;
    } catch {
      // ignore
    }
    return 'neutral';
  });

  const [roundness, setRoundnessState] = useState<RoundnessLevel>(() => {
    try {
      const saved = localStorage.getItem('lifeos_roundness') as RoundnessLevel | null;
      if (saved === 'rounded' || saved === 'soft' || saved === 'crisp') return saved;
    } catch {
      // ignore
    }
    return 'rounded';
  });

  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() =>
    soundEngine.isEnabled()
  );
  const [soundVolume, setSoundVolumeState] = useState<number>(() =>
    soundEngine.getVolume()
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themeMode;

  // Apply theme, palette, glass tint, and roundness to <html> CSS variables
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light-theme');
    } else {
      root.classList.remove('dark');
      root.classList.add('light-theme');
    }

    root.setAttribute('data-palette', palette);
    root.setAttribute('data-glass-tint', glassTint);
    root.setAttribute('data-roundness', roundness);

    const preset =
      PALETTE_PRESETS.find((p) => p.id === palette) || PALETTE_PRESETS[0];

    const effectiveAccent = customAccent.trim()
      ? customAccent.trim()
      : resolvedTheme === 'dark'
      ? preset.accentDark
      : preset.accentLight;

    root.style.setProperty('--accent', effectiveAccent);
    root.style.setProperty('--accent-deep', preset.accentDeep);
    root.style.setProperty(
      '--bg-secondary',
      resolvedTheme === 'dark' ? preset.secondaryDark : preset.secondaryLight
    );

    const radiusCard =
      roundness === 'rounded' ? '1.25rem' : roundness === 'soft' ? '0.85rem' : '0.45rem';
    const radiusControl =
      roundness === 'rounded' ? '0.85rem' : roundness === 'soft' ? '0.6rem' : '0.35rem';
    root.style.setProperty('--radius-card', radiusCard);
    root.style.setProperty('--radius-control', radiusControl);

    try {
      localStorage.setItem('lifeos_theme_mode', themeMode);
      localStorage.setItem('lifeos_theme_calm_v2', resolvedTheme);
      localStorage.setItem('lifeos_palette', palette);
      localStorage.setItem('lifeos_custom_accent', customAccent);
      localStorage.setItem('lifeos_glass_tint', glassTint);
      localStorage.setItem('lifeos_roundness', roundness);
    } catch {
      // ignore
    }
  }, [themeMode, resolvedTheme, palette, customAccent, glassTint, roundness]);

  const setThemeMode = useCallback((m: ThemeMode) => {
    soundEngine.play('toggleOn');
    setThemeModeState(m);
  }, []);

  const setPalette = useCallback((p: PaletteId) => {
    soundEngine.play('click');
    setCustomAccentState('');
    setPaletteState(p);
  }, []);

  const setCustomAccent = useCallback((hex: string) => {
    setCustomAccentState(hex);
  }, []);

  const setGlassTint = useCallback((g: GlassTint) => {
    soundEngine.play('click');
    setGlassTintState(g);
  }, []);

  const setRoundness = useCallback((r: RoundnessLevel) => {
    soundEngine.play('click');
    setRoundnessState(r);
  }, []);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    soundEngine.setEnabled(enabled);
    setSoundEnabledState(enabled);
    if (enabled) soundEngine.play('toggleOn');
  }, []);

  const setSoundVolume = useCallback((vol: number) => {
    soundEngine.setVolume(vol);
    setSoundVolumeState(vol);
  }, []);

  const playSound = useCallback((type: SoundEffectType) => {
    soundEngine.play(type);
  }, []);

  // Global pointer origin tracking & universal tactile click/switch feedback
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handlePointerDown = (e: PointerEvent) => {
      soundEngine.setLastPointerOrigin(e.clientX, e.clientY);
    };

    const handleGlobalClick = (e: MouseEvent) => {
      if (!soundEngine.isEnabled()) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const interactive = target.closest(
        'button, [role="button"], [role="switch"], [role="tab"], input[type="checkbox"], input[type="radio"], select'
      ) as HTMLElement | null;
      if (!interactive) return;

      // Skip if component handler already played a specific sound in this event tick
      if (soundEngine.getLastPlayedAgeMs() < 60) return;

      soundEngine.setLastPointerOrigin(e.clientX, e.clientY);

      if (
        interactive.getAttribute('role') === 'switch' ||
        (interactive instanceof HTMLInputElement && interactive.type === 'checkbox')
      ) {
        const checked =
          interactive.getAttribute('aria-checked') === 'true' ||
          (interactive instanceof HTMLInputElement && interactive.checked);
        soundEngine.play(checked ? 'toggleOn' : 'toggleOff', e.clientX, e.clientY);
      } else {
        soundEngine.play('click', e.clientX, e.clientY);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true });
    document.addEventListener('click', handleGlobalClick, { capture: false, passive: true });
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      document.removeEventListener('click', handleGlobalClick);
    };
  }, []);

  return (
    <AppearanceContext.Provider
      value={{
        themeMode,
        resolvedTheme,
        setThemeMode,
        palette,
        setPalette,
        customAccent,
        setCustomAccent,
        glassTint,
        setGlassTint,
        roundness,
        setRoundness,
        soundEnabled,
        setSoundEnabled,
        soundVolume,
        setSoundVolume,
        playSound,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
};

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    throw new Error('useAppearance must be used inside AppearanceProvider');
  }
  return ctx;
}
