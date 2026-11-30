import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Dumbbell,
  CheckCircle2,
  Plus,
  Minus,
  Trash2,
  Check,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  ClipboardEdit,
  BookOpen,
  X,
  RotateCcw,
} from 'lucide-react';
import { ExerciseGuide, PlannedExercise, Student, StudentWorkoutPlan } from '../types';
import { EXERCISE_DATABASE } from '../data/exercises';
import {
  getLocalDateString,
  getStudentWorkoutPlan,
  isDistanceTimeRunningExercise,
  saveStudentWorkoutPlan,
} from '../services/dataService';

interface WorkoutPlanDashboardProps {
  student: Student;
  onNavigateToGuide?: () => void;
  onNavigateToTracker?: (opts?: {
    exerciseId?: string;
    date?: string;
    plannedItemId?: string;
    preferredMode?: 'result-input' | 'standard' | 'running-gps';
  }) => void;
}

const WEEKDAY_LABELS: ReadonlyArray<'일' | '월' | '화' | '수' | '목' | '금' | '토'> = ['일', '월', '화', '수', '목', '금', '토'];

function createEmptyPlan(student: Student): StudentWorkoutPlan {
  return {
    id: `plan-${student.id}`,
    studentId: student.id,
    studentName: student.name,
    schoolType: student.schoolType,
    grade: student.grade,
    classNum: student.classNum,
    number: student.number,
    gender: student.gender,
    planTitle: `${student.name} 학생의 맞춤 체력 운동 계획`,
    weeklyGoalSessions: 4,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    exercises: [],
  };
}

function shiftDateString(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  date.setDate(date.getDate() + offsetDays);
  return getLocalDateString(date);
}

function getWeekdayLabel(dateStr: string): NonNullable<PlannedExercise['dayOfWeek']> {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return WEEKDAY_LABELS[date.getDay()] || '매일';
}

function getCategoryLabel(category: string): string {
  switch (category) {
    case 'chinningdipping':
      return '치닝디핑';
    case 'kettlebell':
      return '캐틀벨';
    case 'medicineball':
      return '메디신볼';
    case 'battlerope':
      return '홈트 배틀로프';
    case 'interval':
      return '인터벌 훈련';
    case 'running':
      return '러닝';
    case 'cardio':
      return '심폐지구력';
    case 'strength':
    case 'core':
      return '근력/맨몸';
    case 'flexibility':
    case 'stretching':
      return '유연성';
    case 'power':
    case 'plyometrics':
      return '순발력';
    default:
      return '체력 운동';
  }
}

