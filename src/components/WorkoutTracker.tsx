import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Volume2, 
  VolumeX, 
  CloudCheck,
  Send,
  Plus,
  Minus,
  Maximize2,
  ChevronDown,
  Calendar,
  ClipboardEdit,
  Trash2,
  AlertCircle,
  BookOpen,
  Camera,
  Image as ImageIcon,
  X
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ExerciseGuide, PlannedExercise, Student, StudentWorkoutPlan, WorkoutLog } from '../types';
import { EXERCISE_DATABASE } from '../data/exercises';
import {
  addWorkoutLog,
  deleteWorkoutLog,
  getAppConfig,
  getLocalDateString,
  getStoredWorkoutLogs,
  getStudentWorkoutPlan,
  isDistanceTimeRunningExercise,
  isRecordForStudent,
  recordPlannedExerciseResult,
} from '../services/dataService';
import { playSuccessFanfare } from '../utils/audioFeedback';

function compressProofImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = () => reject(new Error('이미지 파일을 불러올 수 없습니다.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

interface WorkoutTrackerProps {
  student: Student;
  logs?: WorkoutLog[];
  preSelectedExerciseId?: string;
  preSelectedDate?: string;
  preSelectedPlannedItemId?: string;
  preferredMode?: 'result-input' | 'standard' | 'running-gps';
  onWorkoutCompleted?: (log: WorkoutLog) => void;
  onLogDeleted?: (logId: string) => void;
  onNavigateBack?: () => void;
}

export const WorkoutTracker: React.FC<WorkoutTrackerProps> = ({
  student,
  logs: propLogs,
  preSelectedExerciseId,
  preSelectedDate,
  preSelectedPlannedItemId,
  onWorkoutCompleted,
  onLogDeleted,
  onNavigateBack,
}) => {
  const todayStr = getLocalDateString();

  const [selectedExercise, setSelectedExercise] = useState<ExerciseGuide>(() => {
    if (preSelectedExerciseId) {
      const found = EXERCISE_DATABASE.find(e => e.id === preSelectedExerciseId);
      if (found) return found;
    }
    return EXERCISE_DATABASE[0];
  });

  // Result Input & Date States
  const [resultDate, setResultDate] = useState<string>(preSelectedDate || todayStr);
  const [studentPlan, setStudentPlan] = useState<StudentWorkoutPlan | null>(() => getStudentWorkoutPlan(student));
  const [linkedPlannedItemId, setLinkedPlannedItemId] = useState<string | null>(preSelectedPlannedItemId || null);
  const [resultSets, setResultSets] = useState<number>(3);
  const [resultPerSet, setResultPerSet] = useState<number>(() => selectedExercise.defaultGoal || 15);
  const [manualTotalValue, setManualTotalValue] = useState<number | null>(null);
  const [runDistanceKm, setRunDistanceKm] = useState<number>(2.0);
  const [runElapsedMinutes, setRunElapsedMinutes] = useState<number>(15);
  const [runElapsedSeconds, setRunElapsedSeconds] = useState<number>(0);
  const [proofPhotoDataUrl, setProofPhotoDataUrl] = useState<string | null>(null);
  const [proofPhotoName, setProofPhotoName] = useState<string>('');
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);
  const [previewPhotoLog, setPreviewPhotoLog] = useState<WorkoutLog | null>(null);
  const [showAllDatesHistory, setShowAllDatesHistory] = useState<boolean>(false);
  const [localLogs, setLocalLogs] = useState<WorkoutLog[]>(() => propLogs || getStoredWorkoutLogs());
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [gasSyncStatus, setGasSyncStatus] = useState<'pending' | 'synced' | 'none'>('none');
  const [fullscreenMode, setFullscreenMode] = useState<boolean>(false);

  // Keep logs synced with props
  useEffect(() => {
    if (propLogs) {
      setLocalLogs(propLogs);
    } else {
      setLocalLogs(getStoredWorkoutLogs());
    }
  }, [propLogs]);

  // Reload plan & prefill when student or prefill props change
  useEffect(() => {
    const freshPlan = getStudentWorkoutPlan(student);
    setStudentPlan(freshPlan);

    if (preSelectedDate) {
      setResultDate(preSelectedDate);
    }

    if (preSelectedExerciseId) {
      const foundEx = EXERCISE_DATABASE.find(e => e.id === preSelectedExerciseId);
      if (foundEx) {
        setSelectedExercise(foundEx);
        setResultPerSet(foundEx.defaultGoal || 15);
        if (isDistanceTimeRunningExercise(foundEx.id)) {
          setRunDistanceKm(foundEx.id === 'running-tempo-run-buildup' ? 2.5 : 2.0);
          setRunElapsedMinutes(Math.max(1, Math.round((foundEx.defaultGoal || 900) / 60)));
          setRunElapsedSeconds(0);
        }
      }
    }

    if (preSelectedPlannedItemId && freshPlan) {
      const planned = freshPlan.exercises.find(e => e.id === preSelectedPlannedItemId);
      if (planned) {
        setLinkedPlannedItemId(planned.id);
        setResultSets(planned.targetSets);
        setResultPerSet(planned.targetRepsOrTime);
        setManualTotalValue(null);
        if (isDistanceTimeRunningExercise(planned.exerciseId)) {
          setRunDistanceKm(planned.targetDistanceKm ?? (planned.exerciseId === 'running-tempo-run-buildup' ? 2.5 : 2.0));
          setRunElapsedMinutes(planned.targetTimeMinutes ?? Math.max(1, Math.round((planned.targetRepsOrTime || 900) / 60)));
          setRunElapsedSeconds(0);
        }
        const matchEx = EXERCISE_DATABASE.find(e => e.id === planned.exerciseId);
        if (matchEx) setSelectedExercise(matchEx);
      }
    } else {
      setLinkedPlannedItemId(null);
    }

    setProofPhotoDataUrl(null);
    setProofPhotoName('');
    setSaveSuccess(false);
    setErrorNotice(null);
  }, [student.id, preSelectedExerciseId, preSelectedDate, preSelectedPlannedItemId]);
  // Helper formatting functions
  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) {
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatPace = (secondsPerKm: number) => {
    if (!secondsPerKm || !isFinite(secondsPerKm) || secondsPerKm <= 0 || secondsPerKm > 3600) {
      return "--'--\"";
    }
    const mins = Math.floor(secondsPerKm / 60);
    const secs = Math.floor(secondsPerKm % 60);
    return `${mins}'${secs.toString().padStart(2, '0')}"`;
  };

  // Proof Photo Upload Handler (Compresses image for Firestore 1MB safety)
  const handleProofPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorNotice('이미지 파일(JPG, PNG 등)만 첨부할 수 있습니다.');
      return;
    }

    setErrorNotice(null);
    setIsCompressingPhoto(true);
    try {
      const compressedDataUrl = await compressProofImage(file);
      setProofPhotoDataUrl(compressedDataUrl);
      setProofPhotoName(file.name);
    } catch (err) {
      console.error(err);
      setErrorNotice('인증 사진 처리 중 오류가 발생했습니다. 다른 사진을 선택해 주세요.');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  // Direct Measurement Result Entry Save Handler
  const isSelectedDistRun = isDistanceTimeRunningExercise(selectedExercise.id);
  const totalRunElapsedSec = Math.max(0, Math.round((Number(runElapsedMinutes) || 0) * 60 + (Number(runElapsedSeconds) || 0)));
  const computedTotalResult = Math.max(1, resultSets) * Math.max(1, resultPerSet);
  const finalTotalResult = manualTotalValue !== null ? Math.max(0, manualTotalValue) : computedTotalResult;

  const handleSaveManualResult = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorNotice(null);

    if (isSelectedDistRun) {
      if (!runDistanceKm || runDistanceKm <= 0) {
        setErrorNotice('뛴 거리(km)를 0보다 큰 값으로 입력해 주세요.');
        return;
      }
      if (totalRunElapsedSec <= 0) {
        setErrorNotice('소요 시간(분/초)을 1초 이상 입력해 주세요.');
        return;
      }
      if (!proofPhotoDataUrl) {
        setErrorNotice('러닝 인증 사진을 첨부해 주세요 (필수 제출).');
        return;
      }
    } else if (finalTotalResult <= 0) {
      setErrorNotice('측정 결과 값은 1 이상이어야 합니다.');
      return;
    }

    setIsSaving(true);
    setSaveSuccess(false);

    try {
      const config = getAppConfig();
      const hasGas = !!config.gasWebhookUrl;
      setGasSyncStatus(hasGas ? 'pending' : 'none');

      let savedLog: WorkoutLog;

      if (isSelectedDistRun) {
        const cleanDistKm = Number(Number(runDistanceKm).toFixed(2));
        const runSummary = `${cleanDistKm}km · 소요시간 ${formatTime(totalRunElapsedSec)} 완주`;

        if (linkedPlannedItemId) {
          const res = await recordPlannedExerciseResult(
            student,
            linkedPlannedItemId,
            1,
            totalRunElapsedSec,
            resultDate,
            runSummary,
            {
              distanceKm: cleanDistKm,
              proofPhotoDataUrl: proofPhotoDataUrl || undefined,
              proofPhotoName: proofPhotoName || undefined,
            }
          );
          if (res) {
            savedLog = res.log;
            setStudentPlan(res.updatedPlan);
          } else {
            savedLog = await addWorkoutLog({
              studentId: student.id,
              studentName: student.name,
              schoolType: student.schoolType,
              grade: student.grade,
              classNum: student.classNum,
              number: student.number,
              gender: student.gender,
              exerciseId: selectedExercise.id,
              exerciseName: selectedExercise.name,
              category: selectedExercise.category,
              recordType: 'timer',
              value: totalRunElapsedSec,
              unit: '초',
              distanceKm: cleanDistKm,
              proofPhotoDataUrl: proofPhotoDataUrl || undefined,
              proofPhotoName: proofPhotoName || undefined,
              dateFormatted: resultDate,
              durationSeconds: totalRunElapsedSec,
              notes: runSummary,
            });
          }
        } else {
          savedLog = await addWorkoutLog({
            studentId: student.id,
            studentName: student.name,
            schoolType: student.schoolType,
            grade: student.grade,
            classNum: student.classNum,
            number: student.number,
            gender: student.gender,
            exerciseId: selectedExercise.id,
            exerciseName: selectedExercise.name,
            category: selectedExercise.category,
            recordType: 'timer',
            value: totalRunElapsedSec,
            unit: '초',
            distanceKm: cleanDistKm,
            proofPhotoDataUrl: proofPhotoDataUrl || undefined,
            proofPhotoName: proofPhotoName || undefined,
            dateFormatted: resultDate,
            durationSeconds: totalRunElapsedSec,
            notes: runSummary,
          });
        }
      } else {
        const defaultSummary = `${resultSets}세트 × ${resultPerSet}${selectedExercise.unit} (총 ${finalTotalResult}${selectedExercise.unit})`;
        if (linkedPlannedItemId) {
          const res = await recordPlannedExerciseResult(
            student,
            linkedPlannedItemId,
            resultSets,
            finalTotalResult,
            resultDate,
            defaultSummary
          );
          if (res) {
            savedLog = res.log;
            setStudentPlan(res.updatedPlan);
          } else {
            savedLog = await addWorkoutLog({
              studentId: student.id,
              studentName: student.name,
              schoolType: student.schoolType,
              grade: student.grade,
              classNum: student.classNum,
              number: student.number,
              gender: student.gender,
              exerciseId: selectedExercise.id,
              exerciseName: selectedExercise.name,
              category: selectedExercise.category,
              recordType: selectedExercise.mode,
              value: finalTotalResult,
              unit: selectedExercise.unit,
              setsCompleted: resultSets,
              dateFormatted: resultDate,
              durationSeconds:
                selectedExercise.mode === 'timer' ? finalTotalResult : Math.max(finalTotalResult * 2, 30),
              notes: defaultSummary,
            });
          }
        } else {
          savedLog = await addWorkoutLog({
            studentId: student.id,
            studentName: student.name,
            schoolType: student.schoolType,
            grade: student.grade,
            classNum: student.classNum,
            number: student.number,
            gender: student.gender,
            exerciseId: selectedExercise.id,
            exerciseName: selectedExercise.name,
            category: selectedExercise.category,
            recordType: selectedExercise.mode,
            value: finalTotalResult,
            unit: selectedExercise.unit,
            setsCompleted: resultSets,
            dateFormatted: resultDate,
            durationSeconds:
              selectedExercise.mode === 'timer' ? finalTotalResult : Math.max(finalTotalResult * 2, 30),
            notes: defaultSummary,
          });
        }
      }

      try {
        confetti({
          particleCount: 70,
          spread: 65,
          origin: { y: 0.65 },
          colors: ['#00B4D8', '#10B981', '#FFD166'],
        });
      } catch {
        /* ignore */
      }

      if (soundEnabled) playSuccessFanfare();

      setSaveSuccess(true);
      setGasSyncStatus(hasGas ? 'synced' : 'none');
      setLocalLogs(prev => [savedLog, ...prev.filter(l => l.id !== savedLog.id)]);
      setManualTotalValue(null);
      setProofPhotoDataUrl(null);
      setProofPhotoName('');

      if (onWorkoutCompleted) {
        onWorkoutCompleted(savedLog);
      }
    } catch (err) {
      console.error(err);
      setErrorNotice('측정 결과 저장 중 문제가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectPlannedItem = (item: PlannedExercise) => {
    setLinkedPlannedItemId(item.id);
    setResultSets(item.targetSets);
    setResultPerSet(item.targetRepsOrTime);
    setManualTotalValue(null);
    setProofPhotoDataUrl(null);
    setProofPhotoName('');
    setSaveSuccess(false);
    setErrorNotice(null);
    if (isDistanceTimeRunningExercise(item.exerciseId)) {
      setRunDistanceKm(item.targetDistanceKm ?? (item.exerciseId === 'running-tempo-run-buildup' ? 2.5 : 2.0));
      setRunElapsedMinutes(item.targetTimeMinutes ?? Math.max(1, Math.round((item.targetRepsOrTime || 900) / 60)));
      setRunElapsedSeconds(0);
    }
    const matchedEx = EXERCISE_DATABASE.find(e => e.id === item.exerciseId);
    if (matchedEx) setSelectedExercise(matchedEx);
  };

  const handleDeleteResultLog = (logId: string) => {
    deleteWorkoutLog(logId);
    setLocalLogs(prev => prev.filter(l => l.id !== logId));
    if (onLogDeleted) onLogDeleted(logId);
  };

  // Planned exercises for selected date + undated fallback
  const plannedForDate = (studentPlan?.exercises || []).filter(
    e => e.plannedDate === resultDate || !e.plannedDate
  );

  // Student logs filtered for display
  const studentAllLogs = localLogs.filter(l => isRecordForStudent(l, student));
  const displayedLogs = showAllDatesHistory
    ? studentAllLogs
    : studentAllLogs.filter(l => (l.dateFormatted || l.timestamp.split('T')[0]) === resultDate);

  return (
    <div className={`max-w-5xl mx-auto px-4 py-6 space-y-5 ${fullscreenMode ? 'fixed inset-0 z-50 bg-[#0B132B] overflow-y-auto' : ''}`}>
      {/* Measurement & Result Input Dashboard Header */}
      <div className="bg-gradient-to-r from-[#14213D] via-[#1E3A5F] to-[#0B132B] border border-[#1E3A5F] rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00B4D8]/15 border border-[#00B4D8]/30 text-[#00B4D8] text-xs font-bold">
            <ClipboardEdit className="w-3.5 h-3.5" />
            <span>측정 결과 직접 입력 대시보드</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            {student.name} 학생의 운동 측정·결과 입력
          </h1>
          <p className="text-xs text-slate-300">
            날짜별 운동 계획에 맞춰 세트·개수·시간 및 달리기 측정 결과를 직접 입력하여 저장하세요.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onNavigateBack && (
            <button
              type="button"
              onClick={onNavigateBack}
              className="px-3.5 py-2 rounded-xl bg-[#0B132B] border border-slate-700 text-slate-300 hover:text-white text-xs font-bold transition"
            >
              돌아가기
            </button>
          )}
          <button
            id="sound-toggle-btn"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2.5 rounded-xl border transition ${
              soundEnabled
                ? 'bg-[#00B4D8]/15 border-[#00B4D8]/40 text-[#00B4D8]'
                : 'bg-[#0B132B] border-slate-800 text-slate-500'
            }`}
            title={soundEnabled ? '효과음 켜짐' : '효과음 꺼짐'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            id="fullscreen-toggle-btn"
            onClick={() => setFullscreenMode(!fullscreenMode)}
            className="p-2.5 rounded-xl bg-[#0B132B] border border-slate-800 text-slate-300 hover:text-white"
            title="전체화면 모드"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline Error Banner */}
      {errorNotice && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* DIRECT RESULT INPUT (날짜별 측정 결과 입력) */}
      <div className="space-y-6">
          <form
            onSubmit={handleSaveManualResult}
            className="bg-[#14213D] border border-slate-700/80 rounded-3xl p-5 sm:p-7 shadow-xl space-y-5"
          >
            {/* Date & Planned Exercise Picker */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  측정 날짜 선택
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="result-input-date"
                    type="date"
                    value={resultDate}
                    onChange={(e) => {
                      if (e.target.value) setResultDate(e.target.value);
                    }}
                    className="w-full bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setResultDate(todayStr)}
                    className="px-3 py-2.5 rounded-xl bg-[#0B132B] border border-slate-700 text-xs font-bold text-[#00B4D8] hover:border-[#00B4D8] whitespace-nowrap"
                  >
                    오늘
                  </button>
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  측정 운동 종목 선택
                </label>
                <div className="relative">
                  <select
                    id="result-exercise-select"
                    value={selectedExercise.id}
                    onChange={(e) => {
                      const item = EXERCISE_DATABASE.find(x => x.id === e.target.value);
                      if (item) {
                        setSelectedExercise(item);
                        setLinkedPlannedItemId(null);
                        setResultPerSet(item.defaultGoal || 15);
                        setManualTotalValue(null);
                        setProofPhotoDataUrl(null);
                        setProofPhotoName('');
                        setErrorNotice(null);
                        setSaveSuccess(false);
                        if (isDistanceTimeRunningExercise(item.id)) {
                          setRunDistanceKm(item.id === 'running-tempo-run-buildup' ? 2.5 : 2.0);
                          setRunElapsedMinutes(Math.max(1, Math.round((item.defaultGoal || 900) / 60)));
                          setRunElapsedSeconds(0);
                        }
                      }
                    }}
                    className="w-full bg-[#0B132B] text-white text-sm font-bold py-2.5 px-3.5 pr-9 rounded-xl border border-slate-700 outline-none appearance-none cursor-pointer focus:border-[#00B4D8]"
                  >
                    {EXERCISE_DATABASE.map(ex => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.unit} 기준 • {ex.targetPaps})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Load from Planned Exercises for selected Date */}
            <div className="bg-[#0B132B]/80 border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{resultDate} 계획된 운동 불러오기 ({plannedForDate.length}종목)</span>
                </span>
                {linkedPlannedItemId && (
                  <button
                    type="button"
                    onClick={() => setLinkedPlannedItemId(null)}
                    className="text-[11px] text-slate-400 hover:text-white underline"
                  >
                    계획 연동 해제 (자유 입력)
                  </button>
                )}
              </div>

              {plannedForDate.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  {resultDate}에 등록된 운동 계획이 없습니다. 위 드롭다운에서 자유롭게 운동 종목을 선택해 측정 결과를 입력할 수 있습니다.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {plannedForDate.map(pItem => {
                    const isLinked = linkedPlannedItemId === pItem.id;
                    const isPlannedDistRun = isDistanceTimeRunningExercise(pItem.exerciseId);
                    return (
                      <button
                        key={pItem.id}
                        type="button"
                        onClick={() => handleSelectPlannedItem(pItem)}
                        className={`px-3 py-2 rounded-xl border text-left text-xs transition flex items-center gap-2 ${
                          isLinked
                            ? 'bg-emerald-500/20 border-emerald-400 text-white font-bold shadow-md shadow-emerald-500/10'
                            : 'bg-[#14213D] border-slate-700 text-slate-300 hover:border-[#00B4D8]'
                        }`}
                      >
                        <span>
                          {pItem.exerciseName} (
                          {isPlannedDistRun
                            ? `${pItem.targetDistanceKm || 2}km · ${pItem.targetTimeMinutes || Math.round((pItem.targetRepsOrTime || 900) / 60)}분`
                            : `${pItem.targetSets}세트 × ${pItem.targetRepsOrTime}${pItem.unit}`}
                          )
                        </span>
                        {pItem.isCompleted && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Measurement Input Area: Distance+Time+Photo for GPS/Tempo Running vs Sets+Reps for Others */}
            {isSelectedDistRun ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Distance Ran (km) */}
                  <div className="bg-[#0B132B] p-4 rounded-2xl border border-slate-800 space-y-2">
                    <label className="text-xs font-bold text-slate-300 block">뛴 거리 (km)</label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRunDistanceKm(Math.max(0.1, Number((runDistanceKm - 0.5).toFixed(2))))}
                        className="w-10 h-10 rounded-xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        id="result-run-distance-input"
                        type="number"
                        step="0.01"
                        min={0.01}
                        max={100}
                        value={runDistanceKm}
                        onChange={(e) => setRunDistanceKm(Math.max(0, Number(e.target.value)))}
                        className="flex-1 bg-[#14213D] border border-slate-700 rounded-xl py-2 text-center text-lg font-black font-mono text-white outline-none focus:border-[#00B4D8]"
                      />
                      <span className="text-xs font-bold text-slate-400">km</span>
                      <button
                        type="button"
                        onClick={() => setRunDistanceKm(Math.min(100, Number((runDistanceKm + 0.5).toFixed(2))))}
                        className="w-10 h-10 rounded-xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <span className="text-[11px] text-slate-500 block text-center">
                      실제 달린 거리를 km 단위로 입력하세요 (예: 2.5km)
                    </span>
                  </div>

                  {/* Elapsed Time (min + sec) */}
                  <div className="bg-[#0B132B] p-4 rounded-2xl border border-emerald-500/40 space-y-2">
                    <label className="text-xs font-bold text-emerald-300 block">소요 시간 (분 / 초)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          id="result-run-minutes-input"
                          type="number"
                          min={0}
                          max={300}
                          value={runElapsedMinutes}
                          onChange={(e) => setRunElapsedMinutes(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                          className="w-full bg-[#14213D] border border-slate-700 rounded-xl py-2 text-center text-lg font-black font-mono text-[#00B4D8] outline-none focus:border-[#00B4D8]"
                        />
                        <span className="text-xs font-bold text-slate-400 shrink-0">분</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="result-run-seconds-input"
                          type="number"
                          min={0}
                          max={59}
                          value={runElapsedSeconds}
                          onChange={(e) => setRunElapsedSeconds(Math.max(0, Math.min(59, Math.round(Number(e.target.value) || 0))))}
                          className="w-full bg-[#14213D] border border-slate-700 rounded-xl py-2 text-center text-lg font-black font-mono text-emerald-400 outline-none focus:border-emerald-400"
                        />
                        <span className="text-xs font-bold text-slate-400 shrink-0">초</span>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 block text-center font-mono">
                      총 {formatTime(totalRunElapsedSec)} • 평균 페이스:{' '}
                      {runDistanceKm > 0 && totalRunElapsedSec > 0
                        ? `${formatPace(totalRunElapsedSec / runDistanceKm)}/km`
                        : "--'--\"/km"}
                    </span>
                  </div>
                </div>

                {/* Mandatory Running Proof Photo Upload */}
                <div
                  className={`p-4 sm:p-5 rounded-2xl border-2 border-dashed transition space-y-3 ${
                    proofPhotoDataUrl
                      ? 'bg-emerald-500/10 border-emerald-500/50'
                      : 'bg-[#0B132B] border-amber-500/50'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Camera className={`w-4 h-4 ${proofPhotoDataUrl ? 'text-emerald-400' : 'text-amber-400'}`} />
                      <span className="text-xs font-black text-white">러닝 인증 사진 첨부</span>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                        필수 제출
                      </span>
                    </div>
                    {proofPhotoDataUrl && (
                      <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> 첨부 완료
                      </span>
                    )}
                  </div>

                  {proofPhotoDataUrl ? (
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <img
                        src={proofPhotoDataUrl}
                        alt="러닝 인증 사진 미리보기"
                        className="w-32 h-24 object-cover rounded-xl border border-emerald-500/40 shadow-lg"
                      />
                      <div className="space-y-2 flex-1">
                        <div className="text-xs text-slate-200 font-semibold truncate max-w-xs">
                          {proofPhotoName || '러닝 인증 이미지'}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-[#14213D] hover:bg-slate-800 border border-slate-700 text-xs font-bold text-[#00B4D8] transition inline-flex items-center gap-1.5">
                            <Camera className="w-3.5 h-3.5" />
                            <span>다른 사진 선택</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleProofPhotoChange}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setProofPhotoDataUrl(null);
                              setProofPhotoName('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold transition"
                          >
                            사진 삭제
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label
                      htmlFor="running-proof-photo-input"
                      className="flex flex-col items-center justify-center py-5 px-4 rounded-xl bg-[#14213D]/60 hover:bg-[#14213D] border border-slate-700 cursor-pointer transition text-center space-y-1.5"
                    >
                      <ImageIcon className="w-7 h-7 text-amber-400" />
                      <span className="text-xs font-bold text-white">
                        {isCompressingPhoto
                          ? '사진 최적화 압축 중...'
                          : '러닝 앱 기록 캡처 또는 운동 인증 사진을 선택하세요'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        야외/트랙 러닝 및 빌드업 템포런은 인증 사진 첨부 시에만 저장할 수 있습니다
                      </span>
                      <input
                        id="running-proof-photo-input"
                        type="file"
                        accept="image/*"
                        onChange={handleProofPhotoChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Sets Completed */}
                <div className="bg-[#0B132B] p-4 rounded-2xl border border-slate-800 space-y-2">
                  <label className="text-xs font-bold text-slate-300 block">완료 세트 수</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setResultSets(Math.max(1, resultSets - 1));
                        setManualTotalValue(null);
                      }}
                      className="w-10 h-10 rounded-xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      id="result-sets-input"
                      type="number"
                      min={1}
                      max={30}
                      value={resultSets}
                      onChange={(e) => {
                        setResultSets(Math.max(1, Number(e.target.value) || 1));
                        setManualTotalValue(null);
                      }}
                      className="flex-1 bg-[#14213D] border border-slate-700 rounded-xl py-2 text-center text-lg font-black font-mono text-white outline-none focus:border-[#00B4D8]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setResultSets(Math.min(30, resultSets + 1));
                        setManualTotalValue(null);
                      }}
                      className="w-10 h-10 rounded-xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-500 block text-center">단위: 세트</span>
                </div>

                {/* Per-Set Reps or Time */}
                <div className="bg-[#0B132B] p-4 rounded-2xl border border-slate-800 space-y-2">
                  <label className="text-xs font-bold text-slate-300 block">
                    세트당 측정 기록 ({selectedExercise.unit})
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const step = selectedExercise.unit === '초' ? 5 : 1;
                        setResultPerSet(Math.max(1, resultPerSet - step));
                        setManualTotalValue(null);
                      }}
                      className="w-10 h-10 rounded-xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      id="result-perset-input"
                      type="number"
                      min={1}
                      max={3600}
                      value={resultPerSet}
                      onChange={(e) => {
                        setResultPerSet(Math.max(1, Number(e.target.value) || 1));
                        setManualTotalValue(null);
                      }}
                      className="flex-1 bg-[#14213D] border border-slate-700 rounded-xl py-2 text-center text-lg font-black font-mono text-[#00B4D8] outline-none focus:border-[#00B4D8]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const step = selectedExercise.unit === '초' ? 5 : 1;
                        setResultPerSet(Math.min(3600, resultPerSet + step));
                        setManualTotalValue(null);
                      }}
                      className="w-10 h-10 rounded-xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-500 block text-center">
                    권장 기본값: {selectedExercise.defaultGoal}{selectedExercise.unit}
                  </span>
                </div>

                {/* Total Result Value (auto-computed or direct override) */}
                <div className="bg-[#0B132B] p-4 rounded-2xl border border-emerald-500/40 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-emerald-300">
                      총 합계 결과 ({selectedExercise.unit})
                    </label>
                    {manualTotalValue !== null && (
                      <button
                        type="button"
                        onClick={() => setManualTotalValue(null)}
                        className="text-[10px] text-slate-400 hover:text-white underline"
                      >
                        자동 계산
                      </button>
                    )}
                  </div>
                  <input
                    id="result-total-input"
                    type="number"
                    min={1}
                    max={10000}
                    value={finalTotalResult}
                    onChange={(e) => setManualTotalValue(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full bg-[#14213D] border border-emerald-500/40 rounded-xl py-2 text-center text-xl font-black font-mono text-emerald-400 outline-none focus:border-emerald-400"
                  />
                  <span className="text-[11px] text-slate-400 block text-center">
                    {resultSets}세트 × {resultPerSet}{selectedExercise.unit} = {computedTotalResult}{selectedExercise.unit}
                  </span>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <div className="space-y-3">
              <button
                id="submit-manual-result-btn"
                type="submit"
                disabled={isSaving || isCompressingPhoto}
                className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#00B4D8] via-[#0096c7] to-emerald-500 hover:from-[#00B4D8]/90 text-[#0B132B] font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-[#00B4D8]/20 transition touch-press-scale disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
                <span>
                  {isSaving
                    ? '측정 결과 저장 중...'
                    : isSelectedDistRun
                    ? `${resultDate} 러닝 결과 저장하기 (${runDistanceKm}km · ${formatTime(totalRunElapsedSec)})`
                    : `${resultDate} 측정 결과 저장하기 (${finalTotalResult}${selectedExercise.unit})`}
                </span>
              </button>

              {saveSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between text-xs text-emerald-300">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>측정 결과가 저장되었습니다! {linkedPlannedItemId ? '(운동 계획 달성률에 자동 반영됨)' : ''}</span>
                  </div>
                  {gasSyncStatus === 'synced' && (
                    <div className="flex items-center gap-1.5 text-xs text-[#00B4D8]">
                      <CloudCheck className="w-4 h-4" />
                      <span>구글 시트 연동됨</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </form>

          {/* Measurement Result History Section */}
          <div className="bg-[#14213D] border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#00B4D8]" />
                <h2 className="text-base sm:text-lg font-bold text-white">
                  {showAllDatesHistory
                    ? `전체 날짜 측정 결과 내역 (${displayedLogs.length}건)`
                    : `${resultDate} 측정 결과 내역 (${displayedLogs.length}건)`}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowAllDatesHistory(!showAllDatesHistory)}
                className="px-3 py-1.5 rounded-xl bg-[#0B132B] border border-slate-700 text-xs font-bold text-slate-300 hover:text-white self-start sm:self-auto"
              >
                {showAllDatesHistory ? `${resultDate} 기록만 보기` : `전체 기록 보기 (${studentAllLogs.length}건)`}
              </button>
            </div>

            {displayedLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 bg-[#0B132B]/60 rounded-2xl border border-slate-800">
                {showAllDatesHistory
                  ? '아직 입력된 측정 결과가 없습니다.'
                  : `${resultDate}에 입력된 측정 결과가 없습니다.`}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {displayedLogs.map(log => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-2xl bg-[#0B132B] border border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {log.dateFormatted || log.timestamp.split('T')[0]}
                        </span>
                        <span className="font-bold text-white text-sm">{log.exerciseName}</span>
                        {log.distanceKm !== undefined && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#00B4D8]/15 text-[#00B4D8] border border-[#00B4D8]/30">
                            {log.distanceKm}km
                          </span>
                        )}
                        {log.setsCompleted && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {log.setsCompleted}세트
                          </span>
                        )}
                        {log.proofPhotoDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewPhotoLog(log)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition"
                          >
                            <Camera className="w-3 h-3" />
                            <span>인증 사진 보기</span>
                          </button>
                        )}
                      </div>
                      {log.notes && (
                        <p className="text-[11px] text-slate-400">{log.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {log.proofPhotoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhotoLog(log)}
                          className="shrink-0 rounded-lg overflow-hidden border border-slate-700 hover:border-[#00B4D8] transition"
                          title="인증 사진 크게 보기"
                        >
                          <img
                            src={log.proofPhotoDataUrl}
                            alt="인증 사진"
                            className="w-10 h-10 object-cover"
                          />
                        </button>
                      )}
                      <span className="font-mono font-black text-base text-[#00B4D8]">
                        {log.distanceKm !== undefined ? formatTime(log.value) : (
                          <>
                            {log.value}
                            <span className="text-xs ml-0.5 text-slate-400">{log.unit}</span>
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteResultLog(log.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                        title="기록 삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      {/* Proof Photo Lightbox Modal */}
      {previewPhotoLog && previewPhotoLog.proofPhotoDataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-fadeIn"
          onClick={() => setPreviewPhotoLog(null)}
        >
          <div
            className="bg-[#14213D] border border-slate-700 rounded-3xl p-4 sm:p-6 max-w-xl w-full space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-white">{previewPhotoLog.exerciseName} 러닝 인증 사진</h3>
                <p className="text-[11px] text-slate-400">
                  {previewPhotoLog.dateFormatted} • {previewPhotoLog.distanceKm}km · {formatTime(previewPhotoLog.value)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhotoLog(null)}
                className="p-1.5 rounded-xl bg-[#0B132B] text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewPhotoLog.proofPhotoDataUrl}
              alt="러닝 인증 사진 원본"
              className="w-full max-h-[65vh] object-contain rounded-2xl bg-[#0B132B]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
