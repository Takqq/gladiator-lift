import { BlockPhase, TrainingLevel } from '../types';
import { EXERCISE_MAP, getExerciseDifficulty, getPresetExerciseIds } from './exercises';

export interface WorkoutProfileTemplate {
  id: string;
  name: string;
  badge: string;
  estMinutes: number;
  tagline: string;
  primaryPhase: BlockPhase;
  blocks?: {
    mobility?: string[];
    strength?: string[];
    cardio?: string[];
  };
  useClassicSplit?: boolean;
  adaptToBeginnerLevel?: boolean;
}

export const WORKOUT_PROFILES: WorkoutProfileTemplate[] = [
  {
    id: 'keep-it-simple',
    name: 'Keep It Simple · The Big 3',
    badge: 'Big 3',
    estMinutes: 10,
    tagline: 'Dead Hangs · Plank Hold · Wall Sit Iso',
    primaryPhase: 'strength',
    blocks: {
      strength: ['dead-hang', 'plank-hold', 'wall-sit-iso'],
    },
  },
  {
    id: 'steel-cable-tendons',
    name: 'Steel Cable Tendons',
    badge: 'Tendons',
    estMinutes: 30,
    tagline: 'Heavy isometrics & long-range joint armor',
    primaryPhase: 'strength',
    blocks: {
      mobility: ['forearm-floor-stretch', 'couch-stretch'],
      strength: [
        'dead-hang',
        'lock-off-hold',
        'wall-sit-iso',
        'iso-split-squat-hold',
        'iso-calf-hold',
        'copenhagen-plank',
      ],
    },
  },
  {
    id: 'calisthenics',
    name: 'Calisthenics',
    badge: 'Bodyweight',
    estMinutes: 35,
    tagline: 'Zero-machine bars, dips, levers & bodyweight control',
    primaryPhase: 'strength',
    adaptToBeginnerLevel: true,
    blocks: {
      mobility: ['scap-shrugs-warmup', 'deep-squat-hold'],
      strength: [
        'pull-ups',
        'weighted-dips',
        'incline-pushup',
        'planche-lean',
        'hanging-leg-raise',
        'atg-split-squat',
      ],
    },
  },
  {
    id: 'real-world-strength',
    name: 'Real-World Strength Practicality',
    badge: 'Functional',
    estMinutes: 40,
    tagline: 'Loaded carries, sleds, hinges & overhead power',
    primaryPhase: 'strength',
    blocks: {
      mobility: ['worlds-greatest-stretch', 'hip-90-90'],
      strength: [
        'farmers-carry',
        'sled-push',
        'sled-pull',
        'rdl',
        'single-arm-db-row',
        'overhead-press',
      ],
    },
  },
  {
    id: 'climber-training',
    name: 'Climber Training',
    badge: 'Climbing',
    estMinutes: 40,
    tagline: 'Pull power, 90° lock-offs, 6-deg forearms & endless rope',
    primaryPhase: 'strength',
    adaptToBeginnerLevel: true,
    blocks: {
      mobility: ['scap-shrugs-warmup', 'forearm-floor-stretch', 'seated-hip-flips'],
      strength: [
        'pull-ups',
        'lock-off-hold',
        'scapular-shrugs',
        'forearm-armor',
        'reverse-wrist-curl',
        'dragon-flag',
      ],
      cardio: ['endless-rope-pull'],
    },
  },
  {
    id: 'all-body-workout',
    name: 'All-Body Workout',
    badge: 'Full Body',
    estMinutes: 40,
    tagline: 'Balanced pull, push, legs & core in one session',
    primaryPhase: 'strength',
    blocks: {
      mobility: ['worlds-greatest-stretch', 'chest-stretch'],
      strength: [
        'lat-pulldown',
        'incline-db-bench',
        'bulgarian-split-squat',
        'hip-thrust',
        'pallof-press',
        'plank-hold',
      ],
    },
  },
  {
    id: 'new-to-gym',
    name: 'New to Gym',
    badge: 'Beginner',
    estMinutes: 30,
    tagline: 'Simple, approachable machines & core basics',
    primaryPhase: 'strength',
    blocks: {
      mobility: ['chest-stretch', 'hip-flexor-stretch'],
      strength: [
        'lat-pulldown',
        'incline-pushup',
        'goblet-split-squat',
        'plank-hold',
        'dead-hang',
      ],
      cardio: ['incline-walk'],
    },
  },
  {
    id: 'mobility-flexibility',
    name: 'Mobility & Flexibility',
    badge: 'Mobility',
    estMinutes: 20,
    tagline: 'Toe-touch hamstrings, deep hips, shoulders & posture',
    primaryPhase: 'mobility',
    blocks: {
      mobility: [
        'toe-tuck-hamstring-stretch',
        'elephant-walks',
        'couch-stretch',
        'pancake-stretch',
        'figure-4-stretch',
        'seated-hip-flips',
        'neck-hump-stretch',
        'chest-stretch',
      ],
    },
  },
  {
    id: 'upper-chest-arms',
    name: 'Upper Body, Chest & Arms',
    badge: 'Chest & Arms',
    estMinutes: 35,
    tagline: 'Bench, chest flys, biceps, overhead triceps & hammer curls',
    primaryPhase: 'strength',
    blocks: {
      mobility: ['chest-stretch', 'forearm-floor-stretch'],
      strength: [
        'flat-db-bench-press',
        'single-arm-db-row',
        'cable-chest-fly',
        'db-bicep-curl',
        'overhead-db-tricep-ext',
        'db-hammer-curl',
      ],
    },
  },
  {
    id: 'knees-hips-posture',
    name: 'Bulletproof Knees, Hips & Posture',
    badge: 'Longevity',
    estMinutes: 30,
    tagline: 'Joint-friendly knee armor, glutes & upper-back reset',
    primaryPhase: 'strength',
    blocks: {
      mobility: ['neck-hump-stretch', 'couch-stretch', 'figure-4-stretch'],
      strength: [
        'patrick-step-down',
        'tibialis-raise',
        'wall-sit-iso',
        'face-pulls',
        'external-rotation',
        'dead-bug',
      ],
      cardio: ['backward-incline-walk'],
    },
  },
  {
    id: 'conditioning-engine',
    name: 'Conditioning & Rope Engine',
    badge: 'Cardio',
    estMinutes: 25,
    tagline: 'Endless rope pulls, battle ropes & steep incline climb',
    primaryPhase: 'cardio',
    blocks: {
      mobility: ['worlds-greatest-stretch'],
      cardio: ['endless-rope-pull', 'battle-ropes', 'incline-walk'],
    },
  },
  {
    id: 'classic-split',
    name: 'Classic Day A / Day B Split',
    badge: 'Split',
    estMinutes: 35,
    tagline: 'Standard Day A (Pull & Core) or Day B (Push & Legs) lineup',
    primaryPhase: 'strength',
    useClassicSplit: true,
  },
];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function getSiblingIds(id: string): string[] {
  const ex = EXERCISE_MAP[id];
  if (!ex) return [id];
  const ids = [id];
  if (ex.beginnerAltId) ids.push(ex.beginnerAltId);
  if (ex.rxUpgradeId) ids.push(ex.rxUpgradeId);
  return ids;
}

