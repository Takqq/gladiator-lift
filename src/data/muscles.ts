export type MuscleId =
  | 'chest'
  | 'front-delts'
  | 'rear-delts'
  | 'traps-upper-back'
  | 'lats'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'core'
  | 'lower-back'
  | 'hip-flexors'
  | 'glutes'
  | 'quads'
  | 'adductors'
  | 'hamstrings'
  | 'calves';

export interface MuscleMeta {
  id: MuscleId;
  label: string;
  shortLabel: string;
  region: 'Upper Push' | 'Upper Pull' | 'Arms & Grip' | 'Core & Spine' | 'Lower Body';
}

export const MUSCLE_META: Record<MuscleId, MuscleMeta> = {
  chest: { id: 'chest', label: 'Chest (Pecs)', shortLabel: 'Chest', region: 'Upper Push' },
  'front-delts': { id: 'front-delts', label: 'Front Shoulders', shortLabel: 'Front Delts', region: 'Upper Push' },
  'rear-delts': { id: 'rear-delts', label: 'Rear Shoulders & Cuff', shortLabel: 'Rear Delts', region: 'Upper Pull' },
  'traps-upper-back': { id: 'traps-upper-back', label: 'Upper Back & Traps', shortLabel: 'Upper Back', region: 'Upper Pull' },
  lats: { id: 'lats', label: 'Lats', shortLabel: 'Lats', region: 'Upper Pull' },
  biceps: { id: 'biceps', label: 'Biceps', shortLabel: 'Biceps', region: 'Arms & Grip' },
  triceps: { id: 'triceps', label: 'Triceps', shortLabel: 'Triceps', region: 'Arms & Grip' },
  forearms: { id: 'forearms', label: 'Forearms & Wrists', shortLabel: 'Forearms', region: 'Arms & Grip' },
  core: { id: 'core', label: 'Abs & Core', shortLabel: 'Core', region: 'Core & Spine' },
  'lower-back': { id: 'lower-back', label: 'Lower Back & Spine', shortLabel: 'Lower Back', region: 'Core & Spine' },
  'hip-flexors': { id: 'hip-flexors', label: 'Hip Flexors', shortLabel: 'Hip Flexors', region: 'Lower Body' },
  glutes: { id: 'glutes', label: 'Glutes & Hip Rotators', shortLabel: 'Glutes', region: 'Lower Body' },
  quads: { id: 'quads', label: 'Quads', shortLabel: 'Quads', region: 'Lower Body' },
  adductors: { id: 'adductors', label: 'Inner Thighs (Adductors)', shortLabel: 'Adductors', region: 'Lower Body' },
  hamstrings: { id: 'hamstrings', label: 'Hamstrings', shortLabel: 'Hamstrings', region: 'Lower Body' },
  calves: { id: 'calves', label: 'Calves & Ankles', shortLabel: 'Calves', region: 'Lower Body' },
};

export interface ExerciseMuscleProfile {
  primary: MuscleId[];
  secondary: MuscleId[];
}

