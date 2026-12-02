import React, { useEffect } from 'react';
import { Exercise, ExerciseBest, Profile } from '../types';
import { getExerciseVideoUrl, getGifUrl } from '../data/exercises';
import { WOW_RANK_TIERS, getRankForCR } from '../data/ranks';
import { getStandardTargetLabel } from '../utils/scoring';
import { RankCrest } from './RankCrest';

interface FormGifModalProps {
  exercise: Exercise | null;
  profile: Profile;
  best?: ExerciseBest;
  onClose: () => void;
  onZoomGif: (exercise: Exercise) => void;
}

export const FormGifModal: React.FC<FormGifModalProps> = ({
  exercise,
  profile,
  best,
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

  const milestoneRows = std
    ? [
        { tier: WOW_RANK_TIERS[1], val: std.combatant },
        { tier: WOW_RANK_TIERS[3], val: std.challenger },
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

          {milestoneRows.length > 0 && (
            <div className="standards-block">
              <div className="standards-header">
                <h3 className="subhead">
                  WoW Arena Rank Targets ({profile.name}, {Math.round(profile.bodyweightLbs)} lbs)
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
