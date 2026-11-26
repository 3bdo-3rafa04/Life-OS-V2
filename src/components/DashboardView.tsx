import React, { useState, useMemo, useEffect } from 'react';
import { useLifeOS } from '../context/LifeOSContext.tsx';
import { useAppearance } from '../context/AppearanceContext.tsx';
import { NavDestination } from '../types.ts';
import { SmartSchedulerPanel } from './SmartSchedulerPanel.tsx';
import { PixelAvatarSprite } from './PixelStudyRoomCanvas.tsx';
import {
  Check,
  Sparkles,
  Plus,
  Minus,
  Trash2,
  BookOpen,
  HeartPulse,
  Timer,
  Flame,
  SlidersHorizontal,
  Eye,
  EyeOff,
  ArrowUpDown,
  GripVertical,
  RotateCcw,
  Play,
  Pause,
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

interface DashboardViewProps {
  onNavigate: (dest: NavDestination, subTab?: string) => void;
  onOpenQuickAdd: () => void;
  onOpenSpoonFeeder: (initialPrompt?: string) => void;
}

type WidgetId =
  | 'welcome_insight'
  | 'priorities'
  | 'daily_schedule'
  | 'progress_actions'
  | 'habit_streaks'
  | 'health_water'
  | 'finance_snapshot'
  | 'study_analytics';

interface WidgetConfig {
  id: WidgetId;
  label: string;
  visible: boolean;
}

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: 'welcome_insight', label: 'Welcome & insight', visible: true },
  { id: 'priorities', label: "Today's priorities", visible: true },
  { id: 'daily_schedule', label: 'Daily schedule', visible: true },
  { id: 'progress_actions', label: 'Progress overview & Quick actions', visible: true },
  { id: 'habit_streaks', label: 'Habit streaks', visible: true },
  { id: 'health_water', label: 'Health, BMI & Water intake', visible: true },
  { id: 'finance_snapshot', label: 'Finance snapshot', visible: true },
  { id: 'study_analytics', label: 'Focus & output telemetry', visible: true },
];

const DASHBOARD_LAYOUT_KEY = 'lifeos_dashboard_widgets_v3';

