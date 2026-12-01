import { AppState, Profile } from '../types';

const STORAGE_KEY = 'gladiator_lift_state_v1';

export const DEFAULT_PROFILES: Profile[] = [
  {
    id: 'kyle',
    name: 'Kyle',
    roleLabel: 'Climber / Chop Shop',
    bodyweightLbs: 175,
    unit: 'lbs',
    sexStandard: 'male',
    showDigit3Notes: true,
    conquestXP: 0,
  },
  {
    id: 'partner',
    name: 'Candice',
    roleLabel: 'Chop Shop Partner',
    bodyweightLbs: 135,
    unit: 'lbs',
    sexStandard: 'female',
    showDigit3Notes: false,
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
    const migratedProfiles = parsed.profiles.map((p) =>
      p.id === 'partner' && p.name === 'Wife' ? { ...p, name: 'Candice' } : p
    );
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