export function resolveProfileExerciseIds(
  ids: string[],
  level: TrainingLevel,
  adaptToBeginner = false
): string[] {
  const result: string[] = [];
  const used = new Set<string>();

  for (const rawId of ids) {
    const rawEx = EXERCISE_MAP[rawId];
    if (!rawEx) continue;

    const candidateId =
      adaptToBeginner && level === 'beginner' && rawEx.beginnerAltId && EXERCISE_MAP[rawEx.beginnerAltId]
        ? rawEx.beginnerAltId
        : rawId;

    if (used.has(candidateId)) continue;
    result.push(candidateId);
    for (const famId of getSiblingIds(candidateId)) used.add(famId);
    for (const famId of getSiblingIds(rawId)) used.add(famId);
  }

  return result;
}

export function resolveWorkoutProfileBlocks(
  template: WorkoutProfileTemplate,
  level: TrainingLevel,
  strengthDay: 'dayA' | 'dayB'
): { mobility: string[]; strength: string[]; cardio: string[] } {
  if (template.useClassicSplit) {
    return {
      mobility: [],
      strength: getPresetExerciseIds(strengthDay, level),
      cardio: [],
    };
  }
  return {
    mobility: template.blocks?.mobility ? template.blocks.mobility.filter((id) => Boolean(EXERCISE_MAP[id])) : [],
    strength: template.blocks?.strength
      ? resolveProfileExerciseIds(template.blocks.strength, level, template.adaptToBeginnerLevel)
      : [],
    cardio: template.blocks?.cardio ? template.blocks.cardio.filter((id) => Boolean(EXERCISE_MAP[id])) : [],
  };
}