/** Exact anatomical muscle mapping for all 49 exercises */
export const EXERCISE_MUSCLES: Record<string, ExerciseMuscleProfile> = {
  // Block 1: MovementbyDavid 5 + S-Tier Mobility Expansion + Warmups
  'pancake-stretch': {
    primary: ['adductors', 'hamstrings'],
    secondary: ['lower-back', 'glutes'],
  },
  'figure-4-stretch': {
    primary: ['glutes'],
    secondary: ['lower-back', 'hamstrings'],
  },
  'hip-flexor-stretch': {
    primary: ['hip-flexors'],
    secondary: ['quads', 'core'],
  },
  'chest-stretch': {
    primary: ['chest', 'front-delts'],
    secondary: ['biceps', 'rear-delts'],
  },
  'lat-stretch': {
    primary: ['lats'],
    secondary: ['triceps', 'traps-upper-back'],
  },
  'deep-squat-hold': {
    primary: ['calves', 'glutes', 'adductors'],
    secondary: ['quads', 'lower-back'],
  },
  'couch-stretch': {
    primary: ['quads', 'hip-flexors'],
    secondary: ['glutes'],
  },
  'elephant-walks': {
    primary: ['hamstrings', 'calves'],
    secondary: ['lower-back'],
  },
  'toe-tuck-hamstring-stretch': {
    primary: ['hamstrings', 'calves'],
    secondary: ['glutes', 'lower-back'],
  },
  'forearm-floor-stretch': {
    primary: ['forearms'],
    secondary: ['biceps'],
  },
  'shoulder-extension-stretch': {
    primary: ['front-delts', 'chest', 'biceps'],
    secondary: ['traps-upper-back'],
  },
  'worlds-greatest-stretch': {
    primary: ['hip-flexors', 'adductors', 'traps-upper-back'],
    secondary: ['hamstrings', 'glutes', 'calves', 'chest'],
  },
  'seated-hip-flips': {
    primary: ['glutes', 'hip-flexors', 'adductors'],
    secondary: ['quads', 'core'],
  },
  'neck-hump-stretch': {
    primary: ['traps-upper-back', 'rear-delts'],
    secondary: ['chest', 'front-delts', 'core'],
  },
  'atg-split-squat': {
    primary: ['quads', 'hip-flexors', 'glutes'],
    secondary: ['calves', 'adductors', 'hamstrings'],
  },
  'reverse-nordic': {
    primary: ['quads'],
    secondary: ['hip-flexors', 'core', 'glutes'],
  },
  'tibialis-raise': {
    primary: ['calves'],
    secondary: ['quads'],
  },
  'patrick-step-down': {
    primary: ['quads', 'calves'],
    secondary: ['glutes'],
  },
  'hip-90-90': {
    primary: ['glutes', 'adductors'],
    secondary: ['hip-flexors'],
  },
  'thoracic-open-book': {
    primary: ['traps-upper-back', 'chest'],
    secondary: ['front-delts', 'lower-back'],
  },
  'scap-shrugs-warmup': {
    primary: ['traps-upper-back', 'lats'],
    secondary: ['forearms', 'rear-delts'],
  },
  'wrist-circles': {
    primary: ['forearms'],
    secondary: [],
  },

  // Block 2A: Day A (Pull, Core, Forearm) + Beginner Variants
  'pull-ups': {
    primary: ['lats', 'traps-upper-back', 'biceps'],
    secondary: ['forearms', 'rear-delts', 'core'],
  },
  'lat-pulldown': {
    primary: ['lats', 'traps-upper-back'],
    secondary: ['biceps', 'forearms', 'rear-delts'],
  },
  'assisted-pull-up': {
    primary: ['lats', 'traps-upper-back', 'biceps'],
    secondary: ['forearms', 'rear-delts', 'core'],
  },
  'single-arm-db-row': {
    primary: ['lats', 'traps-upper-back', 'rear-delts'],
    secondary: ['biceps', 'forearms', 'core', 'lower-back'],
  },
  'scapular-shrugs': {
    primary: ['traps-upper-back', 'lats'],
    secondary: ['forearms', 'rear-delts'],
  },
  'cable-scap-pull': {
    primary: ['traps-upper-back', 'lats'],
    secondary: ['rear-delts', 'forearms'],
  },
  'dragon-flag': {
    primary: ['core'],
    secondary: ['hip-flexors', 'lats', 'glutes'],
  },
  'dead-bug': {
    primary: ['core'],
    secondary: ['hip-flexors'],
  },
  'hanging-leg-raise': {
    primary: ['core', 'hip-flexors'],
    secondary: ['forearms', 'lats'],
  },
  'lying-knee-tuck': {
    primary: ['core', 'hip-flexors'],
    secondary: [],
  },
  'forearm-armor': {
    primary: ['forearms'],
    secondary: [],
  },
  'farmers-carry': {
    primary: ['forearms', 'traps-upper-back', 'core'],
    secondary: ['glutes', 'quads', 'calves'],
  },
  'dead-hang': {
    primary: ['forearms', 'lats'],
    secondary: ['traps-upper-back', 'biceps'],
  },

  // Block 2B: Day B (Push, Legs, Heel-Hook, Tendons) + Beginner Variants
  'incline-db-bench': {
    primary: ['chest', 'front-delts', 'triceps'],
    secondary: ['core'],
  },
  'incline-pushup': {
    primary: ['chest', 'front-delts', 'triceps'],
    secondary: ['core'],
  },
  'bulgarian-split-squat': {
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings', 'adductors', 'calves', 'core'],
  },
  'goblet-split-squat': {
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings', 'adductors', 'core'],
  },
  'hamstring-curl': {
    primary: ['hamstrings'],
    secondary: ['calves', 'glutes'],
  },
  'hip-thrust': {
    primary: ['glutes'],
    secondary: ['hamstrings', 'quads', 'core'],
  },
  'twist-stance': {
    primary: ['quads', 'glutes', 'calves'],
    secondary: ['adductors', 'hip-flexors', 'core'],
  },
  'planche-lean': {
    primary: ['front-delts', 'forearms', 'core'],
    secondary: ['chest', 'biceps', 'triceps'],
  },
  'face-pulls': {
    primary: ['rear-delts', 'traps-upper-back'],
    secondary: ['biceps'],
  },
  'external-rotation': {
    primary: ['rear-delts'],
    secondary: ['traps-upper-back'],
  },
  'reverse-wrist-curl': {
    primary: ['forearms'],
    secondary: [],
  },

  // Block 3: Cardio Finishers
  'incline-walk': {
    primary: ['glutes', 'calves', 'quads'],
    secondary: ['hamstrings'],
  },
  'backward-incline-walk': {
    primary: ['quads', 'calves', 'glutes'],
    secondary: ['hamstrings', 'core'],
  },
  'rowing-machine': {
    primary: ['lats', 'traps-upper-back', 'quads', 'hamstrings'],
    secondary: ['glutes', 'biceps', 'forearms', 'core', 'lower-back'],
  },
  'cardio-bike': {
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings', 'calves'],
  },
  elliptical: {
    primary: ['quads', 'glutes', 'calves'],
    secondary: ['hamstrings', 'lats', 'chest', 'front-delts'],
  },
  'curved-treadmill': {
    primary: ['hamstrings', 'glutes', 'calves'],
    secondary: ['quads', 'core'],
  },
  'battle-ropes': {
    primary: ['front-delts', 'forearms', 'core'],
    secondary: ['lats', 'traps-upper-back', 'biceps', 'quads'],
  },
  'endless-rope-pull': {
    primary: ['lats', 'forearms', 'biceps'],
    secondary: ['traps-upper-back', 'rear-delts', 'core'],
  },

  // Bonus Swappable Gym Lifts
  'weighted-dips': {
    primary: ['chest', 'triceps', 'front-delts'],
    secondary: ['core'],
  },
  'bench-dips': {
    primary: ['triceps', 'front-delts'],
    secondary: ['chest'],
  },
  'assisted-dips': {
    primary: ['chest', 'triceps', 'front-delts'],
    secondary: ['core'],
  },
  rdl: {
    primary: ['hamstrings', 'glutes', 'lower-back'],
    secondary: ['traps-upper-back', 'forearms', 'core'],
  },
  'copenhagen-plank': {
    primary: ['adductors', 'core'],
    secondary: ['glutes', 'hip-flexors'],
  },
  'overhead-press': {
    primary: ['front-delts', 'triceps'],
    secondary: ['traps-upper-back', 'chest', 'core'],
  },
  'calf-raises': {
    primary: ['calves'],
    secondary: [],
  },
  'back-extension': {
    primary: ['lower-back', 'glutes'],
    secondary: ['hamstrings', 'core'],
  },
  'pallof-press': {
    primary: ['core'],
    secondary: ['front-delts', 'glutes', 'lower-back'],
  },
  'sled-push': {
    primary: ['quads', 'glutes', 'calves'],
    secondary: ['core', 'chest', 'front-delts', 'hamstrings'],
  },
  'sled-pull': {
    primary: ['quads', 'glutes', 'calves'],
    secondary: ['hamstrings', 'traps-upper-back', 'forearms', 'core'],
  },
  // Isometric Tendon Armor Pack
  'plank-hold': {
    primary: ['core'],
    secondary: ['front-delts', 'glutes', 'quads', 'lower-back'],
  },
  'wall-sit-iso': {
    primary: ['quads', 'glutes'],
    secondary: ['calves', 'core'],
  },
  'lock-off-hold': {
    primary: ['lats', 'biceps', 'forearms'],
    secondary: ['traps-upper-back', 'core'],
  },
  'iso-calf-hold': {
    primary: ['calves'],
    secondary: ['glutes', 'quads'],
  },
  'iso-split-squat-hold': {
    primary: ['quads', 'glutes', 'hip-flexors'],
    secondary: ['adductors', 'hamstrings', 'core'],
  },
  'overhead-db-tricep-ext': {
    primary: ['triceps'],
    secondary: ['front-delts', 'core'],
  },
  'cable-tricep-pushdown': {
    primary: ['triceps'],
    secondary: ['forearms'],
  },
  'db-bicep-curl': {
    primary: ['biceps'],
    secondary: ['forearms'],
  },
  'db-hammer-curl': {
    primary: ['biceps', 'forearms'],
    secondary: [],
  },
  'cable-chest-fly': {
    primary: ['chest'],
    secondary: ['front-delts', 'core'],
  },
  'flat-db-bench-press': {
    primary: ['chest', 'triceps'],
    secondary: ['front-delts'],
  },
};

