import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  BlockDraftKey,
  DraftExercise,
  PersistedWorkoutDraft,
  clearWorkoutDraft,
  loadWorkoutDraft,
  playLiftRankUpChime,
  playRestCompleteTone,
  saveWorkoutDraft,
} from '../utils/storage';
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

const ALL_BLOCK_KEYS: BlockDraftKey[] = ['mobility', 'dayA', 'dayB', 'cardio'];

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

function getStarterWeightForProfile(ex: Exercise, profile: Profile): number {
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
}

function buildBlockDraft(
  key: BlockDraftKey,
  profile: Profile,
  sessions: WorkoutSession[]
): DraftExercise[] {
  const isBeginner = profile.trainingLevel === 'beginner';
  const ids = isBeginner
    ? ROUTINE_PRESETS[key].beginnerExerciseIds
    : ROUTINE_PRESETS[key].exerciseIds;

  const profileSessions = sessions.filter((s) => s.profileId === profile.id);

  return ids
    .map((id) => {
      const ex = EXERCISE_MAP[id];
      if (!ex) return null;
      const lastLogged = profileSessions
        .flatMap((s) => s.exercises)
        .find((le) => le.exerciseId === id);

      const defaultRepNum = parseInt(ex.defaultReps, 10) || 10;
      const sets: SetEntry[] = Array.from({ length: ex.defaultSets }, (_, idx) => {
        const prev = lastLogged?.sets[idx] ?? lastLogged?.sets[0];
        return {
          id: makeUid(),
          weight: prev ? prev.weight : getStarterWeightForProfile(ex, profile),
          reps: prev ? prev.reps : defaultRepNum,
          completed: false,
        };
      });

      return { exerciseId: id, sets };
    })
    .filter((d): d is DraftExercise => d !== null);
}

function createFreshDraft(
  profile: Profile,
  sessions: WorkoutSession[],
  recommendedDay: 'dayA' | 'dayB'
): PersistedWorkoutDraft {
  return {
    profileId: profile.id,
    trainingLevel: profile.trainingLevel,
    activeBlock: recommendedDay,
    strengthDay: recommendedDay,
    blocks: {
      mobility: buildBlockDraft('mobility', profile, sessions),
      dayA: buildBlockDraft('dayA', profile, sessions),
      dayB: buildBlockDraft('dayB', profile, sessions),
      cardio: buildBlockDraft('cardio', profile, sessions),
    },
    clockBaseSec: 0,
    clockStartedAtMs: null,
    restEndsAtMs: null,
    notes: '',
    updatedAtMs: Date.now(),
  };
}

function loadOrCreateDraft(
  profile: Profile,
  sessions: WorkoutSession[],
  recommendedDay: 'dayA' | 'dayB'
): PersistedWorkoutDraft {
  const saved = loadWorkoutDraft(profile.id);
  if (saved) return saved;
  return createFreshDraft(profile, sessions, recommendedDay);
}

