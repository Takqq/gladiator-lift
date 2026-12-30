import { AppState, BlockPhase, Profile, SetEntry, TrainingLevel, WorkoutSession } from '../types';

const STORAGE_KEY = 'gladiator_lift_state_v1';
const DRAFT_KEY_PREFIX = 'gladiator_lift_active_draft_v1_';

const DEPRECATED_EXERCISE_ID_MAP: Record<string, string> = {
  'shoulder-dislocates': 'chest-stretch',
  'wrist-circles': 'forearm-floor-stretch',
};

function mapExerciseId(id: string): string {
  return DEPRECATED_EXERCISE_ID_MAP[id] ?? id;
}

function migrateDraftExercises(list: DraftExercise[]): DraftExercise[] {
  const seen = new Set<string>();
  const out: DraftExercise[] = [];
  for (const item of list) {
    const mappedId = mapExerciseId(item.exerciseId);
    if (seen.has(mappedId)) continue;
    seen.add(mappedId);
    out.push(mappedId === item.exerciseId ? item : { ...item, exerciseId: mappedId });
  }
  return out;
}

function migrateSessions(sessions: WorkoutSession[]): WorkoutSession[] {
  return sessions.map((s) => {
    if (!Array.isArray(s.exercises)) return s;
    const hasDeprecated = s.exercises.some((ex) => ex.exerciseId in DEPRECATED_EXERCISE_ID_MAP);
    if (!hasDeprecated) return s;
    return {
      ...s,
      exercises: s.exercises.map((ex) => ({
        ...ex,
        exerciseId: mapExerciseId(ex.exerciseId),
      })),
    };
  });
}

export type BlockDraftKey = 'mobility' | 'dayA' | 'dayB' | 'cardio';

export interface DraftExercise {
  exerciseId: string;
  sets: SetEntry[];
}

export interface PersistedWorkoutDraft {
  draftVersion?: number;
  profileId: string;
  trainingLevel: TrainingLevel;
  activeBlock: BlockDraftKey;
  strengthDay: 'dayA' | 'dayB';
  blocks: Record<BlockDraftKey, DraftExercise[]>;
  clockBaseSec: number;
  clockStartedAtMs: number | null;
  restEndsAtMs: number | null;
  strengthRestSecOverride?: number;
  loadedProfileName?: string;
  collapsedIds?: Record<string, boolean>;
  notes: string;
  updatedAtMs: number;
}

export const DEFAULT_BLOCK_ORDER: BlockPhase[] = ['mobility', 'strength', 'cardio'];

export function normalizeBlockOrder(raw: unknown): BlockPhase[] {
  if (!Array.isArray(raw) || raw.length !== 3) {
    return [...DEFAULT_BLOCK_ORDER];
  }
  const valid: BlockPhase[] = [];
  for (const item of raw) {
    if (
      (item === 'mobility' || item === 'strength' || item === 'cardio') &&
      !valid.includes(item)
    ) {
      valid.push(item);
    }
  }
  return valid.length === 3 ? valid : [...DEFAULT_BLOCK_ORDER];
}

export function normalizeTrainingLevel(raw: unknown, fallback: TrainingLevel = 'intermediate'): TrainingLevel {
  if (raw === 'beginner' || raw === 'intermediate' || raw === 'advanced') {
    return raw;
  }
  // Legacy 'standard' / 'rx' profiles map cleanly to 'advanced' (preserving their exact full lineup)
  if (raw === 'standard' || raw === 'rx') {
    return 'advanced';
  }
  return fallback;
}

