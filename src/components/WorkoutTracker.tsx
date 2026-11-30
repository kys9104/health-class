import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  CheckCircle2, 
  Volume2, 
  VolumeX, 
  Flame, 
  Zap, 
  Sparkles, 
  CloudCheck,
  Send,
  Plus,
  Minus,
  Maximize2,
  ChevronDown,
  Navigation,
  MapPin,
  Gauge,
  Flag,
  Activity,
  Timer,
  Compass,
  Footprints,
  Radio,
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
import { playTapSound, playCountdownBeep, playSuccessFanfare } from '../utils/audioFeedback';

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

interface GpsPoint {
  lat: number;
  lng: number;
  timestamp: number;
  speed?: number | null; // m/s
  accuracy?: number;
}

interface LapRecord {
  lapNumber: number;
  splitTimeSeconds: number;
  distanceMeters: number;
  paceStr: string;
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

// Haversine formula to compute distance between 2 GPS coordinates in meters
function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * 
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export const WorkoutTracker: React.FC<WorkoutTrackerProps> = ({
  student,
  logs: propLogs,
  preSelectedExerciseId,
  preSelectedDate,
  preSelectedPlannedItemId,
  preferredMode,
  onWorkoutCompleted,
  onLogDeleted,
  onNavigateBack,
}) => {
  const todayStr = getLocalDateString();

  // Tracker Mode: 'result-input' (측정 결과 직접 입력) vs 'standard' (실시간 카운터/타이머) vs 'running-gps' (러닝 & GPS 트래커)
  const resolveInitialMode = (): 'result-input' | 'standard' | 'running-gps' => {
    if (preferredMode) return preferredMode;
    if (preSelectedExerciseId === 'running-gps-tracker' || preSelectedExerciseId?.startsWith('running-')) {
      return 'running-gps';
    }
    if (preSelectedExerciseId && !preSelectedPlannedItemId) {
      return 'standard';
    }
    return 'result-input';
  };

  const [trackerMode, setTrackerMode] = useState<'result-input' | 'standard' | 'running-gps'>(resolveInitialMode);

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

  // Standard Mode States
  const [count, setCount] = useState<number>(0);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [gasSyncStatus, setGasSyncStatus] = useState<'pending' | 'synced' | 'none'>('none');
  const [fullscreenMode, setFullscreenMode] = useState<boolean>(false);

  // Long press reset state
  const [resetHoldProgress, setResetHoldProgress] = useState<number>(0);
  const resetHoldIntervalRef = useRef<NodeJS.Timeout | null>(null);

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

    if (preferredMode) {
      setTrackerMode(preferredMode);
    } else if (preSelectedExerciseId === 'running-gps-tracker' || preSelectedExerciseId?.startsWith('running-')) {
      setTrackerMode('running-gps');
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
  }, [student.id, preSelectedExerciseId, preSelectedDate, preSelectedPlannedItemId, preferredMode]);

  // ================= GPS Running Tracker States =================
  const [gpsRunningTime, setGpsRunningTime] = useState<number>(0); // in seconds
  const [isGpsRunning, setIsGpsRunning] = useState<boolean>(false);
  const [gpsDistanceMeters, setGpsDistanceMeters] = useState<number>(0);
  const [gpsPoints, setGpsPoints] = useState<GpsPoint[]>([]);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState<number>(0);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'searching' | 'active' | 'denied' | 'simulated'>('idle');
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [isSimulatedTrack, setIsSimulatedTrack] = useState<boolean>(false);
  const [laps, setLaps] = useState<LapRecord[]>([]);

  const watchIdRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPointRef = useRef<GpsPoint | null>(null);
  const simAngleRef = useRef<number>(0);

