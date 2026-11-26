import React, { useState, useEffect, useMemo } from 'react';
import { LifeOSProvider, useLifeOS } from './context/LifeOSContext';
import { DashboardView } from './components/DashboardView';
import { CalendarTasksView } from './components/CalendarTasksView';
import { TasksView } from './components/TasksView';
import { PomodoroView } from './components/PomodoroView';
import { StudyView } from './components/StudyView';
import { LibraryView } from './components/LibraryView';
import { HealthView } from './components/HealthView';
import { FinanceView } from './components/FinanceView';
import { GoalsRankView } from './components/GoalsRankView';
import { AnalyticsView } from './components/AnalyticsView';
import { SpoonFeederPanel } from './components/SpoonFeederPanel';
import { SettingsView } from './components/SettingsView';
import { QuickAddModal } from './components/QuickAddModal';
import { SmartSchedulerPanel } from './components/SmartSchedulerPanel';
import { RpgGamificationWorld } from './components/RpgGamificationWorld';
import { PixelAvatarSprite } from './components/PixelStudyRoomCanvas';
import { CommunityView } from './components/CommunityView';
import { AppearanceProvider, useAppearance } from './context/AppearanceContext';
import {
  Home,
  CalendarRange,
  BookOpen,
  HeartPulse,
  Library,
  BarChart3,
  Sparkles,
  Settings,
  Search,
  Bell,
  Plus,
  Sun,
  Moon,
  X,
  Play,
  Pause,
  CheckCircle2,
  PanelLeftClose,
  PanelLeftOpen,
  MoreHorizontal,
  CheckSquare,
  Calendar,
  Timer,
  Wand2,
  Target,
  Wallet,
  Coins,
  Gamepad2,
  Users,
  Check,
  Volume2,
  VolumeX,
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'study'
  | 'planner'
  | 'plan'
  | 'calendar'
  | 'tasks'
  | 'pomodoro'
  | 'focus'
  | 'health'
  | 'goals'
  | 'gamification'
  | 'rank'
  | 'ai-assistant'
  | 'spoon-feeder'
  | 'finance-life'
  | 'life'
  | 'finance'
  | 'library'
  | 'insights'
  | 'analytics'
  | 'settings'
  | 'community';

type PrimaryModuleId =
  | 'dashboard'
  | 'calendar'
  | 'planner'
  | 'study'
  | 'health'
  | 'goals'
  | 'finance'
  | 'focus'
  | 'gamification'
  | 'ai-assistant'
  | 'analytics'
  | 'library'
  | 'community'
  | 'settings';

type StudySubView = 'lectures' | 'focus-room';
type PlannerSubView = 'scheduler' | 'tasks' | 'calendar' | 'pomodoro';

interface SidebarNavItem {
  id: PrimaryModuleId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

// Visual Concept Book Sidebar Order + Standalone Calendar Category + Website Features
const SIDEBAR_ITEMS: SidebarNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', subtitle: 'Calm daily overview', icon: Home },
  { id: 'calendar', label: 'Calendar', subtitle: 'Google-style Day, Week, Month & Schedule', icon: Calendar },
  { id: 'planner', label: 'Planner & Tasks', subtitle: 'AI Day Plan, Tasks & Priorities', icon: CalendarRange },
  { id: 'study', label: 'Study', subtitle: 'Subjects, lectures, exams & flashcards', icon: BookOpen },
  { id: 'health', label: 'Health', subtitle: 'Body metrics, workouts, PRs & nutrition', icon: HeartPulse },
  { id: 'goals', label: 'Habits & Goals', subtitle: '14-day habit matrix & AI goal breakdown', icon: Target },
  { id: 'finance', label: 'Finance', subtitle: 'Balance, budgets, savings & subscriptions', icon: Wallet },
  { id: 'focus', label: 'Focus', subtitle: '5 environments, focus room & sessions', icon: Timer },
  { id: 'gamification', label: 'Life Game', subtitle: 'Pixel-art RPG world, quests & shop', icon: Gamepad2 },
  { id: 'ai-assistant', label: 'AI Assistant', subtitle: 'Context-aware copilot & memory', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', subtitle: 'Weekly review & real data insights', icon: BarChart3 },
  { id: 'library', label: 'Library', subtitle: 'Books, notes & flashcard synthesis', icon: Library },
  { id: 'community', label: 'Community', subtitle: 'Co-focus circles & blueprints', icon: Users },
  { id: 'settings', label: 'Settings', subtitle: 'Routines, AI permissions & privacy', icon: Settings },
];

const CONTEXTUAL_AI_PROMPTS: Record<PrimaryModuleId, string[]> = {
  dashboard: [
    'Brief me on my top 3 priorities and due revisions today',
    'Generate a realistic time-blocked schedule for the rest of today',
    'What requires my immediate attention across study, tasks, and health?',
  ],
  calendar: [
    'Find open focus slots on my calendar this week and block 2 study sessions',
    'Check my calendar for any overlapping events or exam conflicts',
    'Reschedule my missed morning block to the next conflict-free slot',
  ],
  planner: [
    'Generate a context-aware schedule for today respecting my energy profile',
    'I missed my morning session — adapt my schedule without overloading tomorrow',
    'Create a high-priority task and schedule a 45m focus block',
  ],
  study: [
    'Summarize an attached lecture PDF and generate active-recall flashcards',
    'Prioritize my unstudied lectures based on upcoming exam proximity',
    'Quiz me on my active study modules with 3 progressive questions',
  ],
  health: [
    'Log a high-protein meal (650 kcal, 45g protein) and 500ml water',
    'Analyze my weekly training load, recovery, BMI, and 7-day weight trend',
    'Schedule a conflict-free Push Day workout session on my calendar',
  ],
  goals: [
    'Create a daily habit and link a new milestone goal',
    'Suggest 3 high-leverage habits to improve my daily consistency',
    'Audit my active habits and streak momentum',
  ],
  finance: [
    'Record an expense and summarize my monthly budget status',
    'Analyze my spending by category and savings rate this month',
    'Check my upcoming recurring subscriptions',
  ],
  focus: [
    'Start a 45-minute deep focus block on my highest-priority lecture',
    'Analyze my most productive hours and weekly focus consistency',
    'Suggest the best focus environment for exam revision',
  ],
  gamification: [
    'Show how many XP and coins I need for my next rank level',
    'Generate 3 personalized RPG daily quests based on my tasks and lectures',
    'Which study room upgrades can I unlock with my current coins?',
  ],
  'ai-assistant': [
    'Audit my entire workspace and tell me my top 3 priorities today',
    'Generate a context-aware schedule for today and tomorrow',
    'Summarize the attached lecture PDF and create active-recall flashcards',
  ],
  analytics: [
    'Audit my planned vs completed study hours over the past 7 days',
    'Generate a weekly review summary from my real tasks, habits, and focus sessions',
    'Where is my time going this week?',
  ],
  library: [
    'Convert takeaways from my latest library note into study flashcards',
    'Summarize my active reading list and key insights',
    'Link my latest book note to a study module',
  ],
  community: [
    'Suggest a 50-minute co-focus study block for my next lecture',
    'Help me draft a verified milestone post from my weekly progress',
    'Recommend an accountability sprint aligned with my exam schedule',
  ],
  settings: [
    'Review my current AI autonomy permissions and energy profile',
    'Help me configure my daily wake/sleep window and prayer buffer',
    'Export a summary of my workspace records',
  ],
};

const LifeOSShell: React.FC = () => {
  const {
    profile,
    tasks,
    events,
    studyItems,
    knowledgeItems,
    aiLogs,
    pomodoroState,
    togglePomodoro,
    completePomodoroSession,
    dismissPomodoroAlert,
    rpgState,
    rpgRankEval,
    rpgLevelInfo,
    isRpgWorldOpen,
    rpgWorldInitialTab,
    openRpgWorld,
    closeRpgWorld,
    levelUpBanner,
    dismissLevelUpBanner,
  } = useLifeOS();

  const {
    resolvedTheme: theme,
    setThemeMode,
    soundEnabled,
    setSoundEnabled,
    playSound,
  } = useAppearance();

  const [activeModule, setActiveModule] = useState<PrimaryModuleId>('dashboard');
  const [studySubView, setStudySubView] = useState<StudySubView>('lectures');
  const [plannerSubView, setPlannerSubView] = useState<PlannerSubView>('scheduler');
  const [healthSubPage, setHealthSubPage] = useState<string>('measurements');

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAiDrawer, setShowAiDrawer] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Unified navigation router that maps every legacy and new destination cleanly
  const navigateTo = (dest: string, subTab?: string) => {
    playSound('navigate');
    setMobileMoreOpen(false);
    if (dest === 'overview' || dest === 'dashboard' || dest === 'home') {
      setActiveModule('dashboard');
    } else if (dest === 'study') {
      setActiveModule('study');
      setStudySubView(subTab === 'focus-room' ? 'focus-room' : 'lectures');
    } else if (dest === 'planner' || dest === 'plan') {
      setActiveModule('planner');
      if (
        subTab === 'tasks' ||
        subTab === 'calendar' ||
        subTab === 'pomodoro' ||
        subTab === 'scheduler'
      ) {
        setPlannerSubView(subTab);
      }
    } else if (dest === 'tasks') {
      setActiveModule('planner');
      setPlannerSubView('tasks');
    } else if (dest === 'calendar') {
      setActiveModule('calendar');
    } else if (dest === 'pomodoro' || dest === 'focus') {
      setActiveModule('focus');
    } else if (dest === 'scheduler' || dest === 'smart-schedule') {
      setActiveModule('planner');
      setPlannerSubView('scheduler');
    } else if (dest === 'health') {
      setActiveModule('health');
      if (subTab) setHealthSubPage(subTab);
    } else if (dest === 'goals') {
      setActiveModule('goals');
    } else if (dest === 'gamification' || dest === 'rank') {
      setActiveModule('gamification');
    } else if (dest === 'ai-assistant' || dest === 'spoon_feeder' || dest === 'spoon-feeder') {
      setActiveModule('ai-assistant');
    } else if (dest === 'finance-life' || dest === 'finance' || dest === 'life') {
      setActiveModule('finance');
    } else if (dest === 'library') {
      setActiveModule('library');
    } else if (dest === 'insights' || dest === 'analytics') {
      setActiveModule('analytics');
    } else if (dest === 'settings') {
      setActiveModule('settings');
    } else if (dest === 'community') {
      setActiveModule('community');
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setShowQuickAdd((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setShowAiDrawer((prev) => !prev);
      } else if (e.key === 'Escape') {
        setShowQuickAdd(false);
        setShowSearchModal(false);
        setShowNotifications(false);
        setShowAiDrawer(false);
        setMobileMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleToggleTheme = (newTheme: 'dark' | 'light') => {
    setThemeMode(newTheme);
  };

  const completedTasksCount = tasks.filter((t) => t.status === 'completed').length;
  const totalTasksCount = tasks.length;
  const openTasksCount = totalTasksCount - completedTasksCount;

  const todayStr = new Date().toISOString().split('T')[0];
  const dueTodayTasks = tasks.filter(
    (t) => t.status !== 'completed' && t.dueDate.startsWith(todayStr)
  );
  const pendingAiLogs = aiLogs.filter((l) => l.status === 'pending_approval');
  const dueRevisions = studyItems.filter(
    (s) => s.status === 'review_due' || s.nextReviewDate <= todayStr
  );

  const notifications = useMemo(() => {
    const list: { id: string; title: string; subtitle: string; dest: string }[] = [];
    for (const p of pendingAiLogs) {
      list.push({
        id: `ai-${p.id}`,
        title: `AI Approval Needed: ${p.toolName}`,
        subtitle: p.summary,
        dest: 'ai-assistant',
      });
    }
    for (const t of dueTodayTasks.slice(0, 4)) {
      list.push({
        id: `task-${t.id}`,
        title: `Task due today: ${t.title}`,
        subtitle: `${t.category} · ${t.estimatedMinutes}m · ${t.priority}`,
        dest: 'tasks',
      });
    }
    for (const s of dueRevisions.slice(0, 3)) {
      list.push({
        id: `study-${s.id}`,
        title: `Study review due: ${s.title}`,
        subtitle: `${s.itemType} · Stage R${s.repetitionCount}`,
        dest: 'study',
      });
    }
    return list;
  }, [pendingAiLogs, dueTodayTasks, dueRevisions]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedTasks = tasks
      .filter(
        (t) => !q || t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)
      )
      .slice(0, 5);
    const matchedStudy = studyItems
      .filter(
        (s) =>
          !q ||
          s.title.toLowerCase().includes(q) ||
          (s.notes || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
    const matchedNotes = knowledgeItems
      .filter(
        (k) =>
          !q ||
          k.title.toLowerCase().includes(q) ||
          (k.takeaways || '').toLowerCase().includes(q)
      )
      .slice(0, 5);
    const matchedEvents = events
      .filter((ev) => !q || ev.title.toLowerCase().includes(q))
      .slice(0, 4);
    return { matchedTasks, matchedNotes, matchedStudy, matchedEvents };
  }, [searchQuery, tasks, studyItems, knowledgeItems, events]);

  const currentModuleMeta = useMemo(() => {
    const found = SIDEBAR_ITEMS.find((i) => i.id === activeModule);
    return (
      found || {
        id: 'dashboard' as PrimaryModuleId,
        label: 'Dashboard',
        subtitle: 'Calm daily overview',
        icon: Home,
      }
    );
  }, [activeModule]);

  return (
    <div className="min-h-screen text-[var(--text-primary)] flex flex-col lg:flex-row lg:gap-3 lg:p-3">
      {/* =====================================================================
          DESKTOP FLOATING GLASS SIDEBAR DOCK (Matches Reference Video Rail)
         ===================================================================== */}
      <aside
        className={`hidden lg:flex flex-col justify-between shrink-0 sage-glass sticky top-3 h-[calc(100vh-1.5rem)] transition-all duration-200 ${
          sidebarCollapsed ? 'w-18 p-3' : 'w-60 px-3.5 py-4'
        }`}
      >
        <div className="space-y-4 overflow-y-auto pr-0.5">
          {/* Brand Logo */}
          <div className="flex items-center justify-between px-1.5">
            <button
              onClick={() => navigateTo('dashboard')}
              className="flex items-center gap-2.5 text-left min-w-0 tactile-press"
            >
              <div
                className="w-7 h-7 rounded-lg text-[#FFFFFF] flex items-center justify-center shrink-0 shadow-xs"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </div>
              {!sidebarCollapsed && (
                <span className="text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                  Life OS
                </span>
              )}
            </button>
            <button
              onClick={() => {
                playSound('click');
                setSidebarCollapsed((prev) => !prev);
              }}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors tactile-press"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Flat Clean Navigation List */}
          <nav className="space-y-1">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              const badgeCount =
                item.id === 'planner'
                  ? openTasksCount
                  : item.id === 'study'
                  ? dueRevisions.length
                  : item.id === 'ai-assistant'
                  ? pendingAiLogs.length
                  : 0;

              return (
                <button
                  key={item.id}
                  onClick={() => navigateTo(item.id)}
                  title={sidebarCollapsed ? `${item.label} — ${item.subtitle}` : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] transition-all tactile-press ${
                    isActive
                      ? 'bg-[var(--bg-secondary)] text-[var(--text-primary)] font-semibold shadow-xs ring-1 ring-[var(--border-glass)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60 font-medium'
                  } ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                      isActive
                        ? 'scale-110 text-[var(--accent)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  />
                  {!sidebarCollapsed && (
                    <>
                      <span className="truncate whitespace-nowrap">{item.label}</span>
                      {badgeCount > 0 && (
                        <span
                          className={`ml-auto text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                            isActive
                              ? 'bg-[var(--accent)] text-white font-semibold'
                              : 'bg-[var(--bg-sand)] text-[var(--text-muted)]'
                          }`}
                        >
                          {badgeCount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Soft Sand Level & XP Card */}
        <div className="pt-3 border-t border-[var(--border-subtle)]">
          {!sidebarCollapsed ? (
            <button
              onClick={() => {
                playSound('navigate');
                openRpgWorld('study_room');
              }}
              className="w-full text-left p-3 rounded-2xl bg-[var(--bg-sand)]/85 hover:opacity-95 border border-[var(--border-subtle)] transition-all space-y-2 tactile-press"
              title="Click to enter Full-Screen Pixel-Art RPG World & Study Room"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-glass)] flex items-center justify-center shrink-0 overflow-hidden">
                  <PixelAvatarSprite avatar={rpgState.avatar} size={28} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    Lv {rpgLevelInfo.level} · {rpgRankEval.rank}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                    {(profile?.xp ?? 0).toLocaleString()} / {rpgLevelInfo.xpRequiredForNextLevel.toLocaleString()} XP
                  </div>
                </div>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${rpgLevelInfo.progressPercent}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>
            </button>
          ) : (
            <button
              onClick={() => {
                playSound('navigate');
                openRpgWorld('study_room');
              }}
              className="w-9 h-9 mx-auto rounded-xl bg-[var(--bg-sand)] border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden tactile-press"
              title={`Lv ${rpgLevelInfo.level} · ${rpgRankEval.rank} — Click to enter Pixel RPG World`}
            >
              <PixelAvatarSprite avatar={rpgState.avatar} size={28} />
            </button>
          )}
        </div>
      </aside>

      {/* =====================================================================
          MAIN GLASS WORKSPACE CONTAINER
         ===================================================================== */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0 lg:sage-glass lg:overflow-hidden">
        {/* Clean Top Header Bar */}
        <header className="sticky top-0 z-30 bg-[var(--bg-card)]/85 backdrop-blur-xl border-b border-[var(--border-subtle)] px-4 sm:px-7 py-3 flex items-center justify-between gap-4">
          {/* Left Zone: Module Title & Subtitle */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold text-[var(--text-primary)] truncate whitespace-nowrap">
              {currentModuleMeta.label}
            </span>
            <span className="hidden sm:inline text-xs text-[var(--text-muted)]">·</span>
            <span className="hidden sm:inline text-xs text-[var(--text-muted)] truncate">
              {currentModuleMeta.subtitle}
            </span>
          </div>

          {/* Center Zone: Sub-navigation pills for Planner & Study (Pages 05, 06, 07, 08, 09) */}
          <div className="hidden md:flex items-center gap-1">
            {activeModule === 'study' && (
              <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs">
                {(
                  [
                    { id: 'lectures', label: 'Subjects, Lectures & Exams', icon: BookOpen },
                    { id: 'focus-room', label: 'Focus Room', icon: Timer },
                  ] as const
                ).map((tab) => {
                  const TabIcon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setStudySubView(tab.id)}
                      className={`px-3 py-1 rounded-lg font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        studySubView === tab.id
                          ? 'bg-[#315C4C] text-[#FFFFFF] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <TabIcon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeModule === 'planner' && (
              <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs">
                {(
                  [
                    { id: 'scheduler', label: 'Day & AI Study Plan', icon: Wand2 },
                    { id: 'calendar', label: 'Week / Month / Deadlines', icon: Calendar },
                    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
                    { id: 'pomodoro', label: 'Focus Room', icon: Timer },
                  ] as const
                ).map((tab) => {
                  const TabIcon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setPlannerSubView(tab.id)}
                      className={`px-3 py-1 rounded-lg font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        plannerSubView === tab.id
                          ? 'bg-[#315C4C] text-[#FFFFFF] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <TabIcon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Zone: Search, Active Timer, Rank RPG Button, AI Copilot, Theme, Notifications, Quick Add */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowSearchModal(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
              title="Search workspace (Ctrl + K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Search...</span>
              <kbd className="hidden xl:inline px-1.5 py-0.5 rounded bg-[var(--bg-sand)] text-[10px] font-mono">
                ⌘K
              </kbd>
            </button>

            {/* Compact Live Pomodoro Indicator */}
            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs">
              <button
                onClick={togglePomodoro}
                className="p-0.5 rounded text-[#315C4C] dark:text-[#8FB9A8] hover:opacity-80"
                title={pomodoroState.running ? 'Pause Pomodoro' : 'Start Pomodoro'}
              >
                {pomodoroState.running ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={() => navigateTo('focus')}
                className="font-mono font-semibold text-xs tabular-nums"
                title="Open Focus Room"
              >
                {String(Math.floor(pomodoroState.remainingSeconds / 60)).padStart(2, '0')}:
                {String(pomodoroState.remainingSeconds % 60).padStart(2, '0')}
              </button>
            </div>

            {/* Clickable Pixel-Art Rank & Coins Pill -> Opens Full-Screen RPG World */}
            <button
              onClick={() => openRpgWorld('study_room')}
              className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#EDE7D9] dark:bg-[#222B26] hover:opacity-90 text-[var(--text-primary)] border border-[var(--border-subtle)] text-xs font-semibold transition-colors whitespace-nowrap"
              title="Open Full-Screen Pixel-Art RPG World & Study Room"
            >
              <div className="w-5 h-5 rounded bg-[#DCE8DC] dark:bg-[#162B21] flex items-center justify-center overflow-hidden shrink-0">
                <PixelAvatarSprite avatar={rpgState.avatar} size={18} />
              </div>
              <span className="font-bold text-[#315C4C] dark:text-[#8FB9A8]">
                Lv {rpgLevelInfo.level}
              </span>
              <span className="hidden md:inline-flex items-center gap-1 pl-1.5 border-l border-[var(--border-subtle)] text-[11px] font-mono text-[#9A6B1F] dark:text-[#E8BE70]">
                <Coins className="w-3 h-3" />
                {profile?.coins ?? 0}
              </span>
            </button>

            {/* Contextual AI Assistant Drawer Button */}
            <button
              onClick={() => setShowAiDrawer((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-[#DCE8DC] dark:bg-[#26352D] text-[#203F35] dark:text-[#DCE8DC] text-xs font-semibold hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap"
              title="Open Contextual AI Assistant (Ctrl + J)"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#315C4C] dark:text-[#8FB9A8]" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>

            {/* Sound Effects Toggle with Animated Soundwave Bars */}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs transition-all tactile-press ${
                soundEnabled
                  ? 'bg-[var(--bg-card)] border-[var(--border-glass)] text-[var(--text-primary)]'
                  : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
              title={soundEnabled ? 'Mute tactile UI sounds' : 'Enable tactile UI sounds'}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span className="hidden sm:flex items-end gap-[2px] h-3">
                    <span
                      className="w-[2px] h-full rounded-full sound-bar-1"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                    <span
                      className="w-[2px] h-full rounded-full sound-bar-2"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                    <span
                      className="w-[2px] h-full rounded-full sound-bar-3"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                  </span>
                </>
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Theme Toggle */}
            <button
              onClick={() => handleToggleTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] tactile-press"
              title="Switch Light / Dark theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications((prev) => !prev)}
                className="p-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] relative"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#C85A4B] text-white text-[10px] font-bold font-mono flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sage-card shadow-xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">
                      Attention Needed ({notifications.length})
                    </span>
                    <button
                      onClick={() => setShowNotifications(false)}
                      className="text-[11px] text-[var(--text-muted)]"
                    >
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-4 text-center">
                      All caught up! No overdue items or pending approvals.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => {
                            navigateTo(n.dest);
                            setShowNotifications(false);
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-[var(--bg-secondary)]/50 hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] transition-colors"
                        >
                          <div className="text-xs font-semibold truncate">{n.title}</div>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                            {n.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary CTA: Quick Add */}
            <button
              onClick={() => setShowQuickAdd(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#315C4C] text-[#FFFFFF] text-xs font-semibold hover:bg-[#203F35] flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span className="hidden sm:inline">New task</span>
            </button>
          </div>
        </header>

        {/* Mobile Sub-Navigation Bar for Study & Planner */}
        {(activeModule === 'study' || activeModule === 'planner') && (
          <div className="md:hidden px-4 pt-3 flex items-center gap-1.5 overflow-x-auto">
            {activeModule === 'study' &&
              (
                [
                  { id: 'lectures', label: 'Subjects & Lectures' },
                  { id: 'focus-room', label: 'Focus Room' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setStudySubView(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                    studySubView === tab.id
                      ? 'bg-[#315C4C] text-[#FFFFFF] font-semibold'
                      : 'bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

            {activeModule === 'planner' &&
              (
                [
                  { id: 'scheduler', label: 'Day & AI Plan' },
                  { id: 'calendar', label: 'Week / Month' },
                  { id: 'tasks', label: 'Tasks' },
                  { id: 'pomodoro', label: 'Focus' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setPlannerSubView(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                    plannerSubView === tab.id
                      ? 'bg-[#315C4C] text-[#FFFFFF] font-semibold'
                      : 'bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
          </div>
        )}

        {/* Live Pomodoro Completion Notification Banner */}
        {pomodoroState.liveAlert && (
          <div className="mx-4 sm:mx-8 mt-4 p-4 rounded-2xl sage-card border-[#315C4C] flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-40">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#DCE8DC] text-[#315C4C] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[11px] font-semibold text-[#315C4C]">
                  Pomodoro Complete · {pomodoroState.liveAlert.timestamp}
                </span>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {pomodoroState.liveAlert.title}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {pomodoroState.liveAlert.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  dismissPomodoroAlert();
                  togglePomodoro();
                }}
                className="px-3.5 py-2 rounded-xl bg-[#315C4C] text-[#FFFFFF] text-xs font-semibold"
              >
                {pomodoroState.running ? 'Running' : 'Start Next Timer'}
              </button>
              <button
                onClick={() => {
                  dismissPomodoroAlert();
                  navigateTo('focus');
                }}
                className="px-3 py-2 rounded-xl bg-[var(--bg-secondary)] text-[var(--text-primary)] text-xs font-medium"
              >
                Open Focus Room
              </button>
              <button
                onClick={dismissPomodoroAlert}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ===================================================================
            MAIN MODULE VIEWPORT (Animated Panel Transition)
           =================================================================== */}
        <main
          key={`${activeModule}-${studySubView}-${plannerSubView}`}
          className="flex-1 px-4 sm:px-7 pt-6 pb-10 max-w-7xl w-full mx-auto animate-panel-enter"
        >
          {activeModule === 'dashboard' && (
            <DashboardView
              onNavigate={(dest) => navigateTo(dest)}
              onOpenQuickAdd={() => setShowQuickAdd(true)}
              onOpenSpoonFeeder={() => setShowAiDrawer(true)}
            />
          )}

          {activeModule === 'study' && (
            <div className="space-y-4">
              {studySubView === 'lectures' && <StudyView />}
              {studySubView === 'focus-room' && <PomodoroView />}
            </div>
          )}

          {activeModule === 'calendar' && <CalendarTasksView mode="calendar" />}

          {activeModule === 'planner' && (
            <div className="space-y-4">
              {plannerSubView === 'scheduler' && <SmartSchedulerPanel />}
              {plannerSubView === 'tasks' && (
                <TasksView
                  onNavigateCalendar={() => {
                    setActiveModule('calendar');
                  }}
                />
              )}
              {plannerSubView === 'calendar' && <CalendarTasksView mode="calendar" />}
              {plannerSubView === 'pomodoro' && <PomodoroView />}
            </div>
          )}

          {activeModule === 'health' && (
            <HealthView
              subPage={healthSubPage as any}
              onSubPageChange={(sp) => setHealthSubPage(sp)}
            />
          )}

          {activeModule === 'goals' && <GoalsRankView />}

          {activeModule === 'finance' && <FinanceView />}

          {activeModule === 'focus' && <PomodoroView />}

          {activeModule === 'gamification' && (
            <div className="space-y-6">
              <div className="sage-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#315C4C] dark:text-[#8FB9A8]">
                    LIFE GAME · PIXEL-ART RPG WORLD (PAGES 16 &amp; 17)
                  </span>
                  <h2 className="text-lg font-bold">
                    Level {rpgLevelInfo.level} · {rpgRankEval.rank} Sanctuary
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Customize your pixel-art study room, complete daily/weekly missions, and spend
                    Life Coins in the reward shop.
                  </p>
                </div>
                <button
                  onClick={() => openRpgWorld('study_room')}
                  className="px-4 py-2.5 rounded-xl bg-[#315C4C] hover:bg-[#203F35] text-[#FFFFFF] text-xs font-semibold flex items-center gap-2 shrink-0 shadow-sm"
                >
                  <Gamepad2 className="w-4 h-4 text-[#E8BE70]" />
                  Launch Full-Screen RPG World
                </button>
              </div>
              <RpgGamificationWorld />
            </div>
          )}

          {activeModule === 'ai-assistant' && (
            <SpoonFeederPanel onNavigate={(dest) => navigateTo(dest)} />
          )}

          {activeModule === 'analytics' && <AnalyticsView />}

          {activeModule === 'library' && <LibraryView />}

          {activeModule === 'community' && (
            <CommunityView onNavigate={(dest, sub) => navigateTo(dest, sub)} />
          )}

          {activeModule === 'settings' && (
            <SettingsView theme={theme} onToggleTheme={handleToggleTheme} />
          )}
        </main>
      </div>

      {/* =====================================================================
          MOBILE BOTTOM NAVIGATION BAR (MATCHES PAGE 21: Home | Plan | Study | Health | More)
         ===================================================================== */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-card)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] px-2 py-1.5 flex items-center justify-around">
        {(
          [
            { id: 'dashboard', label: 'Home', icon: Home },
            { id: 'planner', label: 'Plan', icon: CalendarRange },
            { id: 'study', label: 'Study', icon: BookOpen },
            { id: 'health', label: 'Health', icon: HeartPulse },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigateTo(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-[#315C4C] dark:text-[#8FB9A8] font-bold'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMobileMoreOpen(true)}
          className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl text-[11px] font-medium transition-colors ${
            ![
              'dashboard',
              'planner',
              'study',
              'health',
            ].includes(activeModule)
              ? 'text-[#315C4C] dark:text-[#8FB9A8] font-bold'
              : 'text-[var(--text-muted)]'
          }`}
        >
          <MoreHorizontal className="w-4 h-4 mb-0.5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" Sheet (All Life OS Modules + Quick Mobile Actions) */}
      {mobileMoreOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full bg-[var(--bg-card)] border-t border-[var(--border-subtle)] rounded-t-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">All Life OS Modules</span>
              <button
                onClick={() => setMobileMoreOpen(false)}
                className="p-1 text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Mobile Actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => {
                  setMobileMoreOpen(false);
                  setShowQuickAdd(true);
                }}
                className="p-2.5 rounded-xl bg-[#315C4C] text-[#FFFFFF] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add Task
              </button>
              <button
                onClick={() => {
                  setMobileMoreOpen(false);
                  navigateTo('focus');
                }}
                className="p-2.5 rounded-xl bg-[#DCE8DC] text-[#203F35] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Timer className="w-3.5 h-3.5" /> Focus Room
              </button>
              <button
                onClick={() => {
                  setMobileMoreOpen(false);
                  openRpgWorld('study_room');
                }}
                className="p-2.5 rounded-xl bg-[#1D1636] text-[#F3C45A] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Gamepad2 className="w-3.5 h-3.5" /> Life Game
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigateTo(item.id)}
                    className={`flex items-center gap-3 p-3 rounded-xl text-left text-xs border transition-colors ${
                      isActive
                        ? 'bg-[#DCE8DC] text-[#203F35] border-[#315C4C]/30 font-semibold'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#315C4C]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="truncate">{item.label}</div>
                      <div className="text-[10px] truncate text-[var(--text-muted)]">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Floating Background Pomodoro Mini-Player (When timer is running and not on Focus Room view) */}
      {!(
        activeModule === 'focus' ||
        (activeModule === 'study' && studySubView === 'focus-room') ||
        (activeModule === 'planner' && plannerSubView === 'pomodoro')
      ) &&
        (pomodoroState.running || pomodoroState.elapsedFocusSeconds > 0) && (
          <div className="fixed bottom-16 lg:bottom-5 right-5 z-40 w-72 sage-card p-3.5 shadow-xl space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#315C4C] dark:text-[#8FB9A8]">
                {pomodoroState.mode === 'focus'
                  ? pomodoroState.category
                  : pomodoroState.mode === 'short_break'
                  ? 'Short Break'
                  : 'Long Break'}
              </span>
              <button
                onClick={() => navigateTo('focus')}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Focus Room →
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xl font-bold font-mono tabular-nums">
                  {String(Math.floor(pomodoroState.remainingSeconds / 60)).padStart(2, '0')}:
                  {String(pomodoroState.remainingSeconds % 60).padStart(2, '0')}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  Session #{pomodoroState.sessionNumber} ·{' '}
                  {Math.floor(pomodoroState.elapsedFocusSeconds / 60)}m focused
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={togglePomodoro}
                  className="px-3 py-1.5 rounded-lg bg-[#315C4C] text-[#FFFFFF] text-xs font-semibold flex items-center gap-1"
                >
                  {pomodoroState.running ? (
                    <>
                      <Pause className="w-3 h-3" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" /> Resume
                    </>
                  )}
                </button>
                {pomodoroState.mode === 'focus' && (
                  <button
                    onClick={() => completePomodoroSession()}
                    className="p-1.5 rounded-lg bg-[#DCE8DC] text-[#315C4C]"
                    title="Finish & Log Study Minutes"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

      {/* Contextual Spoon Feeder AI Slide-Over Drawer */}
      {showAiDrawer && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end"
          onClick={() => setShowAiDrawer(false)}
        >
          <div
            className="w-full max-w-xl h-full bg-[var(--bg-canvas)] border-l border-[var(--border-subtle)] p-5 overflow-y-auto shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#DCE8DC] text-[#315C4C] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold">
                    AI Assistant · {currentModuleMeta.label} Context
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Context-aware assistant with read/write access &amp; PDF synthesis
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setShowAiDrawer(false);
                    navigateTo('ai-assistant');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] text-[#315C4C] font-semibold"
                >
                  Full workspace
                </button>
                <button
                  onClick={() => setShowAiDrawer(false)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Contextual Module Suggestions */}
            <div className="p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                Suggested actions for {currentModuleMeta.label}:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CONTEXTUAL_AI_PROMPTS[activeModule].map((prompt, idx) => (
                  <span
                    key={idx}
                    className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-secondary)]/60 px-2.5 py-1 rounded-lg"
                  >
                    &ldquo;{prompt}&rdquo;
                  </span>
                ))}
              </div>
            </div>

            <SpoonFeederPanel
              compact
              onNavigate={(dest) => {
                setShowAiDrawer(false);
                navigateTo(dest);
              }}
            />
          </div>
        </div>
      )}

      {/* Quick Add Modal */}
      {showQuickAdd && <QuickAddModal onClose={() => setShowQuickAdd(false)} />}

      {/* Global Search Modal (Ctrl + K) */}
      {showSearchModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
          onClick={() => setShowSearchModal(false)}
        >
          <div
            className="sage-card max-w-2xl w-full p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] pb-3">
              <Search className="w-4 h-4 text-[#315C4C]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks, lectures, library notes, and calendar events..."
                className="w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                onClick={() => setShowSearchModal(false)}
                className="text-xs text-[var(--text-muted)]"
              >
                Esc
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto space-y-4">
              <div>
                <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                  Tasks ({searchResults.matchedTasks.length})
                </div>
                {searchResults.matchedTasks.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] pl-2">No matching tasks</p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.matchedTasks.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => {
                          navigateTo('tasks');
                          setShowSearchModal(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-secondary)] flex items-center justify-between text-xs"
                      >
                        <span className="font-medium">{t.title}</span>
                        <span className="text-[var(--text-muted)]">
                          {t.category} · {t.status}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                  Study Items ({searchResults.matchedStudy.length})
                </div>
                {searchResults.matchedStudy.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] pl-2">No matching study items</p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.matchedStudy.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          navigateTo('study');
                          setShowSearchModal(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-secondary)] flex items-center justify-between text-xs"
                      >
                        <span className="font-medium">{s.title}</span>
                        <span className="text-[var(--text-muted)]">
                          {s.itemType} · R{s.repetitionCount}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                  Library &amp; Notes ({searchResults.matchedNotes.length})
                </div>
                {searchResults.matchedNotes.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] pl-2">No matching library items</p>
                ) : (
                  <div className="space-y-1">
                    {searchResults.matchedNotes.map((k) => (
                      <button
                        key={k.id}
                        onClick={() => {
                          navigateTo('library');
                          setShowSearchModal(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-secondary)] flex items-center justify-between text-xs"
                      >
                        <span className="font-medium">{k.title}</span>
                        <span className="text-[var(--text-muted)]">{k.itemType}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Level-Up Celebration Banner */}
      {levelUpBanner && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] bg-[#1D1636] border-2 border-[#F3C45A] rounded-2xl p-4 shadow-2xl text-[#F7F6F0] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#F3C45A]/20 border border-[#F3C45A] flex items-center justify-center text-[#F3C45A] shrink-0">
              <Gamepad2 className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#F3C45A]">
                Level Up Unlocked!
              </div>
              <div className="text-sm font-bold">
                Reached Level {levelUpBanner.newLevel} · {levelUpBanner.rankTitle}
              </div>
              <div className="text-xs text-[#F7F6F0]/80">
                +{levelUpBanner.bonusCoins} Bonus Life Coins added to your wallet
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                dismissLevelUpBanner();
                openRpgWorld('shop');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#F3C45A] text-[#1D1636] text-xs font-bold"
            >
              Open RPG
            </button>
            <button
              onClick={dismissLevelUpBanner}
              className="p-1 text-[#F7F6F0]/60 hover:text-[#F7F6F0]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Pixel-Art RPG Gamification World Modal */}
      {isRpgWorldOpen && (
        <RpgGamificationWorld
          isFullScreenModal
          initialTab={rpgWorldInitialTab}
          onCloseModal={closeRpgWorld}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppearanceProvider>
      <LifeOSProvider>
        <LifeOSShell />
      </LifeOSProvider>
    </AppearanceProvider>
  );
}
