import express from 'express';
import http from 'http';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  getNowInTimezone,
  generateContextAwareSchedule,
  runAdaptiveReschedule,
  extractMemoryCorrectionFromText,
  createDefaultPersistentMemory,
  parseTimeToMinutes,
  formatMinutesToTime,
  roundUpToNext5Minutes,
  addDaysToDateStr,
  ScheduleGenerationInput,
  EnergyLevel,
} from './src/services/schedulingEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const assertGeminiConfigured = () => {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    const err: any = new Error('GEMINI_API_KEY is not configured on the server.');
    err.status = 500;
    throw err;
  }
};

const sendAiErrorResponse = (res: express.Response, error: any, fallbackMsg: string) => {
  const status =
    typeof error?.status === 'number' && error.status >= 400 && error.status < 600
      ? error.status
      : 502;
  const message = error?.message || fallbackMsg;
  console.error('Gemini API error:', status, message);
  return res.status(status).json({ error: message });
};

const getAiClient = () => {
  assertGeminiConfigured();
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

const spoonFeederTools: FunctionDeclaration[] = [
  // 1. TASKS
  {
    name: 'create_task',
    description: 'Create a new task in the Tasks module.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Clear task title (max 200 chars)' },
        priority: { type: Type.STRING, description: 'critical, high, medium, or low' },
        category: {
          type: Type.STRING,
          description: 'study, work, health, finance, personal, or routine',
        },
        estimatedMinutes: {
          type: Type.INTEGER,
          description: 'Estimated duration in minutes (15-240)',
        },
        dueDate: { type: Type.STRING, description: 'YYYY-MM-DD due date' },
        scheduledStart: {
          type: Type.STRING,
          description: 'Optional HH:MM start time for time-blocking',
        },
        notes: { type: Type.STRING, description: 'Optional sub-steps or notes' },
      },
      required: ['title', 'priority', 'category', 'estimatedMinutes', 'dueDate'],
    },
  },
  {
    name: 'update_task',
    description:
      'Edit or update an existing task (match by taskId or titleMatch). Can change status (todo, in_progress, completed, blocked, deferred), priority, dueDate, title, notes, or estimatedMinutes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'Exact ID of the task if known' },
        titleMatch: {
          type: Type.STRING,
          description: 'Title or partial title of the task to match if taskId is omitted',
        },
        newTitle: { type: Type.STRING, description: 'Updated title if renaming' },
        status: {
          type: Type.STRING,
          description: 'todo, in_progress, completed, blocked, deferred, or dropped',
        },
        priority: { type: Type.STRING, description: 'critical, high, medium, or low' },
        category: {
          type: Type.STRING,
          description: 'study, work, health, finance, personal, or routine',
        },
        dueDate: { type: Type.STRING, description: 'Updated YYYY-MM-DD due date' },
        estimatedMinutes: { type: Type.INTEGER, description: 'Updated estimated minutes' },
        notes: { type: Type.STRING, description: 'Updated notes' },
        statusReason: { type: Type.STRING, description: 'Reason if blocked or deferred' },
      },
    },
  },
  {
    name: 'delete_task',
    description: 'Delete a task by taskId or titleMatch.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
      },
    },
  },

  // 2. CALENDAR
  {
    name: 'schedule_study_block',
    description: 'Schedule a study block, lecture, workout, prayer, or fixed event on the Calendar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Session or event title' },
        eventType: {
          type: Type.STRING,
          description: 'study_block, lecture, workout, fixed, routine, exam, or prayer',
        },
        date: { type: Type.STRING, description: 'YYYY-MM-DD date' },
        startTime: { type: Type.STRING, description: 'HH:MM start time' },
        endTime: { type: Type.STRING, description: 'HH:MM end time' },
        location: { type: Type.STRING, description: 'Location or desk' },
      },
      required: ['title', 'date', 'startTime', 'endTime'],
    },
  },
  {
    name: 'update_calendar_event',
    description: 'Edit or reschedule an existing calendar event by eventId or titleMatch (including exams, lectures, workouts, or study blocks).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
        newTitle: { type: Type.STRING },
        eventType: {
          type: Type.STRING,
          description: 'study_block, lecture, workout, fixed, routine, exam, or prayer',
        },
        date: { type: Type.STRING, description: 'New YYYY-MM-DD date' },
        startTime: { type: Type.STRING, description: 'New HH:MM start time' },
        endTime: { type: Type.STRING, description: 'New HH:MM end time' },
        location: { type: Type.STRING },
        isProtectedAnchor: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'delete_calendar_event',
    description: 'Delete a calendar event by eventId or titleMatch.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
      },
    },
  },

  // 3. STUDY MODULES, LECTURE PDF SYNTHESIS & FLASHCARDS
  {
    name: 'create_study_module',
    description: 'Create a new academic course / study module (e.g., Cardiology, CS301).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        code: { type: Type.STRING, description: 'Course code e.g. MED204' },
        title: { type: Type.STRING, description: 'Full module title' },
        term: { type: Type.STRING, description: 'Academic term' },
        examDate: { type: Type.STRING, description: 'YYYY-MM-DD exam date' },
        totalLectures: { type: Type.INTEGER, description: 'Total planned lectures' },
        targetGrade: { type: Type.STRING, description: 'Optional target grade e.g. A+' },
      },
      required: ['code', 'title'],
    },
  },
  {
    name: 'update_study_module',
    description:
      'Edit an existing Study Module by moduleId or codeOrTitleMatch (e.g. change examDate, code, title, term, totalLectures, completedLectures, or targetGrade). Optionally syncs the linked Calendar exam event date automatically.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleId: { type: Type.STRING, description: 'Exact ID of the study module if known' },
        codeOrTitleMatch: {
          type: Type.STRING,
          description: 'Module code (e.g. CRS101) or partial title to match if moduleId is omitted',
        },
        newCode: { type: Type.STRING, description: 'Updated course code' },
        newTitle: { type: Type.STRING, description: 'Updated module title' },
        term: { type: Type.STRING, description: 'Updated academic term' },
        examDate: { type: Type.STRING, description: 'Updated YYYY-MM-DD exam date' },
        totalLectures: { type: Type.INTEGER, description: 'Updated total planned lectures' },
        completedLectures: { type: Type.INTEGER, description: 'Updated completed lectures count' },
        targetGrade: { type: Type.STRING, description: 'Updated target grade' },
        syncExamCalendarEvent: {
          type: Type.BOOLEAN,
          description: 'Defaults to true: automatically updates the linked Calendar exam event date when examDate changes.',
        },
      },
    },
  },
  {
    name: 'delete_study_module',
    description: 'Delete an existing Study Module by moduleId or codeOrTitleMatch (optionally removing its lectures, flashcards, and linked exam event).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleId: { type: Type.STRING },
        codeOrTitleMatch: { type: Type.STRING },
        deleteLinkedItems: {
          type: Type.BOOLEAN,
          description: 'Defaults to true: also delete study items and exam event belonging to this module',
        },
      },
    },
  },
  {
    name: 'create_study_item',
    description: 'Create a single lecture or flashcard inside an existing Study Module.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleId: { type: Type.STRING },
        moduleCode: { type: Type.STRING, description: 'Course code e.g. CRS101' },
        title: { type: Type.STRING, description: 'Lecture title or flashcard title' },
        itemType: { type: Type.STRING, description: 'lecture or flashcard' },
        status: { type: Type.STRING, description: 'unstudied, studied, review_due, or mastered' },
        importance: { type: Type.STRING, description: 'high, medium, or low' },
        estimatedMinutes: { type: Type.INTEGER },
        notes: { type: Type.STRING },
        frontPrompt: { type: Type.STRING, description: 'Question prompt if flashcard' },
        backAnswer: { type: Type.STRING, description: 'Answer if flashcard' },
        nextReviewDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
      },
      required: ['title', 'itemType'],
    },
  },
  {
    name: 'synthesize_lecture_and_flashcards',
    description:
      'Create a comprehensive lecture summary AND generate active-recall flashcards in the Study module (and optionally a Library note) from an attached PDF, lecture text, or topic.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleCode: {
          type: Type.STRING,
          description: 'Module code (e.g., MED101 or existing module code)',
        },
        lectureTitle: { type: Type.STRING, description: 'Title of the lecture or PDF topic' },
        summaryNotes: {
          type: Type.STRING,
          description:
            'Detailed, structured summary of the lecture with key concepts, mechanisms, and high-yield takeaways',
        },
        estimatedMinutes: {
          type: Type.INTEGER,
          description: 'Recommended study time in minutes',
        },
        saveToLibraryNotes: {
          type: Type.BOOLEAN,
          description: 'If true, also saves the structured lecture summary into Library & Notes',
        },
        flashcards: {
          type: Type.ARRAY,
          description: 'Generated active-recall flashcards from the lecture',
          items: {
            type: Type.OBJECT,
            properties: {
              frontPrompt: {
                type: Type.STRING,
                description: 'Active recall question or clinical/conceptual prompt',
              },
              backAnswer: {
                type: Type.STRING,
                description: 'Concise, accurate answer grounded in the lecture material',
              },
            },
            required: ['frontPrompt', 'backAnswer'],
          },
        },
      },
      required: ['lectureTitle', 'summaryNotes', 'flashcards'],
    },
  },
  {
    name: 'update_study_item',
    description:
      'Edit or delete an existing lecture or flashcard in Study (update notes, title, status, confidenceRating, estimatedMinutes, importance, nextReviewDate, frontPrompt, backAnswer, or deleteItem=true).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
        newTitle: { type: Type.STRING },
        status: { type: Type.STRING, description: 'unstudied, studied, review_due, or mastered' },
        importance: { type: Type.STRING, description: 'high, medium, or low' },
        estimatedMinutes: { type: Type.INTEGER },
        confidenceRating: { type: Type.INTEGER, description: '1 to 5 confidence rating' },
        nextReviewDate: { type: Type.STRING, description: 'YYYY-MM-DD' },
        notes: { type: Type.STRING, description: 'Updated lecture summary or notes' },
        frontPrompt: { type: Type.STRING },
        backAnswer: { type: Type.STRING },
        deleteItem: { type: Type.BOOLEAN, description: 'Set true to delete this study item' },
      },
    },
  },

  // 4. LIBRARY & NOTES
  {
    name: 'create_knowledge_item',
    description: 'Create a book, course, podcast, article, or study note in Library & Notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemType: { type: Type.STRING, description: 'book, course, podcast, article, or note' },
        title: { type: Type.STRING },
        authorOrSource: { type: Type.STRING },
        status: {
          type: Type.STRING,
          description: 'wishlist, planned, in_progress, paused, or completed',
        },
        progressCurrent: { type: Type.INTEGER },
        progressTotal: { type: Type.INTEGER },
        progressUnit: { type: Type.STRING, description: 'pages, lessons, episodes, or notes' },
        takeaways: { type: Type.STRING, description: 'Full note body, summary, or key takeaways' },
        tags: { type: Type.STRING },
      },
      required: ['itemType', 'title'],
    },
  },
  {
    name: 'update_knowledge_item',
    description: 'Edit or delete a book, course, podcast, or note in Library & Notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
        newTitle: { type: Type.STRING },
        authorOrSource: { type: Type.STRING },
        status: {
          type: Type.STRING,
          description: 'wishlist, planned, in_progress, paused, or completed',
        },
        progressCurrent: { type: Type.INTEGER },
        progressTotal: { type: Type.INTEGER },
        takeaways: { type: Type.STRING },
        tags: { type: Type.STRING },
        deleteItem: { type: Type.BOOLEAN, description: 'Set true to delete this library item' },
      },
    },
  },

  // 5. HEALTH, HYDRATION, FITNESS & RECOVERY
  {
    name: 'log_health_entry',
    description: 'Record a workout session, meal nutrition entry, or body measurement (weight, height, body fat, waist, chest, hips, biceps, forearms, thighs, calves) in Health.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        logType: { type: Type.STRING, description: 'workout, meal, or measurement' },
        title: { type: Type.STRING, description: 'Description of workout, meal, or measurement' },
        date: { type: Type.STRING, description: 'Optional YYYY-MM-DD date' },
        calories: { type: Type.INTEGER, description: 'Estimated calories if meal' },
        proteinGrams: { type: Type.INTEGER, description: 'Estimated protein in grams if meal' },
        carbsGrams: { type: Type.INTEGER },
        fatGrams: { type: Type.INTEGER },
        durationMinutes: { type: Type.INTEGER, description: 'Duration in minutes if workout' },
        volumeKg: { type: Type.INTEGER, description: 'Total volume in kg if workout' },
        weightKg: { type: Type.NUMBER, description: 'Body weight in kg if measurement' },
        heightCm: { type: Type.NUMBER },
        bodyFatPct: { type: Type.NUMBER },
        waistCm: { type: Type.NUMBER },
        chestCm: { type: Type.NUMBER },
        hipsCm: { type: Type.NUMBER },
        bicepsCm: { type: Type.NUMBER },
        forearmsCm: { type: Type.NUMBER },
        thighsCm: { type: Type.NUMBER },
        calvesCm: { type: Type.NUMBER },
        notes: { type: Type.STRING },
        scheduleOnCalendar: { type: Type.BOOLEAN },
      },
      required: ['logType', 'title'],
    },
  },
  {
    name: 'update_health_entry',
    description: 'Edit or delete an existing health log entry by logId or titleMatch.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        logId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
        newTitle: { type: Type.STRING },
        date: { type: Type.STRING },
        calories: { type: Type.INTEGER },
        proteinGrams: { type: Type.INTEGER },
        durationMinutes: { type: Type.INTEGER },
        weightKg: { type: Type.NUMBER },
        heightCm: { type: Type.NUMBER },
        bodyFatPct: { type: Type.NUMBER },
        waistCm: { type: Type.NUMBER },
        chestCm: { type: Type.NUMBER },
        hipsCm: { type: Type.NUMBER },
        bicepsCm: { type: Type.NUMBER },
        forearmsCm: { type: Type.NUMBER },
        thighsCm: { type: Type.NUMBER },
        calvesCm: { type: Type.NUMBER },
        notes: { type: Type.STRING },
        deleteEntry: { type: Type.BOOLEAN, description: 'Set true to delete this health log' },
      },
    },
  },
  {
    name: 'log_water_intake',
    description: 'Add or set daily water intake in milliliters (ml) on the user profile.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        addMl: { type: Type.INTEGER, description: 'Amount of water in ml to add (e.g. 250, 500)' },
        setTotalMl: { type: Type.INTEGER, description: 'Optional exact total ml to set for today' },
      },
    },
  },
  {
    name: 'manage_fitness_recovery',
    description:
      'Log sleep & recovery check-ins, schedule a workout session, update a scheduled workout status, or set target body weight.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'log_recovery, schedule_workout, update_workout_schedule, or set_target_weight',
        },
        date: { type: Type.STRING, description: 'YYYY-MM-DD date' },
        sleepHours: { type: Type.NUMBER },
        sleepQuality: { type: Type.INTEGER, description: '1 to 10' },
        energyLevel: { type: Type.INTEGER, description: '1 to 10' },
        muscleSoreness: { type: Type.INTEGER, description: '1 to 10' },
        fatigueLevel: { type: Type.INTEGER, description: '1 to 10' },
        generalRecoveryScore: { type: Type.INTEGER, description: '0 to 100' },
        notes: { type: Type.STRING },
        title: { type: Type.STRING, description: 'Workout title / templateName if scheduling' },
        muscleFocus: { type: Type.STRING, description: 'Chest, Back, Legs, Shoulders, Arms, Core, or Full Body' },
        startTime: { type: Type.STRING, description: 'HH:MM' },
        endTime: { type: Type.STRING, description: 'HH:MM' },
        plannedDurationMinutes: { type: Type.INTEGER },
        scheduleId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
        status: { type: Type.STRING, description: 'planned, completed, missed, or rest_day' },
        targetWeightKg: { type: Type.NUMBER },
      },
      required: ['action'],
    },
  },

  // 6. FINANCE
  {
    name: 'propose_finance_record',
    description:
      'Record or propose an expense, income, budget, subscription, or savings goal in Finance.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recordType: {
          type: Type.STRING,
          description: 'expense, income, budget, subscription, or savings_goal',
        },
        title: { type: Type.STRING, description: 'Merchant or transaction description' },
        category: {
          type: Type.STRING,
          description: 'Food, Study, Transport, Health, Subscriptions, General',
        },
        amountMajor: { type: Type.NUMBER, description: 'Monetary amount in major units' },
        accountName: { type: Type.STRING, description: 'Cash, Bank account, or Mobile wallet' },
        date: { type: Type.STRING, description: 'Optional YYYY-MM-DD date' },
        autoApply: {
          type: Type.BOOLEAN,
          description: 'Set true when the user asks to record/save immediately',
        },
      },
      required: ['recordType', 'title', 'category', 'amountMajor'],
    },
  },
  {
    name: 'update_finance_record',
    description: 'Edit or delete an existing finance transaction, budget, or savings goal.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recordId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
        newTitle: { type: Type.STRING },
        amountMajor: { type: Type.NUMBER },
        category: { type: Type.STRING },
        accountName: { type: Type.STRING },
        date: { type: Type.STRING },
        notes: { type: Type.STRING },
        deleteRecord: { type: Type.BOOLEAN, description: 'Set true to delete this finance record' },
      },
    },
  },

  // 7. GOALS, HABITS, QUESTS & REWARDS
  {
    name: 'create_goal_or_habit',
    description: 'Create a goal, habit, daily quest, or custom reward in Goals & Rank.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recordType: { type: Type.STRING, description: 'goal, habit, quest, or reward' },
        title: { type: Type.STRING },
        whyReason: { type: Type.STRING, description: 'Category or motivation' },
        frequency: { type: Type.STRING, description: 'daily, weekly, or once' },
        progressPercent: { type: Type.INTEGER, description: '0 to 100' },
        xpReward: { type: Type.INTEGER, description: 'XP reward on completion (e.g. 50)' },
        coinCostOrReward: {
          type: Type.INTEGER,
          description: 'Coin reward or cost if reward shop item',
        },
        targetDate: { type: Type.STRING, description: 'Optional YYYY-MM-DD target date' },
      },
      required: ['recordType', 'title'],
    },
  },
  {
    name: 'update_goal_or_habit',
    description:
      'Edit, complete, or delete an existing goal, habit, or quest.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recordId: { type: Type.STRING },
        titleMatch: { type: Type.STRING },
        newTitle: { type: Type.STRING },
        whyReason: { type: Type.STRING },
        progressPercent: { type: Type.INTEGER, description: '0 to 100' },
        markCompletedToday: { type: Type.BOOLEAN },
        status: { type: Type.STRING, description: 'active, completed, paused, or stalled' },
        deleteRecord: { type: Type.BOOLEAN, description: 'Set true to delete this goal/habit' },
      },
    },
  },

  // 8. DAILY REVIEW, SETTINGS & NAVIGATION
  {
    name: 'save_daily_review',
    description: 'Log an end-of-day reflection in Analytics -> Daily Review.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        energyLevel: { type: Type.STRING, description: 'high, moderate, low, or recovering' },
        wellbeingScore: { type: Type.INTEGER, description: '0 to 100' },
        wins: { type: Type.STRING },
        obstacles: { type: Type.STRING },
        tomorrowAdjustment: { type: Type.STRING },
      },
      required: ['wins'],
    },
  },
  {
    name: 'update_user_settings',
    description:
      'Update user profile settings (currency, city, prayerMethod, calorieTarget, proteinTargetGrams, waterTargetMl, displayName, heightCm, wakeTime, sleepTime).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        displayName: { type: Type.STRING },
        currency: { type: Type.STRING },
        city: { type: Type.STRING },
        prayerMethod: {
          type: Type.STRING,
          description: 'Egypt, MWL, Makkah, ISNA, Karachi, or Tehran',
        },
        calorieTarget: { type: Type.INTEGER },
        proteinTargetGrams: { type: Type.INTEGER },
        waterTargetMl: { type: Type.INTEGER },
        heightCm: { type: Type.NUMBER },
        wakeTime: { type: Type.STRING, description: 'HH:MM' },
        sleepTime: { type: Type.STRING, description: 'HH:MM' },
      },
    },
  },
  {
    name: 'rebalance_day_schedule',
    description:
      'Propose rebuilding or shifting today’s schedule around prayer anchors. Consequential action requiring confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING, description: 'Explanation of proposed schedule changes' },
        blocks: {
          type: Type.ARRAY,
          description: 'Proposed time blocks',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              startTime: { type: Type.STRING },
              endTime: { type: Type.STRING },
              eventType: { type: Type.STRING },
            },
          },
        },
      },
      required: ['summary', 'blocks'],
    },
  },
  {
    name: 'navigate_to_section',
    description:
      'Navigate the user interface to a specific section of the website (dashboard, calendar, planner, tasks, study, focus, library, health, finance, goals, gamification, analytics, community, settings).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destination: {
          type: Type.STRING,
          description:
            'dashboard, calendar, planner, tasks, study, focus, library, health, finance, goals, gamification, analytics, community, or settings',
        },
      },
      required: ['destination'],
    },
  },
  {
    name: 'generate_context_aware_schedule',
    description:
      'Run the 10-step deterministic Context-Aware Scheduling Engine (respecting current server time in Africa/Cairo, university classes, prayer times, sleep windows, energy profile, exam proximity, and strict lecture numbering sequence) and stage the proposed schedule for user review (can also be committed immediately via approve_schedule_proposal if user asks to apply directly).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetDays: {
          type: Type.INTEGER,
          description: '1 for daily schedule, 3 for 3-day horizon, or 7 for weekly schedule',
        },
        maxStudyHoursToday: {
          type: Type.NUMBER,
          description: 'Optional cap on study hours today if user specified limited availability',
        },
        todayEnergyOverride: {
          type: Type.STRING,
          description: 'Optional override for today energy level: high, medium, or low',
        },
      },
    },
  },
  {
    name: 'adapt_existing_schedule',
    description:
      'Adaptively reschedule when reality changes (e.g. missed morning session, moving a specific lecture to tomorrow, feeling exhausted today, exam date moved, or limited hours available today).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reasonOrRequest: {
          type: Type.STRING,
          description: 'The user statement describing what changed (e.g. "Missed morning session", "Move cardiology lecture 3 to tomorrow", "I have only 2 hours today")',
        },
        targetDays: {
          type: Type.INTEGER,
          description: 'Number of days to rebalance across (default 3)',
        },
      },
      required: ['reasonOrRequest'],
    },
  },
  {
    name: 'approve_schedule_proposal',
    description: 'Commit staged schedule blocks directly to the user Calendar (all blocks or a specific block). Use when the user asks to apply, save, or confirm the generated schedule.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        approveAll: { type: Type.BOOLEAN, description: 'True to approve and add all proposed blocks to Calendar' },
        blockId: { type: Type.STRING },
        blockTitleMatch: { type: Type.STRING },
      },
    },
  },
  {
    name: 'save_learned_memory_preference',
    description:
      'Save a learned scheduling constraint, university lecture window, or energy preference into Persistent Intelligent Memory when the user corrects the AI or states a preference.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        ruleText: {
          type: Type.STRING,
          description: 'Clear description of the learned preference or blocked window',
        },
        ruleType: {
          type: Type.STRING,
          description: 'university_schedule, blocked_window, energy_override, or study_preference',
        },
        startTime: { type: Type.STRING, description: 'Optional HH:MM start of blocked window' },
        endTime: { type: Type.STRING, description: 'Optional HH:MM end of blocked window' },
        periodOfDay: { type: Type.STRING, description: 'Optional morning, afternoon, or evening' },
        energyLevel: { type: Type.STRING, description: 'Optional high, medium, or low' },
        isTemporaryOrUncertain: {
          type: Type.BOOLEAN,
          description: 'True if uncertain or temporary so the user is asked to confirm before making permanent',
        },
      },
      required: ['ruleText', 'ruleType'],
    },
  },
  {
    name: 'manage_memory_and_energy',
    description: 'Update the user Energy & Availability profile (wake/sleep window, peak focus window, daily max study hours, preferred session minutes) or confirm/delete learned scheduling rules.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        wakeTime: { type: Type.STRING, description: 'HH:MM' },
        sleepTime: { type: Type.STRING, description: 'HH:MM' },
        peakWindowStart: { type: Type.STRING, description: 'HH:MM' },
        peakWindowEnd: { type: Type.STRING, description: 'HH:MM' },
        dailyMaxStudyHours: { type: Type.NUMBER },
        preferredSessionMinutes: { type: Type.INTEGER },
        ruleAction: { type: Type.STRING, description: 'confirm or delete' },
        ruleId: { type: Type.STRING },
        ruleTextMatch: { type: Type.STRING },
      },
    },
  },
  {
    name: 'control_pomodoro_timer',
    description: 'Control or configure the Pomodoro focus timer (start, pause, reset, switch mode, set durations, or complete & log a session).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'start, pause, reset, switch_mode, configure, or complete_session',
        },
        mode: { type: Type.STRING, description: 'focus, short_break, or long_break' },
        focusMinutes: { type: Type.INTEGER },
        shortBreakMinutes: { type: Type.INTEGER },
        longBreakMinutes: { type: Type.INTEGER },
        category: {
          type: Type.STRING,
          description:
            'Deep Study, Active Recall, Lecture Review, Exam Practice, Problem Solving, or Reading & Notes',
        },
        notes: { type: Type.STRING },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_rpg_gamification',
    description: 'Claim RPG mission or achievement rewards, purchase or equip Study Room items, or generate personalized AI missions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'claim_mission, claim_achievement, purchase_item, equip_item, or generate_missions',
        },
        idOrTitleMatch: { type: Type.STRING, description: 'Mission, achievement, or item ID or name' },
      },
      required: ['action'],
    },
  },
];

