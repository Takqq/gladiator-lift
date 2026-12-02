import React, { useEffect, useMemo, useState } from 'react';
import {
  Exercise,
  ExerciseBest,
  ExerciseCategory,
  LoggedExercise,
  Profile,
  RoutineKey,
  SetEntry,
  WorkoutSession,
} from '../types';
import { EXERCISE_MAP, EXERCISES, ROUTINE_PRESETS, getGifUrl } from '../data/exercises';
import { getRankForCR } from '../data/ranks';
import {
  computeExerciseCR,
  computeSessionVolumeLbs,
  computeSetE1RMLbs,
  displayToLbs,
  formatWeight,
  lbsToDisplay,
} from '../utils/scoring';
import { playLiftRankUpChime, playRestCompleteTone } from '../utils/storage';
import { RankCrest } from './RankCrest';

interface WorkoutViewProps {
  profile: Profile;
  bests: Record<string, ExerciseBest>;
  currentOverallCR: number;
  sessions: WorkoutSession[];
  onInspectExercise: (exercise: Exercise) => void;
  onZoomGif: (exercise: Exercise) => void;
  onToggleTrainingLevel: () => void;
  onCompleteSession: (
    session: Omit<WorkoutSession, 'id' | 'crBefore' | 'crAfter'>,
    conquestAward: number
  ) => void;
}

interface DraftExercise {
  exerciseId: string;
  sets: SetEntry[];
}

const CATEGORY_ORDER: ExerciseCategory[] = [
  'pull',
  'push',
  'legs',
  'core',
  'forearm',
  'mobility',
  'cardio',
];

const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  pull: 'Pull',
  push: 'Push',
  legs: 'Legs',
  core: 'Core',
  forearm: 'Forearm',
  mobility: 'Mobility',
  cardio: 'Cardio',
};

