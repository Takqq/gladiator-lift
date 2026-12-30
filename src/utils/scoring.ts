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
  const safeLbs = Number.isFinite(lbs) ? lbs : 0;
  const v = lbsToDisplay(safeLbs, unit);
  return `${v} ${unit}`;
}

export function formatSetPerformance(
  exercise: Exercise,
  weightLbs: number,
  reps: number,
  unit: WeightUnit,
  speedMph?: number,
  distanceFt?: number
): string {
  if (exercise.scoringType === 'treadmill_incline') {
    const inc = Number.isFinite(weightLbs) && (weightLbs > 0 || speedMph !== undefined) ? Math.round(weightLbs) : 10;
    const spd = speedMph && speedMph > 0 ? Math.round(speedMph * 10) / 10 : 3.0;
    return `${inc}% @ ${spd} mph · ${reps}m`;
  }
  if (exercise.scoringType === 'machine_level_time') {
    const maxLvl = exercise.maxLevel ?? 7;
    const lvl = Number.isFinite(weightLbs) && weightLbs > 0 ? Math.min(maxLvl, Math.max(1, Math.round(weightLbs))) : 3;
    const mins = Math.round(reps * 10) / 10;
    const ft = distanceFt && distanceFt > 0 ? Math.round(distanceFt) : 0;
    return ft > 0 ? `Lvl ${lvl} · ${ft} ft · ${mins}m` : `Lvl ${lvl} · ${mins}m`;
  }
  if (exercise.scoringType === 'timed_hold') {
    return exercise.durationUnit === 'min' ? `${reps} min` : `${reps}s`;
  }
  if (exercise.scoringType === 'reps_only' || exercise.scoringType === 'completion') {
    return weightLbs > 0 ? `${reps} reps (+${formatWeight(weightLbs, unit)})` : `${reps} reps`;
  }
  if (exercise.scoringType === 'timed_carry') {
    return exercise.isPerSide
      ? `${formatWeight(weightLbs, unit)}/hand × ${reps}s`
      : `${formatWeight(weightLbs, unit)} × ${reps}s`;
  }
  if (exercise.scoringType === 'bodyweight_plus') {
    return weightLbs > 0 ? `BW + ${formatWeight(weightLbs, unit)} × ${reps}` : `BW × ${reps}`;
  }
  if (exercise.scoringType === 'bodyweight_minus') {
    return weightLbs > 0 ? `BW − ${formatWeight(weightLbs, unit)} × ${reps}` : `BW × ${reps}`;
  }
  return `${formatWeight(weightLbs, unit)} × ${reps}`;
}

export function formatSetEntryPerformance(
  exercise: Exercise,
  set: SetEntry,
  unit: WeightUnit
): string {
  if (
    exercise.trackSides &&
    (set.leftReps !== undefined ||
      set.rightReps !== undefined ||
      set.leftWeight !== undefined ||
      set.rightWeight !== undefined ||
      set.leftDone !== undefined ||
      set.rightDone !== undefined)
  ) {
    const lW = set.leftWeight ?? set.weight;
    const rW = set.rightWeight ?? set.weight;
    const lR = set.leftReps ?? set.reps;
    const rR = set.rightReps ?? set.reps;
    if (lW === rW && lR === rR) {
      return `${formatSetPerformance(exercise, lW, lR, unit, set.speedMph)} L+R`;
    }
    const leftStr = formatSetPerformance(exercise, lW, lR, unit, set.speedMph);
    const rightStr = formatSetPerformance(exercise, rW, rR, unit, set.speedMph);
    return `L ${leftStr} / R ${rightStr}`;
  }
  return formatSetPerformance(exercise, set.weight, set.reps, unit, set.speedMph, set.distanceFt);
}