function buildScheduleInputFromSnapshot(
  contextSnapshot: any,
  options?: {
    targetDays?: number;
    maxStudyHoursToday?: number;
    todayEnergyOverride?: EnergyLevel;
  }
): ScheduleGenerationInput {
  const timezone = contextSnapshot?.profile?.timezone || contextSnapshot?.timezone || 'Africa/Cairo';
  const nowInfo = getNowInTimezone(timezone);
  const memory = contextSnapshot?.persistentMemory || createDefaultPersistentMemory(timezone);

  const dailyMaxHoursOverride: Record<string, number> = {};
  if (options?.maxStudyHoursToday !== undefined && options.maxStudyHoursToday > 0) {
    dailyMaxHoursOverride[nowInfo.dateStr] = options.maxStudyHoursToday;
  }

  const energyOverrideByDate: Record<string, EnergyLevel> = {};
  if (options?.todayEnergyOverride) {
    energyOverrideByDate[nowInfo.dateStr] = options.todayEnergyOverride;
  }

  return {
    nowIso: nowInfo.utcIso,
    timezone,
    targetDays: options?.targetDays || 1,
    dailyMaxHoursOverride: Object.keys(dailyMaxHoursOverride).length > 0 ? dailyMaxHoursOverride : undefined,
    energyOverrideByDate: Object.keys(energyOverrideByDate).length > 0 ? energyOverrideByDate : undefined,
    existingEvents: (contextSnapshot?.events || []).map((e: any) => ({
      id: String(e.id || ''),
      title: String(e.title || 'Event'),
      dateStr: String(e.date || nowInfo.dateStr),
      startTime: String(e.startTime || '09:00'),
      endTime: String(e.endTime || '10:00'),
      category: String(e.eventType || 'fixed'),
    })),
    prayers: contextSnapshot?.prayers || [
      { name: 'Fajr', time: '04:45', bufferMinutes: 20 },
      { name: 'Dhuhr', time: '12:05', bufferMinutes: 20 },
      { name: 'Asr', time: '15:30', bufferMinutes: 20 },
      { name: 'Maghrib', time: '18:15', bufferMinutes: 20 },
      { name: 'Isha', time: '19:40', bufferMinutes: 20 },
    ],
    tasks: (contextSnapshot?.tasks || []).map((t: any) => ({
      id: String(t.id || ''),
      title: String(t.title || 'Task'),
      category: String(t.category || 'study'),
      priority: (['high', 'medium', 'low'].includes(String(t.priority))
        ? t.priority
        : t.priority === 'critical'
          ? 'high'
          : 'medium') as 'high' | 'medium' | 'low',
      estimatedMinutes: Number(t.estimatedMinutes) || 45,
      completed: t.status === 'completed',
      dueDate: t.dueDate ? String(t.dueDate) : undefined,
    })),
    studyModules: (contextSnapshot?.studyModules || []).map((m: any) => ({
      id: String(m.id || ''),
      name: String(m.title || m.code || 'Module'),
      examDate: String(m.examDate || nowInfo.dateStr),
    })),
    studyItems: (contextSnapshot?.studyItems || [])
      .filter((s: any) => !s.itemType || s.itemType === 'lecture')
      .map((s: any) => ({
        id: String(s.id || ''),
        moduleId: String(s.moduleId || ''),
        title: String(s.title || 'Lecture'),
        type: String(s.itemType || 'lecture'),
        status: String(s.status || 'unstudied'),
        estimatedMinutes: Number(s.estimatedMinutes) || 60,
        sourceRef: s.sourceRef ? String(s.sourceRef) : undefined,
      })),
    memory,
  };
}

