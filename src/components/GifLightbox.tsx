import React, { useEffect, useState } from 'react';
import { Exercise } from '../types';
import { getExerciseVideoUrl, getGifUrl } from '../data/exercises';

interface GifLightboxProps {
  exercise: Exercise | null;
  onClose: () => void;
  onOpenFullGuide?: (exercise: Exercise) => void;
}

export const GifLightbox: React.FC<GifLightboxProps> = ({
  exercise,
  onClose,
  onOpenFullGuide,
}) => {
  const [zoomed, setZoomed] = useState<boolean>(false);

  useEffect(() => {
    setZoomed(false);
  }, [exercise?.id]);

  useEffect(() => {
    if (!exercise) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exercise, onClose]);

  if (!exercise) return null;

  const videoHref = getExerciseVideoUrl(exercise);

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox-shell">
        <div className="lightbox-header">
          <div className="lightbox-title-wrap">
            <span className="meta-label">{exercise.tempo}</span>
            <h2 id="lightbox-title" className="lightbox-title">
              {exercise.name}
            </h2>
          </div>
          <div className="lightbox-head-actions">
            <button
              type="button"
              className={`btn-secondary ${zoomed ? 'is-running' : ''}`}
              onClick={() => setZoomed((z) => !z)}
            >
              {zoomed ? '1.5x Zoom (Reset)' : 'Zoom 1.5x'}
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={onClose}
              aria-label="Close zoomed form viewer"
            >
              ✕
            </button>
          </div>
        </div>

        <div className={`lightbox-stage ${zoomed ? 'is-zoomed' : ''}`}>
          <img
            src={getGifUrl(exercise.gifFile)}
            alt={`${exercise.name} zoomed 4-second form animation`}
            className={`lightbox-img ${zoomed ? 'is-zoomed' : ''}`}
            onClick={() => setZoomed((z) => !z)}
          />
        </div>

        <div className="lightbox-footer">
          <ul className="lightbox-cues">
            {exercise.cues.map((cue, idx) => (
              <li key={idx}>{cue}</li>
            ))}
          </ul>

          <div className="lightbox-actions">
            <a
              href={videoHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary lightbox-link-btn"
            >
              {exercise.secondaryVideo ? 'Watch Twist Video (YouTube)' : 'Watch Real Video (YouTube)'}
            </a>
            {exercise.secondaryVideo && (
              <a
                href={exercise.secondaryVideo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary lightbox-link-btn"
              >
                {exercise.secondaryVideo.label}
              </a>
            )}
            {onOpenFullGuide && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const target = exercise;
                  onClose();
                  onOpenFullGuide(target);
                }}
              >
                Division Rank Targets
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
