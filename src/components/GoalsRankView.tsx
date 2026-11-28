import React, { useState } from 'react';
import { useLifeOS } from '../context/LifeOSContext';
import { PixelAvatarSprite } from './PixelStudyRoomCanvas';
import {
  Plus,
  Trash2,
  Check,
  Trophy,
  Flame,
  Coins,
  Gift,
  Sparkles,
  Gamepad2,
} from 'lucide-react';

export const GoalsRankView: React.FC = () => {
  const {
    profile,
    goalsHabits,
    tasks,
    studyItems,
    rpgState,
    rpgRankEval,
    rpgLevelInfo,
    openRpgWorld,
    createGoalHabit,
    toggleHabitOrGoalCompletion,
    redeemReward,
    deleteGoalHabit,
  } = useLifeOS();

  const [subTab, setSubTab] = useState<'Overview' | 'Goals' | 'Projects' | 'Habits'>('Overview');

  // Form states
  const [showAddGoalModal, setShowAddGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalWhy, setGoalWhy] = useState('Long');
  const [goalProgress, setGoalProgress] = useState('0');
  const [goalXp, setGoalXp] = useState('100');

  const [showAddHabitModal, setShowAddHabitModal] = useState(false);
  const [habitTitle, setHabitTitle] = useState('');
  const [habitWhy, setHabitWhy] = useState('Health');
  const [habitFrequency, setHabitFrequency] = useState<'daily' | 'weekly'>('daily');
  const [habitXp, setHabitXp] = useState('25');

  const [showAddQuestModal, setShowAddQuestModal] = useState(false);
  const [questTitle, setQuestTitle] = useState('');
  const [questWhy, setQuestWhy] = useState('Productivity');
  const [questXp, setQuestXp] = useState('50');

  const [showAddRewardModal, setShowAddRewardModal] = useState(false);
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardCost, setRewardCost] = useState('200');

  const goals = goalsHabits.filter((g) => g.recordType === 'goal');
  const habits = goalsHabits.filter((g) => g.recordType === 'habit');
  const quests = goalsHabits.filter((g) => g.recordType === 'quest');
  const rewards = goalsHabits.filter((g) => g.recordType === 'reward');

  const level = rpgLevelInfo.level;
  const xp = profile?.xp ?? 0;
  const coins = profile?.coins ?? 0;
  const streakDays = profile?.streakDays ?? 0;
  const nextLevelXp = rpgLevelInfo.xpRequiredForNextLevel;
  const currentLevelProgress = rpgLevelInfo.progressPercent;

  const uncompletedLectures = studyItems.filter((s) => s.status === 'unstudied');
  const uncompletedLecturesCount = uncompletedLectures.length;
  const uncompletedLecturesHours =
    Math.round(
      (uncompletedLectures.reduce((acc, s) => acc + (s.estimatedMinutes || 45), 0) / 60) * 10
    ) / 10;

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    await createGoalHabit({
      title: goalTitle.trim(),
      recordType: 'goal',
      whyReason: goalWhy,
      status: 'active',
      frequency: 'once',
      progressPercent: Math.min(100, Math.max(0, Number(goalProgress) || 0)),
      streakCount: 0,
      xpReward: Math.max(10, Number(goalXp) || 100),
      coinCostOrReward: 25,
      completedToday: false,
    });
    setGoalTitle('');
    setGoalProgress('0');
    setShowAddGoalModal(false);
  };

  const handleCreateHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    await createGoalHabit({
      title: habitTitle.trim(),
      recordType: 'habit',
      whyReason: habitWhy,
      status: 'active',
      frequency: habitFrequency,
      progressPercent: 0,
      streakCount: 0,
      xpReward: Math.max(5, Number(habitXp) || 25),
      coinCostOrReward: 10,
      completedToday: false,
    });
    setHabitTitle('');
    setShowAddHabitModal(false);
  };

  const handleCreateQuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questTitle.trim()) return;
    await createGoalHabit({
      title: questTitle.trim(),
      recordType: 'quest',
      whyReason: questWhy,
      status: 'active',
      frequency: 'daily',
      progressPercent: 0,
      streakCount: 0,
      xpReward: Math.max(10, Number(questXp) || 50),
      coinCostOrReward: 15,
      completedToday: false,
    });
    setQuestTitle('');
    setShowAddQuestModal(false);
  };

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewardTitle.trim()) return;
    await createGoalHabit({
      title: rewardTitle.trim(),
      recordType: 'reward',
      whyReason: 'Guilt-free reward',
      status: 'active',
      frequency: 'once',
      progressPercent: 0,
      streakCount: 0,
      xpReward: 0,
      coinCostOrReward: Math.max(10, Number(rewardCost) || 200),
      completedToday: false,
    });
    setRewardTitle('');
    setShowAddRewardModal(false);
  };

  // Helper to generate the 14-day completion strip strictly from real streakCount & completedToday
  const build14DayStrip = (streak: number, completedToday: boolean) => {
    const arr: boolean[] = [];
    for (let i = 13; i >= 0; i--) {
      if (i === 0) {
        arr.push(completedToday);
      } else if (completedToday) {
        arr.push(i < streak);
      } else {
        arr.push(i >= 1 && i <= streak);
      }
    }
    return arr;
  };

  const getGoalHorizonBadge = (whyReason: string | undefined, idx: number) => {
    const lower = (whyReason || '').toLowerCase();
    if (lower.includes('long')) return { label: 'Long', className: 'bg-[#203F35] text-white' };
    if (lower.includes('short'))
      return { label: 'Short', className: 'bg-[#EDE7D9] text-[#6B5B3E]' };
    if (lower.includes('medium'))
      return { label: 'Medium', className: 'bg-[#DCE8DC] text-[#203F35]' };
    if (idx === 0) return { label: 'Long', className: 'bg-[#203F35] text-white' };
    if (idx === 1) return { label: 'Medium', className: 'bg-[#DCE8DC] text-[#203F35]' };
    return { label: 'Short', className: 'bg-[#EDE7D9] text-[#6B5B3E]' };
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header — Matches Page 12 Visual Concept Book */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Habits &amp; Goals{' '}
            <span className="font-normal text-base text-[var(--text-muted)]">
              — Build streaks, break big goals into daily steps
            </span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-1">
            {(['Overview', 'Goals', 'Projects', 'Habits'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setSubTab(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  subTab === t
                    ? 'bg-[#DCE8DC] text-[#203F35] dark:bg-[#315C4C] dark:text-white font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowAddHabitModal(true)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors"
          >
            + New habit
          </button>
          <button
            onClick={() => setShowAddGoalModal(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#315C4C] text-[#FFFFFF] hover:bg-[#203F35] transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            New goal
          </button>
        </div>
      </div>

      {/* =====================================================================
          PAGE 12 VISUAL CONCEPT BOOK MAIN SPLIT:
          Left 7 Cols: Habit tracker · last 14 days (14-dot visual strip + streak + best)
          Right 5 Cols: Goals (Long/Medium/Short) + AI goal breakdown (5 steps)
         ===================================================================== */}
      {(subTab === 'Overview' || subTab === 'Habits' || subTab === 'Goals') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Cols: Habit tracker · last 14 days */}
          {(subTab === 'Overview' || subTab === 'Habits') && (
            <div
              className={`${
                subTab === 'Habits' ? 'lg:col-span-12' : 'lg:col-span-7'
              } sage-card p-6 space-y-4`}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[var(--text-primary)]">Habit tracker</h2>
                <span className="text-xs text-[var(--text-muted)]">last 14 days</span>
              </div>

              {habits.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-[var(--border-subtle)] rounded-xl">
                  <p className="text-sm font-semibold text-[var(--text-secondary)]">
                    No habits tracked yet
                  </p>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Create daily or weekly habits to build consistent 14-day streaks and earn XP.
                  </p>
                  <button
                    onClick={() => setShowAddHabitModal(true)}
                    className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold bg-[#315C4C] text-white"
                  >
                    + Add first habit
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {habits.map((h) => {
                    const strip = build14DayStrip(h.streakCount, h.completedToday);
                    const bestStreak = h.streakCount;

                    return (
                      <div
                        key={h.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 sm:w-44">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleHabitOrGoalCompletion(h)}
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                h.completedToday
                                  ? 'bg-[#315C4C] border-[#315C4C] text-white'
                                  : 'border-[var(--text-muted)] hover:border-[#315C4C]'
                              }`}
                              title="Toggle today's completion"
                            >
                              {h.completedToday && <Check className="w-3 h-3 stroke-[3]" />}
                            </button>
                            <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {h.title}
                            </span>
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)] pl-6 block">
                            {h.frequency === 'daily' ? 'Every day' : 'Weekly'} · {h.whyReason || 'Habit'}
                          </span>
                        </div>

                        {/* 14-Day Visual Square Strip */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {strip.map((done, dayIdx) => {
                            const isTodayDot = dayIdx === 13;
                            return (
                              <button
                                key={dayIdx}
                                type="button"
                                onClick={() => {
                                  if (isTodayDot) toggleHabitOrGoalCompletion(h);
                                }}
                                className={`w-4 h-4 rounded-[4px] transition-all ${
                                  done
                                    ? 'bg-[#315C4C]'
                                    : 'bg-[#EDE7D9] dark:bg-[#2A332E]'
                                } ${
                                  isTodayDot
                                    ? 'ring-1 ring-offset-1 ring-[#315C4C] cursor-pointer'
                                    : 'cursor-default'
                                }`}
                                title={
                                  isTodayDot
                                    ? `Today (${done ? 'Completed' : 'Click to mark done'})`
                                    : `${13 - dayIdx} days ago`
                                }
                              />
                            );
                          })}
                        </div>

                        {/* Current Streak + Best Streak + Delete */}
                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-xs font-bold text-[#315C4C] dark:text-[#8FB9A8] flex items-center gap-1 justify-end">
                              <span>🔥</span>
                              <span className="font-mono">{h.streakCount}</span>
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] font-mono">
                              best {bestStreak}
                            </div>
                          </div>
                          <button
                            onClick={() => deleteGoalHabit(h.id)}
                            className="text-[var(--text-muted)] hover:text-[#C85A4B] p-1"
                            title="Delete habit"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Right 5 Cols: Goals (Long/Medium/Short) + AI Goal Breakdown */}
          {(subTab === 'Overview' || subTab === 'Goals') && (
            <div
              className={`${
                subTab === 'Goals' ? 'lg:col-span-12' : 'lg:col-span-5'
              } space-y-5`}
            >
              {/* Goals Card */}
              <div className="sage-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">Goals</h2>
                  <span className="text-xs text-[var(--text-muted)]">short · medium · long</span>
                </div>

                {goals.length === 0 ? (
                  <div className="py-8 text-center border border-dashed border-[var(--border-subtle)] rounded-xl">
                    <p className="text-xs text-[var(--text-muted)]">No goals created yet.</p>
                    <button
                      onClick={() => setShowAddGoalModal(true)}
                      className="mt-3 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#315C4C] text-white"
                    >
                      + Create first goal
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {goals.map((g, idx) => {
                      const pct = Math.min(100, Math.max(0, g.progressPercent));
                      const badge = getGoalHorizonBadge(g.whyReason, idx);
                      const linkedTasksCount = tasks.filter(
                        (t) =>
                          t.linkedGoalId === g.id ||
                          t.category.toLowerCase() === (g.whyReason || '').toLowerCase()
                      ).length;

                      return (
                        <div key={g.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {g.title}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs font-bold font-mono text-[#315C4C] dark:text-[#8FB9A8]">
                                {pct}%
                              </span>
                              <button
                                onClick={() => toggleHabitOrGoalCompletion(g)}
                                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#DCE8DC] text-[#203F35] hover:opacity-90"
                                title="Advance goal progress"
                              >
                                {g.completedToday || pct >= 100 ? 'Done ✓' : '+Step'}
                              </button>
                              <button
                                onClick={() => deleteGoalHabit(g.id)}
                                className="text-[var(--text-muted)] hover:text-[#C85A4B]"
                                title="Delete goal"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="w-full h-2 rounded-full bg-[#EDE7D9] dark:bg-[#222B26] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#315C4C] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <p className="text-[11px] text-[var(--text-muted)]">
                            {linkedTasksCount} linked tasks · +{g.xpReward} XP on completion
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* AI Goal Breakdown Card (Matches Page 12 Soft Sage Card) */}
              <div className="p-6 rounded-2xl bg-[#DCE8DC] dark:bg-[#24332C] text-[#203F35] dark:text-[#F0F4F1] space-y-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#315C4C] dark:text-[#8FB9A8]">
                    Goal &amp; Study Breakdown
                  </span>
                  <p className="text-xs font-semibold mt-0.5">
                    {goals[0]
                      ? `Goal: “${goals[0].title}”`
                      : uncompletedLecturesCount > 0
                      ? 'Active Study Queue Breakdown'
                      : 'Create a goal or add study lectures to see a live breakdown.'}
                  </p>
                </div>

                {goals.length > 0 || uncompletedLecturesCount > 0 ? (
                  <ol className="space-y-1.5 text-xs">
                    <li className="flex items-center gap-2">
                      <span className="font-bold">①</span>
                      <span>
                        Remaining unstudied items: {uncompletedLecturesCount}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="font-bold">②</span>
                      <span>
                        Estimated study time: {uncompletedLecturesHours} hours total
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="font-bold">③</span>
                      <span>
                        Open workspace tasks: {tasks.filter((t) => t.status !== 'completed').length}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="font-bold">④</span>
                      <span>
                        Completed study items: {studyItems.filter((s) => s.status !== 'unstudied').length} of {studyItems.length}
                      </span>
                    </li>
                  </ol>
                ) : (
                  <p className="text-xs opacity-80">
                    No goals or unstudied items in your workspace yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          GAMIFICATION & RANK ROW:
          Pixel-Art RPG World Launcher + Daily Quests + Reward Shop
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Level & Pixel-Art RPG World Card */}
        <div
          onClick={() => openRpgWorld('study_room')}
          className="lg:col-span-4 bg-[#1D1636] border-2 border-[#F3C45A]/50 hover:border-[#F3C45A] rounded-2xl p-6 flex flex-col justify-between cursor-pointer transition-all group text-[#F7F6F0]"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-[#F3C45A] uppercase tracking-wider flex items-center gap-1.5">
                <Gamepad2 className="w-4 h-4" />
                Life Game · RPG World
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-[#F3C45A]/20 text-[#F3C45A] border border-[#F3C45A]/40">
                {rpgRankEval.rank}
              </span>
            </div>

            <div className="flex items-center gap-3.5 mb-3">
              <div className="w-14 h-14 rounded-xl bg-[#2A214A] border-2 border-[#F3C45A] flex items-center justify-center shrink-0">
                <PixelAvatarSprite avatar={rpgState.avatar} size={48} />
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-[#F7F6F0]">Level {level}</span>
                  <span className="text-xs font-mono text-[#F3C45A]">{xp.toLocaleString()} XP</span>
                </div>
                <p className="text-[11px] text-[#F7F6F0]/75 mt-0.5">
                  {rpgRankEval.nextRank
                    ? `Next Rank: ${rpgRankEval.nextRank} (${rpgRankEval.progressPercent}%)`
                    : 'Highest Rank Achieved!'}
                </p>
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[#2A214A] overflow-hidden mb-1.5">
              <div
                className="h-full bg-[#F3C45A] transition-all"
                style={{ width: `${currentLevelProgress}%` }}
              />
            </div>
            <p className="text-[11px] text-[#F7F6F0]/70 font-mono">
              {rpgLevelInfo.currentLevelXp} / {nextLevelXp} XP to Level {level + 1}
            </p>
          </div>

          <div className="space-y-3 pt-4 mt-4 border-t border-white/10">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-[#2A214A] text-center">
                <div className="flex items-center justify-center gap-1 text-[#F3C45A] font-bold text-sm font-mono">
                  <Flame className="w-3.5 h-3.5" />
                  {streakDays}d
                </div>
                <div className="text-[10px] text-[#F7F6F0]/65 mt-0.5">Streak</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#2A214A] text-center">
                <div className="flex items-center justify-center gap-1 text-[#F3C45A] font-bold text-sm font-mono">
                  <Coins className="w-3.5 h-3.5" />
                  {coins}
                </div>
                <div className="text-[10px] text-[#F7F6F0]/65 mt-0.5">Coins</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#2A214A] text-center">
                <div className="flex items-center justify-center gap-1 text-[#6EBF8B] font-bold text-sm font-mono">
                  <Trophy className="w-3.5 h-3.5" />
                  {rpgState.ownedItemIds.length}
                </div>
                <div className="text-[10px] text-[#F7F6F0]/65 mt-0.5">Items</div>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openRpgWorld('study_room');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#F3C45A] text-[#1D1636] font-bold text-xs flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
            >
              <Gamepad2 className="w-4 h-4" />
              Enter Pixel-Art RPG World
            </button>
          </div>
        </div>

        {/* Daily Quests */}
        <div className="lg:col-span-4 sage-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#315C4C]" />
                  Daily quests
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Bonus XP for high-leverage actions
                </p>
              </div>
              <button
                onClick={() => setShowAddQuestModal(true)}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-secondary)] text-xs font-semibold hover:opacity-90"
              >
                + Quest
              </button>
            </div>

            {quests.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl">
                No quests active. Add a daily quest to earn bonus XP and coins.
              </div>
            ) : (
              <div className="space-y-2.5">
                {quests.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        onClick={() => toggleHabitOrGoalCompletion(q)}
                        className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                          q.completedToday
                            ? 'bg-[#315C4C] border-[#315C4C] text-white'
                            : 'border-[var(--text-muted)] hover:border-[#315C4C]'
                        }`}
                      >
                        {q.completedToday && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium truncate ${
                            q.completedToday ? 'line-through text-[var(--text-muted)]' : ''
                          }`}
                        >
                          {q.title}
                        </p>
                        <span className="text-[10px] font-semibold text-[#315C4C]">
                          +{q.xpReward} XP
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => deleteGoalHabit(q.id)}
                      className="text-[var(--text-muted)] hover:text-[#C85A4B] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Reward Shop */}
        <div className="lg:col-span-4 sage-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Gift className="w-4 h-4 text-[#315C4C]" />
                  Reward shop
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {coins} coins available to spend
                </p>
              </div>
              <button
                onClick={() => setShowAddRewardModal(true)}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-secondary)] text-xs font-semibold hover:opacity-90"
              >
                + Reward
              </button>
            </div>

            {rewards.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl">
                No custom rewards defined yet. Add guilt-free rewards to redeem with your earned
                coins.
              </div>
            ) : (
              <div className="space-y-2.5">
                {rewards.map((r) => {
                  const canAfford = coins >= r.coinCostOrReward;
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-medium truncate">{r.title}</p>
                        <span className="text-[10px] font-semibold text-[#9A6B1F]">
                          {r.coinCostOrReward} coins · Redeemed {r.streakCount}x
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => redeemReward(r)}
                          disabled={!canAfford}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                            canAfford
                              ? 'bg-[#315C4C] text-white hover:bg-[#203F35]'
                              : 'bg-[var(--bg-secondary)] text-[var(--text-muted)] opacity-50 cursor-not-allowed'
                          }`}
                        >
                          Redeem
                        </button>
                        <button
                          onClick={() => deleteGoalHabit(r.id)}
                          className="text-[var(--text-muted)] hover:text-[#C85A4B] p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="pt-3 mt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => openRpgWorld('shop')}
              className="w-full py-2 px-3 rounded-xl bg-[#1D1636] text-[#F3C45A] text-xs font-semibold hover:opacity-95 transition-opacity"
            >
              Browse 30+ Pixel-Art Study Room Items →
            </button>
          </div>
        </div>
      </div>

      {subTab === 'Projects' && (
        <div className="sage-card p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-base font-bold">Projects &amp; Category Milestones</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Grouped automatically from your live goals and tasks
              </p>
            </div>
          </div>

          {goals.length === 0 && tasks.length === 0 ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl">
              Add goals or tasks to see project breakdowns and progress bars across categories.
            </div>
          ) : (
            <div className="space-y-4">
              {Array.from(
                new Set([
                  ...goals.map((g) => g.whyReason || 'General'),
                  ...tasks.map((t) => t.category),
                ])
              ).map((category) => {
                const catTasks = tasks.filter(
                  (t) => t.category.toLowerCase() === category.toLowerCase()
                );
                const catDone = catTasks.filter((t) => t.status === 'completed').length;
                const catGoals = goals.filter(
                  (g) => (g.whyReason || 'General').toLowerCase() === category.toLowerCase()
                );
                const pct =
                  catTasks.length > 0
                    ? Math.round((catDone / catTasks.length) * 100)
                    : catGoals.length > 0
                    ? Math.round(
                        catGoals.reduce((acc, g) => acc + Math.min(100, g.progressPercent), 0) /
                          catGoals.length
                      )
                    : 0;

                return (
                  <div
                    key={category}
                    className="p-4 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold capitalize">{category}</span>
                        <span className="text-xs text-[var(--text-muted)]">
                          {catGoals.length} goals · {catDone}/{catTasks.length} tasks done
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#315C4C]">{pct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#EDE7D9] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#315C4C] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Goal Modal */}
      {showAddGoalModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateGoal}
            className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold">Create New Goal</h3>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Goal title</label>
              <input
                type="text"
                required
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="e.g., Pass final exams with distinction"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Horizon</label>
                <select
                  value={goalWhy}
                  onChange={(e) => setGoalWhy(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                >
                  <option value="Long">Long</option>
                  <option value="Medium">Medium</option>
                  <option value="Short">Short</option>
                  <option value="Study">Study</option>
                  <option value="Health">Health</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Initial %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={goalProgress}
                  onChange={(e) => setGoalProgress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">XP Reward</label>
                <input
                  type="number"
                  min={10}
                  value={goalXp}
                  onChange={(e) => setGoalXp(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddGoalModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#315C4C] text-white"
              >
                Save Goal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Habit Modal */}
      {showAddHabitModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateHabit}
            className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold">Create New Habit</h3>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Habit title</label>
              <input
                type="text"
                required
                value={habitTitle}
                onChange={(e) => setHabitTitle(e.target.value)}
                placeholder="e.g., Study 2 hours"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Category</label>
                <select
                  value={habitWhy}
                  onChange={(e) => setHabitWhy(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                >
                  <option value="Study">Study</option>
                  <option value="Health">Health</option>
                  <option value="Routine">Routine</option>
                  <option value="Finance">Finance</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Frequency</label>
                <select
                  value={habitFrequency}
                  onChange={(e) => setHabitFrequency(e.target.value as 'daily' | 'weekly')}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">XP Reward</label>
                <input
                  type="number"
                  min={5}
                  value={habitXp}
                  onChange={(e) => setHabitXp(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddHabitModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#315C4C] text-white"
              >
                Save Habit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Quest Modal */}
      {showAddQuestModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateQuest}
            className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold">Add Daily Quest</h3>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Quest description
              </label>
              <input
                type="text"
                required
                value={questTitle}
                onChange={(e) => setQuestTitle(e.target.value)}
                placeholder="e.g., Clear all overdue spaced repetition cards"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">Focus Area</label>
                <input
                  type="text"
                  value={questWhy}
                  onChange={(e) => setQuestWhy(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-muted)] mb-1">XP Reward</label>
                <input
                  type="number"
                  min={10}
                  value={questXp}
                  onChange={(e) => setQuestXp(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddQuestModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#315C4C] text-white"
              >
                Add Quest
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Reward Modal */}
      {showAddRewardModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateReward}
            className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-base font-bold">Add Custom Reward</h3>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Reward title</label>
              <input
                type="text"
                required
                value={rewardTitle}
                onChange={(e) => setRewardTitle(e.target.value)}
                placeholder="e.g., Specialty coffee + 1 hour gaming"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Coin cost</label>
              <input
                type="number"
                min={10}
                value={rewardCost}
                onChange={(e) => setRewardCost(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddRewardModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#315C4C] text-white"
              >
                Save Reward
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
