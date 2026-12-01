import React, { useRef, useState } from 'react';
import { AppState, Profile, SexStandard, WeightUnit, WorkoutSession } from '../types';
import { EXERCISE_MAP } from '../data/exercises';
import { getRankForCR } from '../data/ranks';
import { displayToLbs, formatWeight, lbsToDisplay } from '../utils/scoring';
import { exportAppStateJson, parseImportedState } from '../utils/storage';
import { RankCrest } from './RankCrest';

interface HistoryViewProps {
  state: AppState;
  profile: Profile;
  onUpdateProfile: (profileId: string, patch: Partial<Profile>) => void;
  onDeleteSession: (sessionId: string) => void;
  onImportState: (nextState: AppState) => void;
  onJumpToWorkout: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  state,
  profile,
  onUpdateProfile,
  onDeleteSession,
  onImportState,
  onJumpToWorkout,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const profileSessions = state.sessions.filter((s) => s.profileId === profile.id);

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
      {/* Workout History Log */}
      <section className="panel-section">
        <div className="section-head">
          <h1 className="section-title">{profile.name}'s Session Log</h1>
          <p className="section-sub">
            {profileSessions.length === 0
              ? 'No Chop Shop sessions recorded yet for this profile.'
              : `${profileSessions.length} completed sessions logged.`}
          </p>
        </div>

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
        ) : (
          <div className="history-list">
            {profileSessions.map((sess: WorkoutSession) => {
              const isOpen = expandedId === sess.id;
              const delta = sess.crAfter - sess.crBefore;
              const postRank = getRankForCR(sess.crAfter);
              const mins = Math.max(1, Math.round(sess.durationSec / 60));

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
                          {formatDate(sess.dateISO)} · {mins} min · {sess.exercises.length} lifts
                        </div>
                      </div>
                    </div>
                    <div className="history-right">
                      <span className={`cr-delta ${delta > 0 ? 'is-gain' : ''}`}>
                        {delta > 0 ? `+${delta} CR` : `${sess.crAfter} CR`}
                      </span>
                      <span className="history-vol">
                        {formatWeight(sess.totalVolumeLbs, profile.unit)}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="history-details">
                      {typeof sess.painScore === 'number' && (
                        <div className={`history-pain ${sess.painScore > 2 ? 'is-alert' : ''}`}>
                          24-Hour Pain Engine Check-In: <strong>{sess.painScore} / 10</strong>
                        </div>
                      )}
                      {sess.notes && <p className="history-notes">Notes: {sess.notes}</p>}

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
                                    {ex?.scoringType === 'completion'
                                      ? `${s.reps}`
                                      : ex?.scoringType === 'timed_carry'
                                        ? `${lbsToDisplay(s.weight, profile.unit)}${profile.unit}/hand × ${s.reps}s`
                                        : `${lbsToDisplay(s.weight, profile.unit)}${profile.unit} × ${s.reps}`}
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
                          className="btn-danger-ghost"
                          onClick={() => onDeleteSession(sess.id)}
                        >
                          Delete Session
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Profile Calibration Settings */}
      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Profile Calibration ({profile.name})</h2>
          <p className="section-sub">
            Bodyweight and division calibration directly scale your WoW Arena CR targets.
          </p>
        </div>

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
        </div>

        <label className="toggle-row">
          <input
            type="checkbox"
            checked={profile.showDigit3Notes}
            onChange={(e) => onUpdateProfile(profile.id, { showDigit3Notes: e.target.checked })}
          />
          <span>
            Show Left Digit III safety cues &amp; 24-Hour Pain Engine check-in on this profile
          </span>
        </label>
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
