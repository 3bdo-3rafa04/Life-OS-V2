import React, { useState, useMemo, useRef } from 'react';
import { useLifeOS } from '../context/LifeOSContext.tsx';
import { TaskItem, CalendarEventItem } from '../types.ts';
import { SmartSchedulerPanel } from './SmartSchedulerPanel.tsx';
import {
  parseTimeToMinutes,
  formatMinutesToTime,
  roundUpToNext5Minutes,
  addDaysToDateStr,
} from '../services/schedulingEngine.ts';
import { parseSchedulePdfClientFallback } from '../services/localFreeAiFallback.ts';
import {
  Plus,
  X,
  Trash2,
  Calendar as CalendarIcon,
  Sparkles,
  Upload,
  FileText,
  ChevronLeft,
  ChevronRight,
  Search,
  MapPin,
  Clock,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  Edit3,
  Copy,
  Shield,
  AlertTriangle,
} from 'lucide-react';

interface CalendarTasksViewProps {
  mode?: 'calendar' | 'tasks';
  subPage?: string;
  onSubPageChange?: (sub: string) => void;
}

type CalendarLayerId =
  | 'study'
  | 'exams'
  | 'workouts'
  | 'prayer'
  | 'fixed'
  | 'tasks';

interface UnifiedCalendarItem {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
  layer: CalendarLayerId;
  eventType: CalendarEventItem['eventType'] | 'task_due';
  isAllDay?: boolean;
  isProtectedAnchor?: boolean;
  isVirtual?: boolean;
  rawEvent?: CalendarEventItem;
  rawTask?: TaskItem;
}

const LAYER_CONFIG: Record<
  CalendarLayerId,
  {
    label: string;
    dotColor: string;
    bgColor: string;
    borderColor: string;
    textColor: string;
    subTextColor: string;
  }
> = {
  study: {
    label: 'Study & Lectures',
    dotColor: '#315C4C',
    bgColor: '#DCE8DC',
    borderColor: '#315C4C',
    textColor: '#1E3C30',
    subTextColor: '#315C4C',
  },
  exams: {
    label: 'Exams & Deadlines',
    dotColor: '#C85A4B',
    bgColor: '#F6DCD8',
    borderColor: '#C85A4B',
    textColor: '#7B291E',
    subTextColor: '#A13A2C',
  },
  workouts: {
    label: 'Workouts & Fitness',
    dotColor: '#2E7D5B',
    bgColor: '#D6EFE3',
    borderColor: '#2E7D5B',
    textColor: '#184934',
    subTextColor: '#256649',
  },
  prayer: {
    label: 'Prayer Anchors (Fajr–Isha)',
    dotColor: '#B57D24',
    bgColor: '#F5E7C6',
    borderColor: '#B57D24',
    textColor: '#66430B',
    subTextColor: '#8B5E15',
  },
  fixed: {
    label: 'Fixed & Routine',
    dotColor: '#5B6760',
    bgColor: '#EAE6DC',
    borderColor: '#5B6760',
    textColor: '#29302C',
    subTextColor: '#525D57',
  },
  tasks: {
    label: 'Tasks & Deadlines',
    dotColor: '#3B6998',
    bgColor: '#DCE8F5',
    borderColor: '#3B6998',
    textColor: '#1E3F61',
    subTextColor: '#2E5882',
  },
};

const DEFAULT_PRAYER_ANCHORS: {
  title: string;
  startTime: string;
  endTime: string;
}[] = [
  { title: 'Fajr Prayer', startTime: '05:10', endTime: '05:35' },
  { title: 'Dhuhr Prayer', startTime: '12:15', endTime: '12:40' },
  { title: 'Asr Prayer', startTime: '15:35', endTime: '16:00' },
  { title: 'Maghrib Prayer', startTime: '18:05', endTime: '18:30' },
  { title: 'Isha Prayer', startTime: '19:30', endTime: '19:55' },
];

