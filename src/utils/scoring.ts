import {
  CategorySummary,
  Exercise,
  ExerciseBest,
  ExerciseCategory,
  Profile,
  SetEntry,
  WeightUnit,
  WorkoutSession,
} from '../types';
import { EXERCISE_MAP, EXERCISES } from '../data/exercises';
import { getRankForCR } from '../data/ranks';

const KG_PER_LB = 0.45359237;

export function lbsToDisplay(lbs: number, unit: WeightUnit): number {
  if (unit === 'kg') {
    return Math.round((lbs * KG_PER_LB) * 2) / 2;
  }
  return Math.round(lbs * 2) / 2;
}

export function displayToLbs(val: number, unit: WeightUnit): number {
  if (unit === 'kg') {
    return val / KG_PER_LB;
  }
  return val;
}

export function formatWeight(lbs: number, unit: WeightUnit): string {
  const v = lbsToDisplay(lbs, unit);
  return `${v} ${unit}`;
}

/** Epley E1RM in lbs for a set */
export function computeSetE1RMLbs(
  exercise: Exercise,
  weightLbs: number,
  reps: number,
  bodyweightLbs: number
): number {
  if (reps <= 0) return 0;
  if (exercise.scoringType === 'completion') return 0;
  if (exercise.scoringType === 'reps_only') {
    // Reps-only exercises score on effective rep output (bonus credit if weighted)
    const weightBonus = weightLbs > 0 ? 1 + weightLbs / Math.max(80, bodyweightLbs) : 1;
    return Math.round(reps * weightBonus * 10) / 10;
  }
  if (exercise.scoringType === 'timed_carry') {
    // reps = carry duration in seconds; 30s = 1.0x per-hand weight, 45s = 1.15x, capped at 1.3x
    if (weightLbs <= 0) return 0;
    const durationFactor = Math.min(1.3, 0.7 + (Math.min(reps, 60) / 30) * 0.3);
    return weightLbs * durationFactor;
  }

  const effectiveLoad =
    exercise.scoringType === 'bodyweight_plus' ? bodyweightLbs + weightLbs : weightLbs;

  if (effectiveLoad <= 0) return 0;
  if (reps === 1) return effectiveLoad;
  // Cap Epley rep multiplier cleanly so very high-rep sets don't distort 1RM
  const cappedReps = Math.min(reps, 20);
  return effectiveLoad * (1 + cappedReps / 30);
}

/** Map a metric (BW ratio or rep score) to WoW PvP Current Rating (0 - 3000 CR) */
export function computeExerciseCR(
  exercise: Exercise,
  metricValue: number,
  profile: Profile
): number {
  if (!exercise.standards || metricValue <= 0) return 0;
  const std = exercise.standards[profile.sexStandard];

  const ratio =
    exercise.scoringType === 'reps_only'
      ? metricValue
      : metricValue / Math.max(70, profile.bodyweightLbs);

  const anchors: Array<[number, number]> = [
    [0, 0],
    [std.combatant * 0.45, 550],
    [std.combatant, 1000],
    [std.challenger, 1400],
    [std.rival, 1800],
    [std.duelist, 2100],
    [std.elite, 2300],
    [std.gladiator, 2400],
    [std.r1Gladiator, 2700],
    [std.r1Gladiator * 1.18, 3000],
  ];

  if (ratio >= anchors[anchors.length - 1][0]) {
    return 3000;
  }

  for (let i = 0; i < anchors.length - 1; i++) {
    const [x0, y0] = anchors[i];
    const [x1, y1] = anchors[i + 1];
    if (ratio >= x0 && ratio <= x1) {
      const t = x1 === x0 ? 0 : (ratio - x0) / (x1 - x0);
      return Math.round(y0 + t * (y1 - y0));
    }
  }

  return 0;
}

/** Return exact target display load or reps required for a given rank threshold */
export function getStandardTargetLabel(
  exercise: Exercise,
  thresholdVal: number,
  profile: Profile
): string {
  if (exercise.scoringType === 'reps_only') {
    return `${Math.round(thresholdVal)} reps`;
  }
  const totalLbs = thresholdVal * profile.bodyweightLbs;
  if (exercise.scoringType === 'timed_carry') {
    return `${formatWeight(totalLbs, profile.unit)}/hand (30s)`;
  }
  if (exercise.scoringType === 'bodyweight_plus') {
    const addedLbs = totalLbs - profile.bodyweightLbs;
    if (addedLbs <= 1) {
      return `BW (${Math.max(1, Math.round((totalLbs / profile.bodyweightLbs) * 1))}x1)`;
    }
    return `BW + ${formatWeight(addedLbs, profile.unit)}`;
  }
  return `${formatWeight(totalLbs, profile.unit)} E1RM`;
}

