import React, { useEffect, useMemo, useState } from 'react';
import { TrainingLevel } from '../types';
import { EXERCISE_MAP, TRAINING_LEVEL_META } from '../data/exercises';
import {
  GeneratedWorkoutPlan,
  WORKOUT_GOAL_META,
  WorkoutBuilderAnswers,
  WorkoutGoalId,
  generateCustomWorkout,
} from '../data/workoutProfiles';

interface WorkoutGeneratorModalProps {
  open: boolean;
  defaultLevel: TrainingLevel;
  onClose: () => void;
  onApplyPlan: (plan: GeneratedWorkoutPlan) => void;
}

const DURATION_OPTIONS: Array<WorkoutBuilderAnswers['durationMin']> = [15, 25, 35, 45, 60, 75];
const SETS_OPTIONS: Array<WorkoutBuilderAnswers['setsPerExercise']> = [2, 3, 4];
const REST_OPTIONS: Array<{ sec: WorkoutBuilderAnswers['restSec']; label: string }> = [
  { sec: 60, label: '1:00' },
  { sec: 90, label: '1:30' },
  { sec: 135, label: '2:15' },
  { sec: 180, label: '3:00' },
];

export const WorkoutGeneratorModal: React.FC<WorkoutGeneratorModalProps> = ({
  open,
  defaultLevel,
  onClose,
  onApplyPlan,
}) => {
  const [durationMin, setDurationMin] = useState<WorkoutBuilderAnswers['durationMin']>(45);
  const [goals, setGoals] = useState<WorkoutGoalId[]>(['full_body']);
  const [setsPerExercise, setSetsPerExercise] = useState<WorkoutBuilderAnswers['setsPerExercise']>(3);
  const [restSec, setRestSec] = useState<WorkoutBuilderAnswers['restSec']>(135);
  const [level, setLevel] = useState<TrainingLevel>(defaultLevel);
  const [includeWarmup, setIncludeWarmup] = useState<boolean>(true);
  const [includeCardio, setIncludeCardio] = useState<boolean>(false);

  useEffect(() => {
    if (open) {
      setLevel(defaultLevel);
    }
  }, [open, defaultLevel]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleSelectDuration = (mins: WorkoutBuilderAnswers['durationMin']) => {
    setDurationMin(mins);
    if (mins <= 15) {
      setIncludeWarmup(false);
      setIncludeCardio(false);
    } else if (mins >= 60) {
      setIncludeWarmup(true);
      setIncludeCardio(true);
    }
  };

  const toggleGoal = (goalId: WorkoutGoalId) => {
    setGoals((prev) => {
      if (prev.includes(goalId)) {
        return prev.filter((g) => g !== goalId);
      }
      const next = [...prev, goalId];
      if (next.length > 3) {
        return next.slice(next.length - 3);
      }
      return next;
    });
  };

  const isPureMobility = goals.length === 1 && goals[0] === 'mobility';

  const plan = useMemo(
    () =>
      generateCustomWorkout({
        durationMin,
        goals,
        setsPerExercise,
        restSec,
        level,
        includeWarmup,
        includeCardio,
      }),
    [durationMin, goals, setsPerExercise, restSec, level, includeWarmup, includeCardio]
  );

  if (!open) return null;

  const totalExercises =
    plan.blocks.mobility.length + plan.blocks.strength.length + plan.blocks.cardio.length;

  const previewNames = [
    ...plan.blocks.strength,
    ...plan.blocks.cardio,
    ...(isPureMobility ? plan.blocks.mobility : []),
  ]
    .map((id) => EXERCISE_MAP[id]?.shortName)
    .filter((n): n is string => Boolean(n));

  const warmupNames = !isPureMobility
    ? plan.blocks.mobility.map((id) => EXERCISE_MAP[id]?.shortName).filter((n): n is string => Boolean(n))
    : [];

  const hasGoals = goals.length > 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Create your workout today"
      onClick={onClose}
    >
      <div className="modal-card generator-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="gen-modal-head">
          <div>
            <span className="gen-modal-eyebrow">GUIDED WORKOUT BUILDER</span>
            <h2 className="gen-modal-title">Let&apos;s Create Your Workout</h2>
          </div>
          <button
            type="button"
            className="btn-icon-subtle"
            aria-label="Close workout builder"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="gen-modal-body">
          {/* 1. Duration */}
          <div className="gen-field">
            <span className="gen-label">1. How long is today&apos;s session?</span>
            <div className="gen-pill-grid cols-6">
              {DURATION_OPTIONS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={durationMin === mins}
                  className={`gen-pill ${durationMin === mins ? 'is-active' : ''}`}
                  onClick={() => handleSelectDuration(mins)}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          {/* 2. Focus / Goals */}
          <div className="gen-field">
            <div className="gen-label-row">
              <span className="gen-label">2. What are you working toward?</span>
              <span className="gen-hint">Pick 1–3</span>
            </div>
            <div className="gen-goal-grid">
              {WORKOUT_GOAL_META.map((goal) => {
                const active = goals.includes(goal.id);
                return (
                  <button
                    key={goal.id}
                    type="button"
                    aria-pressed={active}
                    className={`gen-goal-chip ${active ? 'is-active' : ''}`}
                    onClick={() => toggleGoal(goal.id)}
                  >
                    {goal.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Sets per exercise */}
          {!isPureMobility && (
            <div className="gen-field">
              <span className="gen-label">3. Sets per strength exercise</span>
              <div className="gen-pill-grid cols-3">
                {SETS_OPTIONS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={setsPerExercise === count}
                    className={`gen-pill ${setsPerExercise === count ? 'is-active' : ''}`}
                    onClick={() => setSetsPerExercise(count)}
                  >
                    {count} Sets
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 4. Rest between strength sets */}
          {!isPureMobility && (
            <div className="gen-field">
              <span className="gen-label">4. Rest between strength sets</span>
              <div className="gen-pill-grid cols-4">
                {REST_OPTIONS.map((opt) => (
                  <button
                    key={opt.sec}
                    type="button"
                    aria-pressed={restSec === opt.sec}
                    className={`gen-pill ${restSec === opt.sec ? 'is-active' : ''}`}
                    onClick={() => setRestSec(opt.sec)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 5. Experience Level + Warmup / Cardio toggles */}
          <div className="gen-field">
            <span className="gen-label">{isPureMobility ? '3. Experience level' : '5. Level & extras'}</span>
            <div className="gen-pill-grid cols-3">
              {(['beginner', 'intermediate', 'advanced'] as TrainingLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={level === lvl}
                  className={`gen-pill ${level === lvl ? 'is-active' : ''}`}
                  onClick={() => setLevel(lvl)}
                >
                  {TRAINING_LEVEL_META[lvl].label}
                </button>
              ))}
            </div>
            {!isPureMobility && (
              <div className="gen-toggle-row">
                <button
                  type="button"
                  aria-pressed={includeWarmup}
                  className={`gen-extra-chip ${includeWarmup ? 'is-active' : ''}`}
                  onClick={() => setIncludeWarmup((v) => !v)}
                >
                  {includeWarmup ? '✓ ' : '+ '}Mobility Warmup
                </button>
                <button
                  type="button"
                  aria-pressed={includeCardio}
                  className={`gen-extra-chip ${includeCardio ? 'is-active' : ''}`}
                  onClick={() => setIncludeCardio((v) => !v)}
                >
                  {includeCardio ? '✓ ' : '+ '}Cardio Finisher
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Live Preview & Start CTA */}
        <div className="gen-modal-footer">
          <div className="gen-preview-box">
            {hasGoals ? (
              <>
                <strong className="gen-preview-summary">{plan.summaryText}</strong>
                <span className="gen-preview-list">
                  {warmupNames.length > 0 ? `Warmup: ${warmupNames.join(' · ')}  |  ` : ''}
                  {previewNames.join(' · ')}
                </span>
              </>
            ) : (
              <>
                <strong className="gen-preview-summary">Pick 1–3 focus areas above</strong>
                <span className="gen-preview-list">
                  Tap any goal chip to build your workout.
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            className="btn-primary btn-full gen-start-btn"
            disabled={!hasGoals}
            onClick={() => {
              if (!hasGoals) return;
              onApplyPlan(plan);
              onClose();
            }}
          >
            {hasGoals
              ? `Start This Workout (${totalExercises} ${totalExercises === 1 ? 'Exercise' : 'Exercises'})`
              : 'Select a Focus Above'}
          </button>
          <p className="gen-flex-note">
            You can freely add, swap, or remove exercises and sets mid-workout anytime.
          </p>
        </div>
      </div>
    </div>
  );
};
