import { Gender, PAPSAssessment, SchoolType } from '../types';

export interface HigherBetterThreshold {
  g1Min: number;
  g1Best: number;
  g2Min: number;
  g3Min: number;
  g4Min: number;
  g5Min: number;
}

export interface LowerBetterThreshold {
  g1Max: number;
  g1Best: number;
  g2Max: number;
  g3Max: number;
  g4Max: number;
  g5Max: number;
}

export interface BmiThreshold {
  thinMax: number;       // 마름 (~이하)
  normalMin: number;     // 정상 시작
  normalMax: number;     // 정상 끝
  overweightMax?: number; // 과체중 끝 (고2 남학생은 과체중 구간 없음)
  mildObeseMax: number;  // 경도비만 끝 (~29.9)
  severeObeseMin: number; // 고도비만 시작 (30.0~)
}

/**
 * 1. 심폐지구력 — 오래달리기/걷기 (단위: 초, 낮을수록 우수)
 * 남학생: 중·고등 1600m / 여학생: 중·고등 1200m (교육부 PAPS 평가기준표 p.7)
 */
export const LONG_RUN_CRITERIA: Record<string, LowerBetterThreshold> = {
  'middle-M-1': { g1Best: 400, g1Max: 425, g2Max: 502, g3Max: 599, g4Max: 699, g5Max: 791 },
  'middle-M-2': { g1Best: 380, g1Max: 416, g2Max: 487, g3Max: 583, g4Max: 679, g5Max: 774 },
  'middle-M-3': { g1Best: 370, g1Max: 407, g2Max: 472, g3Max: 567, g4Max: 659, g5Max: 761 },
  'middle-F-1': { g1Best: 355, g1Max: 379, g2Max: 442, g3Max: 517, g4Max: 608, g5Max: 661 },
  'middle-F-2': { g1Best: 355, g1Max: 379, g2Max: 442, g3Max: 517, g4Max: 608, g5Max: 661 },
  'middle-F-3': { g1Best: 355, g1Max: 379, g2Max: 442, g3Max: 517, g4Max: 608, g5Max: 661 },

  'high-M-1': { g1Best: 370, g1Max: 398, g2Max: 457, g3Max: 551, g4Max: 639, g5Max: 755 },
  'high-M-2': { g1Best: 370, g1Max: 389, g2Max: 442, g3Max: 535, g4Max: 619, g5Max: 721 },
  'high-M-3': { g1Best: 362, g1Max: 380, g2Max: 427, g3Max: 519, g4Max: 599, g5Max: 701 },
  'high-F-1': { g1Best: 365, g1Max: 379, g2Max: 442, g3Max: 517, g4Max: 608, g5Max: 661 },
  'high-F-2': { g1Best: 365, g1Max: 379, g2Max: 442, g3Max: 517, g4Max: 608, g5Max: 661 },
  'high-F-3': { g1Best: 365, g1Max: 379, g2Max: 442, g3Max: 517, g4Max: 608, g5Max: 661 },
};

/**
 * 2. 근력·근지구력 — 팔굽혀펴기(남) / 무릎대고 팔굽혀펴기(여) (단위: 회, 클수록 우수)
 * 교육부 PAPS 평가기준표 p.16
 */