export type WorkoutGoalId =
  | 'full_body'
  | 'pull_back'
  | 'push_chest'
  | 'arms_forearms'
  | 'legs_glutes'
  | 'tendons'
  | 'climbing'
  | 'calisthenics'
  | 'functional'
  | 'mobility';

export const WORKOUT_GOAL_META: Array<{ id: WorkoutGoalId; label: string; shortLabel: string }> = [
  { id: 'full_body', label: 'Full Body', shortLabel: 'Full Body' },
  { id: 'pull_back', label: 'Pull & Back', shortLabel: 'Pull' },
  { id: 'push_chest', label: 'Push & Chest', shortLabel: 'Chest' },
  { id: 'arms_forearms', label: 'Arms & Forearms', shortLabel: 'Arms' },
  { id: 'legs_glutes', label: 'Legs & Glutes', shortLabel: 'Legs' },
  { id: 'tendons', label: 'Tendon Armor', shortLabel: 'Tendons' },
  { id: 'climbing', label: 'Climbing & Grip', shortLabel: 'Climbing' },
  { id: 'calisthenics', label: 'Calisthenics', shortLabel: 'Calisthenics' },
  { id: 'functional', label: 'Real-World Strength', shortLabel: 'Functional' },
  { id: 'mobility', label: 'Mobility & Flex', shortLabel: 'Mobility' },
];

export interface WorkoutBuilderAnswers {
  durationMin: 15 | 25 | 35 | 45 | 60 | 75;
  goals: WorkoutGoalId[];
  setsPerExercise: 2 | 3 | 4;
  restSec: 60 | 90 | 135 | 180;
  level: TrainingLevel;
  includeWarmup: boolean;
  includeCardio: boolean;
}

export interface GeneratedWorkoutPlan {
  blocks: {
    mobility: string[];
    strength: string[];
    cardio: string[];
  };
  primaryPhase: BlockPhase;
  setsPerExercise: 2 | 3 | 4;
  restSec: 60 | 90 | 135 | 180;
  cardioMinutesByExId: Record<string, number>;
  estMinutes: number;
  label: string;
  summaryText: string;
}

const PURE_MOBILITY_POOL = [
  'toe-tuck-hamstring-stretch',
  'couch-stretch',
  'pancake-stretch',
  'figure-4-stretch',
  'seated-hip-flips',
  'neck-hump-stretch',
  'chest-stretch',
  'lat-stretch',
  'elephant-walks',
  'hip-90-90',
  'thoracic-open-book',
  'forearm-floor-stretch',
  'deep-squat-hold',
];

const UPPER_WARMUP_POOL = [
  'scap-shrugs-warmup',
  'chest-stretch',
  'forearm-floor-stretch',
  'neck-hump-stretch',
  'thoracic-open-book',
];

const LOWER_WARMUP_POOL = [
  'worlds-greatest-stretch',
  'couch-stretch',
  'hip-90-90',
  'toe-tuck-hamstring-stretch',
  'figure-4-stretch',
];

const FULL_WARMUP_POOL = [
  'worlds-greatest-stretch',
  'chest-stretch',
  'forearm-floor-stretch',
  'couch-stretch',
  'scap-shrugs-warmup',
];

