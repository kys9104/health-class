import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Zap,
  Dumbbell,
  Compass,
  Flame,
  Scale,
  Save,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Calendar,
  Activity,
  Edit3,
  Trash2,
  Plus,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
import { PAPSAssessment, Student } from '../types';
import {
  BMI_CRITERIA,
  LONG_RUN_CRITERIA,
  PUSHUP_CRITERIA,
  SIT_AND_REACH_CRITERIA,
  SPRINT_50M_CRITERIA,
  calculatePapsAssessment,
  formatSecondsToMinSec,
  getPapsCriteriaRanges,
  getPapsGradeColor,
  getPapsPrescription,
} from '../utils/papsCalculator';
import {
  deleteStudentPapsEntry,
  getLocalDateString,
  getStudentPapsHistory,
  saveStudentPapsEntry,
} from '../services/dataService';

interface PapsAssessmentViewProps {
  student: Student;
  onAssessmentUpdated: (updatedStudent: Student) => void;
  onNavigateToExercise: (exerciseId: string) => void;
}

type TrendMetricKey = 'totalScore' | 'cardio' | 'strength' | 'flexibility' | 'power' | 'bmi';
type CompareMode = 'previous' | 'first' | 'custom';

function getInitialValues(student: Student, entry?: PAPSAssessment) {
  const paps = entry || student.paps;
  const isMale = student.gender === 'M';

  const cardioValue =
    paps?.cardioType === 'longRun'
      ? paps.cardioValue
      : paps && paps.cardioValue >= 180
      ? paps.cardioValue
      : isMale
      ? 450
      : 440;

  const strengthValue =
    paps?.strengthType === 'pushUp' || paps?.strengthType === 'kneePushUp'
      ? paps.strengthValue
      : paps?.strengthValue ?? (isMale ? 28 : 22);

  const flexibilityValue = paps?.flexibilityValue ?? 11.0;

  const powerValue =
    paps?.powerType === 'sprint50m'
      ? paps.powerValue
      : paps && paps.powerValue > 3 && paps.powerValue < 30
      ? paps.powerValue
      : isMale
      ? 7.8
      : 9.8;

  const height = paps?.height || (isMale ? 172 : 161);
  const weight = paps?.weight || (isMale ? 64 : 53);

  return { cardioValue, strengthValue, flexibilityValue, powerValue, height, weight };
}

function formatDeltaBadge(
  diff: number,
  unit: string,
  lowerIsBetter: boolean,
  decimals: number = 0
): { text: string; toneClass: string; direction: 'improved' | 'declined' | 'same' } {
  const rounded = Number(diff.toFixed(decimals));
  if (rounded === 0) {
    return {
      text: `변화 없음 (0${unit})`,
      toneClass: 'text-slate-400',
      direction: 'same',
    };
  }
  const improved = lowerIsBetter ? rounded < 0 : rounded > 0;
  const sign = rounded > 0 ? '+' : '';
  const suffix = lowerIsBetter ? (rounded < 0 ? ' 단축' : ' 증가') : rounded > 0 ? ' 증가' : ' 감소';
  return {
    text: `${sign}${rounded}${unit}${suffix}`,
    toneClass: improved ? 'text-emerald-400' : 'text-rose-400',
    direction: improved ? 'improved' : 'declined',
  };
}

