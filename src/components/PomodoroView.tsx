import React, { useState, useMemo } from 'react';
import { useLifeOS } from '../context/LifeOSContext.tsx';
import { PomodoroCategory, PomodoroMode } from '../types.ts';
import {
  StudyEnvironmentMode,
  AmbientSoundType,
} from '../services/rpgGamificationEngine.ts';
import { addDaysToDateStr } from '../services/schedulingEngine.ts';
import { PixelStudyRoomCanvas } from './PixelStudyRoomCanvas.tsx';
import { useAppearance } from '../context/AppearanceContext.tsx';
import { ReactiveSoundVisualizer } from './SoundAnimationsLayer.tsx';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Bell,
  Volume2,
  VolumeX,
  Plus,
  Trash2,
  Sparkles,
  BookOpen,
  CheckSquare,
  Flame,
  Clock,
  Sliders,
  Sun,
  CloudRain,
  Moon,
  ShoppingBag,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

const POMODORO_CATEGORIES: {
  id: PomodoroCategory;
  label: PomodoroCategory;
  desc: string;
  badgeColor: string;
}[] = [
  {
    id: 'Deep Study',
    label: 'Deep Study',
    desc: 'First-pass comprehension & dense concept mastery',
    badgeColor: '#9BB9A2',
  },
  {
    id: 'Active Recall',
    label: 'Active Recall',
    desc: 'Flashcards, self-quizzing & closed-book retrieval',
    badgeColor: '#6EBF8B',
  },
  {
    id: 'Lecture Review',
    label: 'Lecture Review',
    desc: 'Reviewing lecture slides, PDFs & synthesized notes',
    badgeColor: '#D8B26E',
  },
  {
    id: 'Exam Practice',
    label: 'Exam Practice',
    desc: 'Timed past papers, Q-banks & clinical vignettes',
    badgeColor: '#E5B567',
  },
  {
    id: 'Problem Solving',
    label: 'Problem Solving',
    desc: 'Coding, derivations, exercises & case work',
    badgeColor: '#7FA99B',
  },
  {
    id: 'Reading & Notes',
    label: 'Reading & Notes',
    desc: 'Textbooks, research papers & knowledge synthesis',
    badgeColor: '#A9C5B0',
  },
];

const TIMER_PRESETS = [
  { label: 'Classic 25 / 5', focus: 25, short: 5, long: 15 },
  { label: 'Deep 50 / 10', focus: 50, short: 10, long: 20 },
  { label: 'Exam 90 / 15', focus: 90, short: 15, long: 30 },
  { label: 'Sprint 15 / 3', focus: 15, short: 3, long: 10 },
];

