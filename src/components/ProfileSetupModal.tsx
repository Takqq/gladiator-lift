import React, { useEffect, useRef, useState } from 'react';
import { AppState, Profile, SexStandard, TrainingLevel, WeightUnit, WorkoutSession } from '../types';
import { TRAINING_LEVEL_META } from '../data/exercises';
import { getRankForCR } from '../data/ranks';
import { computeArenaSummary, displayToLbs, lbsToDisplay } from '../utils/scoring';
import { parseImportedState } from '../utils/storage';
import { RankCrest } from './RankCrest';

interface ProfileSetupModalProps {
  mode: 'onboarding' | 'manage';
  profiles: Profile[];
  activeProfileId: string;
  sessions: WorkoutSession[];
  onCreateProfile: (profile: Profile) => void;
  onSelectProfile: (profileId: string) => void;
  onDeleteProfile: (profileId: string) => void;
  onImportState?: (state: AppState) => void;
  onClose?: () => void;
}

function makeProfileId(): string {
  return `ath_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const ProfileSetupModal: React.FC<ProfileSetupModalProps> = ({
  mode,
  profiles,
  activeProfileId,
  sessions,
  onCreateProfile,
  onSelectProfile,
  onDeleteProfile,
  onImportState,
  onClose,
}) => {
  const [name, setName] = useState<string>('');
  const [unit, setUnit] = useState<WeightUnit>('lbs');
  const [bwInput, setBwInput] = useState<string>('170');
  const [sexStandard, setSexStandard] = useState<SexStandard>('male');
  const [trainingLevel, setTrainingLevel] = useState<TrainingLevel>('intermediate');
  const [showCreateForm, setShowCreateForm] = useState<boolean>(mode === 'onboarding');
  const [error, setError] = useState<string>('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (mode !== 'manage' || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  const handleUnitToggle = (nextUnit: WeightUnit) => {
    if (nextUnit === unit) return;
    const parsed = parseFloat(bwInput);
    if (Number.isFinite(parsed) && parsed > 0) {
      const lbs = displayToLbs(parsed, unit);
      setBwInput(String(Math.round(lbsToDisplay(lbs, nextUnit))));
    }
    setUnit(nextUnit);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter your name or gamertag to continue.');
      return;
    }
    const bwNum = parseFloat(bwInput);
    if (!Number.isFinite(bwNum) || bwNum < 30 || bwNum > 600) {
      setError(`Enter a valid bodyweight in ${unit}.`);
      return;
    }

    const newProfile: Profile = {
      id: makeProfileId(),
      name: trimmed.slice(0, 20),
      roleLabel:
        trainingLevel === 'beginner'
          ? 'Beginner Track'
          : trainingLevel === 'intermediate'
            ? 'Intermediate Track'
            : 'Advanced Track',
      bodyweightLbs: Math.max(70, Math.min(400, displayToLbs(bwNum, unit))),
      unit,
      sexStandard,
      trainingLevel,
      conquestXP: 0,
    };

    onCreateProfile(newProfile);
    setName('');
    setError('');
    if (mode === 'manage' && onClose) onClose();
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportState) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedState(String(reader.result ?? ''));
      if (!parsed) {
        setError('Invalid backup JSON file.');
        return;
      }
      onImportState(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const formContent = (
    <form className="profile-form" onSubmit={handleSubmit}>
      <div className="field-group">
        <label htmlFor="new-prof-name" className="meta-label">
          Athlete Name
        </label>
        <input
          id="new-prof-name"
          type="text"
          className="text-input"
          placeholder="e.g. Alex, Jordan, Sam"
          maxLength={20}
          autoFocus={mode === 'onboarding'}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
      </div>

      <div className="profile-form-row">
        <div className="field-group">
          <label htmlFor="new-prof-bw" className="meta-label">
            Bodyweight ({unit})
          </label>
          <input
            id="new-prof-bw"
            type="number"
            inputMode="decimal"
            className="text-input"
            value={bwInput}
            onChange={(e) => {
              setBwInput(e.target.value);
              setError('');
            }}
          />
        </div>
        <div className="field-group">
          <span className="meta-label">Unit</span>
          <div className="seg-toggle" role="group" aria-label="Weight unit">
            <button
              type="button"
              className={`seg-btn ${unit === 'lbs' ? 'is-active' : ''}`}
              onClick={() => handleUnitToggle('lbs')}
            >
              lbs
            </button>
            <button
              type="button"
              className={`seg-btn ${unit === 'kg' ? 'is-active' : ''}`}
              onClick={() => handleUnitToggle('kg')}
            >
              kg
            </button>
          </div>
        </div>
      </div>

      <div className="field-group">
        <span className="meta-label">Arena Rank Calibration</span>
        <div className="seg-toggle" role="group" aria-label="Rank calibration">
          <button
            type="button"
            className={`seg-btn ${sexStandard === 'male' ? 'is-active' : ''}`}
            onClick={() => setSexStandard('male')}
          >
            Men&apos;s Standards
          </button>
          <button
            type="button"
            className={`seg-btn ${sexStandard === 'female' ? 'is-active' : ''}`}
            onClick={() => setSexStandard('female')}
          >
            Women&apos;s Standards
          </button>
        </div>
      </div>

      <div className="field-group">
        <span className="meta-label">Starting Workout Track</span>
        <div className="seg-toggle seg-toggle-3" role="group" aria-label="Starting workout level">
          {(['beginner', 'intermediate', 'advanced'] as TrainingLevel[]).map((lvl) => (
            <button
              key={lvl}
              type="button"
              className={`seg-btn ${trainingLevel === lvl ? 'is-active' : ''}`}
              onClick={() => setTrainingLevel(lvl)}
            >
              {TRAINING_LEVEL_META[lvl].label}
            </button>
          ))}
        </div>
        <p className="setup-level-hint">{TRAINING_LEVEL_META[trainingLevel].summary}</p>
      </div>

      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="btn-primary btn-full">
        {mode === 'onboarding' ? 'Create Profile & Enter Arena' : 'Add Athlete Profile'}
      </button>
    </form>
  );

  // First-time universal onboarding screen
  if (mode === 'onboarding') {
    const starterRank = getRankForCR(0);
    return (
      <div className="onboarding-shell">
        <div className="onboarding-card">
          <div className="onboarding-hero">
            <RankCrest rank={starterRank} size={74} />
            <p className="meta-label promo-kicker">GLADIATOR LIFT</p>
            <h1 className="onboarding-title">Enter the Arena</h1>
            <p className="onboarding-sub">
              Create your profile to calibrate bodyweight rank targets across strength, tendon holds,
              mobility, and cardio.
            </p>
          </div>

          {formContent}

          <div className="onboarding-foot">
            <span>100% private &amp; saved locally on your phone</span>
            {onImportState && (
              <>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => fileRef.current?.click()}
                >
                  Restore from Backup JSON
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json"
                  className="sr-only"
                  onChange={handleImportFile}
                />
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Manage / Switch / Add Profile modal
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profiles-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <p className="meta-label">ATHLETE PROFILES</p>
            <h2 id="profiles-modal-title" className="modal-title">
              Switch or Add Athlete
            </h2>
          </div>
          {onClose && (
            <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
              ✕
            </button>
          )}
        </div>

        <div className="modal-body">
          <div className="profile-list">
            {profiles.map((prof) => {
              const summary = computeArenaSummary(sessions, prof);
              const profRank = getRankForCR(summary.overallCR);
              const isCurrent = prof.id === activeProfileId;
              return (
                <div
                  key={prof.id}
                  className={`profile-list-row ${isCurrent ? 'is-active' : ''}`}
                >
                  <button
                    type="button"
                    className="profile-list-select"
                    onClick={() => {
                      onSelectProfile(prof.id);
                      if (onClose) onClose();
                    }}
                  >
                    <RankCrest rank={profRank} size={34} />
                    <div className="profile-list-copy">
                      <strong>
                        {prof.name} {isCurrent && <span className="active-tag">ACTIVE</span>}
                      </strong>
                      <span>
                        {profRank.shortName} · {summary.overallCR} CR ·{' '}
                        {lbsToDisplay(prof.bodyweightLbs, prof.unit)} {prof.unit}
                      </span>
                    </div>
                  </button>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      className="btn-icon-subtle"
                      aria-label={`Remove ${prof.name}`}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Remove ${prof.name}'s profile? Their logged sessions will also be removed.`
                          )
                        ) {
                          onDeleteProfile(prof.id);
                        }
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {!showCreateForm ? (
            <button
              type="button"
              className="btn-secondary btn-full"
              onClick={() => setShowCreateForm(true)}
            >
              + Add Another Athlete / Gym Partner
            </button>
          ) : (
            <div className="add-profile-panel">
              <div className="standards-header">
                <h3 className="subhead">New Athlete Profile</h3>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </button>
              </div>
              {formContent}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