export const PapsAssessmentView: React.FC<PapsAssessmentViewProps> = ({
  student,
  onAssessmentUpdated,
  onNavigateToExercise,
}) => {
  const history = useMemo(() => getStudentPapsHistory(student), [student]);
  const latestSaved = history.length > 0 ? history[history.length - 1] : undefined;

  const [measuredAt, setMeasuredAt] = useState<string>(() => getLocalDateString());
  const [editingEntryId, setEditingEntryId] = useState<string | undefined>(undefined);

  const initial = getInitialValues(student, latestSaved);
  const [cardioValue, setCardioValue] = useState<number>(initial.cardioValue);
  const [strengthValue, setStrengthValue] = useState<number>(initial.strengthValue);
  const [flexibilityValue, setFlexibilityValue] = useState<number>(initial.flexibilityValue);
  const [powerValue, setPowerValue] = useState<number>(initial.powerValue);
  const [height, setHeight] = useState<number>(initial.height);
  const [weight, setWeight] = useState<number>(initial.weight);

  const [isSavedNotice, setIsSavedNotice] = useState<string | null>(null);
  const [showCriteriaTable, setShowCriteriaTable] = useState<boolean>(false);

  // Progression & Comparison UI states
  const [compareMode, setCompareMode] = useState<CompareMode>('previous');
  const [customBaseId, setCustomBaseId] = useState<string>('');
  const [customTargetId, setCustomTargetId] = useState<string>('');
  const [chartMetric, setChartMetric] = useState<TrendMetricKey>('totalScore');
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<PAPSAssessment | null>(null);

  useEffect(() => {
    const nextHistory = getStudentPapsHistory(student);
    const nextLatest = nextHistory.length > 0 ? nextHistory[nextHistory.length - 1] : undefined;
    const nextVals = getInitialValues(student, nextLatest);
    setMeasuredAt(getLocalDateString());
    setEditingEntryId(undefined);
    setCardioValue(nextVals.cardioValue);
    setStrengthValue(nextVals.strengthValue);
    setFlexibilityValue(nextVals.flexibilityValue);
    setPowerValue(nextVals.powerValue);
    setHeight(nextVals.height);
    setWeight(nextVals.weight);
    setIsSavedNotice(null);
  }, [student.id]);

  // Keep custom comparison IDs valid when history changes
  useEffect(() => {
    if (history.length >= 2) {
      setCustomBaseId((prev) =>
        history.some((h) => h.id === prev) ? prev : history[0].id || ''
      );
      setCustomTargetId((prev) =>
        history.some((h) => h.id === prev) ? prev : history[history.length - 1].id || ''
      );
    } else if (history.length === 1) {
      setCustomBaseId(history[0].id || '');
      setCustomTargetId(history[0].id || '');
    }
  }, [history]);

  const existingEntryForSelectedDate = useMemo(
    () => history.find((item) => item.measuredAt === measuredAt && item.id !== editingEntryId),
    [history, measuredAt, editingEntryId]
  );

  // Realtime calculated preview for current form input
  const previewAssessment: PAPSAssessment = calculatePapsAssessment(
    student.schoolType,
    student.grade,
    student.gender,
    {
      id: editingEntryId,
      measuredAt,
      cardioValue,
      strengthValue,
      flexibilityValue,
      powerValue,
      height,
      weight,
    }
  );

  const criteria = getPapsCriteriaRanges(student.schoolType, student.grade, student.gender);
  const bannerAssessment = latestSaved || previewAssessment;
  const prescription = getPapsPrescription(previewAssessment);
  const gradeColor = getPapsGradeColor(bannerAssessment.totalGrade);

  // Determine comparison pair (baseline vs target)
  const comparisonPair = useMemo(() => {
    if (history.length < 2) return null;
    if (compareMode === 'first') {
      return {
        base: history[0],
        target: history[history.length - 1],
      };
    }
    if (compareMode === 'custom') {
      const base = history.find((h) => h.id === customBaseId) || history[0];
      const target = history.find((h) => h.id === customTargetId) || history[history.length - 1];
      return { base, target };
    }
    return {
      base: history[history.length - 2],
      target: history[history.length - 1],
    };
  }, [history, compareMode, customBaseId, customTargetId]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const targetDate = measuredAt || getLocalDateString();
    const savedStudent = saveStudentPapsEntry(student.id, {
      ...previewAssessment,
      id: editingEntryId,
      measuredAt: targetDate,
    });
    if (savedStudent) {
      const wasEditing = Boolean(editingEntryId);
      setEditingEntryId(undefined);
      setIsSavedNotice(
        wasEditing
          ? `${targetDate} PAPS 측정 기록이 수정되었습니다.`
          : `${targetDate} PAPS 측정 결과가 저장되었습니다.`
      );
      setTimeout(() => setIsSavedNotice(null), 3500);
      onAssessmentUpdated(savedStudent);
    }
  };

  const handleStartEditEntry = (entry: PAPSAssessment) => {
    const vals = getInitialValues(student, entry);
    setEditingEntryId(entry.id);
    setMeasuredAt(entry.measuredAt || getLocalDateString());
    setCardioValue(vals.cardioValue);
    setStrengthValue(vals.strengthValue);
    setFlexibilityValue(vals.flexibilityValue);
    setPowerValue(vals.powerValue);
    setHeight(vals.height);
    setWeight(vals.weight);
    const formEl = document.getElementById('paps-input-form');
    if (formEl) {
      formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleResetToNewInput = () => {
    setEditingEntryId(undefined);
    setMeasuredAt(getLocalDateString());
    const vals = getInitialValues(student, latestSaved);
    setCardioValue(vals.cardioValue);
    setStrengthValue(vals.strengthValue);
    setFlexibilityValue(vals.flexibilityValue);
    setPowerValue(vals.powerValue);
    setHeight(vals.height);
    setWeight(vals.weight);
  };

  const handleConfirmDeleteEntry = () => {
    if (!pendingDeleteEntry?.id) return;
    const updatedStudent = deleteStudentPapsEntry(student.id, pendingDeleteEntry.id);
    if (updatedStudent) {
      if (editingEntryId === pendingDeleteEntry.id) {
        setEditingEntryId(undefined);
      }
      onAssessmentUpdated(updatedStudent);
      setIsSavedNotice(`${pendingDeleteEntry.measuredAt || ''} PAPS 기록이 삭제되었습니다.`);
      setTimeout(() => setIsSavedNotice(null), 3000);
    }
    setPendingDeleteEntry(null);
  };

  const cardioMins = Math.floor((cardioValue || 0) / 60);
  const cardioSecs = Math.round((cardioValue || 0) % 60);

  const handleMinSecChange = (nextMins: number, nextSecs: number) => {
    const safeMins = Math.max(0, Math.min(30, nextMins || 0));
    const safeSecs = Math.max(0, Math.min(59, nextSecs || 0));
    setCardioValue(safeMins * 60 + safeSecs);
  };

  const domainCards = [
    {
      id: 'cardio',
      name: '심폐지구력',
      metricName: `오래달리기/걷기 (${student.gender === 'M' ? '1600m' : '1200m'})`,
      unit: '초',
      value: cardioValue,
      setValue: setCardioValue,
      grade: previewAssessment.cardioGrade,
      score: previewAssessment.cardioScore,
      icon: Zap,
      step: 1,
      min: 0,
      max: 1500,
      recommendedExId: 'running-gps-tracker',
      criteriaHint: `1급 ~${criteria.longRun.g1Max}초 · 2급 ~${criteria.longRun.g2Max}초 · 3급 ~${criteria.longRun.g3Max}초`,
    },
    {
      id: 'strength',
      name: '근력/근지구력',
      metricName: student.gender === 'M' ? '팔굽혀펴기 (남)' : '무릎대고 팔굽혀펴기 (여)',
      unit: '회',
      value: strengthValue,
      setValue: setStrengthValue,
      grade: previewAssessment.strengthGrade,
      score: previewAssessment.strengthScore,
      icon: Dumbbell,
      step: 1,
      min: 0,
      max: 100,
      recommendedExId: 'bodyweight-diamond-pushup',
      criteriaHint: `1급 ${criteria.pushup.g1Min}회↑ · 2급 ${criteria.pushup.g2Min}회↑ · 3급 ${criteria.pushup.g3Min}회↑`,
    },
    {
      id: 'flexibility',
      name: '유연성',
      metricName: '앉아윗몸앞으로굽히기',
      unit: 'cm',
      value: flexibilityValue,
      setValue: setFlexibilityValue,
      grade: previewAssessment.flexibilityGrade,
      score: previewAssessment.flexibilityScore,
      icon: Compass,
      step: 0.1,
      min: -20,
      max: 40,
      recommendedExId: 'paps-sit-and-reach',
      criteriaHint: `1급 ${criteria.sitReach.g1Min}cm↑ · 2급 ${criteria.sitReach.g2Min}cm↑ · 3급 ${criteria.sitReach.g3Min}cm↑`,
    },
    {
      id: 'power',
      name: '순발력',
      metricName: '50m 달리기',
      unit: '초',
      value: powerValue,
      setValue: setPowerValue,
      grade: previewAssessment.powerGrade,
      score: previewAssessment.powerScore,
      icon: Flame,
      step: 0.01,
      min: 0,
      max: 30,
      recommendedExId: 'cardio-15m-run',
      criteriaHint: `1급 ~${criteria.sprint50m.g1Max.toFixed(2)}초 · 2급 ~${criteria.sprint50m.g2Max.toFixed(2)}초 · 3급 ~${criteria.sprint50m.g3Max.toFixed(2)}초`,
    },
  ];

  const activeGradeKey = `high-${student.gender}-${student.grade === 2 ? 2 : 1}`;

  // Chart data config
  const chartConfig = useMemo(() => {
    switch (chartMetric) {
      case 'cardio':
        return {
          title: `오래달리기/걷기 (${student.gender === 'M' ? '1600m' : '1200m'}) 기록 변화`,
          subtitle: '단위: 초 (기록이 낮을수록 우수)',
          color: '#00B4D8',
          unit: '초',
          getValue: (r: PAPSAssessment) => r.cardioValue,
          formatVal: (v: number) => `${v}초`,
          refLines: [
            { label: '1등급 기준', value: criteria.longRun.g1Max, color: '#34D399' },
            { label: '2등급 기준', value: criteria.longRun.g2Max, color: '#00B4D8' },
          ],
        };
      case 'strength':
        return {
          title: `${student.gender === 'M' ? '팔굽혀펴기(남)' : '무릎대고 팔굽혀펴기(여)'} 기록 변화`,
          subtitle: '단위: 회 (횟수가 많을수록 우수)',
          color: '#34D399',
          unit: '회',
          getValue: (r: PAPSAssessment) => r.strengthValue,
          formatVal: (v: number) => `${v}회`,
          refLines: [
            { label: '1등급 기준', value: criteria.pushup.g1Min, color: '#34D399' },
            { label: '2등급 기준', value: criteria.pushup.g2Min, color: '#00B4D8' },
          ],
        };
      case 'flexibility':
        return {
          title: '앉아윗몸앞으로굽히기 기록 변화',
          subtitle: '단위: cm (수치가 클수록 우수)',
          color: '#A78BFA',
          unit: 'cm',
          getValue: (r: PAPSAssessment) => r.flexibilityValue,
          formatVal: (v: number) => `${v}cm`,
          refLines: [
            { label: '1등급 기준', value: criteria.sitReach.g1Min, color: '#34D399' },
            { label: '2등급 기준', value: criteria.sitReach.g2Min, color: '#00B4D8' },
          ],
        };
      case 'power':
        return {
          title: '50m 달리기 기록 변화',
          subtitle: '단위: 초 (기록이 짧을수록 우수)',
          color: '#FBBF24',
          unit: '초',
          getValue: (r: PAPSAssessment) => r.powerValue,
          formatVal: (v: number) => `${v.toFixed(2)}초`,
          refLines: [
            { label: '1등급 기준', value: criteria.sprint50m.g1Max, color: '#34D399' },
            { label: '2등급 기준', value: criteria.sprint50m.g2Max, color: '#00B4D8' },
          ],
        };
      case 'bmi':
        return {
          title: '체질량지수 (BMI) 변화',
          subtitle: `정상 범위: ${criteria.bmi.normalMin}~${criteria.bmi.normalMax} kg/m²`,
          color: '#FB7185',
          unit: '',
          getValue: (r: PAPSAssessment) => r.bmi,
          formatVal: (v: number) => `${v}`,
          refLines: [
            { label: '정상 상한', value: criteria.bmi.normalMax, color: '#34D399' },
            { label: '정상 하한', value: criteria.bmi.normalMin, color: '#00B4D8' },
          ],
        };
      case 'totalScore':
      default:
        return {
          title: 'PAPS 종합 점수 변화 추이',
          subtitle: '단위: 점 (100점 만점 · 80점↑ 1등급 / 60점↑ 2등급)',
          color: '#00B4D8',
          unit: '점',
          getValue: (r: PAPSAssessment) => r.totalScore,
          formatVal: (v: number) => `${v}점`,
          refLines: [
            { label: '1등급 (80점)', value: 80, color: '#34D399' },
            { label: '2등급 (60점)', value: 60, color: '#00B4D8' },
          ],
        };
    }
  }, [chartMetric, student.gender, criteria]);

  const reverseHistory = useMemo(() => [...history].reverse(), [history]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Banner: Total PAPS Measurement Result & Overall Progress */}
      <div
        id="paps-summary-banner"
        className="bg-[#14213D] border border-[#00B4D8]/30 rounded-3xl p-6 shadow-2xl relative overflow-hidden"
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#00B4D8] font-bold">
              <Award className="w-4 h-4" />
              <span>학생건강체력평가 (PAPS) 측정 결과</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300 font-mono tabular-nums">
                누적 {history.length}회 측정
              </span>
              {latestSaved?.measuredAt && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300 font-mono tabular-nums">
                    최근 측정일 {latestSaved.measuredAt}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              {student.name} 학생의 {latestSaved ? '최근 ' : '예상 '}체력 등급:{' '}
              <span className={gradeColor.text}>{gradeColor.label}</span>
            </h2>
            <p className="text-xs text-slate-300">
              {student.schoolType === 'middle' ? '중학교' : '고등학교'} {student.grade}학년{' '}
              {student.gender === 'M' ? '남학생' : '여학생'} 기준 교육부 PAPS 평가기준표 적용
            </p>
          </div>

          {/* Big Score Box */}
          <div className="flex items-center gap-4 bg-[#0B132B] p-4 rounded-2xl border border-slate-700/80">
            <div className="text-center px-3 border-r border-slate-800">
              <div className="text-[10px] font-bold text-slate-400">
                {latestSaved ? '최근 종합 점수' : '예상 종합 점수'}
              </div>
              <div className="text-3xl font-black text-white font-mono tabular-nums">
                {bannerAssessment.totalScore}
                <span className="text-sm font-normal text-slate-400">/100</span>
              </div>
            </div>
            <div className="text-center px-3">
              <div className="text-[10px] font-bold text-slate-400">PAPS 등급</div>
              <div className={`text-3xl font-black font-mono tabular-nums ${gradeColor.text}`}>
                {bannerAssessment.totalGrade}등급
              </div>
            </div>
          </div>
        </div>

        {/* Personalized Prescription Box */}
        <div className="mt-5 p-4 rounded-2xl bg-[#0B132B]/80 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#00B4D8]">
            <Sparkles className="w-4 h-4" />
            <span>입력값 실시간 분석 및 맞춤형 피드백</span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">{prescription.summary}</p>
          <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
            <span className="text-slate-400">권장 강화 운동:</span>
            {prescription.recommendedExercises.map((rec, i) => (
              <span key={i} className="text-[#00B4D8] font-semibold">
                {i > 0 ? '· ' : ''}
                {rec}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Measurement Input Form by Date */}
      <form id="paps-input-form" onSubmit={handleSave} className="space-y-5">
        {/* Date Picker & Entry Mode Header */}
        <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-[#00B4D8]/15 border border-[#00B4D8]/30 flex items-center justify-center text-[#00B4D8]">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  {editingEntryId ? '선택한 날짜 측정 기록 수정' : '날짜별 PAPS 측정 결과 입력'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  측정 날짜를 지정하여 저장하면 날짜별 변화 그래프와 향상 폭이 자동 분석됩니다.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="paps-measured-date" className="text-xs font-bold text-slate-300">
              측정 일자
            </label>
            <input
              id="paps-measured-date"
              type="date"
              value={measuredAt}
              max={getLocalDateString()}
              onChange={(e) => setMeasuredAt(e.target.value || getLocalDateString())}
              className="bg-[#0B132B] border border-[#00B4D8]/50 focus:border-[#00B4D8] rounded-xl px-3 py-2 text-xs font-bold font-mono text-white outline-none"
              required
            />
            {editingEntryId ? (
              <button
                type="button"
                onClick={handleResetToNewInput}
                className="px-3 py-2 rounded-xl bg-[#0B132B] hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>수정 취소</span>
              </button>
            ) : (
              existingEntryForSelectedDate && (
                <button
                  type="button"
                  onClick={() => handleStartEditEntry(existingEntryForSelectedDate)}
                  className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-bold text-amber-300 flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>이 날짜 기존값 불러오기</span>
                </button>
              )
            )}
          </div>
        </div>

        {existingEntryForSelectedDate && !editingEntryId && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>
              <strong>{measuredAt}</strong> 날짜에 이미 저장된 PAPS 기록({existingEntryForSelectedDate.totalGrade}등급 ·{' '}
              {existingEntryForSelectedDate.totalScore}점)이 있습니다. 저장하면 해당 날짜 기록이 새 측정값으로 업데이트됩니다.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {domainCards.map((domain) => {
            const Icon = domain.icon;
            const domGradeColor = getPapsGradeColor(domain.grade);

            return (
              <div
                key={domain.id}
                id={`paps-domain-card-${domain.id}`}
                className="bg-[#14213D] border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="w-8 h-8 rounded-lg bg-[#00B4D8]/15 border border-[#00B4D8]/30 flex items-center justify-center text-[#00B4D8]">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`text-[11px] font-extrabold px-2 py-0.5 rounded border font-mono tabular-nums ${domGradeColor.bg} ${domGradeColor.text} ${domGradeColor.border}`}
                    >
                      {domain.grade}등급 ({domain.score}점)
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white">{domain.name}</h3>
                  <div className="text-[11px] text-[#00B4D8] font-semibold mb-3">{domain.metricName}</div>

                  {/* Input value */}
                  <div className="flex items-center gap-2">
                    <input
                      id={`paps-input-${domain.id}`}
                      type="number"
                      step={domain.step}
                      min={domain.min}
                      max={domain.max}
                      value={domain.value}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        domain.setValue(Number.isNaN(parsed) ? 0 : parsed);
                      }}
                      className="w-full bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3 py-2 text-white font-bold text-lg font-mono tabular-nums outline-none"
                    />
                    <span className="text-xs font-bold text-slate-400 shrink-0">{domain.unit}</span>
                  </div>

                  {/* Minute / Second helper for 오래달리기/걷기 */}
                  {domain.id === 'cardio' && (
                    <div className="mt-2.5 p-2 rounded-xl bg-[#0B132B]/90 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>분·초 간편 입력</span>
                        <span className="text-[#00B4D8] font-mono font-bold tabular-nums">
                          {formatSecondsToMinSec(cardioValue)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={cardioMins}
                          onChange={(e) => handleMinSecChange(parseInt(e.target.value, 10) || 0, cardioSecs)}
                          className="w-full bg-[#14213D] border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white text-center outline-none focus:border-[#00B4D8]"
                        />
                        <span className="text-[11px] text-slate-400 font-bold">분</span>
                        <input
                          type="number"
                          min={0}
                          max={59}
                          value={cardioSecs}
                          onChange={(e) => handleMinSecChange(cardioMins, parseInt(e.target.value, 10) || 0)}
                          className="w-full bg-[#14213D] border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-white text-center outline-none focus:border-[#00B4D8]"
                        />
                        <span className="text-[11px] text-slate-400 font-bold">초</span>
                      </div>
                    </div>
                  )}

                  {/* Grade criteria hint */}
                  <div className="mt-2.5 text-[10px] text-slate-400 bg-[#0B132B]/60 px-2.5 py-1.5 rounded-lg border border-slate-800/80">
                    고{student.grade} {student.gender === 'M' ? '남' : '여'}: {domain.criteriaHint}
                  </div>
                </div>

                <button
                  type="button"
                  id={`navigate-ex-${domain.id}-btn`}
                  onClick={() => onNavigateToExercise(domain.recommendedExId)}
                  className="w-full py-2 rounded-xl bg-[#0B132B] hover:bg-slate-800 border border-slate-700 text-xs text-[#00B4D8] font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <span>대비 훈련 시작</span>
                  <TrendingUp className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Body Composition (Height, Weight & BMI) */}
        <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#00B4D8]" />
              <h3 className="text-sm font-bold text-white">체질량지수 (BMI) 측정</h3>
              <span className="text-[11px] text-slate-400">
                (고{student.grade} {student.gender === 'M' ? '남' : '여'} 정상 범위: {criteria.bmi.normalMin}~{criteria.bmi.normalMax})
              </span>
            </div>
            <div className="text-xs font-bold text-slate-300 flex items-center gap-2">
              <span>
                BMI: <span className="font-mono tabular-nums text-[#00B4D8] text-base">{previewAssessment.bmi}</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-[#00B4D8]/15 border border-[#00B4D8]/30 text-[#00B4D8]">
                {previewAssessment.bmiStatus || '정상'} ({previewAssessment.bmiGrade}등급 · {previewAssessment.bmiScore}점)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">신장 (키)</label>
              <div className="flex items-center gap-2">
                <input
                  id="paps-input-height"
                  type="number"
                  step={0.1}
                  value={height}
                  onChange={(e) => setHeight(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3 py-2 text-white font-bold font-mono tabular-nums outline-none"
                />
                <span className="text-xs font-bold text-slate-400">cm</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">체중 (몸무게)</label>
              <div className="flex items-center gap-2">
                <input
                  id="paps-input-weight"
                  type="number"
                  step={0.1}
                  value={weight}
                  onChange={(e) => setWeight(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3 py-2 text-white font-bold font-mono tabular-nums outline-none"
                />
                <span className="text-xs font-bold text-slate-400">kg</span>
              </div>
            </div>
          </div>
        </div>

        {/* Submit Save Button */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-1">
          {isSavedNotice ? (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-4 py-3 rounded-xl border border-emerald-500/30">
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSavedNotice}</span>
            </div>
          ) : (
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span>
                현재 입력값이 <strong className="text-white font-mono">{measuredAt}</strong> 날짜의 PAPS 기록으로 저장됩니다.
              </span>
            </div>
          )}

          <button
            id="save-paps-assessment-btn"
            type="submit"
            className="bg-[#00B4D8] hover:bg-[#00B4D8]/90 text-[#0B132B] font-extrabold py-3.5 px-6 rounded-xl shadow-lg shadow-[#00B4D8]/20 flex items-center gap-2 text-sm transition touch-press-scale shrink-0 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>
              {editingEntryId ? `${measuredAt} 기록 수정 저장` : `${measuredAt} PAPS 측정 결과 저장`}
            </span>
          </button>
        </div>
      </form>

      {/* ================= PAPS Date-by-Date Progression & Change Analysis ================= */}
      <section id="paps-progression-section" className="space-y-5 pt-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Activity className="w-5 h-5 text-[#00B4D8]" />
              <span>날짜별 PAPS 변화 추이 및 향상도 분석</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              날짜별로 저장한 PAPS 기록을 비교하여 종합 점수와 5개 영역 기록이 얼마나 변화했는지 확인하세요.
            </p>
          </div>

          {history.length >= 2 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-[#14213D] p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setCompareMode('previous')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  compareMode === 'previous'
                    ? 'bg-[#00B4D8] text-[#0B132B]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                직전 측정 대비
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('first')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  compareMode === 'first'
                    ? 'bg-[#00B4D8] text-[#0B132B]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                최초 측정 대비
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('custom')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  compareMode === 'custom'
                    ? 'bg-[#00B4D8] text-[#0B132B]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                날짜 직접 비교
              </button>
            </div>
          )}
        </div>

        {history.length === 0 ? (
          <div className="bg-[#14213D]/70 border border-dashed border-slate-700 rounded-3xl p-8 text-center space-y-3">
            <Calendar className="w-10 h-10 text-[#00B4D8] mx-auto opacity-80" />
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-white">아직 날짜별로 저장된 PAPS 기록이 없습니다</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                위 입력 양식에서 측정 일자와 종목별 기록을 입력하고 저장하면, 날짜별 기록표와 변화 추이 그래프가 생성됩니다.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Custom Date Comparison Selector */}
            {compareMode === 'custom' && history.length >= 2 && (
              <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-bold text-slate-300">비교할 두 측정 날짜 선택</div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={customBaseId}
                    onChange={(e) => setCustomBaseId(e.target.value)}
                    className="bg-[#0B132B] border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-white outline-none focus:border-[#00B4D8]"
                  >
                    {history.map((h) => (
                      <option key={h.id} value={h.id}>
                        기준일: {h.measuredAt} ({h.totalScore}점 · {h.totalGrade}등급)
                      </option>
                    ))}
                  </select>
                  <ArrowRight className="w-4 h-4 text-[#00B4D8]" />
                  <select
                    value={customTargetId}
                    onChange={(e) => setCustomTargetId(e.target.value)}
                    className="bg-[#0B132B] border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono font-bold text-white outline-none focus:border-[#00B4D8]"
                  >
                    {history.map((h) => (
                      <option key={h.id} value={h.id}>
                        비교일: {h.measuredAt} ({h.totalScore}점 · {h.totalGrade}등급)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* Comparison Delta Cards */}
            {comparisonPair ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                  <span>
                    비교 구간:{' '}
                    <strong className="text-slate-200 font-mono">{comparisonPair.base.measuredAt}</strong>
                    <span className="mx-1.5">→</span>
                    <strong className="text-[#00B4D8] font-mono">{comparisonPair.target.measuredAt}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  {/* Total Score Delta */}
                  {(() => {
                    const scoreDiff = comparisonPair.target.totalScore - comparisonPair.base.totalScore;
                    const gradeDiff = comparisonPair.base.totalGrade - comparisonPair.target.totalGrade; // positive means grade improved (e.g., 3 -> 1 = +2)
                    const d = formatDeltaBadge(scoreDiff, '점', false, 0);
                    return (
                      <div className="bg-[#14213D] border border-[#00B4D8]/30 rounded-2xl p-4 shadow-lg">
                        <div className="text-[11px] text-slate-400 font-semibold">종합 점수 · 등급</div>
                        <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                          <span className="text-sm text-slate-400">{comparisonPair.base.totalScore}점</span>
                          <span className="text-slate-500">→</span>
                          <span className="text-xl font-black text-white">{comparisonPair.target.totalScore}점</span>
                        </div>
                        <div className={`mt-2 text-xs font-bold flex items-center gap-1 ${d.toneClass}`}>
                          {d.direction === 'improved' && <TrendingUp className="w-3.5 h-3.5" />}
                          {d.direction === 'declined' && <TrendingDown className="w-3.5 h-3.5" />}
                          {d.direction === 'same' && <Minus className="w-3.5 h-3.5" />}
                          <span>{d.text}</span>
                          {gradeDiff !== 0 && (
                            <span className="text-[11px]">
                              ({gradeDiff > 0 ? `${gradeDiff}등급 상승` : `${Math.abs(gradeDiff)}등급 하락`})
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Cardio Delta */}
                  {(() => {
                    const diff = comparisonPair.target.cardioValue - comparisonPair.base.cardioValue;
                    const d = formatDeltaBadge(diff, '초', true, 0);
                    return (
                      <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-4 shadow-lg">
                        <div className="text-[11px] text-slate-400 font-semibold">심폐지구력 (오래달리기)</div>
                        <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                          <span className="text-sm text-slate-400">{comparisonPair.base.cardioValue}초</span>
                          <span className="text-slate-500">→</span>
                          <span className="text-xl font-black text-white">{comparisonPair.target.cardioValue}초</span>
                        </div>
                        <div className={`mt-2 text-xs font-bold flex items-center gap-1 ${d.toneClass}`}>
                          {d.direction === 'improved' && <TrendingUp className="w-3.5 h-3.5" />}
                          {d.direction === 'declined' && <TrendingDown className="w-3.5 h-3.5" />}
                          {d.direction === 'same' && <Minus className="w-3.5 h-3.5" />}
                          <span>{d.text}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Strength Delta */}
                  {(() => {
                    const diff = comparisonPair.target.strengthValue - comparisonPair.base.strengthValue;
                    const d = formatDeltaBadge(diff, '회', false, 0);
                    return (
                      <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-4 shadow-lg">
                        <div className="text-[11px] text-slate-400 font-semibold">
                          근력 ({student.gender === 'M' ? '팔굽혀펴기' : '무릎 팔굽혀펴기'})
                        </div>
                        <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                          <span className="text-sm text-slate-400">{comparisonPair.base.strengthValue}회</span>
                          <span className="text-slate-500">→</span>
                          <span className="text-xl font-black text-white">{comparisonPair.target.strengthValue}회</span>
                        </div>
                        <div className={`mt-2 text-xs font-bold flex items-center gap-1 ${d.toneClass}`}>
                          {d.direction === 'improved' && <TrendingUp className="w-3.5 h-3.5" />}
                          {d.direction === 'declined' && <TrendingDown className="w-3.5 h-3.5" />}
                          {d.direction === 'same' && <Minus className="w-3.5 h-3.5" />}
                          <span>{d.text}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Flexibility Delta */}
                  {(() => {
                    const diff = comparisonPair.target.flexibilityValue - comparisonPair.base.flexibilityValue;
                    const d = formatDeltaBadge(diff, 'cm', false, 1);
                    return (
                      <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-4 shadow-lg">
                        <div className="text-[11px] text-slate-400 font-semibold">유연성 (앉아윗몸굽히기)</div>
                        <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                          <span className="text-sm text-slate-400">{comparisonPair.base.flexibilityValue}cm</span>
                          <span className="text-slate-500">→</span>
                          <span className="text-xl font-black text-white">{comparisonPair.target.flexibilityValue}cm</span>
                        </div>
                        <div className={`mt-2 text-xs font-bold flex items-center gap-1 ${d.toneClass}`}>
                          {d.direction === 'improved' && <TrendingUp className="w-3.5 h-3.5" />}
                          {d.direction === 'declined' && <TrendingDown className="w-3.5 h-3.5" />}
                          {d.direction === 'same' && <Minus className="w-3.5 h-3.5" />}
                          <span>{d.text}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Power Delta */}
                  {(() => {
                    const diff = comparisonPair.target.powerValue - comparisonPair.base.powerValue;
                    const d = formatDeltaBadge(diff, '초', true, 2);
                    return (
                      <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-4 shadow-lg">
                        <div className="text-[11px] text-slate-400 font-semibold">순발력 (50m 달리기)</div>
                        <div className="mt-1.5 flex items-baseline gap-1.5 font-mono tabular-nums">
                          <span className="text-sm text-slate-400">{comparisonPair.base.powerValue}초</span>
                          <span className="text-slate-500">→</span>
                          <span className="text-xl font-black text-white">{comparisonPair.target.powerValue}초</span>
                        </div>
                        <div className={`mt-2 text-xs font-bold flex items-center gap-1 ${d.toneClass}`}>
                          {d.direction === 'improved' && <TrendingUp className="w-3.5 h-3.5" />}
                          {d.direction === 'declined' && <TrendingDown className="w-3.5 h-3.5" />}
                          {d.direction === 'same' && <Minus className="w-3.5 h-3.5" />}
                          <span>{d.text}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-4 text-xs text-slate-300 flex items-center justify-between gap-3">
                <span>
                  현재 <strong className="text-[#00B4D8] font-mono">{history[0].measuredAt}</strong> 1회 측정 기록이 저장되어 있습니다.
                  다른 날짜의 측정 결과를 1회 이상 추가로 저장하면 변화량과 추이 곡선이 자동으로 계산됩니다.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('paps-measured-date');
                    el?.focus();
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#00B4D8]/15 border border-[#00B4D8]/30 text-[#00B4D8] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>새 날짜 입력</span>
                </button>
              </div>
            )}

            {/* SVG Trend Chart Card */}
            <div className="bg-[#14213D] border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-white">{chartConfig.title}</h4>
                  <p className="text-xs text-slate-400 mt-0.5">{chartConfig.subtitle}</p>
                </div>

                {/* Metric Selector Tabs */}
                <div className="flex items-center gap-1 bg-[#0B132B] p-1 rounded-xl border border-slate-800 overflow-x-auto">
                  {[
                    { id: 'totalScore', label: '종합 점수' },
                    { id: 'cardio', label: '오래달리기' },
                    { id: 'strength', label: '팔굽혀펴기' },
                    { id: 'flexibility', label: '앉아윗몸굽히기' },
                    { id: 'power', label: '50m 달리기' },
                    { id: 'bmi', label: 'BMI' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setChartMetric(tab.id as TrendMetricKey)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 ${
                        chartMetric === tab.id
                          ? 'bg-[#00B4D8] text-[#0B132B]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {history.length === 1 ? (
                <div className="py-8 text-center bg-[#0B132B]/60 rounded-2xl border border-slate-800 space-y-1.5">
                  <div className="text-xs font-bold text-slate-300">
                    {history[0].measuredAt} 기준 기록: {chartConfig.formatVal(chartConfig.getValue(history[0]))}
                  </div>
                  <p className="text-xs text-slate-400">
                    2개 이상의 날짜에 PAPS 기록을 저장하면 날짜별 변화 추이 그래프가 표시됩니다.
                  </p>
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <div className="min-w-[520px] h-64 pt-2 pb-4">
                    {(() => {
                      const values = history.map((h) => chartConfig.getValue(h));
                      const refVals = chartConfig.refLines.map((r) => r.value);
                      const allVals = [...values, ...refVals];
                      const rawMin = Math.min(...allVals);
                      const rawMax = Math.max(...allVals);
                      const padding = Math.max((rawMax - rawMin) * 0.2, chartMetric === 'power' ? 0.5 : 5);
                      const minVal = chartMetric === 'totalScore' ? Math.max(0, Math.floor((rawMin - padding) / 5) * 5) : rawMin - padding;
                      const maxVal = chartMetric === 'totalScore' ? Math.min(100, Math.ceil((rawMax + padding) / 5) * 5) : rawMax + padding;
                      const range = Math.max(maxVal - minVal, 1);

                      const width = 640;
                      const height = 210;
                      const padLeft = 52;
                      const padRight = 36;
                      const padTop = 26;
                      const padBottom = 34;

                      const getX = (i: number) =>
                        padLeft + (i / Math.max(history.length - 1, 1)) * (width - padLeft - padRight);
                      const getY = (val: number) =>
                        height - padBottom - ((val - minVal) / range) * (height - padTop - padBottom);

                      const points = history
                        .map((h, i) => `${getX(i)},${getY(chartConfig.getValue(h))}`)
                        .join(' ');

                      return (
                        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
                          {/* Horizontal grid ticks */}
                          {[0, 0.33, 0.66, 1].map((ratio, idx) => {
                            const val = minVal + ratio * range;
                            const y = height - padBottom - ratio * (height - padTop - padBottom);
                            const label = chartMetric === 'power' || chartMetric === 'bmi' || chartMetric === 'flexibility'
                              ? val.toFixed(1)
                              : Math.round(val);
                            return (
                              <g key={idx}>
                                <line
                                  x1={padLeft}
                                  y1={y}
                                  x2={width - padRight}
                                  y2={y}
                                  stroke="#1E3A5F"
                                  strokeDasharray="3 3"
                                />
                                <text
                                  x={padLeft - 8}
                                  y={y + 3}
                                  fill="#64748B"
                                  fontSize="10"
                                  textAnchor="end"
                                  fontFamily="monospace"
                                >
                                  {label}
                                </text>
                              </g>
                            );
                          })}

                          {/* Reference cutoff lines */}
                          {chartConfig.refLines.map((ref, idx) => {
                            if (ref.value < minVal || ref.value > maxVal) return null;
                            const y = getY(ref.value);
                            return (
                              <g key={idx}>
                                <line
                                  x1={padLeft}
                                  y1={y}
                                  x2={width - padRight}
                                  y2={y}
                                  stroke={ref.color}
                                  strokeOpacity="0.45"
                                  strokeWidth="1.5"
                                  strokeDasharray="5 4"
                                />
                                <text
                                  x={width - padRight + 4}
                                  y={y + 3}
                                  fill={ref.color}
                                  fontSize="9"
                                  fontWeight="bold"
                                >
                                  {ref.label}
                                </text>
                              </g>
                            );
                          })}

                          {/* Trend Line */}
                          <polyline
                            fill="none"
                            stroke={chartConfig.color}
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={points}
                          />

                          {/* Points & Value Labels */}
                          {history.map((h, i) => {
                            const x = getX(i);
                            const val = chartConfig.getValue(h);
                            const y = getY(val);
                            return (
                              <g key={h.id || i}>
                                <text
                                  x={x}
                                  y={height - 10}
                                  fill="#94A3B8"
                                  fontSize="10"
                                  textAnchor="middle"
                                  fontFamily="monospace"
                                  fontWeight="bold"
                                >
                                  {(h.measuredAt || '').slice(5)}
                                </text>
                                <circle
                                  cx={x}
                                  cy={y}
                                  r="5"
                                  fill={chartConfig.color}
                                  stroke="#0B132B"
                                  strokeWidth="2"
                                />
                                <text
                                  x={x}
                                  y={y - 10}
                                  fill="#FFFFFF"
                                  fontSize="10"
                                  textAnchor="middle"
                                  fontFamily="monospace"
                                  fontWeight="bold"
                                >
                                  {chartConfig.formatVal(val)}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Date-by-Date History Table */}
            <div className="bg-[#14213D] border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm sm:text-base font-bold text-white">날짜별 PAPS 측정 기록표</h4>
                  <p className="text-xs text-slate-400">
                    각 날짜별 측정 기록과 직전 측정 대비 증감 수치를 한눈에 비교하고 수정/삭제할 수 있습니다.
                  </p>
                </div>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  총 {history.length}건 (최신순)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#0B132B] text-slate-400 border-b border-slate-800">
                      <th className="py-3 px-3 font-bold whitespace-nowrap">측정 일자</th>
                      <th className="py-3 px-3 font-bold whitespace-nowrap">종합 등급 / 점수</th>
                      <th className="py-3 px-3 font-bold whitespace-nowrap">오래달리기/걷기</th>
                      <th className="py-3 px-3 font-bold whitespace-nowrap">
                        {student.gender === 'M' ? '팔굽혀펴기' : '무릎 팔굽혀펴기'}
                      </th>
                      <th className="py-3 px-3 font-bold whitespace-nowrap">앉아윗몸굽히기</th>
                      <th className="py-3 px-3 font-bold whitespace-nowrap">50m 달리기</th>
                      <th className="py-3 px-3 font-bold whitespace-nowrap">BMI</th>
                      <th className="py-3 px-3 font-bold text-right whitespace-nowrap">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {reverseHistory.map((entry) => {
                      const chronoIdx = history.findIndex((h) => h.id === entry.id);
                      const prev = chronoIdx > 0 ? history[chronoIdx - 1] : null;
                      const gColor = getPapsGradeColor(entry.totalGrade);

                      const totalDiff = prev ? entry.totalScore - prev.totalScore : null;
                      const cardioDiff = prev ? entry.cardioValue - prev.cardioValue : null;
                      const strengthDiff = prev ? entry.strengthValue - prev.strengthValue : null;
                      const flexDiff = prev ? Number((entry.flexibilityValue - prev.flexibilityValue).toFixed(1)) : null;
                      const powerDiff = prev ? Number((entry.powerValue - prev.powerValue).toFixed(2)) : null;

                      return (
                        <tr key={entry.id} className="hover:bg-slate-800/30 transition">
                          <td className="py-3 px-3 font-mono font-bold text-white whitespace-nowrap tabular-nums">
                            {entry.measuredAt}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 font-mono tabular-nums">
                              <span className={`font-extrabold ${gColor.text}`}>
                                {entry.totalGrade}등급 ({entry.totalScore}점)
                              </span>
                              {totalDiff !== null && totalDiff !== 0 && (
                                <span
                                  className={`text-[11px] font-bold ${
                                    totalDiff > 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {totalDiff > 0 ? `+${totalDiff}` : totalDiff}점
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="text-white font-bold">
                              {entry.cardioValue}초 ({entry.cardioGrade}급)
                            </div>
                            {cardioDiff !== null && cardioDiff !== 0 && (
                              <div
                                className={`text-[10px] font-bold ${
                                  cardioDiff < 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {cardioDiff > 0 ? `+${cardioDiff}초` : `${cardioDiff}초`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="text-white font-bold">
                              {entry.strengthValue}회 ({entry.strengthGrade}급)
                            </div>
                            {strengthDiff !== null && strengthDiff !== 0 && (
                              <div
                                className={`text-[10px] font-bold ${
                                  strengthDiff > 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {strengthDiff > 0 ? `+${strengthDiff}회` : `${strengthDiff}회`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="text-white font-bold">
                              {entry.flexibilityValue}cm ({entry.flexibilityGrade}급)
                            </div>
                            {flexDiff !== null && flexDiff !== 0 && (
                              <div
                                className={`text-[10px] font-bold ${
                                  flexDiff > 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {flexDiff > 0 ? `+${flexDiff}cm` : `${flexDiff}cm`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <div className="text-white font-bold">
                              {entry.powerValue}초 ({entry.powerGrade}급)
                            </div>
                            {powerDiff !== null && powerDiff !== 0 && (
                              <div
                                className={`text-[10px] font-bold ${
                                  powerDiff < 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {powerDiff > 0 ? `+${powerDiff}초` : `${powerDiff}초`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                            <span className="text-white font-bold">{entry.bmi}</span>{' '}
                            <span className="text-slate-400 text-[11px]">({entry.bmiStatus || '정상'})</span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditEntry(entry)}
                                className="px-2.5 py-1 rounded-lg bg-[#00B4D8]/15 hover:bg-[#00B4D8]/25 border border-[#00B4D8]/30 text-[#00B4D8] text-[11px] font-bold transition inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>수정</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteEntry(entry)}
                                className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 text-[11px] font-bold transition inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>삭제</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Official High School Grade 1 & Grade 2 PAPS Reference Table */}
      <div className="bg-[#14213D] border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <button
          type="button"
          onClick={() => setShowCriteriaTable(!showCriteriaTable)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#00B4D8]" />
            <div>
              <h3 className="text-sm font-bold text-white">
                고등학교 1·2학년 PAPS 공식 평가기준표 (교육부 기준)
              </h3>
              <p className="text-[11px] text-slate-400">
                현재 학생({student.grade}학년 {student.gender === 'M' ? '남학생' : '여학생'}) 적용 기준이 강조 표시됩니다.
              </p>
            </div>
          </div>
          {showCriteriaTable ? (
            <ChevronUp className="w-5 h-5 text-slate-400" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-400" />
          )}
        </button>

        {showCriteriaTable && (
          <div className="space-y-4 pt-2 border-t border-slate-800">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[#0B132B] text-slate-300 border-b border-slate-800">
                    <th className="px-3 py-2.5 font-bold">측정 종목</th>
                    <th className="px-3 py-2.5 font-bold">구분</th>
                    <th className="px-3 py-2.5 font-bold text-emerald-400">1등급 (17~20점)</th>
                    <th className="px-3 py-2.5 font-bold text-[#00B4D8]">2등급 (13~16점)</th>
                    <th className="px-3 py-2.5 font-bold text-amber-400">3등급 (9~12점)</th>
                    <th className="px-3 py-2.5 font-bold text-orange-400">4등급 (5~8점)</th>
                    <th className="px-3 py-2.5 font-bold text-[#FF4B4B]">5등급 (1~4점)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {[
                    { key: 'high-M-1', label: '고1 남' },
                    { key: 'high-M-2', label: '고2 남' },
                    { key: 'high-F-1', label: '고1 여' },
                    { key: 'high-F-2', label: '고2 여' },
                  ].flatMap((row) => {
                    const lr = LONG_RUN_CRITERIA[row.key];
                    const pu = PUSHUP_CRITERIA[row.key];
                    const sr = SIT_AND_REACH_CRITERIA[row.key];
                    const sp = SPRINT_50M_CRITERIA[row.key];
                    const isActive = row.key === activeGradeKey;
                    const highlightCls = isActive ? 'bg-[#00B4D8]/10 text-white font-semibold' : 'text-slate-300';
                    const isMale = row.key.includes('-M-');

                    return [
                      <tr key={`${row.key}-lr`} className={highlightCls}>
                        <td className="px-3 py-2 font-bold">
                          오래달리기/걷기 ({isMale ? '1600m' : '1200m'})
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {row.label} {isActive && <span className="ml-1 text-[10px] text-[#00B4D8]">●</span>}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums">~{lr.g1Max}초</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{lr.g1Max + 1}~{lr.g2Max}초</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{lr.g2Max + 1}~{lr.g3Max}초</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{lr.g3Max + 1}~{lr.g4Max}초</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{lr.g4Max + 1}초~</td>
                      </tr>,
                      <tr key={`${row.key}-pu`} className={highlightCls}>
                        <td className="px-3 py-2 font-bold">
                          {isMale ? '팔굽혀펴기(남)' : '무릎대고 팔굽혀펴기(여)'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.label}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{pu.g1Min}회 이상</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{pu.g2Min}~{pu.g1Min - 1}회</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{pu.g3Min}~{pu.g2Min - 1}회</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{pu.g4Min}~{pu.g3Min - 1}회</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{pu.g4Min - 1}회 이하</td>
                      </tr>,
                      <tr key={`${row.key}-sr`} className={highlightCls}>
                        <td className="px-3 py-2 font-bold">앉아윗몸앞으로굽히기</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.label}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{sr.g1Min.toFixed(1)}cm 이상</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{sr.g2Min.toFixed(1)}~{(sr.g1Min - 0.1).toFixed(1)}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{sr.g3Min.toFixed(1)}~{(sr.g2Min - 0.1).toFixed(1)}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{sr.g4Min.toFixed(1)}~{(sr.g3Min - 0.1).toFixed(1)}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{(sr.g4Min - 0.1).toFixed(1)}cm 이하</td>
                      </tr>,
                      <tr key={`${row.key}-sp`} className={highlightCls}>
                        <td className="px-3 py-2 font-bold">50m 달리기</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.label}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">~{sp.g1Max.toFixed(2)}초</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{(sp.g1Max + 0.01).toFixed(2)}~{sp.g2Max.toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{(sp.g2Max + 0.01).toFixed(2)}~{sp.g3Max.toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{(sp.g3Max + 0.01).toFixed(2)}~{sp.g4Max.toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono tabular-nums">{(sp.g4Max + 0.01).toFixed(2)}초~</td>
                      </tr>,
                    ];
                  })}
                </tbody>
              </table>
            </div>

            {/* BMI Criteria Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
              {[
                { key: 'high-M-1', label: '고1 남학생 BMI' },
                { key: 'high-M-2', label: '고2 남학생 BMI' },
                { key: 'high-F-1', label: '고1 여학생 BMI' },
                { key: 'high-F-2', label: '고2 여학생 BMI' },
              ].map((item) => {
                const b = BMI_CRITERIA[item.key];
                const isActive = item.key === activeGradeKey;
                return (
                  <div
                    key={item.key}
                    className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                      isActive
                        ? 'bg-[#00B4D8]/10 border-[#00B4D8]/40 text-white'
                        : 'bg-[#0B132B]/70 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="font-bold text-[#00B4D8]">{item.label}</div>
                    <div>마름: {b.thinMax} 이하</div>
                    <div className="text-emerald-400 font-semibold">
                      정상: {b.normalMin}~{b.normalMax}
                    </div>
                    {b.overweightMax !== undefined && (
                      <div>과체중: {(b.normalMax + 0.1).toFixed(1)}~{b.overweightMax}</div>
                    )}
                    <div>경도비만: 25.0~{b.mildObeseMax} / 고도: {b.severeObeseMin}↑</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* In-App Delete Confirmation Modal (No window.confirm) */}
      {pendingDeleteEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setPendingDeleteEntry(null)}
        >
          <div
            className="w-full max-w-sm bg-[#14213D] border border-rose-500/40 rounded-2xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h4 className="text-sm font-black text-white">PAPS 측정 기록 삭제</h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                <strong className="text-white font-mono">{pendingDeleteEntry.measuredAt}</strong>에 저장된 PAPS 측정 결과(
                {pendingDeleteEntry.totalGrade}등급 · {pendingDeleteEntry.totalScore}점)를 삭제하시겠습니까?
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteEntry(null)}
                className="px-4 py-2 rounded-xl bg-[#0B132B] hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteEntry}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold"
              >
                기록 삭제
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