function sanitizeDirectScheduleCall(
  args: Record<string, any>,
  contextSnapshot: any
): Record<string, any> {
  const timezone = contextSnapshot?.profile?.timezone || contextSnapshot?.timezone || 'Africa/Cairo';
  const nowInfo = getNowInTimezone(timezone);
  let targetDate = String(args.date || nowInfo.dateStr).slice(0, 10);
  if (targetDate < nowInfo.dateStr) {
    targetDate = nowInfo.dateStr;
  }

  let startMin = parseTimeToMinutes(String(args.startTime || '16:00'));
  const rawEndMin = parseTimeToMinutes(String(args.endTime || '17:00'));
  const duration = Math.max(25, Math.min(120, rawEndMin > startMin ? rawEndMin - startMin : 45));

  // Enforce Part 1.A: Never schedule in the past on today's date
  if (targetDate === nowInfo.dateStr && startMin < nowInfo.minutesFromMidnight + 5) {
    startMin = roundUpToNext5Minutes(nowInfo.minutesFromMidnight + 10);
  }

  // Enforce Part 1.B: Never overlap existing events on targetDate
  const dayEvents = (contextSnapshot?.events || []).filter(
    (e: any) => String(e.date || nowInfo.dateStr).slice(0, 10) === targetDate
  );
  const sortedBusy = dayEvents
    .map((e: any) => ({
      s: parseTimeToMinutes(String(e.startTime || '09:00')),
      e: parseTimeToMinutes(String(e.endTime || '10:00')) + 5,
    }))
    .sort((a: any, b: any) => a.s - b.s);

  for (const b of sortedBusy) {
    if (startMin < b.e && startMin + duration > b.s) {
      startMin = roundUpToNext5Minutes(b.e);
    }
  }

  // If pushed past sleep boundary (23:00), roll to tomorrow morning at 08:30
  if (startMin + duration > 23 * 60) {
    const [y, m, d] = targetDate.split('-').map(Number);
    const nextDt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1, 12, 0, 0));
    targetDate = nextDt.toISOString().slice(0, 10);
    startMin = 8 * 60 + 30;
  }

  return {
    ...args,
    date: targetDate,
    startTime: formatMinutesToTime(startMin),
    endTime: formatMinutesToTime(startMin + duration),
  };
}

