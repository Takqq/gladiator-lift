export type WeightUnit = 'lbs' | 'kg';
export type SexStandard = 'male' | 'female';
export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced';
export type BlockPhase = 'mobility' | 'strength' | 'cardio';
export type ExerciseCategory =
  | 'pull'
  | 'push'
  | 'legs'
  | 'core'
  | 'forearm'
  | 'tendons'
  | 'mobility'
  | 'cardio';
export type RoutineKey = 'dayA' | 'dayB' | 'mobility' | 'cardio' | 'custom';
export type ScoringType =
  | 'weighted'
  | 'bodyweight_plus'
  | 'bodyweight_minus'
  | 'reps_only'
  | 'timed_carry'
  | 'timed_hold'
  | 'treadmill_incline'
  | 'machine_level_time'
  | 'completion';
export type NavTab = 'workout' | 'arena' | 'library' | 'history';

export interface RankTier {
  id: string;
  name: string;
  shortName: string;
  minCR: number;
  maxCR: number;
  title: string;
  accentColor: string;
  trimColor: string;
  tierIndex: number;
}

export interface ExerciseStandard {
  /** Minimum value for 1000 CR (Combatant I) and maximum for 2700 CR (Rank 1 Gladiator).
   *  For 'weighted' / 'bodyweight_plus': E1RM divided by bodyweight (BW ratio).
   *  For 'reps_only': Max single-set reps (or weighted equivalent).
   */
  combatant: number;
  challenger: number;
  rival: number;
  duelist: number;
  elite: number;
  gladiator: number;
  r1Gladiator: number;
}

export interface Exercise {
  id: string;
  name: string;
  shortName: string;
  category: ExerciseCategory;
  routineGroup: 'dayA' | 'dayB' | 'mobility' | 'cardio' | 'bonus' | 'beginner';
  gifFile: string;
  videoUrl: string;
  secondaryVideo?: { label: string; url: string };
  defaultSets: number;
  defaultReps: string;
  restSec: number;
  tempo: string;
  targetMuscles: string;
  climbingTransfer: string;
  cues: string[];
  scoringType: ScoringType;
  durationUnit?: 'sec' | 'min';
  /** Maximum resistance level for 'machine_level_time' machines (e.g., 7 for Endless Rope Pull) */
  maxLevel?: number;
  isPerSide?: boolean;
  /** True when user physically switches Left -> Right side to complete a single set */
  trackSides?: boolean;
  isBeginnerVariation?: boolean;
  beginnerAltId?: string;
  rxUpgradeId?: string;
  standards?: {
    male: ExerciseStandard;
    female: ExerciseStandard;
  };
}

export interface SetEntry {
  id: string;
  weight: number; // stored in lbs internally (or incline % for treadmill_incline, level 1-7 for machine_level_time)
  reps: number;
  speedMph?: number; // treadmill speed in mph for treadmill_incline
  distanceFt?: number; // feet pulled for machine_level_time (e.g. Endless Rope Pull console readout)
  completed: boolean;
  rpe?: number;
  /** Optional unilateral L/R tracking for exercises where both sides form 1 complete set */
  leftDone?: boolean;
  rightDone?: boolean;
  leftWeight?: number;
  rightWeight?: number;
  leftReps?: number;
  rightReps?: number;
}

export interface LoggedExercise {
  exerciseId: string;
  sets: SetEntry[];
  bestE1RM?: number; // in lbs
  achievedCR?: number;
}

export interface WorkoutSession {
  id: string;
  profileId: string;
  dateISO: string;
  routineKey: RoutineKey;
  routineLabel: string;
  durationSec: number;
  exercises: LoggedExercise[];
  totalVolumeLbs: number;
  notes?: string;
  crBefore: number;
  crAfter: number;
}

export interface Profile {
  id: string;
  name: string;
  roleLabel: string;
  bodyweightLbs: number;
  unit: WeightUnit;
  sexStandard: SexStandard;
  trainingLevel: TrainingLevel;
  blockOrder?: BlockPhase[];
  conquestXP: number;
}

export interface ExerciseBest {
  exerciseId: string;
  bestE1RMLbs: number;
  bestWeightLbs: number;
  bestReps: number;
  bestSpeedMph?: number;
  bestDistanceFt?: number;
  cr: number;
  dateISO: string;
}

export interface CategorySummary {
  category: ExerciseCategory;
  label: string;
  cr: number;
  rank: RankTier;
  loggedCount: number;
  totalCount: number;
  topExerciseName?: string;
}

export interface AppState {
  activeProfileId: string;
  profiles: Profile[];
  sessions: WorkoutSession[];
}