export const PUSHUP_CRITERIA: Record<string, HigherBetterThreshold> = {
  'middle-M-1': { g1Best: 41, g1Min: 34, g2Min: 25, g3Min: 12, g4Min: 4, g5Min: 0 },
  'middle-M-2': { g1Best: 41, g1Min: 34, g2Min: 25, g3Min: 12, g4Min: 4, g5Min: 0 },
  'middle-M-3': { g1Best: 41, g1Min: 34, g2Min: 25, g3Min: 14, g4Min: 4, g5Min: 0 },
  'middle-F-1': { g1Best: 50, g1Min: 45, g2Min: 24, g3Min: 14, g4Min: 6, g5Min: 0 },
  'middle-F-2': { g1Best: 44, g1Min: 40, g2Min: 24, g3Min: 14, g4Min: 6, g5Min: 0 },
  'middle-F-3': { g1Best: 44, g1Min: 40, g2Min: 24, g3Min: 14, g4Min: 6, g5Min: 0 },

  'high-M-1': { g1Best: 50, g1Min: 46, g2Min: 30, g3Min: 16, g4Min: 7, g5Min: 2 },
  'high-M-2': { g1Best: 54, g1Min: 50, g2Min: 42, g3Min: 25, g4Min: 11, g5Min: 7 },
  'high-M-3': { g1Best: 62, g1Min: 56, g2Min: 46, g3Min: 30, g4Min: 17, g5Min: 7 },
  'high-F-1': { g1Best: 44, g1Min: 40, g2Min: 24, g3Min: 14, g4Min: 6, g5Min: 0 },
  'high-F-2': { g1Best: 44, g1Min: 40, g2Min: 30, g3Min: 18, g4Min: 9, g5Min: 0 },
  'high-F-3': { g1Best: 44, g1Min: 40, g2Min: 30, g3Min: 18, g4Min: 9, g5Min: 0 },
};

/**
 * 3. 유연성 — 앉아윗몸앞으로굽히기 (단위: cm, 클수록 우수)
 * 교육부 PAPS 평가기준표 p.11
 */
export const SIT_AND_REACH_CRITERIA: Record<string, HigherBetterThreshold> = {
  'middle-M-1': { g1Best: 25.0, g1Min: 10.0, g2Min: 6.0, g3Min: 2.0, g4Min: -4.0, g5Min: -5.1 },
  'middle-M-2': { g1Best: 25.0, g1Min: 10.0, g2Min: 7.0, g3Min: 2.0, g4Min: -4.0, g5Min: -5.1 },
  'middle-M-3': { g1Best: 25.0, g1Min: 10.0, g2Min: 7.0, g3Min: 2.6, g4Min: -3.0, g5Min: -5.1 },
  'middle-F-1': { g1Best: 28.0, g1Min: 15.0, g2Min: 11.0, g3Min: 8.0, g4Min: 2.0, g5Min: -0.1 },
  'middle-F-2': { g1Best: 28.0, g1Min: 15.0, g2Min: 11.0, g3Min: 8.0, g4Min: 2.0, g5Min: -0.1 },
  'middle-F-3': { g1Best: 28.0, g1Min: 16.0, g2Min: 11.0, g3Min: 8.0, g4Min: 2.0, g5Min: -0.1 },

  'high-M-1': { g1Best: 28.0, g1Min: 13.0, g2Min: 9.0, g3Min: 4.0, g4Min: -2.0, g5Min: -3.1 },
  'high-M-2': { g1Best: 28.0, g1Min: 16.0, g2Min: 11.0, g3Min: 5.0, g4Min: 0.1, g5Min: -3.1 },
  'high-M-3': { g1Best: 28.0, g1Min: 16.0, g2Min: 11.0, g3Min: 6.0, g4Min: 0.1, g5Min: -3.1 },
  'high-F-1': { g1Best: 28.0, g1Min: 16.0, g2Min: 11.0, g3Min: 8.0, g4Min: 2.0, g5Min: -0.1 },
  'high-F-2': { g1Best: 28.0, g1Min: 17.0, g2Min: 12.0, g3Min: 9.0, g4Min: 5.0, g5Min: -0.1 },
  'high-F-3': { g1Best: 28.0, g1Min: 17.0, g2Min: 12.0, g3Min: 9.0, g4Min: 5.0, g5Min: -0.1 },
};

/**
 * 4. 순발력 — 50m 달리기 (단위: 초, 낮을수록 우수)
 * 교육부 PAPS 평가기준표 p.22
 */
