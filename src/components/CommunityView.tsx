import React, { useState, useEffect, useMemo } from 'react';
import { useLifeOS } from '../context/LifeOSContext.tsx';
import { NavDestination } from '../types.ts';
import { AmbientSoundType } from '../services/rpgGamificationEngine.ts';
import {
  Users,
  Timer,
  Flame,
  Trophy,
  Sparkles,
  CheckCircle2,
  Share2,
  Plus,
  Heart,
  BookOpen,
  Award,
  ArrowUpRight,
  Clock,
  Check,
  MessageSquare,
} from 'lucide-react';

interface CommunityViewProps {
  onNavigate?: (dest: NavDestination, subTab?: string) => void;
}

interface FocusCircle {
  id: string;
  title: string;
  category: 'Study' | 'Deep Work' | 'Health' | 'Early Risers';
  description: string;
  activeCount: number;
  recommendedMinutes: number;
  ambientPreset: AmbientSoundType;
  ambientLabel: string;
  joined: boolean;
}

interface CommunityPost {
  id: string;
  authorName: string;
  authorRank: string;
  authorLevel: number;
  timestamp: string;
  type: 'milestone' | 'blueprint' | 'reflection';
  title: string;
  body: string;
  metricsTag?: string;
  blueprintData?: {
    type: 'habit' | 'task';
    items: { title: string; category: string }[];
  };
  likes: number;
  likedByMe?: boolean;
}

const INITIAL_CIRCLES: FocusCircle[] = [
  {
    id: 'circle-clinical',
    title: 'Clinical & Academic Deep Study Sanctuary',
    category: 'Study',
    description: 'Structured 50/10 Pomodoro blocks for lectures, spaced repetition, and exam prep.',
    activeCount: 18,
    recommendedMinutes: 50,
    ambientPreset: 'rain',
    ambientLabel: 'Rain on Window',
    joined: true,
  },
  {
    id: 'circle-builders',
    title: 'Calm Systems & Deep Work Atelier',
    category: 'Deep Work',
    description: 'Distraction-free 45-minute execution sprints for high-leverage projects and writing.',
    activeCount: 12,
    recommendedMinutes: 45,
    ambientPreset: 'brown_noise',
    ambientLabel: 'Deep Focus Warm Noise',
    joined: false,
  },
  {
    id: 'circle-fajr',
    title: 'Dawn & Morning Clarity Circle',
    category: 'Early Risers',
    description: 'First-hour priorities, reflection, and morning review before the world wakes.',
    activeCount: 24,
    recommendedMinutes: 25,
    ambientPreset: 'night_wind',
    ambientLabel: 'Forest Wind',
    joined: true,
  },
  {
    id: 'circle-vitality',
    title: 'Strength, Mobility & Recovery Guild',
    category: 'Health',
    description: 'Progressive overload tracking, daily hydration accountability, and sleep hygiene.',
    activeCount: 15,
    recommendedMinutes: 30,
    ambientPreset: 'fireplace',
    ambientLabel: 'Cozy Hearth',
    joined: false,
  },
];

const INITIAL_POSTS: CommunityPost[] = [
  {
    id: 'post-blueprint-1',
    authorName: 'Dr. Layla M.',
    authorRank: 'Grandmaster',
    authorLevel: 24,
    timestamp: '2 hours ago',
    type: 'blueprint',
    title: '3-Pass Active Recall & Spaced Repetition Protocol',
    body: 'Instead of passive re-reading, structure every lecture into a 1st-pass concept map, a 24h flashcard synthesis, and a 7-day clinical vignette quiz. Import this checklist directly into your Planner.',
    metricsTag: '94% Exam Retention',
    blueprintData: {
      type: 'task',
      items: [
        { title: 'Pass 1: Extract Core Concept Anchors (25m)', category: 'Study' },
        { title: 'Pass 2: Convert Weak Subtopics into Active Flashcards', category: 'Study' },
        { title: 'Pass 3: Timed Self-Test Without Notes', category: 'Study' },
      ],
    },
    likes: 31,
    likedByMe: false,
  },
  {
    id: 'post-blueprint-2',
    authorName: 'Omar K.',
    authorRank: 'Master',
    authorLevel: 16,
    timestamp: '5 hours ago',
    type: 'blueprint',
    title: 'Calm Intelligence Evening Shutdown & Recovery Habit Stack',
    body: 'Closing open loops 60 minutes before sleep improved my deep sleep score and next-morning focus time by 40%. Here is the 2-step habit stack you can adopt.',
    metricsTag: '+40% Morning Focus',
    blueprintData: {
      type: 'habit',
      items: [
        { title: 'Plan Top 3 Priorities for Tomorrow before 9:30 PM', category: 'Productivity' },
        { title: 'Log Daily Nutrition, Hydration & Body Metrics', category: 'Health' },
      ],
    },
    likes: 22,
    likedByMe: true,
  },
];