export function loadWorkoutDraft(profileId: string): PersistedWorkoutDraft | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_KEY_PREFIX}${profileId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkoutDraft>;
    if (
      !parsed ||
      parsed.profileId !== profileId ||
      !parsed.blocks ||
      !Array.isArray(parsed.blocks.mobility) ||
      !Array.isArray(parsed.blocks.dayA) ||
      !Array.isArray(parsed.blocks.dayB) ||
      !Array.isArray(parsed.blocks.cardio)
    ) {
      return null;
    }
    // Migrate unstarted legacy v1 auto-populated drafts cleanly to a fresh empty day
    const isLegacyV1 = !parsed.draftVersion || parsed.draftVersion < 2;
    if (isLegacyV1) {
      const hasCompletedSets = (['mobility', 'dayA', 'dayB', 'cardio'] as BlockDraftKey[]).some(
        (key) =>
          parsed.blocks![key].some((ex) => Array.isArray(ex.sets) && ex.sets.some((s) => s.completed))
      );
      const hasActiveClock =
        (typeof parsed.clockBaseSec === 'number' && parsed.clockBaseSec > 0) ||
        typeof parsed.clockStartedAtMs === 'number';
      if (!hasCompletedSets && !hasActiveClock) {
        return null;
      }
    }

    const rawCollapsed = parsed.collapsedIds;
    const collapsedIds: Record<string, boolean> = {};
    if (rawCollapsed && typeof rawCollapsed === 'object') {
      for (const [k, v] of Object.entries(rawCollapsed)) {
        if (v === true) collapsedIds[mapExerciseId(k)] = true;
      }
    }

    const migratedBlocks: Record<BlockDraftKey, DraftExercise[]> = {
      mobility: migrateDraftExercises(parsed.blocks.mobility),
      dayA: migrateDraftExercises(parsed.blocks.dayA),
      dayB: migrateDraftExercises(parsed.blocks.dayB),
      cardio: migrateDraftExercises(parsed.blocks.cardio),
    };

    return {
      draftVersion: parsed.draftVersion ?? 2,
      profileId,
      trainingLevel: normalizeTrainingLevel(parsed.trainingLevel, 'advanced'),
      activeBlock:
        parsed.activeBlock === 'mobility' ||
        parsed.activeBlock === 'dayA' ||
        parsed.activeBlock === 'dayB' ||
        parsed.activeBlock === 'cardio'
          ? parsed.activeBlock
          : 'dayA',
      strengthDay: parsed.strengthDay === 'dayB' ? 'dayB' : 'dayA',
      blocks: migratedBlocks,
      clockBaseSec: typeof parsed.clockBaseSec === 'number' && parsed.clockBaseSec >= 0 ? parsed.clockBaseSec : 0,
      clockStartedAtMs: typeof parsed.clockStartedAtMs === 'number' ? parsed.clockStartedAtMs : null,
      restEndsAtMs: typeof parsed.restEndsAtMs === 'number' ? parsed.restEndsAtMs : null,
      strengthRestSecOverride:
        typeof parsed.strengthRestSecOverride === 'number' &&
        parsed.strengthRestSecOverride >= 15 &&
        parsed.strengthRestSecOverride <= 600
          ? Math.round(parsed.strengthRestSecOverride)
          : undefined,
      loadedProfileName:
        typeof parsed.loadedProfileName === 'string' && parsed.loadedProfileName.trim().length > 0
          ? parsed.loadedProfileName.trim()
          : undefined,
      collapsedIds,
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      updatedAtMs: typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveWorkoutDraft(draft: PersistedWorkoutDraft): void {
  try {
    localStorage.setItem(`${DRAFT_KEY_PREFIX}${draft.profileId}`, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearWorkoutDraft(profileId: string): void {
  try {
    localStorage.removeItem(`${DRAFT_KEY_PREFIX}${profileId}`);
  } catch {
    // Ignore storage errors
  }
}

export function createInitialState(): AppState {
  return {
    activeProfileId: '',
    profiles: [],
    sessions: [],
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
      return createInitialState();
    }
    const migratedProfiles: Profile[] = parsed.profiles.map((p) => ({
      ...p,
      roleLabel:
        p.roleLabel && p.roleLabel.toLowerCase().includes('shop')
          ? p.id === 'partner'
            ? 'Training Partner'
            : 'Strength & Climbing'
          : p.roleLabel,
      trainingLevel: normalizeTrainingLevel(
        p.trainingLevel,
        p.id === 'partner' ? 'beginner' : 'advanced'
      ),
      blockOrder: normalizeBlockOrder(p.blockOrder),
    }));
    return {
      activeProfileId:
        typeof parsed.activeProfileId === 'string' &&
        migratedProfiles.some((p) => p.id === parsed.activeProfileId)
          ? parsed.activeProfileId
          : migratedProfiles[0].id,
      profiles: migratedProfiles,
      sessions: Array.isArray(parsed.sessions) ? migrateSessions(parsed.sessions) : [],
    };
  } catch {
    return createInitialState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function exportAppStateJson(state: AppState): string {
  return JSON.stringify(
    {
      app: 'gladiator-lift',
      version: 1,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2
  );
}

export function parseImportedState(raw: string): AppState | null {
  try {
    const parsed = JSON.parse(raw);
    const candidate = parsed?.state ?? parsed;
    if (
      !candidate ||
      !Array.isArray(candidate.profiles) ||
      candidate.profiles.length === 0 ||
      !Array.isArray(candidate.sessions)
    ) {
      return null;
    }
    const normalizedProfiles: Profile[] = candidate.profiles.map((p: Profile) => ({
      ...p,
      trainingLevel: normalizeTrainingLevel(p.trainingLevel, 'advanced'),
      blockOrder: normalizeBlockOrder(p.blockOrder),
    }));
    return {
      activeProfileId: normalizedProfiles.some((p: Profile) => p.id === candidate.activeProfileId)
        ? candidate.activeProfileId
        : normalizedProfiles[0].id,
      profiles: normalizedProfiles,
      sessions: migrateSessions(candidate.sessions),
    };
  } catch {
    return null;
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/** Call synchronously inside a tap handler so mobile browsers allow hands-free delayed timer beeps */
export function unlockAudio(): void {
  getAudioContext();
}

export function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Haptics unavailable
  }
}

/** Crisp single countdown pip (low pitch for 3-2-1 / 5-4-3-2-1, brighter for warnings) */
export function playTimerPip(bright = false): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bright ? 784 : 523.25, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  } catch {
    // Ignore audio errors
  }
}

/** Sharp ascending double-pip for GO! after 3s prep */
export function playTimerGoTone(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.24, now + idx * 0.08 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
    triggerHaptic(70);
  } catch {
    // Ignore audio errors
  }
}

/** Distinct double chime for carry milestones (30s, 45s, 60s...) */
export function playTimerMilestoneChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.linearRampToValueAtTime(0.24, now + idx * 0.11 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.24);
    });
    triggerHaptic([80, 50, 80]);
  } catch {
    // Ignore audio errors
  }
}