export const WorkoutPlanDashboard: React.FC<WorkoutPlanDashboardProps> = ({
  student,
  onNavigateToGuide,
  onNavigateToTracker,
}) => {
  const todayStr = getLocalDateString();

  const [plan, setPlan] = useState<StudentWorkoutPlan>(() => {
    return getStudentWorkoutPlan(student) || createEmptyPlan(student);
  });

  // Reload plan whenever selected student changes
  useEffect(() => {
    const freshPlan = getStudentWorkoutPlan(student) || createEmptyPlan(student);
    setPlan(freshPlan);
  }, [student.id]);

  // Date-based filter state
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [viewAllDates, setViewAllDates] = useState<boolean>(false);

  // Add Exercise Modal States
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [exerciseSearch, setExerciseSearch] = useState<string>('');
  const [draftExercise, setDraftExercise] = useState<ExerciseGuide | null>(null);
  const [draftDate, setDraftDate] = useState<string>(todayStr);
  const [draftSets, setDraftSets] = useState<number>(3);
  const [draftRepsOrTime, setDraftRepsOrTime] = useState<number>(15);
  const [draftRestSeconds, setDraftRestSeconds] = useState<number>(45);
  const [draftDistanceKm, setDraftDistanceKm] = useState<number>(2.0);
  const [draftTimeMinutes, setDraftTimeMinutes] = useState<number>(15);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const notifySaved = (msg: string) => {
    setSaveNotice(msg);
    setTimeout(() => setSaveNotice(null), 2600);
  };

  // Persist plan to localStorage & Firebase
  const handleSavePlan = (updatedPlan: StudentWorkoutPlan, toastMsg?: string) => {
    const stamped: StudentWorkoutPlan = {
      ...updatedPlan,
      studentId: student.id,
      studentName: student.name,
      schoolType: student.schoolType,
      grade: student.grade,
      classNum: student.classNum,
      number: student.number,
      gender: student.gender,
      updatedAt: new Date().toISOString(),
    };
    setPlan(stamped);
    saveStudentWorkoutPlan(stamped);
    if (toastMsg) notifySaved(toastMsg);
  };

  // Open add modal synced to currently selected date
  const handleOpenAddModal = () => {
    setDraftDate(selectedDate);
    setDraftExercise(null);
    setShowAddModal(true);
  };

  // Select an exercise inside modal to customize date, sets, reps/time or distance/time
  const handleSelectDraftExercise = (ex: ExerciseGuide) => {
    setDraftExercise(ex);
    if (isDistanceTimeRunningExercise(ex.id)) {
      setDraftDistanceKm(ex.id === 'running-tempo-run-buildup' ? 2.5 : 2.0);
      setDraftTimeMinutes(Math.max(1, Math.round((ex.defaultGoal || 900) / 60)));
    } else {
      setDraftSets(3);
      setDraftRepsOrTime(ex.defaultGoal || 15);
      setDraftRestSeconds(45);
    }
  };

  // Confirm adding customized planned exercise
  const handleConfirmAddExercise = () => {
    if (!draftExercise) return;

    const cleanDate = draftDate || selectedDate;
    const isDistRun = isDistanceTimeRunningExercise(draftExercise.id);

    let newItem: PlannedExercise;
    if (isDistRun) {
      const cleanDistKm = Math.max(0.1, Math.min(100, Number((Number(draftDistanceKm) || 1).toFixed(2))));
      const cleanTimeMin = Math.max(1, Math.min(300, Math.round(Number(draftTimeMinutes) || 15)));
      newItem = {
        id: `plan-item-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        exerciseId: draftExercise.id,
        exerciseName: draftExercise.name,
        category: draftExercise.category,
        targetSets: 1,
        targetRepsOrTime: cleanTimeMin * 60,
        targetDistanceKm: cleanDistKm,
        targetTimeMinutes: cleanTimeMin,
        unit: '초',
        restSeconds: 0,
        plannedDate: cleanDate,
        dayOfWeek: getWeekdayLabel(cleanDate),
        completedSets: 0,
        isCompleted: false,
      };
    } else {
      const cleanSets = Math.max(1, Math.min(20, Number(draftSets) || 1));
      const cleanReps = Math.max(1, Math.min(3600, Number(draftRepsOrTime) || 1));
      const cleanRest = Math.max(0, Math.min(300, Number(draftRestSeconds) || 0));
      newItem = {
        id: `plan-item-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        exerciseId: draftExercise.id,
        exerciseName: draftExercise.name,
        category: draftExercise.category,
        targetSets: cleanSets,
        targetRepsOrTime: cleanReps,
        unit: draftExercise.unit,
        restSeconds: cleanRest,
        plannedDate: cleanDate,
        dayOfWeek: getWeekdayLabel(cleanDate),
        completedSets: 0,
        isCompleted: false,
      };
    }

    const updated: StudentWorkoutPlan = {
      ...plan,
      exercises: [...plan.exercises, newItem],
    };
    handleSavePlan(updated, `${cleanDate} 운동 계획에 '${draftExercise.name}'이 추가되었습니다.`);
    setSelectedDate(cleanDate);
    setViewAllDates(false);
    setDraftExercise(null);
    setShowAddModal(false);
  };

  // Update individual planned exercise fields (sets, reps/time, rest, distance/time, date)
  const handleUpdateExerciseField = (
    itemId: string,
    patch: Partial<PlannedExercise>
  ) => {
    const updatedExercises = plan.exercises.map(item => {
      if (item.id !== itemId) return item;
      const merged: PlannedExercise = { ...item, ...patch };
      if (patch.plannedDate) {
        merged.dayOfWeek = getWeekdayLabel(patch.plannedDate);
      }
      if (patch.targetSets !== undefined) {
        merged.targetSets = Math.max(1, Math.min(20, patch.targetSets));
        merged.isCompleted = (merged.completedSets || 0) >= merged.targetSets;
      }
      if (patch.targetRepsOrTime !== undefined) {
        merged.targetRepsOrTime = Math.max(1, Math.min(3600, patch.targetRepsOrTime));
      }
      if (patch.restSeconds !== undefined) {
        merged.restSeconds = Math.max(0, Math.min(300, patch.restSeconds));
      }
      if (patch.targetDistanceKm !== undefined) {
        merged.targetDistanceKm = Math.max(0.1, Math.min(100, Number(Number(patch.targetDistanceKm).toFixed(2)) || 0.1));
      }
      if (patch.targetTimeMinutes !== undefined) {
        const cleanMin = Math.max(1, Math.min(300, Math.round(Number(patch.targetTimeMinutes) || 1)));
        merged.targetTimeMinutes = cleanMin;
        merged.targetRepsOrTime = cleanMin * 60;
      }
      return merged;
    });

    handleSavePlan({ ...plan, exercises: updatedExercises });
  };

  // Remove exercise from plan
  const handleRemoveExercise = (itemId: string) => {
    const updated: StudentWorkoutPlan = {
      ...plan,
      exercises: plan.exercises.filter(e => e.id !== itemId),
    };
    handleSavePlan(updated, '선택한 운동 항목이 계획에서 삭제되었습니다.');
  };

  // Toggle completion status manually or reset completion
  const handleResetItemCompletion = (itemId: string) => {
    handleUpdateExerciseField(itemId, { completedSets: 0, isCompleted: false });
    notifySaved('해당 종목의 완료 상태가 초기화되었습니다.');
  };

  // 7-day calendar strip centered around selectedDate (-3 .. +3 days)
  const dateStrip = Array.from({ length: 7 }, (_, i) => {
    const dateStr = shiftDateString(selectedDate, i - 3);
    const countOnDate = plan.exercises.filter(e => e.plannedDate === dateStr).length;
    return {
      dateStr,
      dayNum: Number(dateStr.split('-')[2]),
      monthNum: Number(dateStr.split('-')[1]),
      weekday: getWeekdayLabel(dateStr),
      count: countOnDate,
      isToday: dateStr === todayStr,
      isSelected: dateStr === selectedDate,
    };
  });

  // Exercises visible for selected date or all dates
  const visibleExercises = viewAllDates
    ? [...plan.exercises].sort((a, b) => (a.plannedDate || '9999-99-99').localeCompare(b.plannedDate || '9999-99-99'))
    : plan.exercises.filter(e => e.plannedDate === selectedDate);

  const undatedExercises = !viewAllDates
    ? plan.exercises.filter(e => !e.plannedDate)
    : [];

  // Progress metrics for current view
  const totalDisplayed = visibleExercises.length;
  const completedDisplayed = visibleExercises.filter(e => e.isCompleted).length;
  const progressPercent = totalDisplayed > 0 ? Math.round((completedDisplayed / totalDisplayed) * 100) : 0;

  // Filtered database for Add Modal
  const filteredDatabase = EXERCISE_DATABASE.filter(ex => {
    if (selectedCategoryFilter !== 'all') {
      if (selectedCategoryFilter === 'strength') {
        if (ex.category !== 'strength' && ex.category !== 'core' && !(ex.subType && ex.subType.startsWith('bodyweight_'))) return false;
      } else if (selectedCategoryFilter === 'flexibility') {
        if (ex.category !== 'flexibility' && ex.category !== 'stretching') return false;
      } else if (selectedCategoryFilter === 'power') {
        if (ex.category !== 'power' && ex.category !== 'plyometrics') return false;
      } else if (selectedCategoryFilter === 'cardio') {
        if (ex.category !== 'cardio' && ex.category !== 'running' && ex.subType !== 'running_drill') return false;
      } else if (selectedCategoryFilter !== ex.category) {
        return false;
      }
    }
    if (exerciseSearch) {
      const q = exerciseSearch.toLowerCase();
      return ex.name.toLowerCase().includes(q) || ex.targetPaps.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#14213D] via-[#1E3A5F] to-[#0B132B] p-6 sm:p-8 border border-[#1E3A5F] shadow-2xl">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold">
              <Calendar className="w-3.5 h-3.5" />
              <span>날짜별 맞춤 체력 운동 계획 수립 대시보드</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {student.name} 학생의 운동 계획 수립
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              날짜별로 운동 종목을 배치하고 세트 수와 운동 개수(또는 시간)를 자유롭게 설정하세요.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="open-add-exercise-to-plan-btn"
              onClick={handleOpenAddModal}
              className="bg-gradient-to-r from-emerald-400 to-teal-500 hover:from-emerald-500 text-[#0B132B] font-black px-5 py-3 rounded-2xl shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2 text-xs sm:text-sm transition touch-press-scale"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>날짜별 운동 종목 추가</span>
            </button>

            {onNavigateToTracker && (
              <button
                id="go-to-measurement-dashboard-btn"
                onClick={() =>
                  onNavigateToTracker({
                    date: selectedDate,
                    preferredMode: 'result-input',
                  })
                }
                className="bg-[#00B4D8] hover:bg-[#00B4D8]/90 text-[#0B132B] font-black px-4 py-3 rounded-2xl shadow-lg shadow-[#00B4D8]/20 flex items-center justify-center gap-2 text-xs sm:text-sm transition touch-press-scale"
              >
                <ClipboardEdit className="w-4 h-4" />
                <span>운동 측정·결과 입력 이동</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Weekly Goal & Current Date Completion Summary */}
        <div className="mt-6 pt-5 border-t border-slate-700/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#00B4D8]/20 text-[#00B4D8] flex items-center justify-center font-black font-mono text-sm border border-[#00B4D8]/30 shrink-0">
              {progressPercent}%
            </div>
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <span>
                  {viewAllDates ? '전체 계획 달성률:' : `${selectedDate} (${getWeekdayLabel(selectedDate)}) 달성률:`}
                </span>
                <span className="text-[#00B4D8]">
                  {completedDisplayed} / {totalDisplayed}종목 완료
                </span>
              </div>
              <div className="w-48 sm:w-64 h-2 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#00B4D8] to-emerald-400 transition-all duration-500 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Weekly Target Sessions Adjuster */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-300 font-semibold">주간 목표 운동 횟수:</span>
            <div className="inline-flex items-center gap-1 bg-[#0B132B] p-1 rounded-xl border border-slate-800">
              {[2, 3, 4, 5, 6, 7].map(cnt => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => handleSavePlan({ ...plan, weeklyGoalSessions: cnt }, `주간 목표가 주 ${cnt}회로 변경되었습니다.`)}
                  className={`px-2.5 py-1 rounded-lg font-mono font-bold transition ${
                    plan.weeklyGoalSessions === cnt
                      ? 'bg-emerald-500 text-[#0B132B]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cnt}회
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Save Toast Banner */}
      {saveNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* Date Navigation & 7-Day Strip */}
      <section className="bg-[#14213D] border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedDate(shiftDateString(selectedDate, -1));
                setViewAllDates(false);
              }}
              className="p-2 rounded-xl bg-[#0B132B] border border-slate-700 text-slate-300 hover:text-white hover:border-[#00B4D8] transition"
              title="이전 날짜"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <input
              id="plan-date-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedDate(e.target.value);
                  setViewAllDates(false);
                }
              }}
              className="bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-white outline-none font-mono"
            />

            <button
              type="button"
              onClick={() => {
                setSelectedDate(shiftDateString(selectedDate, 1));
                setViewAllDates(false);
              }}
              className="p-2 rounded-xl bg-[#0B132B] border border-slate-700 text-slate-300 hover:text-white hover:border-[#00B4D8] transition"
              title="다음 날짜"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayStr);
                setViewAllDates(false);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                selectedDate === todayStr && !viewAllDates
                  ? 'bg-[#00B4D8]/20 text-[#00B4D8] border-[#00B4D8]/40'
                  : 'bg-[#0B132B] text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              오늘 ({todayStr.slice(5)})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              id="toggle-plan-view-mode-btn"
              onClick={() => setViewAllDates(!viewAllDates)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                viewAllDates
                  ? 'bg-[#00B4D8] text-[#0B132B] border-[#00B4D8]'
                  : 'bg-[#0B132B] text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              {viewAllDates ? `전체 날짜 모아보기 (${plan.exercises.length}건)` : `전체 날짜 계획 보기 (${plan.exercises.length}건)`}
            </button>
          </div>
        </div>

        {/* 7-Day Strip */}
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {dateStrip.map(day => (
            <button
              key={day.dateStr}
              type="button"
              onClick={() => {
                setSelectedDate(day.dateStr);
                setViewAllDates(false);
              }}
              className={`p-2 sm:p-2.5 rounded-2xl border text-center transition flex flex-col items-center justify-center gap-0.5 ${
                day.isSelected && !viewAllDates
                  ? 'bg-[#00B4D8] text-[#0B132B] border-[#00B4D8] shadow-lg shadow-[#00B4D8]/20'
                  : day.isToday
                  ? 'bg-[#0B132B] text-white border-emerald-500/50 hover:border-[#00B4D8]'
                  : 'bg-[#0B132B]/70 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              <span className={`text-[10px] font-bold ${day.isSelected && !viewAllDates ? 'text-[#0B132B]/80' : 'text-slate-400'}`}>
                {day.weekday}
              </span>
              <span className="text-xs sm:text-sm font-black font-mono">
                {day.monthNum}/{day.dayNum}
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                  day.count > 0
                    ? day.isSelected && !viewAllDates
                      ? 'bg-[#0B132B]/20 text-[#0B132B]'
                      : 'bg-emerald-500/20 text-emerald-300'
                    : 'opacity-40'
                }`}
              >
                {day.count > 0 ? `${day.count}종목` : '-'}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Planned Exercises List */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#00B4D8]" />
            <h2 className="text-lg font-bold text-white tracking-wide">
              {viewAllDates
                ? `전체 날짜별 운동 계획 목록 (${visibleExercises.length}건)`
                : `${selectedDate} (${getWeekdayLabel(selectedDate)}) 운동 계획 (${visibleExercises.length}건)`}
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            카드 안에서 세트 수, 개수/시간, 휴식 시간, 날짜를 바로 수정할 수 있습니다
          </span>
        </div>

        {visibleExercises.length === 0 ? (
          <div className="bg-[#14213D]/70 border border-dashed border-slate-700 rounded-3xl p-8 sm:p-12 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Dumbbell className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">
                {viewAllDates
                  ? '아직 등록된 운동 계획이 없습니다'
                  : `${selectedDate} (${getWeekdayLabel(selectedDate)})에 계획된 운동이 없습니다`}
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                원하는 날짜를 선택한 뒤 [날짜별 운동 종목 추가] 버튼을 눌러 종목과 세트 수, 운동 개수(또는 시간)를 직접 설정해 보세요.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={handleOpenAddModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-400 text-[#0B132B] font-black text-xs hover:bg-emerald-500 transition shadow-lg shadow-emerald-500/20"
              >
                <Plus className="w-4 h-4" />
                <span>{selectedDate}에 운동 추가하기</span>
              </button>
              {onNavigateToGuide && (
                <button
                  onClick={onNavigateToGuide}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B132B] border border-slate-700 text-slate-300 hover:text-white font-bold text-xs transition"
                >
                  <BookOpen className="w-4 h-4 text-[#00B4D8]" />
                  <span>맞춤 운동 가이드 살펴보기</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleExercises.map((item) => {
              const guideInfo = EXERCISE_DATABASE.find(e => e.id === item.exerciseId);
              const isDone = item.isCompleted;
              const isDistRun = isDistanceTimeRunningExercise(item.exerciseId);
              const stepVal = item.unit === '초' ? 5 : 1;
              const totalVolume = item.targetSets * item.targetRepsOrTime;
              const distKm = item.targetDistanceKm ?? (item.exerciseId === 'running-tempo-run-buildup' ? 2.5 : 2.0);
              const timeMin = item.targetTimeMinutes ?? Math.max(1, Math.round((item.targetRepsOrTime || 900) / 60));
              const paceSecPerKm = distKm > 0 ? Math.round((timeMin * 60) / distKm) : 0;
              const paceStr = paceSecPerKm > 0 ? `${Math.floor(paceSecPerKm / 60)}'${String(paceSecPerKm % 60).padStart(2, '0')}"` : "--'--\"";

              return (
                <div
                  key={item.id}
                  className={`bg-[#14213D] rounded-3xl p-5 border transition flex flex-col justify-between shadow-xl space-y-4 ${
                    isDone
                      ? 'border-emerald-500/40 bg-gradient-to-b from-[#14213D] to-emerald-950/20'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Row: Category, Date & Status */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#0B132B] text-[#00B4D8] border border-slate-800">
                          {getCategoryLabel(item.category)}
                        </span>
                        <span className="text-[10px] font-mono font-bold px-2 py-1 rounded-lg bg-slate-800/80 text-slate-300">
                          {item.plannedDate || '날짜 미지정'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {isDone ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" /> 완료됨
                          </span>
                        ) : isDistRun ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-slate-400">
                            목표 {distKm}km
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-800 text-slate-400">
                            {item.completedSets || 0}/{item.targetSets}세트
                          </span>
                        )}
                        {isDone && (
                          <button
                            type="button"
                            onClick={() => handleResetItemCompletion(item.id)}
                            className="p-1 rounded-md text-slate-400 hover:text-amber-300 transition"
                            title="완료 상태 초기화"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveExercise(item.id)}
                          className="p-1 rounded-md text-slate-500 hover:text-rose-400 transition"
                          title="플랜에서 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="text-base font-bold text-white line-clamp-1">
                        {item.exerciseName}
                      </h3>
                      {guideInfo && (
                        <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                          {guideInfo.description}
                        </p>
                      )}
                    </div>

                    {/* Manual Adjustable Controls */}
                    {isDistRun ? (
                      <div className="space-y-2.5 p-3 rounded-2xl bg-[#0B132B] border border-slate-800 text-xs">
                        {/* Target Distance (km) */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-400">목표 거리 (km)</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateExerciseField(item.id, {
                                  targetDistanceKm: Math.max(0.5, Number((distKm - 0.5).toFixed(2))),
                                })
                              }
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                              title="-0.5km"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={0.1}
                              max={100}
                              step={0.1}
                              value={distKm}
                              onChange={(e) =>
                                handleUpdateExerciseField(item.id, {
                                  targetDistanceKm: Number(e.target.value),
                                })
                              }
                              className="w-14 bg-[#14213D] border border-slate-700 rounded-lg py-1 text-center font-mono font-bold text-white outline-none focus:border-[#00B4D8]"
                            />
                            <span className="text-[11px] text-slate-400 w-6">km</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateExerciseField(item.id, {
                                  targetDistanceKm: Math.min(100, Number((distKm + 0.5).toFixed(2))),
                                })
                              }
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                              title="+0.5km"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Target Time (minutes) */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-400">목표 시간 (분)</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateExerciseField(item.id, {
                                  targetTimeMinutes: Math.max(1, timeMin - 1),
                                })
                              }
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                              title="-1분"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={300}
                              value={timeMin}
                              onChange={(e) =>
                                handleUpdateExerciseField(item.id, {
                                  targetTimeMinutes: Number(e.target.value),
                                })
                              }
                              className="w-14 bg-[#14213D] border border-slate-700 rounded-lg py-1 text-center font-mono font-bold text-[#00B4D8] outline-none focus:border-[#00B4D8]"
                            />
                            <span className="text-[11px] text-slate-400 w-6">분</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateExerciseField(item.id, {
                                  targetTimeMinutes: Math.min(300, timeMin + 1),
                                })
                              }
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                              title="+1분"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Date */}
                        <div className="pt-1.5 border-t border-slate-800">
                          <label className="text-[10px] text-slate-500 block mb-0.5">계획 날짜 변경</label>
                          <input
                            type="date"
                            value={item.plannedDate || selectedDate}
                            onChange={(e) =>
                              handleUpdateExerciseField(item.id, { plannedDate: e.target.value })
                            }
                            className="w-full bg-[#14213D] border border-slate-700 rounded-lg px-2 py-1 font-mono font-bold text-slate-200 text-[11px] outline-none focus:border-[#00B4D8]"
                          />
                        </div>

                        {/* Running Target Preview */}
                        <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">러닝 목표</span>
                          <span className="font-mono font-black text-emerald-400">
                            {distKm}km · {timeMin}분 (페이스 {paceStr}/km)
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 p-3 rounded-2xl bg-[#0B132B] border border-slate-800 text-xs">
                        {/* Sets Stepper */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-400">목표 세트 수</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleUpdateExerciseField(item.id, { targetSets: item.targetSets - 1 })}
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                              title="세트 -1"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={item.targetSets}
                              onChange={(e) => handleUpdateExerciseField(item.id, { targetSets: Number(e.target.value) })}
                              className="w-12 bg-[#14213D] border border-slate-700 rounded-lg py-1 text-center font-mono font-bold text-white outline-none focus:border-[#00B4D8]"
                            />
                            <span className="text-[11px] text-slate-400 w-6">세트</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateExerciseField(item.id, { targetSets: item.targetSets + 1 })}
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                              title="세트 +1"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Reps/Time Stepper */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-400">
                            세트당 목표 ({item.unit})
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateExerciseField(item.id, {
                                  targetRepsOrTime: item.targetRepsOrTime - stepVal,
                                })
                              }
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                              title={`-${stepVal}${item.unit}`}
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={3600}
                              value={item.targetRepsOrTime}
                              onChange={(e) =>
                                handleUpdateExerciseField(item.id, {
                                  targetRepsOrTime: Number(e.target.value),
                                })
                              }
                              className="w-12 bg-[#14213D] border border-slate-700 rounded-lg py-1 text-center font-mono font-bold text-[#00B4D8] outline-none focus:border-[#00B4D8]"
                            />
                            <span className="text-[11px] text-slate-400 w-6">{item.unit}</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateExerciseField(item.id, {
                                  targetRepsOrTime: item.targetRepsOrTime + stepVal,
                                })
                              }
                              className="w-7 h-7 rounded-lg bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                              title={`+${stepVal}${item.unit}`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Rest Seconds & Date */}
                        <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-800">
                          <div>
                            <label className="text-[10px] text-slate-500 block mb-0.5">세트 간 휴식(초)</label>
                            <input
                              type="number"
                              min={0}
                              max={300}
                              step={5}
                              value={item.restSeconds}
                              onChange={(e) =>
                                handleUpdateExerciseField(item.id, { restSeconds: Number(e.target.value) })
                              }
                              className="w-full bg-[#14213D] border border-slate-700 rounded-lg px-2 py-1 text-center font-mono font-bold text-amber-300 text-[11px] outline-none focus:border-[#00B4D8]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 block mb-0.5">계획 날짜 변경</label>
                            <input
                              type="date"
                              value={item.plannedDate || selectedDate}
                              onChange={(e) =>
                                handleUpdateExerciseField(item.id, { plannedDate: e.target.value })
                              }
                              className="w-full bg-[#14213D] border border-slate-700 rounded-lg px-2 py-1 font-mono font-bold text-slate-200 text-[11px] outline-none focus:border-[#00B4D8]"
                            />
                          </div>
                        </div>

                        {/* Total Planned Volume Preview */}
                        <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">총 계획 운동량</span>
                          <span className="font-mono font-black text-emerald-400">
                            {item.targetSets}세트 × {item.targetRepsOrTime}{item.unit} = 총 {totalVolume}{item.unit}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Link Action Button to Workout Measurement / Result Input Dashboard */}
                  {onNavigateToTracker && (
                    <div className="pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateToTracker({
                            exerciseId: item.exerciseId,
                            date: item.plannedDate || selectedDate,
                            plannedItemId: item.id,
                            preferredMode: 'result-input',
                          })
                        }
                        className={`w-full py-2.5 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition shadow-lg touch-press-scale ${
                          isDone
                            ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/40'
                            : 'bg-[#00B4D8] hover:bg-[#00B4D8]/90 text-[#0B132B] shadow-[#00B4D8]/20'
                        }`}
                      >
                        <ClipboardEdit className="w-4 h-4" />
                        <span>{isDone ? '추가 측정 결과 입력하기' : '측정 결과 입력하러 가기'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Legacy undated exercises banner if any exist */}
        {undatedExercises.length > 0 && (
          <div className="bg-[#14213D]/60 border border-slate-800 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-300">
                날짜 미지정 운동 계획 ({undatedExercises.length}건)
              </span>
              <button
                type="button"
                onClick={() => {
                  const updated = plan.exercises.map(ex =>
                    ex.plannedDate ? ex : { ...ex, plannedDate: selectedDate, dayOfWeek: getWeekdayLabel(selectedDate) }
                  );
                  handleSavePlan({ ...plan, exercises: updated }, `날짜 미지정 종목을 ${selectedDate}로 일괄 배정했습니다.`);
                }}
                className="text-[11px] font-bold px-3 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 transition"
              >
                선택 날짜({selectedDate})로 모두 배정하기
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {undatedExercises.map(u => (
                <span key={u.id} className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0B132B] border border-slate-800 text-slate-300">
                  {u.exerciseName} (
                  {isDistanceTimeRunningExercise(u.exerciseId)
                    ? `${u.targetDistanceKm || 2}km · ${u.targetTimeMinutes || Math.round((u.targetRepsOrTime || 900) / 60)}분`
                    : `${u.targetSets}세트 × ${u.targetRepsOrTime}${u.unit}`}
                  )
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ================= Add Exercise Modal (With Date & Manual Sets/Reps Setup) ================= */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#14213D] border border-slate-700 w-full max-w-2xl rounded-3xl p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-black text-white">날짜별 운동 계획 종목 추가</h3>
                <p className="text-xs text-slate-400">
                  종목을 선택하고 날짜, 세트 수, 목표 개수/시간을 직접 설정한 뒤 계획에 저장하세요
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step 2: Customize Selected Exercise Form */}
            {draftExercise && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#0B132B] border-2 border-emerald-500/50 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      선택된 종목 세부 설정
                    </span>
                    <h4 className="text-base font-black text-white mt-1">{draftExercise.name}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftExercise(null)}
                    className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded-lg bg-slate-800"
                  >
                    다른 종목 선택
                  </button>
                </div>

                {isDistanceTimeRunningExercise(draftExercise.id) ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="text-slate-400 font-bold block mb-1">계획 날짜</label>
                        <input
                          type="date"
                          value={draftDate}
                          onChange={(e) => setDraftDate(e.target.value)}
                          className="w-full bg-[#14213D] border border-slate-700 text-white rounded-xl px-3 py-2 font-mono font-bold outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div>
                        <label className="text-slate-400 font-bold block mb-1">목표 키로수 (km)</label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDraftDistanceKm(Math.max(0.5, Number((draftDistanceKm - 0.5).toFixed(2))))}
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={0.1}
                            max={100}
                            step={0.1}
                            value={draftDistanceKm}
                            onChange={(e) => setDraftDistanceKm(Number(e.target.value))}
                            className="flex-1 bg-[#14213D] border border-slate-700 text-white rounded-xl py-2 text-center font-mono font-black outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            onClick={() => setDraftDistanceKm(Math.min(100, Number((draftDistanceKm + 0.5).toFixed(2))))}
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-slate-400 font-bold block mb-1">목표 시간 (분)</label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDraftTimeMinutes(Math.max(1, draftTimeMinutes - 1))}
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={300}
                            value={draftTimeMinutes}
                            onChange={(e) => setDraftTimeMinutes(Number(e.target.value))}
                            className="flex-1 bg-[#14213D] border border-slate-700 text-[#00B4D8] rounded-xl py-2 text-center font-mono font-black outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            onClick={() => setDraftTimeMinutes(Math.min(300, draftTimeMinutes + 1))}
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
                      <div className="text-xs text-slate-300">
                        목표 설정:{' '}
                        <strong className="text-emerald-400 font-mono">
                          {Math.max(0.1, draftDistanceKm)}km · {Math.max(1, draftTimeMinutes)}분 목표
                        </strong>
                      </div>
                      <button
                        type="button"
                        id="confirm-add-planned-exercise-btn"
                        onClick={handleConfirmAddExercise}
                        className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-500 text-[#0B132B] font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 transition"
                      >
                        <Check className="w-4 h-4" />
                        <span>이 설정으로 계획에 추가하기</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="text-slate-400 font-bold block mb-1">계획 날짜</label>
                        <input
                          type="date"
                          value={draftDate}
                          onChange={(e) => setDraftDate(e.target.value)}
                          className="w-full bg-[#14213D] border border-slate-700 text-white rounded-xl px-3 py-2 font-mono font-bold outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div>
                        <label className="text-slate-400 font-bold block mb-1">세트 간 휴식 시간 (초)</label>
                        <input
                          type="number"
                          min={0}
                          max={300}
                          step={5}
                          value={draftRestSeconds}
                          onChange={(e) => setDraftRestSeconds(Number(e.target.value))}
                          className="w-full bg-[#14213D] border border-slate-700 text-amber-300 rounded-xl px-3 py-2 font-mono font-bold outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div>
                        <label className="text-slate-400 font-bold block mb-1">목표 세트 수 (수동 조절)</label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDraftSets(Math.max(1, draftSets - 1))}
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={draftSets}
                            onChange={(e) => setDraftSets(Number(e.target.value))}
                            className="flex-1 bg-[#14213D] border border-slate-700 text-white rounded-xl py-2 text-center font-mono font-black outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            onClick={() => setDraftSets(Math.min(20, draftSets + 1))}
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="text-slate-400 font-bold block mb-1">
                          세트당 목표 개수/시간 ({draftExercise.unit})
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setDraftRepsOrTime(Math.max(1, draftRepsOrTime - (draftExercise.unit === '초' ? 5 : 1)))
                            }
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={3600}
                            value={draftRepsOrTime}
                            onChange={(e) => setDraftRepsOrTime(Number(e.target.value))}
                            className="flex-1 bg-[#14213D] border border-slate-700 text-[#00B4D8] rounded-xl py-2 text-center font-mono font-black outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraftRepsOrTime(Math.min(3600, draftRepsOrTime + (draftExercise.unit === '초' ? 5 : 1)))
                            }
                            className="w-9 h-9 rounded-xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800">
                      <div className="text-xs text-slate-300">
                        총 계획량:{' '}
                        <strong className="text-emerald-400 font-mono">
                          {Math.max(1, draftSets)}세트 × {Math.max(1, draftRepsOrTime)}{draftExercise.unit} ={' '}
                          {Math.max(1, draftSets) * Math.max(1, draftRepsOrTime)}{draftExercise.unit}
                        </strong>
                      </div>
                      <button
                        type="button"
                        id="confirm-add-planned-exercise-btn"
                        onClick={handleConfirmAddExercise}
                        className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-500 text-[#0B132B] font-black text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/20 transition"
                      >
                        <Check className="w-4 h-4" />
                        <span>이 설정으로 계획에 추가하기</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 1: Date bar + Search & Category Filter */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="운동 종목 이름, 부위, PAPS 영역 검색..."
                  value={exerciseSearch}
                  onChange={(e) => setExerciseSearch(e.target.value)}
                  className="sm:col-span-2 w-full bg-[#0B132B] border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00B4D8]"
                />
                <input
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full bg-[#0B132B] border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white outline-none focus:border-[#00B4D8]"
                  title="추가할 날짜"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs font-bold">
                {[
                  { id: 'all', label: '전체' },
                  { id: 'strength', label: '맨몸 5대 부위' },
                  { id: 'chinningdipping', label: '치닝디핑' },
                  { id: 'kettlebell', label: '캐틀벨' },
                  { id: 'medicineball', label: '메디신볼' },
                  { id: 'battlerope', label: '홈트 배틀로프' },
                  { id: 'interval', label: '인터벌 훈련' },
                  { id: 'cardio', label: '심폐지구력 (러닝·달리기)' },
                  { id: 'flexibility', label: '유연성' },
                ].map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition ${
                      selectedCategoryFilter === cat.id
                        ? 'bg-[#00B4D8] text-[#0B132B]'
                        : 'bg-[#0B132B] text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Database List */}
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {filteredDatabase.map(ex => {
                const isAlreadyOnDate = plan.exercises.some(
                  e => e.exerciseId === ex.id && e.plannedDate === draftDate
                );
                const isSelectedDraft = draftExercise?.id === ex.id;
                const isExDistRun = isDistanceTimeRunningExercise(ex.id);

                return (
                  <div
                    key={ex.id}
                    className={`p-3.5 rounded-2xl bg-[#0B132B] border flex items-center justify-between gap-3 transition ${
                      isSelectedDraft
                        ? 'border-emerald-400 ring-1 ring-emerald-400/50'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-[#00B4D8]">
                          {ex.targetPaps}
                        </span>
                        <h4 className="text-xs font-bold text-white">{ex.name}</h4>
                        {isAlreadyOnDate && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                            {draftDate} 등록됨
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1">{ex.description}</p>
                      <div className="text-[10px] text-slate-500">
                        {isExDistRun
                          ? `기본 권장: ${ex.id === 'running-tempo-run-buildup' ? '2.5km' : '2.0km'} · ${Math.round((ex.defaultGoal || 900) / 60)}분 • ${ex.difficulty}`
                          : `기본 권장: 3세트 × ${ex.defaultGoal}${ex.unit} • ${ex.difficulty}`}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectDraftExercise(ex)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 transition ${
                        isSelectedDraft
                          ? 'bg-emerald-400 text-[#0B132B]'
                          : 'bg-[#00B4D8] text-[#0B132B] hover:bg-[#00B4D8]/90 shadow-md shadow-[#00B4D8]/20'
                      }`}
                    >
                      {isSelectedDraft ? '설정 중' : '선택·설정'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
