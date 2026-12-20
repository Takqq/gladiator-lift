import React, { useEffect, useMemo, useState } from 'react';
import { AppState, Exercise, LoggedExercise, NavTab, Profile, RankTier, WorkoutSession } from './types';
import { clearWorkoutDraft, loadAppState, saveAppState } from './utils/storage';
import {
  computeArenaSummary,
  computeConsistencyStats,
  computeExerciseCR,
  computeSessionVolumeLbs,
  computeSetE1RMLbs,
  formatImprovementDelta,
  formatSetPerformance,
} from './utils/scoring';
import { EXERCISE_MAP } from './data/exercises';
import { WOW_RANK_TIERS, getRankForCR } from './data/ranks';
import {
  ThemeId,
  applyThemeToDocument,
  loadSavedThemeId,
  saveThemeId,
} from './data/themes';
import { RankCrest } from './components/RankCrest';
import { WorkoutView } from './components/WorkoutView';
import { ArenaView } from './components/ArenaView';
import { LibraryView } from './components/LibraryView';
import { HistoryView } from './components/HistoryView';
import { FormGifModal } from './components/FormGifModal';
import { GifLightbox } from './components/GifLightbox';
import { MenuDrawer } from './components/MenuDrawer';
import { HeartRateModal } from './components/HeartRateModal';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { useHeartRateMonitor } from './hooks/useHeartRateMonitor';
import {
  SessionAchievement,
  SessionExerciseOutcome,
  SessionResultSummary,
  SessionSummaryModal,
  XpLineItem,
} from './components/SessionSummaryModal';

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'workout', label: 'Workout' },
  { id: 'arena', label: 'Arena' },
  { id: 'library', label: 'Form GIFs' },
  { id: 'history', label: 'History' },
];