  // Standard Timer Interval
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isRunning && trackerMode === 'standard') {
      interval = setInterval(() => {
        setTimerSeconds(prev => {
          const next = prev + 1;
          if (soundEnabled && next % 10 === 0) {
            playCountdownBeep(false);
          }
          return next;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, soundEnabled, trackerMode]);

  // GPS Running Timer Interval
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isGpsRunning && trackerMode === 'running-gps') {
      interval = setInterval(() => {
        setGpsRunningTime(prev => prev + 1);

        // Track Simulation Mode: simulate running on a standard 400m athletic oval track
        if (isSimulatedTrack) {
          simAngleRef.current = (simAngleRef.current + 0.05) % (Math.PI * 2);
          const centerLat = 34.829;
          const centerLng = 126.115;
          const radiusLat = 0.0006 * Math.sin(simAngleRef.current);
          const radiusLng = 0.0012 * Math.cos(simAngleRef.current);
          const newLat = centerLat + radiusLat;
          const newLng = centerLng + radiusLng;

          const newPoint: GpsPoint = {
            lat: newLat,
            lng: newLng,
            timestamp: Date.now(),
            speed: 2.9, // ~10.4 km/h
            accuracy: 3
          };

          setGpsPoints(prev => [...prev.slice(-300), newPoint]);
          setGpsDistanceMeters(prev => prev + 2.9);
          setCurrentSpeedKmh(10.4);
          setGpsStatus('simulated');
          setGpsAccuracyMeters(3);
        }
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isGpsRunning, trackerMode, isSimulatedTrack]);

  // GPS WatchPosition Handler
  useEffect(() => {
    if (isGpsRunning && trackerMode === 'running-gps' && !isSimulatedTrack) {
      if (!('geolocation' in navigator)) {
        setGpsStatus('denied');
        return;
      }

      setGpsStatus('searching');

      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude, speed, accuracy } = position.coords;
          setGpsAccuracyMeters(accuracy);
          setGpsStatus('active');

          const newPoint: GpsPoint = {
            lat: latitude,
            lng: longitude,
            timestamp: position.timestamp,
            speed: speed,
            accuracy: accuracy,
          };

          // Filter out low accuracy jumps (>50m) and compute distance
          if (lastPointRef.current) {
            const dist = calculateHaversineDistance(
              lastPointRef.current.lat,
              lastPointRef.current.lng,
              latitude,
              longitude
            );

            // Filter stationary GPS jitter (<1.5 meters)
            if (dist >= 1.5 && accuracy <= 40) {
              setGpsDistanceMeters(prev => prev + dist);
              lastPointRef.current = newPoint;
              setGpsPoints(prev => [...prev.slice(-400), newPoint]);

              // Calculate current speed in km/h
              if (speed !== null && speed !== undefined && speed >= 0) {
                setCurrentSpeedKmh(Number((speed * 3.6).toFixed(1)));
              } else {
                const timeDiff = (newPoint.timestamp - (lastPointRef.current?.timestamp || newPoint.timestamp)) / 1000;
                if (timeDiff > 0) {
                  setCurrentSpeedKmh(Number(((dist / timeDiff) * 3.6).toFixed(1)));
                }
              }
            }
          } else {
            lastPointRef.current = newPoint;
            setGpsPoints([newPoint]);
          }
        },
        (error) => {
          console.warn('Geolocation error:', error);
          if (error.code === error.PERMISSION_DENIED) {
            setGpsStatus('denied');
          } else {
            setGpsStatus('searching');
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 1000,
        }
      );
    } else {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    }

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isGpsRunning, trackerMode, isSimulatedTrack]);

  // Render Live Route on Canvas
  useEffect(() => {
    if (trackerMode !== 'running-gps') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear canvas with dark athletic track theme
    ctx.fillStyle = '#0B132B';
    ctx.fillRect(0, 0, width, height);

    // Draw subtle athletic track grid & concentric circles
    ctx.strokeStyle = '#1E3A5F';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);

    for (let x = 40; x < width; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 40; y < height; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    if (gpsPoints.length === 0) {
      // Empty state preview: Athletic 400m Track graphic
      ctx.strokeStyle = '#00B4D8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(width / 2, height / 2, width * 0.35, height * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 12px Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isGpsRunning ? 'GPS 위치 수신 중... 트랙을 달리기 시작하세요' : '[러닝 시작]을 누르면 실시간 경로가 그려집니다',
        width / 2,
        height / 2 + 5
      );
      return;
    }

    // Determine bounding box
    const lats = gpsPoints.map(p => p.lat);
    const lngs = gpsPoints.map(p => p.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const latSpan = Math.max(0.0003, maxLat - minLat);
    const lngSpan = Math.max(0.0003, maxLng - minLng);

    const padding = 35;
    const drawWidth = width - padding * 2;
    const drawHeight = height - padding * 2;

    const toCanvasX = (lng: number) => padding + ((lng - minLng) / lngSpan) * drawWidth;
    const toCanvasY = (lat: number) => height - padding - ((lat - minLat) / latSpan) * drawHeight;

    // Draw route path line
    ctx.beginPath();
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#00B4D8');
    gradient.addColorStop(1, '#10B981');
    ctx.strokeStyle = gradient;

    gpsPoints.forEach((p, idx) => {
      const x = toCanvasX(p.lng);
      const y = toCanvasY(p.lat);
      if (idx === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();

    // Draw Start Marker
    const startX = toCanvasX(gpsPoints[0].lng);
    const startY = toCanvasY(gpsPoints[0].lat);
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(startX, startY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('출발', startX, startY - 10);

    // Draw Current Position Pulsing Marker
    const currentPoint = gpsPoints[gpsPoints.length - 1];
    const currX = toCanvasX(currentPoint.lng);
    const currY = toCanvasY(currentPoint.lat);

    ctx.fillStyle = 'rgba(0, 180, 216, 0.35)';
    ctx.beginPath();
    ctx.arc(currX, currY, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#00B4D8';
    ctx.beginPath();
    ctx.arc(currX, currY, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

  }, [gpsPoints, trackerMode, isGpsRunning]);

  // Lap / Split Recording
  const handleRecordLap = () => {
    if (!isGpsRunning) return;
    const lapNum = laps.length + 1;
    const prevDist = laps.reduce((acc, l) => acc + l.distanceMeters, 0);
    const lapDist = Math.max(0, gpsDistanceMeters - prevDist);
    const prevTime = laps.reduce((acc, l) => acc + l.splitTimeSeconds, 0);
    const lapTime = Math.max(1, gpsRunningTime - prevTime);

    const lapPaceSecPerKm = lapDist > 0 ? (lapTime / (lapDist / 1000)) : 0;
    const paceStr = formatPace(lapPaceSecPerKm);

    const newLap: LapRecord = {
      lapNumber: lapNum,
      splitTimeSeconds: lapTime,
      distanceMeters: Math.round(lapDist),
      paceStr: paceStr
    };

    setLaps(prev => [...prev, newLap]);
    if (soundEnabled) playTapSound();
  };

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

  // Estimated calories: weight(kg) * distance(km) * 1.036
  const studentWeight = student.paps?.weight || 62;
  const distanceKm = Number((gpsDistanceMeters / 1000).toFixed(2));
  const estimatedCalories = Math.round(studentWeight * distanceKm * 1.036);
  const averagePaceSecPerKm = distanceKm > 0 ? gpsRunningTime / distanceKm : 0;
  const averagePaceStr = formatPace(averagePaceSecPerKm);

  // Standard Touch Tap Handlers
  const handleTouchZoneClick = (e: React.MouseEvent | React.TouchEvent) => {
    if (selectedExercise.mode === 'counter') {
      setCount(prev => {
        const next = prev + 1;
        if (soundEnabled) playTapSound();
        if ('vibrate' in navigator) {
          try { navigator.vibrate(20); } catch { /* ignore */ }
        }
        return next;
      });
    } else {
      if (!isRunning) {
        setIsRunning(true);
        if (soundEnabled) playCountdownBeep(false);
      } else {
        setIsRunning(false);
      }
    }
  };

  const startResetHold = () => {
    if (resetHoldIntervalRef.current) clearInterval(resetHoldIntervalRef.current);
    let progress = 0;
    resetHoldIntervalRef.current = setInterval(() => {
      progress += 10;
      setResetHoldProgress(progress);
      if (progress >= 100) {
        clearInterval(resetHoldIntervalRef.current!);
        resetWorkout();
        if (soundEnabled) playCountdownBeep(true);
      }
    }, 120);
  };

  const cancelResetHold = () => {
    if (resetHoldIntervalRef.current) {
      clearInterval(resetHoldIntervalRef.current);
      resetHoldIntervalRef.current = null;
    }
    setResetHoldProgress(0);
  };

  const resetWorkout = () => {
    setCount(0);
    setTimerSeconds(0);
    setIsRunning(false);
    setResetHoldProgress(0);
    setSaveSuccess(false);
    setGasSyncStatus('none');
  };

  const resetGpsRunning = () => {
    setIsGpsRunning(false);
    setGpsRunningTime(0);
    setGpsDistanceMeters(0);
    setGpsPoints([]);
    setCurrentSpeedKmh(0);
    setLaps([]);
    lastPointRef.current = null;
    setSaveSuccess(false);
    setGasSyncStatus('none');
  };

  const handleManualIncrement = (amount: number) => {
    if (selectedExercise.mode === 'counter') {
      setCount(prev => Math.max(0, prev + amount));
      if (soundEnabled && amount > 0) playTapSound();
    } else {
      setTimerSeconds(prev => Math.max(0, prev + amount));
    }
  };

  // Complete and Save Running GPS Record
  const handleSaveGpsRunning = async () => {
    setErrorNotice(null);
    if (gpsRunningTime <= 0 && gpsDistanceMeters <= 0) {
      setErrorNotice('러닝 측정 기록이 없습니다. 달리기를 시작한 후 기록을 저장하세요.');
      return;
    }

    setIsGpsRunning(false);
    setIsSaving(true);

    try {
      const config = getAppConfig();
      const hasGas = !!config.gasWebhookUrl;
      setGasSyncStatus(hasGas ? 'pending' : 'none');

      const savedLog = await addWorkoutLog({
        studentId: student.id,
        studentName: student.name,
        schoolType: student.schoolType,
        grade: student.grade,
        classNum: student.classNum,
        number: student.number,
        gender: student.gender,
        exerciseId: 'running-gps-tracker',
        exerciseName: '실시간 야외/트랙 러닝 (GPS 트래커 연동)',
        category: 'running',
        recordType: 'timer',
        value: gpsRunningTime,
        unit: '초',
        distanceKm,
        dateFormatted: resultDate,
        durationSeconds: gpsRunningTime,
        notes: `${distanceKm}km · 평균 페이스 ${averagePaceStr}/km · 소모 칼로리 ${estimatedCalories}kcal${laps.length > 0 ? ` · 랩 ${laps.length}개` : ''}`,
      });

      try {
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#00B4D8', '#10B981', '#FFD166'],
        });
      } catch {
        /* ignore */
      }

      if (soundEnabled) playSuccessFanfare();

      setSaveSuccess(true);
      setGasSyncStatus(hasGas ? 'synced' : 'none');
      setLocalLogs(prev => [savedLog, ...prev.filter(l => l.id !== savedLog.id)]);

      if (onWorkoutCompleted) {
        onWorkoutCompleted(savedLog);
      }
    } catch (err) {
      console.error(err);
      setErrorNotice('러닝 기록 저장 중 문제가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  // Complete and Submit Standard Exercise
  const handleCompleteAndSave = async () => {
    setErrorNotice(null);
    const value = selectedExercise.mode === 'counter' ? count : timerSeconds;
    if (value <= 0) {
      setErrorNotice('측정된 운동 기록이 0입니다. 운동을 수행한 후 기록을 저장하세요.');
      return;
    }

    setIsRunning(false);
    setIsSaving(true);

    try {
      const config = getAppConfig();
      const hasGas = !!config.gasWebhookUrl;
      setGasSyncStatus(hasGas ? 'pending' : 'none');

      let savedLog: WorkoutLog;
      if (linkedPlannedItemId) {
        const res = await recordPlannedExerciseResult(
          student,
          linkedPlannedItemId,
          1,
          value,
          resultDate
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
            value,
            unit: selectedExercise.unit,
            dateFormatted: resultDate,
            durationSeconds: selectedExercise.mode === 'timer' ? timerSeconds : Math.round(count * 2.5),
            notes: '',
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
          value,
          unit: selectedExercise.unit,
          dateFormatted: resultDate,
          durationSeconds: selectedExercise.mode === 'timer' ? timerSeconds : Math.round(count * 2.5),
          notes: '',
        });
      }

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#00B4D8', '#FF4B4B', '#F1F5F9', '#FFD166'],
        });
      } catch {
        /* ignore */
      }

      if (soundEnabled) playSuccessFanfare();

      setSaveSuccess(true);
      setGasSyncStatus(hasGas ? 'synced' : 'none');
      setLocalLogs(prev => [savedLog, ...prev.filter(l => l.id !== savedLog.id)]);

      if (onWorkoutCompleted) {
        onWorkoutCompleted(savedLog);
      }
    } catch (err) {
      console.error(err);
      setErrorNotice('기록 저장 중 문제가 발생했습니다.');
    } finally {
      setIsSaving(false);
    }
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

  const isCounter = selectedExercise.mode === 'counter';
  const currentValue = isCounter ? count : timerSeconds;
  const targetGoal = selectedExercise.defaultGoal;
  const progressPercent = Math.min(100, Math.round((currentValue / targetGoal) * 100));

  return (
    <div className={`max-w-5xl mx-auto px-4 py-6 space-y-5 ${fullscreenMode ? 'fixed inset-0 z-50 bg-[#0B132B] overflow-y-auto' : ''}`}>
      {/* Measurement & Result Input Dashboard Header */}
      <div className="bg-gradient-to-r from-[#14213D] via-[#1E3A5F] to-[#0B132B] border border-[#1E3A5F] rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#00B4D8]/15 border border-[#00B4D8]/30 text-[#00B4D8] text-xs font-bold">
            <ClipboardEdit className="w-3.5 h-3.5" />
            <span>운동 측정 및 결과 기록 전용 대시보드</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            {student.name} 학생의 운동 측정·결과 입력
          </h1>
          <p className="text-xs text-slate-300">
            직접 세트·개수·시간 결과를 입력하거나, 실시간 카운터·타이머 및 GPS 러닝으로 측정 결과를 기록하세요.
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

      {/* Top Mode Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#14213D] border border-slate-700/80 rounded-2xl">
        <button
          type="button"
          id="tab-mode-result-input-btn"
          onClick={() => {
            setTrackerMode('result-input');
            setSaveSuccess(false);
            setErrorNotice(null);
          }}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
            trackerMode === 'result-input'
              ? 'bg-[#00B4D8] text-[#0B132B] shadow-sm font-black'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <ClipboardEdit className="w-4 h-4" />
          <span>측정 결과 직접 입력</span>
        </button>

        <button
          type="button"
          id="tab-mode-standard-btn"
          onClick={() => {
            setTrackerMode('standard');
            setSaveSuccess(false);
            setErrorNotice(null);
          }}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
            trackerMode === 'standard'
              ? 'bg-[#00B4D8] text-[#0B132B] shadow-sm font-black'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>실시간 카운터 / 타이머</span>
        </button>

        <button
          type="button"
          id="tab-mode-running-gps-btn"
          onClick={() => {
            setTrackerMode('running-gps');
            setSaveSuccess(false);
            setErrorNotice(null);
          }}
          className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
            trackerMode === 'running-gps'
              ? 'bg-[#00B4D8] text-[#0B132B] shadow-sm font-black'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Navigation className="w-4 h-4" />
          <span>실시간 러닝 & GPS 트래커</span>
        </button>
      </div>

      {/* Inline Error Banner */}
      {errorNotice && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODE 0: DIRECT RESULT INPUT (날짜별 측정 결과 입력)                       */}
      {/* ========================================================================= */}
      {trackerMode === 'result-input' ? (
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
      ) : trackerMode === 'running-gps' ? (
        <div className="space-y-4">
          {/* GPS Running Banner & Controls */}
          <div className="bg-[#14213D] border border-slate-700/80 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-500 to-[#00B4D8] p-0.5 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                  <div className="w-full h-full bg-[#0B132B] rounded-[14px] flex items-center justify-center">
                    <Navigation className="w-5 h-5 text-emerald-400" />
                  </div>
                </div>
                <div>
                  <h2 className="text-lg font-black text-white flex items-center gap-2">
                    <span>실시간 야외/트랙 러닝 GPS 트래커</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      LIVE GPS
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    스마트 기기의 GPS로 이동 거리, 1km 페이스, 소모 칼로리를 정밀 측정합니다.
                  </p>
                </div>
              </div>

              {/* GPS Signal Status Badge */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B132B] border border-slate-700 text-xs">
                  <Radio className={`w-3.5 h-3.5 ${
                    gpsStatus === 'active' ? 'text-emerald-400 animate-pulse' :
                    gpsStatus === 'simulated' ? 'text-[#00B4D8]' :
                    gpsStatus === 'searching' ? 'text-amber-400 animate-spin' :
                    gpsStatus === 'denied' ? 'text-[#FF4B4B]' : 'text-slate-500'
                  }`} />
                  <span className="font-bold text-slate-200">
                    {gpsStatus === 'active' ? `GPS 정상 (±${Math.round(gpsAccuracyMeters || 3)}m)` :
                     gpsStatus === 'simulated' ? '400m 트랙 시뮬레이션' :
                     gpsStatus === 'searching' ? 'GPS 위성 탐색 중...' :
                     gpsStatus === 'denied' ? 'GPS 권한 필요' : 'GPS 대기 중'}
                  </span>
                </div>

                {/* Simulation Mode Toggle (Useful for indoor gyms or desktop testing) */}
                <button
                  type="button"
                  id="gps-simulation-toggle-btn"
                  onClick={() => {
                    setIsSimulatedTrack(!isSimulatedTrack);
                    if (!isSimulatedTrack) {
                      setGpsStatus('simulated');
                    } else {
                      setGpsStatus('idle');
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    isSimulatedTrack
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-[#0B132B] text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                  title="실내 운동장 트랙 시뮬레이션 토글"
                >
                  {isSimulatedTrack ? '⚡ 트랙 시뮬레이션 켜짐' : '실내 트랙 시뮬레이션'}
                </button>
              </div>
            </div>

            {/* Giant Running Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2">
              {/* Metric 1: Elapsed Running Time */}
              <div className="bg-[#0B132B] p-4 rounded-2xl border border-slate-800 text-center">
                <div className="text-[11px] font-bold text-slate-400 flex items-center justify-center gap-1 mb-1">
                  <Timer className="w-3.5 h-3.5 text-[#00B4D8]" />
                  <span>달린 시간</span>
                </div>
                <div className="text-3xl sm:text-4xl font-black text-white font-mono tracking-tight">
                  {formatTime(gpsRunningTime)}
                </div>
              </div>

              {/* Metric 2: Distance (km) */}
              <div className="bg-[#0B132B] p-4 rounded-2xl border border-slate-800 text-center">
                <div className="text-[11px] font-bold text-slate-400 flex items-center justify-center gap-1 mb-1">
                  <Footprints className="w-3.5 h-3.5 text-emerald-400" />
                  <span>이동 거리</span>
                </div>
                <div className="text-3xl sm:text-4xl font-black text-emerald-400 font-mono tracking-tight">
                  {distanceKm}
                  <span className="text-sm font-bold text-slate-400 ml-1">km</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">({Math.round(gpsDistanceMeters)} m)</div>
              </div>

              {/* Metric 3: Average / Current Pace */}
              <div className="bg-[#0B132B] p-4 rounded-2xl border border-slate-800 text-center">
                <div className="text-[11px] font-bold text-slate-400 flex items-center justify-center gap-1 mb-1">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" />
                  <span>평균 페이스</span>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-amber-300 font-mono tracking-tight">
                  {averagePaceStr}
                  <span className="text-xs font-semibold text-slate-400 ml-0.5">/km</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">현재: {currentSpeedKmh} km/h</div>
              </div>

              {/* Metric 4: Estimated Calories */}
              <div className="bg-[#0B132B] p-4 rounded-2xl border border-slate-800 text-center">
                <div className="text-[11px] font-bold text-slate-400 flex items-center justify-center gap-1 mb-1">
                  <Flame className="w-3.5 h-3.5 text-[#FF4B4B]" />
                  <span>소모 칼로리</span>
                </div>
                <div className="text-3xl sm:text-4xl font-black text-[#FF4B4B] font-mono tracking-tight">
                  {estimatedCalories}
                  <span className="text-sm font-bold text-slate-400 ml-1">kcal</span>
                </div>
              </div>
            </div>

            {/* Live GPS Track Canvas Visualizer */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="font-bold text-slate-300 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#00B4D8]" />
                  <span>실시간 GPS 러닝 경로 맵</span>
                </span>
                <span className="text-[11px] text-slate-400">
                  위치 좌표 {gpsPoints.length}개 기록됨
                </span>
              </div>
              <div className="relative rounded-2xl overflow-hidden border border-slate-800 shadow-inner">
                <canvas
                  ref={canvasRef}
                  width={720}
                  height={260}
                  className="w-full h-52 sm:h-64 block bg-[#0B132B]"
                />
              </div>
            </div>

            {/* Running Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                id="gps-run-start-pause-btn"
                onClick={() => {
                  const nextState = !isGpsRunning;
                  setIsGpsRunning(nextState);
                  if (nextState) {
                    if (soundEnabled) playCountdownBeep(false);
                  }
                }}
                className={`flex-1 py-4 px-6 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-xl transition touch-press-scale ${
                  isGpsRunning
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-500/20'
                    : 'bg-gradient-to-r from-emerald-500 to-[#00B4D8] hover:from-emerald-600 hover:to-[#00B4D8]/90 text-slate-950 shadow-emerald-500/20'
                }`}
              >
                {isGpsRunning ? (
                  <>
                    <Pause className="w-5 h-5 fill-slate-950" />
                    <span>러닝 일시정지</span>
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-slate-950" />
                    <span>{gpsRunningTime > 0 ? '러닝 이어서 달리기' : '러닝 시작하기 (START)'}</span>
                  </>
                )}
              </button>

              {/* Lap Split Button */}
              {isGpsRunning && (
                <button
                  type="button"
                  id="gps-run-lap-btn"
                  onClick={handleRecordLap}
                  className="py-4 px-5 rounded-2xl bg-[#0B132B] hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-sm flex items-center gap-1.5 transition active:scale-95"
                >
                  <Flag className="w-4 h-4 text-[#00B4D8]" />
                  <span>구간 랩(Lap) 기록</span>
                </button>
              )}

              {/* Reset GPS Button */}
              <button
                type="button"
                id="gps-run-reset-btn"
                onClick={resetGpsRunning}
                className="py-4 px-4 rounded-2xl bg-[#0B132B] hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-white transition"
                title="러닝 기록 초기화"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
            </div>

            {/* Lap Records Table (if any) */}
            {laps.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-800 space-y-2">
                <div className="text-xs font-bold text-slate-300">구간별 랩(Lap) 스플릿 기록:</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {laps.map((lap) => (
                    <div key={lap.lapNumber} className="bg-[#0B132B] p-2.5 rounded-xl border border-slate-800 text-xs">
                      <div className="font-bold text-[#00B4D8] flex items-center justify-between">
                        <span>LAP {lap.lapNumber}</span>
                        <span className="text-white font-mono">{formatTime(lap.splitTimeSeconds)}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center justify-between mt-1">
                        <span>{lap.distanceMeters}m</span>
                        <span className="text-amber-300 font-semibold">{lap.paceStr}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Final Save to Firebase Card */}
          <div className="bg-[#14213D] border border-slate-700/80 rounded-3xl p-5 shadow-xl space-y-3">
            <button
              type="button"
              id="save-gps-run-btn"
              onClick={handleSaveGpsRunning}
              disabled={isSaving || (gpsRunningTime <= 0 && gpsDistanceMeters <= 0)}
              className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#00B4D8] via-[#0096c7] to-emerald-500 hover:from-[#00B4D8]/90 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-xl shadow-[#00B4D8]/20 transition touch-press-scale disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <span>러닝 기록 동기화 저장 중...</span>
              ) : saveSuccess ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-950" />
                  <span>러닝 기록 저장 완료! 🎉</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 text-slate-950" />
                  <span>러닝 종료 및 기록 저장하기</span>
                </>
              )}
            </button>

            {saveSuccess && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between text-xs text-emerald-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Firebase DB 러닝 기록 저장 완료</span>
                </div>
                {gasSyncStatus === 'synced' && (
                  <div className="flex items-center gap-1.5 text-xs text-[#00B4D8]">
                    <CloudCheck className="w-4 h-4" />
                    <span>구글 시트 연동 전송됨</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* MODE 2: STANDARD EXERCISE COUNTER / TIMER                                */
        /* ========================================================================= */
        <div>
          {/* Exercise Selector Header */}
          <div className="bg-[#14213D] border border-[#1E3A5F] rounded-2xl p-4 mb-4 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="w-10 h-10 rounded-xl bg-[#00B4D8]/15 border border-[#00B4D8]/30 flex items-center justify-center text-[#00B4D8] shrink-0">
                <Flame className="w-5 h-5 text-[#00B4D8]" />
              </div>
              <div className="flex-1">
                <div className="text-[11px] text-slate-400 font-semibold flex items-center gap-1.5">
                  <span>{selectedExercise.targetPaps}</span>
                  <span className="text-[#00B4D8] font-bold">• {selectedExercise.difficulty}</span>
                </div>
                <div className="relative inline-block w-full sm:w-auto mt-0.5">
                  <select
                    id="exercise-select-dropdown"
                    value={selectedExercise.id}
                    onChange={(e) => {
                      const item = EXERCISE_DATABASE.find(x => x.id === e.target.value);
                      if (item) {
                        setSelectedExercise(item);
                        resetWorkout();
                      }
                    }}
                    className="w-full bg-[#0B132B] text-white text-base font-bold py-1.5 px-3 pr-8 rounded-xl border border-slate-700 outline-none appearance-none cursor-pointer hover:border-[#00B4D8]"
                  >
                    {EXERCISE_DATABASE.map(ex => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.mode === 'counter' ? '횟수 카운터' : '초 타이머'})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>

          {/* Main Touch-Anywhere Interactive Stage */}
          <div className="relative">
            <div
              id="workout-touch-stage"
              onClick={handleTouchZoneClick}
              className={`w-full min-h-[340px] sm:min-h-[420px] rounded-3xl p-6 flex flex-col items-center justify-between border-2 transition-all cursor-pointer relative overflow-hidden select-none active:scale-[0.99] ${
                isCounter
                  ? 'bg-gradient-to-b from-[#14213D] via-[#0B132B] to-[#14213D] border-[#00B4D8]/50 shadow-2xl shadow-[#00B4D8]/10'
                  : isRunning
                  ? 'bg-gradient-to-b from-[#0B132B] via-[#14213D] to-[#0B132B] border-emerald-500/60 shadow-2xl shadow-emerald-500/15'
                  : 'bg-gradient-to-b from-[#14213D] to-[#0B132B] border-amber-500/40 shadow-xl'
              }`}
            >
              {/* Subtle Background Rings */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-10">
                <div className="w-72 h-72 rounded-full border-4 border-dashed border-[#00B4D8] animate-spin" style={{ animationDuration: '40s' }} />
              </div>

              {/* Goal Progress Pill */}
              <div className="z-10 flex items-center justify-between w-full max-w-sm px-2">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0B132B]/80 border border-slate-700 text-xs font-semibold text-slate-300">
                  <Sparkles className="w-3.5 h-3.5 text-[#00B4D8]" />
                  <span>권장 목표: {selectedExercise.defaultGoal}{selectedExercise.unit}</span>
                </div>
                <div className="text-xs font-bold text-[#00B4D8] bg-[#00B4D8]/10 px-2.5 py-0.5 rounded-full border border-[#00B4D8]/30">
                  달성률 {progressPercent}%
                </div>
              </div>

              {/* Giant Number / Time Display */}
              <div className="z-10 text-center my-auto py-4">
                <div 
                  id="tracker-display-value"
                  className="font-black text-7xl sm:text-9xl text-white tracking-tighter drop-shadow-lg font-mono"
                >
                  {isCounter ? count : formatTime(timerSeconds)}
                </div>

                <div className="text-xs sm:text-sm font-bold uppercase tracking-widest text-[#00B4D8] mt-2 flex items-center justify-center gap-2">
                  <span>{isCounter ? '화면을 터치할 때마다 +1회' : isRunning ? '측정 중 (화면 터치 시 일시정지)' : '화면 터치하여 타이머 시작'}</span>
                </div>
              </div>

              {/* Target Progress Bar */}
              <div className="w-full max-w-md z-10 space-y-1.5">
                <div className="w-full bg-[#0B132B] h-2.5 rounded-full overflow-hidden border border-slate-800">
                  <div 
                    className={`h-full transition-all duration-300 ${
                      progressPercent >= 100 
                        ? 'bg-gradient-to-r from-[#00B4D8] via-emerald-400 to-[#FF4B4B]' 
                        : 'bg-gradient-to-r from-[#00B4D8] to-[#0096c7]'
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Quick Stepper Buttons (+1, -1) */}
            <div className="flex items-center justify-center gap-4 mt-4">
              <button
                id="tracker-minus-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleManualIncrement(isCounter ? -1 : -10);
                }}
                className="w-12 h-12 rounded-2xl bg-[#14213D] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center shadow-lg transition active:scale-95"
                title={isCounter ? "-1회" : "-10초"}
              >
                <Minus className="w-5 h-5" />
              </button>

              {!isCounter && (
                <button
                  id="tracker-play-pause-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsRunning(!isRunning);
                  }}
                  className={`px-6 py-3.5 rounded-2xl font-bold text-sm flex items-center gap-2 shadow-lg transition active:scale-95 ${
                    isRunning
                      ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-500/20'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-emerald-500/20'
                  }`}
                >
                  {isRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  <span>{isRunning ? '일시정지' : '타이머 시작'}</span>
                </button>
              )}

              <button
                id="tracker-plus-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleManualIncrement(isCounter ? 1 : 10);
                }}
                className="w-12 h-12 rounded-2xl bg-[#14213D] border border-slate-700 text-[#00B4D8] hover:text-white flex items-center justify-center shadow-lg transition active:scale-95"
                title={isCounter ? "+1회" : "+10초"}
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Reset with Accident-Prevention Long Press UI & Complete Save Button */}
          <div className="mt-6 bg-[#14213D] border border-[#1E3A5F] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                id="long-press-reset-btn"
                type="button"
                onMouseDown={startResetHold}
                onMouseUp={cancelResetHold}
                onMouseLeave={cancelResetHold}
                onTouchStart={startResetHold}
                onTouchEnd={cancelResetHold}
                className="w-full sm:w-auto relative px-4 py-3 rounded-xl bg-[#0B132B] border border-slate-700 text-slate-400 hover:text-white text-xs font-bold flex items-center justify-center gap-2 overflow-hidden transition"
              >
                <div 
                  className="absolute inset-0 bg-[#FF4B4B]/30 transition-all pointer-events-none"
                  style={{ width: `${resetHoldProgress}%` }}
                />
                <RotateCcw className="w-4 h-4 text-[#FF4B4B]" />
                <span className="relative z-10">
                  {resetHoldProgress > 0 ? `초기화 중... (${resetHoldProgress}%)` : '길게 눌러 초기화 (오작동 방지)'}
                </span>
              </button>

              <button
                id="save-workout-result-btn"
                type="button"
                onClick={handleCompleteAndSave}
                disabled={isSaving || currentValue <= 0}
                className="w-full flex-1 bg-gradient-to-r from-[#00B4D8] via-[#0096c7] to-[#0077b6] hover:from-[#00B4D8]/90 hover:to-[#0077b6]/90 disabled:opacity-40 disabled:cursor-not-allowed text-[#0B132B] font-extrabold py-3 px-6 rounded-xl shadow-lg shadow-[#00B4D8]/20 flex items-center justify-center gap-2 text-sm transition touch-press-scale"
              >
                {isSaving ? (
                  <span>클라우드 동기화 저장 중...</span>
                ) : saveSuccess ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-950" />
                    <span>기록 저장 완료!</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>측정 완료 및 이중 자동 저장</span>
                  </>
                )}
              </button>
            </div>

            {saveSuccess && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between text-xs text-emerald-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Firebase DB 실시간 저장 완료</span>
                </div>
                {gasSyncStatus === 'synced' && (
                  <div className="flex items-center gap-1.5 text-xs text-[#00B4D8]">
                    <CloudCheck className="w-4 h-4" />
                    <span>교사 구글 시트 연동 전송됨</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Exercise Tip / Safety Card */}
          <div className="mt-4 p-4 rounded-2xl bg-[#0B132B]/70 border border-slate-800 text-xs text-slate-400 leading-relaxed">
            <span className="text-[#00B4D8] font-bold">💡 바른 자세 팁:</span> {selectedExercise.safetyNotes[0]}
          </div>
        </div>
      )}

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