/** Compute best E1RM & CR for every exercise from a profile's workout history */
export function computeExerciseBests(
  sessions: WorkoutSession[],
  profile: Profile
): Record<string, ExerciseBest> {
  const bests: Record<string, ExerciseBest> = {};
  const profileSessions = sessions.filter((s) => s.profileId === profile.id);

  for (const session of profileSessions) {
    for (const logged of session.exercises) {
      const ex = EXERCISE_MAP[logged.exerciseId];
      if (!ex || ex.scoringType === 'completion') continue;

      for (const set of logged.sets) {
        if (!set.completed || set.reps <= 0) continue;
        const e1rm = computeSetE1RMLbs(ex, set.weight, set.reps, profile.bodyweightLbs);
        const cr = computeExerciseCR(ex, e1rm, profile);
        const existing = bests[ex.id];
        if (!existing || cr > existing.cr || (cr === existing.cr && e1rm > existing.bestE1RMLbs)) {
          bests[ex.id] = {
            exerciseId: ex.id,
            bestE1RMLbs: e1rm,
            bestWeightLbs: set.weight,
            bestReps: set.reps,
            cr,
            dateISO: session.dateISO,
          };
        }
      }
    }
  }

  return bests;
}

const RANKED_CATEGORIES: Array<{
  category: Exclude<ExerciseCategory, 'mobility' | 'cardio'>;
  label: string;
}> = [
  { category: 'pull', label: 'Pull Power' },
  { category: 'push', label: 'Push Armor' },
  { category: 'legs', label: 'Legs & Heel-Hook' },
  { category: 'core', label: 'Core Tension' },
  { category: 'forearm', label: 'Forearm Armor' },
];

export function computeArenaSummary(
  sessions: WorkoutSession[],
  profile: Profile
): {
  overallCR: number;
  bests: Record<string, ExerciseBest>;
  categories: CategorySummary[];
  rankedCount: number;
  totalVolumeLbs: number;
  sessionCount: number;
} {
  const bests = computeExerciseBests(sessions, profile);
  const profileSessions = sessions.filter((s) => s.profileId === profile.id);

  const categories: CategorySummary[] = RANKED_CATEGORIES.map(({ category, label }) => {
    const catExercises = EXERCISES.filter(
      (ex) => ex.category === category && ex.scoringType !== 'completion'
    );
    const catBests = catExercises
      .map((ex) => bests[ex.id])
      .filter((b): b is ExerciseBest => Boolean(b))
      .sort((a, b) => b.cr - a.cr);

    // Bracket CR = weighted average of top 2 logged lifts in that bracket (prevents penalty for not logging bonus swaps)
    let cr = 0;
    if (catBests.length === 1) {
      cr = catBests[0].cr;
    } else if (catBests.length >= 2) {
      cr = Math.round(catBests[0].cr * 0.65 + catBests[1].cr * 0.35);
    }

    return {
      category,
      label,
      cr,
      rank: getRankForCR(cr),
      loggedCount: catBests.length,
      totalCount: catExercises.length,
      topExerciseName: catBests[0] ? EXERCISE_MAP[catBests[0].exerciseId]?.shortName : undefined,
    };
  });

  const activeBrackets = categories.filter((c) => c.loggedCount > 0);
  let overallCR = 0;
  if (activeBrackets.length > 0) {
    // Average across logged brackets; gently rewards training multiple brackets (up to full 5-bracket multiplier)
    const avg = activeBrackets.reduce((sum, c) => sum + c.cr, 0) / activeBrackets.length;
    const breadthFactor = 0.82 + 0.18 * (Math.min(activeBrackets.length, 5) / 5);
    overallCR = Math.round(avg * breadthFactor);
  }

  const totalVolumeLbs = profileSessions.reduce((sum, s) => sum + s.totalVolumeLbs, 0);

  return {
    overallCR,
    bests,
    categories,
    rankedCount: Object.keys(bests).length,
    totalVolumeLbs,
    sessionCount: profileSessions.length,
  };
}

export function computeSessionVolumeLbs(
  exercises: Array<{ exerciseId: string; sets: SetEntry[] }>,
  bodyweightLbs: number
): number {
  let vol = 0;
  for (const item of exercises) {
    const ex = EXERCISE_MAP[item.exerciseId];
    if (!ex || ex.scoringType === 'completion') continue;
    for (const s of item.sets) {
      if (!s.completed || s.reps <= 0) continue;
      if (ex.scoringType === 'bodyweight_plus') {
        vol += (bodyweightLbs + s.weight) * s.reps;
      } else if (ex.scoringType === 'timed_carry') {
        // Count both hands across 10-second carry blocks so tonnage stays realistic
        vol += s.weight * 2 * Math.max(1, Math.round(s.reps / 5));
      } else if (ex.scoringType === 'weighted') {
        vol += s.weight * s.reps * (ex.isPerSide ? 2 : 1);
      } else {
        vol += bodyweightLbs * 0.35 * s.reps;
      }
    }
  }
  return Math.round(vol);
}