function makeUid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const WorkoutView: React.FC<WorkoutViewProps> = ({
  profile,
  bests,
  currentOverallCR,
  sessions,
  onInspectExercise,
  onZoomGif,
  onToggleTrainingLevel,
  onCompleteSession,
}) => {
  // Auto-detect which strength day is Up Next based on this profile's last logged Day A / Day B
  const recommendedStrengthDay: 'dayA' | 'dayB' = useMemo(() => {
    const lastStrength = sessions
      .filter(
        (s) => s.profileId === profile.id && (s.routineKey === 'dayA' || s.routineKey === 'dayB')
      )
      .sort((a, b) => b.dateISO.localeCompare(a.dateISO))[0];
    return lastStrength?.routineKey === 'dayA' ? 'dayB' : 'dayA';
  }, [sessions, profile.id]);

  const [strengthDay, setStrengthDay] = useState<'dayA' | 'dayB'>(recommendedStrengthDay);
  const [routineKey, setRoutineKey] = useState<RoutineKey>(recommendedStrengthDay);
  const [draftExercises, setDraftExercises] = useState<DraftExercise[]>([]);
  const [showInlineGifs, setShowInlineGifs] = useState<boolean>(true);
  const [showAddLift, setShowAddLift] = useState<boolean>(false);
  const [addLiftFilter, setAddLiftFilter] = useState<ExerciseCategory | 'all'>('all');

  // 60-minute Session Clock
  const [sessionSec, setSessionSec] = useState<number>(0);
  const [sessionRunning, setSessionRunning] = useState<boolean>(false);

  // Automatic Rest Timer
  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restActive, setRestActive] = useState<boolean>(false);

  // Mid-workout Lift Rank-Up Toast
  const [liftRankToast, setLiftRankToast] = useState<{
    exerciseName: string;
    rankId: string;
    cr: number;
  } | null>(null);

  // Finish session state
  const [notes, setNotes] = useState<string>('');
  const [statusError, setStatusError] = useState<string>('');

  const getStarterWeight = (ex: Exercise): number => {
    if (ex.scoringType !== 'weighted' && ex.scoringType !== 'timed_carry') return 0;
    const isFemale = profile.sexStandard === 'female';
    if (ex.id === 'forearm-armor') return isFemale ? 4 : 6;
    if (ex.id === 'reverse-wrist-curl') return isFemale ? 4 : 8;
    if (ex.id === 'face-pulls') return isFemale ? 20 : 30;
    if (ex.id === 'farmers-carry') return isFemale ? 25 : 50;
    if (ex.id === 'lat-pulldown') return isFemale ? 50 : 85;
    if (ex.id === 'cable-scap-pull') return isFemale ? 35 : 55;
    if (ex.id === 'goblet-split-squat') return isFemale ? 15 : 30;
    if (ex.id === 'hip-thrust') return isFemale ? 65 : 95;
    return isFemale ? 25 : 45;
  };

  // Build smart initial draft from last session or exercise defaults
  const buildDraftForRoutine = (key: RoutineKey): DraftExercise[] => {
    const isBeginner = profile.trainingLevel === 'beginner';
    const ids =
      key === 'custom'
        ? isBeginner
          ? ['lat-pulldown', 'incline-pushup', 'goblet-split-squat']
          : ['pull-ups', 'incline-db-bench', 'bulgarian-split-squat']
        : isBeginner
          ? ROUTINE_PRESETS[key].beginnerExerciseIds
          : ROUTINE_PRESETS[key].exerciseIds;

    const profileSessions = sessions.filter((s) => s.profileId === profile.id);

    return ids.map((id) => {
      const ex = EXERCISE_MAP[id];
      const lastLogged = profileSessions
        .flatMap((s) => s.exercises)
        .find((le) => le.exerciseId === id);

      const defaultRepNum = parseInt(ex.defaultReps, 10) || 10;
      const setsCount = ex.defaultSets;
      const sets: SetEntry[] = Array.from({ length: setsCount }, (_, idx) => {
        const prev = lastLogged?.sets[idx] ?? lastLogged?.sets[0];
        const initialWeight = prev ? prev.weight : getStarterWeight(ex);
        return {
          id: makeUid(),
          weight: initialWeight,
          reps: prev ? prev.reps : defaultRepNum,
          completed: false,
        };
      });

      return { exerciseId: id, sets };
    });
  };

  // Keep default strength day synced to whichever day is Up Next when switching profiles
  useEffect(() => {
    setStrengthDay(recommendedStrengthDay);
    setRoutineKey((prev) => (prev === 'dayA' || prev === 'dayB' ? recommendedStrengthDay : prev));
  }, [profile.id, recommendedStrengthDay]);

  useEffect(() => {
    setDraftExercises(buildDraftForRoutine(routineKey));
    setStatusError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routineKey, profile.id, profile.trainingLevel]);

  // Auto-dismiss lift rank-up toast after 3.4s
  useEffect(() => {
    if (!liftRankToast) return;
    const t = window.setTimeout(() => setLiftRankToast(null), 3400);
    return () => window.clearTimeout(t);
  }, [liftRankToast]);

  // Session stopwatch ticker
  useEffect(() => {
    if (!sessionRunning) return;
    const t = window.setInterval(() => setSessionSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [sessionRunning]);

  // Rest countdown ticker
  useEffect(() => {
    if (!restActive) return;
    if (restRemaining <= 0) {
      setRestActive(false);
      playRestCompleteTone();
      return;
    }
    const t = window.setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          setRestActive(false);
          playRestCompleteTone();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [restActive, restRemaining]);

  const updateSet = (
    exIndex: number,
    setIndex: number,
    patch: Partial<SetEntry>,
    triggerRestSec?: number
  ) => {
    setDraftExercises((prev) =>
      prev.map((item, ei) => {
        if (ei !== exIndex) return item;
        return {
          ...item,
          sets: item.sets.map((s, si) => (si === setIndex ? { ...s, ...patch } : s)),
        };
      })
    );

    if (patch.completed === true) {
      if (!sessionRunning) setSessionRunning(true);
      if (triggerRestSec && triggerRestSec > 0) {
        setRestRemaining(triggerRestSec);
        setRestActive(true);
      }

      // Check if this completed set just promoted this exercise to a new WoW rank!
      const targetDraft = draftExercises[exIndex];
      const ex = targetDraft ? EXERCISE_MAP[targetDraft.exerciseId] : undefined;
      const targetSet = targetDraft?.sets[setIndex];
      if (ex && targetSet && ex.scoringType !== 'completion') {
        const w = patch.weight ?? targetSet.weight;
        const r = patch.reps ?? targetSet.reps;
        const e1rm = computeSetE1RMLbs(ex, w, r, profile.bodyweightLbs);
        const newCR = computeExerciseCR(ex, e1rm, profile);
        const prevBestCR = bests[ex.id]?.cr ?? 0;
        const prevRank = getRankForCR(prevBestCR);
        const newRank = getRankForCR(newCR);
        if (newRank.tierIndex > prevRank.tierIndex) {
          playLiftRankUpChime();
          setLiftRankToast({ exerciseName: ex.shortName, rankId: newRank.id, cr: newCR });
        }
      }
    }
    setStatusError('');
  };

  const addSetToExercise = (exIndex: number) => {
    setDraftExercises((prev) =>
      prev.map((item, ei) => {
        if (ei !== exIndex) return item;
        const last = item.sets[item.sets.length - 1];
        return {
          ...item,
          sets: [
            ...item.sets,
            {
              id: makeUid(),
              weight: last ? last.weight : 0,
              reps: last ? last.reps : 8,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const removeSetFromExercise = (exIndex: number, setIndex: number) => {
    setDraftExercises((prev) =>
      prev.map((item, ei) => {
        if (ei !== exIndex || item.sets.length <= 1) return item;
        return {
          ...item,
          sets: item.sets.filter((_, si) => si !== setIndex),
        };
      })
    );
  };

  const addCustomExercise = (exerciseId: string) => {
    const ex = EXERCISE_MAP[exerciseId];
    if (!ex) return;
    if (draftExercises.some((d) => d.exerciseId === exerciseId)) {
      setShowAddLift(false);
      return;
    }
    const defaultRepNum = parseInt(ex.defaultReps, 10) || 10;
    const initWeight =
      ex.scoringType === 'weighted' || ex.scoringType === 'timed_carry'
        ? ex.id === 'farmers-carry'
          ? profile.sexStandard === 'male'
            ? 50
            : 30
          : profile.sexStandard === 'male'
            ? 45
            : 25
        : 0;
    setDraftExercises((prev) => [
      ...prev,
      {
        exerciseId,
        sets: Array.from({ length: ex.defaultSets }, () => ({
          id: makeUid(),
          weight: initWeight,
          reps: defaultRepNum,
          completed: false,
        })),
      },
    ]);
    setShowAddLift(false);
  };

  const removeExercise = (exIndex: number) => {
    setDraftExercises((prev) => prev.filter((_, i) => i !== exIndex));
  };

  const swapExerciseVariation = (exIndex: number, targetId: string) => {
    const targetEx = EXERCISE_MAP[targetId];
    if (!targetEx) return;
    const profileSessions = sessions.filter((s) => s.profileId === profile.id);
    const lastLogged = profileSessions
      .flatMap((s) => s.exercises)
      .find((le) => le.exerciseId === targetId);
    const defaultRepNum = parseInt(targetEx.defaultReps, 10) || 10;

    setDraftExercises((prev) =>
      prev.map((item, idx) => {
        if (idx !== exIndex) return item;
        return {
          exerciseId: targetId,
          sets: Array.from({ length: targetEx.defaultSets }, (_, sIdx) => {
            const prevSet = lastLogged?.sets[sIdx] ?? lastLogged?.sets[0];
            return {
              id: makeUid(),
              weight: prevSet ? prevSet.weight : getStarterWeight(targetEx),
              reps: prevSet ? prevSet.reps : defaultRepNum,
              completed: false,
            };
          }),
        };
      })
    );
  };

  const completedSetsCount = useMemo(
    () => draftExercises.reduce((acc, ex) => acc + ex.sets.filter((s) => s.completed).length, 0),
    [draftExercises]
  );

  const totalSetsCount = useMemo(
    () => draftExercises.reduce((acc, ex) => acc + ex.sets.length, 0),
    [draftExercises]
  );

  const liveVolumeLbs = useMemo(
    () => computeSessionVolumeLbs(draftExercises, profile.bodyweightLbs),
    [draftExercises, profile.bodyweightLbs]
  );

  const handleFinishSession = () => {
    if (completedSetsCount === 0) {
      setStatusError('Check off at least 1 completed set before locking in the session.');
      return;
    }

    const loggedExercises: LoggedExercise[] = draftExercises
      .map((item): LoggedExercise | null => {
        const ex = EXERCISE_MAP[item.exerciseId];
        const doneSets = item.sets.filter((s) => s.completed);
        if (doneSets.length === 0) return null;

        let bestE1RM = 0;
        let achievedCR = 0;
        if (ex && ex.scoringType !== 'completion') {
          for (const s of doneSets) {
            const e1rm = computeSetE1RMLbs(ex, s.weight, s.reps, profile.bodyweightLbs);
            const cr = computeExerciseCR(ex, e1rm, profile);
            if (cr > achievedCR || (cr === achievedCR && e1rm > bestE1RM)) {
              bestE1RM = e1rm;
              achievedCR = cr;
            }
          }
        }
        return {
          exerciseId: item.exerciseId,
          sets: doneSets,
          bestE1RM: bestE1RM > 0 ? Math.round(bestE1RM * 10) / 10 : undefined,
          achievedCR: achievedCR > 0 ? achievedCR : undefined,
        };
      })
      .filter((x): x is LoggedExercise => x !== null);

    const routineLabel =
      routineKey === 'custom' ? 'Custom Arena Session' : ROUTINE_PRESETS[routineKey].label;

    const conquestAward = completedSetsCount * 15 + (routineKey === 'mobility' || routineKey === 'cardio' ? 40 : 60);

    onCompleteSession(
      {
        profileId: profile.id,
        dateISO: new Date().toISOString(),
        routineKey,
        routineLabel,
        durationSec: Math.max(60, sessionSec),
        exercises: loggedExercises,
        totalVolumeLbs: liveVolumeLbs,
        notes: notes.trim() || undefined,
      },
      conquestAward
    );

    // Reset timers & draft checkboxes
    setSessionRunning(false);
    setSessionSec(0);
    setRestActive(false);
    setRestRemaining(0);
    setNotes('');
    setDraftExercises(buildDraftForRoutine(routineKey));
  };

  // 60-minute phase indicator (matches the 3 sequential workout blocks)
  const sessionMinutes = sessionSec / 60;
  const clockBlockIndex: 1 | 2 | 3 = sessionMinutes < 10 ? 1 : sessionMinutes < 45 ? 2 : 3;
  const activeBlockIndex: 1 | 2 | 3 =
    routineKey === 'mobility' ? 1 : routineKey === 'cardio' ? 3 : 2;
  const isClockLive = sessionRunning || sessionSec > 0;

  const selectStrengthDay = (day: 'dayA' | 'dayB') => {
    setStrengthDay(day);
    setRoutineKey(day);
  };

  const jumpToBlock = (block: 1 | 2 | 3) => {
    if (block === 1) setRoutineKey('mobility');
    else if (block === 2) setRoutineKey(strengthDay);
    else setRoutineKey('cardio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getWeightStepLbs = (ex: Exercise): number => {
    const isMicroDb = ex.id === 'forearm-armor' || ex.id === 'reverse-wrist-curl';
    if (isMicroDb) {
      return profile.unit === 'kg' ? displayToLbs(0.5, 'kg') : 1;
    }
    return profile.unit === 'kg' ? displayToLbs(2.5, 'kg') : 5;
  };

  return (
    <div className="view-stack">
      {liftRankToast && (
        <div className="rank-toast" role="status" aria-live="polite">
          <RankCrest rank={getRankForCR(liftRankToast.cr)} size={38} />
          <div className="rank-toast-copy">
            <span className="rank-toast-kicker">LIFT RANK UP</span>
            <strong>
              {liftRankToast.exerciseName}: {getRankForCR(liftRankToast.cr).name} ({liftRankToast.cr} CR)
            </strong>
          </div>
          <button
            type="button"
            className="btn-icon-subtle"
            aria-label="Dismiss notification"
            onClick={() => setLiftRankToast(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* Compact Mobile-First 60-Min Session Console & 3-Block Stepper */}
      <section className="clock-strip" aria-label="Session timer and 3-block workout flow">
        <div className="clock-top-row">
          <div className="clock-readout-inline">
            <span className={`clock-dot ${sessionRunning ? 'is-live' : ''}`} aria-hidden="true" />
            <span className="tabular-compact">{formatClock(sessionSec)}</span>
            <span className="clock-cap">/ 60m</span>
            <span className="clock-next-tag">
              {isClockLive
                ? `Block ${clockBlockIndex}`
                : `Next: ${recommendedStrengthDay === 'dayA' ? 'Day A' : 'Day B'}`}
            </span>
          </div>
          <div className="clock-actions">
            <button
              type="button"
              className={`btn-clock ${sessionRunning ? 'is-running' : ''}`}
              onClick={() => setSessionRunning((r) => !r)}
            >
              {sessionRunning ? 'Pause' : sessionSec > 0 ? 'Resume' : 'Start'}
            </button>
            {sessionSec > 0 && (
              <button
                type="button"
                className="btn-clock-reset"
                aria-label="Reset session clock"
                title="Reset session clock"
                onClick={() => {
                  setSessionRunning(false);
                  setSessionSec(0);
                }}
              >
                ↺
              </button>
            )}
          </div>
        </div>

        {/* 3-phase proportional bar: 10m (16.7%) | 35m (58.3%) | 15m (25%) */}
        <div className="session-phase-bar" aria-hidden="true">
          <div
            className="session-phase-fill"
            style={{ width: `${Math.min(100, (sessionSec / 3600) * 100)}%` }}
          />
          <span className="phase-tick" style={{ left: '16.7%' }} />
          <span className="phase-tick" style={{ left: '75%' }} />
        </div>

        {/* Clickable 3-Block Flow: 1. Mobility -> 2. Strength -> 3. Cardio */}
        <div className="block-stepper" role="tablist" aria-label="Select workout block">
          <button
            type="button"
            role="tab"
            aria-selected={activeBlockIndex === 1}
            className={`block-pill block-1 ${activeBlockIndex === 1 ? 'is-active' : ''} ${
              isClockLive && clockBlockIndex === 1 ? 'is-clock-now' : ''
            }`}
            onClick={() => setRoutineKey('mobility')}
          >
            <span className="block-pill-top">
              <span className="block-num">1</span>
              <span className="block-title">Mobility</span>
            </span>
            <span className="block-sub">10m · Stretch</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBlockIndex === 2}
            className={`block-pill block-2 ${activeBlockIndex === 2 ? 'is-active' : ''} ${
              isClockLive && clockBlockIndex === 2 ? 'is-clock-now' : ''
            }`}
            onClick={() => setRoutineKey(strengthDay)}
          >
            <span className="block-pill-top">
              <span className="block-num">2</span>
              <span className="block-title">Strength</span>
            </span>
            <span className="block-sub">
              35m · {strengthDay === 'dayA' ? 'Day A' : 'Day B'}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBlockIndex === 3}
            className={`block-pill block-3 ${activeBlockIndex === 3 ? 'is-active' : ''} ${
              isClockLive && clockBlockIndex === 3 ? 'is-clock-now' : ''
            }`}
            onClick={() => setRoutineKey('cardio')}
          >
            <span className="block-pill-top">
              <span className="block-num">3</span>
              <span className="block-title">Cardio</span>
            </span>
            <span className="block-sub">15m · Finisher</span>
          </button>
        </div>
      </section>

      {/* Floating Thumb-Zone Rest Timer Dock (stays visible while scrolling down exercises) */}
      {(restActive || restRemaining > 0) && (
        <div className="rest-dock" role="status" aria-live="polite">
          <div className="rest-info">
            <span className="rest-label">Rest</span>
            <strong className="rest-time">{formatClock(restRemaining)}</strong>
          </div>
          <div className="rest-controls">
            <button
              type="button"
              className="btn-mini"
              onClick={() => setRestRemaining((r) => Math.max(0, r - 15))}
            >
              -15s
            </button>
            <button
              type="button"
              className="btn-mini"
              onClick={() => {
                setRestRemaining((r) => r + 15);
                setRestActive(true);
              }}
            >
              +15s
            </button>
            <button
              type="button"
              className="btn-mini btn-mini-skip"
              onClick={() => {
                setRestActive(false);
                setRestRemaining(0);
              }}
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Strength Day A/B Selector (when on Block 2) + Compact Single-Row Utility Strip */}
      <section className="routine-bar">
        {activeBlockIndex === 2 && (
          <div className="strength-day-switch" role="tablist" aria-label="Select Strength Day">
            <button
              type="button"
              role="tab"
              aria-selected={strengthDay === 'dayA'}
              className={`day-switch-btn ${strengthDay === 'dayA' ? 'is-active' : ''}`}
              onClick={() => selectStrengthDay('dayA')}
            >
              <span>Day A · Pull &amp; Core</span>
              {recommendedStrengthDay === 'dayA' && <span className="up-next-pill">NEXT</span>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={strengthDay === 'dayB'}
              className={`day-switch-btn ${strengthDay === 'dayB' ? 'is-active' : ''}`}
              onClick={() => selectStrengthDay('dayB')}
            >
              <span>Day B · Push &amp; Legs</span>
              {recommendedStrengthDay === 'dayB' && <span className="up-next-pill">NEXT</span>}
            </button>
          </div>
        )}

        <div className="utility-row">
          <button
            type="button"
            className={`util-btn ${profile.trainingLevel === 'beginner' ? 'is-accent' : ''}`}
            onClick={onToggleTrainingLevel}
          >
            {profile.trainingLevel === 'beginner' ? 'Mode: Beginner' : 'Mode: Rx'}
          </button>
          <button
            type="button"
            className="util-btn"
            onClick={() => setShowInlineGifs((v) => !v)}
          >
            {showInlineGifs ? 'GIFs: On' : 'GIFs: Off'}
          </button>
          <button
            type="button"
            className={`util-btn util-add ${showAddLift ? 'is-accent' : ''}`}
            onClick={() => setShowAddLift((v) => !v)}
          >
            + Add Lift
          </button>
        </div>

        {showAddLift && (
          <div className="add-lift-drawer">
            <div className="add-lift-header">
              <span>Add any exercise to this session</span>
              <button type="button" className="btn-ghost" onClick={() => setShowAddLift(false)}>
                Close
              </button>
            </div>

            <div className="add-lift-filters" role="tablist" aria-label="Filter lifts by category">
              <button
                type="button"
                role="tab"
                aria-selected={addLiftFilter === 'all'}
                className={`cat-chip ${addLiftFilter === 'all' ? 'is-active' : ''}`}
                onClick={() => setAddLiftFilter('all')}
              >
                All ({EXERCISES.length})
              </button>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={addLiftFilter === cat}
                  className={`cat-chip cat-${cat} ${addLiftFilter === cat ? 'is-active' : ''}`}
                  onClick={() => setAddLiftFilter(cat)}
                >
                  <span className="cat-pip" aria-hidden="true" />
                  <span>{CATEGORY_LABELS[cat]}</span>
                </button>
              ))}
            </div>

            <div className="add-lift-grid">
              {[...EXERCISES]
                .sort(
                  (a, b) =>
                    CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
                )
                .filter((ex) => addLiftFilter === 'all' || ex.category === addLiftFilter)
                .map((ex) => {
                  const alreadyIn = draftExercises.some((d) => d.exerciseId === ex.id);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      className={`add-lift-option cat-${ex.category} ${alreadyIn ? 'is-added' : ''}`}
                      disabled={alreadyIn}
                      onClick={() => addCustomExercise(ex.id)}
                    >
                      <span className="add-lift-name">{ex.shortName}</span>
                      <span className="add-lift-cat-row">
                        <span className="cat-pip" aria-hidden="true" />
                        <span className="add-lift-cat-text">
                          {alreadyIn ? 'In Session' : CATEGORY_LABELS[ex.category]}
                        </span>
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </section>

      {/* Exercise Cards */}
      <section className="exercise-list" aria-label="Active workout exercises">
        {draftExercises.map((draft, exIdx) => {
          const ex = EXERCISE_MAP[draft.exerciseId];
          if (!ex) return null;
          const prevBest = bests[ex.id];
          const isCompletionOnly = ex.scoringType === 'completion';

          // Best projected CR in this exercise right now
          let sessionBestCR = 0;
          if (!isCompletionOnly) {
            for (const s of draft.sets) {
              if (s.reps > 0) {
                const e1rm = computeSetE1RMLbs(ex, s.weight, s.reps, profile.bodyweightLbs);
                const cr = computeExerciseCR(ex, e1rm, profile);
                if (cr > sessionBestCR) sessionBestCR = cr;
              }
            }
          }
          const displayCR = Math.max(prevBest?.cr ?? 0, sessionBestCR);
          const displayRank = getRankForCR(displayCR);
          const isNewPR = !isCompletionOnly && sessionBestCR > (prevBest?.cr ?? 0) && draft.sets.some((s) => s.completed);

          return (
            <article key={ex.id} className="exercise-card">
              <div className="exercise-head">
                <div className="exercise-head-top">
                  <div className="exercise-title-group">
                    {!isCompletionOnly && <RankCrest rank={displayRank} size={38} />}
                    <div className="exercise-title-copy">
                      <div className="exercise-kicker">
                        <span>{ex.targetMuscles}</span>
                        {ex.isBeginnerVariation && <span className="beginner-tag">BEGINNER</span>}
                        {isNewPR && <span className="pr-tag">NEW PR</span>}
                      </div>
                      <h3 className="exercise-name">{ex.name}</h3>
                      <div className="exercise-subline">
                        <span>Target: {ex.defaultSets} × {ex.defaultReps}</span>
                        <span>·</span>
                        <span>
                          {isCompletionOnly
                            ? 'Conquest XP'
                            : prevBest
                              ? `Best: ${displayRank.shortName} (${prevBest.cr} CR)`
                              : 'Unranked'}
                        </span>
                      </div>
                    </div>
                  </div>
                  {draftExercises.length > 1 && (
                    <button
                      type="button"
                      className="btn-icon-subtle exercise-remove-btn"
                      onClick={() => removeExercise(exIdx)}
                      aria-label={`Remove ${ex.name}`}
                      title="Remove from session"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="exercise-head-actions">
                  {(ex.beginnerAltId || ex.rxUpgradeId) && (
                    <button
                      type="button"
                      className="btn-swap-var"
                      onClick={() =>
                        swapExerciseVariation(exIdx, (ex.beginnerAltId ?? ex.rxUpgradeId)!)
                      }
                    >
                      {ex.beginnerAltId ? 'Beginner Swap' : 'Upgrade to Rx'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-form-guide"
                    onClick={() => onInspectExercise(ex)}
                  >
                    Form &amp; Ranks
                  </button>
                </div>
              </div>

              {/* Inline 4-second looping biomechanical Form GIF (tap GIF to zoom fullscreen!) */}
              {showInlineGifs && (
                <div className="inline-gif-strip">
                  <button
                    type="button"
                    className="inline-gif-thumb-btn"
                    onClick={() => onZoomGif(ex)}
                    aria-label={`Zoom ${ex.name} form animation`}
                  >
                    <img
                      src={getGifUrl(ex.gifFile)}
                      alt={`${ex.name} form loop`}
                      className="inline-gif-img"
                    />
                    <span className="zoom-chip">ZOOM</span>
                  </button>
                  <button
                    type="button"
                    className="inline-gif-copy-btn"
                    onClick={() => onInspectExercise(ex)}
                    aria-label={`Open full form cues and WoW rank targets for ${ex.name}`}
                  >
                    <span className="inline-gif-tempo">{ex.tempo}</span>
                    <p className="inline-gif-cue">{ex.cues[0]}</p>
                    <span className="inline-gif-cta">Tap GIF to zoom · Tap text for ranks</span>
                  </button>
                </div>
              )}

              {/* Set Logger Table */}
              <div className="sets-table">
                <div className="sets-header">
                  <span>Set</span>
                  {ex.scoringType !== 'completion' && (
                    <span>
                      {ex.scoringType === 'bodyweight_plus'
                        ? `+Weight (${profile.unit})`
                        : ex.scoringType === 'reps_only'
                          ? `+Load (${profile.unit})`
                          : ex.scoringType === 'timed_carry'
                            ? `Per Hand (${profile.unit})`
                            : `Weight (${profile.unit})`}
                    </span>
                  )}
                  <span>
                    {ex.scoringType === 'completion'
                      ? 'Duration / Reps'
                      : ex.scoringType === 'timed_carry'
                        ? 'Sec'
                        : 'Reps'}
                  </span>
                  <span className="col-right">Done</span>
                </div>

                {draft.sets.map((set, sIdx) => {
                  const displayW = lbsToDisplay(set.weight, profile.unit);
                  const stepLbs = getWeightStepLbs(ex);
                  const isMicroDb = ex.id === 'forearm-armor' || ex.id === 'reverse-wrist-curl';
                  const setE1RM = computeSetE1RMLbs(ex, set.weight, set.reps, profile.bodyweightLbs);
                  const setCR = computeExerciseCR(ex, setE1RM, profile);
                  const setRank = getRankForCR(setCR);

                  return (
                    <div key={set.id} className={`set-row ${set.completed ? 'is-done' : ''}`}>
                      <div className="set-num-cell">
                        <span className="set-num">{sIdx + 1}</span>
                        {!isCompletionOnly && setCR > 0 && (
                          <span className="set-cr-hint" style={{ color: setRank.accentColor }}>
                            {setCR}
                          </span>
                        )}
                      </div>

                      {ex.scoringType !== 'completion' && (
                        <div className="stepper-cell">
                          <button
                            type="button"
                            className="step-btn"
                            aria-label="Decrease weight"
                            onClick={() =>
                              updateSet(exIdx, sIdx, {
                                weight: Math.max(0, set.weight - stepLbs),
                              })
                            }
                          >
                            −
                          </button>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step={profile.unit === 'kg' ? 0.5 : isMicroDb ? 1 : 2.5}
                            className="num-input"
                            aria-label={`Set ${sIdx + 1} weight in ${profile.unit}`}
                            value={displayW}
                            onChange={(e) => {
                              const parsed = parseFloat(e.target.value);
                              updateSet(exIdx, sIdx, {
                                weight: Number.isFinite(parsed) && parsed >= 0 ? displayToLbs(parsed, profile.unit) : 0,
                              });
                            }}
                          />
                          <button
                            type="button"
                            className="step-btn"
                            aria-label="Increase weight"
                            onClick={() =>
                              updateSet(exIdx, sIdx, {
                                weight: set.weight + stepLbs,
                              })
                            }
                          >
                            +
                          </button>
                        </div>
                      )}

                      <div className="stepper-cell">
                        <button
                          type="button"
                          className="step-btn"
                          aria-label="Decrease reps"
                          onClick={() =>
                            updateSet(exIdx, sIdx, {
                              reps: Math.max(1, set.reps - 1),
                            })
                          }
                        >
                          −
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          className="num-input"
                          aria-label={`Set ${sIdx + 1} reps`}
                          value={set.reps}
                          onChange={(e) => {
                            const parsed = parseInt(e.target.value, 10);
                            updateSet(exIdx, sIdx, {
                              reps: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
                            });
                          }}
                        />
                        <button
                          type="button"
                          className="step-btn"
                          aria-label="Increase reps"
                          onClick={() =>
                            updateSet(exIdx, sIdx, {
                              reps: set.reps + 1,
                            })
                          }
                        >
                          +
                        </button>
                      </div>

                      <div className="set-done-cell">
                        <button
                          type="button"
                          className={`check-btn ${set.completed ? 'is-checked' : ''}`}
                          aria-pressed={set.completed}
                          aria-label={`Mark set ${sIdx + 1} complete`}
                          onClick={() =>
                            updateSet(
                              exIdx,
                              sIdx,
                              { completed: !set.completed },
                              !set.completed ? ex.restSec : undefined
                            )
                          }
                        >
                          ✓
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="exercise-foot">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => addSetToExercise(exIdx)}
                >
                  + Add Set
                </button>
                {draft.sets.length > 1 && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => removeSetFromExercise(exIdx, draft.sets.length - 1)}
                  >
                    Remove Last Set
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* Finish Session */}
      <section className="finish-panel">
        <div className="finish-stats">
          <div>
            <span className="meta-label">Completed Sets</span>
            <strong className="finish-val">
              {completedSetsCount} / {totalSetsCount}
            </strong>
          </div>
          <div>
            <span className="meta-label">Session Volume</span>
            <strong className="finish-val">{formatWeight(liveVolumeLbs, profile.unit)}</strong>
          </div>
          <div>
            <span className="meta-label">Current Arena CR</span>
            <strong className="finish-val">{currentOverallCR} CR</strong>
          </div>
        </div>

        <div className="notes-field">
          <label htmlFor="session-notes" className="meta-label">
            Session Notes (optional)
          </label>
          <input
            id="session-notes"
            type="text"
            className="text-input"
            placeholder="e.g. Felt strong on pull-ups, 12% incline walk with Candice"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {statusError && (
          <p className="error-banner" role="alert">
            {statusError}
          </p>
        )}

        {activeBlockIndex < 3 && (
          <button
            type="button"
            className="btn-secondary btn-full next-block-btn"
            onClick={() => jumpToBlock(activeBlockIndex === 1 ? 2 : 3)}
          >
            {activeBlockIndex === 1
              ? `Next: Block 2 · Strength (${strengthDay === 'dayA' ? 'Day A' : 'Day B'}) →`
              : 'Next: Block 3 · Cardio (15m) →'}
          </button>
        )}

        <button type="button" className="btn-primary btn-full" onClick={handleFinishSession}>
          Lock In Session &amp; Update Arena Rating
        </button>
      </section>
    </div>
  );
};