export const SPRINT_50M_CRITERIA: Record<string, LowerBetterThreshold> = {
  'middle-M-1': { g1Best: 7.40, g1Max: 7.50, g2Max: 8.40, g3Max: 9.30, g4Max: 11.50, g5Max: 12.51 },
  'middle-M-2': { g1Best: 7.11, g1Max: 7.30, g2Max: 8.20, g3Max: 9.00, g4Max: 11.50, g5Max: 12.41 },
  'middle-M-3': { g1Best: 6.80, g1Max: 7.00, g2Max: 7.80, g3Max: 8.50, g4Max: 11.00, g5Max: 12.38 },
  'middle-F-1': { g1Best: 8.60, g1Max: 8.80, g2Max: 9.80, g3Max: 10.50, g4Max: 12.20, g5Max: 13.51 },
  'middle-F-2': { g1Best: 8.60, g1Max: 8.80, g2Max: 9.80, g3Max: 10.50, g4Max: 12.20, g5Max: 13.51 },
  'middle-F-3': { g1Best: 8.60, g1Max: 8.80, g2Max: 9.80, g3Max: 10.50, g4Max: 12.20, g5Max: 13.51 },

  'high-M-1': { g1Best: 6.80, g1Max: 7.00, g2Max: 7.60, g3Max: 8.10, g4Max: 10.00, g5Max: 10.74 },
  'high-M-2': { g1Best: 6.50, g1Max: 6.70, g2Max: 7.50, g3Max: 7.90, g4Max: 9.50, g5Max: 9.71 },
  'high-M-3': { g1Best: 6.40, g1Max: 6.70, g2Max: 7.50, g3Max: 7.90, g4Max: 8.70, g5Max: 9.61 },
  'high-F-1': { g1Best: 8.60, g1Max: 8.80, g2Max: 9.80, g3Max: 10.50, g4Max: 12.20, g5Max: 13.51 },
  'high-F-2': { g1Best: 8.60, g1Max: 8.80, g2Max: 9.50, g3Max: 10.50, g4Max: 12.20, g5Max: 13.51 },
  'high-F-3': { g1Best: 8.60, g1Max: 8.80, g2Max: 9.50, g3Max: 10.50, g4Max: 12.20, g5Max: 13.51 },
};

/**
 * 5. 체질량지수(BMI) 비만 평가 기준 (단위: kg/m²)
 * 교육부 PAPS 평가기준표 p.25
 */