/** Vertical feet climbed on an incline treadmill: speed(mph) * 5280 * (min/60) * (incline/100) */
export function computeTreadmillVerticalFeet(
  inclinePct: number,
  speedMph: number,
  minutes: number
): number {
  if (minutes <= 0 || speedMph <= 0 || inclinePct <= 0) return 0;
  return Math.round(speedMph * minutes * inclinePct * 0.88);
}

/** Non-linear magnetic/friction resistance curve for Levels 1-7 (steep jump at Levels 6-7) */
function getMachineLevelMultiplier(level: number): number {
  const table: Record<number, number> = {
    1: 0.55,
    2: 0.75,
    3: 1.0,
    4: 1.2,
    5: 1.4,
    6: 1.95,
    7: 2.55,
  };
  return table[level] ?? 0.4 + 0.2 * level;
}

/** Epley E1RM in lbs (or raw seconds/minutes/reps/effort for holds, treadmill & reps-only) */
export function computeSetE1RMLbs(
  exercise: Exercise,
  weightLbs: number,
  reps: number,
  bodyweightLbs: number,
  speedMph?: number,
  distanceFt?: number
): number {
  if (reps <= 0 && !(exercise.scoringType === 'machine_level_time' && distanceFt && distanceFt > 0)) {
    return 0;
  }
  if (exercise.scoringType === 'completion') return 0;
  if (exercise.scoringType === 'treadmill_incline') {
    // Effort Index = minutes * (speed / 3.0) * (1 + incline% / 10)
    // Legacy logs with weight=0 and undefined speedMph fall back smoothly to 10% @ 3.0 mph
    const effIncline = speedMph === undefined && weightLbs === 0 ? 10 : Math.max(0, weightLbs);
    const effSpeed = speedMph && speedMph > 0 ? speedMph : 3.0;
    return Math.round(reps * (effSpeed / 3.0) * (1 + effIncline / 10) * 10) / 10;
  }
  if (exercise.scoringType === 'machine_level_time') {
    // Effort Index = (distanceFt / 158 when logged, else minutes) * non-linear level multiplier
    // Lvl 5 = 1.4x (1300 ft -> 2100 CR), Lvl 6 = 1.95x (1000 ft -> 2148 CR), Lvl 7 = 2.55x (1330 ft -> 2700 CR)
    const maxLvl = exercise.maxLevel ?? 7;
    const effLevel = Number.isFinite(weightLbs) && weightLbs > 0 ? Math.min(maxLvl, Math.max(1, Math.round(weightLbs))) : 3;
    const baseUnits = distanceFt && distanceFt > 0 ? distanceFt / 158 : reps;
    return Math.round(baseUnits * getMachineLevelMultiplier(effLevel) * 10) / 10;
  }
  if (exercise.scoringType === 'timed_hold') {
    // Score directly in raw seconds (stretches/tendon holds) or raw minutes (cardio)
    return reps;
  }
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
    exercise.scoringType === 'bodyweight_plus'
      ? bodyweightLbs + weightLbs
      : exercise.scoringType === 'bodyweight_minus'
        ? Math.max(20, bodyweightLbs - weightLbs)
        : weightLbs;

  if (effectiveLoad <= 0) return 0;
  if (reps === 1) return effectiveLoad;
  // Cap Epley rep multiplier cleanly so very high-rep sets don't distort 1RM
  const cappedReps = Math.min(reps, 20);
  return effectiveLoad * (1 + cappedReps / 30);
}

export const COMBATANT_FLOOR_SCALE = 0.78;
export const CHALLENGER_FLOOR_SCALE = 0.92;

