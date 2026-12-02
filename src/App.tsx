import React, { useEffect, useMemo, useState } from 'react';
import { AppState, Exercise, NavTab, Profile, RankTier, WorkoutSession } from './types';
import { loadAppState, saveAppState } from './utils/storage';
import { computeArenaSummary } from './utils/scoring';
import { WOW_RANK_TIERS, getRankForCR } from './data/ranks';
import { RankCrest } from './components/RankCrest';
import { WorkoutView } from './components/WorkoutView';
import { ArenaView } from './components/ArenaView';
import { LibraryView } from './components/LibraryView';
import { HistoryView } from './components/HistoryView';
import { FormGifModal } from './components/FormGifModal';
import { GifLightbox } from './components/GifLightbox';
import {
  SessionResultSummary,
  SessionSummaryModal,
} from './components/SessionSummaryModal';

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'workout', label: 'Workout' },
  { id: 'arena', label: 'Arena' },
  { id: 'library', label: 'Form GIFs' },
  { id: 'history', label: 'History' },
];

export const App: React.FC = () => {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<NavTab>('workout');
  const [inspectedExercise, setInspectedExercise] = useState<Exercise | null>(null);
  const [zoomedExercise, setZoomedExercise] = useState<Exercise | null>(null);
  const [sessionSummary, setSessionSummary] = useState<SessionResultSummary | null>(null);

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const activeProfile = useMemo(
    () => state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0],
    [state.profiles, state.activeProfileId]
  );

  const arena = useMemo(
    () => computeArenaSummary(state.sessions, activeProfile),
    [state.sessions, activeProfile]
  );

  const activeRank = getRankForCR(arena.overallCR);

  const handleSwitchProfile = (profileId: string) => {
    setState((prev) => ({ ...prev, activeProfileId: profileId }));
  };

  const handleUpdateProfile = (profileId: string, patch: Partial<Profile>) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === profileId ? { ...p, ...patch } : p)),
    }));
  };

  const handleCompleteSession = (
    draftSession: Omit<WorkoutSession, 'id' | 'crBefore' | 'crAfter'>,
    conquestAward: number
  ) => {
    const crBefore = arena.overallCR;
    const rankBefore = getRankForCR(crBefore);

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

    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === activeProfile.id ? { ...p, conquestXP: p.conquestXP + conquestAward } : p
      ),
      sessions: [newSessionBase, ...prev.sessions],
    }));

    const completedSets = draftSession.exercises.reduce((sum, e) => sum + e.sets.length, 0);

    setSessionSummary({
      routineLabel: draftSession.routineLabel,
      crBefore,
      crAfter,
      rankBefore,
      rankAfter,
      promoted: rankAfter.tierIndex > rankBefore.tierIndex,
      totalVolumeLbs: draftSession.totalVolumeLbs,
      conquestAward,
      completedSets,
    });
  };

  const handleDeleteSession = (sessionId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.filter((s) => s.id !== sessionId),
    }));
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
      isPreview: true,
    });
  };

  return (
    <div className="app-shell">
      {/* Compact Sticky Top Forge Header */}
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand-lockup">
            <RankCrest rank={activeRank} size={34} />
            <div>
              <div className="brand-name">GLADIATOR LIFT</div>
              <div className="brand-sub">
                {activeRank.shortName} · <span className="cr-inline">{arena.overallCR} CR</span>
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

          {/* Dual Profile Switcher (Kyle / Wife) */}
          <div className="profile-switcher" role="group" aria-label="Switch athlete profile">
            {state.profiles.map((prof) => (
              <button
                key={prof.id}
                type="button"
                className={`profile-btn ${prof.id === activeProfile.id ? 'is-active' : ''}`}
                aria-pressed={prof.id === activeProfile.id}
                onClick={() => handleSwitchProfile(prof.id)}
              >
                {prof.name}
              </button>
            ))}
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
            onInspectExercise={setInspectedExercise}
            onZoomGif={setZoomedExercise}
            onToggleTrainingLevel={() =>
              handleUpdateProfile(activeProfile.id, {
                trainingLevel: activeProfile.trainingLevel === 'beginner' ? 'standard' : 'beginner',
              })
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
            onUpdateProfile={handleUpdateProfile}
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
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* 4-Second Form GIF & WoW Rank Standards Modal */}
      <FormGifModal
        exercise={inspectedExercise}
        profile={activeProfile}
        best={inspectedExercise ? arena.bests[inspectedExercise.id] : undefined}
        onClose={() => setInspectedExercise(null)}
        onZoomGif={(ex) => setZoomedExercise(ex)}
      />

      {/* Fullscreen Tap-to-Zoom GIF Lightbox */}
      <GifLightbox
        exercise={zoomedExercise}
        onClose={() => setZoomedExercise(null)}
        onOpenFullGuide={(ex) => setInspectedExercise(ex)}
      />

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