const STORAGE_KEY = 'lifeos_community_hub_v1';

export const CommunityView: React.FC<CommunityViewProps> = ({ onNavigate }) => {
  const {
    profile,
    rpgLevelInfo,
    rpgRankEval,
    pomodoroSessions,
    goalsHabits,
    healthLogs,
    studyItems,
    personalRecords,
    createTask,
    createGoalHabit,
    updatePomodoroConfig,
    startPomodoro,
    setRpgAmbientSound,
    awardXpAndCoins,
    openRpgWorld,
  } = useLifeOS();

  const [activeTab, setActiveTab] = useState<'circles' | 'challenges' | 'wall'>('circles');
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const [circles, setCircles] = useState<FocusCircle[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_circles`);
      return saved ? JSON.parse(saved) : INITIAL_CIRCLES;
    } catch {
      return INITIAL_CIRCLES;
    }
  });

  const [posts, setPosts] = useState<CommunityPost[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_posts`);
      return saved ? JSON.parse(saved) : INITIAL_POSTS;
    } catch {
      return INITIAL_POSTS;
    }
  });

  const [joinedChallenges, setJoinedChallenges] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_challenges`);
      return saved
        ? JSON.parse(saved)
        : {
            'chal-study-sprint': true,
            'chal-habit-streak': true,
            'chal-vitality': true,
            'chal-recall': false,
          };
    } catch {
      return {
        'chal-study-sprint': true,
        'chal-habit-streak': true,
        'chal-vitality': true,
      };
    }
  });

  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostBody, setNewPostBody] = useState('');
  const [selectedMilestoneMetric, setSelectedMilestoneMetric] = useState<string>('rank');
  const [importedIds, setImportedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_circles`, JSON.stringify(circles));
    } catch {
      // ignore storage errors
    }
  }, [circles]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_posts`, JSON.stringify(posts));
    } catch {
      // ignore
    }
  }, [posts]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}_challenges`, JSON.stringify(joinedChallenges));
    } catch {
      // ignore
    }
  }, [joinedChallenges]);

  const triggerNotice = (msg: string) => {
    setBannerNotice(msg);
    setTimeout(() => setBannerNotice(null), 4500);
  };

  // Real user metrics calculated from Life OS context for Live Accountability Challenges
  const liveChallengeMetrics = useMemo(() => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysIso = sevenDaysAgo.toISOString().slice(0, 10);

    const weeklyFocusMinutes = pomodoroSessions
      .filter((s) => s.mode === 'focus' && (s.date || '') >= sevenDaysIso)
      .reduce((acc, s) => acc + (s.durationMinutes || 0), 0);

    const activeHabits = goalsHabits.filter((g) => g.recordType === 'habit');
    const maxHabitStreak = activeHabits.reduce((max, h) => Math.max(max, h.streakCount || 0), 0);

    const weeklyWorkouts = healthLogs.filter(
      (h) => h.logType === 'workout' && h.date >= sevenDaysIso
    ).length;

    const masteredStudyItems = studyItems.filter(
      (s) => s.status === 'mastered' || s.status === 'studied' || (s.repetitionCount || 0) >= 2
    ).length;

    return {
      weeklyFocusMinutes,
      maxHabitStreak: Math.max(maxHabitStreak, profile?.streakDays || 0),
      weeklyWorkouts,
      masteredStudyItems,
    };
  }, [pomodoroSessions, goalsHabits, healthLogs, studyItems, profile?.streakDays]);

  const challengesList = [
    {
      id: 'chal-study-sprint',
      title: '7-Day 300-Minute Deep Focus Sprint',
      subtitle: 'Complete 300 minutes of verified Pomodoro focus blocks in 7 days.',
      current: liveChallengeMetrics.weeklyFocusMinutes,
      target: 300,
      unit: 'min',
      rewardXp: 120,
      rewardCoins: 45,
      actionLabel: 'Enter Focus Room',
      onAction: () => onNavigate?.('pomodoro'),
    },
    {
      id: 'chal-habit-streak',
      title: '7-Day Calm Consistency Streak',
      subtitle: 'Maintain a 7-day unbroken daily habit or Life OS consistency streak.',
      current: liveChallengeMetrics.maxHabitStreak,
      target: 7,
      unit: 'days',
      rewardXp: 100,
      rewardCoins: 35,
      actionLabel: 'Open Goals & Habits',
      onAction: () => onNavigate?.('goals'),
    },
    {
      id: 'chal-vitality',
      title: 'Weekly 3x Strength & Vitality Protocol',
      subtitle: 'Log at least 3 structured workouts in the last 7 days.',
      current: liveChallengeMetrics.weeklyWorkouts,
      target: 3,
      unit: 'workouts',
      rewardXp: 110,
      rewardCoins: 40,
      actionLabel: 'Log Workout in Health',
      onAction: () => onNavigate?.('health', 'workouts'),
    },
    {
      id: 'chal-recall',
      title: '10 Mastered Lectures & Recall Cards',
      subtitle: 'Bring 10 study topics or flashcards to Completed / Mastered status.',
      current: liveChallengeMetrics.masteredStudyItems,
      target: 10,
      unit: 'items',
      rewardXp: 130,
      rewardCoins: 50,
      actionLabel: 'Open Study Hub',
      onAction: () => onNavigate?.('study'),
    },
  ];

  const handleJoinAndLaunchCircle = async (circle: FocusCircle) => {
    setCircles((prev) =>
      prev.map((c) => (c.id === circle.id ? { ...c, joined: true } : c))
    );
    const seconds = circle.recommendedMinutes * 60;
    updatePomodoroConfig({
      mode: 'focus',
      focusMinutesPreset: circle.recommendedMinutes,
      remainingSeconds: seconds,
      totalDurationSeconds: seconds,
      customLabel: `Co-Focus Circle: ${circle.title}`,
    });
    await setRpgAmbientSound(circle.ambientPreset);
    startPomodoro();
    triggerNotice(`Joined "${circle.title}" — ${circle.recommendedMinutes}m Focus session started!`);
    onNavigate?.('pomodoro');
  };

  const handleToggleCircleMembership = (circleId: string) => {
    setCircles((prev) =>
      prev.map((c) =>
        c.id === circleId
          ? {
              ...c,
              joined: !c.joined,
              activeCount: c.joined ? Math.max(1, c.activeCount - 1) : c.activeCount + 1,
            }
          : c
      )
    );
  };

  const handleImportBlueprint = async (post: CommunityPost) => {
    if (!post.blueprintData || importedIds[post.id]) return;

    const todayIso = new Date().toISOString().slice(0, 10);
    if (post.blueprintData.type === 'task') {
      for (const item of post.blueprintData.items) {
        await createTask({
          title: item.title,
          category: 'study',
          priority: 'high',
          status: 'todo',
          dueDate: todayIso,
          estimatedMinutes: 30,
          actualMinutes: 0,
          notes: `Imported from Community Blueprint: ${post.title}`,
        });
      }
      triggerNotice(`Imported ${post.blueprintData.items.length} study tasks into your Planner! (+25 XP)`);
    } else {
      for (const item of post.blueprintData.items) {
        await createGoalHabit({
          title: item.title,
          recordType: 'habit',
          status: 'active',
          frequency: 'daily',
          progressPercent: 0,
          streakCount: 0,
          completedToday: false,
          xpReward: 20,
          coinCostOrReward: 10,
        });
      }
      triggerNotice(`Imported ${post.blueprintData.items.length} habits into Goals & Habits! (+25 XP)`);
    }

    setImportedIds((prev) => ({ ...prev, [post.id]: true }));
    await awardXpAndCoins(25, 10);
  };

  const handleShareMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostBody.trim()) return;

    const rankTitle = rpgRankEval.rank;
    const userLevel = rpgLevelInfo.level;
    const streakDays = profile?.streakDays || 0;

    let metricsTag = `Level ${userLevel} • ${rankTitle}`;
    if (selectedMilestoneMetric === 'streak') {
      metricsTag = `${streakDays}-Day Active Streak`;
    } else if (selectedMilestoneMetric === 'pr' && personalRecords.length > 0) {
      const topPr = personalRecords[0];
      metricsTag = `PR: ${topPr.exerciseName} (${topPr.maxWeightKg}kg)`;
    } else if (selectedMilestoneMetric === 'focus') {
      metricsTag = `${liveChallengeMetrics.weeklyFocusMinutes}m Weekly Focus`;
    }

    const created: CommunityPost = {
      id: `post-${Date.now()}`,
      authorName: profile?.displayName || 'Life OS Architect',
      authorRank: rankTitle,
      authorLevel: userLevel,
      timestamp: 'Just now',
      type: 'milestone',
      title: newPostTitle.trim(),
      body: newPostBody.trim(),
      metricsTag,
      likes: 1,
      likedByMe: true,
    };

    setPosts((prev) => [created, ...prev]);
    setNewPostTitle('');
    setNewPostBody('');
    await awardXpAndCoins(20, 8);
    triggerNotice('Your verified milestone has been published to the Community Wall (+20 XP)');
  };

  const handleToggleLike = (postId: string) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.likedByMe;
        return {
          ...p,
          likedByMe: nextLiked,
          likes: nextLiked ? p.likes + 1 : Math.max(0, p.likes - 1),
        };
      })
    );
  };

  const rankTitle = rpgRankEval.rank;
  const userLevel = rpgLevelInfo.level;
  const streakDays = profile?.streakDays || 0;

  return (
    <div className="space-y-6 pb-12">
      {bannerNotice && (
        <div className="p-4 rounded-2xl bg-[#284C3B] text-[#F7F7F2] flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
            <Sparkles className="w-4 h-4 text-[#E8BE70]" />
            <span>{bannerNotice}</span>
          </div>
        </div>
      )}

      {/* Calm Intelligence Header Banner */}
      <div className="sage-card p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#DCE9DF] dark:bg-[#284C3B]/40 text-[#284C3B] dark:text-[#DCE9DF] text-xs font-semibold tracking-wide uppercase">
              <Users className="w-3.5 h-3.5" />
              Calm Intelligence Collective
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Community &amp; Accountability Sanctuary
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Study alongside focused peers in quiet co-focus rooms, track live accountability
              sprints backed by your real Life OS metrics, and adopt proven study &amp; habit
              blueprints.
            </p>
          </div>

          {/* User Verified Identity Badge (Clickable to open RPG World) */}
          <button
            type="button"
            onClick={() => openRpgWorld('study_room')}
            className="flex items-center gap-4 p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[#284C3B]/40 transition-all text-left shrink-0"
          >
            <div className="w-12 h-12 rounded-xl bg-[#284C3B] text-[#F7F7F2] flex items-center justify-center font-bold text-lg shadow-sm">
              L{userLevel}
            </div>
            <div>
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Verified Member Status (Click for RPG World)
              </div>
              <div className="text-sm font-bold">
                {profile?.displayName || 'Personal Workspace'} • {rankTitle}
              </div>
              <div className="flex items-center gap-3 mt-1 text-xs text-[#284C3B] dark:text-[#A8B9A0] font-medium">
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[#D99B26]" />
                  {streakDays}d Streak
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Timer className="w-3.5 h-3.5" />
                  {liveChallengeMetrics.weeklyFocusMinutes}m Focus (7d)
                </span>
              </div>
            </div>
          </button>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-5 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setActiveTab('circles')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
              activeTab === 'circles'
                ? 'bg-[#284C3B] text-[#F7F7F2] shadow-sm'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Timer className="w-4 h-4" />
            Co-Focus Study Circles ({circles.filter((c) => c.joined).length} Joined)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('challenges')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
              activeTab === 'challenges'
                ? 'bg-[#284C3B] text-[#F7F7F2] shadow-sm'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Trophy className="w-4 h-4" />
            Live Accountability Sprints
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('wall')}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 ${
              activeTab === 'wall'
                ? 'bg-[#284C3B] text-[#F7F7F2] shadow-sm'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Blueprints &amp; Milestone Wall ({posts.length})
          </button>
        </div>
      </div>

      {/* TAB 1: CO-FOCUS STUDY CIRCLES */}
      {activeTab === 'circles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {circles.map((circle) => (
            <div
              key={circle.id}
              className="sage-card p-6 flex flex-col justify-between gap-4 hover:border-[#284C3B]/35 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#DCE9DF] dark:bg-[#284C3B]/40 text-[#284C3B] dark:text-[#DCE9DF]">
                    {circle.category}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#284C3B] dark:text-[#A8B9A0]">
                    <span className="w-2 h-2 rounded-full bg-[#2E6F4E] animate-pulse" />
                    {circle.activeCount} focusing now
                  </span>
                </div>

                <h3 className="text-lg font-bold">{circle.title}</h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {circle.description}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <Clock className="w-3.5 h-3.5 text-[#284C3B] dark:text-[#A8B9A0]" />
                    {circle.recommendedMinutes}m Pomodoro Block
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    Ambient: {circle.ambientLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => handleJoinAndLaunchCircle(circle)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#284C3B] hover:bg-[#1E3B2D] text-[#F7F7F2] text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-sm"
                >
                  <Timer className="w-4 h-4" />
                  Join &amp; Enter Focus Room ({circle.recommendedMinutes}m)
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleCircleMembership(circle.id)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all ${
                    circle.joined
                      ? 'bg-[#DCE9DF]/60 dark:bg-[#284C3B]/30 border-[#284C3B]/25 text-[#284C3B] dark:text-[#DCE9DF]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  {circle.joined ? 'Member ✓' : 'Join Circle'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: LIVE ACCOUNTABILITY CHALLENGES */}
      {activeTab === 'challenges' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {challengesList.map((chal) => {
            const pct = Math.min(100, Math.round((chal.current / chal.target) * 100));
            const isJoined = !!joinedChallenges[chal.id];
            const isCompleted = chal.current >= chal.target;

            return (
              <div
                key={chal.id}
                className="sage-card p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#E9DFC9]/70 dark:bg-[#284C3B]/30 text-[#284C3B] dark:text-[#E8BE70]">
                      <Award className="w-3.5 h-3.5" />
                      +{chal.rewardXp} XP • +{chal.rewardCoins} Coins
                    </span>
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#2E6F4E] dark:text-[#6EE7B7]">
                        <CheckCircle2 className="w-4 h-4" />
                        Goal Achieved!
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-[var(--text-muted)]">
                        Synced with Life OS
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-bold">{chal.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)]">{chal.subtitle}</p>

                  {/* Progress bar */}
                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Your Live Progress</span>
                      <span className="font-mono text-[#284C3B] dark:text-[#A8B9A0]">
                        {chal.current} / {chal.target} {chal.unit} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#284C3B] dark:bg-[#A8B9A0] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={chal.onAction}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#284C3B] hover:bg-[#1E3B2D] text-[#F7F7F2] text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                  >
                    {chal.actionLabel}
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setJoinedChallenges((prev) => ({
                        ...prev,
                        [chal.id]: !prev[chal.id],
                      }))
                    }
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all ${
                      isJoined
                        ? 'bg-[#DCE9DF]/60 dark:bg-[#284C3B]/30 border-[#284C3B]/25 text-[#284C3B] dark:text-[#DCE9DF]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {isJoined ? 'Joined ✓' : 'Join Sprint'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: BLUEPRINTS & MILESTONE WALL */}
      {activeTab === 'wall' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Publish Milestone Form */}
          <div className="sage-card p-6 space-y-4 lg:col-span-1 h-fit">
            <div className="flex items-center gap-2 text-[#284C3B] dark:text-[#A8B9A0] font-bold text-base">
              <Share2 className="w-4 h-4" />
              Share a Verified Milestone
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Attach a real metric from your Life OS workspace to inspire the community and log
              your progress.
            </p>

            <form onSubmit={handleShareMilestone} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Milestone Headline</label>
                <input
                  type="text"
                  value={newPostTitle}
                  onChange={(e) => setNewPostTitle(e.target.value)}
                  placeholder="e.g., Finished Cardiology Block & 5h Focus!"
                  className="w-full sage-input px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Attach Verified Life OS Metric
                </label>
                <select
                  value={selectedMilestoneMetric}
                  onChange={(e) => setSelectedMilestoneMetric(e.target.value)}
                  className="w-full sage-input px-3.5 py-2 text-sm"
                >
                  <option value="rank">
                    Rank &amp; Level (Lv.{userLevel} {rankTitle})
                  </option>
                  <option value="streak">Active Streak ({streakDays} Days)</option>
                  <option value="focus">
                    Weekly Focus ({liveChallengeMetrics.weeklyFocusMinutes} mins)
                  </option>
                  {personalRecords.length > 0 && (
                    <option value="pr">
                      Latest Fitness PR ({personalRecords[0].exerciseName})
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Reflection or System Takeaway
                </label>
                <textarea
                  rows={3}
                  value={newPostBody}
                  onChange={(e) => setNewPostBody(e.target.value)}
                  placeholder="Share what worked well in your schedule or study workflow..."
                  className="w-full sage-input px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#284C3B] hover:bg-[#1E3B2D] text-[#F7F7F2] text-xs font-semibold transition-all flex items-center justify-center gap-2 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Publish Milestone (+20 XP)
              </button>
            </form>
          </div>

          {/* Community Feed & Shared Blueprints */}
          <div className="lg:col-span-2 space-y-4">
            {posts.map((post) => (
              <div key={post.id} className="sage-card p-6 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#DCE9DF] dark:bg-[#284C3B]/50 text-[#284C3B] dark:text-[#DCE9DF] font-bold flex items-center justify-center text-sm">
                      L{post.authorLevel}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{post.authorName}</span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-[#E9DFC9]/60 dark:bg-[#284C3B]/30 text-[#284C3B] dark:text-[#E8BE70] font-medium">
                          {post.authorRank}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">{post.timestamp}</div>
                    </div>
                  </div>

                  {post.metricsTag && (
                    <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#DCE9DF]/70 dark:bg-[#284C3B]/30 text-[#284C3B] dark:text-[#DCE9DF]">
                      {post.metricsTag}
                    </span>
                  )}
                </div>

                <div>
                  <h4 className="text-base font-bold">{post.title}</h4>
                  <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {post.body}
                  </p>
                </div>

                {/* Actionable Blueprint Items */}
                {post.blueprintData && (
                  <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#284C3B] dark:text-[#A8B9A0] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      Included {post.blueprintData.type === 'task' ? 'Planner Tasks' : 'Habit Stack'}
                    </div>
                    <ul className="space-y-1.5">
                      {post.blueprintData.items.map((item, idx) => (
                        <li key={idx} className="text-xs flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#284C3B] dark:bg-[#A8B9A0]" />
                          <span>{item.title}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => handleImportBlueprint(post)}
                        disabled={!!importedIds[post.id]}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                          importedIds[post.id]
                            ? 'bg-[#DCE9DF] text-[#284C3B] cursor-default'
                            : 'bg-[#284C3B] hover:bg-[#1E3B2D] text-[#F7F7F2] shadow-sm'
                        }`}
                      >
                        {importedIds[post.id] ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Imported to Your Workspace
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            Import Blueprint to My Life OS (+25 XP)
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(post.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-all ${
                      post.likedByMe
                        ? 'bg-[#DCE9DF] dark:bg-[#284C3B]/40 text-[#284C3B] dark:text-[#DCE9DF]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
                    {post.likes} Applaud
                  </button>
                  <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                    <MessageSquare className="w-3 h-3" />
                    Verified Life OS Community Entry
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