const GOAL_STRENGTH_POOLS: Record<Exclude<WorkoutGoalId, 'mobility'>, string[]> = {
  full_body: [
    'lat-pulldown',
    'incline-db-bench',
    'goblet-split-squat',
    'single-arm-db-row',
    'hip-thrust',
    'overhead-press',
    'rdl',
    'plank-hold',
    'dead-hang',
  ],
  pull_back: [
    'pull-ups',
    'single-arm-db-row',
    'lat-pulldown',
    'cable-scap-pull',
    'scapular-shrugs',
    'lock-off-hold',
    'db-hammer-curl',
    'back-extension',
  ],
  push_chest: [
    'incline-db-bench',
    'flat-db-bench-press',
    'weighted-dips',
    'overhead-press',
    'cable-chest-fly',
    'overhead-db-tricep-ext',
    'face-pulls',
    'incline-pushup',
  ],
  arms_forearms: [
    'db-bicep-curl',
    'overhead-db-tricep-ext',
    'db-hammer-curl',
    'cable-tricep-pushdown',
    'forearm-armor',
    'reverse-wrist-curl',
    'farmers-carry',
  ],
  legs_glutes: [
    'bulgarian-split-squat',
    'rdl',
    'hip-thrust',
    'goblet-split-squat',
    'hamstring-curl',
    'calf-raises',
    'sled-push',
    'wall-sit-iso',
  ],
  tendons: [
    'dead-hang',
    'wall-sit-iso',
    'lock-off-hold',
    'iso-split-squat-hold',
    'atg-split-squat',
    'iso-calf-hold',
    'copenhagen-plank',
    'patrick-step-down',
    'tibialis-raise',
    'reverse-nordic',
  ],
  climbing: [
    'pull-ups',
    'dead-hang',
    'lock-off-hold',
    'scapular-shrugs',
    'forearm-armor',
    'hanging-leg-raise',
    'reverse-wrist-curl',
    'dragon-flag',
  ],
  calisthenics: [
    'pull-ups',
    'weighted-dips',
    'incline-pushup',
    'hanging-leg-raise',
    'plank-hold',
    'planche-lean',
    'atg-split-squat',
    'dead-hang',
  ],
  functional: [
    'farmers-carry',
    'sled-push',
    'sled-pull',
    'rdl',
    'overhead-press',
    'single-arm-db-row',
    'pallof-press',
    'plank-hold',
  ],
};