function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0);
}

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export const CalendarTasksView: React.FC<CalendarTasksViewProps> = ({
  mode = 'calendar',
  subPage = mode === 'calendar' ? 'week' : 'board',
  onSubPageChange,
}) => {
  const {
    tasks,
    events,
    studyModules,
    workoutSchedules,
    todayDate,
    currentTimeStr,
    createTask,
    updateTaskStatus,
    deleteTask,
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    createStudyModule,
    createStudyItem,
  } = useLifeOS();

  const [calView, setCalView] = useState<'day' | 'week' | 'month' | 'agenda'>(
    subPage === 'day_month' ? 'month' : subPage === 'agenda' ? 'agenda' : 'week'
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [miniCalMonthDate, setMiniCalMonthDate] = useState<Date>(() =>
    parseIsoDate(todayDate)
  );
  const [showLeftDrawer, setShowLeftDrawer] = useState<boolean>(true);
  const [showFull24Hours, setShowFull24Hours] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [enabledLayers, setEnabledLayers] = useState<Record<CalendarLayerId, boolean>>({
    study: true,
    exams: true,
    workouts: true,
    prayer: true,
    fixed: true,
    tasks: true,
  });

  const [taskCategoryFilter, setTaskCategoryFilter] = useState<
    'all' | 'study' | 'work' | 'personal' | 'health' | 'finance'
  >('all');

  const [showSmartScheduler, setShowSmartScheduler] = useState(false);
  const [showNewEventModal, setShowNewEventModal] = useState(false);
  const [showImportScheduleModal, setShowImportScheduleModal] = useState(false);
  const [selectedTaskDetail, setSelectedTaskDetail] = useState<TaskItem | null>(null);
  const [showNewTaskModal, setShowNewTaskModal] = useState(false);

  // Selected Calendar Event for Google Calendar Detail & Edit Modal
  const [selectedCalItem, setSelectedCalItem] = useState<UnifiedCalendarItem | null>(
    null
  );
  const [isEditingEvent, setIsEditingEvent] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editType, setEditType] = useState<CalendarEventItem['eventType']>('study_block');
  const [editLocation, setEditLocation] = useState('');
  const [editProtected, setEditProtected] = useState(false);

  // Calendar Schedule PDF Import state
  const calSchedulePdfInputRef = useRef<HTMLInputElement | null>(null);
  const [calPdfParsing, setCalPdfParsing] = useState(false);
  const [calPdfImporting, setCalPdfImporting] = useState(false);
  const [calPdfFileName, setCalPdfFileName] = useState<string | null>(null);
  const [calPdfSummary, setCalPdfSummary] = useState<string | null>(null);
  const [calParsedEvents, setCalParsedEvents] = useState<
    {
      title: string;
      eventType: 'lecture' | 'exam' | 'study_block' | 'fixed';
      date: string;
      startTime: string;
      endTime: string;
      location?: string;
    }[]
  >([]);
  const [calParsedLectures, setCalParsedLectures] = useState<
    {
      lectureNumber: number;
      title: string;
      estimatedMinutes: number;
      difficulty: 'HIGH' | 'MEDIUM' | 'LOW';
    }[]
  >([]);

  // New Event Form State
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayDate);
  const [evStartTime, setEvStartTime] = useState('09:00');
  const [evEndTime, setEvEndTime] = useState('10:00');
  const [evType, setEvType] = useState<CalendarEventItem['eventType']>('study_block');
  const [evLocation, setEvLocation] = useState('');
  const [evProtected, setEvProtected] = useState(false);

  // New Task Form State
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<TaskItem['category']>('study');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskItem['priority']>('high');
  const [newTaskMinutes, setNewTaskMinutes] = useState(45);
  const [newTaskDue, setNewTaskDue] = useState(todayDate);

  const openQuickCreateAtSlot = (dateStr: string, startHour: number) => {
    const startH = Math.max(0, Math.min(23, startHour));
    const endH = Math.min(23, startH + 1);
    setEvDate(dateStr);
    setEvStartTime(`${String(startH).padStart(2, '0')}:00`);
    setEvEndTime(
      startH === 23 ? '23:55' : `${String(endH).padStart(2, '0')}:00`
    );
    setEvTitle('');
    setEvLocation('');
    setEvType('study_block');
    setEvProtected(false);
    setShowNewEventModal(true);
  };

  const openEventDetailModal = (item: UnifiedCalendarItem) => {
    setSelectedCalItem(item);
    setIsEditingEvent(false);
    if (item.rawEvent) {
      setEditTitle(item.rawEvent.title);
      setEditDate(item.rawEvent.date);
      setEditStartTime(item.rawEvent.startTime);
      setEditEndTime(item.rawEvent.endTime);
      setEditType(item.rawEvent.eventType);
      setEditLocation(item.rawEvent.location || '');
      setEditProtected(Boolean(item.rawEvent.isProtectedAnchor));
    }
  };

  const handleSaveEditedEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCalItem?.rawEvent || !editTitle.trim()) return;
    await updateCalendarEvent(selectedCalItem.rawEvent.id, {
      title: editTitle.trim(),
      date: editDate,
      startTime: editStartTime,
      endTime: editEndTime,
      eventType: editType,
      location: editLocation.trim() || undefined,
      isProtectedAnchor: editProtected,
    });
    setSelectedCalItem(null);
    setIsEditingEvent(false);
  };

  const handleDuplicateEvent = async (item: UnifiedCalendarItem) => {
    await createCalendarEvent({
      title: `${item.title} (Copy)`,
      eventType:
        item.eventType === 'task_due' ? 'study_block' : item.eventType,
      date: item.date,
      startTime: item.startTime,
      endTime: item.endTime,
      location: item.location,
      isProtectedAnchor: Boolean(item.isProtectedAnchor),
    });
    setSelectedCalItem(null);
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    await createCalendarEvent({
      title: evTitle.trim(),
      eventType: evType,
      date: evDate,
      startTime: evStartTime || '09:00',
      endTime: evEndTime || '10:00',
      location: evLocation.trim() || undefined,
      isProtectedAnchor: evProtected,
    });
    setEvTitle('');
    setEvLocation('');
    setShowNewEventModal(false);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await createTask({
      title: newTaskTitle.trim(),
      priority: newTaskPriority,
      status: 'todo',
      category: newTaskCategory,
      estimatedMinutes: newTaskMinutes,
      dueDate: newTaskDue || todayDate,
    });
    setNewTaskTitle('');
    setShowNewTaskModal(false);
  };

  const handleCalSchedulePdfSelect = async (file: File) => {
    setCalPdfParsing(true);
    setCalPdfFileName(file.name);
    setCalPdfSummary(`Extracting timetable & schedule from "${file.name}"...`);

    try {
      const isText = /\.(txt|md|csv|ics)$/i.test(file.name);
      const attachmentPayload = await new Promise<{
        fileName: string;
        mimeType: string;
        base64Data?: string;
        textContent?: string;
      }>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Failed to read PDF file'));
        if (isText) {
          reader.onload = () =>
            resolve({
              fileName: file.name,
              mimeType: file.type || 'text/plain',
              textContent: String(reader.result || ''),
            });
          reader.readAsText(file);
        } else {
          reader.onload = () => {
            const str = String(reader.result || '');
            const idx = str.indexOf(',');
            resolve({
              fileName: file.name,
              mimeType: file.type || 'application/pdf',
              base64Data: idx >= 0 ? str.slice(idx + 1) : str,
            });
          };
          reader.readAsDataURL(file);
        }
      });

      let data: any;
      try {
        const res = await fetch('/api/ai/parse-schedule-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            attachment: attachmentPayload,
            moduleCode: studyModules[0]?.code || 'MOD101',
            todayDate,
          }),
        });
        if (!res.ok) throw new Error('Fallback to local PDF parser');
        data = await res.json();
      } catch {
        data = parseSchedulePdfClientFallback({
          attachment: attachmentPayload,
          moduleCode: studyModules[0]?.code || 'MOD101',
          todayDate,
        });
      }

      setCalParsedEvents(Array.isArray(data.calendarEvents) ? data.calendarEvents : []);
      setCalParsedLectures(Array.isArray(data.lectures) ? data.lectures : []);
      setCalPdfSummary(
        data.summary ||
          `Extracted ${(data.calendarEvents || []).length} calendar events and ${
            (data.lectures || []).length
          } lectures.`
      );
    } catch (err) {
      setCalPdfSummary(
        err instanceof Error ? `Error: ${err.message}` : 'Failed to parse schedule PDF.'
      );
    } finally {
      setCalPdfParsing(false);
    }
  };

  const handleConfirmCalPdfImport = async () => {
    setCalPdfImporting(true);
    try {
      for (const ev of calParsedEvents) {
        await createCalendarEvent({
          title: ev.title.slice(0, 140),
          eventType: ev.eventType || 'lecture',
          date: ev.date || todayDate,
          startTime: ev.startTime || '09:00',
          endTime: ev.endTime || '10:00',
          location: ev.location || 'University / Study Desk',
          isProtectedAnchor: ev.eventType === 'exam' || ev.eventType === 'fixed',
        });
      }

      if (calParsedLectures.length > 0) {
        let modId = studyModules[0]?.id || '';
        const modCode = studyModules[0]?.code || 'IMP101';
        if (!modId) {
          modId = await createStudyModule({
            code: modCode,
            title: calPdfFileName ? calPdfFileName.replace(/\.pdf$/i, '') : 'Imported Schedule',
            term: 'Current Term',
            examDate: todayDate,
            totalLectures: calParsedLectures.length,
            completedLectures: 0,
          });
        }
        for (const lec of calParsedLectures) {
          await createStudyItem({
            moduleId: modId,
            moduleCode: modCode,
            title: lec.title.slice(0, 180),
            itemType: 'lecture',
            status: 'unstudied',
            importance:
              lec.difficulty === 'LOW'
                ? 'low'
                : lec.difficulty === 'MEDIUM'
                ? 'medium'
                : 'high',
            estimatedMinutes: lec.estimatedMinutes || 45,
            confidenceRating: 3,
            repetitionCount: 0,
            nextReviewDate: todayDate,
          });
        }
      }

      setShowImportScheduleModal(false);
      setCalParsedEvents([]);
      setCalParsedLectures([]);
      setCalPdfFileName(null);
      setCalPdfSummary(null);
    } finally {
      setCalPdfImporting(false);
    }
  };

  const handleScheduleTaskToCalendar = async (task: TaskItem) => {
    let targetDate =
      selectedDate >= todayDate
        ? selectedDate
        : task.dueDate && task.dueDate >= todayDate
        ? task.dueDate
        : todayDate;
    const nowMin = parseTimeToMinutes(currentTimeStr || '13:00');
    const duration = Math.max(25, Math.min(120, task.estimatedMinutes || 45));
    let startMin = task.scheduledStart
      ? parseTimeToMinutes(task.scheduledStart)
      : roundUpToNext5Minutes(nowMin + 15);

    if (targetDate === todayDate && startMin < nowMin + 5) {
      startMin = roundUpToNext5Minutes(nowMin + 15);
    }

    const dayEvents = events
      .filter((e) => e.date === targetDate)
      .map((e) => ({
        s: parseTimeToMinutes(e.startTime),
        e: parseTimeToMinutes(e.endTime) + 10,
      }))
      .sort((a, b) => a.s - b.s);

    for (const b of dayEvents) {
      if (startMin < b.e && startMin + duration > b.s) {
        startMin = roundUpToNext5Minutes(b.e);
      }
    }

    if (startMin + duration > 23 * 60) {
      targetDate = addDaysToDateStr(targetDate, 1);
      startMin = 9 * 60;
    }

    await createCalendarEvent({
      title: task.title,
      eventType: task.category === 'study' ? 'study_block' : 'fixed',
      date: targetDate,
      startTime: formatMinutesToTime(startMin),
      endTime: formatMinutesToTime(startMin + duration),
      isProtectedAnchor: false,
      linkedRecordId: task.id,
    });
  };

  const filteredTasks = tasks.filter((t) =>
    taskCategoryFilter === 'all' ? true : t.category === taskCategoryFilter
  );

  const todoTasks = filteredTasks.filter((t) => t.status === 'todo');
  const inProgressTasks = filteredTasks.filter((t) => t.status === 'in_progress');
  const blockedTasks = filteredTasks.filter((t) => t.status === 'blocked');
  const completedTasks = filteredTasks.filter((t) => t.status === 'completed');

  const dueTodayCount = tasks.filter(
    (t) => t.status !== 'completed' && t.dueDate === todayDate
  ).length;
  const overdueCount = tasks.filter(
    (t) => t.status !== 'completed' && t.dueDate < todayDate
  ).length;

  // Navigation helpers (Today / Prev / Next)
  const handleNavigateDate = (direction: -1 | 1) => {
    const base = parseIsoDate(selectedDate);
    if (calView === 'day') {
      base.setDate(base.getDate() + direction);
    } else if (calView === 'week') {
      base.setDate(base.getDate() + direction * 7);
    } else if (calView === 'month') {
      base.setMonth(base.getMonth() + direction);
    } else {
      base.setDate(base.getDate() + direction * 7);
    }
    const nextIso = toIsoDate(base);
    setSelectedDate(nextIso);
    setMiniCalMonthDate(new Date(base.getFullYear(), base.getMonth(), 1, 12, 0, 0));
  };

  const handleGoToToday = () => {
    setSelectedDate(todayDate);
    setMiniCalMonthDate(parseIsoDate(todayDate));
  };

  // Compute 7-day Week starting Sunday of the selectedDate's week (standard Google Calendar week)
  const weekDays = useMemo(() => {
    const d = parseIsoDate(selectedDate);
    const dayOfWeek = d.getDay(); // 0 = Sun ... 6 = Sat
    const sunday = new Date(d);
    sunday.setDate(d.getDate() - dayOfWeek);

    const shortDayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    const result: {
      date: string;
      dayName: string;
      dayNumber: number;
      monthShort: string;
      isToday: boolean;
      isSelected: boolean;
    }[] = [];

    for (let i = 0; i < 7; i++) {
      const cur = new Date(sunday);
      cur.setDate(sunday.getDate() + i);
      const iso = toIsoDate(cur);
      result.push({
        date: iso,
        dayName: shortDayNames[cur.getDay()],
        dayNumber: cur.getDate(),
        monthShort: cur.toLocaleDateString('en-US', { month: 'short' }),
        isToday: iso === todayDate,
        isSelected: iso === selectedDate,
      });
    }
    return result;
  }, [selectedDate, todayDate]);

  // Compute 42-day (6 weeks x 7 cols) Month Grid for Month View
  const monthGridDays = useMemo(() => {
    const d = parseIsoDate(selectedDate);
    const firstOfMonth = new Date(d.getFullYear(), d.getMonth(), 1, 12, 0, 0);
    const startOffset = firstOfMonth.getDay();
    const startDate = new Date(firstOfMonth);
    startDate.setDate(firstOfMonth.getDate() - startOffset);

    const cells: {
      date: string;
      dayNumber: number;
      inCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
      monthShort: string;
    }[] = [];

    for (let i = 0; i < 42; i++) {
      const cur = new Date(startDate);
      cur.setDate(startDate.getDate() + i);
      const iso = toIsoDate(cur);
      cells.push({
        date: iso,
        dayNumber: cur.getDate(),
        inCurrentMonth: cur.getMonth() === d.getMonth(),
        isToday: iso === todayDate,
        isSelected: iso === selectedDate,
        monthShort: cur.toLocaleDateString('en-US', { month: 'short' }),
      });
    }
    return cells;
  }, [selectedDate, todayDate]);

  // Compute Mini Calendar Month Grid (Left Sidebar)
  const miniMonthCells = useMemo(() => {
    const firstOfMonth = new Date(
      miniCalMonthDate.getFullYear(),
      miniCalMonthDate.getMonth(),
      1,
      12,
      0,
      0
    );
    const startOffset = firstOfMonth.getDay();
    const startDate = new Date(firstOfMonth);
    startDate.setDate(firstOfMonth.getDate() - startOffset);

    const cells: {
      date: string;
      dayNumber: number;
      inCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
    }[] = [];

    for (let i = 0; i < 42; i++) {
      const cur = new Date(startDate);
      cur.setDate(startDate.getDate() + i);
      const iso = toIsoDate(cur);
      cells.push({
        date: iso,
        dayNumber: cur.getDate(),
        inCurrentMonth: cur.getMonth() === miniCalMonthDate.getMonth(),
        isToday: iso === todayDate,
        isSelected: iso === selectedDate,
      });
    }
    return cells;
  }, [miniCalMonthDate, todayDate, selectedDate]);

  // Dynamic Google Calendar Header Title (e.g. "November 2026" or "Nov 15 – 21, 2026")
  const headerRangeTitle = useMemo(() => {
    const d = parseIsoDate(selectedDate);
    if (calView === 'day') {
      return d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (calView === 'week' && weekDays.length === 7) {
      const first = parseIsoDate(weekDays[0].date);
      const last = parseIsoDate(weekDays[6].date);
      if (first.getMonth() === last.getMonth()) {
        return first.toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        });
      }
      return `${first.toLocaleDateString('en-US', {
        month: 'short',
      })} – ${last.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      })}`;
    }
    return d.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [selectedDate, calView, weekDays]);

  // Build Unified Calendar Items across real events + study exam dates + scheduled workouts + due tasks + prayer anchors
  const unifiedItems = useMemo(() => {
    const list: UnifiedCalendarItem[] = [];

    // 1. Real Calendar Events
    for (const ev of events) {
      let layer: CalendarLayerId = 'fixed';
      if (ev.eventType === 'study_block' || ev.eventType === 'lecture') {
        layer = 'study';
      } else if (ev.eventType === 'exam') {
        layer = 'exams';
      } else if (ev.eventType === 'workout') {
        layer = 'workouts';
      } else if (ev.eventType === 'prayer') {
        layer = 'prayer';
      } else {
        layer = 'fixed';
      }

      list.push({
        id: ev.id,
        title: ev.title,
        date: ev.date,
        startTime: ev.startTime || '09:00',
        endTime: ev.endTime || '10:00',
        location: ev.location,
        layer,
        eventType: ev.eventType,
        isProtectedAnchor: ev.isProtectedAnchor,
        rawEvent: ev,
      });
    }

    // 2. Study Module Exam Dates (All-day exam banners)
    for (const mod of studyModules) {
      if (mod.examDate) {
        const alreadyInEvents = events.some(
          (e) =>
            e.date === mod.examDate &&
            e.eventType === 'exam' &&
            e.title.toLowerCase().includes(mod.code.toLowerCase())
        );
        if (!alreadyInEvents) {
          list.push({
            id: `exam-mod-${mod.id}`,
            title: `EXAM: ${mod.code} — ${mod.title}`,
            date: mod.examDate,
            startTime: '09:00',
            endTime: '11:00',
            location: 'Examination Hall',
            layer: 'exams',
            eventType: 'exam',
            isAllDay: true,
            isProtectedAnchor: true,
            isVirtual: true,
          });
        }
      }
    }

    // 3. Scheduled Workouts from Health Hub
    for (const ws of workoutSchedules) {
      if (ws.date && ws.status !== 'rest_day') {
        const alreadyInEvents = events.some(
          (e) =>
            e.date === ws.date &&
            e.eventType === 'workout' &&
            e.title.toLowerCase().includes(ws.templateName.toLowerCase())
        );
        if (!alreadyInEvents) {
          const sTime = ws.startTime || '17:30';
          const sMin = parseTimeToMinutes(sTime);
          const eTime =
            ws.endTime ||
            formatMinutesToTime(
              Math.min(23 * 60 + 55, sMin + (ws.plannedDurationMinutes || 60))
            );
          list.push({
            id: `ws-${ws.id}`,
            title: `Workout: ${ws.templateName}`,
            date: ws.date,
            startTime: sTime,
            endTime: eTime,
            location: ws.targetMuscleGroups?.join(', ') || 'Gym',
            layer: 'workouts',
            eventType: 'workout',
            isVirtual: true,
          });
        }
      }
    }

    // 4. Tasks with due dates or scheduledStart
    for (const t of tasks) {
      if (t.status === 'completed' || !t.dueDate) continue;
      const alreadyLinked = events.some((e) => e.linkedRecordId === t.id);
      if (alreadyLinked) continue;

      if (t.scheduledStart) {
        const sMin = parseTimeToMinutes(t.scheduledStart);
        const eTime = formatMinutesToTime(
          Math.min(23 * 60 + 55, sMin + (t.estimatedMinutes || 45))
        );
        list.push({
          id: `task-timed-${t.id}`,
          title: `Task: ${t.title}`,
          date: t.dueDate,
          startTime: t.scheduledStart,
          endTime: eTime,
          layer: 'tasks',
          eventType: 'task_due',
          isVirtual: true,
          rawTask: t,
        });
      } else {
        list.push({
          id: `task-due-${t.id}`,
          title: `Due: ${t.title}`,
          date: t.dueDate,
          startTime: '08:00',
          endTime: '08:45',
          layer: 'tasks',
          eventType: 'task_due',
          isAllDay: true,
          isVirtual: true,
          rawTask: t,
        });
      }
    }

    // 5. Daily Prayer Anchors across visible dates if Prayer layer is enabled
    const visibleDates = new Set<string>();
    visibleDates.add(selectedDate);
    visibleDates.add(todayDate);
    weekDays.forEach((w) => visibleDates.add(w.date));

    visibleDates.forEach((dStr) => {
      for (const anchor of DEFAULT_PRAYER_ANCHORS) {
        const hasSavedPrayer = events.some(
          (e) =>
            e.date === dStr &&
            e.eventType === 'prayer' &&
            e.title.toLowerCase().includes(anchor.title.split(' ')[0].toLowerCase())
        );
        if (!hasSavedPrayer) {
          list.push({
            id: `prayer-${dStr}-${anchor.startTime}`,
            title: anchor.title,
            date: dStr,
            startTime: anchor.startTime,
            endTime: anchor.endTime,
            location: 'Protected Prayer Anchor',
            layer: 'prayer',
            eventType: 'prayer',
            isProtectedAnchor: true,
            isVirtual: true,
          });
        }
      }
    });

    // Filter by enabled layers & search query
    const q = searchQuery.trim().toLowerCase();
    return list.filter((item) => {
      if (!enabledLayers[item.layer]) return false;
      if (q && !item.title.toLowerCase().includes(q) && !(item.location || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [
    events,
    studyModules,
    workoutSchedules,
    tasks,
    selectedDate,
    todayDate,
    weekDays,
    enabledLayers,
    searchQuery,
  ]);

  // Real overlap/conflict check across saved timed events
  const conflicts = useMemo(() => {
    const found: { a: CalendarEventItem; b: CalendarEventItem }[] = [];
    for (let i = 0; i < events.length; i++) {
      for (let j = i + 1; j < events.length; j++) {
        const a = events[i];
        const b = events[j];
        if (a.date === b.date && a.startTime < b.endTime && b.startTime < a.endTime) {
          found.push({ a, b });
        }
      }
    }
    return found;
  }, [events]);

  // Hours to render in Week & Day time-grid
  const startHour = showFull24Hours ? 0 : 5;
  const endHour = 23;
  const visibleHours = useMemo(() => {
    const arr: number[] = [];
    for (let h = startHour; h <= endHour; h++) arr.push(h);
    return arr;
  }, [startHour, endHour]);

  const HOUR_HEIGHT_PX = 60; // 1px per minute

  // Compute positioned blocks for a given date column with overlap columns
  const getPositionedDayEvents = (dateStr: string) => {
    const timed = unifiedItems
      .filter((it) => it.date === dateStr && !it.isAllDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const positioned: {
      item: UnifiedCalendarItem;
      topPx: number;
      heightPx: number;
      colIndex: number;
      totalCols: number;
    }[] = [];

    // Group overlapping events into clusters for side-by-side Google Calendar columns
    let cluster: {
      item: UnifiedCalendarItem;
      startMin: number;
      endMin: number;
      colIndex: number;
    }[] = [];
    let clusterMaxEnd = -1;

    const flushCluster = () => {
      if (cluster.length === 0) return;
      const maxCols = Math.max(...cluster.map((c) => c.colIndex)) + 1;
      for (const c of cluster) {
        const offsetMin = Math.max(0, c.startMin - startHour * 60);
        const durationMin = Math.max(24, c.endMin - c.startMin);
        positioned.push({
          item: c.item,
          topPx: offsetMin,
          heightPx: durationMin,
          colIndex: c.colIndex,
          totalCols: maxCols,
        });
      }
      cluster = [];
      clusterMaxEnd = -1;
    };

    for (const it of timed) {
      const sMin = parseTimeToMinutes(it.startTime);
      const rawEnd = parseTimeToMinutes(it.endTime);
      const eMin = rawEnd > sMin ? rawEnd : sMin + 30;

      if (eMin < startHour * 60) continue;

      if (cluster.length > 0 && sMin >= clusterMaxEnd) {
        flushCluster();
      }

      // Find first available column in current cluster
      const usedCols = new Set<number>();
      for (const existing of cluster) {
        if (sMin < existing.endMin && eMin > existing.startMin) {
          usedCols.add(existing.colIndex);
        }
      }
      let colIndex = 0;
      while (usedCols.has(colIndex)) colIndex++;

      cluster.push({ item: it, startMin: sMin, endMin: eMin, colIndex });
      clusterMaxEnd = Math.max(clusterMaxEnd, eMin);
    }
    flushCluster();

    return positioned;
  };

  // Current time red line position in px
  const currentTimeTopPx = useMemo(() => {
    const nowMin = parseTimeToMinutes(currentTimeStr || '12:00');
    if (nowMin < startHour * 60) return null;
    return nowMin - startHour * 60;
  }, [currentTimeStr, startHour]);

  // TASKS SECTION (Planner & Tasks module)
  if (mode === 'tasks') {
    return (
      <div className="space-y-5">
        {/* Tasks Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#E8EDE8]">Tasks</h1>
            <p className="text-xs text-[#9AA79E] mt-1">
              {tasks.filter((t) => t.status !== 'completed').length} open · {dueTodayCount} due
              today · {overdueCount} overdue
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-xl bg-[#222C27] border border-[#BDD3C1]/15 text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'study', label: 'Study' },
                  { id: 'work', label: 'Work' },
                  { id: 'personal', label: 'Personal' },
                  { id: 'health', label: 'Health' },
                  { id: 'finance', label: 'Finance' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setTaskCategoryFilter(cat.id)}
                  className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                    taskCategoryFilter === cat.id
                      ? 'bg-[#9BB9A2] text-[#171E1B] font-semibold'
                      : 'text-[#9AA79E] hover:text-[#E8EDE8]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowNewTaskModal(true)}
              className="px-4 py-2 rounded-xl bg-[#9BB9A2] hover:bg-[#a9c5b0] text-[#171E1B] text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" /> New task
            </button>
          </div>
        </div>

        {/* 4-Column Kanban Board */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* To do */}
          <div className="sage-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8EDE8]">To do</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#2C3932] text-[#9AA79E]">
                {todoTasks.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {todoTasks.length > 0 ? (
                todoTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTaskDetail(t)}
                    className="p-3.5 rounded-xl bg-[#2C3932]/85 border border-[#BDD3C1]/12 hover:border-[#9BB9A2]/40 cursor-pointer transition-all"
                  >
                    <div className="flex items-center justify-between text-[10px] mb-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#9BB9A2]/20 text-[#9BB9A2] font-semibold uppercase">
                        {t.category}
                      </span>
                      <span className="text-[#9AA79E] capitalize">
                        {t.priority} · {t.estimatedMinutes}m
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#E8EDE8]">{t.title}</p>
                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-[#BDD3C1]/10 text-[11px] text-[#65756B]">
                      <span>Due {t.dueDate}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateTaskStatus(t, 'in_progress');
                        }}
                        className="text-[#9BB9A2] hover:underline"
                      >
                        Start →
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#65756B] py-4 text-center">No tasks in To do</p>
              )}
            </div>
          </div>

          {/* In progress */}
          <div className="sage-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8EDE8]">In progress</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#2C3932] text-[#9AA79E]">
                {inProgressTasks.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {inProgressTasks.length > 0 ? (
                inProgressTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTaskDetail(t)}
                    className="p-3.5 rounded-xl bg-[#2C3932]/85 border border-[#9BB9A2]/35 cursor-pointer transition-all"
                  >
                    <div className="flex items-center justify-between text-[10px] mb-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#9BB9A2]/25 text-[#9BB9A2] font-semibold uppercase">
                        {t.category}
                      </span>
                      <span className="text-[#9BB9A2] font-medium">
                        Active · {t.estimatedMinutes}m
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#E8EDE8]">{t.title}</p>
                    <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-[#BDD3C1]/10">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateTaskStatus(t, 'blocked', 'Waiting on dependency');
                        }}
                        className="text-[11px] text-[#D8B26E] hover:underline"
                      >
                        Mark blocked
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateTaskStatus(t, 'completed');
                        }}
                        className="text-[11px] text-[#9BB9A2] font-semibold hover:underline"
                      >
                        Complete ✓
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#65756B] py-4 text-center">Nothing in progress</p>
              )}
            </div>
          </div>

          {/* Blocked */}
          <div className="sage-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8EDE8]">Blocked</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#2C3932] text-[#D8B26E]">
                {blockedTasks.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {blockedTasks.length > 0 ? (
                blockedTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTaskDetail(t)}
                    className="p-3.5 rounded-xl bg-[#2C3932]/85 border border-[#D8B26E]/35 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[10px] mb-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#D8B26E]/20 text-[#D8B26E] font-semibold uppercase">
                        Blocked
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateTaskStatus(t, 'todo');
                        }}
                        className="text-[#9BB9A2] hover:underline"
                      >
                        Unblock
                      </button>
                    </div>
                    <p className="text-xs font-semibold text-[#E8EDE8]">{t.title}</p>
                    {t.statusReason && (
                      <p className="text-[11px] text-[#9AA79E] mt-1">{t.statusReason}</p>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#65756B] py-4 text-center">No blocked tasks</p>
              )}
            </div>
          </div>

          {/* Done */}
          <div className="sage-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8EDE8]">Done</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#2C3932] text-[#9BB9A2]">
                {completedTasks.length}
              </span>
            </div>

            <div className="space-y-2">
              {completedTasks.length > 0 ? (
                completedTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTaskDetail(t)}
                    className="p-3 rounded-xl bg-[#1C2520] border border-[#BDD3C1]/10 text-xs text-[#65756B] line-through cursor-pointer"
                  >
                    {t.title}
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#65756B] py-4 text-center">No completed tasks yet</p>
              )}
            </div>
          </div>
        </div>

        {/* All tasks — list view */}
        <div className="sage-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#E8EDE8]">All tasks — list view</h2>
            <span className="text-xs text-[#65756B]">{filteredTasks.length} items</span>
          </div>

          {filteredTasks.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#BDD3C1]/10 text-[10px] uppercase tracking-wider text-[#65756B]">
                    <th className="py-2.5 px-3">Task</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Priority</th>
                    <th className="py-2.5 px-3">Due</th>
                    <th className="py-2.5 px-3">Est.</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#BDD3C1]/8">
                  {filteredTasks.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedTaskDetail(t)}
                      className="hover:bg-[#2C3932]/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-3 font-medium text-[#E8EDE8]">{t.title}</td>
                      <td className="py-3 px-3 text-[#9AA79E] capitalize">{t.category}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                            t.priority === 'high' || t.priority === 'critical'
                              ? 'bg-[#D8B26E]/20 text-[#D8B26E]'
                              : 'bg-[#2C3932] text-[#9AA79E]'
                          }`}
                        >
                          {t.priority}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#9AA79E]">{t.dueDate}</td>
                      <td className="py-3 px-3 text-[#9AA79E] font-mono">
                        {t.estimatedMinutes}m
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-[#9BB9A2] capitalize">
                          {t.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteTask(t.id);
                          }}
                          className="text-[#65756B] hover:text-[#D97A6C]"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-[#9AA79E]">Your task list is empty.</p>
              <button
                onClick={() => setShowNewTaskModal(true)}
                className="px-4 py-2 rounded-xl bg-[#9BB9A2] text-[#171E1B] text-xs font-semibold"
              >
                + Create your first task
              </button>
            </div>
          )}
        </div>

        {/* New Task Modal */}
        {showNewTaskModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={handleCreateTask}
              className="w-full max-w-md rounded-2xl bg-[#222C27] border border-[#BDD3C1]/25 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#E8EDE8]">New Task</h3>
                <button
                  type="button"
                  onClick={() => setShowNewTaskModal(false)}
                  className="text-[#9AA79E] hover:text-[#E8EDE8]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs text-[#9AA79E] mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Enter task title..."
                  className="w-full sage-input px-3.5 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9AA79E] mb-1">Category</label>
                  <select
                    value={newTaskCategory}
                    onChange={(e) =>
                      setNewTaskCategory(e.target.value as TaskItem['category'])
                    }
                    className="w-full sage-input px-2.5 py-2 text-xs"
                  >
                    <option value="study">Study</option>
                    <option value="work">Work</option>
                    <option value="health">Health</option>
                    <option value="personal">Personal</option>
                    <option value="finance">Finance</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#9AA79E] mb-1">Priority</label>
                  <select
                    value={newTaskPriority}
                    onChange={(e) =>
                      setNewTaskPriority(e.target.value as TaskItem['priority'])
                    }
                    className="w-full sage-input px-2.5 py-2 text-xs"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9AA79E] mb-1">Due date</label>
                  <input
                    type="date"
                    value={newTaskDue}
                    onChange={(e) => setNewTaskDue(e.target.value)}
                    className="w-full sage-input px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9AA79E] mb-1">Est. (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={newTaskMinutes}
                    onChange={(e) => setNewTaskMinutes(Number(e.target.value))}
                    className="w-full sage-input px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewTaskModal(false)}
                  className="px-4 py-2 rounded-xl bg-[#2C3932] text-xs text-[#9AA79E]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#9BB9A2] text-[#171E1B] text-xs font-semibold"
                >
                  Save task
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // GOOGLE CALENDAR STANDALONE EXPERIENCE
  // ============================================================================
  return (
    <div className="space-y-3">
      {/* GOOGLE CALENDAR TOP NAVIGATION BAR */}
      <div className="rounded-2xl bg-[#FAF8F3] border border-[#D8D3C6] px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        {/* Left: Drawer toggle, Brand, Today, Prev/Next, Dynamic Month/Range Title */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setShowLeftDrawer((p) => !p)}
            className="p-2 rounded-xl hover:bg-[#ECE8DF] text-[#4E5A53] transition-colors"
            title={showLeftDrawer ? 'Hide side panel' : 'Show side panel'}
          >
            {showLeftDrawer ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="flex items-center gap-2 pr-2">
            <div className="w-8 h-8 rounded-xl bg-[#315C4C] text-[#FAF8F3] flex flex-col items-center justify-center shadow-xs">
              <span className="text-[8px] font-bold uppercase tracking-wider leading-none opacity-80">
                {parseIsoDate(todayDate).toLocaleDateString('en-US', { month: 'short' })}
              </span>
              <span className="text-xs font-bold leading-tight">
                {parseIsoDate(todayDate).getDate()}
              </span>
            </div>
            <span className="text-base font-bold text-[#1F2723] tracking-tight hidden sm:inline">
              Calendar
            </span>
          </div>

          <button
            onClick={handleGoToToday}
            className="px-3.5 py-1.5 rounded-lg border border-[#CFCAC0] bg-[#FAF8F3] hover:bg-[#EFECE3] text-xs font-semibold text-[#1F2723] transition-colors"
          >
            Today
          </button>

          <div className="flex items-center gap-0.5">
            <button
              onClick={() => handleNavigateDate(-1)}
              className="p-1.5 rounded-full hover:bg-[#ECE8DF] text-[#4E5A53] transition-colors"
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleNavigateDate(1)}
              className="p-1.5 rounded-full hover:bg-[#ECE8DF] text-[#4E5A53] transition-colors"
              title="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h1 className="text-base sm:text-lg font-bold text-[#1F2723] tracking-tight ml-1">
            {headerRangeTitle}
          </h1>

          {conflicts.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F6DCD8] text-[#A13A2C] border border-[#C85A4B]/30">
              <AlertTriangle className="w-3 h-3" /> {conflicts.length} conflict
              {conflicts.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* Right: Search, Hours toggle, AI Scheduler, PDF Import, Google Calendar View Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#75827A] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-[#EFECE3] border border-[#D8D3C6] text-xs text-[#1F2723] placeholder-[#75827A] focus:outline-none focus:border-[#315C4C] w-36 sm:w-44"
            />
          </div>

          {(calView === 'week' || calView === 'day') && (
            <button
              onClick={() => setShowFull24Hours((p) => !p)}
              className="px-2.5 py-1.5 rounded-xl border border-[#D8D3C6] bg-[#EFECE3]/60 hover:bg-[#EFECE3] text-[11px] font-medium text-[#4E5A53] transition-colors"
              title="Toggle between 05:00–23:00 and full 24h grid"
            >
              {showFull24Hours ? '24h Grid' : '05:00–23:00'}
            </button>
          )}

          <button
            onClick={() => setShowSmartScheduler((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              showSmartScheduler
                ? 'bg-[#315C4C] border-[#315C4C] text-[#FAF8F3]'
                : 'bg-[#EFECE3] border-[#D8D3C6] text-[#2B3530] hover:bg-[#E4E0D5]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden md:inline">AI Scheduler</span>
          </button>

          <button
            onClick={() => setShowImportScheduleModal(true)}
            className="px-3 py-1.5 rounded-xl bg-[#EFECE3] hover:bg-[#E4E0D5] border border-[#D8D3C6] text-[#2B3530] text-xs font-semibold flex items-center gap-1.5 transition-colors"
            title="Import University Timetable / Schedule PDF"
          >
            <Upload className="w-3.5 h-3.5 text-[#315C4C]" />
            <span className="hidden xl:inline">Import PDF</span>
          </button>

          {/* Google Calendar Segmented View Switcher: Day | Week | Month | Schedule */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-[#EFECE3] border border-[#D8D3C6] text-xs">
            {(
              [
                { id: 'day', label: 'Day' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
                { id: 'agenda', label: 'Schedule' },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  setCalView(v.id);
                  if (onSubPageChange) {
                    onSubPageChange(
                      v.id === 'week' ? 'week' : v.id === 'agenda' ? 'agenda' : 'day_month'
                    );
                  }
                }}
                className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                  calView === v.id
                    ? 'bg-[#315C4C] text-[#FAF8F3] shadow-xs'
                    : 'text-[#4E5A53] hover:text-[#1F2723]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible Smart AI Scheduler Drawer */}
      {showSmartScheduler && (
        <SmartSchedulerPanel onClose={() => setShowSmartScheduler(false)} />
      )}

      {/* MAIN GOOGLE CALENDAR WORKSPACE (Left Sidebar + Right Main Viewport) */}
      <div className="flex flex-col lg:flex-row gap-3 items-start">
        {/* LEFT GOOGLE CALENDAR SIDEBAR */}
        {showLeftDrawer && (
          <aside className="w-full lg:w-64 shrink-0 rounded-2xl bg-[#FAF8F3] border border-[#D8D3C6] p-3.5 space-y-4 shadow-sm">
            {/* Google Calendar Floating-style "+ Create" Button */}
            <button
              onClick={() => {
                setEvDate(selectedDate);
                setEvStartTime('09:00');
                setEvEndTime('10:00');
                setShowNewEventModal(true);
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#315C4C] hover:bg-[#26493C] text-[#FAF8F3] font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Create Event</span>
            </button>

            {/* Interactive Mini Month Calendar */}
            <div className="pt-1">
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-xs font-bold text-[#1F2723]">
                  {miniCalMonthDate.toLocaleDateString('en-US', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() =>
                      setMiniCalMonthDate(
                        new Date(
                          miniCalMonthDate.getFullYear(),
                          miniCalMonthDate.getMonth() - 1,
                          1,
                          12,
                          0,
                          0
                        )
                      )
                    }
                    className="p-1 rounded-full hover:bg-[#ECE8DF] text-[#4E5A53]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      setMiniCalMonthDate(
                        new Date(
                          miniCalMonthDate.getFullYear(),
                          miniCalMonthDate.getMonth() + 1,
                          1,
                          12,
                          0,
                          0
                        )
                      )
                    }
                    className="p-1 rounded-full hover:bg-[#ECE8DF] text-[#4E5A53]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[#75827A] mb-1">
                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                  <span key={i} className="py-0.5">
                    {d}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-0.5 text-center">
                {miniMonthCells.map((cell) => {
                  const hasEvents = events.some((e) => e.date === cell.date);
                  return (
                    <button
                      key={cell.date}
                      onClick={() => setSelectedDate(cell.date)}
                      className={`h-7 w-7 mx-auto rounded-full text-[11px] flex flex-col items-center justify-center relative transition-colors ${
                        cell.isToday
                          ? 'bg-[#315C4C] text-[#FAF8F3] font-bold'
                          : cell.isSelected
                          ? 'bg-[#DCE8DC] text-[#1E3C30] font-bold ring-1 ring-[#315C4C]'
                          : cell.inCurrentMonth
                          ? 'text-[#1F2723] hover:bg-[#ECE8DF]'
                          : 'text-[#A3ADA7] hover:bg-[#ECE8DF]/50'
                      }`}
                    >
                      <span>{cell.dayNumber}</span>
                      {hasEvents && !cell.isToday && (
                        <span className="w-1 h-1 rounded-full bg-[#315C4C] absolute bottom-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* "My Calendars" Layer Filters */}
            <div className="pt-2 border-t border-[#E4E0D5] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A6760]">
                  My Calendars
                </span>
                <span className="text-[10px] text-[#75827A]">
                  {unifiedItems.length} items
                </span>
              </div>

              <div className="space-y-1.5">
                {(Object.keys(LAYER_CONFIG) as CalendarLayerId[]).map((layerId) => {
                  const cfg = LAYER_CONFIG[layerId];
                  const active = enabledLayers[layerId];
                  return (
                    <button
                      key={layerId}
                      onClick={() =>
                        setEnabledLayers((prev) => ({
                          ...prev,
                          [layerId]: !prev[layerId],
                        }))
                      }
                      className="w-full flex items-center justify-between py-1 px-1.5 rounded-lg hover:bg-[#EFECE3] text-left transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-sm flex items-center justify-center border transition-colors shrink-0"
                          style={{
                            backgroundColor: active ? cfg.dotColor : 'transparent',
                            borderColor: cfg.dotColor,
                          }}
                        >
                          {active && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                        </span>
                        <span className="text-xs font-medium text-[#26302B] truncate">
                          {cfg.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Unscheduled Tasks Quick-Timeblock Queue */}
            <div className="pt-2 border-t border-[#E4E0D5] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A6760]">
                  Unscheduled Tasks
                </span>
                <span className="text-[10px] font-semibold text-[#315C4C]">
                  {todoTasks.length} open
                </span>
              </div>
              <p className="text-[10px] text-[#75827A]">
                Click <strong>+ Block</strong> to timeblock onto {selectedDate}
              </p>

              {todoTasks.length > 0 ? (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {todoTasks.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#EFECE3] border border-[#D8D3C6] text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-medium text-[#1F2723] truncate text-[11px]">
                          {item.title}
                        </p>
                        <p className="text-[9px] text-[#75827A]">
                          {item.estimatedMinutes}m · {item.priority}
                        </p>
                      </div>
                      <button
                        onClick={() => handleScheduleTaskToCalendar(item)}
                        className="px-2 py-0.5 rounded-md bg-[#315C4C] text-[#FAF8F3] text-[10px] font-semibold hover:bg-[#26493C] shrink-0"
                      >
                        + Block
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#75827A] py-2">
                  All open tasks are scheduled.
                </p>
              )}
            </div>
          </aside>
        )}

        {/* RIGHT MAIN GOOGLE CALENDAR VIEWPORT */}
        <div className="flex-1 min-w-0 w-full rounded-2xl bg-[#FAF8F3] border border-[#D8D3C6] shadow-sm overflow-hidden">
          {/* ==============================================================
              1. WEEK VIEW (GOOGLE CALENDAR 7-COLUMN PROPORTIONAL TIME GRID)
             ============================================================== */}
          {calView === 'week' && (
            <div className="overflow-x-auto">
              <div className="min-w-[780px]">
                {/* Sticky Day Column Headers */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-[#D8D3C6] bg-[#F4F1E8]">
                  <div className="p-2 flex flex-col justify-end items-center border-r border-[#E2DDD2] text-[10px] font-mono text-[#75827A]">
                    <span>GMT+2</span>
                  </div>

                  {weekDays.map((d) => {
                    const allDayItems = unifiedItems.filter(
                      (it) => it.date === d.date && it.isAllDay
                    );
                    return (
                      <div
                        key={d.date}
                        onClick={() => setSelectedDate(d.date)}
                        className={`p-2 text-center border-r border-[#E2DDD2] last:border-r-0 cursor-pointer transition-colors ${
                          d.isToday
                            ? 'bg-[#E9F0E9]'
                            : d.isSelected
                            ? 'bg-[#EFECE3]'
                            : 'hover:bg-[#EFECE3]/60'
                        }`}
                      >
                        <div
                          className={`text-[10px] font-bold tracking-wider uppercase ${
                            d.isToday ? 'text-[#315C4C]' : 'text-[#6A766F]'
                          }`}
                        >
                          {d.dayName}
                        </div>
                        <div
                          className={`w-8 h-8 mx-auto mt-0.5 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                            d.isToday
                              ? 'bg-[#315C4C] text-[#FAF8F3] shadow-xs'
                              : d.isSelected
                              ? 'bg-[#DCE8DC] text-[#1E3C30]'
                              : 'text-[#1F2723]'
                          }`}
                        >
                          {d.dayNumber}
                        </div>

                        {/* All-day / Exam / Task Due Banners inside Day Header */}
                        {allDayItems.length > 0 && (
                          <div className="mt-1.5 space-y-1 text-left">
                            {allDayItems.slice(0, 2).map((ad) => {
                              const cfg = LAYER_CONFIG[ad.layer];
                              return (
                                <div
                                  key={ad.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEventDetailModal(ad);
                                  }}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold truncate border-l-2 cursor-pointer"
                                  style={{
                                    backgroundColor: cfg.bgColor,
                                    borderLeftColor: cfg.borderColor,
                                    color: cfg.textColor,
                                  }}
                                  title={ad.title}
                                >
                                  {ad.title}
                                </div>
                              );
                            })}
                            {allDayItems.length > 2 && (
                              <div className="text-[9px] font-semibold text-[#5A6760] pl-1">
                                +{allDayItems.length - 2} more
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Scrollable Vertical Hourly Time Grid */}
                <div className="max-h-[680px] overflow-y-auto relative">
                  <div
                    className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] relative"
                    style={{ height: `${visibleHours.length * HOUR_HEIGHT_PX}px` }}
                  >
                    {/* Left Time Axis Column */}
                    <div className="border-r border-[#D8D3C6] bg-[#F6F4EC] select-none">
                      {visibleHours.map((hour) => (
                        <div
                          key={hour}
                          className="relative pr-2 text-right"
                          style={{ height: `${HOUR_HEIGHT_PX}px` }}
                        >
                          <span className="text-[10px] font-mono text-[#6A766F] -top-2 relative">
                            {formatHourLabel(hour)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* 7 Day Columns */}
                    {weekDays.map((d) => {
                      const positionedEvents = getPositionedDayEvents(d.date);
                      return (
                        <div
                          key={d.date}
                          className={`relative border-r border-[#E2DDD2] last:border-r-0 ${
                            d.isToday ? 'bg-[#F3F7F2]/60' : 'bg-[#FAF8F3]'
                          }`}
                        >
                          {/* Hour & Half-Hour Interactive Background Slots */}
                          {visibleHours.map((hour) => (
                            <div
                              key={hour}
                              onClick={() => openQuickCreateAtSlot(d.date, hour)}
                              className="border-b border-[#E5E1D6] hover:bg-[#315C4C]/6 cursor-pointer transition-colors relative group"
                              style={{ height: `${HOUR_HEIGHT_PX}px` }}
                              title={`Click to create event on ${d.date} at ${String(hour).padStart(
                                2,
                                '0'
                              )}:00`}
                            >
                              {/* Half-hour dashed hairline */}
                              <div className="w-full border-b border-dashed border-[#ECE8DF] absolute top-1/2 left-0 pointer-events-none" />
                              <span className="opacity-0 group-hover:opacity-100 text-[9px] font-medium text-[#315C4C] pl-1.5 pt-0.5 block pointer-events-none">
                                + {String(hour).padStart(2, '0')}:00
                              </span>
                            </div>
                          ))}

                          {/* Live Red Current-Time Indicator Line on Today */}
                          {d.isToday && currentTimeTopPx !== null && (
                            <div
                              className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                              style={{ top: `${currentTimeTopPx}px` }}
                            >
                              <span className="w-2.5 h-2.5 rounded-full bg-[#D94E3B] -ml-1.5 shadow-xs" />
                              <div className="h-[2px] w-full bg-[#D94E3B]" />
                            </div>
                          )}

                          {/* Proportionally Positioned Event Blocks */}
                          {positionedEvents.map(({ item, topPx, heightPx, colIndex, totalCols }) => {
                            const cfg = LAYER_CONFIG[item.layer];
                            const widthPct = 100 / totalCols;
                            const leftPct = colIndex * widthPct;
                            return (
                              <div
                                key={item.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEventDetailModal(item);
                                }}
                                className="absolute z-10 rounded-lg px-2 py-1 border-l-4 shadow-xs cursor-pointer overflow-hidden transition-transform hover:z-30 hover:scale-[1.01]"
                                style={{
                                  top: `${topPx}px`,
                                  height: `${Math.max(22, heightPx - 2)}px`,
                                  left: `calc(${leftPct}% + 2px)`,
                                  width: `calc(${widthPct}% - 4px)`,
                                  backgroundColor: cfg.bgColor,
                                  borderLeftColor: cfg.borderColor,
                                  color: cfg.textColor,
                                }}
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <p className="text-[11px] font-bold leading-tight truncate">
                                    {item.title}
                                  </p>
                                  {item.isProtectedAnchor && (
                                    <Shield className="w-2.5 h-2.5 shrink-0 opacity-75 mt-0.5" />
                                  )}
                                </div>
                                {heightPx >= 36 && (
                                  <p
                                    className="text-[10px] font-mono leading-tight truncate"
                                    style={{ color: cfg.subTextColor }}
                                  >
                                    {item.startTime} – {item.endTime}
                                  </p>
                                )}
                                {heightPx >= 54 && item.location && (
                                  <p
                                    className="text-[9px] truncate mt-0.5 opacity-80"
                                    style={{ color: cfg.subTextColor }}
                                  >
                                    {item.location}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              2. DAY VIEW (SINGLE-DAY GOOGLE CALENDAR GRID + DAY INSPECTOR)
             ============================================================== */}
          {calView === 'day' && (
            <div className="grid grid-cols-1 xl:grid-cols-12">
              {/* Left 8 Cols: Single-Day Proportional Time Grid */}
              <div className="xl:col-span-8 border-b xl:border-b-0 xl:border-r border-[#D8D3C6]">
                {/* Day Header */}
                <div className="px-5 py-3 border-b border-[#D8D3C6] bg-[#F4F1E8] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-base font-bold ${
                        selectedDate === todayDate
                          ? 'bg-[#315C4C] text-[#FAF8F3]'
                          : 'bg-[#DCE8DC] text-[#1E3C30]'
                      }`}
                    >
                      {parseIsoDate(selectedDate).getDate()}
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#5A6760]">
                        {parseIsoDate(selectedDate).toLocaleDateString('en-US', {
                          weekday: 'long',
                        })}
                      </p>
                      <p className="text-xs text-[#6A766F]">{selectedDate}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => openQuickCreateAtSlot(selectedDate, 9)}
                    className="px-3 py-1.5 rounded-xl bg-[#315C4C] text-[#FAF8F3] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add to {selectedDate}
                  </button>
                </div>

                {/* Scrollable Day Time Grid */}
                <div className="max-h-[640px] overflow-y-auto relative">
                  <div
                    className="grid grid-cols-[68px_1fr] relative"
                    style={{ height: `${visibleHours.length * HOUR_HEIGHT_PX}px` }}
                  >
                    <div className="border-r border-[#D8D3C6] bg-[#F6F4EC] select-none">
                      {visibleHours.map((hour) => (
                        <div
                          key={hour}
                          className="relative pr-2.5 text-right"
                          style={{ height: `${HOUR_HEIGHT_PX}px` }}
                        >
                          <span className="text-[10px] font-mono text-[#6A766F] -top-2 relative">
                            {formatHourLabel(hour)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="relative bg-[#FAF8F3]">
                      {visibleHours.map((hour) => (
                        <div
                          key={hour}
                          onClick={() => openQuickCreateAtSlot(selectedDate, hour)}
                          className="border-b border-[#E5E1D6] hover:bg-[#315C4C]/6 cursor-pointer transition-colors relative group"
                          style={{ height: `${HOUR_HEIGHT_PX}px` }}
                        >
                          <div className="w-full border-b border-dashed border-[#ECE8DF] absolute top-1/2 left-0 pointer-events-none" />
                          <span className="opacity-0 group-hover:opacity-100 text-[10px] font-medium text-[#315C4C] pl-3 pt-1 block pointer-events-none">
                            + Click to schedule at {String(hour).padStart(2, '0')}:00
                          </span>
                        </div>
                      ))}

                      {selectedDate === todayDate && currentTimeTopPx !== null && (
                        <div
                          className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                          style={{ top: `${currentTimeTopPx}px` }}
                        >
                          <span className="w-3 h-3 rounded-full bg-[#D94E3B] -ml-1.5 shadow-xs" />
                          <div className="h-[2px] w-full bg-[#D94E3B]" />
                        </div>
                      )}

                      {getPositionedDayEvents(selectedDate).map(
                        ({ item, topPx, heightPx, colIndex, totalCols }) => {
                          const cfg = LAYER_CONFIG[item.layer];
                          const widthPct = 100 / totalCols;
                          const leftPct = colIndex * widthPct;
                          return (
                            <div
                              key={item.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEventDetailModal(item);
                              }}
                              className="absolute z-10 rounded-xl px-3 py-1.5 border-l-4 shadow-xs cursor-pointer overflow-hidden"
                              style={{
                                top: `${topPx}px`,
                                height: `${Math.max(26, heightPx - 2)}px`,
                                left: `calc(${leftPct}% + 4px)`,
                                width: `calc(${widthPct}% - 8px)`,
                                backgroundColor: cfg.bgColor,
                                borderLeftColor: cfg.borderColor,
                                color: cfg.textColor,
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold truncate">
                                  {item.title}
                                </span>
                                <span
                                  className="text-[10px] font-mono shrink-0"
                                  style={{ color: cfg.subTextColor }}
                                >
                                  {item.startTime} – {item.endTime}
                                </span>
                              </div>
                              {heightPx >= 44 && item.location && (
                                <p
                                  className="text-[10px] truncate mt-0.5"
                                  style={{ color: cfg.subTextColor }}
                                >
                                  {item.location}
                                </p>
                              )}
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 4 Cols: Day Summary & All-Day Items */}
              <div className="xl:col-span-4 p-4 bg-[#F4F1E8]/60 space-y-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A6760]">
                    Day Breakdown ({selectedDate})
                  </h3>
                  <p className="text-[11px] text-[#75827A] mt-0.5">
                    Click any time slot on the left to add an event
                  </p>
                </div>

                <div className="space-y-2">
                  {unifiedItems
                    .filter((it) => it.date === selectedDate)
                    .sort((a, b) => a.startTime.localeCompare(b.startTime))
                    .map((item) => {
                      const cfg = LAYER_CONFIG[item.layer];
                      return (
                        <div
                          key={item.id}
                          onClick={() => openEventDetailModal(item)}
                          className="p-2.5 rounded-xl bg-[#FAF8F3] border border-[#D8D3C6] hover:border-[#315C4C] cursor-pointer flex items-center justify-between gap-2 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-2.5 h-8 rounded-full shrink-0"
                              style={{ backgroundColor: cfg.dotColor }}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1F2723] truncate">
                                {item.title}
                              </p>
                              <p className="text-[10px] font-mono text-[#6A766F]">
                                {item.isAllDay
                                  ? 'All day'
                                  : `${item.startTime} – ${item.endTime}`}
                              </p>
                            </div>
                          </div>
                          {!item.isVirtual && item.rawEvent && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteCalendarEvent(item.rawEvent!.id);
                              }}
                              className="p-1 text-[#75827A] hover:text-[#C85A4B]"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {/* ==============================================================
              3. MONTH VIEW (GOOGLE CALENDAR 7x6 FULL MONTH GRID)
             ============================================================== */}
          {calView === 'month' && (
            <div>
              {/* Days of Week Header */}
              <div className="grid grid-cols-7 border-b border-[#D8D3C6] bg-[#F4F1E8] text-center py-2">
                {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((d) => (
                  <div
                    key={d}
                    className="text-[11px] font-bold tracking-wider text-[#5A6760]"
                  >
                    {d}
                  </div>
                ))}
              </div>

              {/* 42-Cell Month Grid */}
              <div className="grid grid-cols-7 divide-x divide-y divide-[#E2DDD2]">
                {monthGridDays.map((cell) => {
                  const dayItems = unifiedItems
                    .filter(
                      (it) =>
                        it.date === cell.date &&
                        (it.layer !== 'prayer' || cell.isToday || cell.isSelected)
                    )
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));

                  return (
                    <div
                      key={cell.date}
                      onClick={() => setSelectedDate(cell.date)}
                      onDoubleClick={() => openQuickCreateAtSlot(cell.date, 9)}
                      className={`min-h-[116px] p-1.5 transition-colors cursor-pointer group relative ${
                        cell.isToday
                          ? 'bg-[#EDF3ED]'
                          : cell.isSelected
                          ? 'bg-[#F2EFE6]'
                          : cell.inCurrentMonth
                          ? 'bg-[#FAF8F3] hover:bg-[#F4F1E8]'
                          : 'bg-[#F3F0E7]/60 text-[#9AA39D]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`text-xs font-semibold px-1.5 py-0.5 rounded-full ${
                            cell.isToday
                              ? 'bg-[#315C4C] text-[#FAF8F3] font-bold'
                              : cell.inCurrentMonth
                              ? 'text-[#1F2723]'
                              : 'text-[#9AA39D]'
                          }`}
                        >
                          {cell.dayNumber === 1
                            ? `${cell.monthShort} 1`
                            : cell.dayNumber}
                        </span>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openQuickCreateAtSlot(cell.date, 9);
                          }}
                          className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded-full hover:bg-[#DCE8DC] text-[#315C4C] flex items-center justify-center transition-opacity"
                          title={`Add event on ${cell.date}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="space-y-1">
                        {dayItems.slice(0, 4).map((item) => {
                          const cfg = LAYER_CONFIG[item.layer];
                          return (
                            <div
                              key={item.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEventDetailModal(item);
                              }}
                              className="px-1.5 py-0.5 rounded text-[10px] font-medium truncate flex items-center gap-1 border-l-2 hover:brightness-95"
                              style={{
                                backgroundColor: cfg.bgColor,
                                borderLeftColor: cfg.borderColor,
                                color: cfg.textColor,
                              }}
                              title={`${item.startTime} ${item.title}`}
                            >
                              {!item.isAllDay && (
                                <span className="font-mono text-[9px] opacity-80 shrink-0">
                                  {item.startTime}
                                </span>
                              )}
                              <span className="truncate font-semibold">{item.title}</span>
                            </div>
                          );
                        })}

                        {dayItems.length > 4 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDate(cell.date);
                              setCalView('day');
                            }}
                            className="text-[10px] font-bold text-[#315C4C] hover:underline pl-1"
                          >
                            +{dayItems.length - 4} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==============================================================
              4. SCHEDULE / AGENDA VIEW (CHRONOLOGICAL GOOGLE SCHEDULE)
             ============================================================== */}
          {calView === 'agenda' && (
            <div className="divide-y divide-[#E2DDD2] max-h-[680px] overflow-y-auto">
              {Array.from(
                new Set<string>(
                  unifiedItems
                    .filter((it) => it.layer !== 'prayer' || it.date === todayDate)
                    .map((it) => it.date)
                )
              )
                .sort()
                .map((dateStr) => {
                  const dObj = parseIsoDate(dateStr);
                  const dayItems = unifiedItems
                    .filter(
                      (it) =>
                        it.date === dateStr &&
                        (it.layer !== 'prayer' || dateStr === todayDate)
                    )
                    .sort((a, b) => a.startTime.localeCompare(b.startTime));

                  return (
                    <div
                      key={dateStr}
                      className={`p-4 flex flex-col sm:flex-row sm:items-start gap-4 ${
                        dateStr === todayDate ? 'bg-[#EDF3ED]/60' : 'bg-[#FAF8F3]'
                      }`}
                    >
                      {/* Date Badge Column */}
                      <div className="w-36 shrink-0 flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${
                            dateStr === todayDate
                              ? 'bg-[#315C4C] text-[#FAF8F3]'
                              : 'bg-[#EFECE3] text-[#1F2723]'
                          }`}
                        >
                          {dObj.getDate()}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#1F2723]">
                            {dObj.toLocaleDateString('en-US', {
                              month: 'short',
                               weekday: 'short',
                            })}
                          </p>
                          <p className="text-[10px] text-[#75827A]">{dateStr}</p>
                        </div>
                      </div>

                      {/* Events List for Date */}
                      <div className="flex-1 space-y-2">
                        {dayItems.map((item) => {
                          const cfg = LAYER_CONFIG[item.layer];
                          return (
                            <div
                              key={item.id}
                              onClick={() => openEventDetailModal(item)}
                              className="px-3.5 py-2.5 rounded-xl bg-[#F4F1E8] hover:bg-[#ECE8DF] border border-[#D8D3C6] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="w-3 h-3 rounded-full shrink-0"
                                  style={{ backgroundColor: cfg.dotColor }}
                                />
                                <span className="text-xs font-mono text-[#5A6760] w-28 shrink-0">
                                  {item.isAllDay
                                    ? 'All day'
                                    : `${item.startTime} – ${item.endTime}`}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#1F2723] truncate">
                                    {item.title}
                                  </p>
                                  {item.location && (
                                    <p className="text-[10px] text-[#6A766F] truncate">
                                      {item.location}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <span
                                className="px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0"
                                style={{
                                  backgroundColor: cfg.bgColor,
                                  color: cfg.textColor,
                                }}
                              >
                                {cfg.label.split(' ')[0]}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* ====================================================================
          GOOGLE CALENDAR EVENT DETAIL & EDIT POPOVER MODAL
         ==================================================================== */}
      {selectedCalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#FAF8F3] border border-[#D8D3C6] shadow-xl overflow-hidden text-[#1F2723]">
            {/* Top Color Banner */}
            <div
              className="h-3 w-full"
              style={{
                backgroundColor: LAYER_CONFIG[selectedCalItem.layer].dotColor,
              }}
            />

            {!isEditingEvent ? (
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider mb-1.5"
                      style={{
                        backgroundColor: LAYER_CONFIG[selectedCalItem.layer].bgColor,
                        color: LAYER_CONFIG[selectedCalItem.layer].textColor,
                      }}
                    >
                      {LAYER_CONFIG[selectedCalItem.layer].label}
                    </span>
                    <h3 className="text-base font-bold text-[#1F2723]">
                      {selectedCalItem.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1">
                    {selectedCalItem.rawEvent && (
                      <button
                        onClick={() => setIsEditingEvent(true)}
                        className="p-1.5 rounded-lg hover:bg-[#ECE8DF] text-[#4E5A53]"
                        title="Edit event"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => handleDuplicateEvent(selectedCalItem)}
                      className="p-1.5 rounded-lg hover:bg-[#ECE8DF] text-[#4E5A53]"
                      title="Duplicate to calendar"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    {selectedCalItem.rawEvent && (
                      <button
                        onClick={async () => {
                          await deleteCalendarEvent(selectedCalItem.rawEvent!.id);
                          setSelectedCalItem(null);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[#F6DCD8] text-[#C85A4B]"
                        title="Delete event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => setSelectedCalItem(null)}
                      className="p-1.5 rounded-lg hover:bg-[#ECE8DF] text-[#4E5A53]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs text-[#3E4A44]">
                  <div className="flex items-center gap-2.5">
                    <CalendarIcon className="w-4 h-4 text-[#315C4C]" />
                    <span className="font-medium">
                      {parseIsoDate(selectedCalItem.date).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-[#315C4C]" />
                    <span className="font-mono font-semibold">
                      {selectedCalItem.isAllDay
                        ? 'All Day'
                        : `${selectedCalItem.startTime} – ${selectedCalItem.endTime}`}
                    </span>
                  </div>

                  {selectedCalItem.location && (
                    <div className="flex items-center gap-2.5">
                      <MapPin className="w-4 h-4 text-[#315C4C]" />
                      <span>{selectedCalItem.location}</span>
                    </div>
                  )}

                  {selectedCalItem.isProtectedAnchor && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F5E7C6] text-[#66430B] text-[11px] font-semibold">
                      <Shield className="w-3.5 h-3.5" />
                      Protected Anchor — AI Scheduler will never overwrite this slot
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E0D5]">
                  {selectedCalItem.rawTask && (
                    <button
                      onClick={async () => {
                        await updateTaskStatus(selectedCalItem.rawTask!, 'completed');
                        setSelectedCalItem(null);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#315C4C] text-[#FAF8F3] text-xs font-semibold"
                    >
                      Mark Task Completed
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedCalItem(null)}
                    className="px-4 py-1.5 rounded-xl bg-[#EFECE3] text-xs font-semibold text-[#4E5A53]"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveEditedEvent} className="p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1F2723]">Edit Event</h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingEvent(false)}
                    className="text-xs text-[#6A766F] hover:underline"
                  >
                    Back
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#5A6760] mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D8D3C6] text-xs text-[#1F2723]"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A6760] mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#D8D3C6] text-xs text-[#1F2723]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A6760] mb-1">
                      Start
                    </label>
                    <input
                      type="time"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#D8D3C6] text-xs text-[#1F2723]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5A6760] mb-1">
                      End
                    </label>
                    <input
                      type="time"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#D8D3C6] text-xs text-[#1F2723]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#5A6760] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D8D3C6] text-xs text-[#1F2723]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingEvent(false)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#EFECE3] text-xs font-semibold text-[#4E5A53]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-xl bg-[#315C4C] text-[#FAF8F3] text-xs font-semibold"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* New Event Modal */}
      {showNewEventModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateEvent}
            className="w-full max-w-md rounded-2xl bg-[#222C27] border border-[#BDD3C1]/25 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#E8EDE8]">New event</h3>
              <button
                type="button"
                onClick={() => setShowNewEventModal(false)}
                className="text-[#9AA79E] hover:text-[#E8EDE8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-[#9AA79E] mb-1">Title</label>
              <input
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Event title..."
                className="w-full sage-input px-3.5 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-[#9AA79E] mb-1">Date</label>
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="w-full sage-input px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA79E] mb-1">Start</label>
                <input
                  type="time"
                  value={evStartTime}
                  onChange={(e) => setEvStartTime(e.target.value)}
                  className="w-full sage-input px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9AA79E] mb-1">End</label>
                <input
                  type="time"
                  value={evEndTime}
                  onChange={(e) => setEvEndTime(e.target.value)}
                  className="w-full sage-input px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9AA79E] mb-1.5">Category</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'study_block', label: 'Study' },
                    { id: 'lecture', label: 'Lecture' },
                    { id: 'exam', label: 'Exam' },
                    { id: 'workout', label: 'Workout' },
                    { id: 'fixed', label: 'Work / Fixed' },
                    { id: 'prayer', label: 'Prayer' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEvType(cat.id)}
                    className={`py-1.5 rounded-lg text-xs font-medium ${
                      evType === cat.id
                        ? 'bg-[#9BB9A2] text-[#171E1B] font-semibold'
                        : 'bg-[#2C3932] text-[#9AA79E]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9AA79E] mb-1">Location (optional)</label>
              <input
                type="text"
                value={evLocation}
                onChange={(e) => setEvLocation(e.target.value)}
                placeholder="e.g. Study Desk, Hall A"
                className="w-full sage-input px-3.5 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#2C3932]/70 border border-[#BDD3C1]/12">
              <span className="text-xs text-[#E8EDE8]">Protect from AI rescheduling</span>
              <button
                type="button"
                onClick={() => setEvProtected((p) => !p)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold ${
                  evProtected
                    ? 'bg-[#9BB9A2] text-[#171E1B]'
                    : 'bg-[#171E1B] text-[#9AA79E]'
                }`}
              >
                {evProtected ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewEventModal(false)}
                className="px-4 py-2 rounded-xl bg-[#2C3932] text-xs text-[#9AA79E]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#9BB9A2] text-[#171E1B] text-xs font-semibold"
              >
                Create event
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Task Detail Modal */}
      {selectedTaskDetail && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#222C27] border border-[#BDD3C1]/25 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#9BB9A2]/20 text-[#9BB9A2] uppercase">
                {selectedTaskDetail.category} · {selectedTaskDetail.priority}
              </span>
              <button
                onClick={() => setSelectedTaskDetail(null)}
                className="text-[#9AA79E] hover:text-[#E8EDE8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="text-base font-semibold text-[#E8EDE8]">
              {selectedTaskDetail.title}
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-2 px-3 rounded-xl bg-[#2C3932]/70">
                <span className="text-[#9AA79E]">Status</span>
                <span className="text-[#9BB9A2] font-semibold capitalize">
                  {selectedTaskDetail.status.replace('_', ' ')}
                </span>
              </div>
              <div className="flex justify-between py-2 px-3 rounded-xl bg-[#2C3932]/70">
                <span className="text-[#9AA79E]">Estimated duration</span>
                <span className="text-[#E8EDE8] font-semibold">
                  {selectedTaskDetail.estimatedMinutes} min
                </span>
              </div>
              <div className="flex justify-between py-2 px-3 rounded-xl bg-[#2C3932]/70">
                <span className="text-[#9AA79E]">Due date</span>
                <span className="text-[#E8EDE8] font-semibold">
                  {selectedTaskDetail.dueDate}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                onClick={async () => {
                  await deleteTask(selectedTaskDetail.id);
                  setSelectedTaskDetail(null);
                }}
                className="text-xs text-[#D97A6C] hover:underline flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => setSelectedTaskDetail(null)}
                  className="px-4 py-2 rounded-xl bg-[#2C3932] text-xs text-[#9AA79E]"
                >
                  Close
                </button>
                <button
                  onClick={async () => {
                    await updateTaskStatus(selectedTaskDetail, 'completed');
                    setSelectedTaskDetail(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#9BB9A2] text-[#171E1B] text-xs font-semibold"
                >
                  Mark complete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Schedule PDF Modal */}
      {showImportScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#222C27] border border-[#BDD3C1]/20 p-5 space-y-4">
            <input
              ref={calSchedulePdfInputRef}
              type="file"
              accept=".pdf,application/pdf,.txt,.md,.csv,.ics"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) handleCalSchedulePdfSelect(f);
              }}
              className="hidden"
            />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#E8EDE8]">
                  Import Schedule / Timetable PDF
                </h3>
                <p className="text-xs text-[#9AA79E]">
                  Upload a university timetable, syllabus, or schedule PDF (.pdf, .txt, .csv, .ics)
                </p>
              </div>
              <button
                onClick={() => setShowImportScheduleModal(false)}
                className="text-[#9AA79E] hover:text-[#E8EDE8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleCalSchedulePdfSelect(dropped);
              }}
              onClick={() => calSchedulePdfInputRef.current?.click()}
              className="p-5 rounded-xl border border-dashed border-[#9BB9A2]/40 bg-[#2C3932]/50 hover:bg-[#2C3932]/80 cursor-pointer text-center space-y-2 transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-[#9BB9A2]/15 text-[#9BB9A2] flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-[#E8EDE8]">
                {calPdfParsing
                  ? `Extracting schedule from "${calPdfFileName}"...`
                  : calPdfFileName
                  ? `Loaded: ${calPdfFileName}`
                  : 'Click or drop your Schedule PDF here'}
              </p>
              <p className="text-[11px] text-[#9AA79E]">
                Accepts <strong className="text-[#9BB9A2]">.pdf</strong>, .txt, .csv, .ics
              </p>
            </div>

            {calPdfSummary && (
              <div className="p-3 rounded-xl bg-[#9BB9A2]/15 border border-[#9BB9A2]/30 text-xs text-[#E8EDE8]">
                {calPdfSummary}
              </div>
            )}

            {(calParsedEvents.length > 0 || calParsedLectures.length > 0) && (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {calParsedEvents.map((ev, idx) => (
                  <div
                    key={`ev-${idx}`}
                    className="p-2.5 rounded-xl bg-[#2C3932]/80 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#E8EDE8]">{ev.title}</p>
                      <p className="text-[10px] text-[#9AA79E]">
                        {ev.date} · {ev.startTime}–{ev.endTime} ({ev.eventType})
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#9BB9A2]/20 text-[#9BB9A2]">
                      Calendar
                    </span>
                  </div>
                ))}
                {calParsedLectures.map((lec, idx) => (
                  <div
                    key={`lec-${idx}`}
                    className="p-2.5 rounded-xl bg-[#2C3932]/60 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-medium text-[#E8EDE8]">{lec.title}</p>
                      <p className="text-[10px] text-[#9AA79E]">
                        Est. {lec.estimatedMinutes}m · {lec.difficulty}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#9BB9A2]/15 text-[#9BB9A2]">
                      Study Lecture
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowImportScheduleModal(false)}
                className="px-4 py-2 rounded-xl bg-[#2C3932] text-xs text-[#9AA79E]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  calPdfParsing ||
                  calPdfImporting ||
                  (calParsedEvents.length === 0 && calParsedLectures.length === 0)
                }
                onClick={handleConfirmCalPdfImport}
                className="px-4 py-2 rounded-xl bg-[#9BB9A2] text-[#171E1B] text-xs font-semibold disabled:opacity-50"
              >
                {calPdfImporting ? 'Importing...' : 'Confirm & Import Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
