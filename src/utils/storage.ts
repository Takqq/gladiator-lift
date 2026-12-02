import { AppState, Profile, SetEntry, TrainingLevel } from '../types';

const STORAGE_KEY = 'gladiator_lift_state_v1';
const DRAFT_KEY_PREFIX = 'gladiator_lift_active_draft_v1_';

export type BlockDraftKey = 'mobility' | 'dayA' | 'dayB' | 'cardio';

export interface DraftExercise {
  exerciseId: string;
  sets: SetEntry[];
}

export interface PersistedWorkoutDraft {
  profileId: string;
  trainingLevel: TrainingLevel;
  activeBlock: BlockDraftKey;
  strengthDay: 'dayA' | 'dayB';
  blocks: Record<BlockDraftKey, DraftExercise[]>;
  clockBaseSec: number;
  clockStartedAtMs: number | null;
  restEndsAtMs: number | null;
  notes: string;
  updatedAtMs: number;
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
    return {
      profileId,
      trainingLevel: parsed.trainingLevel === 'beginner' ? 'beginner' : 'standard',
      activeBlock:
        parsed.activeBlock === 'mobility' ||
        parsed.activeBlock === 'dayA' ||
        parsed.activeBlock === 'dayB' ||
        parsed.activeBlock === 'cardio'
          ? parsed.activeBlock
          : 'dayA',
      strengthDay: parsed.strengthDay === 'dayB' ? 'dayB' : 'dayA',
      blocks: parsed.blocks,
      clockBaseSec: typeof parsed.clockBaseSec === 'number' && parsed.clockBaseSec >= 0 ? parsed.clockBaseSec : 0,
      clockStartedAtMs: typeof parsed.clockStartedAtMs === 'number' ? parsed.clockStartedAtMs : null,
      restEndsAtMs: typeof parsed.restEndsAtMs === 'number' ? parsed.restEndsAtMs : null,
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

export const DEFAULT_PROFILES: Profile[] = [
  {
    id: 'kyle',
    name: 'Kyle',
    roleLabel: 'Strength & Climbing',
    bodyweightLbs: 175,
    unit: 'lbs',
    sexStandard: 'male',
    trainingLevel: 'standard',
    conquestXP: 0,
  },
  {
    id: 'partner',
    name: 'Candice',
    roleLabel: 'Training Partner',
    bodyweightLbs: 135,
    unit: 'lbs',
    sexStandard: 'female',
    trainingLevel: 'beginner',
    conquestXP: 0,
  },
];

export function createInitialState(): AppState {
  return {
    activeProfileId: 'kyle',
    profiles: DEFAULT_PROFILES,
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
      name: p.id === 'partner' && p.name === 'Wife' ? 'Candice' : p.name,
      roleLabel:
        p.roleLabel && p.roleLabel.toLowerCase().includes('shop')
          ? p.id === 'partner'
            ? 'Training Partner'
            : 'Strength & Climbing'
          : p.roleLabel,
      trainingLevel: p.trainingLevel ?? (p.id === 'partner' ? 'beginner' : 'standard'),
    }));
    return {
      activeProfileId:
        typeof parsed.activeProfileId === 'string' &&
        migratedProfiles.some((p) => p.id === parsed.activeProfileId)
          ? parsed.activeProfileId
          : migratedProfiles[0].id,
      profiles: migratedProfiles,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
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
    return {
      activeProfileId: candidate.profiles.some((p: Profile) => p.id === candidate.activeProfileId)
        ? candidate.activeProfileId
        : candidate.profiles[0].id,
      profiles: candidate.profiles,
      sessions: candidate.sessions,
    };
  } catch {
    return null;
  }
}

/** Play a clean, subtle two-tone gym rest-timer chime via Web Audio API */
export function playRestCompleteTone(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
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
