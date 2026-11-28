import React, { useState, useEffect, useRef } from 'react';
import { useLifeOS } from '../context/LifeOSContext';
import {
  useAppearance,
  PALETTE_PRESETS,
  ThemeMode,
  GlassTint,
  RoundnessLevel,
} from '../context/AppearanceContext';
import { UserProfile } from '../types';
import { ReactiveSoundVisualizer } from './SoundAnimationsLayer';
import { Trash2, Download, Upload, Check, Volume2, Sun, Moon, Monitor, Gamepad2 } from 'lucide-react';

interface SettingsViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: (t: 'dark' | 'light') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = () => {
  const {
    profile,
    tasks,
    events,
    studyModules,
    studyItems,
    healthLogs,
    financeRecords,
    knowledgeItems,
    goalsHabits,
    dailyReviews,
    pomodoroSessions,
    pomodoroState,
    updatePomodoroConfig,
    updateProfileSettings,
    importWorkspaceBackup,
    clearAllWorkspaceData,
    openRpgWorld,
  } = useLifeOS();

  const {
    themeMode,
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
  } = useAppearance();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [currency, setCurrency] = useState(profile?.currency || 'USD');
  const [city, setCity] = useState(profile?.city || 'Cairo');
  const [prayerMethod, setPrayerMethod] = useState<NonNullable<UserProfile['prayerMethod']>>(
    profile?.prayerMethod || 'Egypt'
  );
  const [prayerBufferMinutes, setPrayerBufferMinutes] = useState(
    profile?.prayerBufferMinutes ?? 15
  );
  const [calorieTarget, setCalorieTarget] = useState(profile?.calorieTarget ?? 2300);
  const [proteinTargetGrams, setProteinTargetGrams] = useState(
    profile?.proteinTargetGrams ?? 150
  );
  const [waterTargetMl, setWaterTargetMl] = useState(profile?.waterTargetMl ?? 3000);
  const [aiRoutineAutoApprove, setAiRoutineAutoApprove] = useState(
    profile?.aiRoutineAutoApprove ?? true
  );

