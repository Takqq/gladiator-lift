import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BlockPhase,
  Exercise,
  ExerciseBest,
  ExerciseCategory,
  LoggedExercise,
  Profile,
  RoutineKey,
  SetEntry,
  TrainingLevel,
  WorkoutSession,
} from '../types';
import {
  EXERCISE_MAP,
  EXERCISES,
  KEEP_IT_SIMPLE_IDS,
  ROUTINE_PRESETS,
  TRAINING_LEVEL_META,
  getExerciseDifficulty,
  getGifUrl,
  isIsometricExercise,
} from '../data/exercises';
import { getRankForCR } from '../data/ranks';
import { EXERCISE_MUSCLES } from '../data/muscles';
import {
  computeExerciseCR,
  computeSessionVolumeLbs,
  computeSetE1RMLbs,
  computeTreadmillVerticalFeet,
  displayToLbs,
  formatBarbellPlates,
  formatSetPerformance,
  formatWeight,
  getExerciseHistory,
  lbsToDisplay,
} from '../utils/scoring';
import {
  BlockDraftKey,
  DraftExercise,
  PersistedWorkoutDraft,
  clearWorkoutDraft,
  loadWorkoutDraft,
  normalizeBlockOrder,
  playLiftRankUpChime,
  playRestCompleteTone,
  playTimerDoneChime,
  playTimerGoTone,
  playTimerMilestoneChime,
  playTimerPip,
  saveWorkoutDraft,
  speakTimerCue,
  unlockAudio,
} from '../utils/storage';
import { RankCrest } from './RankCrest';
import { MuscleBodyMap } from './MuscleBodyMap';
import { WorkoutGeneratorModal } from './WorkoutGeneratorModal';
import {
  GeneratedWorkoutPlan,
  WORKOUT_PROFILES,
  WorkoutProfileTemplate,
  resolveWorkoutProfileBlocks,
} from '../data/workoutProfiles';

interface WorkoutViewProps {
  profile: Profile;
  bests: Record<string, ExerciseBest>;
  currentOverallCR: number;
  sessions: WorkoutSession[];
  showInlineGifs: boolean;
  showMuscleMap: boolean;
  voiceEnabled: boolean;
  addLiftTrigger: number;
  keepItSimpleTrigger: number;
  createWorkoutTrigger: number;
  onToggleVoice: () => void;
  onInspectExercise: (exercise: Exercise) => void;
  onZoomGif: (exercise: Exercise) => void;
  onSetBlockOrder: (order: BlockPhase[]) => void;
  onCompleteSession: (
    session: Omit<WorkoutSession, 'id' | 'crBefore' | 'crAfter'>,
    conquestAward: number
  ) => void;
}

const BARBELL_EXERCISE_IDS = new Set(['hip-thrust', 'rdl', 'overhead-press']);

const ALL_BLOCK_KEYS: BlockDraftKey[] = ['mobility', 'dayA', 'dayB', 'cardio'];

interface TimedConfig {
  defaultMode: 'countdown' | 'stopwatch';
  unit: 'sec' | 'min';
  prepSec: number;
}

interface ActiveSetTimer {
  blockKey: BlockDraftKey;
  exIndex: number;
  setIndex: number;
  side?: 'left' | 'right';
  exerciseId: string;
  exerciseName: string;
  mode: 'countdown' | 'stopwatch';
  unit: 'sec' | 'min';
  targetSec: number;
  prepSec: number;
  startedAtMs: number;
  pausedAtMs: number | null;
  pausedAccumMs: number;
  restSec: number;
}

interface PendingSwitchTimer {
  blockKey: BlockDraftKey;
  exIndex: number;
  setIndex: number;
  exerciseId: string;
  exerciseName: string;
  nextSide: 'left' | 'right';
  mode: 'countdown' | 'stopwatch';
  unit: 'sec' | 'min';
  targetSec: number;
  prepSec: number;
  restSec: number;
}

function getSideValues(set: SetEntry) {
  return {
    leftDone: set.leftDone ?? set.completed,
    rightDone: set.rightDone ?? set.completed,
    leftWeight: set.leftWeight ?? set.weight,
    rightWeight: set.rightWeight ?? set.weight,
    leftReps: set.leftReps ?? set.reps,
    rightReps: set.rightReps ?? set.reps,
  };
}

function applySidePatch(
  set: SetEntry,
  side: 'left' | 'right',
  patch: { weight?: number; reps?: number; done?: boolean }
): SetEntry {
  const cur = getSideValues(set);
  let nextLDone = cur.leftDone;
  let nextRDone = cur.rightDone;
  let nextLW = cur.leftWeight;
  let nextRW = cur.rightWeight;
  let nextLR = cur.leftReps;
  let nextRR = cur.rightReps;

  if (side === 'left') {
    if (patch.done !== undefined) nextLDone = patch.done;
    if (patch.weight !== undefined) {
      if (!cur.rightDone && cur.rightWeight === cur.leftWeight) {
        nextRW = patch.weight;
      }
      nextLW = patch.weight;
    }
    if (patch.reps !== undefined) {
      if (!cur.rightDone && cur.rightReps === cur.leftReps) {
        nextRR = patch.reps;
      }
      nextLR = patch.reps;
    }
  } else {
    if (patch.done !== undefined) nextRDone = patch.done;
    if (patch.weight !== undefined) nextRW = patch.weight;
    if (patch.reps !== undefined) nextRR = patch.reps;
  }

  const completed = Boolean(nextLDone && nextRDone);
  const weight =
    nextLW > 0 && nextRW > 0 ? Math.min(nextLW, nextRW) : Math.max(nextLW, nextRW);
  const reps = nextLR > 0 && nextRR > 0 ? Math.min(nextLR, nextRR) : Math.max(nextLR, nextRR);

  return {
    ...set,
    weight,
    reps,
    completed,
    leftDone: nextLDone,
    rightDone: nextRDone,
    leftWeight: nextLW,
    rightWeight: nextRW,
    leftReps: nextLR,
    rightReps: nextRR,
  };
}

function getTimedConfig(ex: Exercise): TimedConfig | null {
  if (ex.scoringType === 'timed_carry') {
    return { defaultMode: 'stopwatch', unit: 'sec', prepSec: 3 };
  }
  if (/\b\d+\s*s\b/i.test(ex.defaultReps) || /^\d+s/i.test(ex.defaultReps)) {
    return { defaultMode: 'countdown', unit: 'sec', prepSec: 3 };
  }
  if (/\b\d+(?:\.\d+)?\s*min\b/i.test(ex.defaultReps) || ex.durationUnit === 'min') {
    return { defaultMode: 'countdown', unit: 'min', prepSec: 0 };
  }
  return null;
}

const CATEGORY_ORDER: ExerciseCategory[] = [
  'pull',
  'push',
  'legs',
  'core',
  'forearm',
  'tendons',
  'mobility',
  'cardio',
];

const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  pull: 'Pull',
  push: 'Push',
  legs: 'Legs',
  core: 'Core',
  forearm: 'Forearm',
  tendons: 'Tendons',
  mobility: 'Mobility',
  cardio: 'Cardio',
};

type AddLiftFilterKey = ExerciseCategory | 'chest' | 'shoulders' | 'biceps' | 'triceps';

const ADD_LIFT_FILTER_ORDER: AddLiftFilterKey[] = [
  'pull',
  'push',
  'chest',
  'shoulders',
  'biceps',
  'triceps',
  'forearm',
  'legs',
  'core',
  'tendons',
  'mobility',
  'cardio',
];

const ADD_LIFT_FILTER_LABELS: Record<AddLiftFilterKey, string> = {
  ...CATEGORY_LABELS,
  chest: 'Chest',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
};

function matchesAddLiftFilter(ex: Exercise, filter: AddLiftFilterKey): boolean {
  const m = EXERCISE_MUSCLES[ex.id];
  if (filter === 'chest') {
    return Boolean(m?.primary.includes('chest')) || ex.id === 'bench-dips' || ex.id === 'planche-lean';
  }
  if (filter === 'shoulders') {
    return Boolean(m?.primary.includes('front-delts') || m?.primary.includes('rear-delts'));
  }
  if (filter === 'biceps') {
    return Boolean(
      m?.primary.includes('biceps') || (ex.category === 'pull' && m?.secondary.includes('biceps'))
    );
  }
  if (filter === 'triceps') {
    return Boolean(m?.primary.includes('triceps')) || ex.id === 'planche-lean';
  }
  return ex.category === filter;
}

function makeUid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getStarterWeightForProfile(ex: Exercise, profile: Profile): number {
  const isFemale = profile.sexStandard === 'female';
  if (ex.scoringType === 'treadmill_incline') {
    return ex.id === 'backward-incline-walk' ? 15 : 12;
  }
  if (ex.scoringType === 'machine_level_time') {
    return isFemale || profile.trainingLevel === 'beginner' ? 3 : 5;
  }
  if (ex.scoringType === 'bodyweight_minus') return isFemale ? 75 : 60;
  if (ex.scoringType !== 'weighted' && ex.scoringType !== 'timed_carry') return 0;
  if (ex.id === 'forearm-armor') return isFemale ? 5 : 10;
  if (ex.id === 'reverse-wrist-curl') return isFemale ? 4 : 8;
  if (ex.id === 'db-bicep-curl' || ex.id === 'db-hammer-curl') return isFemale ? 10 : 20;
  if (ex.id === 'overhead-db-tricep-ext') return isFemale ? 15 : 30;
  if (ex.id === 'cable-tricep-pushdown') return isFemale ? 20 : 40;
  if (ex.id === 'cable-chest-fly') return isFemale ? 10 : 20;
  if (ex.id === 'flat-db-bench-press') return isFemale ? 30 : 60;
  if (ex.id === 'face-pulls') return isFemale ? 20 : 30;
  if (ex.id === 'farmers-carry') return isFemale ? 25 : 50;
  if (ex.id === 'sled-push') return isFemale ? 45 : 90;
  if (ex.id === 'sled-pull') return isFemale ? 45 : 70;
  if (ex.id === 'lat-pulldown') return isFemale ? 50 : 85;
  if (ex.id === 'cable-scap-pull') return isFemale ? 35 : 55;
  if (ex.id === 'goblet-split-squat') return isFemale ? 15 : 30;
  if (ex.id === 'hip-thrust') return isFemale ? 65 : 95;
  return isFemale ? 25 : 45;
}

function buildDraftFromIds(
  ids: string[],
  profile: Profile,
  sessions: WorkoutSession[],
  options?: {
    setsOverride?: number;
    customRepsByExId?: Record<string, number>;
  }
): DraftExercise[] {
  const profileSessions = sessions.filter((s) => s.profileId === profile.id);

  return ids
    .map((id) => {
      const ex = EXERCISE_MAP[id];
      if (!ex) return null;
      const lastLogged = profileSessions
        .flatMap((s) => s.exercises)
        .find((le) => le.exerciseId === id);

      const defaultRepNum = options?.customRepsByExId?.[id] ?? (parseFloat(ex.defaultReps) || 10);
      const targetSetsCount = options?.setsOverride ?? ex.defaultSets;
      const defaultSpeed =
        ex.scoringType === 'treadmill_incline'
          ? ex.id === 'backward-incline-walk'
            ? 2.5
            : 3.5
          : undefined;
      const sets: SetEntry[] = Array.from({ length: targetSetsCount }, (_, idx) => {
        const prev = lastLogged?.sets[idx] ?? lastLogged?.sets[0];
        return {
          id: makeUid(),
          weight: prev ? prev.weight : getStarterWeightForProfile(ex, profile),
          reps:
            options?.customRepsByExId?.[id] !== undefined
              ? options.customRepsByExId[id]
              : prev
                ? prev.reps
                : defaultRepNum,
          ...(defaultSpeed !== undefined ? { speedMph: prev?.speedMph ?? defaultSpeed } : {}),
          ...(prev?.distanceFt !== undefined ? { distanceFt: prev.distanceFt } : {}),
          completed: false,
        };
      });

      return { exerciseId: id, sets };
    })
    .filter((d): d is DraftExercise => d !== null);
}

function createFreshDraft(
  profile: Profile,
  recommendedDay: 'dayA' | 'dayB'
): PersistedWorkoutDraft {
  const order = normalizeBlockOrder(profile.blockOrder);
  const firstPhase = order[0];
  const initialBlock: BlockDraftKey =
    firstPhase === 'mobility' ? 'mobility' : firstPhase === 'cardio' ? 'cardio' : recommendedDay;

  return {
    draftVersion: 2,
    profileId: profile.id,
    trainingLevel: profile.trainingLevel,
    activeBlock: initialBlock,
    strengthDay: recommendedDay,
    blocks: {
      mobility: [],
      dayA: [],
      dayB: [],
      cardio: [],
    },
    clockBaseSec: 0,
    clockStartedAtMs: null,
    restEndsAtMs: null,
    collapsedIds: {},
    notes: '',
    updatedAtMs: Date.now(),
  };
}

function loadOrCreateDraft(
  profile: Profile,
  recommendedDay: 'dayA' | 'dayB'
): PersistedWorkoutDraft {
  const saved = loadWorkoutDraft(profile.id);
  if (saved) return saved;
  return createFreshDraft(profile, recommendedDay);
}

function countCompletedSets(list: DraftExercise[]): number {
  return list.reduce((acc, ex) => acc + ex.sets.filter((s) => s.completed).length, 0);
}

function getDefaultFiltersForBlock(block: BlockDraftKey): ExerciseCategory[] {
  if (block === 'mobility') return ['mobility'];
  if (block === 'cardio') return ['cardio'];
  if (block === 'dayA') return ['pull'];
  return ['push'];
}