export interface MuscleHeatEntry {
  muscleId: MuscleId;
  score: number;
  level: 0 | 1 | 2 | 3; // 0 = untargeted, 1 = secondary, 2 = primary, 3 = heavy focus
  primaryExercises: string[];
  secondaryExercises: string[];
}

export function computeBlockMuscleHeat(
  exercises: Array<{ id: string; shortName: string }>
): Record<MuscleId, MuscleHeatEntry> {
  const result = {} as Record<MuscleId, MuscleHeatEntry>;
  const allIds = Object.keys(MUSCLE_META) as MuscleId[];

  for (const id of allIds) {
    result[id] = {
      muscleId: id,
      score: 0,
      level: 0,
      primaryExercises: [],
      secondaryExercises: [],
    };
  }

  for (const ex of exercises) {
    const profile = EXERCISE_MUSCLES[ex.id];
    if (!profile) continue;

    for (const m of profile.primary) {
      result[m].score += 1.0;
      if (!result[m].primaryExercises.includes(ex.shortName)) {
        result[m].primaryExercises.push(ex.shortName);
      }
    }
    for (const m of profile.secondary) {
      result[m].score += 0.45;
      if (
        !result[m].primaryExercises.includes(ex.shortName) &&
        !result[m].secondaryExercises.includes(ex.shortName)
      ) {
        result[m].secondaryExercises.push(ex.shortName);
      }
    }
  }

  for (const id of allIds) {
    const entry = result[id];
    if (entry.score >= 1.8) {
      entry.level = 3;
    } else if (entry.score >= 0.9) {
      entry.level = 2;
    } else if (entry.score > 0) {
      entry.level = 1;
    } else {
      entry.level = 0;
    }
  }

  return result;
}