function formatRestLabel(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function generateCustomWorkout(answers: WorkoutBuilderAnswers): GeneratedWorkoutPlan {
  const goals: WorkoutGoalId[] = answers.goals.length > 0 ? answers.goals : ['full_body'];
  const isPureMobility = goals.length === 1 && goals[0] === 'mobility';

  if (isPureMobility) {
    const count = clamp(Math.round(answers.durationMin / 2.5), 4, 11);
    const mobilityIds = PURE_MOBILITY_POOL.filter((id) => Boolean(EXERCISE_MAP[id])).slice(0, count);
    const estMinutes = Math.round(mobilityIds.length * 2.5);
    return {
      blocks: { mobility: mobilityIds, strength: [], cardio: [] },
      primaryPhase: 'mobility',
      setsPerExercise: answers.setsPerExercise,
      restSec: answers.restSec,
      cardioMinutesByExId: {},
      estMinutes,
      label: `Custom ${answers.durationMin}m · Mobility & Flex`,
      summaryText: `~${estMinutes} min · ${mobilityIds.length} Mobility Stretches`,
    };
  }

  const strengthGoals = goals.filter((g): g is Exclude<WorkoutGoalId, 'mobility'> => g !== 'mobility');
  const wantsExtraMobility = goals.includes('mobility');

  const upperBias = strengthGoals.every(
    (g) => g === 'pull_back' || g === 'push_chest' || g === 'arms_forearms' || g === 'climbing'
  );
  const lowerBias = strengthGoals.every((g) => g === 'legs_glutes');

  const warmupBase = upperBias ? UPPER_WARMUP_POOL : lowerBias ? LOWER_WARMUP_POOL : FULL_WARMUP_POOL;
  const warmupCount = answers.includeWarmup ? (answers.durationMin >= 45 ? 3 : 2) : 0;
  const extraMobCount = wantsExtraMobility ? 2 : 0;
  const totalMobCount = Math.min(PURE_MOBILITY_POOL.length, warmupCount + extraMobCount);
  const mobilityIds: string[] = [];
  const mobUsed = new Set<string>();
  for (const id of [...warmupBase, ...PURE_MOBILITY_POOL]) {
    if (mobilityIds.length >= totalMobCount) break;
    if (!EXERCISE_MAP[id] || mobUsed.has(id)) continue;
    mobilityIds.push(id);
    mobUsed.add(id);
  }
  const warmupMin = mobilityIds.length * 2;

  const cardioIds: string[] = [];
  const cardioMinutesByExId: Record<string, number> = {};
  let cardioMin = 0;
  if (answers.includeCardio) {
    cardioMin = answers.durationMin >= 60 ? 12 : 8;
    const pickedCardio =
      strengthGoals.includes('climbing') ||
      strengthGoals.includes('pull_back') ||
      strengthGoals.includes('arms_forearms')
        ? 'endless-rope-pull'
        : strengthGoals.includes('tendons') || strengthGoals.includes('legs_glutes')
          ? 'backward-incline-walk'
          : 'incline-walk';
    if (EXERCISE_MAP[pickedCardio]) {
      cardioIds.push(pickedCardio);
      cardioMinutesByExId[pickedCardio] = pickedCardio === 'endless-rope-pull' ? 3.5 : cardioMin;
      if (pickedCardio === 'endless-rope-pull') {
        cardioMin = 5;
      }
    }
  }

  const strengthBudgetSec = Math.max(360, (answers.durationMin - warmupMin - cardioMin) * 60);
  const secPerEx = answers.setsPerExercise * (45 + answers.restSec) + 30;
  const targetStrengthCount = clamp(Math.round(strengthBudgetSec / secPerEx), 2, 8);

  // Build level-adjusted candidate pools per goal
  const adjustedPools: string[][] = strengthGoals.map((goal) => {
    const rawPool = GOAL_STRENGTH_POOLS[goal];
    return rawPool
      .map((id) => {
        if (
          goal === 'full_body' &&
          answers.level !== 'beginner'
        ) {
          if (id === 'lat-pulldown') return 'pull-ups';
          if (id === 'goblet-split-squat') return 'bulgarian-split-squat';
        }
        return id;
      })
      .map((id) => {
        const ex = EXERCISE_MAP[id];
        if (!ex) return '';
        if (answers.level === 'beginner') {
          if (ex.beginnerAltId && EXERCISE_MAP[ex.beginnerAltId]) {
            return ex.beginnerAltId;
          }
          if (getExerciseDifficulty(ex) === 'advanced') {
            return '';
          }
        }
        return id;
      })
      .filter((id) => Boolean(id && EXERCISE_MAP[id]));
  });

  // Round-robin pick across selected goals while preventing duplicate/sibling collisions
  const strengthIds: string[] = [];
  const usedFamily = new Set<string>();
  const cursors = adjustedPools.map(() => 0);
  let madeProgress = true;

  while (strengthIds.length < targetStrengthCount && madeProgress) {
    madeProgress = false;
    for (let pIdx = 0; pIdx < adjustedPools.length; pIdx++) {
      if (strengthIds.length >= targetStrengthCount) break;
      const pool = adjustedPools[pIdx];
      while (cursors[pIdx] < pool.length) {
        const id = pool[cursors[pIdx]++];
        const fam = getSiblingIds(id);
        if (fam.some((f) => usedFamily.has(f))) continue;
        strengthIds.push(id);
        for (const f of fam) usedFamily.add(f);
        madeProgress = true;
        break;
      }
    }
  }

  // Fallback fill from full_body if a tight beginner pool had fewer than targetStrengthCount
  if (strengthIds.length < targetStrengthCount) {
    for (const rawId of GOAL_STRENGTH_POOLS.full_body) {
      if (strengthIds.length >= targetStrengthCount) break;
      const ex = EXERCISE_MAP[rawId];
      if (!ex) continue;
      const id =
        answers.level === 'beginner' && ex.beginnerAltId && EXERCISE_MAP[ex.beginnerAltId]
          ? ex.beginnerAltId
          : rawId;
      if (answers.level === 'beginner' && getExerciseDifficulty(EXERCISE_MAP[id]) === 'advanced') {
        continue;
      }
      const fam = getSiblingIds(id);
      if (fam.some((f) => usedFamily.has(f))) continue;
      strengthIds.push(id);
      for (const f of fam) usedFamily.add(f);
    }
  }

  const estMinutes = Math.max(
    10,
    Math.round(warmupMin + (strengthIds.length * secPerEx) / 60 + cardioMin)
  );

  const goalNames = goals
    .map((g) => WORKOUT_GOAL_META.find((m) => m.id === g)?.shortLabel ?? g)
    .join(' + ');

  const summaryParts: string[] = [];
  if (mobilityIds.length > 0) summaryParts.push(`${mobilityIds.length} Warmup`);
  if (strengthIds.length > 0) {
    summaryParts.push(`${strengthIds.length} Strength (${answers.setsPerExercise}× · ${formatRestLabel(answers.restSec)} rest)`);
  }
  if (cardioIds.length > 0) summaryParts.push(`${cardioIds.length} Cardio`);

  return {
    blocks: {
      mobility: mobilityIds,
      strength: strengthIds,
      cardio: cardioIds,
    },
    primaryPhase: 'strength',
    setsPerExercise: answers.setsPerExercise,
    restSec: answers.restSec,
    cardioMinutesByExId,
    estMinutes,
    label: `Custom ${answers.durationMin}m · ${goalNames}`,
    summaryText: `~${estMinutes} min · ${summaryParts.join(' + ')}`,
  };
}