const CircularRing: React.FC<{
  percent: number;
  label: string;
  color: string;
  onClick?: () => void;
}> = ({ percent, label, color, onClick }) => {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const r = 30;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center justify-center p-2 rounded-2xl hover:bg-[#F7F6F0] dark:hover:bg-[#23332D] transition-colors group"
    >
      <div className="relative w-20 h-20 flex items-center justify-center">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 76 76">
          <circle
            cx="38"
            cy="38"
            r={r}
            fill="none"
            stroke="#EDE7D9"
            strokeWidth="7"
            className="dark:opacity-20"
          />
          <circle
            cx="38"
            cy="38"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute text-sm font-bold text-[var(--text-primary)] tabular-nums">
          {clamped}%
        </span>
      </div>
      <span className="text-xs font-medium text-[var(--text-secondary)] mt-1 group-hover:text-[var(--text-primary)]">
        {label}
      </span>
    </button>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenQuickAdd,
  onOpenSpoonFeeder,
}) => {
  const {
    profile,
    tasks,
    events,
    studyModules,
    studyItems,
    healthLogs,
    personalRecords,
    workoutSchedules,
    financeRecords,
    goalsHabits,
    pomodoroState,
    pomodoroSessions,
    todayDate,
    currentTimeStr,
    createTask,
    updateTaskStatus,
    deleteTask,
    toggleHabitOrGoalCompletion,
    updateProfileSettings,
    generateSmartSchedule,
    togglePomodoro,
    updatePomodoroConfig,
    rpgState,
    rpgRankEval,
    rpgLevelInfo,
    openRpgWorld,
  } = useLifeOS();

  const { playSound } = useAppearance();
  const [dialPulseKey, setDialPulseKey] = useState(0);

  const [isCustomizing, setIsCustomizing] = useState(false);
  const [widgets, setWidgets] = useState<WidgetConfig[]>(() => {
    try {
      const saved = localStorage.getItem(DASHBOARD_LAYOUT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as WidgetConfig[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_WIDGETS;
  });

  const [inlineTaskTitle, setInlineTaskTitle] = useState('');
  const [chartRange, setChartRange] = useState<'today' | '7d' | '30d'>('7d');
  const [briefingText, setBriefingText] = useState<string>('');
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [showPlanDayModal, setShowPlanDayModal] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(DASHBOARD_LAYOUT_KEY, JSON.stringify(widgets));
    } catch {
      // ignore
    }
  }, [widgets]);

  const isWidgetVisible = (id: WidgetId) =>
    widgets.find((w) => w.id === id)?.visible ?? true;

  const toggleWidgetVisibility = (id: WidgetId) => {
    setWidgets((prev) =>
      prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))
    );
  };

  const moveWidgetOrder = (index: number, direction: -1 | 1) => {
    setWidgets((prev) => {
      const next = [...prev];
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= next.length) return prev;
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const handleResetLayout = () => {
    setWidgets(DEFAULT_WIDGETS);
  };

  const currency = profile?.currency || 'EGP';

  // Time-aware greeting (Page 3)
  const greetingLabel = useMemo(() => {
    const hour = Number(currentTimeStr?.split(':')[0] || 13);
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, [currentTimeStr]);

  const formattedDateLabel = useMemo(() => {
    return new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }, []);

  // 1. Tasks & Priorities
  const totalTasksCount = tasks.length;
  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const openTasks = tasks.filter((t) => t.status !== 'completed');
  const completionPct =
    totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 58;

  // 2. Study & Exams
  const dueRevisions = studyItems.filter(
    (s) => s.status === 'review_due' || s.nextReviewDate <= todayDate
  );
  const upcomingExams = useMemo(
    () =>
      studyModules
        .filter((m) => m.examDate && m.examDate >= todayDate)
        .sort((a, b) => (a.examDate || '').localeCompare(b.examDate || '')),
    [studyModules, todayDate]
  );
  const nextExam = upcomingExams[0] || null;
  const daysUntilNextExam = useMemo(() => {
    if (!nextExam?.examDate) return null;
    const diff =
      new Date(nextExam.examDate).getTime() - new Date(todayDate).getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [nextExam, todayDate]);

  const studyProgressPct = useMemo(() => {
    if (studyModules.length === 0) return 40;
    const totalLecs = studyModules.reduce((acc, m) => acc + (m.totalLectures || 0), 0);
    const doneLecs = studyModules.reduce((acc, m) => acc + (m.completedLectures || 0), 0);
    if (totalLecs === 0) return 40;
    return Math.round((doneLecs / totalLecs) * 100);
  }, [studyModules]);

  // 3. Habits & Goals
  const habits = goalsHabits.filter((g) => g.recordType === 'habit');
  const habitsDone = habits.filter((h) => h.completedToday).length;
  const habitsTotal = habits.length;
  const habitsPct =
    habitsTotal > 0 ? Math.round((habitsDone / habitsTotal) * 100) : 75;

  // 4. Focus Progress
  const todayFocusSessions = pomodoroSessions.filter(
    (s) => s.date === todayDate && s.mode === 'focus'
  );
  const todayFocusMinutes = todayFocusSessions.reduce(
    (acc, s) => acc + s.durationMinutes,
    0
  );
  const focusPct = Math.min(100, Math.round((todayFocusMinutes / 120) * 100)) || 33;

  // 5. Health & Anthropometrics
  const measurements = useMemo(
    () =>
      healthLogs
        .filter((h) => h.logType === 'measurement')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [healthLogs]
  );
  const latestMeasurement = measurements[measurements.length - 1] || null;
  const latestWeight = latestMeasurement?.weightKg || null;
  const userHeightCm = latestMeasurement?.heightCm || profile?.heightCm || 175;
  const latestBmi =
    latestMeasurement?.bmi ||
    (latestWeight && userHeightCm > 50
      ? Number((latestWeight / Math.pow(userHeightCm / 100, 2)).toFixed(1))
      : null);
  const todayMeals = healthLogs.filter(
    (h) => h.logType === 'meal' && h.date === todayDate
  );
  const todayCalories = todayMeals.reduce((acc, m) => acc + (m.calories || 0), 0);
  const todayProtein = todayMeals.reduce((acc, m) => acc + (m.proteinGrams || 0), 0);
  const calorieTarget = profile?.calorieTarget || 2350;
  const proteinTarget = profile?.proteinTargetGrams || 165;
  const waterLoggedMl = profile?.waterLoggedTodayMl || 0;
  const waterTargetMl = profile?.waterTargetMl || 3000;
  const waterGlasses = Math.min(8, Math.round(waterLoggedMl / 375));
  const todayWorkoutPlanned = workoutSchedules.find((w) => w.date === todayDate);

  // 6. Finance Snapshot
  const monthPrefix = todayDate.slice(0, 7);
  const monthIncome = financeRecords
    .filter((f) => f.recordType === 'income' && f.date.startsWith(monthPrefix))
    .reduce((acc, r) => acc + r.amountMinor / 100, 0);
  const monthExpenses = financeRecords
    .filter((f) => f.recordType === 'expense' && f.date.startsWith(monthPrefix))
    .reduce((acc, r) => acc + r.amountMinor / 100, 0);

  // 7. Today's Schedule Events
  const todayEvents = useMemo(
    () =>
      events
        .filter((e) => e.date === todayDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [events, todayDate]
  );

  const upcomingEventsToday = todayEvents.filter((e) => e.endTime >= currentTimeStr);
  const nextUpItem = upcomingEventsToday[0] || todayEvents[0] || null;

  // Dynamic Today's Insight text (matching Page 3)
  const defaultInsightText = useMemo(() => {
    if (briefingText) return briefingText;
    if (nextExam && daysUntilNextExam !== null) {
      return `${nextExam.title} exam is in ${daysUntilNextExam} days. Your hardest priority lecture is placed in your peak focus window first, keeping later blocks light.`;
    }
    if (openTasks.length > 0 || dueRevisions.length > 0) {
      return `You have ${openTasks.length} open priorities and ${dueRevisions.length} due revisions today. Start with "${
        openTasks[0]?.title || dueRevisions[0]?.title
      }" during your peak focus window.`;
    }
    return `Your schedule is clear and balanced today. Start a 25-minute Pomodoro session or add your top 3 priorities below.`;
  }, [briefingText, nextExam, daysUntilNextExam, openTasks, dueRevisions]);

  // Inline Quick Add Task Handler (Page 3)
  const handleInlineAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineTaskTitle.trim()) return;
    await createTask({
      title: inlineTaskTitle.trim(),
      category: 'study',
      priority: 'high',
      status: 'todo',
      dueDate: todayDate,
      estimatedMinutes: 45,
      actualMinutes: 0,
    });
    setInlineTaskTitle('');
  };

  const handleGenerateBriefing = async () => {
    setLoadingBriefing(true);
    try {
      const res = await fetch('/api/ai/daily-briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contextSnapshot: {
            todayDate,
            pendingTasks: openTasks.slice(0, 5).map((t) => t.title),
            dueRevisions: dueRevisions.slice(0, 5).map((r) => r.title),
            prayerMethod: profile?.prayerMethod || 'Egypt',
          },
        }),
      });
      const data = await res.json();
      setBriefingText(data.briefing || '');
    } catch {
      setBriefingText(
        `You have ${openTasks.length} open tasks and ${dueRevisions.length} due revisions today.`
      );
    } finally {
      setLoadingBriefing(false);
    }
  };

  const handleOpenPlanMyDay = async () => {
    setShowPlanDayModal(true);
    await generateSmartSchedule({ targetDays: 1 });
  };

  // Study Time Chart Data
  const liveActivePomodoroMins =
    pomodoroState.mode === 'focus'
      ? Math.floor(pomodoroState.elapsedFocusSeconds / 60)
      : 0;

  const { chartData, totalStudyHours, totalPlannedHours } = useMemo(() => {
    const days: {
      date: string;
      day: string;
      studyHours: number;
      plannedHours: number;
    }[] = [];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    let sumHours = 0;
    let sumPlanned = 0;
    const numDays = chartRange === 'today' ? 1 : chartRange === '30d' ? 14 : 7;

    for (let i = numDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().split('T')[0];
      const dayLabel = chartRange === '30d' ? iso.slice(5) : dayNames[d.getDay()];

      const dayPomodoros = pomodoroSessions.filter(
        (s) => s.date === iso && s.mode === 'focus'
      );
      const isToday = iso === todayDate;
      const mins =
        dayPomodoros.reduce((acc, s) => acc + s.durationMinutes, 0) +
        (isToday ? liveActivePomodoroMins : 0);
      const h = Math.round((mins / 60) * 100) / 100;

      const dayTaskMins = tasks
        .filter((t) => t.dueDate === iso)
        .reduce((acc, t) => acc + (t.estimatedMinutes || 30), 0);
      const plannedH = Math.round((dayTaskMins / 60) * 100) / 100;

      sumHours += h;
      sumPlanned += plannedH;
      days.push({ date: iso, day: dayLabel, studyHours: h, plannedHours: plannedH });
    }
    return {
      chartData: days,
      totalStudyHours: Math.round(sumHours * 10) / 10,
      totalPlannedHours: Math.round(sumPlanned * 10) / 10,
    };
  }, [pomodoroSessions, tasks, chartRange, todayDate, liveActivePomodoroMins]);

  return (
    <div className="space-y-6 pb-8">
      {/* =====================================================================
          HEADER (PAGE 03 & PAGE 04)
         ===================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[var(--text-primary)]">
            {isCustomizing ? 'Dashboard' : greetingLabel}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            {isCustomizing
              ? 'Customize your command center'
              : `${formattedDateLabel} · ${currentTimeStr}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCustomizing((prev) => !prev)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              isCustomizing
                ? 'bg-[#315C4C] text-white border-[#315C4C]'
                : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[#315C4C]/40'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isCustomizing ? 'Done customizing' : 'Customize layout'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPlanMyDay}
            className="px-4 py-2 rounded-full bg-[#DCE8DC] hover:bg-[#cfe0cf] text-[#203F35] text-xs font-semibold transition-colors"
          >
            Reschedule day
          </button>

          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="px-4 py-2 rounded-full bg-[#315C4C] hover:bg-[#203F35] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add task</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          PAGE 04: DASHBOARD CUSTOMIZATION BANNER & WIDGET MANAGER
         ===================================================================== */}
      {isCustomizing && (
        <div className="p-5 rounded-2xl bg-[#DCE8DC] dark:bg-[#263B33] border border-[#315C4C]/15 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[#203F35] dark:text-[#F2F4F0]">
                Editing your dashboard
              </span>
              <span className="text-xs text-[#535A54] dark:text-[#B4C0B8]">
                Reorder widgets · tap the eye to hide or show · hidden widgets stay available
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsCustomizing(false)}
                className="px-4 py-1.5 rounded-full bg-[#315C4C] text-white text-xs font-semibold"
              >
                Done
              </button>
              <button
                type="button"
                onClick={handleResetLayout}
                className="px-4 py-1.5 rounded-full bg-white dark:bg-[#1C2924] text-[#1E2420] dark:text-[#F2F4F0] text-xs font-semibold border border-[#315C4C]/15 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Reset layout
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {widgets.map((w, idx) => (
              <div
                key={w.id}
                className={`p-3.5 rounded-2xl border-2 border-dashed flex items-center justify-between gap-2 transition-all ${
                  w.visible
                    ? 'bg-white/90 dark:bg-[#1C2924] border-[#315C4C]/40'
                    : 'bg-white/40 dark:bg-[#1C2924]/40 border-[#858B83]/30 opacity-60'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <GripVertical className="w-4 h-4 text-[#858B83] shrink-0" />
                  <span className="text-xs font-bold truncate">{w.label}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveWidgetOrder(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded hover:bg-[#DCE8DC] text-[10px] disabled:opacity-30"
                    title="Move earlier"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWidgetOrder(idx, 1)}
                    disabled={idx === widgets.length - 1}
                    className="p-1 rounded hover:bg-[#DCE8DC] text-[10px] disabled:opacity-30"
                    title="Move later"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWidgetVisibility(w.id)}
                    className="p-1.5 rounded-lg hover:bg-[#DCE8DC] text-[#315C4C] dark:text-[#8AB8A0]"
                    title={w.visible ? 'Hide widget' : 'Show widget'}
                  >
                    {w.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#535A54] dark:text-[#B4C0B8]">
            Hidden widgets (faded) stay available. Detailed analytics live inside each module, so
            the dashboard stays clean.
          </p>
        </div>
      )}

      {/* =====================================================================
          ROW 1: TODAY'S INSIGHT + GREETING & LEVEL CARD (PAGE 03)
         ===================================================================== */}
      {isWidgetVisible('welcome_insight') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left (7 cols): TODAY'S INSIGHT Soft Sage Banner */}
          <div className="lg:col-span-7 p-5 rounded-2xl bg-[#DCE8DC] dark:bg-[#263B33] border border-[#315C4C]/10 flex items-start sm:items-center gap-4">
            <button
              type="button"
              onClick={handleGenerateBriefing}
              disabled={loadingBriefing}
              className="w-12 h-12 rounded-2xl bg-[#315C4C] text-white flex items-center justify-center shrink-0 shadow-xs hover:bg-[#203F35] transition-colors"
              title="Click to refresh AI Daily Insight"
            >
              <Sparkles className={`w-5 h-5 ${loadingBriefing ? 'animate-spin' : ''}`} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#315C4C] dark:text-[#8AB8A0]">
                  TODAY&apos;S INSIGHT
                </span>
                <button
                  type="button"
                  onClick={() => onOpenSpoonFeeder()}
                  className="text-[11px] font-medium text-[#315C4C] dark:text-[#8AB8A0] hover:underline"
                >
                  Ask AI →
                </button>
              </div>
              <p className="text-sm sm:text-[15px] font-semibold text-[#1E2420] dark:text-[#F2F4F0] mt-0.5 leading-snug">
                {defaultInsightText}
              </p>
            </div>
          </div>

          {/* Right (5 cols): Greeting & Level Card (Clickable -> Opens Life Game) */}
          <div className="lg:col-span-5 sage-card p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[var(--text-primary)] truncate">
                {greetingLabel}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">{formattedDateLabel}</p>
              <p className="text-[11px] text-[#315C4C] dark:text-[#8AB8A0] font-medium mt-1.5">
                {profile?.coins ?? 0} coins · {profile?.streakDays ?? 0}d streak
              </p>
            </div>

            <button
              type="button"
              onClick={() => openRpgWorld('study_room')}
              className="p-3 rounded-2xl bg-[#F7F6F0] dark:bg-[#23332D] hover:bg-[#EDE7D9] dark:hover:bg-[#2E463C] border border-[var(--border-subtle)] flex items-center gap-3 text-left transition-colors shrink-0"
              title="Click to enter Life Game Pixel Room"
            >
              <div className="w-10 h-10 rounded-xl bg-[#EDE7D9] dark:bg-[#141E1A] flex items-center justify-center overflow-hidden shrink-0">
                <PixelAvatarSprite avatar={rpgState.avatar} size={34} />
              </div>
              <div className="min-w-[115px]">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Level {rpgLevelInfo.level} · {rpgRankEval.rank}
                </div>
                <div className="w-full h-2 rounded-full bg-[#DCE8DC] dark:bg-[#141E1A] mt-1.5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#315C4C] dark:bg-[#8AB8A0]"
                    style={{ width: `${rpgLevelInfo.progressPercent}%` }}
                  />
                </div>
                <div className="text-[10px] text-[var(--text-muted)] font-mono mt-1">
                  {profile?.xp ?? 0} XP · Life Game →
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          ROW 2: 3-COLUMN CORE COMMAND CENTER (PAGE 03)
          Col 1: Top 3 priorities + Inline Add + Up next
          Col 2: Daily schedule timeline
          Col 3: Progress overview (4 rings) + Quick actions
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* COLUMN 1 (4 cols): TOP 3 PRIORITIES + INLINE ADD + UP NEXT */}
        {isWidgetVisible('priorities') && (
          <div className="lg:col-span-4 sage-card p-5 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Top 3 priorities
                </h2>
                <button
                  type="button"
                  onClick={onOpenQuickAdd}
                  className="text-xs font-medium text-[var(--text-muted)] hover:text-[#315C4C]"
                >
                  quick add +
                </button>
              </div>

              {/* Priority List */}
              {tasks.length > 0 ? (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {tasks.slice(0, 4).map((t) => {
                    const isDone = t.status === 'completed';
                    const badgeClass =
                      t.category === 'study'
                        ? 'pill-study'
                        : t.priority === 'critical' || t.priority === 'high'
                        ? 'pill-revision'
                        : 'pill-fixed';
                    const badgeLabel =
                      t.category === 'study'
                        ? 'Study'
                        : t.priority === 'high' || t.priority === 'critical'
                        ? 'Revision'
                        : t.category;

                    return (
                      <div
                        key={t.id}
                        className="py-3 first:pt-0 flex items-start justify-between gap-3 group"
                      >
                        <div
                          onClick={() => {
                            playSound(isDone ? 'toggleOff' : 'success');
                            updateTaskStatus(t, isDone ? 'todo' : 'completed');
                          }}
                          className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer tactile-press"
                        >
                          <div
                            className={`mt-0.5 w-4 h-4 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                              isDone
                                ? 'bg-[#315C4C] border-[#315C4C] text-white'
                                : 'border-[#858B83] bg-transparent'
                            }`}
                          >
                            {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-semibold truncate ${
                                isDone
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {t.title}
                            </p>
                            <p className="text-xs text-[var(--text-muted)] mt-0.5">
                              {t.scheduledStart ? `${t.scheduledStart} · ` : ''}
                              {t.estimatedMinutes || 30} min
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${badgeClass}`}
                          >
                            {badgeLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteTask(t.id)}
                            className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[#8A3329] transition-opacity"
                            title="Delete task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                  No priority tasks yet. Add your top 3 priorities below.
                </div>
              )}

              {/* Inline "Add a task..." Input (Page 3) */}
              <form
                onSubmit={handleInlineAddTask}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F7F6F0] dark:bg-[#23332D] border border-[var(--border-subtle)]"
              >
                <input
                  type="text"
                  value={inlineTaskTitle}
                  onChange={(e) => setInlineTaskTitle(e.target.value)}
                  placeholder="Add a task..."
                  className="bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none flex-1"
                />
                <button
                  type="submit"
                  className="text-[var(--text-muted)] hover:text-[#315C4C] font-bold text-base leading-none pl-2"
                  title="Add task"
                >
                  +
                </button>
              </form>
            </div>

            {/* "Up next" Soft Sand Box (Page 3) */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-primary)]">Up next</span>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[#315C4C]"
                >
                  All tasks ({tasks.length}) →
                </button>
              </div>
              <div
                onClick={() => onNavigate('planner')}
                className="p-3.5 rounded-2xl bg-[#EDE7D9] dark:bg-[#2A332D] flex items-center gap-4 cursor-pointer hover:opacity-95 transition-opacity"
              >
                <span className="text-xl font-bold font-mono text-[#1E2420] dark:text-[#F2F4F0]">
                  {nextUpItem ? nextUpItem.startTime : currentTimeStr}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1E2420] dark:text-[#F2F4F0] truncate">
                    {nextUpItem
                      ? nextUpItem.title
                      : openTasks[0]?.title || 'Start Peak Focus Session'}
                  </p>
                  <p className="text-[11px] text-[#535A54] dark:text-[#B4C0B8]">
                    {nextUpItem
                      ? `${nextUpItem.startTime} – ${nextUpItem.endTime}`
                      : 'Scheduled from now'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* COLUMN 2 (4 cols): DAILY SCHEDULE TIMELINE (PAGE 03) */}
        {isWidgetVisible('daily_schedule') && (
          <div className="lg:col-span-4 sage-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Daily schedule
              </h2>
              <button
                type="button"
                onClick={handleOpenPlanMyDay}
                className="text-xs font-medium text-[var(--text-muted)] hover:text-[#315C4C] flex items-center gap-1"
              >
                <span>reschedule</span>
                <ArrowUpDown className="w-3 h-3" />
              </button>
            </div>

            {/* Red Current Time Indicator Bar */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-[var(--text-muted)] w-12">
                {currentTimeStr}
              </span>
              <div className="flex-1 flex items-center">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D9534F] shrink-0" />
                <div className="h-[2px] w-full bg-[#D9534F]" />
              </div>
            </div>

            {/* Hourly Blocks */}
            <div className="space-y-2.5 flex-1">
              {todayEvents.length > 0 ? (
                todayEvents.slice(0, 5).map((ev, idx) => {
                  const isHardStudy = idx === 0 && ev.eventType === 'study_block';
                  const isRevision =
                    ev.title.toLowerCase().includes('revision') ||
                    ev.title.toLowerCase().includes('review');
                  const isFixed =
                    ev.eventType === 'fixed' ||
                    ev.eventType === 'prayer' ||
                    ev.isProtectedAnchor;

                  const blockStyle = isHardStudy
                    ? 'bg-[#315C4C] text-white'
                    : isRevision
                    ? 'bg-[#F3E3B8] text-[#5C4512]'
                    : isFixed
                    ? 'bg-[#EDE7D9] text-[#3D3A33]'
                    : 'bg-[#DCE8DC] text-[#203F35]';

                  return (
                    <div key={ev.id} className="flex items-stretch gap-2.5">
                      <span className="text-[11px] font-mono text-[var(--text-muted)] w-12 pt-2 shrink-0">
                        {ev.startTime}
                      </span>
                      <div
                        onClick={() => onNavigate('planner')}
                        className={`flex-1 p-3 rounded-xl cursor-pointer transition-transform hover:scale-[1.01] ${blockStyle}`}
                      >
                        <p className="text-xs font-bold truncate">{ev.title}</p>
                        <p className="text-[11px] opacity-80 mt-0.5">
                          {isFixed ? `Fixed · ${ev.startTime}` : `${ev.startTime} – ${ev.endTime}`}
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                /* When no calendar events are saved yet, show adaptive preview from real tasks/study items */
                <>
                  <div className="flex items-stretch gap-2.5">
                    <span className="text-[11px] font-mono text-[var(--text-muted)] w-12 pt-2 shrink-0">
                      Now
                    </span>
                    <div
                      onClick={() => onNavigate('planner')}
                      className="flex-1 p-3.5 rounded-xl bg-[#315C4C] text-white cursor-pointer"
                    >
                      <p className="text-xs font-bold truncate">
                        {openTasks[0]?.title ||
                          studyItems[0]?.title ||
                          'Peak Focus Study Block'}
                      </p>
                      <p className="text-[11px] text-[#DCE8DC] mt-0.5">
                        Hard · peak focus window
                      </p>
                    </div>
                  </div>

                  {openTasks[1] && (
                    <div className="flex items-stretch gap-2.5">
                      <span className="text-[11px] font-mono text-[var(--text-muted)] w-12 pt-2 shrink-0">
                        +60m
                      </span>
                      <div
                        onClick={() => onNavigate('planner')}
                        className="flex-1 p-3 rounded-xl bg-[#DCE8DC] text-[#203F35] cursor-pointer"
                      >
                        <p className="text-xs font-bold truncate">{openTasks[1].title}</p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-stretch gap-2.5">
                    <span className="text-[11px] font-mono text-[var(--text-muted)] w-12 pt-2 shrink-0">
                      +2h
                    </span>
                    <div
                      onClick={() => onNavigate('study')}
                      className="flex-1 p-3 rounded-xl bg-[#F3E3B8] text-[#5C4512] cursor-pointer"
                    >
                      <p className="text-xs font-bold truncate">
                        {dueRevisions[0]?.title || 'Active Recall & Revision'}
                      </p>
                    </div>
                  </div>
                </>
              )}

              {/* Buffer Block (Diagonal Stripes from Page 3) */}
              <div className="flex items-stretch gap-2.5">
                <span className="text-[11px] font-mono text-[var(--text-muted)] w-12 pt-1.5 shrink-0">
                  Buffer
                </span>
                <div className="flex-1 px-3 py-2 rounded-xl lifeos-buffer-stripes text-xs font-medium text-[#535A54] dark:text-[#B4C0B8]">
                  Buffer · Reserved for the unexpected
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">
                {todayEvents.length} blocks scheduled today
              </span>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="font-semibold text-[#315C4C] dark:text-[#8AB8A0] hover:underline"
              >
                Open Planner →
              </button>
            </div>
          </div>
        )}

        {/* COLUMN 3 (4 cols): ROTARY FOCUS DIAL + PROGRESS RINGS + QUICK ACTIONS */}
        {isWidgetVisible('progress_actions') && (
          <div className="lg:col-span-4 space-y-5 flex flex-col justify-between">
            {/* Tactile Rotary Focus Dial Card (Inspired by Reference Video 00:00–00:02) */}
            <div
              key={dialPulseKey}
              className={`sage-card p-5 space-y-4 ${dialPulseKey > 0 ? 'animate-sound-pulse' : ''}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    Focus dial
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {pomodoroState.category} · {pomodoroState.running ? 'Session active' : 'Ready'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={pomodoroState.running}
                  onClick={() => {
                    playSound(pomodoroState.running ? 'toggleOff' : 'toggleOn');
                    setDialPulseKey((k) => k + 1);
                    togglePomodoro();
                  }}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    pomodoroState.running
                      ? 'justify-end'
                      : 'bg-[#CBD2C9] dark:bg-[#35403A] justify-start'
                  }`}
                  style={pomodoroState.running ? { backgroundColor: 'var(--accent)' } : undefined}
                  title={pomodoroState.running ? 'Pause Focus Timer' : 'Start Focus Timer'}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs flex items-center justify-center">
                    {pomodoroState.running ? (
                      <Pause className="w-2.5 h-2.5 text-[#1A221D]" />
                    ) : (
                      <Play className="w-2.5 h-2.5 text-[#1A221D]" />
                    )}
                  </span>
                </button>
              </div>

              {/* Circular Rotary Gauge */}
              <div className="flex items-center justify-center gap-4 py-1">
                <button
                  type="button"
                  onClick={() => {
                    playSound('dialTick');
                    setDialPulseKey((k) => k + 1);
                    const nextMins = Math.max(10, (pomodoroState.focusMinutesPreset || 25) - 5);
                    updatePomodoroConfig({ focusMinutesPreset: nextMins });
                  }}
                  className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center justify-center text-[var(--text-primary)] tactile-press"
                  title="Decrease focus block by 5m"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <div
                  onClick={() => {
                    playSound('click');
                    onNavigate('pomodoro');
                  }}
                  className="relative w-32 h-32 flex items-center justify-center cursor-pointer tactile-press"
                  title="Open Focus Room"
                >
                  <svg className="w-32 h-32 -rotate-[220deg]" viewBox="0 0 120 120">
                    <circle
                      cx="60"
                      cy="60"
                      r="48"
                      fill="none"
                      stroke="var(--border-glass)"
                      strokeWidth="8"
                      strokeDasharray="225 310"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="48"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="8"
                      strokeDasharray={`${Math.min(
                        225,
                        ((pomodoroState.focusMinutesPreset || 25) / 90) * 225
                      )} 310`}
                      strokeLinecap="round"
                      className="transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                      {pomodoroState.running
                        ? `${String(Math.floor(pomodoroState.remainingSeconds / 60)).padStart(
                            2,
                            '0'
                          )}:${String(pomodoroState.remainingSeconds % 60).padStart(2, '0')}`
                        : `${pomodoroState.focusMinutesPreset || 25}m`}
                    </span>
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                      {pomodoroState.running ? 'Remaining' : 'Target block'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    playSound('dialTick');
                    setDialPulseKey((k) => k + 1);
                    const nextMins = Math.min(90, (pomodoroState.focusMinutesPreset || 25) + 5);
                    updatePomodoroConfig({ focusMinutesPreset: nextMins });
                  }}
                  className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center justify-center text-[var(--text-primary)] tactile-press"
                  title="Increase focus block by 5m"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* 4 Compact Progress Rings */}
              <div className="grid grid-cols-4 gap-1 pt-2 border-t border-[var(--border-subtle)]">
                <CircularRing
                  percent={completionPct}
                  label="Tasks"
                  color="var(--accent)"
                  onClick={() => {
                    playSound('click');
                    onNavigate('tasks');
                  }}
                />
                <CircularRing
                  percent={studyProgressPct}
                  label="Study"
                  color="#D9A441"
                  onClick={() => {
                    playSound('click');
                    onNavigate('study');
                  }}
                />
                <CircularRing
                  percent={habitsPct}
                  label="Habits"
                  color="#2E7D5B"
                  onClick={() => {
                    playSound('click');
                    onNavigate('goals');
                  }}
                />
                <CircularRing
                  percent={focusPct}
                  label="Focus"
                  color="#6D93AD"
                  onClick={() => {
                    playSound('click');
                    onNavigate('pomodoro');
                  }}
                />
              </div>
            </div>

            {/* Quick Actions Card */}
            <div className="sage-card p-5 space-y-3">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Quick actions
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playSound('click');
                    onNavigate('pomodoro');
                  }}
                  className="px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5 transition-colors tactile-press"
                >
                  <Timer className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Start Pomodoro</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('click');
                    onOpenQuickAdd();
                  }}
                  className="px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5 transition-colors tactile-press"
                >
                  <Plus className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Add task</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('click');
                    onNavigate('health', 'measurements');
                  }}
                  className="px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5 transition-colors tactile-press"
                >
                  <HeartPulse className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Log measurement</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('click');
                    onNavigate('study');
                  }}
                  className="px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5 transition-colors tactile-press"
                >
                  <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Study session</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('click');
                    onOpenSpoonFeeder();
                  }}
                  className="px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5 transition-colors tactile-press"
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Ask AI</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          ROW 3: SECONDARY MODULAR CARDS (PAGE 04: FINANCE, HABITS, HEALTH/WATER)
         ===================================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Habit Streaks Card */}
        {isWidgetVisible('habit_streaks') && (
          <div className="sage-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#D9A441]" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Habit streaks
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-medium text-[#315C4C] dark:text-[#8AB8A0] hover:underline"
              >
                Habits &amp; Goals →
              </button>
            </div>

            {habits.length > 0 ? (
              <div className="space-y-2">
                {habits.slice(0, 4).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      playSound(h.completedToday ? 'toggleOff' : 'success');
                      toggleHabitOrGoalCompletion(h);
                    }}
                    className="w-full p-2.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-secondary)]/50 border border-[var(--border-subtle)] flex items-center justify-between text-xs transition-colors tactile-press"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                          h.completedToday
                            ? 'bg-[#315C4C] text-white'
                            : 'border border-[#858B83]'
                        }`}
                      >
                        {h.completedToday && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span className="font-medium truncate">{h.title}</span>
                    </div>
                    <span className="text-[11px] font-bold text-[#D9A441] shrink-0">
                      🔥 {h.streakCount || 0}d
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)] py-4">
                No habits added yet. Open Habits &amp; Goals to start tracking daily streaks.
              </p>
            )}
          </div>
        )}

        {/* Health, BMI & Water Intake Card */}
        {isWidgetVisible('health_water') && (
          <div className="sage-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Health, BMI &amp; Water intake
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('health')}
                className="text-xs font-medium text-[#315C4C] dark:text-[#8AB8A0] hover:underline"
              >
                Health →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div
                onClick={() => onNavigate('health', 'measurements')}
                className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] cursor-pointer"
              >
                <span className="text-[11px] text-[var(--text-muted)]">Weight &amp; BMI</span>
                <p className="text-base font-bold mt-0.5">
                  {latestWeight ? `${latestWeight} kg` : '—'}
                </p>
                <p className="text-[10px] text-[#315C4C] dark:text-[#8AB8A0] font-mono">
                  {latestBmi ? `BMI ${latestBmi} · ${userHeightCm}cm` : `${personalRecords.length} PRs`}
                </p>
              </div>

              <div
                onClick={() => onNavigate('health', 'nutrition')}
                className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] cursor-pointer"
              >
                <span className="text-[11px] text-[var(--text-muted)]">Nutrition</span>
                <p className="text-base font-bold mt-0.5">{todayCalories} kcal</p>
                <p className="text-[10px] text-[var(--text-muted)] font-mono">
                  {todayProtein}g / {proteinTarget}g prot
                </p>
              </div>
            </div>

            {/* Interactive Water Droplets (Page 11 style) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Water · {waterGlasses} of 8 glasses
                </span>
                <span className="text-[11px] text-[var(--text-muted)] font-mono">
                  {(waterLoggedMl / 1000).toFixed(1)} / {(waterTargetMl / 1000).toFixed(1)} L
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {Array.from({ length: 8 }).map((_, idx) => {
                  const filled = idx < waterGlasses;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        playSound(idx === 7 ? 'success' : 'dialTick');
                        updateProfileSettings({ waterLoggedTodayMl: (idx + 1) * 375 });
                      }}
                      className={`h-7 flex-1 rounded-lg border text-[10px] font-bold transition-all tactile-press ${
                        filled
                          ? 'bg-[#6D93AD] border-[#6D93AD] text-white'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                      }`}
                      title={`Log ${(idx + 1) * 375} ml`}
                    >
                      💧
                    </button>
                  );
                })}
              </div>
              {todayWorkoutPlanned && (
                <p className="text-[11px] text-[#315C4C] dark:text-[#8AB8A0] pt-1 truncate">
                  Planned workout: {todayWorkoutPlanned.templateName}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Finance Snapshot Card */}
        {isWidgetVisible('finance_snapshot') && (
          <div className="sage-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Finance snapshot
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('finance')}
                className="text-xs font-medium text-[#315C4C] dark:text-[#8AB8A0] hover:underline"
              >
                Finance →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-muted)]">Income (month)</span>
                <p className="text-base font-bold text-[#315C4C] dark:text-[#8AB8A0] tabular-nums mt-0.5">
                  {currency} {Math.round(monthIncome).toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-muted)]">Expenses (month)</span>
                <p className="text-base font-bold text-[var(--text-primary)] tabular-nums mt-0.5">
                  {currency} {Math.round(monthExpenses).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
              <span className="text-[var(--text-muted)]">Net monthly balance</span>
              <span className="font-bold font-mono text-[var(--text-primary)]">
                {currency} {Math.round(monthIncome - monthExpenses).toLocaleString()}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Video-Inspired Dual-Bar Telemetry + Donut Ring Card (00:06–00:10) */}
      {isWidgetVisible('study_analytics') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 sage-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Focus &amp; planned output ({totalStudyHours}h focused · {totalPlannedHours}h planned)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Completed Pomodoro focus blocks vs. scheduled task volume
                </p>
              </div>
              <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
                {(['today', '7d', '30d'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      playSound('click');
                      setChartRange(r);
                    }}
                    className={`px-3 py-1 rounded-lg font-semibold uppercase transition-colors ${
                      chartRange === r
                        ? 'text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                    style={chartRange === r ? { backgroundColor: 'var(--accent)' } : undefined}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  onMouseMove={(state) => {
                    if (state && state.isTooltipActive) {
                      playSound('hover');
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(133,139,131,0.12)" vertical={false} />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-glass)',
                      borderRadius: '0.85rem',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="studyHours"
                    name="Focused (h)"
                    fill="var(--accent)"
                    radius={[5, 5, 0, 0]}
                  />
                  <Bar
                    dataKey="plannedHours"
                    name="Planned (h)"
                    fill="#D9A441"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right 4-Col Donut Summary Ring (Video 00:06–00:10 Solar Donut style) */}
          <div className="lg:col-span-4 sage-card p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Daily goal adherence
              </h3>
              <span className="text-xs font-mono text-[var(--text-muted)]">
                {todayDate}
              </span>
            </div>

            <div className="flex items-center justify-center py-2">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 110 110">
                  <circle
                    cx="55"
                    cy="55"
                    r="44"
                    fill="none"
                    stroke="var(--bg-secondary)"
                    strokeWidth="11"
                  />
                  <circle
                    cx="55"
                    cy="55"
                    r="44"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 44}
                    strokeDashoffset={
                      2 *
                      Math.PI *
                      44 *
                      (1 - Math.round((completionPct + habitsPct + focusPct) / 3) / 100)
                    }
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute flex flex-col items-center">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                    {Math.round((completionPct + habitsPct + focusPct) / 3)}%
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">Overall</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Tasks done</span>
                <span className="font-mono font-semibold tabular-nums">
                  {completedTasksCount} / {totalTasksCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Focused today</span>
                <span className="font-mono font-semibold tabular-nums">
                  {todayFocusMinutes} min
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Habits done</span>
                <span className="font-mono font-semibold tabular-nums">
                  {habitsDone} / {habitsTotal}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Context-Aware Plan My Day Modal */}
      {showPlanDayModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <SmartSchedulerPanel onClose={() => setShowPlanDayModal(false)} />
          </div>
        </div>
      )}
    </div>
  );
};