export const BMI_CRITERIA: Record<string, BmiThreshold> = {
  'middle-M-1': { thinMax: 15.3, normalMin: 15.4, normalMax: 23.2, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'middle-M-2': { thinMax: 15.7, normalMin: 15.8, normalMax: 23.8, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'middle-M-3': { thinMax: 16.2, normalMin: 16.3, normalMax: 24.3, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'middle-F-1': { thinMax: 15.1, normalMin: 15.2, normalMax: 22.1, overweightMax: 24.7, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'middle-F-2': { thinMax: 15.6, normalMin: 15.7, normalMax: 22.7, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'middle-F-3': { thinMax: 16.2, normalMin: 16.3, normalMax: 23.2, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },

  'high-M-1': { thinMax: 16.7, normalMin: 16.8, normalMax: 24.6, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'high-M-2': { thinMax: 17.2, normalMin: 17.3, normalMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'high-M-3': { thinMax: 17.7, normalMin: 17.8, normalMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'high-F-1': { thinMax: 16.7, normalMin: 16.8, normalMax: 23.6, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'high-F-2': { thinMax: 17.2, normalMin: 17.3, normalMax: 23.8, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
  'high-F-3': { thinMax: 17.6, normalMin: 17.7, normalMax: 23.9, overweightMax: 24.9, mildObeseMax: 29.9, severeObeseMin: 30.0 },
};

function getLookupKey(schoolType: SchoolType, gender: Gender, grade: number): string {
  const boundedGrade = Math.min(Math.max(grade || 1, 1), 3);
  return `${schoolType || 'high'}-${gender}-${boundedGrade}`;
}

function interpolateBandScore(ratio: number, minScore: number, maxScore: number): number {
  const clamped = Math.min(1, Math.max(0, ratio));
  return Math.round(minScore + clamped * (maxScore - minScore));
}

/**
 * 클수록 우수한 종목 등급/점수 계산 (20점 만점: 1등급 17~20, 2등급 13~16, 3등급 9~12, 4등급 5~8, 5등급 1~4)
 */
export function calculateGradeHigherBetter(
  value: number,
  threshold: HigherBetterThreshold
): { grade: number; score: number } {
  if (value >= threshold.g1Min) {
    const span = Math.max(0.1, threshold.g1Best - threshold.g1Min);
    const ratio = (value - threshold.g1Min) / span;
    return { grade: 1, score: interpolateBandScore(ratio, 17, 20) };
  }
  if (value >= threshold.g2Min) {
    const span = Math.max(0.1, threshold.g1Min - threshold.g2Min);
    const ratio = (value - threshold.g2Min) / span;
    return { grade: 2, score: interpolateBandScore(ratio, 13, 16) };
  }
  if (value >= threshold.g3Min) {
    const span = Math.max(0.1, threshold.g2Min - threshold.g3Min);
    const ratio = (value - threshold.g3Min) / span;
    return { grade: 3, score: interpolateBandScore(ratio, 9, 12) };
  }
  if (value >= threshold.g4Min) {
    const span = Math.max(0.1, threshold.g3Min - threshold.g4Min);
    const ratio = (value - threshold.g4Min) / span;
    return { grade: 4, score: interpolateBandScore(ratio, 5, 8) };
  }
  if (value < threshold.g5Min && threshold.g5Min > 0) {
    return { grade: 5, score: value <= 0 ? 0 : 1 };
  }
  const span = Math.max(0.1, threshold.g4Min - threshold.g5Min);
  const ratio = (value - threshold.g5Min) / span;
  return { grade: 5, score: Math.max(0, interpolateBandScore(ratio, 1, 4)) };
}

/**
 * 낮을수록 우수한 종목(달리기 시간) 등급/점수 계산
 */
export function calculateGradeLowerBetter(
  value: number,
  threshold: LowerBetterThreshold
): { grade: number; score: number } {
  if (!value || value <= 0) {
    return { grade: 5, score: 0 };
  }
  if (value <= threshold.g1Max) {
    const span = Math.max(0.01, threshold.g1Max - threshold.g1Best);
    const ratio = (threshold.g1Max - value) / span;
    return { grade: 1, score: interpolateBandScore(ratio, 17, 20) };
  }
  if (value <= threshold.g2Max) {
    const span = Math.max(0.01, threshold.g2Max - threshold.g1Max);
    const ratio = (threshold.g2Max - value) / span;
    return { grade: 2, score: interpolateBandScore(ratio, 13, 16) };
  }
  if (value <= threshold.g3Max) {
    const span = Math.max(0.01, threshold.g3Max - threshold.g2Max);
    const ratio = (threshold.g3Max - value) / span;
    return { grade: 3, score: interpolateBandScore(ratio, 9, 12) };
  }
  if (value <= threshold.g4Max) {
    const span = Math.max(0.01, threshold.g4Max - threshold.g3Max);
    const ratio = (threshold.g4Max - value) / span;
    return { grade: 4, score: interpolateBandScore(ratio, 5, 8) };
  }
  const span = Math.max(0.01, threshold.g5Max - threshold.g4Max);
  const ratio = (threshold.g5Max - value) / span;
  return { grade: 5, score: Math.max(1, interpolateBandScore(ratio, 1, 4)) };
}

export function calculateBmi(
  heightCm: number,
  weightKg: number,
  schoolType: SchoolType = 'high',
  grade: number = 1,
  gender: Gender = 'M'
): {
  bmi: number;
  grade: number;
  score: number;
  status: '마름' | '정상' | '과체중' | '경도비만' | '고도비만';
} {
  if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) {
    return { bmi: 21.0, grade: 1, score: 20, status: '정상' };
  }
  const heightM = heightCm / 100;
  const bmi = Number((weightKg / (heightM * heightM)).toFixed(1));
  const key = getLookupKey(schoolType, gender, grade);
  const thresh = BMI_CRITERIA[key] || BMI_CRITERIA['high-M-1'];

  if (bmi <= thresh.thinMax) {
    return { bmi, grade: 2, score: 16, status: '마름' };
  }
  if (bmi <= thresh.normalMax) {
    return { bmi, grade: 1, score: 20, status: '정상' };
  }
  if (thresh.overweightMax !== undefined && bmi <= thresh.overweightMax) {
    return { bmi, grade: 2, score: 15, status: '과체중' };
  }
  if (bmi <= thresh.mildObeseMax) {
    return { bmi, grade: 3, score: 10, status: '경도비만' };
  }
  return { bmi, grade: 5, score: 4, status: '고도비만' };
}

export function calculatePapsAssessment(
  schoolType: SchoolType,
  grade: number,
  gender: Gender,
  raw: {
    id?: string;
    measuredAt?: string;
    cardioValue: number;
    strengthValue: number;
    flexibilityValue: number;
    powerValue: number;
    height: number;
    weight: number;
  }
): PAPSAssessment {
  const key = getLookupKey(schoolType, gender, grade);

  // 1. 심폐지구력 (오래달리기/걷기, 초)
  const cardioThresh = LONG_RUN_CRITERIA[key] || LONG_RUN_CRITERIA['high-M-1'];
  const cardio = calculateGradeLowerBetter(raw.cardioValue, cardioThresh);

  // 2. 근력/근지구력 (남: 팔굽혀펴기 / 여: 무릎대고 팔굽혀펴기, 회)
  const strengthThresh = PUSHUP_CRITERIA[key] || PUSHUP_CRITERIA['high-M-1'];
  const strength = calculateGradeHigherBetter(raw.strengthValue, strengthThresh);

  // 3. 유연성 (앉아윗몸앞으로굽히기, cm)
  const flexThresh = SIT_AND_REACH_CRITERIA[key] || SIT_AND_REACH_CRITERIA['high-M-1'];
  const flexibility = calculateGradeHigherBetter(raw.flexibilityValue, flexThresh);

  // 4. 순발력 (50m 달리기, 초)
  const powerThresh = SPRINT_50M_CRITERIA[key] || SPRINT_50M_CRITERIA['high-M-1'];
  const power = calculateGradeLowerBetter(raw.powerValue, powerThresh);

  // 5. BMI
  const bmiResult = calculateBmi(raw.height, raw.weight, schoolType, grade, gender);

  // 종합 점수 (5개 영역 합산, 각 20점 만점 -> 100점 만점)
  const totalScore = cardio.score + strength.score + flexibility.score + power.score + bmiResult.score;

  let totalGrade = 5;
  if (totalScore >= 80) totalGrade = 1;
  else if (totalScore >= 60) totalGrade = 2;
  else if (totalScore >= 40) totalGrade = 3;
  else if (totalScore >= 20) totalGrade = 4;
  else totalGrade = 5;

  return {
    ...(raw.id ? { id: raw.id } : {}),
    ...(raw.measuredAt ? { measuredAt: raw.measuredAt } : {}),
    updatedAt: new Date().toISOString(),
    cardioType: 'longRun',
    cardioValue: raw.cardioValue,
    cardioGrade: cardio.grade,
    cardioScore: cardio.score,

    strengthType: gender === 'M' ? 'pushUp' : 'kneePushUp',
    strengthValue: raw.strengthValue,
    strengthGrade: strength.grade,
    strengthScore: strength.score,

    flexibilityValue: raw.flexibilityValue,
    flexibilityGrade: flexibility.grade,
    flexibilityScore: flexibility.score,

    powerType: 'sprint50m',
    powerValue: raw.powerValue,
    powerGrade: power.grade,
    powerScore: power.score,

    height: raw.height,
    weight: raw.weight,
    bmi: bmiResult.bmi,
    bmiGrade: bmiResult.grade,
    bmiScore: bmiResult.score,
    bmiStatus: bmiResult.status,

    totalScore,
    totalGrade,
  };
}

export function formatSecondsToMinSec(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '0초';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  if (mins === 0) return `${secs}초`;
  return `${mins}분 ${secs}초`;
}

export function getPapsCriteriaRanges(
  schoolType: SchoolType,
  grade: number,
  gender: Gender
) {
  const key = getLookupKey(schoolType, gender, grade);
  const longRun = LONG_RUN_CRITERIA[key] || LONG_RUN_CRITERIA['high-M-1'];
  const pushup = PUSHUP_CRITERIA[key] || PUSHUP_CRITERIA['high-M-1'];
  const sitReach = SIT_AND_REACH_CRITERIA[key] || SIT_AND_REACH_CRITERIA['high-M-1'];
  const sprint50m = SPRINT_50M_CRITERIA[key] || SPRINT_50M_CRITERIA['high-M-1'];
  const bmi = BMI_CRITERIA[key] || BMI_CRITERIA['high-M-1'];

  return { longRun, pushup, sitReach, sprint50m, bmi };
}

export function getPapsGradeColor(grade: number): { text: string; bg: string; border: string; label: string } {
  switch (grade) {
    case 1:
      return { text: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', label: '1등급 (아주 높음)' };
    case 2:
      return { text: 'text-[#00B4D8]', bg: 'bg-[#00B4D8]/10', border: 'border-[#00B4D8]/30', label: '2등급 (높음)' };
    case 3:
      return { text: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/30', label: '3등급 (보통)' };
    case 4:
      return { text: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30', label: '4등급 (낮음)' };
    case 5:
    default:
      return { text: 'text-[#FF4B4B]', bg: 'bg-[#FF4B4B]/10', border: 'border-[#FF4B4B]/30', label: '5등급 (아주 낮음)' };
  }
}

export function getPapsPrescription(assessment: PAPSAssessment): {
  summary: string;
  strongestArea: string;
  weakestArea: string;
  recommendedExercises: string[];
} {
  const domains = [
    { name: '심폐지구력', grade: assessment.cardioGrade, score: assessment.cardioScore, exercise: '오래달리기 페이스 & 인터벌 러닝' },
    { name: '근력/근지구력', grade: assessment.strengthGrade, score: assessment.strengthScore, exercise: '푸시업 & 상체 근지구력 루틴' },
    { name: '유연성', grade: assessment.flexibilityGrade, score: assessment.flexibilityScore, exercise: '햄스트링 & 전신 스트레칭 루틴' },
    { name: '순발력', grade: assessment.powerGrade, score: assessment.powerScore, exercise: '50m 가속 스프린트 & 15m 왕복 달리기' },
  ];

  // 정렬: 점수 높은 순(강점), 낮은 순(약점)
  const sortedByScore = [...domains].sort((a, b) => b.score - a.score);
  const strongest = sortedByScore[0];
  const weakest = sortedByScore[sortedByScore.length - 1];

  let summary = '';
  if (assessment.totalGrade <= 2) {
    summary = `전반적인 신체 건강체력이 매우 우수한 상태입니다. 특히 [${strongest.name}] 영역에서 탁월한 기량을 보이며, 현재의 규칙적인 운동 습관을 유지하는 것이 좋습니다.`;
  } else if (assessment.totalGrade === 3) {
    summary = `전체적인 체력 수준이 양호하나, [${weakest.name}] 영역의 체계적인 보완 훈련을 통해 1~2등급으로 향상할 잠재력이 큽니다.`;
  } else {
    summary = `건강체력 향상을 위한 맞춤 트레이닝이 필요합니다. [${weakest.name}] 영역을 집중 강화할 수 있는 안전한 초급 단계 운동부터 점진적으로 시작해 보세요.`;
  }

  const recommendedExercises = domains
    .filter(d => d.grade >= 3)
    .map(d => d.exercise);

  if (recommendedExercises.length === 0) {
    recommendedExercises.push('빌드업 템포런 & 인터벌 달리기', '전신 근지구력 & 유연성 복합 루틴');
  }

  return {
    summary,
    strongestArea: strongest.name,
    weakestArea: weakest.name,
    recommendedExercises,
  };
}