const PREF_GIFS_KEY = 'gladiator_lift_pref_gifs_v1';
const PREF_MUSCLE_MAP_KEY = 'gladiator_lift_pref_muscle_map_v1';
const PREF_VOICE_KEY = 'gladiator_lift_timer_voice_v1';

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<NavTab>('workout');
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [hrModalOpen, setHrModalOpen] = useState<boolean>(false);
  const hr = useHeartRateMonitor();
  const [showInlineGifs, setShowInlineGifs] = useState<boolean>(() => readBoolPref(PREF_GIFS_KEY, true));
  const [showMuscleMap, setShowMuscleMap] = useState<boolean>(() => readBoolPref(PREF_MUSCLE_MAP_KEY, false));
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => readBoolPref(PREF_VOICE_KEY, true));
  const [themeId, setThemeId] = useState<ThemeId>(() => loadSavedThemeId());
  const [addLiftTrigger, setAddLiftTrigger] = useState<number>(0);
  const [keepItSimpleTrigger, setKeepItSimpleTrigger] = useState<number>(0);
  const [inspectedExercise, setInspectedExercise] = useState<Exercise | null>(null);
  const [zoomedExercise, setZoomedExercise] = useState<Exercise | null>(null);
  const [sessionSummary, setSessionSummary] = useState<SessionResultSummary | null>(null);

  const toggleInlineGifs = () => {
    setShowInlineGifs((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PREF_GIFS_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const toggleMuscleMap = () => {
    setShowMuscleMap((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PREF_MUSCLE_MAP_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const toggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(PREF_VOICE_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const handleSelectTheme = (nextTheme: ThemeId) => {
    setThemeId(nextTheme);
    saveThemeId(nextTheme);
    applyThemeToDocument(nextTheme);
  };

  useEffect(() => {
    applyThemeToDocument(themeId);
  }, [themeId]);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const activeProfile: Profile | undefined = useMemo(
    () => state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0],
    [state.profiles, state.activeProfileId]
  );

  const arena = useMemo(
    () =>
      activeProfile
        ? computeArenaSummary(state.sessions, activeProfile)
        : {
            overallCR: 0,
            bests: {},
            categories: [],
            rankedCount: 0,
            totalVolumeLbs: 0,
            sessionCount: 0,
          },
    [state.sessions, activeProfile]
  );

  const consistency = useMemo(
    () =>
      activeProfile
        ? computeConsistencyStats(state.sessions, activeProfile.id)
        : { thisWeekCount: 0, weekStreak: 0 },
    [state.sessions, activeProfile]
  );

  const activeRank = getRankForCR(arena.overallCR);

  const handleSwitchProfile = (profileId: string) => {
    setState((prev) => ({ ...prev, activeProfileId: profileId }));
  };

  const handleCreateProfile = (newProfile: Profile) => {
    setState((prev) => ({
      ...prev,
      activeProfileId: newProfile.id,
      profiles: [...prev.profiles, newProfile],
    }));
  };

  const handleDeleteProfile = (profileId: string) => {
    clearWorkoutDraft(profileId);
    setState((prev) => {
      const remaining = prev.profiles.filter((p) => p.id !== profileId);
      const nextActive =
        prev.activeProfileId === profileId ? (remaining[0]?.id ?? '') : prev.activeProfileId;
      return {
        ...prev,
        activeProfileId: nextActive,
        profiles: remaining,
        sessions: prev.sessions.filter((s) => s.profileId !== profileId),
      };
    });
  };

  const handleUpdateProfile = (profileId: string, patch: Partial<Profile>) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === profileId ? { ...p, ...patch } : p)),
    }));
  };

  // Universal first-time onboarding for brand-new users (existing saved profiles skip straight in!)
  if (!activeProfile) {
    return (
      <ProfileSetupModal
        mode="onboarding"
        profiles={[]}
        activeProfileId=""
        sessions={[]}
        onCreateProfile={handleCreateProfile}
        onSelectProfile={handleSwitchProfile}
        onDeleteProfile={handleDeleteProfile}
        onImportState={(next) => setState(next)}
      />
    );
  }

  const handleCompleteSession = (
    draftSession: Omit<WorkoutSession, 'id' | 'crBefore' | 'crAfter'>,
    baseConquestAward: number
  ) => {
    const crBefore = arena.overallCR;
    const rankBefore = getRankForCR(crBefore);
    const prevBests = arena.bests;
    const prevProfileSessions = state.sessions.filter((s) => s.profileId === activeProfile.id);
    const prevMaxVolume = prevProfileSessions.reduce((m, s) => Math.max(m, s.totalVolumeLbs), 0);

    const newSessionBase: WorkoutSession = {
      ...draftSession,
      id: `sess_${Date.now().toString(36)}`,
      crBefore,
      crAfter: crBefore,
    };

    const nextSessions = [newSessionBase, ...state.sessions];
    const nextArena = computeArenaSummary(nextSessions, activeProfile);
    const crAfter = nextArena.overallCR;
    const rankAfter = getRankForCR(crAfter);
    newSessionBase.crAfter = crAfter;

    // Build detailed per-exercise accomplishment scoreboard (what gave rating & PRs!)
    const outcomes: SessionExerciseOutcome[] = [];
    let newPrCount = 0;
    let liftRankUpCount = 0;
    const categoriesHit = new Set<string>();

    for (const logged of draftSession.exercises) {
      const ex = EXERCISE_MAP[logged.exerciseId];
      if (!ex || logged.sets.length === 0) continue;
      categoriesHit.add(ex.category);

      let bestMetric = 0;
      let bestW = logged.sets[0].weight;
      let bestR = logged.sets[0].reps;
      let bestCR = 0;
      for (const s of logged.sets) {
        if (s.reps <= 0) continue;
        const metric = computeSetE1RMLbs(ex, s.weight, s.reps, activeProfile.bodyweightLbs);
        const cr = computeExerciseCR(ex, metric, activeProfile);
        if (cr > bestCR || (cr === bestCR && metric >= bestMetric)) {
          bestCR = cr;
          bestMetric = metric;
          bestW = s.weight;
          bestR = s.reps;
        }
      }

      const prev = prevBests[ex.id];
      const isFirstPlacement = !prev && bestCR > 0;
      const isNewPR = Boolean(prev && (bestMetric > prev.bestE1RMLbs || bestCR > prev.cr));
      const crGain = prev ? Math.max(0, bestCR - prev.cr) : bestCR;
      const prevRank = getRankForCR(prev?.cr ?? 0);
      const newRank = getRankForCR(bestCR);
      const rankUpTo = newRank.tierIndex > prevRank.tierIndex ? newRank.shortName : undefined;
      const prDeltaLabel =
        prev && isNewPR
          ? formatImprovementDelta(
              ex,
              prev.bestWeightLbs,
              prev.bestReps,
              prev.bestE1RMLbs,
              bestW,
              bestR,
              bestMetric,
              activeProfile.unit
            )
          : null;

      if (isNewPR) newPrCount++;
      if (rankUpTo) liftRankUpCount++;

      outcomes.push({
        exerciseId: ex.id,
        name: ex.shortName,
        category: ex.category,
        setsCount: logged.sets.length,
        bestDisplay: formatSetPerformance(ex, bestW, bestR, activeProfile.unit),
        newCR: bestCR,
        crGain,
        newRank,
        isNewPR,
        isFirstPlacement,
        prDeltaLabel,
        rankUpTo,
      });
    }

    // Sort outcomes so biggest PRs & rank-ups headline the Victory receipt
    outcomes.sort((a, b) => {
      const scoreA = (a.rankUpTo ? 3 : 0) + (a.isNewPR ? 2 : 0) + (a.crGain > 0 ? 1 : 0);
      const scoreB = (b.rankUpTo ? 3 : 0) + (b.isNewPR ? 2 : 0) + (b.crGain > 0 ? 1 : 0);
      return scoreB - scoreA || b.crGain - a.crGain;
    });

    const completedSets = draftSession.exercises.reduce((sum, e) => sum + e.sets.length, 0);
    const prBonusXP = newPrCount * 25;
    const totalConquestAward = baseConquestAward + prBonusXP;

    // Build exact XP receipt
    const hasMobility = categoriesHit.has('mobility');
    const hasCardio = categoriesHit.has('cardio');
    const hasStrength =
      categoriesHit.has('pull') ||
      categoriesHit.has('push') ||
      categoriesHit.has('legs') ||
      categoriesHit.has('core') ||
      categoriesHit.has('forearm') ||
      categoriesHit.has('tendons');
    const isFullSweep = hasMobility && hasStrength && hasCardio;

    const xpBreakdown: XpLineItem[] = [
      { label: `${completedSets} Completed Sets (×15 XP)`, xp: completedSets * 15 },
      { label: hasStrength ? 'Strength Session Completion' : 'Conditioning Completion', xp: hasStrength ? 60 : 40 },
    ];
    if (isFullSweep) {
      xpBreakdown.push({ label: 'Full 3-Block Sweep Bonus', xp: 40 });
    }
    if (prBonusXP > 0) {
      xpBreakdown.push({ label: `${newPrCount} Personal Record${newPrCount === 1 ? '' : 's'} (×25 XP)`, xp: prBonusXP });
    }

    // Build Victory Accomplishment Badges
    const achievements: SessionAchievement[] = [];
    if (isFullSweep) {
      achievements.push({
        label: '3-BLOCK FULL SWEEP',
        detail: 'Mobility + Strength + Cardio completed',
        tone: 'green',
      });
    }
    if (newPrCount > 0) {
      achievements.push({
        label: `${newPrCount} NEW PR${newPrCount === 1 ? '' : 'S'} SMASHED`,
        detail: `+${prBonusXP} bonus Conquest XP`,
        tone: 'crimson',
      });
    }
    if (liftRankUpCount > 0) {
      achievements.push({
        label: `${liftRankUpCount} LIFT RANK-UP${liftRankUpCount === 1 ? '' : 'S'}`,
        detail: 'New Arena division unlocked',
        tone: 'gold',
      });
    }
    if (prevMaxVolume > 0 && draftSession.totalVolumeLbs > prevMaxVolume) {
      achievements.push({
        label: 'NEW VOLUME RECORD',
        detail: 'Highest tonnage session yet',
        tone: 'gold',
      });
    }

    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === activeProfile.id ? { ...p, conquestXP: p.conquestXP + totalConquestAward } : p
      ),
      sessions: [newSessionBase, ...prev.sessions],
    }));

    setSessionSummary({
      routineLabel: draftSession.routineLabel,
      crBefore,
      crAfter,
      rankBefore,
      rankAfter,
      promoted: rankAfter.tierIndex > rankBefore.tierIndex,
      totalVolumeLbs: draftSession.totalVolumeLbs,
      conquestAward: totalConquestAward,
      completedSets,
      durationMin: Math.max(1, Math.round(draftSession.durationSec / 60)),
      achievements,
      outcomes,
      xpBreakdown,
    });
  };

  const handleDeleteSession = (sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
  };

  const handleUpdateSession = (sessionId: string, updatedExercises: LoggedExercise[]) => {
    if (!activeProfile) return;
    setState((prev) => {
      const target = prev.sessions.find((s) => s.id === sessionId);
      if (!target) return prev;

      const normalizedExercises: LoggedExercise[] = updatedExercises.map((item) => {
        const ex = EXERCISE_MAP[item.exerciseId];
        let bestE1RM = 0;
        let achievedCR = 0;
        if (ex && ex.scoringType !== 'completion') {
          for (const s of item.sets) {
            if (s.reps <= 0) continue;
            const e1rm = computeSetE1RMLbs(ex, s.weight, s.reps, activeProfile.bodyweightLbs, s.speedMph);
            const cr = computeExerciseCR(ex, e1rm, activeProfile);
            if (cr > achievedCR || (cr === achievedCR && e1rm > bestE1RM)) {
              bestE1RM = e1rm;
              achievedCR = cr;
            }
          }
        }
        return {
          exerciseId: item.exerciseId,
          sets: item.sets.map((s) => ({ ...s, completed: true })),
          bestE1RM: bestE1RM > 0 ? Math.round(bestE1RM * 10) / 10 : undefined,
          achievedCR: achievedCR > 0 ? achievedCR : undefined,
        };
      });

      const newVol = computeSessionVolumeLbs(normalizedExercises, activeProfile.bodyweightLbs);
      const patchedSessions = prev.sessions.map((s) =>
        s.id === sessionId
          ? { ...s, exercises: normalizedExercises, totalVolumeLbs: newVol }
          : s
      );
      const recalculated = computeArenaSummary(patchedSessions, activeProfile);
      return {
        ...prev,
        sessions: patchedSessions.map((s) =>
          s.id === sessionId ? { ...s, crAfter: recalculated.overallCR } : s
        ),
      };
    });
  };

  const handlePreviewPromotion = (targetRank: RankTier) => {
    const prevIdx = Math.max(0, targetRank.tierIndex - 1);
    const rankBefore = WOW_RANK_TIERS[prevIdx];
    const crBefore = Math.max(0, targetRank.minCR - 64);
    const crAfter = targetRank.minCR + 18;
    setSessionSummary({
      routineLabel: 'Arena Promotion Preview',
      crBefore,
      crAfter,
      rankBefore,
      rankAfter: targetRank,
      promoted: true,
      totalVolumeLbs: 0,
      conquestAward: 0,
      completedSets: 0,
      durationMin: 0,
      isPreview: true,
    });
  };

  return (
    <div className="app-shell">
      {/* Compact Sticky Top Forge Header */}
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="top-bar-left">
            <button
              type="button"
              className="menu-trigger-btn"
              aria-label="Open workout options menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="4" y1="6.5" x2="20" y2="6.5" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17.5" x2="20" y2="17.5" />
              </svg>
            </button>

            <div className="brand-lockup">
              <RankCrest rank={activeRank} size={32} />
              <div>
                <div className="brand-name">GLADIATOR LIFT</div>
                <div className="brand-sub">
                  {activeRank.shortName} · <span className="cr-inline">{arena.overallCR} CR</span>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Inline Nav */}
          <nav className="desktop-nav" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`desktop-nav-btn ${activeTab === item.id ? 'is-active' : ''}`}
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Live Bluetooth Heart Rate Pill + Athlete Profile Badge */}
          <div className="top-bar-right">
            <button
              type="button"
              className={`hr-pill-btn ${hr.status === 'connected' ? 'is-live' : ''} ${
                hr.status === 'connecting' || hr.status === 'reconnecting' ? 'is-busy' : ''
              }`}
              style={
                hr.status === 'connected' && hr.zone && !hr.isStale
                  ? ({
                      '--hr-zone-color': hr.zone.color,
                      '--hr-zone-light': hr.zone.lightColor,
                    } as React.CSSProperties)
                  : undefined
              }
              aria-label={
                hr.status === 'connected' && hr.bpm !== null
                  ? `Live heart rate ${hr.bpm} beats per minute. Tap for details.`
                  : 'Connect Bluetooth heart rate monitor'
              }
              title={
                hr.status === 'connected' && hr.bpm !== null
                  ? `${hr.deviceName ?? 'HR'}: ${hr.bpm} BPM`
                  : 'Connect Fitbit Air / Bluetooth HR'
              }
              onClick={() => setHrModalOpen(true)}
            >
              <span
                className={`hr-pill-heart ${
                  hr.status === 'connected' && hr.bpm !== null && !hr.isStale ? 'is-beating' : ''
                }`}
                aria-hidden="true"
              >
                ♥
              </span>
              {hr.status === 'connected' && (
                <span className="hr-pill-bpm">{hr.bpm !== null && !hr.isStale ? hr.bpm : '--'}</span>
              )}
              {(hr.status === 'connecting' || hr.status === 'reconnecting') && (
                <span className="hr-pill-bpm">…</span>
              )}
            </button>

            <button
              type="button"
              className="profile-badge-btn"
              aria-label={`${activeProfile.name} profile settings`}
              onClick={() => {
                setActiveTab('history');
                window.setTimeout(() => {
                  document.getElementById('profile-calibration-section')?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  });
                }, 80);
              }}
            >
              <span className="profile-badge-dot" aria-hidden="true" />
              <span>{activeProfile.name}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="main-canvas">
        {activeTab === 'workout' && (
          <WorkoutView
            profile={activeProfile}
            bests={arena.bests}
            currentOverallCR={arena.overallCR}
            sessions={state.sessions}
            showInlineGifs={showInlineGifs}
            showMuscleMap={showMuscleMap}
            voiceEnabled={voiceEnabled}
            addLiftTrigger={addLiftTrigger}
            keepItSimpleTrigger={keepItSimpleTrigger}
            onToggleVoice={toggleVoice}
            onInspectExercise={setInspectedExercise}
            onZoomGif={setZoomedExercise}
            onSetBlockOrder={(blockOrder) =>
              handleUpdateProfile(activeProfile.id, { blockOrder })
            }
            onCompleteSession={handleCompleteSession}
          />
        )}

        {activeTab === 'arena' && (
          <ArenaView
            profile={activeProfile}
            overallCR={arena.overallCR}
            categories={arena.categories}
            bests={arena.bests}
            sessionCount={arena.sessionCount}
            totalVolumeLbs={arena.totalVolumeLbs}
            consistency={consistency}
            onInspectExercise={setInspectedExercise}
            onJumpToWorkout={() => setActiveTab('workout')}
            onPreviewPromotion={handlePreviewPromotion}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            bests={arena.bests}
            onInspectExercise={setInspectedExercise}
            onZoomGif={setZoomedExercise}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            state={state}
            profile={activeProfile}
            bests={arena.bests}
            onInspectExercise={setInspectedExercise}
            onUpdateProfile={handleUpdateProfile}
            onSwitchProfile={handleSwitchProfile}
            onDeleteProfile={handleDeleteProfile}
            onUpdateSession={handleUpdateSession}
            onDeleteSession={handleDeleteSession}
            onImportState={(next) => setState(next)}
            onJumpToWorkout={() => setActiveTab('workout')}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${activeTab === item.id ? 'is-active' : ''}`}
            aria-current={activeTab === item.id ? 'page' : undefined}
            onClick={() => setActiveTab(item.id)}
          >
            <span className="mobile-nav-indicator" aria-hidden="true" />
            <span className="mobile-nav-icon" aria-hidden="true">
              {item.id === 'workout' && (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
                </svg>
              )}
              {item.id === 'arena' && (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3z" />
                  <path d="M12 8l2 4-2 4-2-4 2-4z" />
                </svg>
              )}
              {item.id === 'library' && (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2.5" />
                  <polygon points="10,8.5 16,12 10,15.5" fill="currentColor" stroke="none" />
                </svg>
              )}
              {item.id === 'history' && (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <polyline points="12 7 12 12 15.5 14" />
                </svg>
              )}
            </span>
            <span className="mobile-nav-label">{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Slide-Out Sidebar Menu (Difficulty, Display Toggles, Workout Order, Add Lift) */}
      <MenuDrawer
        open={menuOpen}
        profile={activeProfile}
        rank={activeRank}
        overallCR={arena.overallCR}
        showInlineGifs={showInlineGifs}
        showMuscleMap={showMuscleMap}
        voiceEnabled={voiceEnabled}
        themeId={themeId}
        hrStatus={hr.status}
        hrBpm={hr.bpm}
        hrDeviceName={hr.deviceName}
        onClose={() => setMenuOpen(false)}
        onOpenHeartRate={() => setHrModalOpen(true)}
        onSelectTheme={handleSelectTheme}
        onSetTrainingLevel={(level) =>
          handleUpdateProfile(activeProfile.id, { trainingLevel: level })
        }
        onSetBlockOrder={(blockOrder) =>
          handleUpdateProfile(activeProfile.id, { blockOrder })
        }
        onToggleInlineGifs={toggleInlineGifs}
        onToggleMuscleMap={toggleMuscleMap}
        onToggleVoice={toggleVoice}
        onOpenAddLift={() => {
          setActiveTab('workout');
          setAddLiftTrigger((n) => n + 1);
        }}
        onLoadKeepItSimple={() => {
          setActiveTab('workout');
          setKeepItSimpleTrigger((n) => n + 1);
        }}
        onJumpToSettings={() => {
          setActiveTab('history');
          window.setTimeout(() => {
            document.getElementById('profile-calibration-section')?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          }, 80);
        }}
      />

      {/* 4-Second Form GIF & WoW Rank Standards Modal */}
      <FormGifModal
        exercise={inspectedExercise}
        profile={activeProfile}
        best={inspectedExercise ? arena.bests[inspectedExercise.id] : undefined}
        sessions={state.sessions}
        onClose={() => setInspectedExercise(null)}
        onZoomGif={(ex) => setZoomedExercise(ex)}
      />

      {/* Fullscreen Tap-to-Zoom GIF Lightbox */}
      <GifLightbox
        exercise={zoomedExercise}
        onClose={() => setZoomedExercise(null)}
        onOpenFullGuide={(ex) => setInspectedExercise(ex)}
      />

      {/* Live Bluetooth Heart Rate Monitor Modal (Fitbit Air / BLE HR) */}
      <HeartRateModal open={hrModalOpen} hr={hr} onClose={() => setHrModalOpen(false)} />

      {/* Session Complete / Arena Rank-Up Celebration Modal */}
      <SessionSummaryModal
        summary={sessionSummary}
        profile={activeProfile}
        onClose={() => setSessionSummary(null)}
        onViewArena={() => setActiveTab('arena')}
      />
    </div>
  );
};

export default App;