/** Map a metric (BW ratio, hold duration, or rep score) to Division Current Rating (0 - 3000 CR) */
export function computeExerciseCR(
  exercise: Exercise,
  metricValue: number,
  profile: Profile
): number {
  if (!exercise.standards || metricValue <= 0) return 0;
  const std = exercise.standards[profile.sexStandard];

  const ratio =
    exercise.scoringType === 'reps_only' ||
    exercise.scoringType === 'timed_hold' ||
    exercise.scoringType === 'treadmill_incline' ||
    exercise.scoringType === 'machine_level_time'
      ? metricValue
      : metricValue / Math.max(70, profile.bodyweightLbs);

  const combatantFloor = std.combatant * COMBATANT_FLOOR_SCALE;
  const challengerFloor = std.challenger * CHALLENGER_FLOOR_SCALE;

  const anchors: Array<[number, number]> = [
    [0, 0],
    [combatantFloor * 0.45, 700],
    [combatantFloor, 1000],
    [challengerFloor, 1400],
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

/** Return exact target display load, duration, or reps required for a given rank threshold */
export function getStandardTargetLabel(
  exercise: Exercise,
  thresholdVal: number,
  profile: Profile
): string {
  if (exercise.scoringType === 'treadmill_incline') {
    const isBackward = exercise.id === 'backward-incline-walk';
    const refSpeed = isBackward ? 2.5 : 3.5;
    const refIncline = 15;
    const factorPerMin = (refSpeed / 3.0) * (1 + refIncline / 10);
    const equivMins = Math.max(1, Math.round(thresholdVal / factorPerMin));
    return `~${equivMins}m @ ${refIncline}% · ${refSpeed} mph`;
  }
  if (exercise.scoringType === 'machine_level_time') {
    const refLevel = thresholdVal >= 17 ? 7 : thresholdVal >= 14 ? 6 : 5;
    const factorPerMin = getMachineLevelMultiplier(refLevel);
    const equivFt = Math.max(100, Math.round(((thresholdVal / factorPerMin) * 158) / 25) * 25);
    return `~${equivFt} ft @ Lvl ${refLevel}`;
  }
  if (exercise.scoringType === 'timed_hold') {
    return exercise.durationUnit === 'min'
      ? `${Math.round(thresholdVal)} min`
      : `${Math.round(thresholdVal)}s hold`;
  }
  if (exercise.scoringType === 'reps_only') {
    return `${Math.round(thresholdVal)} reps`;
  }
  const totalLbs = thresholdVal * profile.bodyweightLbs;
  if (exercise.scoringType === 'timed_carry') {
    return exercise.isPerSide
      ? `${formatWeight(totalLbs, profile.unit)}/hand (30s)`
      : `${formatWeight(totalLbs, profile.unit)} load (30s)`;
  }
  if (exercise.scoringType === 'bodyweight_plus') {
    const addedLbs = totalLbs - profile.bodyweightLbs;
    if (addedLbs <= 1) {
      return `BW (${Math.max(1, Math.round((totalLbs / profile.bodyweightLbs) * 1))}x1)`;
    }
    return `BW + ${formatWeight(addedLbs, profile.unit)}`;
  }
  if (exercise.scoringType === 'bodyweight_minus') {
    const assistLbs = profile.bodyweightLbs - totalLbs;
    if (assistLbs <= 1) {
      return `BW E1RM (0 assist)`;
    }
    return `BW − ${formatWeight(assistLbs, profile.unit)} E1RM`;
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
        if (!set.completed || (set.reps <= 0 && !(ex.scoringType === 'machine_level_time' && set.distanceFt && set.distanceFt > 0))) continue;
        const e1rm = computeSetE1RMLbs(
          ex,
          set.weight,
          set.reps,
          profile.bodyweightLbs,
          set.speedMph,
          set.distanceFt
        );
        const cr = computeExerciseCR(ex, e1rm, profile);
        const existing = bests[ex.id];
        if (!existing || cr > existing.cr || (cr === existing.cr && e1rm > existing.bestE1RMLbs)) {
          bests[ex.id] = {
            exerciseId: ex.id,
            bestE1RMLbs: e1rm,
            bestWeightLbs: set.weight,
            bestReps: set.reps,
            bestSpeedMph: set.speedMph,
            bestDistanceFt: set.distanceFt,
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
  category: ExerciseCategory;
  label: string;
}> = [
  { category: 'pull', label: 'Pull Power' },
  { category: 'push', label: 'Push Armor' },
  { category: 'legs', label: 'Legs Strength' },
  { category: 'core', label: 'Core Tension' },
  { category: 'forearm', label: 'Forearm & Grip' },
  { category: 'tendons', label: 'Tendon Armor' },
  { category: 'mobility', label: 'Mobility & Stretch' },
  { category: 'cardio', label: 'Cardio Engine' },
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
    // Average across logged brackets with a gentle multi-pillar bonus (0.94 -> 1.00 across 5 pillars)
    const avg = activeBrackets.reduce((sum, c) => sum + c.cr, 0) / activeBrackets.length;
    const breadthFactor = 0.94 + 0.06 * (Math.min(activeBrackets.length, 5) / 5);
    overallCR = Math.round(avg * breadthFactor);
  }

  const totalVolumeLbs = profileSessions.reduce(
    (sum, s) =>
      sum +
      (Number.isFinite(s.totalVolumeLbs)
        ? s.totalVolumeLbs
        : computeSessionVolumeLbs(s.exercises, profile.bodyweightLbs)),
    0
  );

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
    if (
      !ex ||
      ex.scoringType === 'completion' ||
      ex.scoringType === 'timed_hold' ||
      ex.scoringType === 'treadmill_incline' ||
      ex.scoringType === 'machine_level_time'
    )
      continue;
    for (const s of item.sets) {
      if (!s.completed || s.reps <= 0) continue;
      if (ex.scoringType === 'bodyweight_plus') {
        vol += (bodyweightLbs + s.weight) * s.reps;
      } else if (ex.scoringType === 'bodyweight_minus') {
        vol += Math.max(20, bodyweightLbs - s.weight) * s.reps;
      } else if (ex.scoringType === 'timed_carry') {
        // Count both hands for per-hand carries, or total sled load for sleds
        const handMult = ex.isPerSide ? 2 : 1;
        vol += s.weight * handMult * Math.max(1, Math.round(s.reps / 5));
      } else if (ex.scoringType === 'weighted') {
        if (ex.trackSides && (s.leftReps !== undefined || s.rightReps !== undefined)) {
          const lW = s.leftWeight ?? s.weight;
          const rW = s.rightWeight ?? s.weight;
          const lR = s.leftReps ?? s.reps;
          const rR = s.rightReps ?? s.reps;
          vol += lW * lR + rW * rR;
        } else {
          vol += s.weight * s.reps * (ex.isPerSide ? 2 : 1);
        }
      } else {
        if (ex.trackSides && (s.leftReps !== undefined || s.rightReps !== undefined)) {
          const lR = s.leftReps ?? s.reps;
          const rR = s.rightReps ?? s.reps;
          vol += bodyweightLbs * 0.35 * ((lR + rR) / 2);
        } else {
          vol += bodyweightLbs * 0.35 * s.reps;
        }
      }
    }
  }
  return Math.round(vol);
}

export interface ExerciseHistoryEntry {
  sessionId: string;
  dateISO: string;
  setsCount: number;
  bestWeightLbs: number;
  bestReps: number;
  bestMetric: number;
  bestDisplay: string;
  cr: number;
}

/** Return chronological (newest-first) past logs for a single exercise for a profile */
export function getExerciseHistory(
  sessions: WorkoutSession[],
  profile: Profile,
  exerciseId: string
): ExerciseHistoryEntry[] {
  const ex = EXERCISE_MAP[exerciseId];
  if (!ex) return [];

  const profileSessions = sessions
    .filter((s) => s.profileId === profile.id)
    .sort((a, b) => b.dateISO.localeCompare(a.dateISO));

  const entries: ExerciseHistoryEntry[] = [];
  for (const sess of profileSessions) {
    const logged = sess.exercises.find((e) => e.exerciseId === exerciseId);
    if (!logged || logged.sets.length === 0) continue;

    let bestMetric = 0;
    let bestW = logged.sets[0].weight;
    let bestR = logged.sets[0].reps;
    let bestSpd = logged.sets[0].speedMph;
    let bestFt = logged.sets[0].distanceFt;
    let bestCR = 0;

    for (const s of logged.sets) {
      if (s.reps <= 0 && !(ex.scoringType === 'machine_level_time' && s.distanceFt && s.distanceFt > 0)) continue;
      const metric = computeSetE1RMLbs(ex, s.weight, s.reps, profile.bodyweightLbs, s.speedMph, s.distanceFt);
      const cr = computeExerciseCR(ex, metric, profile);
      if (cr > bestCR || (cr === bestCR && metric >= bestMetric)) {
        bestCR = cr;
        bestMetric = metric;
        bestW = s.weight;
        bestR = s.reps;
        bestSpd = s.speedMph;
        bestFt = s.distanceFt;
      }
    }

    entries.push({
      sessionId: sess.id,
      dateISO: sess.dateISO,
      setsCount: logged.sets.length,
      bestWeightLbs: bestW,
      bestReps: bestR,
      bestMetric,
      bestDisplay: formatSetPerformance(ex, bestW, bestR, profile.unit, bestSpd, bestFt),
      cr: bestCR,
    });
  }

  return entries;
}

/** Format improvement delta between an old metric/set and a new metric/set */
export function formatImprovementDelta(
  exercise: Exercise,
  prevWeightLbs: number,
  prevReps: number,
  prevMetric: number,
  newWeightLbs: number,
  newReps: number,
  newMetric: number,
  unit: WeightUnit,
  prevDistanceFt?: number,
  newDistanceFt?: number
): string | null {
  if (newMetric <= prevMetric) return null;
  if (exercise.scoringType === 'treadmill_incline') {
    const pctGain = Math.round(((newMetric - prevMetric) / Math.max(1, prevMetric)) * 100);
    return pctGain > 0 ? `+${pctGain}% climb output` : 'New PR';
  }
  if (exercise.scoringType === 'machine_level_time') {
    const ftDiff =
      newDistanceFt && prevDistanceFt ? Math.round(newDistanceFt - prevDistanceFt) : 0;
    if (ftDiff > 0) return `+${ftDiff} ft pulled`;
    const pctGain = Math.round(((newMetric - prevMetric) / Math.max(1, prevMetric)) * 100);
    return pctGain > 0 ? `+${pctGain}% rope output` : 'New PR';
  }
  if (exercise.scoringType === 'timed_hold') {
    const diff = Math.round(newReps - prevReps);
    if (diff <= 0) return null;
    return exercise.durationUnit === 'min' ? `+${diff} min` : `+${diff}s`;
  }
  if (exercise.scoringType === 'reps_only') {
    const diff = Math.round(newReps - prevReps);
    return diff > 0 ? `+${diff} reps` : `+${Math.round(newMetric - prevMetric)} score`;
  }
  if (exercise.scoringType === 'timed_carry') {
    const wDiff = lbsToDisplay(newWeightLbs, unit) - lbsToDisplay(prevWeightLbs, unit);
    const tDiff = Math.round(newReps - prevReps);
    if (wDiff > 0) return exercise.isPerSide ? `+${wDiff} ${unit}/hand` : `+${wDiff} ${unit}`;
    if (tDiff > 0) return `+${tDiff}s`;
    return 'New PR';
  }
  if (exercise.scoringType === 'bodyweight_minus') {
    const assistDrop = lbsToDisplay(prevWeightLbs, unit) - lbsToDisplay(newWeightLbs, unit);
    const rDiff = Math.round(newReps - prevReps);
    if (assistDrop > 0) return `−${assistDrop} ${unit} assist`;
    if (rDiff > 0) return `+${rDiff} reps`;
    return 'New PR';
  }
  const wDiff = lbsToDisplay(newWeightLbs, unit) - lbsToDisplay(prevWeightLbs, unit);
  const rDiff = Math.round(newReps - prevReps);
  if (wDiff > 0) return `+${wDiff} ${unit}`;
  if (rDiff > 0) return `+${rDiff} reps`;
  const e1rmDiff = Math.round(lbsToDisplay(newMetric - prevMetric, unit));
  return e1rmDiff > 0 ? `+${e1rmDiff} ${unit} E1RM` : 'New PR';
}

/** Return Monday 00:00 local-time key (YYYY-MM-DD) for a given date */
function getWeekStartKey(d: Date): string {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  copy.setDate(copy.getDate() - diffToMon);
  return `${copy.getFullYear()}-${String(copy.getMonth() + 1).padStart(2, '0')}-${String(copy.getDate()).padStart(2, '0')}`;
}

export interface ConsistencyStats {
  thisWeekCount: number;
  weekStreak: number;
}

/** Compute sessions completed this week (Mon-Sun) and consecutive active week streak */
export function computeConsistencyStats(
  sessions: WorkoutSession[],
  profileId: string
): ConsistencyStats {
  const mine = sessions.filter((s) => s.profileId === profileId);
  if (mine.length === 0) return { thisWeekCount: 0, weekStreak: 0 };

  const now = new Date();
  const currentWeekKey = getWeekStartKey(now);
  const weekCounts = new Map<string, number>();
  for (const s of mine) {
    const dt = new Date(s.dateISO);
    if (Number.isNaN(dt.getTime())) continue;
    const wk = getWeekStartKey(dt);
    weekCounts.set(wk, (weekCounts.get(wk) ?? 0) + 1);
  }

  const thisWeekCount = weekCounts.get(currentWeekKey) ?? 0;

  // Count consecutive weeks with >=1 workout (allow current week to be in-progress if last week was active)
  let streak = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (thisWeekCount === 0) {
    cursor.setDate(cursor.getDate() - 7);
  }
  while (true) {
    const wk = getWeekStartKey(cursor);
    if ((weekCounts.get(wk) ?? 0) > 0) {
      streak++;
      cursor.setDate(cursor.getDate() - 7);
    } else {
      break;
    }
  }

  return { thisWeekCount, weekStreak: streak };
}

/** Crisp per-side barbell plate loader math (45 lb / 20 kg Olympic bar) */
export function formatBarbellPlates(totalLbs: number, unit: WeightUnit): string | null {
  if (unit === 'kg') {
    const totalKg = lbsToDisplay(totalLbs, 'kg');
    if (totalKg < 20) return null;
    if (totalKg === 20) return 'Empty 20 kg bar';
    let perSide = Math.round(((totalKg - 20) / 2) * 4) / 4;
    const plates = [25, 20, 15, 10, 5, 2.5, 1.25];
    const picked: number[] = [];
    for (const p of plates) {
      while (perSide >= p - 0.01 && picked.length < 7) {
        picked.push(p);
        perSide = Math.round((perSide - p) * 100) / 100;
      }
    }
    return picked.length > 0 ? `20 kg bar + ${picked.join(' + ')} / side` : 'Empty 20 kg bar';
  }

  const total = lbsToDisplay(totalLbs, 'lbs');
  if (total < 45) return null;
  if (total === 45) return 'Empty 45 lb bar';
  let perSide = Math.round(((total - 45) / 2) * 4) / 4;
  const plates = [45, 35, 25, 10, 5, 2.5];
  const picked: number[] = [];
  for (const p of plates) {
    while (perSide >= p - 0.01 && picked.length < 7) {
      picked.push(p);
      perSide = Math.round((perSide - p) * 100) / 100;
    }
  }
  return picked.length > 0 ? `45 lb bar + ${picked.join(' + ')} / side` : 'Empty 45 lb bar';
}