  // Page 20 Visual Concept Book Routines, AI Permissions & Accessibility State
  const [wakeTime, setWakeTime] = useState('06:30');
  const [sleepTime, setSleepTime] = useState('23:00');
  const [focusLengthMins, setFocusLengthMins] = useState(
    pomodoroState.focusMinutesPreset || 25
  );
  const [aiPermTasksCalendar, setAiPermTasksCalendar] = useState(true);
  const [aiPermStudyData, setAiPermStudyData] = useState(true);
  const [aiPermHealthHistory, setAiPermHealthHistory] = useState(true);
  const [aiPermFinanceSummary, setAiPermFinanceSummary] = useState(false);
  const [aiPermProactive, setAiPermProactive] = useState(true);

  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lifeos_large_text') === 'true';
    } catch {
      return false;
    }
  });
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lifeos_reduce_motion') === 'true';
    } catch {
      return false;
    }
  });

  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setCurrency(profile.currency || 'USD');
      setCity(profile.city || 'Cairo');
      setPrayerMethod(profile.prayerMethod || 'Egypt');
      setPrayerBufferMinutes(profile.prayerBufferMinutes ?? 15);
      setCalorieTarget(profile.calorieTarget ?? 2300);
      setProteinTargetGrams(profile.proteinTargetGrams ?? 150);
      setWaterTargetMl(profile.waterTargetMl ?? 3000);
      setAiRoutineAutoApprove(profile.aiRoutineAutoApprove ?? true);
    }
  }, [profile]);

  useEffect(() => {
    const root = document.documentElement;
    if (largeText) root.classList.add('lifeos-large-text');
    else root.classList.remove('lifeos-large-text');
    try {
      localStorage.setItem('lifeos_large_text', String(largeText));
    } catch {
      // ignore
    }
  }, [largeText]);

  useEffect(() => {
    const root = document.documentElement;
    if (reduceMotion) root.classList.add('lifeos-reduce-motion');
    else root.classList.remove('lifeos-reduce-motion');
    try {
      localStorage.setItem('lifeos_reduce_motion', String(reduceMotion));
    } catch {
      // ignore
    }
  }, [reduceMotion]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    updatePomodoroConfig({
      focusMinutesPreset: Math.max(5, Math.min(120, Number(focusLengthMins) || 25)),
    });
    await updateProfileSettings({
      displayName: displayName.trim() || 'Personal Workspace',
      currency,
      city: city.trim() || 'Cairo',
      prayerMethod,
      prayerBufferMinutes: Number(prayerBufferMinutes) || 15,
      calorieTarget: Number(calorieTarget) || 2300,
      proteinTargetGrams: Number(proteinTargetGrams) || 150,
      waterTargetMl: Number(waterTargetMl) || 3000,
      aiRoutineAutoApprove,
    });
    setSavedToast('Settings saved to your workspace');
    playSound('success');
    setTimeout(() => setSavedToast(null), 3000);
  };

  const handleExportJSON = () => {
    const dump = {
      exportedAt: new Date().toISOString(),
      profile,
      tasks,
      events,
      studyModules,
      studyItems,
      healthLogs,
      financeRecords,
      knowledgeItems,
      goalsHabits,
      dailyReviews,
      pomodoroSessions,
    };
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `life-os-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      await importWorkspaceBackup(parsed);
      setSavedToast('Backup restored to your personal workspace');
      setTimeout(() => setSavedToast(null), 3500);
    } catch {
      setSavedToast('Invalid JSON backup file');
      setTimeout(() => setSavedToast(null), 3500);
    } finally {
      e.target.value = '';
    }
  };

  const handleClearAll = async () => {
    setResetting(true);
    try {
      await clearAllWorkspaceData();
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  const totalRecordsCount =
    tasks.length +
    events.length +
    studyModules.length +
    studyItems.length +
    healthLogs.length +
    financeRecords.length +
    knowledgeItems.length +
    goalsHabits.length +
    dailyReviews.length;

  return (
    <div className="space-y-6 pb-10">
      {/* Header — Matches Page 20 Visual Concept Book */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Settings{' '}
            <span className="font-normal text-base text-[var(--text-muted)]">
              — You control your data, your AI, and your appearance
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {savedToast && (
            <div className="px-4 py-2 rounded-xl bg-[#DCE8DC] text-[#203F35] text-xs font-semibold flex items-center gap-1.5">
              <Check className="w-4 h-4" /> {savedToast}
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveSettings}
            className="px-5 py-2 rounded-xl bg-[#315C4C] text-[#FFFFFF] text-xs font-semibold hover:bg-[#203F35] transition-colors shadow-xs"
          >
            Save changes
          </button>
        </div>
      </div>

      {/* =====================================================================
          PAGE 20 VISUAL CONCEPT BOOK 3-COLUMN LAYOUT:
          Column 1: Profile & routines + Appearance (Light · Dark · Game)
          Column 2: AI permissions (Forest Green toggle switches)
          Column 3: Privacy + Data & backup + Accessibility
         ===================================================================== */}
      <form
        onSubmit={handleSaveSettings}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        {/* COLUMN 1: Profile & routines + Appearance */}
        <div className="lg:col-span-4 space-y-5">
          {/* Profile & routines */}
          <div className="sage-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Profile &amp; routines</h2>

            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Wake / sleep</span>
                <div className="flex items-center gap-1 font-mono font-semibold">
                  <input
                    type="time"
                    value={wakeTime}
                    onChange={(e) => setWakeTime(e.target.value)}
                    className="bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs"
                  />
                  <span>–</span>
                  <input
                    type="time"
                    value={sleepTime}
                    onChange={(e) => setSleepTime(e.target.value)}
                    className="bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs"
                  />
                </div>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Focus length</span>
                <div className="flex items-center gap-1.5 font-mono font-semibold">
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={focusLengthMins}
                    onChange={(e) => setFocusLengthMins(Number(e.target.value))}
                    className="w-16 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs text-right"
                  />
                  <span>min</span>
                </div>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Time zone</span>
                <span className="font-semibold text-[var(--text-primary)]">Auto ({city})</span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Display name</span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-36 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1 text-xs font-semibold text-right"
                />
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Base currency</span>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg px-2.5 py-1 text-xs font-semibold"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EGP">EGP (E£)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="SAR">SAR (﷼)</option>
                  <option value="AED">AED (د.إ)</option>
                </select>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Prayer method</span>
                <select
                  value={prayerMethod}
                  onChange={(e) =>
                    setPrayerMethod(e.target.value as NonNullable<UserProfile['prayerMethod']>)
                  }
                  className="bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs font-semibold"
                >
                  <option value="Egypt">Egypt Authority</option>
                  <option value="MWL">Muslim World League</option>
                  <option value="Makkah">Umm al-Qura</option>
                  <option value="ISNA">ISNA</option>
                </select>
              </div>
            </div>

            {/* Compact Health Targets */}
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                Daily nutrition &amp; hydration targets
              </span>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                    Calories
                  </label>
                  <input
                    type="number"
                    value={calorieTarget}
                    onChange={(e) => setCalorieTarget(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                    Protein (g)
                  </label>
                  <input
                    type="number"
                    value={proteinTargetGrams}
                    onChange={(e) => setProteinTargetGrams(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                    Water (ml)
                  </label>
                  <input
                    type="number"
                    value={waterTargetMl}
                    onChange={(e) => setWaterTargetMl(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Appearance & Sound Studio (Inspired by Reference Video 00:11–00:14) */}
          <div className="sage-card p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Appearance &amp; Sound
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Theme, palette, glass tint, roundness, and tactile audio
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  playSound('navigate');
                  openRpgWorld('study_room');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#2A214A] border border-[#F3C45A]/50 hover:border-[#F3C45A] text-[#F3C45A] text-[11px] font-bold flex items-center gap-1.5 tactile-press"
                title="Open Pixel-Art Life Game World"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                Game World
              </button>
            </div>

            {/* Theme Mode: Light · Dark · System */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                Theme
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                    { id: 'system', label: 'System', icon: Monitor },
                  ] as const
                ).map((modeOpt) => {
                  const MIcon = modeOpt.icon;
                  const active = themeMode === modeOpt.id;
                  return (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => setThemeMode(modeOpt.id as ThemeMode)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all tactile-press ${
                        active
                          ? 'bg-[var(--accent)] border-transparent text-white shadow-xs'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <MIcon className="w-3.5 h-3.5" />
                      <span>{modeOpt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5 Signature Palettes (Hovra · Harbour · Ember · Grove · Slate) */}
            <div className="space-y-2">
              <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                Palette
              </span>
              <div className="flex flex-wrap gap-2">
                {PALETTE_PRESETS.map((preset) => {
                  const isSelected = palette === preset.id && !customAccent;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setPalette(preset.id)}
                      className={`px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 transition-all tactile-press ${
                        isSelected
                          ? 'bg-[var(--bg-secondary)] border-[var(--accent)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: preset.swatchColor }}
                      />
                      <span>{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Accent Hex Picker */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                Custom accent
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={
                    customAccent ||
                    PALETTE_PRESETS.find((p) => p.id === palette)?.swatchColor ||
                    '#315C4C'
                  }
                  onChange={(e) => {
                    playSound('dialTick');
                    setCustomAccent(e.target.value);
                  }}
                  className="w-7 h-7 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  value={
                    customAccent ||
                    PALETTE_PRESETS.find((p) => p.id === palette)?.swatchColor ||
                    '#315C4C'
                  }
                  onChange={(e) => setCustomAccent(e.target.value)}
                  className="w-24 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono"
                />
              </div>
            </div>

            {/* Glass Tint & Roundness */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                  Glass tint
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  {(['neutral', 'cool', 'warm'] as GlassTint[]).map((gt) => (
                    <button
                      key={gt}
                      type="button"
                      onClick={() => setGlassTint(gt)}
                      className={`py-1 rounded-lg text-[11px] font-semibold capitalize transition-all ${
                        glassTint === gt
                          ? 'bg-[var(--accent)] text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {gt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-[var(--text-muted)] block">
                  Roundness
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  {(['rounded', 'soft', 'crisp'] as RoundnessLevel[]).map((rl) => (
                    <button
                      key={rl}
                      type="button"
                      onClick={() => setRoundness(rl)}
                      className={`py-1 rounded-lg text-[11px] font-semibold capitalize transition-all ${
                        roundness === rl
                          ? 'bg-[var(--accent)] text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {rl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tactile Sound Effects & Live Preview */}
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  <div>
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Tactile Sound FX
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Subtle glass clicks, dial ticks &amp; chimes
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={soundEnabled}
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    soundEnabled
                      ? 'justify-end'
                      : 'bg-[#CBD2C9] dark:bg-[#35403A] justify-start'
                  }`}
                  style={soundEnabled ? { backgroundColor: 'var(--accent)' } : undefined}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                </button>
              </div>

              {soundEnabled && (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-[var(--text-muted)] w-12">Volume</span>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={soundVolume}
                      onChange={(e) => {
                        setSoundVolume(Number(e.target.value));
                        playSound('dialTick');
                      }}
                      className="flex-1 accent-[var(--accent)]"
                    />
                    <span className="text-[11px] font-mono w-9 text-right">
                      {Math.round(soundVolume * 100)}%
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { label: 'Tap', fx: 'click' },
                        { label: 'Switch', fx: 'toggleOn' },
                        { label: 'Dial', fx: 'dialTick' },
                        { label: 'Chime', fx: 'success' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.fx}
                        type="button"
                        onClick={() => playSound(s.fx)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-medium hover:border-[var(--accent)] tactile-press"
                      >
                        ▶ {s.label}
                      </button>
                    ))}
                  </div>
                  <ReactiveSoundVisualizer
                    variant="studio"
                    label="Acoustic Wave Visualizer"
                  />
                </div>
              )}

              {/* Live Preview Box (matching Reference Video 00:11–00:14) */}
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Live Preview
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => playSound('click')}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white tactile-press"
                    style={{
                      backgroundColor: 'var(--accent)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    Primary
                  </button>
                  <button
                    type="button"
                    onClick={() => playSound('click')}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-[var(--bg-card)] border border-[var(--border-glass)] text-[var(--text-primary)] tactile-press"
                    style={{ borderRadius: 'var(--radius-control)' }}
                  >
                    Action
                  </button>
                  <span
                    className="ml-auto px-2.5 py-1 text-[11px] font-semibold bg-[var(--bg-secondary)] text-[var(--text-primary)]"
                    style={{ borderRadius: 'var(--radius-control)' }}
                  >
                    Active
                  </span>
                </div>
                <div className="flex items-end gap-1.5 h-8 pt-1">
                  {[42, 68, 55, 88, 72, 95, 62].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t-sm transition-all duration-300"
                      style={{
                        height: `${h}%`,
                        backgroundColor: i === 5 ? 'var(--accent)' : 'var(--bg-secondary)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* COLUMN 2: AI permissions (Matches Page 20 Forest Green Toggle Switches) */}
        <div className="lg:col-span-4 sage-card p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">AI permissions</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Choose what the AI can read or change
            </p>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {[
              {
                label: 'Tasks & calendar',
                sub: 'Read, create, and reschedule',
                checked: aiPermTasksCalendar,
                onChange: setAiPermTasksCalendar,
              },
              {
                label: 'Study data',
                sub: 'Subjects, lectures, exams',
                checked: aiPermStudyData,
                onChange: setAiPermStudyData,
              },
              {
                label: 'Health history',
                sub: 'Trends only — no diagnoses',
                checked: aiPermHealthHistory,
                onChange: setAiPermHealthHistory,
              },
              {
                label: 'Finance',
                sub: 'Read-only summary',
                checked: aiPermFinanceSummary,
                onChange: setAiPermFinanceSummary,
              },
              {
                label: 'Proactive suggestions',
                sub: 'Max 2 per day',
                checked: aiPermProactive,
                onChange: setAiPermProactive,
              },
              {
                label: 'Auto-apply routine actions',
                sub: 'Routine logs save directly; major changes ask approval',
                checked: aiRoutineAutoApprove,
                onChange: setAiRoutineAutoApprove,
              },
            ].map((perm) => (
              <div
                key={perm.label}
                className="py-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">{perm.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{perm.sub}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={perm.checked}
                  onClick={() => {
                    playSound(perm.checked ? 'toggleOff' : 'toggleOn');
                    perm.onChange(!perm.checked);
                  }}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    perm.checked
                      ? 'justify-end'
                      : 'bg-[#CBD2C9] dark:bg-[#35403A] justify-start'
                  }`}
                  style={perm.checked ? { backgroundColor: 'var(--accent)' } : undefined}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* COLUMN 3: Privacy + Data & backup + Accessibility */}
        <div className="lg:col-span-4 space-y-5">
          {/* Privacy */}
          <div className="sage-card p-6 space-y-3">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Privacy</h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Strictly personal. No public leaderboards or external data sharing. Your workspace
              belongs solely to you.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#DCE8DC] text-[#203F35]">
                Private
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#DCE8DC] text-[#203F35]">
                Encrypted
              </span>
            </div>
          </div>

          {/* Data & backup */}
          <div className="sage-card p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">Data &amp; backup</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Automatic backup: Daily · Last: today ({totalRecordsCount} records)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportJSON}
                className="px-3.5 py-2 rounded-xl bg-[#EDE7D9] dark:bg-[#252F2A] hover:opacity-90 text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export data
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportJSON}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-[#EDE7D9] dark:bg-[#252F2A] hover:opacity-90 text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" /> Import backup
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#F5D7D3] text-[#8E2B20] hover:opacity-90 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Reset data
                </button>
              ) : (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleClearAll}
                    className="px-3 py-1.5 rounded-xl bg-[#C85A4B] text-white text-xs font-bold"
                  >
                    {resetting ? 'Clearing...' : 'Confirm Wipe'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--bg-secondary)] text-xs"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Accessibility */}
          <div className="sage-card p-6 space-y-3">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Accessibility</h2>
            <div className="divide-y divide-[var(--border-subtle)]">
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-primary)]">Large text</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={largeText}
                  onClick={() => {
                    playSound(!largeText ? 'toggleOn' : 'toggleOff');
                    setLargeText((prev) => !prev);
                  }}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    largeText
                      ? 'justify-end'
                      : 'bg-[#CBD2C9] dark:bg-[#35403A] justify-start'
                  }`}
                  style={largeText ? { backgroundColor: 'var(--accent)' } : undefined}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                </button>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Reduce motion
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reduceMotion}
                  onClick={() => {
                    playSound(!reduceMotion ? 'toggleOn' : 'toggleOff');
                    setReduceMotion((prev) => !prev);
                  }}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    reduceMotion
                      ? 'justify-end'
                      : 'bg-[#CBD2C9] dark:bg-[#35403A] justify-start'
                  }`}
                  style={reduceMotion ? { backgroundColor: 'var(--accent)' } : undefined}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