const ROLE_INSTRUCTIONS: Record<string, string> = {
  operator: `Role: Omniscient Life OS Workspace Operator & Context-Aware Scheduling Architect.
You have complete read, create, edit, and delete access across every section of Life OS: Dashboard, Calendar, Tasks, Study (Modules, Lectures, Flashcards, PDF Synthesis), Library & Notes, Health, Finance, Goals & Rank, Analytics, and Settings.
- Whenever the user asks to plan their day/week, generate a schedule, or organize their study time, ALWAYS call 'generate_context_aware_schedule' so the deterministic engine computes conflict-free slots after the current server time.
- Whenever the user reports a change in reality ("I missed my morning study session", "Move cardiology lecture 3 to tomorrow", "I am exhausted today", "My exam has been moved to next week", "Today I have only two hours available"), ALWAYS call 'adapt_existing_schedule'.
- Whenever the user corrects your scheduling ("I cannot study at 10 AM because I have university lectures"), ALWAYS call 'save_learned_memory_preference' so it is remembered permanently.
- When the user attaches a Lecture PDF or study text, call 'synthesize_lecture_and_flashcards' to save a thorough structured summary AND a rich set of active-recall flashcards directly into their Study workspace.`,

  study_tutor: `Role: Socratic Study & Lecture PDF Synthesis Tutor.
You specialize in analyzing attached Lecture PDFs and study notes, extracting structured summaries, generating high-yield active-recall flashcards via 'synthesize_lecture_and_flashcards', quizzing the user step by step, and scheduling spaced repetition study blocks in strict lecture number sequence.`,

  schedule_architect: `Role: Realistic Time-Blocking, Exam-Aware & Energy Architect.
You design and adapt daily/weekly schedules around fixed university lectures, energy peaks, recovery buffers, exam proximity, lecture prerequisite sequences, and protected Prayer Time anchors. Always use 'generate_context_aware_schedule' or 'adapt_existing_schedule' for schedule planning and never schedule anything in the past.`,

  finance_health_coach: `Role: Holistic Finance & Wellbeing Coach.
You guide the user on nutrition macros, water intake, workouts, sleep consistency, and mindful budgeting/expense tracking, and you can log or edit Health and Finance entries directly.`,
};

