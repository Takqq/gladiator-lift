import React, { useEffect } from 'react';
import { Exercise, ExerciseBest, Profile, WorkoutSession } from '../types';
import { getExerciseVideoUrl, getGifUrl } from '../data/exercises';
import { WOW_RANK_TIERS, getRankForCR } from '../data/ranks';
import {
  CHALLENGER_FLOOR_SCALE,
  COMBATANT_FLOOR_SCALE,
  formatImprovementDelta,
  formatSetPerformance,
  getExerciseHistory,
  getStandardTargetLabel,
} from '../utils/scoring';
import { RankCrest } from './RankCrest';
import { MuscleBodyMap } from './MuscleBodyMap';

interface FormGifModalProps {
  exercise: Exercise | null;
  profile: Profile;
  best?: ExerciseBest;
  sessions: WorkoutSession[];
  onClose: () => void;
  onZoomGif: (exercise: Exercise) => void;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

export const FormGifModal: React.FC<FormGifModalProps> = ({
  exercise,
  profile,
  best,
  sessions,
  onClose,
  onZoomGif,
}) => {
  useEffect(() => {
    if (!exercise) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exercise, onClose]);

  if (!exercise) return null;

  const currentCR = best?.cr ?? 0;
  const currentRank = getRankForCR(currentCR);
  const std = exercise.standards?.[profile.sexStandard];
  const history = getExerciseHistory(sessions, profile, exercise.id);
  const firstEntry = history.length >= 2 ? history[history.length - 1] : null;
  const overallGain =
    firstEntry && best
      ? formatImprovementDelta(
          exercise,
          firstEntry.bestWeightLbs,
          firstEntry.bestReps,
          firstEntry.bestMetric,
          best.bestWeightLbs,
          best.bestReps,
          best.bestE1RMLbs,
          profile.unit
        )
      : null;

  const milestoneRows = std
    ? [
        { tier: WOW_RANK_TIERS[1], val: std.combatant * COMBATANT_FLOOR_SCALE },
        { tier: WOW_RANK_TIERS[3], val: std.challenger * CHALLENGER_FLOOR_SCALE },
        { tier: WOW_RANK_TIERS[5], val: std.rival },
        { tier: WOW_RANK_TIERS[7], val: std.duelist },
        { tier: WOW_RANK_TIERS[8], val: std.elite },
        { tier: WOW_RANK_TIERS[9], val: std.gladiator },
        { tier: WOW_RANK_TIERS[10], val: std.r1Gladiator },
      ]
    : [];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="form-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <p className="meta-label">{exercise.targetMuscles}</p>
            <h2 id="form-modal-title" className="modal-title">
              {exercise.name}
            </h2>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close form guide"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="gif-stage">
            <button
              type="button"
              className="gif-zoom-trigger"
              onClick={() => onZoomGif(exercise)}
              aria-label={`Zoom ${exercise.name} form animation fullscreen`}
            >
              <img
                src={getGifUrl(exercise.gifFile)}
                alt={`${exercise.name} 4-second proper form demonstration`}
                className="gif-media"
              />
              <span className="zoom-badge">Tap GIF to Zoom</span>
            </button>
            <div className="gif-meta-bar">
              <span>Tempo: {exercise.tempo}</span>
              <div className="gif-video-links">
                <a
                  href={getExerciseVideoUrl(exercise)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="video-inline-link"
                >
                  {exercise.secondaryVideo ? 'Video 1: Twist' : 'Watch Real Video (YouTube)'}
                </a>
                {exercise.secondaryVideo && (
                  <a
                    href={exercise.secondaryVideo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="video-inline-link"
                  >
                    Video 2: Tilt
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="cue-block">
            <h3 className="subhead">Form Execution Cues</h3>
            <ol className="cue-list">
              {exercise.cues.map((cue, i) => (
                <li key={i}>{cue}</li>
              ))}
            </ol>
          </div>

          <div className="transfer-box">
            <span className="transfer-tag">Climbing Transfer</span>
            <p>{exercise.climbingTransfer}</p>
          </div>

          <MuscleBodyMap
            exercises={[{ id: exercise.id, shortName: exercise.shortName }]}
            title="Muscles Targeted"
            compact
          />

          {history.length > 0 && (
            <div className="past-records-block">
              <div className="standards-header">
                <h3 className="subhead">Your Past Records ({history.length} Logged)</h3>
                {overallGain && <span className="gain-pill">↑ {overallGain} overall</span>}
              </div>
              {best && (
                <div className="pr-banner-row">
                  <span className="meta-label">All-Time PR</span>
                  <strong>
                    {formatSetPerformance(exercise, best.bestWeightLbs, best.bestReps, profile.unit, best.bestSpeedMph, best.bestDistanceFt)} ·{' '}
                    {currentRank.shortName} ({currentCR} CR)
                  </strong>
                </div>
              )}
              <div className="past-log-list">
                {history.slice(0, 6).map((h) => (
                  <div key={h.sessionId} className="past-log-row">
                    <span className="past-log-date">{formatShortDate(h.dateISO)}</span>
                    <span className="past-log-val">
                      {h.setsCount}× · Best: <strong>{h.bestDisplay}</strong>
                    </span>
                    <span className="past-log-cr">{h.cr} CR</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {milestoneRows.length > 0 && (
            <div className="standards-block">
              <div className="standards-header">
                <h3 className="subhead">
                  Division Rank Targets ({profile.name}, {Math.round(profile.bodyweightLbs)} lbs)
                </h3>
                {best && (
                  <span className="current-rank-pill">
                    Current: {currentRank.name} ({currentCR} CR)
                  </span>
                )}
              </div>
              <div className="standards-grid">
                {milestoneRows.map(({ tier, val }) => {
                  const unlocked = currentCR >= tier.minCR;
                  return (
                    <div
                      key={tier.id}
                      className={`standard-row ${unlocked ? 'is-unlocked' : ''}`}
                    >
                      <div className="standard-rank">
                        <RankCrest rank={tier} size={28} />
                        <div>
                          <div className="standard-name">{tier.name}</div>
                          <div className="standard-cr">{tier.minCR}+ CR</div>
                        </div>
                      </div>
                      <div className="standard-target">
                        {getStandardTargetLabel(exercise, val, profile)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