export const PomodoroView: React.FC = () => {
  const {
    studyModules,
    studyItems,
    tasks,
    todayDate,
    timezone,
    pomodoroState,
    pomodoroSessions,
    togglePomodoro,
    resetPomodoro,
    switchPomodoroMode,
    updatePomodoroConfig,
    completePomodoroSession,
    deletePomodoroSession,
    requestPomodoroNotificationPermission,
    rpgState,
    setRpgEnvironment,
    setRpgAmbientSound,
    openRpgWorld,
  } = useLifeOS();
  const { playSound } = useAppearance();

  const [sessionNotes, setSessionNotes] = useState('');
  const [manualMinutes, setManualMinutes] = useState(25);
  const [showManualLogModal, setShowManualLogModal] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [completionBanner, setCompletionBanner] = useState<string | null>(null);
  const [isImmersiveRoom, setIsImmersiveRoom] = useState(false);
  const [focusWorkStyle, setFocusWorkStyle] = useState<'study' | 'deep_work'>('study');

  const openTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'completed'),
    [tasks]
  );

  const formatClock = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Ring geometry
  const progress =
    pomodoroState.totalDurationSeconds > 0
      ? Math.min(
          1,
          Math.max(
            0,
            1 - pomodoroState.remainingSeconds / pomodoroState.totalDurationSeconds
          )
        )
      : 0;
  const radius = 108;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  // Live active focus minutes not yet saved
  const liveActiveMinutes =
    pomodoroState.mode === 'focus'
      ? Math.floor(pomodoroState.elapsedFocusSeconds / 60)
      : 0;

  // Today's study stats from Pomodoro
  const todaySessions = useMemo(
    () => pomodoroSessions.filter((s) => s.date === todayDate && s.mode === 'focus'),
    [pomodoroSessions, todayDate]
  );

  const todayMinutes = useMemo(
    () =>
      todaySessions.reduce((acc, s) => acc + s.durationMinutes, 0) + liveActiveMinutes,
    [todaySessions, liveActiveMinutes]
  );

  const todayHoursLabel = useMemo(() => {
    const h = Math.floor(todayMinutes / 60);
    const m = todayMinutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }, [todayMinutes]);

  // 7-day Pomodoro chart data
  const { weekChartData, weekTotalMinutes } = useMemo(() => {
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const arr: {
      date: string;
      day: string;
      deepStudyMins: number;
      recallMins: number;
      totalHours: number;
    }[] = [];
    let sumMins = 0;

    for (let i = 6; i >= 0; i--) {
      const iso = addDaysToDateStr(todayDate, -i);
      const dayLabel = dayNames[new Date(`${iso}T12:00:00Z`).getUTCDay()];

      const dayRecs = pomodoroSessions.filter(
        (s) => s.date === iso && s.mode === 'focus'
      );
      const extraLive = iso === todayDate ? liveActiveMinutes : 0;

      const recallM = dayRecs
        .filter(
          (s) => s.category === 'Active Recall' || s.category === 'Exam Practice'
        )
        .reduce((a, b) => a + b.durationMinutes, 0);

      const deepM =
        dayRecs
          .filter(
            (s) => s.category !== 'Active Recall' && s.category !== 'Exam Practice'
          )
          .reduce((a, b) => a + b.durationMinutes, 0) + extraLive;

      const totalM = deepM + recallM;
      sumMins += totalM;

      arr.push({
        date: iso,
        day: dayLabel,
        deepStudyMins: deepM,
        recallMins: recallM,
        totalHours: Math.round((totalM / 60) * 10) / 10,
      });
    }

    return { weekChartData: arr, weekTotalMinutes: sumMins };
  }, [pomodoroSessions, todayDate, liveActiveMinutes]);

  // Productive hours distribution computed strictly from real focus session timestamps
  const productiveHoursData = useMemo(() => {
    const hourBuckets: Record<number, number> = {};
    for (let h = 7; h <= 20; h++) hourBuckets[h] = 0;

    for (const s of pomodoroSessions) {
      if (s.mode !== 'focus' || !s.completedAt) continue;
      try {
        const hourStr = new Intl.DateTimeFormat('en-US', {
          timeZone: timezone || 'Africa/Cairo',
          hour: 'numeric',
          hour12: false,
        }).format(new Date(s.completedAt));
        const hr = parseInt(hourStr, 10) % 24;
        if (hr >= 7 && hr <= 20) {
          hourBuckets[hr] += s.durationMinutes || 0;
        }
      } catch {
        // skip invalid timestamp
      }
    }

    const maxMins = Math.max(0, ...Object.values(hourBuckets));
    return Array.from({ length: 14 }, (_, idx) => {
      const hr = 7 + idx;
      const mins = hourBuckets[hr] || 0;
      const label = hr === 12 ? '12p' : hr > 12 ? `${hr - 12}p` : `${hr}a`;
      const pct = maxMins > 0 ? Math.round((mins / maxMins) * 100) : 0;
      const peak = maxMins > 0 && mins >= maxMins * 0.7;
      return { label, mins, pct, peak };
    });
  }, [pomodoroSessions, timezone]);

  // Category breakdown
  const categoryBreakdown = useMemo(() => {
    const map = new Map<PomodoroCategory, number>();
    for (const c of POMODORO_CATEGORIES) {
      map.set(c.id, 0);
    }
    for (const s of pomodoroSessions) {
      if (s.mode === 'focus') {
        map.set(s.category, (map.get(s.category) || 0) + s.durationMinutes);
      }
    }
    if (liveActiveMinutes > 0) {
      map.set(
        pomodoroState.category,
        (map.get(pomodoroState.category) || 0) + liveActiveMinutes
      );
    }
    return Array.from(map.entries()).map(([category, minutes]) => ({
      category,
      minutes,
      hours: Math.round((minutes / 60) * 10) / 10,
    }));
  }, [pomodoroSessions, liveActiveMinutes, pomodoroState.category]);

  const filteredSessions = useMemo(() => {
    if (filterCategory === 'ALL') return pomodoroSessions;
    return pomodoroSessions.filter((s) => s.category === filterCategory);
  }, [pomodoroSessions, filterCategory]);

  const adjustRemainingMinutes = (deltaMins: number) => {
    const deltaSecs = deltaMins * 60;
    const nextRemaining = Math.max(60, pomodoroState.remainingSeconds + deltaSecs);
    const nextTotal = Math.max(nextRemaining, pomodoroState.totalDurationSeconds + deltaSecs);
    updatePomodoroConfig({
      remainingSeconds: nextRemaining,
      totalDurationSeconds: nextTotal,
    });
  };

  const handleManualLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await completePomodoroSession(manualMinutes, sessionNotes);
    playSound('success');
    setCompletionBanner(
      `Pomodoro Complete! Awarded +${manualMinutes * 2} XP & +${Math.max(
        8,
        Math.round(manualMinutes * 0.6)
      )} Life Coins!`
    );
    setTimeout(() => setCompletionBanner(null), 5000);
    setSessionNotes('');
    setShowManualLogModal(false);
  };

  const handleFinishSessionWithReward = async () => {
    const mins =
      pomodoroState.elapsedFocusSeconds >= 60
        ? Math.round(pomodoroState.elapsedFocusSeconds / 60)
        : pomodoroState.focusMinutesPreset;
    await completePomodoroSession(undefined, sessionNotes);
    playSound('success');
    setCompletionBanner(
      `Session Complete! Earned +${mins * 2} XP & +${Math.max(
        8,
        Math.round(mins * 0.6)
      )} Life Coins! Related Daily & Weekly Missions updated.`
    );
    setTimeout(() => setCompletionBanner(null), 5000);
  };

  const handleToggleTimerWithSound = () => {
    playSound(pomodoroState.running ? 'toggleOff' : 'toggleOn');
    togglePomodoro();
  };

  const handleSelectWorkStyle = (style: 'study' | 'deep_work') => {
    setFocusWorkStyle(style);
    if (style === 'study') {
      updatePomodoroConfig({
        category: 'Deep Study',
        focusMinutesPreset: 25,
        shortBreakMinutesPreset: 5,
      });
    } else {
      updatePomodoroConfig({
        category: 'Problem Solving',
        focusMinutesPreset: 50,
        shortBreakMinutesPreset: 10,
      });
    }
  };

  const [visualRoomTheme, setVisualRoomTheme] = useState<
    'cozy_desk' | 'minimalist_office' | 'library' | 'rainy_window' | 'night_study'
  >('night_study');

  const VISUAL_ENVIRONMENTS: {
    id: 'cozy_desk' | 'minimalist_office' | 'library' | 'rainy_window' | 'night_study';
    title: string;
    subtitle: string;
    rpgEnv: StudyEnvironmentMode;
    bgWall: string;
    bgDesk: string;
    windowColor: string;
    lampGlow: string;
  }[] = [
    {
      id: 'cozy_desk',
      title: 'Cozy study desk',
      subtitle: 'Warm lamp · soft rain',
      rpgEnv: 'morning_study',
      bgWall: '#E6DEC8',
      bgDesk: '#B5895A',
      windowColor: '#A9C5D3',
      lampGlow: '#F5C469',
    },
    {
      id: 'minimalist_office',
      title: 'Minimalist office',
      subtitle: 'Daylight · quiet keyboard',
      rpgEnv: 'morning_study',
      bgWall: '#EAECEF',
      bgDesk: '#D5C7B2',
      windowColor: '#CFE2EE',
      lampGlow: '#FFFFFF',
    },
    {
      id: 'library',
      title: 'Library',
      subtitle: 'Pages turning · distant footsteps',
      rpgEnv: 'morning_study',
      bgWall: '#3A2E25',
      bgDesk: '#6E4F35',
      windowColor: '#8B7355',
      lampGlow: '#E8B85A',
    },
    {
      id: 'rainy_window',
      title: 'Rainy window',
      subtitle: 'Steady rain · thunder',
      rpgEnv: 'rainy_day',
      bgWall: '#1F2F38',
      bgDesk: '#4A3B2C',
      windowColor: '#2B4758',
      lampGlow: '#F0B952',
    },
    {
      id: 'night_study',
      title: 'Night study room',
      subtitle: 'City lights · lo-fi piano',
      rpgEnv: 'night_study',
      bgWall: '#0F1A1E',
      bgDesk: '#3A2E21',
      windowColor: '#162834',
      lampGlow: '#F4BE58',
    },
  ];

  const activeLinkedLabel = useMemo(() => {
    const mod = studyModules.find((m) => m.id === pomodoroState.linkedModuleId);
    const item = studyItems.find((s) => s.id === pomodoroState.linkedStudyItemId);
    const tsk = tasks.find((t) => t.id === pomodoroState.linkedTaskId);
    if (mod && item) return `${mod.title} — ${item.title}`;
    if (item) return item.title;
    if (tsk) return tsk.title;
    if (pomodoroState.customLabel) return pomodoroState.customLabel;
    return `${pomodoroState.category} — Focus Session`;
  }, [
    studyModules,
    studyItems,
    tasks,
    pomodoroState.linkedModuleId,
    pomodoroState.linkedStudyItemId,
    pomodoroState.linkedTaskId,
    pomodoroState.customLabel,
    pomodoroState.category,
  ]);

  return (
    <div className="space-y-6 pb-10">
      {/* Header — Matches Page 14 Visual Concept Book */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Focus{' '}
            <span className="font-normal text-base text-[var(--text-muted)]">
              — Pick a room, set a task, and work without distractions
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Study vs Deep Work Mode Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs">
            <button
              type="button"
              onClick={() => handleSelectWorkStyle('study')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                focusWorkStyle === 'study'
                  ? 'bg-[#315C4C] text-[#FFFFFF]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Study (25/5)
            </button>
            <button
              type="button"
              onClick={() => handleSelectWorkStyle('deep_work')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                focusWorkStyle === 'deep_work'
                  ? 'bg-[#315C4C] text-[#FFFFFF]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Deep Work (50/10)
            </button>
          </div>

          <button
            type="button"
            onClick={() => updatePomodoroConfig({ soundEnabled: !pomodoroState.soundEnabled })}
            className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
              pomodoroState.soundEnabled
                ? 'bg-[#DCE8DC] border-[#315C4C]/30 text-[#203F35]'
                : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-muted)]'
            }`}
            title="Toggle completion sound chime"
          >
            {pomodoroState.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{pomodoroState.soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualLogModal(true)}
            className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold hover:bg-[var(--bg-secondary)] flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            Log Session
          </button>

          <button
            type="button"
            onClick={() => setIsImmersiveRoom(true)}
            className="px-4 py-2 rounded-xl bg-[#315C4C] text-[#FFFFFF] text-xs font-semibold hover:bg-[#203F35] flex items-center gap-1.5 shadow-xs"
          >
            Enter focus room →
          </button>
        </div>
      </div>

      {/* =====================================================================
          PAGE 14 VISUAL CONCEPT BOOK: CHOOSE YOUR ENVIRONMENT (5 CARDS)
         ===================================================================== */}
      <div className="space-y-3">
        <span className="text-xs font-bold text-[var(--text-primary)] block">
          Choose your environment
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {VISUAL_ENVIRONMENTS.map((env) => {
            const isSelected = visualRoomTheme === env.id;
            return (
              <button
                key={env.id}
                type="button"
                onClick={() => {
                  setVisualRoomTheme(env.id);
                  setRpgEnvironment(env.rpgEnv);
                  if (env.id === 'rainy_window' || env.id === 'cozy_desk') {
                    setRpgAmbientSound('rain');
                  } else if (env.id === 'night_study') {
                    setRpgAmbientSound('night_wind');
                  }
                }}
                className={`text-left rounded-2xl p-3 bg-[var(--bg-card)] border transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'border-2 border-[#315C4C] shadow-sm'
                    : 'border-[var(--border-subtle)] hover:border-[#315C4C]/40'
                }`}
              >
                {/* Illustrated Room Miniature */}
                <div
                  className="w-full h-24 rounded-xl relative overflow-hidden mb-3 border border-black/5"
                  style={{ backgroundColor: env.bgWall }}
                >
                  {/* Window */}
                  <div
                    className="absolute top-3 left-3 w-12 h-11 rounded border border-white/20 overflow-hidden"
                    style={{ backgroundColor: env.windowColor }}
                  >
                    {(env.id === 'rainy_window' || env.id === 'night_study') && (
                      <div className="w-full h-full flex items-center justify-around opacity-70">
                        <span className="w-1 h-1 rounded-full bg-[#F4BE58]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F4BE58]" />
                      </div>
                    )}
                  </div>
                  {/* Bookshelf / Lamp */}
                  <div
                    className="absolute top-4 right-5 w-4 h-4 rounded-full opacity-90 blur-[1px]"
                    style={{ backgroundColor: env.lampGlow }}
                  />
                  {/* Desk Surface */}
                  <div
                    className="absolute bottom-0 inset-x-0 h-6"
                    style={{ backgroundColor: env.bgDesk }}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {env.title}
                    </span>
                    {isSelected && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#DCE8DC] text-[#203F35] shrink-0">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                    {env.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          PAGE 13 FULL-BLEED IMMERSIVE FOCUS ROOM OVERLAY
          ("12 Focus · the focus room — Everything else disappears so you can think")
         ===================================================================== */}
      {isImmersiveRoom && (
        <div className="fixed inset-0 z-50 bg-[#0D161A] text-[#F7F6F0] flex flex-col justify-between p-6 sm:p-10 overflow-hidden">
          {/* Illustrated Night / Rainy Study Room Background Scene (Matches Page 13) */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {/* Left Window with Rain & Warm Bokeh */}
            <div className="absolute top-20 left-8 sm:left-14 w-56 sm:w-72 h-64 sm:h-72 rounded-xl bg-[#132530] border-4 border-[#1E3340] overflow-hidden opacity-90">
              {/* Window panes */}
              <div className="absolute inset-y-0 left-1/2 w-1 bg-[#1E3340]" />
              <div className="absolute inset-x-0 top-1/2 h-1 bg-[#1E3340]" />
              {/* Warm city bokeh lights */}
              <div className="absolute bottom-8 left-8 w-3 h-3 rounded-full bg-[#F0B85A]/70 blur-[1px]" />
              <div className="absolute bottom-12 left-20 w-4 h-4 rounded-full bg-[#E89B48]/60 blur-[1px]" />
              <div className="absolute bottom-6 right-12 w-3.5 h-3.5 rounded-full bg-[#F0B85A]/75 blur-[1px]" />
              <div className="absolute bottom-14 right-24 w-2.5 h-2.5 rounded-full bg-[#F0B85A]/50" />
            </div>

            {/* Desk Surface at Bottom */}
            <div className="absolute bottom-0 inset-x-0 h-32 bg-[#231B14] border-t-2 border-[#3C2E21]" />

            {/* Stacked Books on Left of Desk */}
            <div className="hidden md:block absolute bottom-32 left-28 space-y-1">
              <div className="w-28 h-4 rounded-xs bg-[#315C4C] ml-2" />
              <div className="w-32 h-5 rounded-xs bg-[#8A5A3B]" />
              <div className="w-36 h-5 rounded-xs bg-[#263C4A]" />
            </div>

            {/* Warm Glowing Desk Lamp on Right */}
            <div className="hidden md:block absolute bottom-32 right-36">
              <div className="w-40 h-40 -top-24 -left-12 absolute rounded-full bg-[#F3C45A]/12 blur-2xl" />
              <div className="w-16 h-8 rounded-t-full bg-[#D7A449] mx-auto" />
              <div className="w-2 h-20 bg-[#7A6236] mx-auto" />
              <div className="w-16 h-3 rounded-full bg-[#5C4928] mx-auto" />
            </div>

            {/* Steaming Coffee Mug & Potted Plant */}
            <div className="hidden sm:flex items-end gap-8 absolute bottom-32 right-72">
              <div className="w-8 h-9 rounded-b-lg bg-[#EDE7D9] border-2 border-[#C8BFA8]" />
              <div className="flex flex-col items-center">
                <div className="w-10 h-10 rounded-full bg-[#315C4C]" />
                <div className="w-9 h-8 rounded-b-lg bg-[#9A6340]" />
              </div>
            </div>
          </div>

          {/* Top Bar: Exit focus room + Sound & XP Pills */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setIsImmersiveRoom(false)}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F7F6F0] backdrop-blur-md transition-colors"
            >
              ← Exit focus room
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = rpgState.activeAmbientSound === 'rain' ? 'off' : 'rain';
                  playSound(next === 'off' ? 'toggleOff' : 'toggleOn');
                  setRpgAmbientSound(next);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md transition-colors ${
                  rpgState.activeAmbientSound === 'rain'
                    ? 'bg-[#315C4C] text-white'
                    : 'bg-white/10 text-white/80 hover:bg-white/15'
                }`}
              >
                🌧 Rain
              </button>
              <button
                type="button"
                onClick={() => {
                  const next =
                    rpgState.activeAmbientSound === 'night_wind' ? 'off' : 'night_wind';
                  playSound(next === 'off' ? 'toggleOff' : 'toggleOn');
                  setRpgAmbientSound(next);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium backdrop-blur-md transition-colors ${
                  rpgState.activeAmbientSound === 'night_wind'
                    ? 'bg-[#315C4C] text-white'
                    : 'bg-white/10 text-white/80 hover:bg-white/15'
                }`}
              >
                🎹 Soft piano
              </button>
              <span className="px-3.5 py-1.5 rounded-full bg-[#243B32] text-[#A8D5BA] text-xs font-semibold">
                +{pomodoroState.focusMinutesPreset} XP when done
              </span>
            </div>
          </div>

          {/* Center Task Title + Large Circular Timer Ring */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center my-auto py-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/60">
              CURRENT TASK
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-white mt-1 max-w-xl">
              {activeLinkedLabel}
            </h2>

            <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center my-6">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 250 250">
                <circle
                  cx="125"
                  cy="125"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="8"
                />
                <circle
                  cx="125"
                  cy="125"
                  r={radius}
                  fill="none"
                  stroke="#7BB29B"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="text-5xl sm:text-6xl font-bold font-mono tracking-tight text-white">
                  {formatClock(pomodoroState.remainingSeconds)}
                </div>
                <span className="text-xs text-white/65 mt-2">
                  {pomodoroState.focusMinutesPreset}-minute focus · Session #
                  {pomodoroState.sessionNumber} of 4
                </span>
              </div>
            </div>

            {/* Bottom Circular Controls */}
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handleToggleTimerWithSound}
                className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
                title={pomodoroState.running ? 'Pause' : 'Start'}
              >
                {pomodoroState.running ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleFinishSessionWithReward}
                className="w-14 h-14 rounded-full bg-[#315C4C] hover:bg-[#3d705d] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95"
                title="Complete Session & Claim XP"
              >
                <CheckCircle2 className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => {
                  playSound('dialTick');
                  resetPomodoro();
                }}
                className="w-12 h-12 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
                title="Reset Timer"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
            </div>

            <div className="w-full max-w-sm mt-6">
              <ReactiveSoundVisualizer
                variant="studio"
                activeAmbient={
                  pomodoroState.running || rpgState.activeAmbientSound !== 'off'
                }
                label="Focus Room Audio Wave"
              />
            </div>
          </div>

          <div className="relative z-10 text-center text-xs text-white/45">
            Distraction-free Focus Room · Press Esc or click Exit focus room anytime
          </div>
        </div>
      )}

      {/* Satisfying Completion Reward Animation Banner */}
      {completionBanner && (
        <div className="p-4 rounded-2xl bg-[#172A32] border-2 border-[#D7B779] text-[#E8DDC8] flex items-center justify-between shadow-2xl animate-pulse">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#D7B779]" />
            <span className="text-xs sm:text-sm font-bold">{completionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => openRpgWorld('missions')}
            className="px-3 py-1.5 rounded-lg bg-[#D7B779] text-[#172A32] text-xs font-extrabold"
          >
            View Missions →
          </button>
        </div>
      )}

      {/* CUSTOMIZABLE PIXEL-ART STUDY ROOM + FLOATING FOCUS TIMER HUD */}
      <div className="rounded-2xl bg-[#172A32] border-2 border-[#D7B779]/40 p-4 md:p-5 space-y-4 shadow-xl transition-all">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#D7B779]">
              COZY VIRTUAL WORKSPACE · DESK, COMPUTER, BOOKSHELVES, PLANTS &amp; DYNAMIC LIGHTING
            </span>
            <h2 className="text-base sm:text-lg font-bold text-[#E8DDC8]">
              Your Customized Focus Sanctuary ({focusWorkStyle === 'study' ? 'Study Mode' : 'Deep Work Mode'})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Environment Switcher */}
            {(
              [
                { id: 'morning_study', label: 'Morning Study', icon: Sun },
                { id: 'rainy_day', label: 'Rainy Day', icon: CloudRain },
                { id: 'night_study', label: 'Night Study', icon: Moon },
              ] as { id: StudyEnvironmentMode; label: string; icon: typeof Sun }[]
            ).map((env) => {
              const Icon = env.icon;
              const isActive = rpgState.activeEnvironment === env.id;
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => setRpgEnvironment(env.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'bg-[#D7B779] text-[#172A32]'
                      : 'bg-[#1E353F] text-[#E8DDC8] hover:bg-[#294C45]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{env.label}</span>
                </button>
              );
            })}

            {/* Ambient Sound Selector */}
            <select
              value={rpgState.activeAmbientSound}
              onChange={(e) => setRpgAmbientSound(e.target.value as AmbientSoundType)}
              className="px-3 py-1.5 rounded-xl bg-[#1E353F] border border-[#D7B779]/40 text-xs text-[#E8DDC8]"
            >
              <option value="off">Ambient Audio: Off</option>
              <option value="rain">Rain on Window</option>
              <option value="fireplace">Cozy Hearth Crackling</option>
              <option value="night_wind">Midnight Forest Wind</option>
              <option value="brown_noise">Deep Focus Warm Noise</option>
            </select>

            <button
              type="button"
              onClick={() => openRpgWorld('study_room')}
              className="px-3 py-1.5 rounded-xl bg-[#294C45] border border-[#D7B779]/50 text-[#D7B779] text-xs font-bold hover:bg-[#356158]"
            >
              Customize Desk, Plants &amp; Decor →
            </button>

            {isImmersiveRoom && (
              <button
                type="button"
                onClick={() => setIsImmersiveRoom(false)}
                className="px-3 py-1.5 rounded-xl bg-[#D97A6C] text-white text-xs font-bold"
              >
                Minimize Room
              </button>
            )}
          </div>
        </div>

        <PixelStudyRoomCanvas
          placedItems={rpgState.placedItems}
          avatar={rpgState.avatar}
          environment={rpgState.activeEnvironment}
          ambientSound={rpgState.activeAmbientSound}
          ambientVolume={rpgState.ambientVolume}
          isPomodoroRunning={pomodoroState.running}
        />

        {/* Integrated Focus Room Timer Dock (always visible inside the cozy room) */}
        <div className="p-4 rounded-xl bg-[#0F1E25]/90 border border-[#D7B779]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="text-3xl sm:text-4xl font-bold font-mono text-[#E8DDC8] tracking-tight">
              {formatClock(pomodoroState.remainingSeconds)}
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#D7B779]">
                {pomodoroState.category} · Session #{pomodoroState.sessionNumber}
              </div>
              <div className="text-xs text-[#A8B9A0]">
                {pomodoroState.customLabel || 'Cozy Focus Room Active · Earn XP & Coins as you study'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSound('dialTick');
                adjustRemainingMinutes(-5);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#1E353F] text-xs font-mono text-[#E8DDC8]"
            >
              -5m
            </button>
            <button
              type="button"
              onClick={handleToggleTimerWithSound}
              className="px-5 py-2 rounded-xl bg-[#D7B779] text-[#172A32] font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow"
            >
              {pomodoroState.running ? (
                <>
                  <Pause className="w-4 h-4 fill-current" /> Pause Session
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" /> Start Focus Room
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('dialTick');
                adjustRemainingMinutes(5);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#1E353F] text-xs font-mono text-[#E8DDC8]"
            >
              +5m
            </button>
            {pomodoroState.mode === 'focus' && (
              <button
                type="button"
                onClick={handleFinishSessionWithReward}
                className="px-3.5 py-2 rounded-xl bg-[#294C45] border border-[#6EBF8B]/50 text-[#6EBF8B] text-xs font-bold flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Complete &amp; Claim XP
              </button>
            )}
          </div>
        </div>

        <ReactiveSoundVisualizer
          variant="studio"
          activeAmbient={
            pomodoroState.running || rpgState.activeAmbientSound !== 'off'
          }
          label="Ambient & Tactile Audio Wave"
        />
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sage-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9AA79E]">Study time today (Pomodoro)</span>
            <Clock className="w-4 h-4 text-[#9BB9A2]" />
          </div>
          <p className="text-2xl font-bold text-[#E8EDE8] mt-1.5">{todayHoursLabel}</p>
          <p className="text-xs text-[#9BB9A2] mt-1">
            {todaySessions.length} completed sessions
            {liveActiveMinutes > 0 ? ` + ${liveActiveMinutes}m active now` : ''}
          </p>
        </div>

        <div className="sage-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9AA79E]">Last 7 days (Pomodoro)</span>
            <Flame className="w-4 h-4 text-[#D8B26E]" />
          </div>
          <p className="text-2xl font-bold text-[#E8EDE8] mt-1.5">
            {Math.round((weekTotalMinutes / 60) * 10) / 10} h
          </p>
          <p className="text-xs text-[#9AA79E] mt-1">
            {weekTotalMinutes} total focus minutes logged
          </p>
        </div>

        <div className="sage-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9AA79E]">Active Focus Category</span>
            <Sparkles className="w-4 h-4 text-[#9BB9A2]" />
          </div>
          <p className="text-lg font-bold text-[#E8EDE8] mt-1.5 truncate">
            {pomodoroState.category}
          </p>
          <p className="text-xs text-[#9BB9A2] mt-1">
            Session #{pomodoroState.sessionNumber} ·{' '}
            {pomodoroState.running ? 'Running in background' : 'Ready'}
          </p>
        </div>

        <div className="sage-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9AA79E]">Total Sessions Logged</span>
            <CheckCircle2 className="w-4 h-4 text-[#6EBF8B]" />
          </div>
          <p className="text-2xl font-bold text-[#E8EDE8] mt-1.5">
            {pomodoroSessions.length}
          </p>
          <p className="text-xs text-[#6EBF8B] mt-1">
            +{pomodoroSessions.reduce((a, b) => a + b.durationMinutes, 0)} XP earned from focus
          </p>
        </div>
      </div>

      {/* Main Grid: Left (Timer Dial & Category) + Right (Workspace Link, Presets & Analytics) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Interactive Pomodoro Studio */}
        <div className="lg:col-span-7 sage-card p-6 flex flex-col justify-between space-y-6">
          {/* Mode Selector Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-xl bg-[#171E1B] border border-[#BDD3C1]/15 text-xs">
              {(
                [
                  { id: 'focus', label: `Focus (${pomodoroState.focusMinutesPreset}m)` },
                  {
                    id: 'short_break',
                    label: `Short Break (${pomodoroState.shortBreakMinutesPreset}m)`,
                  },
                  {
                    id: 'long_break',
                    label: `Long Break (${pomodoroState.longBreakMinutesPreset}m)`,
                  },
                ] as { id: PomodoroMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => switchPomodoroMode(m.id)}
                  className={`px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                    pomodoroState.mode === m.id
                      ? 'bg-[#9BB9A2] text-[#171E1B] font-semibold'
                      : 'text-[#9AA79E] hover:text-[#E8EDE8]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[#9BB9A2]/15 text-[#9BB9A2]">
              {pomodoroState.running
                ? '● Background Timer Active'
                : pomodoroState.elapsedFocusSeconds > 0
                ? `Paused · ${Math.floor(pomodoroState.elapsedFocusSeconds / 60)}m elapsed`
                : 'Idle'}
            </span>
          </div>

          {/* Center SVG Circular Dial */}
          <div className="flex flex-col items-center justify-center py-2">
            <div className="relative w-64 h-64 flex items-center justify-center">
              <svg className="w-64 h-64 -rotate-90" viewBox="0 0 250 250">
                <circle
                  cx="125"
                  cy="125"
                  r={radius}
                  fill="none"
                  stroke="#171E1B"
                  strokeWidth="12"
                />
                <circle
                  cx="125"
                  cy="125"
                  r={radius}
                  fill="none"
                  stroke={pomodoroState.mode === 'focus' ? '#9BB9A2' : '#D8B26E'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[#9BB9A2]">
                  {pomodoroState.mode === 'focus'
                    ? pomodoroState.category
                    : pomodoroState.mode === 'short_break'
                    ? 'Short Recovery Break'
                    : 'Long Restorative Break'}
                </span>
                <div className="text-5xl font-bold font-mono tracking-tight text-[#E8EDE8] my-1.5">
                  {formatClock(pomodoroState.remainingSeconds)}
                </div>
                <span className="text-xs text-[#9AA79E]">
                  Session #{pomodoroState.sessionNumber} ·{' '}
                  {Math.round(progress * 100)}% complete
                </span>
              </div>
            </div>

            {/* Primary Controls + Quick Time Adjust */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => {
                  playSound('dialTick');
                  adjustRemainingMinutes(-5);
                }}
                className="px-3 py-2 rounded-xl bg-[#2C3932] hover:bg-[#35453C] text-xs font-mono text-[#9AA79E] hover:text-[#E8EDE8]"
                title="Subtract 5 minutes"
              >
                -5m
              </button>

              <button
                type="button"
                onClick={handleToggleTimerWithSound}
                className="px-7 py-3 rounded-2xl bg-[#9BB9A2] hover:bg-[#a9c5b0] text-[#171E1B] font-bold text-sm flex items-center gap-2 shadow-lg transition-transform active:scale-95"
              >
                {pomodoroState.running ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" /> Pause Timer
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />{' '}
                    {pomodoroState.elapsedFocusSeconds > 0 ? 'Resume Focus' : 'Start Focus'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  playSound('dialTick');
                  adjustRemainingMinutes(5);
                }}
                className="px-3 py-2 rounded-xl bg-[#2C3932] hover:bg-[#35453C] text-xs font-mono text-[#9AA79E] hover:text-[#E8EDE8]"
                title="Add 5 minutes"
              >
                +5m
              </button>

              <button
                type="button"
                onClick={() => {
                  playSound('dialTick');
                  resetPomodoro();
                }}
                className="p-2.5 rounded-xl bg-[#2C3932] hover:bg-[#35453C] text-[#9AA79E] hover:text-[#E8EDE8]"
                title="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {pomodoroState.mode === 'focus' && (
                <button
                  type="button"
                  onClick={handleFinishSessionWithReward}
                  className="px-4 py-2.5 rounded-xl bg-[#6EBF8B]/20 border border-[#6EBF8B]/40 hover:bg-[#6EBF8B]/30 text-[#6EBF8B] text-xs font-semibold flex items-center gap-1.5"
                  title="Finish now and log study minutes to your Study Time"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Finish &amp; Log{' '}
                  {pomodoroState.elapsedFocusSeconds >= 60
                    ? `${Math.round(pomodoroState.elapsedFocusSeconds / 60)}m`
                    : `${pomodoroState.focusMinutesPreset}m`}
                </button>
              )}
            </div>
          </div>

          {/* Pomodoro Focus Category Grid */}
          <div className="pt-4 border-t border-[#BDD3C1]/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8EDE8]">
                Select Pomodoro Study Category
              </span>
              <span className="text-[11px] text-[#9AA79E]">
                Categorizes your Study Time charts
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {POMODORO_CATEGORIES.map((cat) => {
                const isSelected = pomodoroState.category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => updatePomodoroConfig({ category: cat.id })}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      isSelected
                        ? 'bg-[#2C3932] border-[#9BB9A2] shadow-sm'
                        : 'bg-[#171E1B]/60 border-[#BDD3C1]/10 hover:bg-[#2C3932]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#E8EDE8]">
                        {cat.label}
                      </span>
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: cat.badgeColor }}
                      />
                    </div>
                    <p className="text-[10px] text-[#9AA79E] mt-1 line-clamp-1">
                      {cat.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Workspace Link, Duration Presets & 7-Day Study Chart */}
        <div className="lg:col-span-5 space-y-5">
          {/* Link to Study Module, Lecture, or Task */}
          <div className="sage-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#E8EDE8] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#9BB9A2]" />
                Link Session to Study Module or Task
              </h2>
              <span className="text-[10px] text-[#9BB9A2]">Auto-credits progress</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#9AA79E] mb-1">
                  Study Module
                </label>
                <select
                  value={pomodoroState.linkedModuleId}
                  onChange={(e) =>
                    updatePomodoroConfig({ linkedModuleId: e.target.value })
                  }
                  className="w-full sage-input px-3 py-2 text-xs"
                >
                  <option value="">General Study</option>
                  {studyModules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#9AA79E] mb-1">
                  Lecture / Flashcard
                </label>
                <select
                  value={pomodoroState.linkedStudyItemId}
                  onChange={(e) =>
                    updatePomodoroConfig({ linkedStudyItemId: e.target.value })
                  }
                  className="w-full sage-input px-3 py-2 text-xs"
                >
                  <option value="">None selected</option>
                  {studyItems
                    .filter(
                      (s) =>
                        !pomodoroState.linkedModuleId ||
                        s.moduleId === pomodoroState.linkedModuleId
                    )
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        [{s.moduleCode}] {s.title}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#9AA79E] mb-1 flex items-center gap-1">
                <CheckSquare className="w-3 h-3 text-[#9BB9A2]" />
                Link to Open Task (increments actual minutes)
              </label>
              <select
                value={pomodoroState.linkedTaskId}
                onChange={(e) =>
                  updatePomodoroConfig({ linkedTaskId: e.target.value })
                }
                className="w-full sage-input px-3 py-2 text-xs"
              >
                <option value="">No task linked</option>
                {openTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.estimatedMinutes}m · {t.priority})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-[#9AA79E] mb-1">
                Focus Intention / Session Note
              </label>
              <input
                type="text"
                value={pomodoroState.customLabel}
                onChange={(e) =>
                  updatePomodoroConfig({ customLabel: e.target.value })
                }
                placeholder="e.g., Master optic nerve lesions & complete 20 flashcards..."
                className="w-full sage-input px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Timer Presets & Automation */}
          <div className="sage-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#E8EDE8] flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#9BB9A2]" />
                Timer Presets &amp; Background Automation
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TIMER_PRESETS.map((p) => {
                const isActive =
                  pomodoroState.focusMinutesPreset === p.focus &&
                  pomodoroState.shortBreakMinutesPreset === p.short;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() =>
                      updatePomodoroConfig({
                        focusMinutesPreset: p.focus,
                        shortBreakMinutesPreset: p.short,
                        longBreakMinutesPreset: p.long,
                      })
                    }
                    className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-colors ${
                      isActive
                        ? 'bg-[#9BB9A2] text-[#171E1B] border-[#9BB9A2] font-semibold'
                        : 'bg-[#171E1B]/70 border-[#BDD3C1]/10 text-[#9AA79E] hover:text-[#E8EDE8]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div>
                <label className="block text-[10px] text-[#9AA79E] mb-1">
                  Focus (min)
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={pomodoroState.focusMinutesPreset}
                  onChange={(e) =>
                    updatePomodoroConfig({
                      focusMinutesPreset: Math.max(1, Math.min(180, Number(e.target.value) || 25)),
                    })
                  }
                  className="w-full sage-input px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#9AA79E] mb-1">
                  Short Break (m)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={pomodoroState.shortBreakMinutesPreset}
                  onChange={(e) =>
                    updatePomodoroConfig({
                      shortBreakMinutesPreset: Math.max(
                        1,
                        Math.min(60, Number(e.target.value) || 5)
                      ),
                    })
                  }
                  className="w-full sage-input px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#9AA79E] mb-1">
                  Long Break (m)
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={pomodoroState.longBreakMinutesPreset}
                  onChange={(e) =>
                    updatePomodoroConfig({
                      longBreakMinutesPreset: Math.max(
                        1,
                        Math.min(90, Number(e.target.value) || 15)
                      ),
                    })
                  }
                  className="w-full sage-input px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#BDD3C1]/10 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-[#E8EDE8]">
                <input
                  type="checkbox"
                  checked={pomodoroState.autoStartBreaks}
                  onChange={(e) =>
                    updatePomodoroConfig({ autoStartBreaks: e.target.checked })
                  }
                  className="rounded accent-[#9BB9A2]"
                />
                <span>Auto-start breaks</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-[#E8EDE8]">
                <input
                  type="checkbox"
                  checked={pomodoroState.autoStartFocus}
                  onChange={(e) =>
                    updatePomodoroConfig({ autoStartFocus: e.target.checked })
                  }
                  className="rounded accent-[#9BB9A2]"
                />
                <span>Auto-start next Focus</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: 7-Day Pomodoro Chart + Session Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 7-Day Pomodoro Study Time Breakdown */}
        <div className="lg:col-span-6 sage-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#E8EDE8]">
                7-Day Study Time (100% Pomodoro-Driven)
              </h3>
              <p className="text-xs text-[#9AA79E]">
                Deep Study vs Active Recall minutes logged via Pomodoro
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#9BB9A2]">
              {Math.round((weekTotalMinutes / 60) * 10) / 10} hrs total
            </span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(189, 211, 193, 0.08)"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#65756B', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#65756B', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#171E1B',
                    borderColor: 'rgba(189, 211, 193, 0.2)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#E8EDE8',
                  }}
                />
                <Bar
                  dataKey="deepStudyMins"
                  stackId="a"
                  fill="#9BB9A2"
                  radius={[0, 0, 0, 0]}
                  name="Deep Study / Review (min)"
                />
                <Bar
                  dataKey="recallMins"
                  stackId="a"
                  fill="#6EBF8B"
                  radius={[4, 4, 0, 0]}
                  name="Active Recall / Exam (min)"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Category Totals Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[#BDD3C1]/10">
            {categoryBreakdown.map((item) => (
              <div
                key={item.category}
                className="p-2.5 rounded-xl bg-[#171E1B]/60 border border-[#BDD3C1]/10 flex items-center justify-between text-xs"
              >
                <span className="text-[#9AA79E] truncate">{item.category}</span>
                <span className="font-mono font-semibold text-[#E8EDE8] ml-2">
                  {item.minutes}m
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Pomodoro Session History */}
        <div className="lg:col-span-6 sage-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#E8EDE8]">
                Completed Pomodoro Sessions ({filteredSessions.length})
              </h3>
              <p className="text-xs text-[#9AA79E]">
                Every completed session adds directly to your Study Time
              </p>
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="sage-input px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Categories</option>
              {POMODORO_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {filteredSessions.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#9AA79E] border border-dashed border-[#BDD3C1]/15 rounded-xl space-y-2">
              <p>No Pomodoro sessions logged yet.</p>
              <p className="text-[11px] text-[#65756B]">
                Start the focus timer on the left or click &ldquo;Finish &amp; Log&rdquo; to record
                your first session.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[310px] overflow-y-auto pr-1">
              {filteredSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="p-3.5 rounded-xl bg-[#1C2520]/80 border border-[#BDD3C1]/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-[#9BB9A2]/20 text-[#9BB9A2] text-[10px] font-semibold">
                        {sess.category}
                      </span>
                      <span className="text-xs font-bold text-[#E8EDE8]">
                        {sess.durationMinutes} min
                      </span>
                      {sess.moduleCode && (
                        <span className="px-2 py-0.5 rounded bg-[#2C3932] text-[10px] font-mono text-[#D8B26E]">
                          {sess.moduleCode}
                        </span>
                      )}
                      <span className="text-[10px] text-[#65756B]">{sess.date}</span>
                    </div>

                    {(sess.taskTitle || sess.studyItemTitle || sess.notes) && (
                      <p className="text-xs text-[#9AA79E] truncate">
                        {sess.studyItemTitle || sess.taskTitle || sess.notes}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => deletePomodoroSession(sess.id, sess.firestoreLogId)}
                    className="p-1.5 rounded-lg text-[#65756B] hover:text-[#D97A6C] shrink-0"
                    title="Delete session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Page 14 Visual Concept Book: Most Productive Hours + Anti-Exploit Rewards Rule Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 sage-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#E8EDE8]">Most productive hours</h3>
            <span className="text-xs text-[#9AA79E]">
              {productiveHoursData.some((h) => h.mins > 0)
                ? '7am — 8pm logged focus distribution'
                : 'No completed focus hours logged yet'}
            </span>
          </div>
          <div className="grid grid-cols-14 gap-1.5 items-end h-28 pt-2">
            {productiveHoursData.map((hr) => (
              <div
                key={hr.label}
                className="flex flex-col items-center gap-1"
                title={`${hr.label}: ${hr.mins} min focused`}
              >
                <div className="w-full h-20 rounded-md bg-[#2C3932]/40 flex items-end overflow-hidden">
                  <div
                    className={`w-full rounded-md ${
                      hr.peak ? 'bg-[#315C4C]' : 'bg-[#9BB9A2]/65'
                    }`}
                    style={{ height: `${hr.pct}%` }}
                  />
                </div>
                <span className="text-[10px] text-[#9AA79E] font-mono">{hr.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 p-6 rounded-2xl bg-[#DCE8DC] dark:bg-[#24332C] text-[#203F35] dark:text-[#E8EDE8] flex flex-col justify-between space-y-3">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#315C4C] dark:text-[#8FB9A8]">
              Rewards
            </span>
            <p className="text-sm font-medium leading-relaxed">
              Only completed, real sessions earn XP and coins. Leaving the timer running earns
              nothing.
            </p>
          </div>
          <div className="pt-3 border-t border-[#315C4C]/15 flex items-center justify-between text-xs">
            <span className="font-semibold">
              Verified sessions today: {todaySessions.length} ({todayHoursLabel})
            </span>
            <button
              type="button"
              onClick={() => openRpgWorld('shop')}
              className="font-bold text-[#315C4C] dark:text-[#8FB9A8] hover:underline"
            >
              Open Reward Shop →
            </button>
          </div>
        </div>
      </div>

      {/* Manual Study Session Modal */}
      {showManualLogModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleManualLogSubmit}
            className="w-full max-w-md rounded-2xl bg-[#222C27] border border-[#BDD3C1]/25 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#E8EDE8]">
                Log Pomodoro Study Session
              </h3>
              <button
                type="button"
                onClick={() => setShowManualLogModal(false)}
                className="text-xs text-[#9AA79E]"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9AA79E] mb-1">
                  Duration (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={240}
                  required
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(Number(e.target.value))}
                  className="w-full sage-input px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs text-[#9AA79E] mb-1">Category</label>
                <select
                  value={pomodoroState.category}
                  onChange={(e) =>
                    updatePomodoroConfig({
                      category: e.target.value as PomodoroCategory,
                    })
                  }
                  className="w-full sage-input px-3 py-2 text-xs"
                >
                  {POMODORO_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9AA79E] mb-1">
                Session Notes / Topic Covered
              </label>
              <input
                type="text"
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="What did you study in this Pomodoro?"
                className="w-full sage-input px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowManualLogModal(false)}
                className="px-4 py-2 rounded-xl bg-[#2C3932] text-xs text-[#9AA79E]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#9BB9A2] text-[#171E1B] text-xs font-semibold"
              >
                Save to Study Time
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