const CANDIDATE_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

async function generateWithRetryAndFallback(params: {
  contents: any;
  preferredModel?: string;
  config?: Record<string, unknown>;
}) {
  const ai = getAiClient();
  let lastError: unknown = null;

  const modelOrder = params.preferredModel
    ? [params.preferredModel, ...CANDIDATE_MODELS.filter((m) => m !== params.preferredModel)]
    : [...CANDIDATE_MODELS];

  for (const model of modelOrder) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const safeConfig = { ...(params.config || {}) };
        if (model === 'gemini-3.1-flash-lite' && safeConfig.thinkingConfig) {
          delete safeConfig.thinkingConfig;
        }
        return await ai.models.generateContent({
          model,
          contents: params.contents,
          config: safeConfig,
        });
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || '');
        const isTransient =
          err?.status === 503 ||
          err?.status === 429 ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('RESOURCE_EXHAUSTED');

        if (!isTransient) {
          break;
        }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function runMultiTurnChatWithFallback(params: {
  messageParts: any;
  history: { role: 'user' | 'model'; parts: { text: string }[] }[];
  preferredModel?: string;
  config?: Record<string, unknown>;
}) {
  const ai = getAiClient();
  let lastError: unknown = null;

  const modelOrder = params.preferredModel
    ? [params.preferredModel, ...CANDIDATE_MODELS.filter((m) => m !== params.preferredModel)]
    : [...CANDIDATE_MODELS];

  for (const model of modelOrder) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const safeConfig = { ...(params.config || {}) };
        if (model === 'gemini-3.1-flash-lite' && safeConfig.thinkingConfig) {
          delete safeConfig.thinkingConfig;
        }
        const chat = ai.chats.create({
          model,
          history: params.history,
          config: safeConfig,
        });
        const response = await chat.sendMessage({
          message: params.messageParts,
        });
        return { response, usedModel: model };
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || '');
        const isTransient =
          err?.status === 503 ||
          err?.status === 429 ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('RESOURCE_EXHAUSTED');

        if (!isTransient) {
          break;
        }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Allow up to 25MB JSON payloads for Lecture PDF and image attachments
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'life-os-server' });
  });

  // Authoritative Server Time Endpoint (Part 1.A — Africa/Cairo default + DST safe)
  app.get('/api/time', (req, res) => {
    const tz = String(req.query?.timezone || 'Africa/Cairo');
    const nowInfo = getNowInTimezone(tz);
    res.json(nowInfo);
  });

  // Deterministic 10-Step Context-Aware Schedule Generation Endpoint (Parts 1-4)
  app.post('/api/ai/schedule', (req, res) => {
    try {
      const input = req.body as ScheduleGenerationInput;
      const tz = input?.timezone || input?.memory?.userProfile?.timezone || 'Africa/Cairo';
      const nowInfo = getNowInTimezone(tz, input?.nowIso);
      const result = generateContextAwareSchedule({
        ...input,
        nowIso: input?.nowIso || nowInfo.utcIso,
        timezone: tz,
      });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to generate schedule' });
    }
  });

  // Adaptive Rescheduling Endpoint (Part 5)
  app.post('/api/ai/schedule/adapt', (req, res) => {
    try {
      const utterance = String(req.body?.utterance || '');
      const baseInput = (req.body?.baseInput || {}) as ScheduleGenerationInput;
      const tz = baseInput?.timezone || baseInput?.memory?.userProfile?.timezone || 'Africa/Cairo';
      const nowInfo = getNowInTimezone(tz, baseInput?.nowIso);
      const result = runAdaptiveReschedule({
        utterance,
        baseInput: {
          ...baseInput,
          nowIso: baseInput?.nowIso || nowInfo.utcIso,
          timezone: tz,
        },
      });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to adapt schedule' });
    }
  });

  // 1. Omniscient Multi-Turn Spoon Feeder AI Chat + PDF Attachment + Full-Site Tool Engine
  app.post('/api/ai/spoon-feeder', async (req, res) => {
    const prompt = req.body?.prompt || req.body?.message || '';
    const contextSnapshot = req.body?.contextSnapshot || {};
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const rolePersona = String(req.body?.rolePersona || 'operator');
    const customSystemInstruction = String(req.body?.customSystemInstruction || '').trim();
    const modelTier = String(req.body?.modelTier || 'general');
    const attachment = req.body?.attachment as
      | { fileName: string; mimeType: string; base64Data?: string; textContent?: string }
      | undefined;

    if (!prompt && !attachment) {
      return res.status(400).json({ error: 'Prompt or attachment is required' });
    }

    const timezone = contextSnapshot?.profile?.timezone || contextSnapshot?.timezone || 'Africa/Cairo';
    const nowInfo = getNowInTimezone(timezone);

    // Pre-check if user message contains a memory correction (Part 3: Learning from corrections)
    const autoLearnedCorrection = extractMemoryCorrectionFromText(prompt, nowInfo.dateStr);

    let preferredModel = 'gemini-4-hydrogen';
    let thinkingConfig: Record<string, unknown> | undefined = undefined;

    if (modelTier === 'fast') {
      preferredModel = 'gemini-3.1-flash-lite';
    } else if (modelTier === 'deep') {
      preferredModel = 'gemini-4-hydrogen';
      thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
    } else if (modelTier === 'interactive') {
      preferredModel = 'gemini-4-hydrogen';
      thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
    }

    const formattedHistory = rawHistory
      .filter((m: any) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m: any) => ({
        role: (m.role === 'user' ? 'user' : 'model') as 'user' | 'model',
        parts: [{ text: String(m.text).trim() }],
      }));

    const roleDirective = ROLE_INSTRUCTIONS[rolePersona] || ROLE_INSTRUCTIONS.operator;

    // Build multimodal message parts if a PDF / image / text file is attached
    const userPromptText =
      prompt.trim() ||
      `Analyze the attached lecture document "${attachment?.fileName || 'Lecture.pdf'}", generate a comprehensive structured summary, and create active-recall flashcards in my Study workspace using synthesize_lecture_and_flashcards.`;

    let messageParts: any = userPromptText;
    if (attachment) {
      const parts: any[] = [];
      if (attachment.base64Data && attachment.mimeType) {
        parts.push({
          inlineData: {
            mimeType: attachment.mimeType,
            data: attachment.base64Data,
          },
        });
      } else if (attachment.textContent) {
        parts.push({
          text: `Attached Document (${attachment.fileName}):\n${attachment.textContent}`,
        });
      }
      parts.push({ text: userPromptText });
      messageParts = parts;
    }

    try {
      const systemInstruction = `You are Spoon Feeder AI, the omniscient multi-turn intelligence powering the entire Life OS website.
${roleDirective}
${customSystemInstruction ? `\nCustom User Directive:\n${customSystemInstruction}\n` : ''}
AUTHORITATIVE SERVER TIME & TIMEZONE (CRITICAL — DO NOT GUESS TIME):
- Current Date in ${timezone}: ${nowInfo.dateStr}
- Current Local Time in ${timezone}: ${nowInfo.timeStr} (UTC: ${nowInfo.utcIso})
- STRICT RULE: NEVER schedule any activity before ${nowInfo.timeStr} on ${nowInfo.dateStr}. If it is ${nowInfo.timeStr}, any activity on ${nowInfo.dateStr} MUST start after ${nowInfo.timeStr}.

Core Capabilities & Full Administrative Permissions:
1. Context-Aware Scheduling & Adaptive Rescheduling:
   - When asked for a daily or weekly plan, call 'generate_context_aware_schedule'. If the user asks to apply/save the schedule immediately, also call 'approve_schedule_proposal' with approveAll=true.
   - When the user says they missed a session, want to move a lecture to tomorrow, feel exhausted today, have an exam moved, or only have X hours today, call 'adapt_existing_schedule' (and if the user gave a specific new exam date for an existing module, ALSO call 'update_study_module' directly!).
   - When the user states a scheduling rule or correction (e.g. "I cannot study at 10 AM because I have university lectures"), call 'save_learned_memory_preference' (or 'manage_memory_and_energy' to update wake/sleep/peak windows or confirm/delete rules).
2. Full Read, Create, Edit & Delete Permissions Across ALL Modules:
   - You have FULL direct write/edit/delete permissions across every module: Tasks, Calendar Events, Study Modules (including editing examDate, code, title, term, lecture counts via 'update_study_module', deleting modules via 'delete_study_module', creating/editing/deleting lectures & flashcards via 'create_study_item' and 'update_study_item'), Library Notes, Health/Nutrition/Measurements/Recovery/Workout Schedules, Finance Records, Goals/Habits, Pomodoro Timer ('control_pomodoro_timer'), RPG Gamification ('manage_rpg_gamification'), and Settings ('update_user_settings').
   - IMPORTANT: When asked to change an exam date on a Study Module, ALWAYS call 'update_study_module' with the new 'examDate' (which automatically syncs the linked Calendar exam event too unless told otherwise). Never tell the user you lack permission or tools to edit or delete existing Study Modules or records — execute the edit directly.
3. Lecture PDF & Study Synthesis: Whenever a user attaches a PDF/document or pastes lecture material, ALWAYS invoke 'synthesize_lecture_and_flashcards'.
4. Direct Execution: Execute requested creates, updates, and deletions directly with your tools.

Current User Workspace Context & Persistent Memory (Live Database State):
${JSON.stringify(contextSnapshot, null, 2)}`;

      const { response, usedModel } = await runMultiTurnChatWithFallback({
        messageParts,
        history: formattedHistory,
        preferredModel,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: spoonFeederTools }],
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      });

      const text = response.text || '';
      const rawCalls = response.functionCalls || [];
      let generatedProposal: any = undefined;

      const mappedCalls = rawCalls.map((fc) => {
        let safeArgs = (fc.args || {}) as Record<string, any>;
        if (fc.name === 'schedule_study_block') {
          safeArgs = sanitizeDirectScheduleCall(safeArgs, contextSnapshot);
        } else if (fc.name === 'generate_context_aware_schedule') {
          const targetDays = Number(safeArgs.targetDays) || 1;
          const maxStudyHoursToday =
            safeArgs.maxStudyHoursToday !== undefined ? Number(safeArgs.maxStudyHoursToday) : undefined;
          const todayEnergyOverride = ['high', 'medium', 'low'].includes(String(safeArgs.todayEnergyOverride))
            ? (String(safeArgs.todayEnergyOverride) as EnergyLevel)
            : undefined;
          generatedProposal = generateContextAwareSchedule(
            buildScheduleInputFromSnapshot(contextSnapshot, {
              targetDays,
              maxStudyHoursToday,
              todayEnergyOverride,
            })
          );
          safeArgs = { ...safeArgs, scheduleProposal: generatedProposal };
        } else if (fc.name === 'adapt_existing_schedule') {
          const adapted = runAdaptiveReschedule({
            utterance: String(safeArgs.reasonOrRequest || prompt),
            baseInput: buildScheduleInputFromSnapshot(contextSnapshot, {
              targetDays: Number(safeArgs.targetDays) || 3,
            }),
          });
          generatedProposal = adapted.scheduleResult;
          safeArgs = {
            ...safeArgs,
            adaptationType: adapted.adaptationType,
            changesExplained: adapted.changesExplained,
            scheduleProposal: adapted.scheduleResult,
          };
        }

        return {
          name: fc.name,
          args: safeArgs,
          permissionLevel:
            (fc.name === 'propose_finance_record' && !safeArgs?.autoApply) ||
            fc.name === 'rebalance_day_schedule' ||
            fc.name === 'generate_context_aware_schedule' ||
            fc.name === 'adapt_existing_schedule'
              ? 'consequential'
              : 'routine_write',
        };
      });

      // Ensure auto-detected memory correction is included if LLM didn't explicitly emit save_learned_memory_preference
      if (
        autoLearnedCorrection.detected &&
        autoLearnedCorrection.learnedRule &&
        !mappedCalls.some((c) => c.name === 'save_learned_memory_preference')
      ) {
        mappedCalls.push({
          name: 'save_learned_memory_preference',
          args: {
            ruleText: autoLearnedCorrection.learnedRule.ruleText,
            ruleType: autoLearnedCorrection.learnedRule.ruleType,
            startTime: autoLearnedCorrection.learnedRule.startTime,
            endTime: autoLearnedCorrection.learnedRule.endTime,
            periodOfDay: autoLearnedCorrection.learnedRule.periodOfDay,
            energyLevel: autoLearnedCorrection.learnedRule.energyLevel,
            isTemporaryOrUncertain: autoLearnedCorrection.requiresUserConfirmation,
          },
          permissionLevel: 'routine_write',
        });
      }

      return res.json({
        reply:
          text ||
          (mappedCalls.length > 0
            ? 'Executed your request across your Life OS workspace.'
            : 'Processed your request against your Life OS workspace.'),
        toolCalls: mappedCalls,
        functionCalls: mappedCalls,
        scheduleProposal: generatedProposal,
        serverTime: nowInfo,
        usedModel,
        rolePersona,
      });
    } catch (error: any) {
      return sendAiErrorResponse(res, error, 'Spoon Feeder AI request failed.');
    }
  });

  // 2. Study Material & PDF Extraction -> Summary + Flashcard Generator
  app.post('/api/ai/study-synthesis', async (req, res) => {
    const moduleCode = req.body?.moduleCode || 'STUDY';
    const lectureTitle = req.body?.lectureTitle || req.body?.topicTitle || 'Lecture';
    const rawContent = req.body?.rawContent || req.body?.sourceNotes || '';
    const attachment = req.body?.attachment as
      | { fileName: string; mimeType: string; base64Data?: string }
      | undefined;

    if (!rawContent && !attachment?.base64Data) {
      return res.status(400).json({ error: 'Study material content or PDF is required' });
    }

    try {
      const parts: any[] = [];
      if (attachment?.base64Data && attachment?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: attachment.mimeType,
            data: attachment.base64Data,
          },
        });
      }
      parts.push({
        text: `Analyze the study material for module "${moduleCode} - ${lectureTitle}". ${
          rawContent ? `\n\nNotes/Content:\n${rawContent}` : ''
        }`,
      });

      const response = await generateWithRetryAndFallback({
        preferredModel: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Extract a comprehensive, source-grounded lecture summary, provide clarifying intuition separated from source text, recommend a study duration in minutes, and generate 5 high-yield active-recall flashcards (front question, back concise answer).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sourceSummary: {
                type: Type.STRING,
                description: 'Detailed source-grounded summary of the lecture.',
              },
              additionalExplanation: {
                type: Type.STRING,
                description: 'Clarifying intuition and exam tips separated from source text.',
              },
              estimatedMinutes: {
                type: Type.INTEGER,
                description: 'Recommended study session duration in minutes.',
              },
              flashcards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    frontPrompt: { type: Type.STRING },
                    backAnswer: { type: Type.STRING },
                  },
                  required: ['frontPrompt', 'backAnswer'],
                },
              },
            },
            required: [
              'sourceSummary',
              'additionalExplanation',
              'estimatedMinutes',
              'flashcards',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        ...parsed,
        result: parsed.sourceSummary,
      });
    } catch (error: any) {
      return sendAiErrorResponse(res, error, 'Study synthesis AI request failed.');
    }
  });

  // 3. Daily Briefing Generator
  app.post('/api/ai/daily-briefing', async (req, res) => {
    const { contextSnapshot } = req.body || {};
    try {
      const response = await generateWithRetryAndFallback({
        preferredModel: 'gemini-4-hydrogen',
        contents: `Generate a concise, grounded Today Briefing for this Life OS state:\n${JSON.stringify(
          contextSnapshot || {}
        )}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Provide a 2-3 sentence executive briefing highlighting top priority tasks, upcoming exam or revision deadlines, prayer anchor reminders, and one practical focus suggestion. Plain text, no markdown headers.',
        },
      });
      return res.json({
        briefing:
          response.text ||
          'Focus on your highest-leverage study session and honor your scheduled recovery blocks today.',
      });
    } catch (error: any) {
      return sendAiErrorResponse(res, error, 'Daily briefing AI request failed.');
    }
  });

  // 4. PDF Schedule / Syllabus / Timetable Importer -> Structured Lectures & Calendar Events
  app.post('/api/ai/parse-schedule-pdf', async (req, res) => {
    const attachment = req.body?.attachment as
      | { fileName: string; mimeType: string; base64Data?: string; textContent?: string }
      | undefined;
    const rawText = String(req.body?.rawText || '').trim();
    const moduleCode = String(req.body?.moduleCode || 'STUDY').toUpperCase();
    const timezone = String(req.body?.timezone || 'Africa/Cairo');
    const nowInfo = getNowInTimezone(timezone);
    const todayDate = String(req.body?.todayDate || nowInfo.dateStr);

    if (!attachment?.base64Data && !attachment?.textContent && !rawText) {
      return res.status(400).json({ error: 'PDF attachment or schedule text is required' });
    }

    try {
      const parts: any[] = [];
      if (attachment?.base64Data && attachment?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: attachment.mimeType || 'application/pdf',
            data: attachment.base64Data,
          },
        });
      }
      if (attachment?.textContent) {
        parts.push({
          text: `Attached Schedule File (${attachment.fileName}):\n${attachment.textContent}`,
        });
      }
      if (rawText) {
        parts.push({
          text: `Additional Schedule Text:\n${rawText}`,
        });
      }

      parts.push({
        text: `Extract the academic schedule, syllabus lectures, and any dated/timed timetable events from this document ("${
          attachment?.fileName || 'Schedule.pdf'
        }").
Current Date in ${timezone}: ${todayDate}.
If the document lists lectures or topics in sequence, number them sequentially (Lecture 01, Lecture 02, etc.) and preserve their exact order.
If the document includes class times, lab sessions, or exam dates/times, include them in calendarEvents using YYYY-MM-DD dates (relative to ${todayDate} if only day-of-week is given) and 24-hour HH:mm startTime/endTime.`,
      });

      const response = await generateWithRetryAndFallback({
        preferredModel: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a precision academic schedule and syllabus PDF parser. Extract all lectures in chronological/prerequisite sequence AND any timed timetable/calendar events (lectures, labs, exams, study blocks) into structured JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedModuleCode: {
                type: Type.STRING,
                description: 'Short course or module code if found (e.g. CARD301, MED204).',
              },
              detectedModuleTitle: {
                type: Type.STRING,
                description: 'Course or subject title extracted from the schedule PDF.',
              },
              detectedExamDate: {
                type: Type.STRING,
                description: 'Exam date in YYYY-MM-DD format if mentioned in the PDF.',
              },
              summary: {
                type: Type.STRING,
                description: '1-sentence summary of the extracted schedule.',
              },
              lectures: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    lectureNumber: { type: Type.INTEGER },
                    title: {
                      type: Type.STRING,
                      description: 'Formatted as "Lecture XX: Title"',
                    },
                    estimatedMinutes: { type: Type.INTEGER },
                    difficulty: {
                      type: Type.STRING,
                      description: 'HIGH, MEDIUM, or LOW',
                    },
                    date: {
                      type: Type.STRING,
                      description: 'Optional YYYY-MM-DD date if specified',
                    },
                    startTime: {
                      type: Type.STRING,
                      description: 'Optional 24h HH:mm start time',
                    },
                    endTime: {
                      type: Type.STRING,
                      description: 'Optional 24h HH:mm end time',
                    },
                  },
                  required: ['lectureNumber', 'title', 'estimatedMinutes', 'difficulty'],
                },
              },
              calendarEvents: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    eventType: {
                      type: Type.STRING,
                      description: 'lecture, exam, study_block, or fixed',
                    },
                    date: {
                      type: Type.STRING,
                      description: 'YYYY-MM-DD date',
                    },
                    startTime: {
                      type: Type.STRING,
                      description: '24h HH:mm start time',
                    },
                    endTime: {
                      type: Type.STRING,
                      description: '24h HH:mm end time',
                    },
                    location: { type: Type.STRING },
                  },
                  required: ['title', 'eventType', 'date', 'startTime', 'endTime'],
                },
              },
            },
            required: ['detectedModuleTitle', 'summary', 'lectures', 'calendarEvents'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const lectures = Array.isArray(parsed.lectures) ? parsed.lectures : [];
      const calendarEvents = Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [];

      if (lectures.length === 0 && calendarEvents.length === 0) {
        throw new Error('Empty extraction result');
      }

      return res.json({
        detectedModuleCode: parsed.detectedModuleCode || moduleCode,
        detectedModuleTitle:
          parsed.detectedModuleTitle ||
          (attachment?.fileName
            ? attachment.fileName.replace(/\.pdf$/i, '')
            : 'Imported Schedule'),
        detectedExamDate: parsed.detectedExamDate || undefined,
        summary:
          parsed.summary ||
          `Extracted ${lectures.length} lectures and ${calendarEvents.length} calendar events from ${
            attachment?.fileName || 'schedule'
          }.`,
        lectures,
        calendarEvents,
      });
    } catch (error: any) {
      return sendAiErrorResponse(res, error, 'Schedule PDF AI parsing failed.');
    }
  });

  // AI Personalized RPG Missions Generator
  app.post('/api/ai/rpg-missions', async (req, res) => {
    const context = req.body?.contextSnapshot || {};
    const todayDate = String(context.todayDate || new Date().toISOString().split('T')[0]);
    const openTasksCount = Number(context.openTasksCount || 0);
    const dueRevisionsCount = Number(context.dueRevisionsCount || 0);
    const upcomingExam = context.upcomingExam || null;
    const energyLevel = String(context.energyLevel || 'medium');

    try {
      const response = await generateWithRetryAndFallback({
        preferredModel: 'gemini-4-hydrogen',
        contents: `Generate 3 realistic, motivating RPG missions for a student/professional based on their real Life OS context:
- Today Date: ${todayDate}
- Open Tasks: ${openTasksCount} (Sample: ${JSON.stringify(context.sampleTasks || [])})
- Due Revisions/Flashcards: ${dueRevisionsCount}
- Next Upcoming Exam: ${JSON.stringify(upcomingExam)}
- Current Energy Profile: ${energyLevel}
- Current Streak: ${context.streakDays || 0} days

Rules:
- Respect their energy level and avoid unhealthy overwork.
- Connect each mission to one of these exact metricKey values: "daily_pomodoros", "daily_tasks", "daily_lectures", "daily_flashcards", "daily_workout", or "weekly_study_hours".
- Return JSON array of 3 missions.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                missionType: { type: Type.STRING, description: 'daily or weekly' },
                difficulty: { type: Type.STRING, description: 'Easy, Medium, or Hard' },
                targetValue: { type: Type.INTEGER },
                unit: { type: Type.STRING },
                xpReward: { type: Type.INTEGER },
                coinReward: { type: Type.INTEGER },
                metricKey: {
                  type: Type.STRING,
                  description:
                    'daily_pomodoros, daily_tasks, daily_lectures, daily_flashcards, daily_workout, or weekly_study_hours',
                },
              },
              required: [
                'title',
                'description',
                'missionType',
                'difficulty',
                'targetValue',
                'unit',
                'xpReward',
                'coinReward',
                'metricKey',
              ],
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '[]').trim());
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(502).json({ error: 'Gemini returned an empty mission list.' });
      }
      const validMetricKeys = new Set([
        'daily_pomodoros',
        'daily_tasks',
        'daily_lectures',
        'daily_flashcards',
        'daily_workout',
        'weekly_study_hours',
      ]);
      const missions = parsed.slice(0, 3).map((m: any, idx: number) => ({
        id: `ai_mission_${todayDate}_${Date.now()}_${idx}`,
        title: String(m.title || 'AI Guild Contract').slice(0, 80),
        description: String(m.description || 'Complete verified focus activity.').slice(0, 200),
        missionType: m.missionType === 'weekly' ? 'weekly' : 'daily',
        difficulty: ['Easy', 'Medium', 'Hard', 'Epic'].includes(m.difficulty)
          ? m.difficulty
          : 'Medium',
        targetValue: Math.max(1, Math.min(25, Number(m.targetValue) || 3)),
        currentValue: 0,
        unit: String(m.unit || 'actions').slice(0, 20),
        xpReward: Math.max(25, Math.min(300, Number(m.xpReward) || 75)),
        coinReward: Math.max(10, Math.min(150, Number(m.coinReward) || 30)),
        metricKey: validMetricKeys.has(m.metricKey) ? m.metricKey : 'daily_pomodoros',
        periodKey: todayDate,
        isAiGenerated: true,
      }));
      return res.json({ missions });
    } catch (error: any) {
      return sendAiErrorResponse(res, error, 'RPG missions AI generation failed.');
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Life OS Server running on http://localhost:${PORT}`);
  });
}

startServer();
