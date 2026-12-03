import React, { useEffect, useState } from 'react';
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
  BookOpen,
  ChevronDown,
  ChevronUp,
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
import { saveStudentPapsAssessment } from '../services/dataService';

interface PapsAssessmentViewProps {
  student: Student;
  onAssessmentUpdated: (updatedStudent: Student) => void;
  onNavigateToExercise: (exerciseId: string) => void;
}

function getInitialValues(student: Student) {
  const paps = student.paps;
  const isMale = student.gender === 'M';

  // 오래달리기/걷기 (초) - 기존 셔틀런(회수) 레거시 값이 180 미만이면 기본 초 값으로 보정
  const cardioValue =
    paps?.cardioType === 'longRun'
      ? paps.cardioValue
      : paps && paps.cardioValue >= 180
      ? paps.cardioValue
      : isMale
      ? 450
      : 440;

  // (무릎대고) 팔굽혀펴기 (회)
  const strengthValue =
    paps?.strengthType === 'pushUp' || paps?.strengthType === 'kneePushUp'
      ? paps.strengthValue
      : paps?.strengthValue ?? (isMale ? 28 : 22);

  // 앉아윗몸앞으로굽히기 (cm)
  const flexibilityValue = paps?.flexibilityValue ?? 11.0;

  // 50m 달리기 (초) - 기존 제자리멀리뛰기(cm) 레거시 값이 30 이상이면 기본 초 값으로 보정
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

export const PapsAssessmentView: React.FC<PapsAssessmentViewProps> = ({
  student,
  onAssessmentUpdated,
  onNavigateToExercise,
}) => {
  const initial = getInitialValues(student);

  const [cardioValue, setCardioValue] = useState<number>(initial.cardioValue);
  const [strengthValue, setStrengthValue] = useState<number>(initial.strengthValue);
  const [flexibilityValue, setFlexibilityValue] = useState<number>(initial.flexibilityValue);
  const [powerValue, setPowerValue] = useState<number>(initial.powerValue);
  const [height, setHeight] = useState<number>(initial.height);
  const [weight, setWeight] = useState<number>(initial.weight);

  const [isSavedNotice, setIsSavedNotice] = useState<boolean>(false);
  const [showCriteriaTable, setShowCriteriaTable] = useState<boolean>(true);

  useEffect(() => {
    const next = getInitialValues(student);
    setCardioValue(next.cardioValue);
    setStrengthValue(next.strengthValue);
    setFlexibilityValue(next.flexibilityValue);
    setPowerValue(next.powerValue);
    setHeight(next.height);
    setWeight(next.weight);
    setIsSavedNotice(false);
  }, [student.id]);

  // Realtime calculated preview using Grade 1 / Grade 2 official PAPS criteria
  const previewAssessment: PAPSAssessment = calculatePapsAssessment(
    student.schoolType,
    student.grade,
    student.gender,
    {
      cardioValue,
      strengthValue,
      flexibilityValue,
      powerValue,
      height,
      weight,
    }
  );

  const criteria = getPapsCriteriaRanges(student.schoolType, student.grade, student.gender);
  const prescription = getPapsPrescription(previewAssessment);
  const gradeColor = getPapsGradeColor(previewAssessment.totalGrade);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const success = saveStudentPapsAssessment(student.id, previewAssessment);
    if (success) {
      setIsSavedNotice(true);
      setTimeout(() => setIsSavedNotice(false), 3000);
      onAssessmentUpdated({
        ...student,
        paps: previewAssessment,
      });
    }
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Banner: Total PAPS Measurement Result */}
      <div
        id="paps-summary-banner"
        className="bg-[#14213D] border-2 border-[#00B4D8]/30 rounded-3xl p-6 shadow-2xl relative overflow-hidden"
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00B4D8]/15 text-[#00B4D8] border border-[#00B4D8]/30 text-xs font-bold">
              <Award className="w-4 h-4" />
              <span>학생건강체력평가 (PAPS) 측정 결과표</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              {student.name} 학생의 체력 등급: <span className={gradeColor.text}>{gradeColor.label}</span>
            </h2>
            <p className="text-xs text-slate-300">
              {student.schoolType === 'middle' ? '중학교' : '고등학교'} {student.grade}학년 {student.gender === 'M' ? '남학생' : '여학생'} 기준 교육부 PAPS 평가기준표 적용
            </p>
          </div>

          {/* Big Score Box */}
          <div className="flex items-center gap-4 bg-[#0B132B] p-4 rounded-2xl border border-slate-700/80">
            <div className="text-center px-3 border-r border-slate-800">
              <div className="text-[10px] uppercase font-bold text-slate-400">종합 점수</div>
              <div className="text-3xl font-black text-white font-mono">
                {previewAssessment.totalScore}
                <span className="text-sm font-normal text-slate-400">/100</span>
              </div>
            </div>
            <div className="text-center px-3">
              <div className="text-[10px] uppercase font-bold text-slate-400">PAPS 등급</div>
              <div className={`text-3xl font-black font-mono ${gradeColor.text}`}>
                {previewAssessment.totalGrade}등급
              </div>
            </div>
          </div>
        </div>

        {/* Personalized Prescription Box */}
        <div className="mt-5 p-4 rounded-2xl bg-[#0B132B]/80 border border-slate-800 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#00B4D8]">
            <Sparkles className="w-4 h-4" />
            <span>맞춤형 체력 분석 및 피드백</span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">{prescription.summary}</p>
          <div className="pt-2 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-400">권장 강화 운동:</span>
            {prescription.recommendedExercises.map((rec, i) => (
              <span
                key={i}
                className="text-[11px] bg-[#14213D] text-[#00B4D8] font-semibold px-2.5 py-0.5 rounded-md border border-[#00B4D8]/30"
              >
                {rec}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Measurement Input Form & Domain Cards */}
      <form onSubmit={handleSave} className="space-y-6">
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
                      className={`text-[11px] font-extrabold px-2 py-0.5 rounded border ${domGradeColor.bg} ${domGradeColor.text} ${domGradeColor.border}`}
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
                      className="w-full bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3 py-2 text-white font-bold text-lg font-mono outline-none"
                    />
                    <span className="text-xs font-bold text-slate-400 shrink-0">{domain.unit}</span>
                  </div>

                  {/* Minute / Second helper for 오래달리기/걷기 */}
                  {domain.id === 'cardio' && (
                    <div className="mt-2.5 p-2 rounded-xl bg-[#0B132B]/90 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>분·초 간편 입력</span>
                        <span className="text-[#00B4D8] font-mono font-bold">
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
                BMI: <span className="font-mono text-[#00B4D8] text-base">{previewAssessment.bmi}</span>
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
                  className="w-full bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3 py-2 text-white font-bold font-mono outline-none"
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
                  className="w-full bg-[#0B132B] border border-slate-700 focus:border-[#00B4D8] rounded-xl px-3 py-2 text-white font-bold font-mono outline-none"
                />
                <span className="text-xs font-bold text-slate-400">kg</span>
              </div>
            </div>
          </div>
        </div>

        {/* Submit Save Button */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          {isSavedNotice ? (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-4 py-3 rounded-xl border border-emerald-500/30">
              <CheckCircle2 className="w-4 h-4" />
              <span>PAPS 측정 결과가 학생 프로필에 안전하게 저장되었습니다!</span>
            </div>
          ) : (
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4" />
              <span>측정값을 입력하고 저장하면 고등학교 1·2학년 기준 등급과 점수가 즉시 반영됩니다.</span>
            </div>
          )}

          <button
            id="save-paps-assessment-btn"
            type="submit"
            className="bg-[#00B4D8] hover:bg-[#00B4D8]/90 text-[#0B132B] font-extrabold py-3.5 px-6 rounded-xl shadow-lg shadow-[#00B4D8]/20 flex items-center gap-2 text-sm transition touch-press-scale shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>PAPS 측정 결과 저장하기</span>
          </button>
        </div>
      </form>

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
                현재 학생({student.grade}학년 {student.gender === 'M' ? '남학생' : '여학생'}) 적용 기준이 파란색으로 강조 표시됩니다.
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
                        <td className="px-3 py-2 font-mono">~{lr.g1Max}초</td>
                        <td className="px-3 py-2 font-mono">{lr.g1Max + 1}~{lr.g2Max}초</td>
                        <td className="px-3 py-2 font-mono">{lr.g2Max + 1}~{lr.g3Max}초</td>
                        <td className="px-3 py-2 font-mono">{lr.g3Max + 1}~{lr.g4Max}초</td>
                        <td className="px-3 py-2 font-mono">{lr.g4Max + 1}초~</td>
                      </tr>,
                      <tr key={`${row.key}-pu`} className={highlightCls}>
                        <td className="px-3 py-2 font-bold">
                          {isMale ? '팔굽혀펴기(남)' : '무릎대고 팔굽혀펴기(여)'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.label}</td>
                        <td className="px-3 py-2 font-mono">{pu.g1Min}회 이상</td>
                        <td className="px-3 py-2 font-mono">{pu.g2Min}~{pu.g1Min - 1}회</td>
                        <td className="px-3 py-2 font-mono">{pu.g3Min}~{pu.g2Min - 1}회</td>
                        <td className="px-3 py-2 font-mono">{pu.g4Min}~{pu.g3Min - 1}회</td>
                        <td className="px-3 py-2 font-mono">{pu.g4Min - 1}회 이하</td>
                      </tr>,
                      <tr key={`${row.key}-sr`} className={highlightCls}>
                        <td className="px-3 py-2 font-bold">앉아윗몸앞으로굽히기</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.label}</td>
                        <td className="px-3 py-2 font-mono">{sr.g1Min.toFixed(1)}cm 이상</td>
                        <td className="px-3 py-2 font-mono">{sr.g2Min.toFixed(1)}~{(sr.g1Min - 0.1).toFixed(1)}</td>
                        <td className="px-3 py-2 font-mono">{sr.g3Min.toFixed(1)}~{(sr.g2Min - 0.1).toFixed(1)}</td>
                        <td className="px-3 py-2 font-mono">{sr.g4Min.toFixed(1)}~{(sr.g3Min - 0.1).toFixed(1)}</td>
                        <td className="px-3 py-2 font-mono">{(sr.g4Min - 0.1).toFixed(1)}cm 이하</td>
                      </tr>,
                      <tr key={`${row.key}-sp`} className={highlightCls}>
                        <td className="px-3 py-2 font-bold">50m 달리기</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.label}</td>
                        <td className="px-3 py-2 font-mono">~{sp.g1Max.toFixed(2)}초</td>
                        <td className="px-3 py-2 font-mono">{(sp.g1Max + 0.01).toFixed(2)}~{sp.g2Max.toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono">{(sp.g2Max + 0.01).toFixed(2)}~{sp.g3Max.toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono">{(sp.g3Max + 0.01).toFixed(2)}~{sp.g4Max.toFixed(2)}</td>
                        <td className="px-3 py-2 font-mono">{(sp.g4Max + 0.01).toFixed(2)}초~</td>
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
    </div>
  );
};