function countCompletedSets(list: DraftExercise[]): number {
  return list.reduce((acc, ex) => acc + ex.sets.filter((s) => s.completed).length, 0);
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

  // Persistent multi-block active workout draft (survives block switches, tab switches, Spotify, refresh)
  const [workoutDraft, setWorkoutDraft] = useState<PersistedWorkoutDraft>(() =>
    loadOrCreateDraft(profile, sessions, recommendedStrengthDay)
  );
  const draftRef = useRef<PersistedWorkoutDraft>(workoutDraft);
  draftRef.current = workoutDraft;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showInlineGifs, setShowInlineGifs] = useState<boolean>(true);
  const [showAddLift, setShowAddLift] = useState<boolean>(false);
  const [addLiftFilter, setAddLiftFilter] = useState<ExerciseCategory | 'all'>('all');

  // Mid-workout Lift Rank-Up Toast
  const [liftRankToast, setLiftRankToast] = useState<{
    exerciseName: string;
    rankId: string;
    cr: number;
  } | null>(null);

  const [statusError, setStatusError] = useState<string>('');

  // Load independent saved draft when switching profiles (Kyle <-> Candice)
  const prevProfileIdRef = useRef<string>(profile.id);
  useEffect(() => {
    if (prevProfileIdRef.current !== profile.id) {
      saveWorkoutDraft(draftRef.current);
      prevProfileIdRef.current = profile.id;
      const loaded = loadOrCreateDraft(profile, sessions, recommendedStrengthDay);
      setWorkoutDraft(loaded);
      setStatusError('');
      setNowMs(Date.now());
    }
  }, [profile, sessions, recommendedStrengthDay]);

  // If user toggles Mode: Rx <-> Beginner, swap ONLY unchecked exercises so completed sets are never lost
  useEffect(() => {
    if (workoutDraft.profileId !== profile.id) return;
    if (workoutDraft.trainingLevel === profile.trainingLevel) return;

    setWorkoutDraft((prev) => {
      const rebuildPreservingCompleted = (key: BlockDraftKey): DraftExercise[] => {
        const existing = prev.blocks[key];
        const fresh = buildBlockDraft(key, profile, sessions);
        const completedExisting = existing.filter((d) => d.sets.some((s) => s.completed));
        if (completedExisting.length === 0) return fresh;
        // Keep every exercise that already has completed sets, and append non-duplicate fresh exercises
        const keptIds = new Set(completedExisting.map((d) => d.exerciseId));
        return [...completedExisting, ...fresh.filter((d) => !keptIds.has(d.exerciseId))];
      };

      return {
        ...prev,
        trainingLevel: profile.trainingLevel,
        blocks: {
          ...prev.blocks,
          dayA: rebuildPreservingCompleted('dayA'),
          dayB: rebuildPreservingCompleted('dayB'),
        },
        updatedAtMs: Date.now(),
      };
    });
  }, [profile, sessions, workoutDraft.profileId, workoutDraft.trainingLevel]);

  // Persist active draft immediately on every edit + on app background / Spotify switch
  useEffect(() => {
    saveWorkoutDraft(workoutDraft);
  }, [workoutDraft]);

  useEffect(() => {
    const flushAndSync = () => {
      saveWorkoutDraft(draftRef.current);
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
      }
    };
    document.addEventListener('visibilitychange', flushAndSync);
    window.addEventListener('pagehide', flushAndSync);
    return () => {
      document.removeEventListener('visibilitychange', flushAndSync);
      window.removeEventListener('pagehide', flushAndSync);
    };
  }, []);

  // Auto-dismiss lift rank-up toast after 3.4s
  useEffect(() => {
    if (!liftRankToast) return;
    const t = window.setTimeout(() => setLiftRankToast(null), 3400);
    return () => window.clearTimeout(t);
  }, [liftRankToast]);

  // Wall-clock accurate ticker for 60-min session stopwatch + rest countdown (Spotify / sleep proof!)
  const sessionRunning = workoutDraft.clockStartedAtMs !== null;
  const hasActiveRest = workoutDraft.restEndsAtMs !== null;

  useEffect(() => {
    if (!sessionRunning && !hasActiveRest) return;
    setNowMs(Date.now());
    const t = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [sessionRunning, hasActiveRest]);

  const sessionSec =
    workoutDraft.clockBaseSec +
    (workoutDraft.clockStartedAtMs
      ? Math.max(0, Math.floor((nowMs - workoutDraft.clockStartedAtMs) / 1000))
      : 0);

  const restRemaining = workoutDraft.restEndsAtMs
    ? Math.max(0, Math.ceil((workoutDraft.restEndsAtMs - nowMs) / 1000))
    : 0;

  // Trigger rest chime cleanly when countdown hits 0 (only if user is actively in app, not 10m later)
  useEffect(() => {
    if (workoutDraft.restEndsAtMs === null) return;
    if (nowMs >= workoutDraft.restEndsAtMs) {
      const overdueMs = nowMs - workoutDraft.restEndsAtMs;
      if (overdueMs < 4000) {
        playRestCompleteTone();
      }
      setWorkoutDraft((prev) => ({ ...prev, restEndsAtMs: null, updatedAtMs: Date.now() }));
    }
  }, [nowMs, workoutDraft.restEndsAtMs]);

  const routineKey = workoutDraft.activeBlock;
  const strengthDay = workoutDraft.strengthDay;
  const draftExercises = workoutDraft.blocks[routineKey];
  const notes = workoutDraft.notes;

  const updateCurrentBlockExercises = (updater: (prev: DraftExercise[]) => DraftExercise[]) => {
    setWorkoutDraft((prev) => ({
      ...prev,
      blocks: {
        ...prev.blocks,
        [prev.activeBlock]: updater(prev.blocks[prev.activeBlock]),
      },
      updatedAtMs: Date.now(),
    }));
  };

  const toggleClock = () => {
    const now = Date.now();
    setNowMs(now);
    setWorkoutDraft((prev) => {
      if (prev.clockStartedAtMs !== null) {
        const elapsed = prev.clockBaseSec + Math.max(0, Math.floor((now - prev.clockStartedAtMs) / 1000));
        return { ...prev, clockBaseSec: elapsed, clockStartedAtMs: null, updatedAtMs: now };
      }
      return { ...prev, clockStartedAtMs: now, updatedAtMs: now };
    });
  };

  const resetClock = () => {
    const now = Date.now();
    setNowMs(now);
    setWorkoutDraft((prev) => ({
      ...prev,
      clockBaseSec: 0,
      clockStartedAtMs: null,
      updatedAtMs: now,
    }));
  };

  const adjustRestBy = (deltaSec: number) => {
    const now = Date.now();
    setNowMs(now);
    setWorkoutDraft((prev) => {
      const baseEnd = Math.max(now, prev.restEndsAtMs ?? now);
      const nextEnd = baseEnd + deltaSec * 1000;
      return {
        ...prev,
        restEndsAtMs: nextEnd <= now ? null : nextEnd,
        updatedAtMs: now,
      };
    });
  };

  const skipRest = () => {
    setWorkoutDraft((prev) => ({ ...prev, restEndsAtMs: null, updatedAtMs: Date.now() }));
  };

  const updateSet = (
    exIndex: number,
    setIndex: number,
    patch: Partial<SetEntry>,
    triggerRestSec?: number
  ) => {
    const now = Date.now();
    if (patch.completed === true) setNowMs(now);

    setWorkoutDraft((prev) => {
      const blockList = prev.blocks[prev.activeBlock];
      const nextBlockList = blockList.map((item, ei) => {
        if (ei !== exIndex) return item;
        return {
          ...item,
          sets: item.sets.map((s, si) => (si === setIndex ? { ...s, ...patch } : s)),
        };
      });

      const startClock = patch.completed === true && prev.clockStartedAtMs === null;
      const nextRestEnd =
        patch.completed === true && triggerRestSec && triggerRestSec > 0
          ? now + triggerRestSec * 1000
          : prev.restEndsAtMs;

      return {
        ...prev,
        blocks: {
          ...prev.blocks,
          [prev.activeBlock]: nextBlockList,
        },
        clockStartedAtMs: startClock ? now : prev.clockStartedAtMs,
        restEndsAtMs: nextRestEnd,
        updatedAtMs: now,
      };
    });

    if (patch.completed === true) {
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
    updateCurrentBlockExercises((prev) =>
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
    updateCurrentBlockExercises((prev) =>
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
    const initWeight = getStarterWeightForProfile(ex, profile);
    updateCurrentBlockExercises((prev) => [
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
    updateCurrentBlockExercises((prev) => prev.filter((_, i) => i !== exIndex));
  };

  const swapExerciseVariation = (exIndex: number, targetId: string) => {
    const targetEx = EXERCISE_MAP[targetId];
    if (!targetEx) return;
    const profileSessions = sessions.filter((s) => s.profileId === profile.id);
    const lastLogged = profileSessions
      .flatMap((s) => s.exercises)
      .find((le) => le.exerciseId === targetId);
    const defaultRepNum = parseInt(targetEx.defaultReps, 10) || 10;

    updateCurrentBlockExercises((prev) =>
      prev.map((item, idx) => {
        if (idx !== exIndex) return item;
        return {
          exerciseId: targetId,
          sets: Array.from({ length: targetEx.defaultSets }, (_, sIdx) => {
            const prevSet = lastLogged?.sets[sIdx] ?? lastLogged?.sets[0];
            return {
              id: makeUid(),
              weight: prevSet ? prevSet.weight : getStarterWeightForProfile(targetEx, profile),
              reps: prevSet ? prevSet.reps : defaultRepNum,
              completed: false,
            };
          }),
        };
      })
    );
  };

  // Live banked completion metrics across ALL blocks (Mobility + Day A + Day B + Cardio)
  const blockDoneCounts = useMemo(
    () => ({
      mobility: countCompletedSets(workoutDraft.blocks.mobility),
      dayA: countCompletedSets(workoutDraft.blocks.dayA),
      dayB: countCompletedSets(workoutDraft.blocks.dayB),
      cardio: countCompletedSets(workoutDraft.blocks.cardio),
    }),
    [workoutDraft.blocks]
  );

  const strengthDoneCount = blockDoneCounts.dayA + blockDoneCounts.dayB;

  const allCompletedSetsCount =
    blockDoneCounts.mobility +
    blockDoneCounts.dayA +
    blockDoneCounts.dayB +
    blockDoneCounts.cardio;

  const currentBlockTotalSets = useMemo(
    () => draftExercises.reduce((acc, ex) => acc + ex.sets.length, 0),
    [draftExercises]
  );

  const liveVolumeLbs = useMemo(() => {
    const allBlockExercises = ALL_BLOCK_KEYS.flatMap((k) => workoutDraft.blocks[k]);
    return computeSessionVolumeLbs(allBlockExercises, profile.bodyweightLbs);
  }, [workoutDraft.blocks, profile.bodyweightLbs]);

  const bankedBlockSummary = useMemo(() => {
    const parts: string[] = [];
    if (blockDoneCounts.mobility > 0) parts.push(`Mobility (${blockDoneCounts.mobility})`);
    if (blockDoneCounts.dayA > 0) parts.push(`Day A (${blockDoneCounts.dayA})`);
    if (blockDoneCounts.dayB > 0) parts.push(`Day B (${blockDoneCounts.dayB})`);
    if (blockDoneCounts.cardio > 0) parts.push(`Cardio (${blockDoneCounts.cardio})`);
    return parts;
  }, [blockDoneCounts]);

  const handleFinishSession = () => {
    if (allCompletedSetsCount === 0) {
      setStatusError('Check off at least 1 completed set before locking in the session.');
      return;
    }

    // Batch-collect ALL completed sets across Block 1 (Mobility), Block 2 (Day A/B), and Block 3 (Cardio)
    const mergedByExercise = new Map<string, SetEntry[]>();
    const exerciseOrder: string[] = [];
    for (const key of ALL_BLOCK_KEYS) {
      for (const item of workoutDraft.blocks[key]) {
        const doneSets = item.sets.filter((s) => s.completed);
        if (doneSets.length === 0) continue;
        if (!mergedByExercise.has(item.exerciseId)) {
          mergedByExercise.set(item.exerciseId, [...doneSets]);
          exerciseOrder.push(item.exerciseId);
        } else {
          mergedByExercise.get(item.exerciseId)!.push(...doneSets);
        }
      }
    }

    const loggedExercises: LoggedExercise[] = exerciseOrder.map((exerciseId) => {
      const ex = EXERCISE_MAP[exerciseId];
      const doneSets = mergedByExercise.get(exerciseId)!;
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
        exerciseId,
        sets: doneSets,
        bestE1RM: bestE1RM > 0 ? Math.round(bestE1RM * 10) / 10 : undefined,
        achievedCR: achievedCR > 0 ? achievedCR : undefined,
      };
    });

    // Determine primary routineKey so auto "Up Next: Day A / Day B" advances cleanly
    let primaryRoutineKey: RoutineKey;
    if (blockDoneCounts.dayA > 0 && blockDoneCounts.dayA >= blockDoneCounts.dayB) {
      primaryRoutineKey = 'dayA';
    } else if (blockDoneCounts.dayB > 0) {
      primaryRoutineKey = 'dayB';
    } else if (blockDoneCounts.mobility > 0) {
      primaryRoutineKey = 'mobility';
    } else {
      primaryRoutineKey = 'cardio';
    }

    const activeBlocksUsed =
      (blockDoneCounts.mobility > 0 ? 1 : 0) +
      (strengthDoneCount > 0 ? 1 : 0) +
      (blockDoneCounts.cardio > 0 ? 1 : 0);

    let routineLabel: string;
    if (activeBlocksUsed > 1) {
      const segs: string[] = [];
      if (blockDoneCounts.dayA > 0) segs.push('Day A (Pull)');
      if (blockDoneCounts.dayB > 0) segs.push('Day B (Push/Legs)');
      if (blockDoneCounts.mobility > 0) segs.push('Mobility');
      if (blockDoneCounts.cardio > 0) segs.push('Cardio');
      routineLabel = `Full Session · ${segs.join(' + ')}`;
    } else {
      routineLabel = ROUTINE_PRESETS[primaryRoutineKey].label;
    }

    const conquestAward =
      allCompletedSetsCount * 15 + (strengthDoneCount > 0 ? 60 : 40) + (activeBlocksUsed >= 3 ? 40 : 0);

    onCompleteSession(
      {
        profileId: profile.id,
        dateISO: new Date().toISOString(),
        routineKey: primaryRoutineKey,
        routineLabel,
        durationSec: Math.max(60, sessionSec),
        exercises: loggedExercises,
        totalVolumeLbs: liveVolumeLbs,
        notes: notes.trim() || undefined,
      },
      conquestAward
    );

    // Clear active draft after successful batch save and prep next clean session
    clearWorkoutDraft(profile.id);
    const nextDay: 'dayA' | 'dayB' =
      primaryRoutineKey === 'dayA'
        ? 'dayB'
        : primaryRoutineKey === 'dayB'
          ? 'dayA'
          : recommendedStrengthDay;
    setWorkoutDraft(createFreshDraft(profile, sessions, nextDay));
  };

  const handleDiscardDraft = () => {
    if (
      allCompletedSetsCount > 0 &&
      !window.confirm(`Clear all ${allCompletedSetsCount} unchecked/logged draft sets for ${profile.name}?`)
    ) {
      return;
    }
    clearWorkoutDraft(profile.id);
    setWorkoutDraft(createFreshDraft(profile, sessions, recommendedStrengthDay));
    setStatusError('');
  };

  // 60-minute phase indicator (matches the 3 sequential workout blocks)
  const sessionMinutes = sessionSec / 60;
  const clockBlockIndex: 1 | 2 | 3 = sessionMinutes < 10 ? 1 : sessionMinutes < 45 ? 2 : 3;
  const activeBlockIndex: 1 | 2 | 3 =
    routineKey === 'mobility' ? 1 : routineKey === 'cardio' ? 3 : 2;
  const isClockLive = sessionRunning || sessionSec > 0;

  const setActiveBlock = (next: BlockDraftKey) => {
    setWorkoutDraft((prev) => ({
      ...prev,
      activeBlock: next,
      strengthDay: next === 'dayA' || next === 'dayB' ? next : prev.strengthDay,
      updatedAtMs: Date.now(),
    }));
  };

  const selectStrengthDay = (day: 'dayA' | 'dayB') => {
    setActiveBlock(day);
  };

  const jumpToBlock = (block: 1 | 2 | 3) => {
    if (block === 1) setActiveBlock('mobility');
    else if (block === 2) setActiveBlock(strengthDay);
    else setActiveBlock('cardio');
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
              onClick={toggleClock}
            >
              {sessionRunning ? 'Pause' : sessionSec > 0 ? 'Resume' : 'Start'}
            </button>
            {sessionSec > 0 && (
              <button
                type="button"
                className="btn-clock-reset"
                aria-label="Reset session clock"
                title="Reset session clock"
                onClick={resetClock}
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
            } ${blockDoneCounts.mobility > 0 ? 'has-banked' : ''}`}
            onClick={() => setActiveBlock('mobility')}
          >
            <span className="block-pill-top">
              <span className="block-num">1</span>
              <span className="block-title">Mobility</span>
            </span>
            <span className="block-sub">
              {blockDoneCounts.mobility > 0 ? `✓ ${blockDoneCounts.mobility} saved` : '10m · Stretch'}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBlockIndex === 2}
            className={`block-pill block-2 ${activeBlockIndex === 2 ? 'is-active' : ''} ${
              isClockLive && clockBlockIndex === 2 ? 'is-clock-now' : ''
            } ${strengthDoneCount > 0 ? 'has-banked' : ''}`}
            onClick={() => setActiveBlock(strengthDay)}
          >
            <span className="block-pill-top">
              <span className="block-num">2</span>
              <span className="block-title">Strength</span>
            </span>
            <span className="block-sub">
              {strengthDoneCount > 0
                ? `✓ ${strengthDoneCount} saved`
                : `35m · ${strengthDay === 'dayA' ? 'Day A' : 'Day B'}`}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeBlockIndex === 3}
            className={`block-pill block-3 ${activeBlockIndex === 3 ? 'is-active' : ''} ${
              isClockLive && clockBlockIndex === 3 ? 'is-clock-now' : ''
            } ${blockDoneCounts.cardio > 0 ? 'has-banked' : ''}`}
            onClick={() => setActiveBlock('cardio')}
          >
            <span className="block-pill-top">
              <span className="block-num">3</span>
              <span className="block-title">Cardio</span>
            </span>
            <span className="block-sub">
              {blockDoneCounts.cardio > 0 ? `✓ ${blockDoneCounts.cardio} saved` : '15m · Finisher'}
            </span>
          </button>
        </div>
      </section>

      {/* Floating Thumb-Zone Rest Timer Dock (stays visible while scrolling down exercises) */}
      {(hasActiveRest || restRemaining > 0) && (
        <div className="rest-dock" role="status" aria-live="polite">
          <div className="rest-info">
            <span className="rest-label">Rest</span>
            <strong className="rest-time">{formatClock(restRemaining)}</strong>
          </div>
          <div className="rest-controls">
            <button type="button" className="btn-mini" onClick={() => adjustRestBy(-15)}>
              -15s
            </button>
            <button type="button" className="btn-mini" onClick={() => adjustRestBy(15)}>
              +15s
            </button>
            <button type="button" className="btn-mini btn-mini-skip" onClick={skipRest}>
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

      {/* Finish Session (Logs ALL banked blocks in one batch) */}
      <section className="finish-panel">
        {bankedBlockSummary.length > 0 && (
          <div className="banked-banner">
            <span className="banked-label">Auto-Saved Progress</span>
            <span className="banked-blocks">{bankedBlockSummary.join(' · ')}</span>
          </div>
        )}

        <div className="finish-stats">
          <div>
            <span className="meta-label">Total Sets Done</span>
            <strong className="finish-val">
              {allCompletedSetsCount}
              {bankedBlockSummary.length <= 1 ? ` / ${currentBlockTotalSets}` : ''}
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
            onChange={(e) =>
              setWorkoutDraft((prev) => ({
                ...prev,
                notes: e.target.value,
                updatedAtMs: Date.now(),
              }))
            }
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
          {bankedBlockSummary.length > 1
            ? `Lock In Full Session (${allCompletedSetsCount} Sets) & Update Arena`
            : 'Lock In Session & Update Arena Rating'}
        </button>

        {(allCompletedSetsCount > 0 || sessionSec > 0) && (
          <button type="button" className="btn-ghost btn-clear-draft" onClick={handleDiscardDraft}>
            Clear Active Draft
          </button>
        )}
      </section>
    </div>
  );
};
