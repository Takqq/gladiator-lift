import React, { useMemo, useRef, useState } from 'react';
import {
  AppState,
  Exercise,
  ExerciseBest,
  LoggedExercise,
  Profile,
  SexStandard,
  TrainingLevel,
  WeightUnit,
  WorkoutSession,
} from '../types';
import { EXERCISE_MAP, EXERCISES } from '../data/exercises';
import { getRankForCR } from '../data/ranks';
import {
  computeSessionVolumeLbs,
  displayToLbs,
  formatImprovementDelta,
  formatSetEntryPerformance,
  formatSetPerformance,
  formatWeight,
  getExerciseHistory,
  lbsToDisplay,
} from '../utils/scoring';
import { exportAppStateJson, parseImportedState } from '../utils/storage';
import { RankCrest } from './RankCrest';

interface HistoryViewProps {
  state: AppState;
  profile: Profile;
  bests: Record<string, ExerciseBest>;
  onInspectExercise: (exercise: Exercise) => void;
  onUpdateProfile: (profileId: string, patch: Partial<Profile>) => void;
  onSwitchProfile: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onUpdateSession: (sessionId: string, updatedExercises: LoggedExercise[]) => void;
  onDeleteSession: (sessionId: string) => void;
  onImportState: (nextState: AppState) => void;
  onJumpToWorkout: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  state,
  profile,
  bests,
  onInspectExercise,
  onUpdateProfile,
  onSwitchProfile,
  onDeleteProfile,
  onUpdateSession,
  onDeleteSession,
  onImportState,
  onJumpToWorkout,
}) => {
  const [historyTab, setHistoryTab] = useState<'sessions' | 'records'>('sessions');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<LoggedExercise[]>([]);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const startEditingSession = (sess: WorkoutSession) => {
    setEditingSessionId(sess.id);
    setEditDraft(
      sess.exercises.map((le) => ({
        ...le,
        sets: le.sets.map((s) => ({ ...s })),
      }))
    );
  };

  const updateEditSet = (
    exIdx: number,
    setIdx: number,
    patch: { weight?: number; reps?: number; distanceFt?: number }
  ) => {
    setEditDraft((prev) =>
      prev.map((le, ei) =>
        ei !== exIdx
          ? le
          : {
              ...le,
              sets: le.sets.map((s, si) => (si === setIdx ? { ...s, ...patch } : s)),
            }
      )
    );
  };

  const profileSessions = state.sessions.filter((s) => s.profileId === profile.id);

  // Build per-exercise Personal Record & Progression table (strength, stretches, tendon holds & cardio!)
  const exerciseRecords = useMemo(() => {
    return EXERCISES.map((ex) => {
      const hist = getExerciseHistory(state.sessions, profile, ex.id);
      if (hist.length === 0) return null;
      const best = bests[ex.id];
      const latest = hist[0];
      const first = hist[hist.length - 1];
      const delta =
        hist.length >= 2 && best
          ? formatImprovementDelta(
              ex,
              first.bestWeightLbs,
              first.bestReps,
              first.bestMetric,
              best.bestWeightLbs,
              best.bestReps,
              best.bestE1RMLbs,
              profile.unit
            )
          : null;
      return {
        ex,
        best,
        latest,
        logsCount: hist.length,
        delta,
      };
    })
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort((a, b) => (b.best?.cr ?? 0) - (a.best?.cr ?? 0));
  }, [state.sessions, profile, bests]);

  const handleExport = () => {
    const json = exportAppStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gladiator-lift-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg({ kind: 'ok', text: 'Backup JSON downloaded. Import on another phone anytime.' });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedState(String(reader.result ?? ''));
      if (!parsed) {
        setBackupMsg({ kind: 'err', text: 'Invalid backup file. Export from Gladiator Lift first.' });
        return;
      }
      onImportState(parsed);
      setBackupMsg({ kind: 'ok', text: `Imported ${parsed.sessions.length} workout sessions.` });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const displayBW = lbsToDisplay(profile.bodyweightLbs, profile.unit);

  return (
    <div className="view-stack">
      {/* Workout History & Exercise Records Log */}
      <section className="panel-section">
        <div className="section-head">
          <h1 className="section-title">{profile.name}'s History &amp; Records</h1>
          <p className="section-sub">
            {profileSessions.length === 0
              ? 'No workout sessions recorded yet for this profile.'
              : `${profileSessions.length} sessions · ${exerciseRecords.length} ranked exercises tracked.`}
          </p>
        </div>

        {profileSessions.length > 0 && (
          <div className="strength-day-switch" role="tablist" aria-label="History view mode">
            <button
              type="button"
              role="tab"
              aria-selected={historyTab === 'sessions'}
              className={`day-switch-btn ${historyTab === 'sessions' ? 'is-active' : ''}`}
              onClick={() => setHistoryTab('sessions')}
            >
              Sessions ({profileSessions.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={historyTab === 'records'}
              className={`day-switch-btn ${historyTab === 'records' ? 'is-active' : ''}`}
              onClick={() => setHistoryTab('records')}
            >
              Exercise PRs ({exerciseRecords.length})
            </button>
          </div>
        )}

        {profileSessions.length === 0 ? (
          <div className="empty-state-card">
            <h2>No sessions logged yet</h2>
            <p>
              Finish your first Day A, Day B, Mobility, or Cardio session in the Workout tab to
              start tracking PRs and Arena CR gains.
            </p>
            <button type="button" className="btn-primary" onClick={onJumpToWorkout}>
              Go to Workout Tracker
            </button>
          </div>
        ) : historyTab === 'records' ? (
          <div className="records-list">
            {exerciseRecords.map(({ ex, best, latest, logsCount, delta }) => {
              const rank = getRankForCR(best?.cr ?? 0);
              return (
                <button
                  key={ex.id}
                  type="button"
                  className="record-row"
                  onClick={() => onInspectExercise(ex)}
                >
                  <div className="record-left">
                    <RankCrest rank={rank} size={34} />
                    <div className="record-copy">
                      <div className="record-name">{ex.shortName}</div>
                      <div className="record-meta">
                        PR:{' '}
                        <strong>
                          {best
                            ? formatSetPerformance(ex, best.bestWeightLbs, best.bestReps, profile.unit, best.bestSpeedMph, best.bestDistanceFt)
                            : latest.bestDisplay}
                        </strong>{' '}
                        · {logsCount} {logsCount === 1 ? 'log' : 'logs'}
                      </div>
                    </div>
                  </div>
                  <div className="record-right">
                    {delta && <span className="gain-pill">↑ {delta}</span>}
                    <span className="record-cr" style={{ color: rank.accentColor }}>
                      {best?.cr ?? 0} CR
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="history-list">
            {profileSessions.map((sess: WorkoutSession) => {
              const isOpen = expandedId === sess.id;
              const delta = sess.crAfter - sess.crBefore;
              const postRank = getRankForCR(sess.crAfter);
              const safeDurationSec = Number.isFinite(sess.durationSec) ? sess.durationSec : 0;
              const mins = safeDurationSec > 0 ? Math.max(1, Math.round(safeDurationSec / 60)) : 0;
              const safeVol = Number.isFinite(sess.totalVolumeLbs)
                ? sess.totalVolumeLbs
                : computeSessionVolumeLbs(sess.exercises, profile.bodyweightLbs);

              return (
                <article key={sess.id} className="history-card">
                  <button
                    type="button"
                    className="history-summary-btn"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedId(isOpen ? null : sess.id)}
                  >
                    <div className="history-left">
                      <RankCrest rank={postRank} size={36} />
                      <div>
                        <div className="history-title">{sess.routineLabel}</div>
                        <div className="history-meta">
                          {formatDate(sess.dateISO)}
                          {mins > 0 ? ` · ${mins} min` : ''} · {sess.exercises.length} exercises
                        </div>
                      </div>
                    </div>
                    <div className="history-right">
                      <span className={`cr-delta ${delta > 0 ? 'is-gain' : ''}`}>
                        {delta > 0 ? `+${delta} CR` : `${sess.crAfter} CR`}
                      </span>
                      <span className="history-vol">
                        {formatWeight(safeVol, profile.unit)}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="history-details">
                      {sess.notes && <p className="history-notes">Notes: {sess.notes}</p>}

                      {editingSessionId === sess.id ? (
                        <>
                          <div className="history-edit-list">
                            {editDraft.map((le, exIdx) => {
                              const ex = EXERCISE_MAP[le.exerciseId];
                              const hideWeight =
                                !ex ||
                                ex.scoringType === 'completion' ||
                                ex.scoringType === 'timed_hold' ||
                                ex.category === 'mobility';
                              const repLabel =
                                ex?.scoringType === 'timed_hold' ||
                                ex?.scoringType === 'machine_level_time'
                                  ? ex.durationUnit === 'min'
                                    ? 'min'
                                    : 'sec'
                                  : ex?.scoringType === 'timed_carry'
                                    ? 'sec'
                                    : 'reps';
                              const isMachineLevel = ex?.scoringType === 'machine_level_time';
                              const maxLvl = ex?.maxLevel ?? 7;

                              return (
                                <div key={le.exerciseId} className="history-edit-block">
                                  <div className="history-ex-name">
                                    <span>{ex?.shortName ?? le.exerciseId}</span>
                                  </div>
                                  <div className="history-edit-sets">
                                    {le.sets.map((s, sIdx) => (
                                      <div key={s.id} className="history-edit-row">
                                        <span className="edit-set-tag">S{sIdx + 1}</span>
                                        {!hideWeight && (
                                          <label className="edit-input-wrap">
                                            <input
                                              type="number"
                                              inputMode={isMachineLevel ? 'numeric' : 'decimal'}
                                              min={isMachineLevel ? 1 : 0}
                                              max={isMachineLevel ? maxLvl : undefined}
                                              step={isMachineLevel ? 1 : 'any'}
                                              className="history-edit-input"
                                              value={
                                                isMachineLevel
                                                  ? Math.min(maxLvl, Math.max(1, Math.round(s.weight || 3)))
                                                  : lbsToDisplay(s.weight, profile.unit)
                                              }
                                              onChange={(e) => {
                                                const v = parseFloat(e.target.value);
                                                updateEditSet(exIdx, sIdx, {
                                                  weight: isMachineLevel
                                                    ? Number.isFinite(v)
                                                      ? Math.min(maxLvl, Math.max(1, Math.round(v)))
                                                      : 1
                                                    : Number.isFinite(v) && v >= 0
                                                      ? displayToLbs(v, profile.unit)
                                                      : 0,
                                                });
                                              }}
                                            />
                                            <span>{isMachineLevel ? 'lvl' : profile.unit}</span>
                                          </label>
                                        )}
                                        {isMachineLevel && (
                                          <label className="edit-input-wrap">
                                            <input
                                              type="number"
                                              inputMode="numeric"
                                              min={0}
                                              step={10}
                                              className="history-edit-input"
                                              placeholder="ft"
                                              value={s.distanceFt && s.distanceFt > 0 ? Math.round(s.distanceFt) : ''}
                                              onChange={(e) => {
                                                const v = parseInt(e.target.value, 10);
                                                updateEditSet(exIdx, sIdx, {
                                                  distanceFt: Number.isFinite(v) && v >= 0 ? v : 0,
                                                });
                                              }}
                                            />
                                            <span>ft</span>
                                          </label>
                                        )}
                                        <label className="edit-input-wrap">
                                          <input
                                            type="number"
                                            inputMode={isMachineLevel ? 'decimal' : 'numeric'}
                                            min={isMachineLevel ? 0.5 : 1}
                                            step={isMachineLevel ? 0.5 : 1}
                                            className="history-edit-input"
                                            value={s.reps}
                                            onChange={(e) => {
                                              const v = isMachineLevel
                                                ? parseFloat(e.target.value)
                                                : parseInt(e.target.value, 10);
                                              updateEditSet(exIdx, sIdx, {
                                                reps:
                                                  Number.isFinite(v) && v > 0
                                                    ? isMachineLevel
                                                      ? Math.round(v * 10) / 10
                                                      : v
                                                    : isMachineLevel
                                                      ? 0.5
                                                      : 1,
                                              });
                                            }}
                                          />
                                          <span>{repLabel}</span>
                                        </label>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="history-actions">
                            <button
                              type="button"
                              className="btn-ghost"
                              onClick={() => setEditingSessionId(null)}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => {
                                onUpdateSession(sess.id, editDraft);
                                setEditingSessionId(null);
                              }}
                            >
                              Save Fixes
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="history-ex-list">
                            {sess.exercises.map((le) => {
                              const ex = EXERCISE_MAP[le.exerciseId];
                              return (
                                <div key={le.exerciseId} className="history-ex-row">
                                  <div className="history-ex-name">
                                    <span>{ex?.shortName ?? le.exerciseId}</span>
                                    {le.achievedCR ? (
                                      <span className="meta-small">{le.achievedCR} CR</span>
                                    ) : null}
                                  </div>
                                  <div className="history-sets-inline">
                                    {le.sets.map((s, idx) => (
                                      <span key={s.id} className="set-chip">
                                        S{idx + 1}:{' '}
                                        {ex
                                          ? formatSetEntryPerformance(ex, s, profile.unit)
                                          : `${s.reps}`}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="history-actions">
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => startEditingSession(sess)}
                            >
                              Edit Sets
                            </button>
                            <button
                              type="button"
                              className="btn-danger-ghost"
                              onClick={() => onDeleteSession(sess.id)}
                            >
                              Delete Session
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Profile Calibration Settings */}
      <section id="profile-calibration-section" className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Profile Calibration ({profile.name})</h2>
          <p className="section-sub">
            Bodyweight and division calibration directly scale your Division CR targets.
          </p>
        </div>

        {state.profiles.length > 1 && (
          <div className="legacy-profiles-box">
            <span className="meta-label">Saved Profiles on This Device</span>
            <div className="legacy-profiles-list">
              {state.profiles.map((p) => (
                <div key={p.id} className="legacy-profile-chip">
                  <button
                    type="button"
                    className={`btn-mini ${p.id === profile.id ? 'is-on' : ''}`}
                    onClick={() => onSwitchProfile(p.id)}
                  >
                    {p.name} {p.id === profile.id ? '(Active)' : ''}
                  </button>
                  <button
                    type="button"
                    className="btn-mini btn-mini-skip"
                    aria-label={`Remove ${p.name} from this device`}
                    onClick={() => {
                      if (window.confirm(`Remove ${p.name}'s profile from this device?`)) {
                        onDeleteProfile(p.id);
                      }
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="settings-grid">
          <div className="field-group">
            <label htmlFor="prof-name" className="meta-label">
              Athlete Name
            </label>
            <input
              id="prof-name"
              type="text"
              className="text-input"
              value={profile.name}
              onChange={(e) => onUpdateProfile(profile.id, { name: e.target.value })}
            />
          </div>

          <div className="field-group">
            <label htmlFor="prof-bw" className="meta-label">
              Bodyweight ({profile.unit})
            </label>
            <input
              id="prof-bw"
              type="number"
              inputMode="decimal"
              min={60}
              max={400}
              className="text-input"
              value={displayBW}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v >= 50) {
                  onUpdateProfile(profile.id, { bodyweightLbs: displayToLbs(v, profile.unit) });
                }
              }}
            />
          </div>

          <div className="field-group">
            <label htmlFor="prof-unit" className="meta-label">
              Weight Unit
            </label>
            <select
              id="prof-unit"
              className="text-input"
              value={profile.unit}
              onChange={(e) => onUpdateProfile(profile.id, { unit: e.target.value as WeightUnit })}
            >
              <option value="lbs">Pounds (lbs)</option>
              <option value="kg">Kilograms (kg)</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="prof-sex" className="meta-label">
              Arena Rank Calibration
            </label>
            <select
              id="prof-sex"
              className="text-input"
              value={profile.sexStandard}
              onChange={(e) =>
                onUpdateProfile(profile.id, { sexStandard: e.target.value as SexStandard })
              }
            >
              <option value="male">Men's BW Standards</option>
              <option value="female">Women's BW Standards</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="prof-level" className="meta-label">
              Default Workout Level
            </label>
            <select
              id="prof-level"
              className="text-input"
              value={profile.trainingLevel}
              onChange={(e) =>
                onUpdateProfile(profile.id, { trainingLevel: e.target.value as TrainingLevel })
              }
            >
              <option value="beginner">Beginner (Foundations &amp; 5 Stretches)</option>
              <option value="intermediate">Intermediate (Balanced + 6 Stretches)</option>
              <option value="advanced">Advanced (Full Armor + 7 Stretches)</option>
            </select>
          </div>
        </div>
      </section>

      {/* JSON Backup / Device Sync */}
      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Backup &amp; Transfer Data</h2>
          <p className="section-sub">
            All data lives locally on your phone with zero accounts required. Export a JSON backup
            to move your history or sync between phones.
          </p>
        </div>

        <div className="backup-actions">
          <button type="button" className="btn-secondary" onClick={handleExport}>
            Export Backup JSON
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => fileInputRef.current?.click()}
          >
            Import Backup JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={handleImportFile}
          />
        </div>

        {backupMsg && (
          <p
            className={backupMsg.kind === 'err' ? 'error-banner' : 'ok-banner'}
            role="status"
          >
            {backupMsg.text}
          </p>
        )}
      </section>
    </div>
  );
};