export const WorkoutView: React.FC<WorkoutViewProps> = ({
  profile,
  bests,
  currentOverallCR,
  sessions,
  showInlineGifs,
  showMuscleMap,
  voiceEnabled,
  addLiftTrigger,
  keepItSimpleTrigger,
  createWorkoutTrigger,
  onToggleVoice,
  onInspectExercise,
  onZoomGif,
  onSetBlockOrder,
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
    loadOrCreateDraft(profile, recommendedStrengthDay)
  );
  const draftRef = useRef<PersistedWorkoutDraft>(workoutDraft);
  draftRef.current = workoutDraft;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showAddLift, setShowAddLift] = useState<boolean>(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState<boolean>(false);
  const [showGeneratorModal, setShowGeneratorModal] = useState<boolean>(false);
  const [addLiftFilters, setAddLiftFilters] = useState<AddLiftFilterKey[]>(() =>
    getDefaultFiltersForBlock(workoutDraft.activeBlock)
  );
  const [addLiftDiffFilters, setAddLiftDiffFilters] = useState<TrainingLevel[]>([]);
  const [addLiftQuery, setAddLiftQuery] = useState<string>('');
  const [previewExercise, setPreviewExercise] = useState<Exercise | null>(null);
  const previewHoldTimerRef = useRef<number | null>(null);
  const previewPointerRef = useRef<{ pointerId: number; startX: number; startY: number } | null>(null);
  const suppressAddTileClickRef = useRef<boolean>(false);
  const previewAwaitingReleaseRef = useRef<boolean>(false);
  const pendingAutoFoldRef = useRef<Set<string>>(new Set());
  const collapsedIds = workoutDraft.collapsedIds ?? {};
  const setExerciseCollapsed = (exerciseId: string, collapsed: boolean) => {
    pendingAutoFoldRef.current.delete(exerciseId);
    setWorkoutDraft((prev) => {
      const nextCollapsed: Record<string, boolean> = { ...(prev.collapsedIds ?? {}) };
      if (collapsed) {
        nextCollapsed[exerciseId] = true;
      } else {
        delete nextCollapsed[exerciseId];
      }
      const next: PersistedWorkoutDraft = {
        ...prev,
        collapsedIds: nextCollapsed,
        updatedAtMs: Date.now(),
      };
      draftRef.current = next;
      saveWorkoutDraft(next);
      return next;
    });
  };
  const scheduleAutoFold = (exerciseId: string) => {
    pendingAutoFoldRef.current.add(exerciseId);
    window.setTimeout(() => {
      if (pendingAutoFoldRef.current.has(exerciseId)) {
        setExerciseCollapsed(exerciseId, true);
      }
    }, 550);
  };
  const [muscleMapScope, setMuscleMapScope] = useState<'block' | 'all'>('block');

  const toggleCategoryFilter = (cat: AddLiftFilterKey) => {
    setAddLiftFilters((prev) => {
      const next = prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat];
      return next.length === ADD_LIFT_FILTER_ORDER.length ? [] : next;
    });
  };

  const toggleDiffFilter = (lvl: TrainingLevel) => {
    setAddLiftDiffFilters((prev) => {
      const next = prev.includes(lvl) ? prev.filter((l) => l !== lvl) : [...prev, lvl];
      return next.length === 3 ? [] : next;
    });
  };

  // Open + Add Lift drawer when triggered from the ☰ Sidebar Menu
  const prevAddTriggerRef = useRef<number>(addLiftTrigger);
  useEffect(() => {
    if (addLiftTrigger > prevAddTriggerRef.current) {
      prevAddTriggerRef.current = addLiftTrigger;
      setAddLiftFilters(getDefaultFiltersForBlock(draftRef.current.activeBlock));
      setAddLiftQuery('');
      setShowAddLift(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [addLiftTrigger]);

  const loadKeepItSimple = () => {
    const simpleDraft = buildDraftFromIds(KEEP_IT_SIMPLE_IDS, profile, sessions);
    setWorkoutDraft((prev) => {
      const targetBlock: BlockDraftKey = prev.strengthDay;
      const existing = prev.blocks[targetBlock];
      const completedExisting = existing.filter((d) => d.sets.some((s) => s.completed));
      const keptIds = new Set(completedExisting.map((d) => d.exerciseId));
      const merged = [
        ...completedExisting,
        ...simpleDraft.filter((d) => !keptIds.has(d.exerciseId)),
      ];
      return {
        ...prev,
        activeBlock: targetBlock,
        blocks: {
          ...prev.blocks,
          [targetBlock]: merged,
        },
        updatedAtMs: Date.now(),
      };
    });
    setShowAddLift(false);
    setStatusError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Load "Keep It Simple · The Big 3" when triggered from ☰ Sidebar Menu
  const prevSimpleTriggerRef = useRef<number>(keepItSimpleTrigger);
  useEffect(() => {
    if (keepItSimpleTrigger > prevSimpleTriggerRef.current) {
      prevSimpleTriggerRef.current = keepItSimpleTrigger;
      loadKeepItSimple();
    }
  }, [keepItSimpleTrigger]);

  // Open "Let's Create Your Workout Today" modal when triggered from ☰ Sidebar Menu
  const prevCreateTriggerRef = useRef<number>(createWorkoutTrigger);
  useEffect(() => {
    if (createWorkoutTrigger > prevCreateTriggerRef.current) {
      prevCreateTriggerRef.current = createWorkoutTrigger;
      setShowProfileDropdown(false);
      setShowGeneratorModal(true);
    }
  }, [createWorkoutTrigger]);

  // Return custom strength rest override when active (mobility & cardio keep their own rest times)
  const getEffectiveRestSec = (ex: Exercise): number => {
    if (
      workoutDraft.strengthRestSecOverride !== undefined &&
      ex.category !== 'mobility' &&
      ex.category !== 'cardio'
    ) {
      return workoutDraft.strengthRestSecOverride;
    }
    return ex.restSec;
  };

  const applyMultiBlockPlan = (
    resolved: { mobility: string[]; strength: string[]; cardio: string[] },
    primaryPhase: BlockPhase,
    loadedProfileName: string,
    options?: {
      strengthSetsOverride?: number;
      strengthRestSecOverride?: number;
      cardioMinutesByExId?: Record<string, number>;
    }
  ) => {
    const mobDraft = buildDraftFromIds(resolved.mobility, profile, sessions);
    const strDraft = buildDraftFromIds(resolved.strength, profile, sessions, {
      setsOverride: options?.strengthSetsOverride,
    });
    const carDraft = buildDraftFromIds(resolved.cardio, profile, sessions, {
      customRepsByExId: options?.cardioMinutesByExId,
    });

    const mergeKeepDone = (existing: DraftExercise[], incoming: DraftExercise[]) => {
      const doneOnly = existing.filter((d) => d.sets.some((s) => s.completed));
      const keptIds = new Set(doneOnly.map((d) => d.exerciseId));
      return [...doneOnly, ...incoming.filter((d) => !keptIds.has(d.exerciseId))];
    };

    setWorkoutDraft((prev) => {
      const targetBlock: BlockDraftKey =
        primaryPhase === 'mobility'
          ? 'mobility'
          : primaryPhase === 'cardio'
            ? 'cardio'
            : prev.strengthDay;

      return {
        ...prev,
        activeBlock: targetBlock,
        strengthRestSecOverride: options?.strengthRestSecOverride,
        loadedProfileName,
        blocks: {
          ...prev.blocks,
          mobility:
            resolved.mobility.length > 0
              ? mergeKeepDone(prev.blocks.mobility, mobDraft)
              : prev.blocks.mobility,
          [prev.strengthDay]:
            resolved.strength.length > 0
              ? mergeKeepDone(prev.blocks[prev.strengthDay], strDraft)
              : prev.blocks[prev.strengthDay],
          cardio:
            resolved.cardio.length > 0
              ? mergeKeepDone(prev.blocks.cardio, carDraft)
              : prev.blocks.cardio,
        },
        updatedAtMs: Date.now(),
      };
    });

    setShowProfileDropdown(false);
    setShowAddLift(false);
    setStatusError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const applyWorkoutProfile = (template: WorkoutProfileTemplate) => {
    const resolved = resolveWorkoutProfileBlocks(template, profile.trainingLevel, strengthDay);
    applyMultiBlockPlan(resolved, template.primaryPhase, template.name);
  };

  const applyGeneratedWorkout = (plan: GeneratedWorkoutPlan) => {
    applyMultiBlockPlan(plan.blocks, plan.primaryPhase, plan.label, {
      strengthSetsOverride: plan.setsPerExercise,
      strengthRestSecOverride: plan.restSec,
      cardioMinutesByExId: plan.cardioMinutesByExId,
    });
  };

  const clearRestOverride = () => {
    setWorkoutDraft((prev) => ({
      ...prev,
      strengthRestSecOverride: undefined,
      updatedAtMs: Date.now(),
    }));
  };

  // Press-and-hold drag-to-reorder state for the 3 workout blocks
  const blockOrder = useMemo(() => normalizeBlockOrder(profile.blockOrder), [profile.blockOrder]);
  const blockOrderRef = useRef<BlockPhase[]>(blockOrder);
  blockOrderRef.current = blockOrder;

  const [draggingPhase, setDraggingPhase] = useState<BlockPhase | null>(null);
  const [dragOffsetX, setDragOffsetX] = useState<number>(0);
  const stepperRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const dragMetaRef = useRef<{
    pointerId: number;
    phase: BlockPhase;
    startX: number;
    startY: number;
    originCenterX: number;
    active: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      if (previewHoldTimerRef.current !== null) {
        window.clearTimeout(previewHoldTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!previewExercise) return;
    let releaseTimer: number | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewExercise(null);
    };
    const onRelease = () => {
      if (!previewAwaitingReleaseRef.current) return;
      if (releaseTimer !== null) window.clearTimeout(releaseTimer);
      // Stay guarded just past the browser's synthetic click fired on finger lift
      releaseTimer = window.setTimeout(() => {
        previewAwaitingReleaseRef.current = false;
      }, 80);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerup', onRelease, true);
    window.addEventListener('touchend', onRelease, true);
    return () => {
      if (releaseTimer !== null) window.clearTimeout(releaseTimer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerup', onRelease, true);
      window.removeEventListener('touchend', onRelease, true);
    };
  }, [previewExercise]);

  // Mid-workout Lift Rank-Up Toast
  const [liftRankToast, setLiftRankToast] = useState<{
    exerciseName: string;
    rankId: string;
    cr: number;
  } | null>(null);

  // Hands-free Active Set Timer (for Stretches, Farmer's Carries & Cardio)
  const [activeSetTimer, setActiveSetTimer] = useState<ActiveSetTimer | null>(null);
  const [pendingSwitchTimer, setPendingSwitchTimer] = useState<PendingSwitchTimer | null>(null);
  const lastCueKeyRef = useRef<string>('');

  const [statusError, setStatusError] = useState<string>('');

  // Load independent saved draft when switching athlete profiles
  const prevProfileIdRef = useRef<string>(profile.id);
  useEffect(() => {
    if (prevProfileIdRef.current !== profile.id) {
      saveWorkoutDraft(draftRef.current);
      prevProfileIdRef.current = profile.id;
      const loaded = loadOrCreateDraft(profile, recommendedStrengthDay);
      setWorkoutDraft(loaded);
      setAddLiftFilters(getDefaultFiltersForBlock(loaded.activeBlock));
      setAddLiftQuery('');
      setStatusError('');
      setNowMs(Date.now());
    }
  }, [profile, recommendedStrengthDay]);

  // Keep draft trainingLevel metadata synced without overriding empty or custom-picked exercises
  useEffect(() => {
    if (workoutDraft.profileId !== profile.id) return;
    if (workoutDraft.trainingLevel === profile.trainingLevel) return;

    setWorkoutDraft((prev) => ({
      ...prev,
      trainingLevel: profile.trainingLevel,
      updatedAtMs: Date.now(),
    }));
  }, [profile.id, profile.trainingLevel, workoutDraft.profileId, workoutDraft.trainingLevel]);

  // Persist active draft immediately on every edit + on app background / Spotify switch
  useEffect(() => {
    saveWorkoutDraft(workoutDraft);
  }, [workoutDraft]);

  useEffect(() => {
    const flushAndSync = () => {
      if (pendingAutoFoldRef.current.size > 0) {
        const mergedCollapsed = { ...(draftRef.current.collapsedIds ?? {}) };
        pendingAutoFoldRef.current.forEach((id) => {
          mergedCollapsed[id] = true;
        });
        pendingAutoFoldRef.current.clear();
        const flushed: PersistedWorkoutDraft = {
          ...draftRef.current,
          collapsedIds: mergedCollapsed,
          updatedAtMs: Date.now(),
        };
        draftRef.current = flushed;
        setWorkoutDraft(flushed);
        saveWorkoutDraft(flushed);
      } else {
        saveWorkoutDraft(draftRef.current);
      }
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

  // Wall-clock accurate ticker for 60-min session stopwatch + rest countdown + active set timer
  const sessionRunning = workoutDraft.clockStartedAtMs !== null;
  const hasActiveRest = workoutDraft.restEndsAtMs !== null;
  const hasRunningSetTimer = activeSetTimer !== null && activeSetTimer.pausedAtMs === null;

  useEffect(() => {
    if (!sessionRunning && !hasActiveRest && !hasRunningSetTimer) return;
    setNowMs(Date.now());
    const t = window.setInterval(() => setNowMs(Date.now()), hasRunningSetTimer ? 200 : 500);
    return () => window.clearInterval(t);
  }, [sessionRunning, hasActiveRest, hasRunningSetTimer]);

  // Keep phone screen awake while a hands-free stretch/carry timer is running
  useEffect(() => {
    if (!hasRunningSetTimer) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    nav.wakeLock
      ?.request('screen')
      .then((s) => {
        sentinel = s;
      })
      .catch(() => {});
    return () => {
      sentinel?.release().catch(() => {});
    };
  }, [hasRunningSetTimer]);

  const toggleVoice = onToggleVoice;

  // Compute live Active Set Timer metrics from wall-clock timestamps
  const setTimerState = useMemo(() => {
    if (!activeSetTimer) return null;
    const effectiveNow = activeSetTimer.pausedAtMs ?? nowMs;
    const totalMs = Math.max(0, effectiveNow - activeSetTimer.startedAtMs - activeSetTimer.pausedAccumMs);
    const totalSecFloat = totalMs / 1000;
    const inPrep = totalSecFloat < activeSetTimer.prepSec;
    const prepRem = inPrep ? Math.ceil(activeSetTimer.prepSec - totalSecFloat) : 0;
    const workSecFloat = Math.max(0, totalSecFloat - activeSetTimer.prepSec);
    const workElapsedSec = Math.floor(workSecFloat);
    const workRemSec = Math.max(0, Math.ceil(activeSetTimer.targetSec - workSecFloat));
    const progressPct =
      activeSetTimer.targetSec > 0
        ? Math.min(100, (workSecFloat / activeSetTimer.targetSec) * 100)
        : 0;
    return {
      inPrep,
      prepRem,
      workElapsedSec,
      workRemSec,
      progressPct,
      isPaused: activeSetTimer.pausedAtMs !== null,
    };
  }, [activeSetTimer, nowMs]);

  const startTimedSet = (
    exIdx: number,
    ex: Exercise,
    timed: TimedConfig,
    modeOverride?: 'countdown' | 'stopwatch',
    explicitSetIdx?: number,
    explicitSide?: 'left' | 'right'
  ) => {
    unlockAudio();
    setPendingSwitchTimer(null);
    const blockList = workoutDraft.blocks[workoutDraft.activeBlock];
    const draft = blockList[exIdx];
    if (!draft) return;

    // Pick first unchecked set (or Set 1 if all are already checked)
    const firstOpen = draft.sets.findIndex((s) => !s.completed);
    const setIdx = explicitSetIdx ?? (firstOpen >= 0 ? firstOpen : 0);
    const targetSet = draft.sets[setIdx];

    let side: 'left' | 'right' | undefined;
    let targetVal = targetSet?.reps || (timed.unit === 'min' ? 15 : 30);
    if (ex.trackSides && targetSet) {
      const sv = getSideValues(targetSet);
      side = explicitSide ?? (!sv.leftDone ? 'left' : !sv.rightDone ? 'right' : 'left');
      targetVal =
        (side === 'left' ? sv.leftReps : sv.rightReps) || (timed.unit === 'min' ? 15 : 30);
    }

    const targetSec = timed.unit === 'min' ? Math.round(targetVal * 60) : targetVal;
    const now = Date.now();
    const chosenMode = modeOverride ?? timed.defaultMode;

    lastCueKeyRef.current = '';
    setNowMs(now);

    // Start 60-min session clock automatically if not running yet & clear any stale rest timer
    setWorkoutDraft((prev) => ({
      ...prev,
      clockStartedAtMs: prev.clockStartedAtMs ?? now,
      restEndsAtMs: null,
      updatedAtMs: now,
    }));

    setActiveSetTimer({
      blockKey: workoutDraft.activeBlock,
      exIndex: exIdx,
      setIndex: setIdx,
      side,
      exerciseId: ex.id,
      exerciseName: ex.shortName,
      mode: chosenMode,
      unit: timed.unit,
      targetSec,
      prepSec: timed.prepSec,
      startedAtMs: now,
      pausedAtMs: null,
      pausedAccumMs: 0,
      restSec: getEffectiveRestSec(ex),
    });

    const sideCuePrefix = side ? `${side === 'left' ? 'Left' : 'Right'} side. ` : '';
    if (timed.prepSec > 0) {
      playTimerPip(false);
      if (voiceEnabled) speakTimerCue(`${sideCuePrefix}Get ready. ${timed.prepSec}`);
      lastCueKeyRef.current = `prep-${timed.prepSec}`;
    } else {
      playTimerGoTone();
      if (voiceEnabled) speakTimerCue(`${sideCuePrefix}Go`);
      lastCueKeyRef.current = 'go';
    }
  };

  const launchPendingSwitchSide = () => {
    const pending = pendingSwitchTimer;
    if (!pending) return;
    unlockAudio();
    const now = Date.now();
    lastCueKeyRef.current = '';
    setNowMs(now);
    setPendingSwitchTimer(null);
    setWorkoutDraft((prev) => ({
      ...prev,
      clockStartedAtMs: prev.clockStartedAtMs ?? now,
      restEndsAtMs: null,
      updatedAtMs: now,
    }));
    setActiveSetTimer({
      blockKey: pending.blockKey,
      exIndex: pending.exIndex,
      setIndex: pending.setIndex,
      side: pending.nextSide,
      exerciseId: pending.exerciseId,
      exerciseName: pending.exerciseName,
      mode: pending.mode,
      unit: pending.unit,
      targetSec: pending.targetSec,
      prepSec: pending.prepSec,
      startedAtMs: now,
      pausedAtMs: null,
      pausedAccumMs: 0,
      restSec: pending.restSec,
    });
    const sideLabel = pending.nextSide === 'left' ? 'Left' : 'Right';
    if (pending.prepSec > 0) {
      playTimerPip(false);
      if (voiceEnabled) speakTimerCue(`${sideLabel} side. Get ready. ${pending.prepSec}`);
      lastCueKeyRef.current = `prep-${pending.prepSec}`;
    } else {
      playTimerGoTone();
      if (voiceEnabled) speakTimerCue(`${sideLabel} side. Go`);
      lastCueKeyRef.current = 'go';
    }
  };

  const completeTimedSet = (timer: ActiveSetTimer, loggedSec: number, autoCompleted: boolean) => {
    const ex = EXERCISE_MAP[timer.exerciseId];
    const loggedValue =
      timer.unit === 'min'
        ? ex?.scoringType === 'machine_level_time'
          ? Math.max(0.5, Math.round((loggedSec / 60) * 2) / 2)
          : Math.max(1, Math.round(loggedSec / 60))
        : Math.max(1, loggedSec);

    const now = Date.now();
    setNowMs(now);
    setActiveSetTimer(null);

    const blockList = workoutDraft.blocks[timer.blockKey];
    const targetDraft = blockList?.[timer.exIndex];
    const targetSet = targetDraft?.sets[timer.setIndex];

    const isSideTracked = Boolean(ex?.trackSides && timer.side && targetSet);
    const updatedSetPreview =
      isSideTracked && targetSet && timer.side
        ? applySidePatch(targetSet, timer.side, { reps: loggedValue, done: true })
        : null;
    const setFullyDone = isSideTracked ? Boolean(updatedSetPreview?.completed) : true;

    // Write exact duration into that set (or side) & trigger rest ONLY when full set is complete
    setWorkoutDraft((prev) => {
      const list = prev.blocks[timer.blockKey];
      const nextList = list.map((item, ei) => {
        if (ei !== timer.exIndex) return item;
        return {
          ...item,
          sets: item.sets.map((s, si) => {
            if (si !== timer.setIndex) return s;
            if (ex?.trackSides && timer.side) {
              return applySidePatch(s, timer.side, { reps: loggedValue, done: true });
            }
            return { ...s, reps: loggedValue, completed: true };
          }),
        };
      });

      return {
        ...prev,
        blocks: {
          ...prev.blocks,
          [timer.blockKey]: nextList,
        },
        clockStartedAtMs: prev.clockStartedAtMs ?? now,
        restEndsAtMs:
          setFullyDone && timer.restSec > 0 ? now + timer.restSec * 1000 : prev.restEndsAtMs,
        updatedAtMs: now,
      };
    });

    if (isSideTracked && !setFullyDone && timer.side && updatedSetPreview) {
      const nextSide: 'left' | 'right' = timer.side === 'left' ? 'right' : 'left';
      const sv = getSideValues(updatedSetPreview);
      const nextVal = nextSide === 'left' ? sv.leftReps : sv.rightReps;
      const nextTargetSec =
        timer.unit === 'min'
          ? Math.max(1, nextVal) * 60
          : Math.max(1, nextVal || timer.targetSec);

      setPendingSwitchTimer({
        blockKey: timer.blockKey,
        exIndex: timer.exIndex,
        setIndex: timer.setIndex,
        exerciseId: timer.exerciseId,
        exerciseName: timer.exerciseName,
        nextSide,
        mode: timer.mode,
        unit: timer.unit,
        targetSec: nextTargetSec,
        prepSec: timer.prepSec,
        restSec: timer.restSec,
      });

      playTimerDoneChime();
      if (voiceEnabled) {
        const doneLabel = timer.side === 'left' ? 'Left' : 'Right';
        const nextLabel = nextSide === 'left' ? 'left' : 'right';
        speakTimerCue(`${doneLabel} side done. Switch to ${nextLabel} side.`);
      }
      return;
    }

    setPendingSwitchTimer(null);

    if (targetDraft && setFullyDone) {
      const willAllBeDone = targetDraft.sets.every((s, si) =>
        si === timer.setIndex ? true : s.completed
      );
      if (willAllBeDone) {
        scheduleAutoFold(timer.exerciseId);
      }
    }

    if (autoCompleted) {
      playTimerDoneChime();
      if (voiceEnabled) {
        const spokenUnit = timer.unit === 'min' ? `${loggedValue} minutes` : `${loggedValue} seconds`;
        speakTimerCue(
          isSideTracked ? `Set ${timer.setIndex + 1} complete!` : `${spokenUnit}. Done!`
        );
      }
    } else {
      playTimerMilestoneChime();
      if (voiceEnabled) {
        const spokenUnit = timer.unit === 'min' ? `${loggedValue} minutes` : `${loggedValue} seconds`;
        speakTimerCue(isSideTracked ? `Set ${timer.setIndex + 1} complete` : `Logged ${spokenUnit}`);
      }
    }

    // Check Arena Rank-Up if this was a ranked timed exercise (Farmer's Carries, holds, stretches)
    if (ex && targetSet && setFullyDone && ex.scoringType !== 'completion') {
      const scoredWeight = updatedSetPreview ? updatedSetPreview.weight : targetSet.weight;
      const scoredReps = updatedSetPreview ? updatedSetPreview.reps : loggedValue;
      const e1rm = computeSetE1RMLbs(
        ex,
        scoredWeight,
        scoredReps,
        profile.bodyweightLbs,
        targetSet.speedMph,
        targetSet.distanceFt
      );
      const newCR = computeExerciseCR(ex, e1rm, profile);
      const prevBestCR = bests[ex.id]?.cr ?? 0;
      const prevRank = getRankForCR(prevBestCR);
      const newRank = getRankForCR(newCR);
      if (newRank.tierIndex > prevRank.tierIndex) {
        playLiftRankUpChime();
        setLiftRankToast({ exerciseName: ex.shortName, rankId: newRank.id, cr: newCR });
      }
    }
  };

  // Drive hands-free audio cues (3-2-1 prep, GO, 5-4-3-2-1 finish, 30s/45s/60s carry milestones, auto-complete)
  useEffect(() => {
    if (!activeSetTimer || !setTimerState || setTimerState.isPaused) return;

    if (setTimerState.inPrep) {
      const key = `prep-${setTimerState.prepRem}`;
      if (lastCueKeyRef.current !== key) {
        lastCueKeyRef.current = key;
        playTimerPip(false);
        if (voiceEnabled) speakTimerCue(String(setTimerState.prepRem));
      }
      return;
    }

    // Transition out of prep -> GO!
    if (activeSetTimer.prepSec > 0 && lastCueKeyRef.current.startsWith('prep-')) {
      lastCueKeyRef.current = 'go';
      playTimerGoTone();
      if (voiceEnabled) speakTimerCue('Go!');
      return;
    }

    if (activeSetTimer.mode === 'countdown') {
      // Countdown completed -> auto-log & celebrate!
      if (setTimerState.workRemSec <= 0) {
        const doneKey = 'done';
        if (lastCueKeyRef.current !== doneKey) {
          lastCueKeyRef.current = doneKey;
          completeTimedSet(activeSetTimer, activeSetTimer.targetSec, true);
        }
        return;
      }

      // Halfway callout for longer timers (>= 60s, e.g., 15m cardio)
      if (
        activeSetTimer.targetSec >= 60 &&
        setTimerState.workRemSec === Math.floor(activeSetTimer.targetSec / 2)
      ) {
        const halfKey = 'halfway';
        if (lastCueKeyRef.current !== halfKey) {
          lastCueKeyRef.current = halfKey;
          playTimerMilestoneChime();
          if (voiceEnabled) speakTimerCue('Halfway');
        }
      }

      // Final 5-4-3-2-1 countdown pips & voice!
      if (setTimerState.workRemSec <= 5 && setTimerState.workRemSec >= 1) {
        const cdKey = `cd-${setTimerState.workRemSec}`;
        if (lastCueKeyRef.current !== cdKey) {
          lastCueKeyRef.current = cdKey;
          playTimerPip(true);
          if (voiceEnabled) speakTimerCue(String(setTimerState.workRemSec));
        }
      }
    } else {
      // Stopwatch mode (Farmer's Carries): call out target (30s) and every 15s milestone after (45s, 60s, 75s...)
      const el = setTimerState.workElapsedSec;
      const isMilestone =
        el > 0 &&
        (el === activeSetTimer.targetSec || (el >= 30 && el % 15 === 0));
      if (isMilestone) {
        const msKey = `ms-${el}`;
        if (lastCueKeyRef.current !== msKey) {
          lastCueKeyRef.current = msKey;
          playTimerMilestoneChime();
          if (voiceEnabled) speakTimerCue(`${el} seconds`);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSetTimer, setTimerState, voiceEnabled]);

  const togglePauseSetTimer = () => {
    const now = Date.now();
    setNowMs(now);
    setActiveSetTimer((prev) => {
      if (!prev) return null;
      if (prev.pausedAtMs !== null) {
        return {
          ...prev,
          pausedAccumMs: prev.pausedAccumMs + (now - prev.pausedAtMs),
          pausedAtMs: null,
        };
      }
      return { ...prev, pausedAtMs: now };
    });
  };

  const toggleSetTimerMode = () => {
    setActiveSetTimer((prev) =>
      prev ? { ...prev, mode: prev.mode === 'countdown' ? 'stopwatch' : 'countdown' } : null
    );
  };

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

  const blockMuscleExercises = useMemo(() => {
    return draftExercises
      .map((d) => EXERCISE_MAP[d.exerciseId])
      .filter((ex): ex is Exercise => Boolean(ex))
      .map((ex) => ({ id: ex.id, shortName: ex.shortName }));
  }, [draftExercises]);

  const fullSessionMuscleExercises = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; shortName: string }> = [];
    for (const bk of ['mobility', strengthDay, 'cardio'] as BlockDraftKey[]) {
      for (const d of workoutDraft.blocks[bk]) {
        if (seen.has(d.exerciseId)) continue;
        const ex = EXERCISE_MAP[d.exerciseId];
        if (ex) {
          seen.add(ex.id);
          list.push({ id: ex.id, shortName: ex.shortName });
        }
      }
    }
    return list;
  }, [workoutDraft.blocks, strengthDay]);

  const activeBlockShortLabel =
    routineKey === 'mobility'
      ? 'Mobility'
      : routineKey === 'dayA'
        ? 'Day A'
        : routineKey === 'dayB'
          ? 'Day B'
          : 'Cardio';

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
        const oldFirstWeight = item.sets[0]?.weight;
        const oldFirstSpeed = item.sets[0]?.speedMph;
        const shouldCascadeWeight = setIndex === 0 && patch.weight !== undefined;
        const shouldCascadeSpeed = setIndex === 0 && patch.speedMph !== undefined;
        return {
          ...item,
          sets: item.sets.map((s, si) => {
            if (si === setIndex) return { ...s, ...patch };
            // Smart Set-1 Cascade: copy weight & treadmill speed down to untouched unchecked sets
            if (si > 0 && !s.completed) {
              const nextWeight =
                shouldCascadeWeight && s.weight === oldFirstWeight ? patch.weight! : s.weight;
              const nextSpeed =
                shouldCascadeSpeed && s.speedMph === oldFirstSpeed ? patch.speedMph : s.speedMph;
              if (nextWeight !== s.weight || nextSpeed !== s.speedMph) {
                return { ...s, weight: nextWeight, speedMph: nextSpeed };
              }
            }
            return s;
          }),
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
      const targetDraft = draftExercises[exIndex];
      // Auto-collapse card cleanly after 550ms once all sets of this exercise are checked off
      if (targetDraft) {
        const willAllBeDone = targetDraft.sets.every((s, si) =>
          si === setIndex ? true : s.completed
        );
        if (willAllBeDone) {
          scheduleAutoFold(targetDraft.exerciseId);
        }
      }

      // Check if this completed set just promoted this exercise to a new WoW rank!
      const ex = targetDraft ? EXERCISE_MAP[targetDraft.exerciseId] : undefined;
      const targetSet = targetDraft?.sets[setIndex];
      if (ex && targetSet && ex.scoringType !== 'completion') {
        const w = patch.weight ?? targetSet.weight;
        const r = patch.reps ?? targetSet.reps;
        const spd = patch.speedMph ?? targetSet.speedMph;
        const ft = patch.distanceFt ?? targetSet.distanceFt;
        const e1rm = computeSetE1RMLbs(ex, w, r, profile.bodyweightLbs, spd, ft);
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

  const updateSideSet = (
    exIndex: number,
    setIndex: number,
    side: 'left' | 'right',
    patch: { weight?: number; reps?: number; done?: boolean },
    ex: Exercise
  ) => {
    const now = Date.now();
    const targetDraft = draftExercises[exIndex];
    const targetSet = targetDraft?.sets[setIndex];
    if (!targetDraft || !targetSet) return;

    const wasCompleted = targetSet.completed;
    const updatedTarget = applySidePatch(targetSet, side, patch);
    const justCompletedSet = !wasCompleted && updatedTarget.completed;

    const effectiveRest = getEffectiveRestSec(ex);
    if (patch.done !== undefined) {
      setNowMs(now);
      if (justCompletedSet && effectiveRest > 0) {
        unlockAudio();
      }
      if (pendingSwitchTimer?.exerciseId === ex.id && pendingSwitchTimer.setIndex === setIndex) {
        setPendingSwitchTimer(null);
      }
    }

    setWorkoutDraft((prev) => {
      const list = prev.blocks[prev.activeBlock];
      const nextBlockList = list.map((item, ei) => {
        if (ei !== exIndex) return item;
        const oldFirstWeight = item.sets[0] ? getSideValues(item.sets[0]).leftWeight : undefined;
        const shouldCascadeWeight =
          setIndex === 0 && side === 'left' && patch.weight !== undefined;

        return {
          ...item,
          sets: item.sets.map((s, si) => {
            if (si === setIndex) return applySidePatch(s, side, patch);
            if (si > 0 && shouldCascadeWeight) {
              const sv = getSideValues(s);
              if (!sv.leftDone && !sv.rightDone && sv.leftWeight === oldFirstWeight && sv.rightWeight === oldFirstWeight) {
                return {
                  ...s,
                  weight: patch.weight!,
                  leftWeight: patch.weight!,
                  rightWeight: patch.weight!,
                };
              }
            }
            return s;
          }),
        };
      });

      const startClock = patch.done === true && prev.clockStartedAtMs === null;
      const nextRestEnd =
        justCompletedSet && effectiveRest > 0 ? now + effectiveRest * 1000 : prev.restEndsAtMs;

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

    if (justCompletedSet) {
      const willAllBeDone = targetDraft.sets.every((s, si) =>
        si === setIndex ? true : s.completed
      );
      if (willAllBeDone) {
        scheduleAutoFold(targetDraft.exerciseId);
      }

      if (ex.scoringType !== 'completion') {
        const e1rm = computeSetE1RMLbs(
          ex,
          updatedTarget.weight,
          updatedTarget.reps,
          profile.bodyweightLbs,
          updatedTarget.speedMph
        );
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

  const moveExercise = (exIndex: number, dir: -1 | 1) => {
    const targetIdx = exIndex + dir;
    updateCurrentBlockExercises((prev) => {
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(exIndex, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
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
              ...(last?.leftWeight !== undefined ? { leftWeight: last.leftWeight } : {}),
              ...(last?.rightWeight !== undefined ? { rightWeight: last.rightWeight } : {}),
              ...(last?.leftReps !== undefined ? { leftReps: last.leftReps } : {}),
              ...(last?.rightReps !== undefined ? { rightReps: last.rightReps } : {}),
              ...(last?.speedMph !== undefined ? { speedMph: last.speedMph } : {}),
              ...(last?.distanceFt !== undefined ? { distanceFt: last.distanceFt } : {}),
              leftDone: false,
              rightDone: false,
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

  const openAddLiftForCurrentBlock = () => {
    setAddLiftFilters(getDefaultFiltersForBlock(routineKey));
    setAddLiftQuery('');
    setShowAddLift(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleCustomExercise = (exerciseId: string) => {
    const ex = EXERCISE_MAP[exerciseId];
    if (!ex) return;
    const existing = draftExercises.find((d) => d.exerciseId === exerciseId);
    if (existing) {
      // Allow easy toggle-off while picking exercises, unless sets are already checked off
      if (!existing.sets.some((s) => s.completed)) {
        updateCurrentBlockExercises((prev) => prev.filter((d) => d.exerciseId !== exerciseId));
      }
      return;
    }

    const profileSessions = sessions.filter((s) => s.profileId === profile.id);
    const lastLogged = profileSessions
      .flatMap((s) => s.exercises)
      .find((le) => le.exerciseId === exerciseId);

    const defaultRepNum = parseFloat(ex.defaultReps) || 10;
    const initWeight = getStarterWeightForProfile(ex, profile);
    const defaultSpeed =
      ex.scoringType === 'treadmill_incline'
        ? ex.id === 'backward-incline-walk'
          ? 2.5
          : 3.5
        : undefined;
    updateCurrentBlockExercises((prev) => [
      ...prev,
      {
        exerciseId,
        sets: Array.from({ length: ex.defaultSets }, (_, idx) => {
          const prevSet = lastLogged?.sets[idx] ?? lastLogged?.sets[0];
          return {
            id: makeUid(),
            weight: prevSet ? prevSet.weight : initWeight,
            reps: prevSet ? prevSet.reps : defaultRepNum,
            ...(defaultSpeed !== undefined ? { speedMph: prevSet?.speedMph ?? defaultSpeed } : {}),
            ...(prevSet?.distanceFt !== undefined ? { distanceFt: prevSet.distanceFt } : {}),
            completed: false,
          };
        }),
      },
    ]);
  };

  const clearPreviewHold = () => {
    if (previewHoldTimerRef.current !== null) {
      window.clearTimeout(previewHoldTimerRef.current);
      previewHoldTimerRef.current = null;
    }
    previewPointerRef.current = null;
  };

  const handleAddTilePointerDown = (e: React.PointerEvent<HTMLButtonElement>, ex: Exercise) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearPreviewHold();
    previewPointerRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
    };
    previewHoldTimerRef.current = window.setTimeout(() => {
      previewHoldTimerRef.current = null;
      previewPointerRef.current = null;
      suppressAddTileClickRef.current = true;
      previewAwaitingReleaseRef.current = true;
      window.setTimeout(() => {
        suppressAddTileClickRef.current = false;
      }, 450);
      setPreviewExercise(ex);
      if ('vibrate' in navigator) {
        try {
          navigator.vibrate(18);
        } catch {
          // ignore
        }
      }
    }, 360);
  };

  const handleAddTilePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const meta = previewPointerRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;
    if (Math.hypot(e.clientX - meta.startX, e.clientY - meta.startY) > 10) {
      clearPreviewHold();
    }
  };

  const handleAddTileClick = (exerciseId: string, hasCompleted: boolean) => {
    if (suppressAddTileClickRef.current) {
      suppressAddTileClickRef.current = false;
      return;
    }
    if (hasCompleted) return;
    toggleCustomExercise(exerciseId);
  };

  const removeExercise = (exIndex: number) => {
    const removedId = draftExercises[exIndex]?.exerciseId;
    setWorkoutDraft((prev) => {
      const nextCollapsed = { ...(prev.collapsedIds ?? {}) };
      if (removedId) delete nextCollapsed[removedId];
      const next: PersistedWorkoutDraft = {
        ...prev,
        blocks: {
          ...prev.blocks,
          [prev.activeBlock]: prev.blocks[prev.activeBlock].filter((_, i) => i !== exIndex),
        },
        collapsedIds: nextCollapsed,
        updatedAtMs: Date.now(),
      };
      draftRef.current = next;
      saveWorkoutDraft(next);
      return next;
    });
  };

  const swapExerciseVariation = (exIndex: number, targetId: string) => {
    const targetEx = EXERCISE_MAP[targetId];
    if (!targetEx) return;
    const profileSessions = sessions.filter((s) => s.profileId === profile.id);
    const lastLogged = profileSessions
      .flatMap((s) => s.exercises)
      .find((le) => le.exerciseId === targetId);
    const defaultRepNum = parseFloat(targetEx.defaultReps) || 10;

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
          const e1rm = computeSetE1RMLbs(
            ex,
            s.weight,
            s.reps,
            profile.bodyweightLbs,
            s.speedMph,
            s.distanceFt
          );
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
    if (workoutDraft.loadedProfileName) {
      routineLabel = workoutDraft.loadedProfileName;
    } else if (activeBlocksUsed > 1) {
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
    setWorkoutDraft(createFreshDraft(profile, nextDay));
  };

  const handleDiscardDraft = () => {
    if (
      allCompletedSetsCount > 0 &&
      !window.confirm(`Clear all ${allCompletedSetsCount} logged draft sets for ${profile.name}?`)
    ) {
      return;
    }
    clearWorkoutDraft(profile.id);
    setWorkoutDraft(createFreshDraft(profile, recommendedStrengthDay));
    setStatusError('');
  };

  // Dynamic 60-minute phase indicator matching the athlete's custom blockOrder
  const PHASE_MINUTES: Record<BlockPhase, number> = {
    mobility: 10,
    strength: 35,
    cardio: 15,
  };
  const phase0Min = PHASE_MINUTES[blockOrder[0]];
  const phase1Min = PHASE_MINUTES[blockOrder[1]];
  const tick1Pct = (phase0Min / 60) * 100;
  const tick2Pct = ((phase0Min + phase1Min) / 60) * 100;

  const sessionMinutes = sessionSec / 60;
  const clockBlockIndex: 1 | 2 | 3 =
    sessionMinutes < phase0Min ? 1 : sessionMinutes < phase0Min + phase1Min ? 2 : 3;
  const activePhase: BlockPhase =
    routineKey === 'mobility' ? 'mobility' : routineKey === 'cardio' ? 'cardio' : 'strength';
  const activeStepPos = blockOrder.indexOf(activePhase); // 0, 1, or 2
  const activeBlockIndex: 1 | 2 | 3 = (activeStepPos + 1) as 1 | 2 | 3;
  const isClockLive = sessionRunning || sessionSec > 0;

  const setActiveBlock = (next: BlockDraftKey) => {
    setWorkoutDraft((prev) => ({
      ...prev,
      activeBlock: next,
      strengthDay: next === 'dayA' || next === 'dayB' ? next : prev.strengthDay,
      updatedAtMs: Date.now(),
    }));
    setAddLiftFilters(getDefaultFiltersForBlock(next));
    setAddLiftQuery('');
  };

  const selectStrengthDay = (day: 'dayA' | 'dayB') => {
    setActiveBlock(day);
  };

  const jumpToPhase = (phase: BlockPhase) => {
    if (phase === 'mobility') setActiveBlock('mobility');
    else if (phase === 'cardio') setActiveBlock('cardio');
    else setActiveBlock(strengthDay);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const dragListenersCleanupRef = useRef<(() => void) | null>(null);

  const clearBlockDrag = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (dragListenersCleanupRef.current) {
      dragListenersCleanupRef.current();
      dragListenersCleanupRef.current = null;
    }
    const meta = dragMetaRef.current;
    if (meta && stepperRef.current?.hasPointerCapture?.(meta.pointerId)) {
      try {
        stepperRef.current.releasePointerCapture(meta.pointerId);
      } catch {
        // ignore release error
      }
    }
    dragMetaRef.current = null;
    setDraggingPhase(null);
    setDragOffsetX(0);
    if (suppressNextClickRef.current) {
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);
    }
  };

  useEffect(() => {
    return () => {
      if (dragListenersCleanupRef.current) {
        dragListenersCleanupRef.current();
        dragListenersCleanupRef.current = null;
      }
    };
  }, []);

  const updateDragPosition = (clientX: number, clientY: number) => {
    const meta = dragMetaRef.current;
    if (!meta) return;

    if (!meta.active) {
      // Cancel press-and-hold if finger moves noticeably before hold triggers (user is scrolling)
      const dist = Math.hypot(clientX - meta.startX, clientY - meta.startY);
      if (dist > 14) {
        clearBlockDrag();
      }
      return;
    }

    const stepperEl = stepperRef.current;
    if (!stepperEl) return;

    const rect = stepperEl.getBoundingClientRect();
    const slotW = Math.max(1, rect.width / 3);
    const relX = clientX - rect.left;
    const curOrder = blockOrderRef.current;
    const curIdx = curOrder.indexOf(meta.phase);

    if (curIdx !== -1) {
      // 12px hysteresis deadband prevents boundary jitter / flip-flopping on mobile touchscreens
      const deadband = 12;
      let targetIdx = curIdx;
      if (curIdx > 0 && relX < curIdx * slotW - deadband) {
        targetIdx = Math.max(0, Math.floor(relX / slotW));
      } else if (curIdx < 2 && relX > (curIdx + 1) * slotW + deadband) {
        targetIdx = Math.min(2, Math.floor(relX / slotW));
      }

      if (targetIdx !== curIdx) {
        const nextOrder = [...curOrder];
        const [moved] = nextOrder.splice(curIdx, 1);
        nextOrder.splice(targetIdx, 0, moved);
        // Sync ref immediately so rapid touch frames never read stale order
        blockOrderRef.current = nextOrder;
        onSetBlockOrder(nextOrder);
        meta.originCenterX = rect.left + (targetIdx + 0.5) * slotW;
        if ('vibrate' in navigator) {
          try {
            navigator.vibrate(12);
          } catch {
            // ignore
          }
        }
      }
    }

    const offset = Math.max(-44, Math.min(44, clientX - meta.originCenterX));
    setDragOffsetX(offset);
  };

  const handleBlockPointerDown = (
    phase: BlockPhase,
    slotIndex: number,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    clearBlockDrag();
    suppressNextClickRef.current = false;

    const stepperEl = stepperRef.current;
    const rect = stepperEl?.getBoundingClientRect();
    const originCenterX = rect
      ? rect.left + (slotIndex + 0.5) * (rect.width / 3)
      : e.clientX;

    const pid = e.pointerId;
    dragMetaRef.current = {
      pointerId: pid,
      phase,
      startX: e.clientX,
      startY: e.clientY,
      originCenterX,
      active: false,
    };

    // Track drag globally on window so finger drift outside the 46px bar never drops events or gets stuck
    const onWinPointerMove = (ev: PointerEvent) => {
      const m = dragMetaRef.current;
      if (!m || m.pointerId !== ev.pointerId) return;
      if (m.active && ev.cancelable) ev.preventDefault();
      updateDragPosition(ev.clientX, ev.clientY);
    };
    const onWinTouchMove = (ev: TouchEvent) => {
      const m = dragMetaRef.current;
      if (!m || !m.active) return;
      if (ev.cancelable) ev.preventDefault();
      const t = ev.touches[0];
      if (t) updateDragPosition(t.clientX, t.clientY);
    };
    const onWinEnd = (ev: PointerEvent) => {
      const m = dragMetaRef.current;
      if (!m || m.pointerId !== ev.pointerId) return;
      clearBlockDrag();
    };
    const onWinTouchEnd = () => {
      if (dragMetaRef.current) clearBlockDrag();
    };
    const onWinBlur = () => {
      if (dragMetaRef.current) clearBlockDrag();
    };

    window.addEventListener('pointermove', onWinPointerMove, { passive: false });
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);
    window.addEventListener('touchmove', onWinTouchMove, { passive: false });
    window.addEventListener('touchend', onWinTouchEnd);
    window.addEventListener('touchcancel', onWinTouchEnd);
    window.addEventListener('blur', onWinBlur);

    dragListenersCleanupRef.current = () => {
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
      window.removeEventListener('touchmove', onWinTouchMove);
      window.removeEventListener('touchend', onWinTouchEnd);
      window.removeEventListener('touchcancel', onWinTouchEnd);
      window.removeEventListener('blur', onWinBlur);
    };

    holdTimerRef.current = window.setTimeout(() => {
      const current = dragMetaRef.current;
      if (!current || current.pointerId !== pid) return;
      current.active = true;
      suppressNextClickRef.current = true;
      setDraggingPhase(current.phase);
      setDragOffsetX(0);
      if ('vibrate' in navigator) {
        try {
          navigator.vibrate(25);
        } catch {
          // ignore
        }
      }
    }, 240);
  };

  const handleBlockClick = (phase: BlockPhase) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (phase === 'mobility') setActiveBlock('mobility');
    else if (phase === 'cardio') setActiveBlock('cardio');
    else setActiveBlock(strengthDay);
  };

  const nextPhaseInOrder: BlockPhase | null =
    activeStepPos >= 0 && activeStepPos < 2 ? blockOrder[activeStepPos + 1] : null;

  const getWeightStepLbs = (ex: Exercise): number => {
    const isMicroDb = ex.id === 'forearm-armor' || ex.id === 'reverse-wrist-curl';
    if (isMicroDb) {
      return profile.unit === 'kg' ? displayToLbs(0.5, 'kg') : 1;
    }
    if (ex.id === 'pallof-press') {
      return profile.unit === 'kg' ? displayToLbs(1, 'kg') : 2.5;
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
            <span className="clock-next-tag">
              {isClockLive
                ? `Block ${clockBlockIndex}`
                : draftExercises.length === 0
                  ? '0 lifts'
                  : `${draftExercises.filter((d) => d.sets.length > 0 && d.sets.every((s) => s.completed)).length}/${draftExercises.length} lifts`}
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

        {/* 3-phase proportional bar dynamically scaled to custom blockOrder */}
        <div className="session-phase-bar" aria-hidden="true">
          <div
            className="session-phase-fill"
            style={{ width: `${Math.min(100, (sessionSec / 3600) * 100)}%` }}
          />
          <span className="phase-tick" style={{ left: `${tick1Pct.toFixed(1)}%` }} />
          <span className="phase-tick" style={{ left: `${tick2Pct.toFixed(1)}%` }} />
        </div>

        {/* Clickable & Press-and-Hold Draggable 3-Block Flow */}
        <div
          ref={stepperRef}
          className={`block-stepper ${draggingPhase ? 'is-dragging' : ''}`}
          role="tablist"
          aria-label="Select or hold and drag to reorder workout blocks"
        >
          {blockOrder.map((phase, idx) => {
            const stepNum = (idx + 1) as 1 | 2 | 3;
            const themeClass =
              phase === 'mobility' ? 'block-1' : phase === 'strength' ? 'block-2' : 'block-3';
            const isSelected = activePhase === phase;
            const isClockHere = isClockLive && clockBlockIndex === stepNum;
            const doneCountForPhase =
              phase === 'mobility'
                ? blockDoneCounts.mobility
                : phase === 'cardio'
                  ? blockDoneCounts.cardio
                  : strengthDoneCount;
            const queuedCountForPhase =
              phase === 'mobility'
                ? workoutDraft.blocks.mobility.length
                : phase === 'cardio'
                  ? workoutDraft.blocks.cardio.length
                  : workoutDraft.blocks[strengthDay].length;
            const titleText =
              phase === 'mobility' ? 'Mobility' : phase === 'cardio' ? 'Cardio' : 'Strength';
            const subText =
              doneCountForPhase > 0
                ? `✓ ${doneCountForPhase} saved`
                : queuedCountForPhase > 0
                  ? phase === 'mobility'
                    ? `${queuedCountForPhase} ${queuedCountForPhase === 1 ? 'stretch' : 'stretches'}`
                    : phase === 'cardio'
                      ? `${queuedCountForPhase} cardio`
                      : `${queuedCountForPhase} ${queuedCountForPhase === 1 ? 'lift' : 'lifts'} · ${
                          strengthDay === 'dayA' ? 'Day A' : 'Day B'
                        }`
                  : phase === 'mobility'
                    ? '10m · Stretch'
                    : phase === 'cardio'
                      ? '15m · Cardio'
                      : `35m · ${strengthDay === 'dayA' ? 'Day A' : 'Day B'}`;
            const isBeingDragged = draggingPhase === phase;

            return (
              <button
                key={phase}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`block-pill ${themeClass} ${isSelected ? 'is-active' : ''} ${
                  isClockHere ? 'is-clock-now' : ''
                } ${doneCountForPhase > 0 ? 'has-banked' : ''} ${
                  isBeingDragged ? 'is-dragging' : ''
                }`}
                style={
                  isBeingDragged
                    ? { transform: `translate3d(${dragOffsetX}px, -2px, 0) scale(1.04)` }
                    : undefined
                }
                onPointerDown={(e) => handleBlockPointerDown(phase, idx, e)}
                onContextMenu={(e) => e.preventDefault()}
                onClick={() => handleBlockClick(phase)}
              >
                <span className="block-pill-top">
                  <span className="block-num">{stepNum}</span>
                  <span className="block-title">{titleText}</span>
                </span>
                <span className="block-sub">{subText}</span>
              </button>
            );
          })}
        </div>
        {draggingPhase && (
          <p className="block-reorder-hint is-active">
            Slide left or right to place · Release to save order
          </p>
        )}
      </section>

      {/* Hands-Free Active Set Timer Dock (Stretches 30s, Farmer's Carries Stopwatch, Cardio 15m) */}
      {activeSetTimer && setTimerState && (
        <div
          className={`set-timer-dock ${setTimerState.inPrep ? 'is-prep' : ''} ${
            !setTimerState.inPrep &&
            activeSetTimer.mode === 'countdown' &&
            setTimerState.workRemSec <= 5
              ? 'is-final-5'
              : ''
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="set-timer-top">
            <div className="set-timer-title-wrap">
              <span className="set-timer-phase">
                {setTimerState.inPrep
                  ? 'GET READY'
                  : activeSetTimer.mode === 'stopwatch'
                    ? activeSetTimer.exerciseId === 'farmers-carry'
                      ? 'CARRY'
                      : activeSetTimer.exerciseId === 'sled-push' ||
                          activeSetTimer.exerciseId === 'sled-pull'
                        ? 'SLED'
                        : 'STOPWATCH'
                    : 'HOLD'}
              </span>
              <strong className="set-timer-name">
                {activeSetTimer.exerciseName} · Set {activeSetTimer.setIndex + 1}
                {activeSetTimer.side
                  ? ` · ${activeSetTimer.side === 'left' ? 'Left' : 'Right'}`
                  : ''}
              </strong>
            </div>
            <button
              type="button"
              className="btn-mini set-timer-cancel"
              aria-label="Cancel timer"
              onClick={() => setActiveSetTimer(null)}
            >
              ✕
            </button>
          </div>

          <div className="set-timer-mid">
            <div>
              <div className="set-timer-readout">
                {setTimerState.inPrep
                  ? `00:0${setTimerState.prepRem}`
                  : activeSetTimer.mode === 'countdown'
                    ? formatClock(setTimerState.workRemSec)
                    : formatClock(setTimerState.workElapsedSec)}
              </div>
              <div className="set-timer-sub">
                {setTimerState.inPrep
                  ? 'Get into position...'
                  : activeSetTimer.mode === 'countdown'
                    ? `Target ${formatClock(activeSetTimer.targetSec)} · Auto-logs at 0:00`
                    : `Target ${formatClock(activeSetTimer.targetSec)}+ · 30s / 45s / 60s cues`}
              </div>
            </div>
            <div className="set-timer-toggles">
              <button
                type="button"
                className={`btn-mini ${voiceEnabled ? 'is-on' : ''}`}
                onClick={toggleVoice}
                aria-label="Toggle spoken voice cues"
              >
                {voiceEnabled ? 'Voice: On' : 'Beeps'}
              </button>
              <button
                type="button"
                className="btn-mini"
                onClick={toggleSetTimerMode}
                title="Switch between Countdown and Count-Up Stopwatch"
              >
                {activeSetTimer.mode === 'countdown' ? 'Countdown' : 'Stopwatch'}
              </button>
            </div>
          </div>

          <div className="set-timer-bar" aria-hidden="true">
            <div
              className="set-timer-bar-fill"
              style={{ width: `${setTimerState.inPrep ? 0 : setTimerState.progressPct}%` }}
            />
          </div>

          <div className="set-timer-actions">
            <button type="button" className="btn-secondary" onClick={togglePauseSetTimer}>
              {setTimerState.isPaused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              className="btn-primary set-timer-log-btn"
              onClick={() =>
                completeTimedSet(
                  activeSetTimer,
                  Math.max(
                    1,
                    activeSetTimer.mode === 'stopwatch'
                      ? setTimerState.workElapsedSec
                      : Math.max(1, setTimerState.workElapsedSec || activeSetTimer.targetSec)
                  ),
                  false
                )
              }
            >
              {setTimerState.inPrep
                ? 'Log Target Now'
                : activeSetTimer.unit === 'min'
                  ? `Stop & Log ${
                      EXERCISE_MAP[activeSetTimer.exerciseId]?.scoringType === 'machine_level_time'
                        ? Math.max(0.5, Math.round((setTimerState.workElapsedSec / 60) * 2) / 2)
                        : Math.max(1, Math.round(setTimerState.workElapsedSec / 60))
                    }m`
                  : `Stop & Log ${Math.max(1, setTimerState.workElapsedSec)}s`}
            </button>
          </div>
        </div>
      )}

      {/* Switch-Sides Thumb-Zone Prompt (appears after finishing Left or Right on timed holds) */}
      {!activeSetTimer && pendingSwitchTimer && (
        <div className="set-timer-dock is-switch-side" role="status" aria-live="polite">
          <div className="set-timer-top">
            <div className="set-timer-title-wrap">
              <span className="set-timer-phase">SWITCH SIDES</span>
              <strong className="set-timer-name">
                {pendingSwitchTimer.exerciseName} · Set {pendingSwitchTimer.setIndex + 1}
              </strong>
            </div>
            <button
              type="button"
              className="btn-mini set-timer-cancel"
              aria-label="Dismiss switch-side prompt"
              onClick={() => setPendingSwitchTimer(null)}
            >
              ✕
            </button>
          </div>
          <div className="switch-side-dock-body">
            <p className="switch-side-dock-hint">
              {pendingSwitchTimer.nextSide === 'right'
                ? 'Left side logged! Get into position on your Right side to complete this set.'
                : 'Right side logged! Get into position on your Left side to complete this set.'}
            </p>
            <button
              type="button"
              className="btn-primary switch-side-start-btn"
              onClick={launchPendingSwitchSide}
            >
              ▶ Start {pendingSwitchTimer.nextSide === 'right' ? 'Right' : 'Left'} Side (
              {pendingSwitchTimer.unit === 'min'
                ? `${Math.max(1, Math.round(pendingSwitchTimer.targetSec / 60))}m`
                : `${pendingSwitchTimer.targetSec}s`}
              )
            </button>
          </div>
        </div>
      )}

      {/* Floating Thumb-Zone Rest Timer Dock (stays visible while scrolling down exercises) */}
      {!activeSetTimer && !pendingSwitchTimer && (hasActiveRest || restRemaining > 0) && (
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

      {/* Strength Day A/B Selector (hidden while picking exercises to reduce clutter) + On-Demand Add Lift Drawer */}
      {(activePhase === 'strength' || showAddLift) && (
        <section className="routine-bar">
          {activePhase === 'strength' && !showAddLift && (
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

          {activePhase === 'strength' &&
            !showAddLift &&
            (workoutDraft.loadedProfileName ||
              workoutDraft.strengthRestSecOverride !== undefined) && (
              <div className="active-plan-strip">
                {workoutDraft.loadedProfileName && (
                  <span className="active-plan-name">{workoutDraft.loadedProfileName}</span>
                )}
                {workoutDraft.strengthRestSecOverride !== undefined && (
                  <button
                    type="button"
                    className="active-rest-chip"
                    onClick={clearRestOverride}
                    title="Reset strength rest timer back to default 2:15"
                  >
                    Rest {formatClock(workoutDraft.strengthRestSecOverride)} ✕
                  </button>
                )}
              </div>
            )}

          {showAddLift && (
          <div className="add-lift-drawer">
            <div className="add-lift-header">
              <div className="add-lift-header-copy">
                <span>
                  {draftExercises.length === 0
                    ? 'Tap to add exercises'
                    : `Selected (${draftExercises.length}) · tap to toggle`}
                </span>
                <small className="add-lift-hold-hint">Hold any option to preview form</small>
              </div>
              <button
                type="button"
                className={draftExercises.length > 0 ? 'btn-primary add-lift-done-btn' : 'btn-ghost'}
                onClick={() => {
                  setShowAddLift(false);
                  setAddLiftQuery('');
                }}
              >
                {draftExercises.length > 0 ? `Done (${draftExercises.length})` : 'Close'}
              </button>
            </div>

            <input
              type="search"
              className="text-input add-lift-search"
              placeholder={`Search ${EXERCISES.length} exercises or muscles...`}
              aria-label="Search exercises to add"
              value={addLiftQuery}
              onChange={(e) => setAddLiftQuery(e.target.value)}
            />

            <div className="add-lift-filters" role="group" aria-label="Filter lifts by category (multi-select)">
              <button
                type="button"
                aria-pressed={addLiftFilters.length === 0}
                className={`cat-chip ${addLiftFilters.length === 0 ? 'is-active' : ''}`}
                onClick={() => setAddLiftFilters([])}
              >
                All
              </button>
              {ADD_LIFT_FILTER_ORDER.map((cat) => {
                const isSelected = addLiftFilters.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    className={`cat-chip cat-${cat} ${isSelected ? 'is-active' : ''}`}
                    onClick={() => toggleCategoryFilter(cat)}
                  >
                    <span className="cat-pip" aria-hidden="true" />
                    <span>{ADD_LIFT_FILTER_LABELS[cat]}</span>
                  </button>
                );
              })}
            </div>

            <div className="add-lift-diff-filters" role="group" aria-label="Filter lifts by difficulty (multi-select)">
              <button
                type="button"
                aria-pressed={addLiftDiffFilters.length === 0}
                className={`diff-filter-chip diff-all ${
                  addLiftDiffFilters.length === 0 ? 'is-active' : ''
                }`}
                onClick={() => setAddLiftDiffFilters([])}
              >
                All Levels
              </button>
              {(['beginner', 'intermediate', 'advanced'] as TrainingLevel[]).map((lvl) => {
                const isSelected = addLiftDiffFilters.includes(lvl);
                return (
                  <button
                    key={lvl}
                    type="button"
                    aria-pressed={isSelected}
                    className={`diff-filter-chip diff-${lvl} ${isSelected ? 'is-active' : ''}`}
                    onClick={() => toggleDiffFilter(lvl)}
                  >
                    {TRAINING_LEVEL_META[lvl].label}
                  </button>
                );
              })}
            </div>

            <div className="add-lift-grid">
              {[...EXERCISES]
                .sort(
                  (a, b) =>
                    CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
                )
                .filter((ex) => {
                  if (
                    addLiftFilters.length > 0 &&
                    !addLiftFilters.some((f) => matchesAddLiftFilter(ex, f))
                  ) {
                    return false;
                  }
                  const isIso = isIsometricExercise(ex);
                  const diff = getExerciseDifficulty(ex);
                  if (addLiftDiffFilters.length > 0 && !addLiftDiffFilters.includes(diff)) {
                    return false;
                  }
                  const q = addLiftQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    ex.name.toLowerCase().includes(q) ||
                    ex.shortName.toLowerCase().includes(q) ||
                    ex.targetMuscles.toLowerCase().includes(q) ||
                    diff.includes(q) ||
                    (isIso && ('isometric'.includes(q) || 'tendon'.includes(q)))
                  );
                })
                .map((ex) => {
                  const existingDraft = draftExercises.find((d) => d.exerciseId === ex.id);
                  const alreadyIn = Boolean(existingDraft);
                  const hasCompleted = Boolean(existingDraft?.sets.some((s) => s.completed));
                  const exBest = bests[ex.id];
                  const exRank = exBest ? getRankForCR(exBest.cr) : null;
                  const diff = getExerciseDifficulty(ex);
                  const diffShort = diff === 'beginner' ? 'BEG' : diff === 'intermediate' ? 'INT' : 'ADV';
                  const isIso = isIsometricExercise(ex);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      className={`add-lift-option cat-${ex.category} ${alreadyIn ? 'is-added' : ''} ${
                        hasCompleted ? 'is-logged' : ''
                      } ${exBest ? 'is-ranked' : ''}`}
                      onPointerDown={(e) => handleAddTilePointerDown(e, ex)}
                      onPointerMove={handleAddTilePointerMove}
                      onPointerUp={clearPreviewHold}
                      onPointerCancel={clearPreviewHold}
                      onPointerLeave={clearPreviewHold}
                      onContextMenu={(e) => e.preventDefault()}
                      onClick={() => handleAddTileClick(ex.id, hasCompleted)}
                    >
                      <span className="add-lift-top">
                        <span className="add-lift-name">{ex.shortName}</span>
                        <span className="add-lift-tags">
                          {isIso && (
                            <span className="add-lift-iso-tag" title="Isometric tendon builder">
                              ISO
                            </span>
                          )}
                          <span
                            className={`add-lift-diff diff-${diff}`}
                            title={`${TRAINING_LEVEL_META[diff].label} difficulty`}
                          >
                            {diffShort}
                          </span>
                        </span>
                      </span>
                      <span className="add-lift-foot">
                        <span className="add-lift-cat-row">
                          <span className="cat-pip" aria-hidden="true" />
                          <span className="add-lift-cat-text">
                            {hasCompleted
                              ? '✓ Logged'
                              : alreadyIn
                                ? '✓ Added'
                                : CATEGORY_LABELS[ex.category]}
                          </span>
                        </span>
                        {exRank && exBest ? (
                          <span
                            className="add-lift-rank-badge"
                            style={{
                              color: exRank.accentColor,
                              borderColor: `${exRank.accentColor}55`,
                            }}
                            title={`${exRank.name} (${exBest.cr} CR)`}
                          >
                            <RankCrest rank={exRank} size={16} />
                            <span>{exBest.cr}</span>
                          </span>
                        ) : (
                          <span className="add-lift-rank-new">New</span>
                        )}
                      </span>
                    </button>
                  );
                })}
            </div>

            {draftExercises.length > 0 && (
              <button
                type="button"
                className="btn-primary btn-full add-lift-done-footer"
                onClick={() => {
                  setShowAddLift(false);
                  setAddLiftQuery('');
                }}
              >
                Start Workout ({draftExercises.length}{' '}
                {draftExercises.length === 1 ? 'exercise' : 'exercises'})
              </button>
            )}
          </div>
        )}
        </section>
      )}

      {/* Optional Live Interactive Block Muscle Map (toggled cleanly from ☰ Menu) */}
      {showMuscleMap && (
        <MuscleBodyMap
          exercises={muscleMapScope === 'block' ? blockMuscleExercises : fullSessionMuscleExercises}
          title={
            muscleMapScope === 'block'
              ? `${activeBlockShortLabel} Muscle Map`
              : 'Full Session Muscle Map'
          }
          subtitle="Tap any muscle to inspect exercises."
          collapsible
          defaultOpen
          storageKey="gladiator_lift_muscle_map_open_v1"
          scopeToggle={{
            activeScope: muscleMapScope,
            onChangeScope: setMuscleMapScope,
            blockLabel: activeBlockShortLabel,
            allCount: fullSessionMuscleExercises.length,
          }}
        />
      )}

      {/* Calm Empty-Day Prompt (Default Clean Slate — Build Your Own, Guided Builder, or Pre-Made Profile) */}
      {draftExercises.length === 0 && !showAddLift && (
        <section className="empty-workout-prompt" aria-label="Start your workout">
          <div className="empty-workout-icon" aria-hidden="true">
            +
          </div>
          <h2 className="empty-workout-title">
            {activePhase === 'mobility'
              ? 'Ready to Warm Up?'
              : activePhase === 'cardio'
                ? 'Add Your Cardio'
                : "Build Today's Workout"}
          </h2>
          <p className="empty-workout-sub">
            {activePhase === 'mobility'
              ? 'Pick your stretches, build a custom session, or load a pre-made flow.'
              : activePhase === 'cardio'
                ? 'Pick incline walks, sleds, ropes, or load a pre-made conditioning plan.'
                : 'Pick exercises, answer a quick quiz, or load a pre-made workout profile.'}
          </p>
          <button
            type="button"
            className="btn-primary btn-full empty-workout-cta"
            onClick={openAddLiftForCurrentBlock}
          >
            {activePhase === 'mobility'
              ? '+ Pick Stretches for Today'
              : activePhase === 'cardio'
                ? '+ Pick Cardio for Today'
                : '+ Pick Exercises for Today'}
          </button>

          <button
            type="button"
            className="btn-create-workout-card"
            onClick={() => {
              setShowProfileDropdown(false);
              setShowGeneratorModal(true);
            }}
          >
            <span className="create-workout-kicker">GUIDED QUESTIONNAIRE</span>
            <strong>Let&apos;s Create Your Workout Today</strong>
            <span className="create-workout-sub">
              Set time, focus, sets &amp; rest — auto-built to fit your schedule
            </span>
          </button>

          {activePhase !== 'cardio' && (
            <button
              type="button"
              className="btn-keep-simple-card"
              onClick={loadKeepItSimple}
            >
              <span className="keep-simple-kicker">BEGINNER &amp; BUSY-DAY ESSENTIAL</span>
              <strong>Keep It Simple · The Big 3</strong>
              <span className="keep-simple-sub">
                Dead Hangs · Plank Hold · Wall Sit Iso (10 min)
              </span>
            </button>
          )}

          {/* Scroll-Down Menu of Pre-Made Workout Profiles */}
          <div className="profile-dropdown-wrap">
            <button
              type="button"
              className={`profile-dropdown-trigger ${showProfileDropdown ? 'is-open' : ''}`}
              aria-expanded={showProfileDropdown}
              aria-haspopup="listbox"
              onClick={() => setShowProfileDropdown((prev) => !prev)}
            >
              <span>Load a Pre-Made Workout Profile</span>
              <span className="profile-dropdown-caret" aria-hidden="true">
                {showProfileDropdown ? '▴' : '▾'}
              </span>
            </button>

            {showProfileDropdown && (
              <div
                className="profile-dropdown-menu"
                role="listbox"
                aria-label="Pre-made workout profiles"
              >
                {WORKOUT_PROFILES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="profile-dropdown-item"
                    onClick={() => applyWorkoutProfile(tpl)}
                  >
                    <div className="profile-dropdown-item-top">
                      <strong>{tpl.name}</strong>
                      <span className="profile-dropdown-meta">
                        {tpl.badge} · ~{tpl.estMinutes}m
                      </span>
                    </div>
                    <span className="profile-dropdown-tagline">{tpl.tagline}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Exercise Cards */}
      {draftExercises.length > 0 && (
      <section className="exercise-list" aria-label="Active workout exercises">
        {draftExercises.map((draft, exIdx) => {
          const ex = EXERCISE_MAP[draft.exerciseId];
          if (!ex) return null;
          const prevBest = bests[ex.id];
          const isCompletionOnly = ex.scoringType === 'completion';
          const hideWeightCol =
            isCompletionOnly || ex.scoringType === 'timed_hold' || ex.category === 'mobility';
          const isMachineLevel = ex.scoringType === 'machine_level_time';
          const maxLevel = ex.maxLevel ?? 7;
          const repStep = isMachineLevel
            ? 0.5
            : ex.scoringType === 'timed_hold' && ex.durationUnit === 'sec'
              ? 5
              : 1;
          const recentHist = getExerciseHistory(sessions, profile, ex.id);
          const lastEntry = recentHist[0];

          // Best projected CR in this exercise right now
          let sessionBestCR = 0;
          if (!isCompletionOnly) {
            for (const s of draft.sets) {
              if (s.reps > 0 || (ex.scoringType === 'machine_level_time' && s.distanceFt && s.distanceFt > 0)) {
                const e1rm = computeSetE1RMLbs(
                  ex,
                  s.weight,
                  s.reps,
                  profile.bodyweightLbs,
                  s.speedMph,
                  s.distanceFt
                );
                const cr = computeExerciseCR(ex, e1rm, profile);
                if (cr > sessionBestCR) sessionBestCR = cr;
              }
            }
          }
          const displayCR = Math.max(prevBest?.cr ?? 0, sessionBestCR);
          const displayRank = getRankForCR(displayCR);
          const isNewPR = !isCompletionOnly && sessionBestCR > (prevBest?.cr ?? 0) && draft.sets.some((s) => s.completed);
          const doneCount = draft.sets.filter((s) => s.completed).length;
          const isAllDone = doneCount === draft.sets.length && draft.sets.length > 0;
          const isCollapsed = Boolean(collapsedIds[ex.id]);
          const plateHint =
            BARBELL_EXERCISE_IDS.has(ex.id) && draft.sets[0]
              ? formatBarbellPlates(draft.sets[0].weight, profile.unit)
              : null;

          if (isCollapsed) {
            return (
              <article key={ex.id} className={`exercise-card is-collapsed ${isAllDone ? 'is-all-done' : ''}`}>
                <div className="collapsed-card-row">
                  <button
                    type="button"
                    className="collapsed-card-btn"
                    onClick={() => setExerciseCollapsed(ex.id, false)}
                  >
                    <div className="collapsed-card-left">
                      <span className={`collapsed-check ${isAllDone ? 'is-done' : ''}`} aria-hidden="true">
                        {isAllDone ? '✓' : '·'}
                      </span>
                      <div className="collapsed-copy">
                        <strong>{ex.shortName}</strong>
                        <span>
                          {doneCount}/{draft.sets.length} sets
                          {sessionBestCR > 0 ? ` · ${sessionBestCR} CR` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="collapsed-expand-hint">Expand ▾</span>
                  </button>
                  <button
                    type="button"
                    className="btn-icon-subtle exercise-remove-btn"
                    onClick={() => removeExercise(exIdx)}
                    aria-label={`Remove ${ex.name}`}
                    title="Remove from session"
                  >
                    ✕
                  </button>
                </div>
              </article>
            );
          }

          return (
            <article key={ex.id} className={`exercise-card ${isAllDone ? 'is-all-done' : ''}`}>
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
                        <span className="sub-pill">Target: {ex.defaultSets} × {ex.defaultReps}</span>
                        {lastEntry && (
                          <span className="sub-pill">Last: {lastEntry.bestDisplay}</span>
                        )}
                        <span className={`sub-pill ${prevBest ? 'is-pr' : ''}`}>
                          {isCompletionOnly
                            ? 'Conquest XP'
                            : prevBest
                              ? `PR: ${formatSetPerformance(ex, prevBest.bestWeightLbs, prevBest.bestReps, profile.unit, prevBest.bestSpeedMph, prevBest.bestDistanceFt)} (${displayRank.shortName})`
                              : 'Unranked'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-icon-subtle exercise-remove-btn"
                    onClick={() => removeExercise(exIdx)}
                    aria-label={`Remove ${ex.name}`}
                    title="Remove from session"
                  >
                    ✕
                  </button>
                </div>

                {(ex.beginnerAltId || ex.rxUpgradeId || !showInlineGifs) && (
                  <div className="exercise-head-actions">
                    {(ex.beginnerAltId || ex.rxUpgradeId) && (() => {
                      const swapId = (ex.beginnerAltId ?? ex.rxUpgradeId)!;
                      const swapTarget = EXERCISE_MAP[swapId];
                      return (
                        <button
                          type="button"
                          className="btn-swap-var"
                          onClick={() => swapExerciseVariation(exIdx, swapId)}
                        >
                          {ex.beginnerAltId
                            ? `Easier: ${swapTarget?.shortName ?? 'Swap'}`
                            : `Harder: ${swapTarget?.shortName ?? 'Swap'}`}
                        </button>
                      );
                    })()}
                    {!showInlineGifs && (
                      <button
                        type="button"
                        className="btn-form-guide"
                        onClick={() => onInspectExercise(ex)}
                      >
                        Form &amp; Ranks
                      </button>
                    )}
                  </div>
                )}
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
                    aria-label={`Open full form cues and Division rank targets for ${ex.name}`}
                  >
                    <span className="inline-gif-tempo">{ex.tempo}</span>
                    <p className="inline-gif-cue">{ex.cues[0]}</p>
                    <span className="inline-gif-cta">Tap GIF to zoom · Tap text for ranks</span>
                  </button>
                </div>
              )}

              {/* Hands-Free 1-Tap Set Timer Bar: Direct Countdown OR Max-Effort Stopwatch */}
              {(() => {
                const timed = getTimedConfig(ex);
                if (!timed) return null;
                const firstOpen = draft.sets.findIndex((s) => !s.completed);
                const nextSetIdx = firstOpen >= 0 ? firstOpen : 0;
                const nextSet = draft.sets[nextSetIdx];
                const nextSide: 'left' | 'right' | null =
                  ex.trackSides && nextSet
                    ? !(nextSet.leftDone ?? nextSet.completed)
                      ? 'left'
                      : !(nextSet.rightDone ?? nextSet.completed)
                        ? 'right'
                        : 'left'
                    : null;
                const targetVal =
                  ex.trackSides && nextSet && nextSide
                    ? (nextSide === 'left'
                        ? getSideValues(nextSet).leftReps
                        : getSideValues(nextSet).rightReps) || (timed.unit === 'min' ? 15 : 30)
                    : nextSet?.reps || (timed.unit === 'min' ? 15 : 30);
                const isRunningThis = activeSetTimer?.exerciseId === ex.id;
                const isRunningCountdown = isRunningThis && activeSetTimer?.mode === 'countdown';
                const isRunningStopwatch = isRunningThis && activeSetTimer?.mode === 'stopwatch';
                const countdownLabel =
                  timed.unit === 'min'
                    ? `${targetVal}m Countdown`
                    : nextSide
                      ? `Set ${nextSetIdx + 1} · ${nextSide === 'left' ? 'Left' : 'Right'} (${targetVal}s)`
                      : `Set ${nextSetIdx + 1} · ${targetVal}s`;

                return (
                  <div className="timed-launch-row">
                    <button
                      type="button"
                      className={`btn-timed-launch ${isRunningCountdown ? 'is-active' : ''}`}
                      onClick={() => startTimedSet(exIdx, ex, timed, 'countdown')}
                    >
                      <span className="timed-launch-icon" aria-hidden="true">
                        ▶
                      </span>
                      <span>
                        {isRunningCountdown ? 'Restart Countdown' : countdownLabel}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`btn-timed-launch btn-timed-stopwatch ${
                        isRunningStopwatch ? 'is-active' : ''
                      }`}
                      onClick={() => startTimedSet(exIdx, ex, timed, 'stopwatch')}
                    >
                      <span className="timed-launch-icon" aria-hidden="true">
                        ⏱
                      </span>
                      <span>
                        {isRunningStopwatch ? 'Restart Stopwatch' : 'Stopwatch (Max)'}
                      </span>
                    </button>
                  </div>
                );
              })()}

              {/* Live Barbell Plate Loader Helper (only on barbell lifts: Hip Thrust, RDL, OHP) */}
              {plateHint && <div className="plate-loader-hint">Plates: {plateHint}</div>}

              {/* 1-Tap Incline Treadmill Grade & Speed Presets */}
              {ex.scoringType === 'treadmill_incline' && (
                <div className="treadmill-presets" aria-label="Quick incline and speed presets">
                  {(ex.id === 'backward-incline-walk'
                    ? [
                        { label: '10% · 2.0 mph', incline: 10, speed: 2.0 },
                        { label: '15% · 2.5 mph', incline: 15, speed: 2.5 },
                        { label: '15% · 3.0 mph', incline: 15, speed: 3.0 },
                      ]
                    : [
                        { label: '10% · 3.0 mph', incline: 10, speed: 3.0 },
                        { label: '12% · 3.0 mph', incline: 12, speed: 3.0 },
                        { label: '15% · 3.5 mph', incline: 15, speed: 3.5 },
                      ]
                  ).map((preset) => {
                    const s0 = draft.sets[0];
                    const isMatch =
                      s0 &&
                      Math.round(s0.weight) === preset.incline &&
                      Math.round((s0.speedMph ?? 3.0) * 10) === Math.round(preset.speed * 10);
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`treadmill-preset-btn ${isMatch ? 'is-active' : ''}`}
                        onClick={() =>
                          updateSet(exIdx, 0, {
                            weight: preset.incline,
                            speedMph: preset.speed,
                          })
                        }
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Set Logger Table */}
              <div className="sets-table">
                {ex.scoringType !== 'treadmill_incline' && !isMachineLevel && (
                  <div className="sets-header">
                    <span>{ex.trackSides ? 'Side' : 'Set'}</span>
                    {!hideWeightCol && (
                      <span>
                        {isMachineLevel
                          ? `Level (1–${maxLevel})`
                          : ex.scoringType === 'bodyweight_plus'
                          ? `+Weight (${profile.unit})`
                          : ex.scoringType === 'bodyweight_minus'
                            ? `Assist − (${profile.unit})`
                            : ex.scoringType === 'reps_only'
                              ? `+Load (${profile.unit})`
                              : ex.scoringType === 'timed_carry'
                                ? ex.isPerSide
                                  ? `Per Hand (${profile.unit})`
                                  : `Sled Load (${profile.unit})`
                                : ex.id === 'single-arm-db-row' ||
                                    ex.id === 'forearm-armor' ||
                                    ex.id === 'reverse-wrist-curl' ||
                                    ex.id === 'db-bicep-curl' ||
                                    ex.id === 'db-hammer-curl' ||
                                    ex.id === 'cable-chest-fly'
                                  ? `Per Hand (${profile.unit})`
                                  : ex.id === 'incline-db-bench' ||
                                      ex.id === 'flat-db-bench-press' ||
                                      ex.id === 'bulgarian-split-squat'
                                    ? `Total · 2 DBs (${profile.unit})`
                                    : `Weight (${profile.unit})`}
                      </span>
                    )}
                    <span>
                      {ex.scoringType === 'timed_hold' || isMachineLevel
                        ? ex.durationUnit === 'min'
                          ? 'Minutes'
                          : 'Seconds'
                        : ex.scoringType === 'completion'
                          ? 'Duration / Reps'
                          : ex.scoringType === 'timed_carry'
                            ? 'Sec'
                            : 'Reps'}
                    </span>
                    <span className="col-right">Done</span>
                  </div>
                )}

                {draft.sets.map((set, sIdx) => {
                  const displayW = lbsToDisplay(set.weight, profile.unit);
                  const stepLbs = getWeightStepLbs(ex);
                  const isMicroDb = ex.id === 'forearm-armor' || ex.id === 'reverse-wrist-curl';
                  const setE1RM = computeSetE1RMLbs(
                    ex,
                    set.weight,
                    set.reps,
                    profile.bodyweightLbs,
                    set.speedMph,
                    set.distanceFt
                  );
                  const setCR = computeExerciseCR(ex, setE1RM, profile);
                  const setRank = getRankForCR(setCR);

                  if (isMachineLevel) {
                    const lvlVal = Math.min(maxLevel, Math.max(1, Math.round(set.weight || 3)));
                    const ftVal =
                      set.distanceFt && set.distanceFt > 0 ? Math.round(set.distanceFt) : 0;
                    const paceFtPerMin =
                      ftVal > 0 && set.reps > 0 ? Math.round(ftVal / set.reps) : 0;

                    return (
                      <div
                        key={set.id}
                        className={`set-row is-treadmill ${set.completed ? 'is-done' : ''}`}
                      >
                        <div className="treadmill-row-top">
                          <div className="treadmill-row-meta">
                            <span className="set-num">Set {sIdx + 1}</span>
                            {setCR > 0 && (
                              <span
                                className="treadmill-cr-pill"
                                style={{ color: setRank.accentColor }}
                              >
                                {setRank.shortName} · {setCR} CR
                              </span>
                            )}
                            {paceFtPerMin > 0 && (
                              <span className="treadmill-vert-hint">
                                {paceFtPerMin} ft/min
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            className={`check-btn ${set.completed ? 'is-checked' : ''}`}
                            aria-pressed={set.completed}
                            aria-label={`Mark set ${sIdx + 1} complete`}
                            onClick={() =>
                              updateSet(exIdx, sIdx, {
                                completed: !set.completed,
                                weight: lvlVal,
                              })
                            }
                          >
                            ✓
                          </button>
                        </div>

                        <div className="treadmill-controls-grid is-rope-grid">
                          <div className="treadmill-field">
                            <span className="treadmill-field-label">Level (1–{maxLevel})</span>
                            <div className="stepper-cell">
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Decrease level"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    weight: Math.max(1, lvlVal - 1),
                                  })
                                }
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={maxLevel}
                                step={1}
                                className="num-input"
                                aria-label={`Set ${sIdx + 1} resistance level`}
                                value={lvlVal}
                                onChange={(e) => {
                                  const parsed = parseInt(e.target.value, 10);
                                  updateSet(exIdx, sIdx, {
                                    weight: Number.isFinite(parsed)
                                      ? Math.min(maxLevel, Math.max(1, parsed))
                                      : 1,
                                  });
                                }}
                              />
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Increase level"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    weight: Math.min(maxLevel, lvlVal + 1),
                                  })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="treadmill-field">
                            <span className="treadmill-field-label">Feet Pulled</span>
                            <div className="stepper-cell">
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Decrease feet pulled"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    distanceFt: Math.max(0, ftVal - 25),
                                  })
                                }
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                step={25}
                                placeholder="ft"
                                className="num-input"
                                aria-label={`Set ${sIdx + 1} feet pulled`}
                                value={ftVal > 0 ? ftVal : ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  if (!raw) {
                                    updateSet(exIdx, sIdx, { distanceFt: 0 });
                                    return;
                                  }
                                  const parsed = parseInt(raw, 10);
                                  updateSet(exIdx, sIdx, {
                                    distanceFt: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
                                  });
                                }}
                              />
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Increase feet pulled"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    distanceFt: ftVal + 25,
                                  })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="treadmill-field">
                            <span className="treadmill-field-label">Minutes</span>
                            <div className="stepper-cell">
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Decrease minutes"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    reps: Math.max(0.5, Math.round((set.reps - 0.5) * 10) / 10),
                                  })
                                }
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0.5}
                                step={0.5}
                                className="num-input"
                                aria-label={`Set ${sIdx + 1} minutes`}
                                value={set.reps}
                                onChange={(e) => {
                                  const parsed = parseFloat(e.target.value);
                                  updateSet(exIdx, sIdx, {
                                    reps:
                                      Number.isFinite(parsed) && parsed > 0
                                        ? Math.round(parsed * 10) / 10
                                        : 0.5,
                                  });
                                }}
                              />
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Increase minutes"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    reps: Math.round((set.reps + 0.5) * 10) / 10,
                                  })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  if (ex.scoringType === 'treadmill_incline') {
                    const inclineVal = Math.max(0, Math.round(set.weight));
                    const speedVal =
                      set.speedMph && set.speedMph > 0
                        ? Math.round(set.speedMph * 10) / 10
                        : ex.id === 'backward-incline-walk'
                          ? 2.5
                          : 3.5;
                    const vertFt = computeTreadmillVerticalFeet(inclineVal, speedVal, set.reps);

                    return (
                      <div
                        key={set.id}
                        className={`set-row is-treadmill ${set.completed ? 'is-done' : ''}`}
                      >
                        <div className="treadmill-row-top">
                          <div className="treadmill-row-meta">
                            <span className="set-num">Set {sIdx + 1}</span>
                            {setCR > 0 && (
                              <span
                                className="treadmill-cr-pill"
                                style={{ color: setRank.accentColor }}
                              >
                                {setRank.shortName} · {setCR} CR
                              </span>
                            )}
                            {vertFt > 0 && (
                              <span className="treadmill-vert-hint">↑ {vertFt} ft climbed</span>
                            )}
                          </div>
                          <button
                            type="button"
                            className={`check-btn ${set.completed ? 'is-checked' : ''}`}
                            aria-pressed={set.completed}
                            aria-label={`Mark set ${sIdx + 1} complete`}
                            onClick={() =>
                              updateSet(exIdx, sIdx, {
                                completed: !set.completed,
                                speedMph: speedVal,
                              })
                            }
                          >
                            ✓
                          </button>
                        </div>

                        <div className="treadmill-controls-grid">
                          <div className="treadmill-field">
                            <span className="treadmill-field-label">Incline %</span>
                            <div className="stepper-cell">
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Decrease incline"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    weight: Math.max(0, inclineVal - 1),
                                    speedMph: speedVal,
                                  })
                                }
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={30}
                                className="num-input"
                                aria-label={`Set ${sIdx + 1} incline percent`}
                                value={inclineVal}
                                onChange={(e) => {
                                  const parsed = parseFloat(e.target.value);
                                  updateSet(exIdx, sIdx, {
                                    weight: Number.isFinite(parsed) && parsed >= 0 ? Math.min(30, parsed) : 0,
                                    speedMph: speedVal,
                                  });
                                }}
                              />
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Increase incline"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    weight: Math.min(30, inclineVal + 1),
                                    speedMph: speedVal,
                                  })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="treadmill-field">
                            <span className="treadmill-field-label">Speed mph</span>
                            <div className="stepper-cell">
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Decrease speed"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    speedMph: Math.max(0.5, Math.round((speedVal - 0.5) * 10) / 10),
                                  })
                                }
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0.5}
                                max={12}
                                step={0.1}
                                className="num-input"
                                aria-label={`Set ${sIdx + 1} speed in mph`}
                                value={speedVal}
                                onChange={(e) => {
                                  const parsed = parseFloat(e.target.value);
                                  updateSet(exIdx, sIdx, {
                                    speedMph:
                                      Number.isFinite(parsed) && parsed >= 0.5
                                        ? Math.min(12, Math.round(parsed * 10) / 10)
                                        : 1.0,
                                  });
                                }}
                              />
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Increase speed"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    speedMph: Math.min(12, Math.round((speedVal + 0.5) * 10) / 10),
                                  })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="treadmill-field">
                            <span className="treadmill-field-label">Minutes</span>
                            <div className="stepper-cell">
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Decrease minutes"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    reps: Math.max(1, set.reps - 1),
                                    speedMph: speedVal,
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
                                aria-label={`Set ${sIdx + 1} minutes`}
                                value={set.reps}
                                onChange={(e) => {
                                  const parsed = parseInt(e.target.value, 10);
                                  updateSet(exIdx, sIdx, {
                                    reps: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
                                    speedMph: speedVal,
                                  });
                                }}
                              />
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Increase minutes"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    reps: set.reps + 1,
                                    speedMph: speedVal,
                                  })
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  if (ex.trackSides) {
                    const sv = getSideValues(set);
                    const sides: Array<{
                      side: 'left' | 'right';
                      badge: 'L' | 'R';
                      label: 'Left' | 'Right';
                      weight: number;
                      reps: number;
                      done: boolean;
                    }> = [
                      {
                        side: 'left',
                        badge: 'L',
                        label: 'Left',
                        weight: sv.leftWeight,
                        reps: sv.leftReps,
                        done: sv.leftDone,
                      },
                      {
                        side: 'right',
                        badge: 'R',
                        label: 'Right',
                        weight: sv.rightWeight,
                        reps: sv.rightReps,
                        done: sv.rightDone,
                      },
                    ];
                    const pairStatusText = set.completed
                      ? '✓ Complete'
                      : sv.leftDone && !sv.rightDone
                        ? 'Switch to Right →'
                        : !sv.leftDone && sv.rightDone
                          ? 'Switch to Left →'
                          : 'Left + Right';

                    return (
                      <div
                        key={set.id}
                        className={`set-pair-group ${set.completed ? 'is-done' : ''} ${
                          (sv.leftDone !== sv.rightDone) ? 'is-half-done' : ''
                        }`}
                      >
                        <div className="set-pair-head">
                          <span className="set-pair-title">Set {sIdx + 1}</span>
                          <div className="set-pair-meta">
                            {!isCompletionOnly && setCR > 0 && (
                              <span
                                className="set-cr-hint"
                                style={{ color: setRank.accentColor }}
                                title={`Projected ${setCR} CR (${setRank.name})`}
                              >
                                {setCR} CR
                              </span>
                            )}
                            <span
                              className={`set-pair-status ${
                                set.completed
                                  ? 'is-done'
                                  : sv.leftDone !== sv.rightDone
                                    ? 'is-switch'
                                    : ''
                              }`}
                            >
                              {pairStatusText}
                            </span>
                          </div>
                        </div>

                        {sides.map((sr) => {
                          const sideDisplayW = lbsToDisplay(sr.weight, profile.unit);
                          return (
                            <div
                              key={sr.side}
                              className={`set-row set-row-side ${sr.done ? 'is-done' : ''}`}
                            >
                              <div className="set-num-cell">
                                <span
                                  className={`side-pill ${
                                    sr.side === 'left' ? 'is-left' : 'is-right'
                                  } ${sr.done ? 'is-done' : ''}`}
                                  title={`${sr.label} side`}
                                >
                                  {sr.badge}
                                </span>
                              </div>

                              {!hideWeightCol && (
                                <div className="stepper-cell">
                                  <button
                                    type="button"
                                    className="step-btn"
                                    aria-label={`Decrease ${sr.label} weight`}
                                    onClick={() =>
                                      updateSideSet(
                                        exIdx,
                                        sIdx,
                                        sr.side,
                                        { weight: Math.max(0, sr.weight - stepLbs) },
                                        ex
                                      )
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
                                    aria-label={`Set ${sIdx + 1} ${sr.label} weight in ${profile.unit}`}
                                    value={sideDisplayW}
                                    onChange={(e) => {
                                      const parsed = parseFloat(e.target.value);
                                      updateSideSet(
                                        exIdx,
                                        sIdx,
                                        sr.side,
                                        {
                                          weight:
                                            Number.isFinite(parsed) && parsed >= 0
                                              ? displayToLbs(parsed, profile.unit)
                                              : 0,
                                        },
                                        ex
                                      );
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className="step-btn"
                                    aria-label={`Increase ${sr.label} weight`}
                                    onClick={() =>
                                      updateSideSet(
                                        exIdx,
                                        sIdx,
                                        sr.side,
                                        { weight: sr.weight + stepLbs },
                                        ex
                                      )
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
                                  aria-label={`Decrease ${sr.label} reps or duration`}
                                  onClick={() =>
                                    updateSideSet(
                                      exIdx,
                                      sIdx,
                                      sr.side,
                                      { reps: Math.max(repStep, sr.reps - repStep) },
                                      ex
                                    )
                                  }
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={1}
                                  className="num-input"
                                  aria-label={`Set ${sIdx + 1} ${sr.label} reps or duration`}
                                  value={sr.reps}
                                  onChange={(e) => {
                                    const parsed = parseInt(e.target.value, 10);
                                    updateSideSet(
                                      exIdx,
                                      sIdx,
                                      sr.side,
                                      {
                                        reps: Number.isFinite(parsed) && parsed > 0 ? parsed : 1,
                                      },
                                      ex
                                    );
                                  }}
                                />
                                <button
                                  type="button"
                                  className="step-btn"
                                  aria-label={`Increase ${sr.label} reps or duration`}
                                  onClick={() =>
                                    updateSideSet(
                                      exIdx,
                                      sIdx,
                                      sr.side,
                                      { reps: sr.reps + repStep },
                                      ex
                                    )
                                  }
                                >
                                  +
                                </button>
                              </div>

                              <div className="set-done-cell">
                                <button
                                  type="button"
                                  className={`check-btn ${sr.done ? 'is-checked' : ''}`}
                                  aria-pressed={sr.done}
                                  aria-label={`Mark set ${sIdx + 1} ${sr.label} side complete`}
                                  onClick={() =>
                                    updateSideSet(
                                      exIdx,
                                      sIdx,
                                      sr.side,
                                      { done: !sr.done },
                                      ex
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
                    );
                  }

                  return (
                    <div key={set.id} className={`set-row ${set.completed ? 'is-done' : ''}`}>
                      <div className="set-num-cell">
                        <span className="set-num">{sIdx + 1}</span>
                        {!isCompletionOnly && setCR > 0 && (
                          <span
                            className="set-cr-hint"
                            style={{ color: setRank.accentColor }}
                            title={`Projected ${setCR} CR (${setRank.name})`}
                          >
                            {setCR} CR
                          </span>
                        )}
                      </div>

                      {!hideWeightCol && (
                        <div className="stepper-cell">
                          {isMachineLevel ? (
                            <>
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Decrease level"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    weight: Math.max(1, Math.round(set.weight || 3) - 1),
                                  })
                                }
                              >
                                −
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={maxLevel}
                                step={1}
                                className="num-input"
                                aria-label={`Set ${sIdx + 1} resistance level`}
                                value={Math.min(maxLevel, Math.max(1, Math.round(set.weight || 3)))}
                                onChange={(e) => {
                                  const parsed = parseInt(e.target.value, 10);
                                  updateSet(exIdx, sIdx, {
                                    weight: Number.isFinite(parsed)
                                      ? Math.min(maxLevel, Math.max(1, parsed))
                                      : 1,
                                  });
                                }}
                              />
                              <button
                                type="button"
                                className="step-btn"
                                aria-label="Increase level"
                                onClick={() =>
                                  updateSet(exIdx, sIdx, {
                                    weight: Math.min(maxLevel, Math.round(set.weight || 3) + 1),
                                  })
                                }
                              >
                                +
                              </button>
                            </>
                          ) : (
                            <>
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
                            </>
                          )}
                        </div>
                      )}

                      <div className="stepper-cell">
                        <button
                          type="button"
                          className="step-btn"
                          aria-label="Decrease reps or duration"
                          onClick={() =>
                            updateSet(exIdx, sIdx, {
                              reps: Math.max(
                                repStep,
                                Math.round((set.reps - repStep) * 10) / 10
                              ),
                            })
                          }
                        >
                          −
                        </button>
                        <input
                          type="number"
                          inputMode={isMachineLevel ? 'decimal' : 'numeric'}
                          min={isMachineLevel ? 0.5 : 1}
                          step={repStep}
                          className="num-input"
                          aria-label={`Set ${sIdx + 1} reps or duration`}
                          value={set.reps}
                          onChange={(e) => {
                            const parsed = isMachineLevel
                              ? parseFloat(e.target.value)
                              : parseInt(e.target.value, 10);
                            updateSet(exIdx, sIdx, {
                              reps:
                                Number.isFinite(parsed) && parsed > 0
                                  ? isMachineLevel
                                    ? Math.round(parsed * 10) / 10
                                    : parsed
                                  : isMachineLevel
                                    ? 0.5
                                    : 1,
                            });
                          }}
                        />
                        <button
                          type="button"
                          className="step-btn"
                          aria-label="Increase reps or duration"
                          onClick={() =>
                            updateSet(exIdx, sIdx, {
                              reps: Math.round((set.reps + repStep) * 10) / 10,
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
                              !set.completed ? getEffectiveRestSec(ex) : undefined
                            )
                          }
                        >
                          ✓
                        </button>
                      </div>
                    </div>
                  );
                })}
                {isMachineLevel &&
                  draft.sets.length > 1 &&
                  (() => {
                    const totalFt = draft.sets.reduce(
                      (sum, s) => sum + (s.distanceFt && s.distanceFt > 0 ? Math.round(s.distanceFt) : 0),
                      0
                    );
                    const totalMin =
                      Math.round(draft.sets.reduce((sum, s) => sum + (s.reps || 0), 0) * 10) / 10;
                    if (totalFt <= 0) return null;
                    const avgPace = totalMin > 0 ? Math.round(totalFt / totalMin) : 0;
                    return (
                      <div className="plate-loader-hint">
                        Total Pulled: <strong>{totalFt} ft</strong> · {totalMin} min
                        {avgPace > 0 ? ` · ${avgPace} ft/min` : ''}
                      </div>
                    );
                  })()}
              </div>

              <div className="exercise-foot">
                <div className="exercise-foot-left">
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
                      − Set
                    </button>
                  )}
                </div>

                <div className="exercise-foot-right">
                  {isAllDone && (
                    <button
                      type="button"
                      className="btn-mini is-on"
                      onClick={() => setExerciseCollapsed(ex.id, true)}
                    >
                      ✓ Fold
                    </button>
                  )}
                  {draftExercises.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="btn-mini btn-reorder"
                        aria-label={`Move ${ex.shortName} up`}
                        disabled={exIdx === 0}
                        onClick={() => moveExercise(exIdx, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn-mini btn-reorder"
                        aria-label={`Move ${ex.shortName} down`}
                        disabled={exIdx === draftExercises.length - 1}
                        onClick={() => moveExercise(exIdx, 1)}
                      >
                        ↓
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>
      )}

      {/* Calm Single Add-Exercise Trigger Below Active List */}
      {!showAddLift && draftExercises.length > 0 && (
        <button
          type="button"
          className="btn-secondary btn-full add-exercise-inline-btn"
          onClick={openAddLiftForCurrentBlock}
        >
          + Add an Exercise
        </button>
      )}

      {/* Finish Session (Only shown once exercises exist or sets are banked — keeps empty day calm & clutter-free) */}
      {(draftExercises.length > 0 || allCompletedSetsCount > 0 || sessionSec > 0) && (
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
            <span className="meta-label">Your Rating</span>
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
            placeholder="e.g. Felt strong on pull-ups, hit 12% incline walk"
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

        {nextPhaseInOrder && (
          <button
            type="button"
            className="btn-secondary btn-full next-block-btn"
            onClick={() => jumpToPhase(nextPhaseInOrder)}
          >
            {nextPhaseInOrder === 'mobility'
              ? `Next: Block ${activeBlockIndex + 1} · Mobility (10m) →`
              : nextPhaseInOrder === 'cardio'
                ? `Next: Block ${activeBlockIndex + 1} · Cardio (15m) →`
                : `Next: Block ${activeBlockIndex + 1} · Strength (${strengthDay === 'dayA' ? 'Day A' : 'Day B'}) →`}
          </button>
        )}

        <button type="button" className="btn-primary btn-full" onClick={handleFinishSession}>
          {bankedBlockSummary.length > 1
            ? `Finish & Save Workout (${allCompletedSetsCount} Sets)`
            : 'Finish & Save Workout'}
        </button>

        <button type="button" className="btn-ghost btn-clear-draft" onClick={handleDiscardDraft}>
          {allCompletedSetsCount > 0 ? 'Clear Active Draft' : 'Clear All Exercises'}
        </button>
      </section>
      )}

      {/* Press-and-Hold Form GIF Thumbnail Preview from + Add Lift */}
      {previewExercise && (() => {
        const previewDraft = draftExercises.find((d) => d.exerciseId === previewExercise.id);
        const previewInSession = Boolean(previewDraft);
        const previewLogged = Boolean(previewDraft?.sets.some((s) => s.completed));
        const previewDiff = getExerciseDifficulty(previewExercise);
        return (
          <div
            className="add-lift-preview-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${previewExercise.name} form preview`}
            onClick={() => {
              if (previewAwaitingReleaseRef.current) return;
              setPreviewExercise(null);
            }}
          >
            <div className="add-lift-preview-card" onClick={(e) => e.stopPropagation()}>
              <div className="add-lift-preview-media">
                <img
                  src={getGifUrl(previewExercise.gifFile)}
                  alt={`${previewExercise.name} form demonstration`}
                />
                <span className={`add-lift-preview-diff diff-${previewDiff}`}>
                  {TRAINING_LEVEL_META[previewDiff].label}
                </span>
                <button
                  type="button"
                  className="add-lift-preview-close"
                  aria-label="Close preview"
                  onClick={() => {
                    if (previewAwaitingReleaseRef.current) return;
                    setPreviewExercise(null);
                  }}
                >
                  ✕
                </button>
              </div>
              <div className="add-lift-preview-body">
                <span className="add-lift-preview-cat">
                  {CATEGORY_LABELS[previewExercise.category]} · {previewExercise.defaultSets} ×{' '}
                  {previewExercise.defaultReps}
                </span>
                <h3 className="add-lift-preview-title">{previewExercise.name}</h3>
                <p className="add-lift-preview-muscles">{previewExercise.targetMuscles}</p>
                {previewExercise.cues[0] && (
                  <p className="add-lift-preview-cue">{previewExercise.cues[0]}</p>
                )}
                <div className="add-lift-preview-actions">
                  {!previewLogged && (
                    <button
                      type="button"
                      className={previewInSession ? 'btn-secondary' : 'btn-primary'}
                      onClick={() => {
                        if (previewAwaitingReleaseRef.current) return;
                        toggleCustomExercise(previewExercise.id);
                        setPreviewExercise(null);
                      }}
                    >
                      {previewInSession ? 'Remove from Workout' : '+ Add to Workout'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      if (previewAwaitingReleaseRef.current) return;
                      setPreviewExercise(null);
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Guided "Let's Create Your Workout Today" Questionnaire Modal */}
      <WorkoutGeneratorModal
        open={showGeneratorModal}
        defaultLevel={profile.trainingLevel}
        onClose={() => setShowGeneratorModal(false)}
        onApplyPlan={applyGeneratedWorkout}
      />
    </div>
  );
};