/** Bold 3-note finish chord + vibrate when a timed stretch/cardio countdown completes */
export function playTimerDoneChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(0.001, now + idx * 0.1);
      gain.gain.linearRampToValueAtTime(0.26, now + idx * 0.1 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.36);
    });
    triggerHaptic([120, 60, 220]);
  } catch {
    // Ignore audio errors
  }
}

/** Hands-free spoken cue (ducks background music briefly like GPS nav) */
export function speakTimerCue(text: string): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.08;
    utter.pitch = 1.0;
    utter.volume = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Speech synthesis unsupported or blocked
  }
}

/** Play a clean, subtle two-tone gym rest-timer chime via Web Audio API */
export function playRestCompleteTone(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.24);
    });
    triggerHaptic([90, 50, 90]);
  } catch {
    // Audio blocked before user interaction
  }
}

/** Synthesized WoW Arena horn & anvil impact chord for rank promotions */
export function playPromotionFanfare(highTier: boolean): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Stage 1: Heavy sub-bass anvil thud at impact (0.62s)
    const hitTime = now + 0.62;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, hitTime);
    sub.frequency.exponentialRampToValueAtTime(38, hitTime + 0.35);
    subGain.gain.setValueAtTime(0.001, hitTime);
    subGain.gain.linearRampToValueAtTime(0.32, hitTime + 0.015);
    subGain.gain.exponentialRampToValueAtTime(0.001, hitTime + 0.45);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(hitTime);
    sub.stop(hitTime + 0.48);

    // Stage 2: Arena brass power fifth + octave chord
    const notes = highTier
      ? [146.83, 220.0, 293.66, 369.99, 440.0] // D major heroic horn stack for Duelist+
      : [146.83, 220.0, 293.66, 329.63]; // D5 power chord for Combatant/Challenger/Rival

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, hitTime + idx * 0.035);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, hitTime + idx * 0.035);
      filter.frequency.exponentialRampToValueAtTime(2200, hitTime + idx * 0.035 + 0.14);
      filter.frequency.exponentialRampToValueAtTime(750, hitTime + 1.35);

      gain.gain.setValueAtTime(0.001, hitTime + idx * 0.035);
      gain.gain.linearRampToValueAtTime(0.075, hitTime + idx * 0.035 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, hitTime + 1.45);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(hitTime + idx * 0.035);
      osc.stop(hitTime + 1.5);
    });
  } catch {
    // Audio blocked before user interaction
  }
}

/** Crisp short steel chime when a single lift crosses a new rank mid-workout */
export function playLiftRankUpChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.35);
    });
  } catch {
    // Audio blocked before user interaction
  }
}
