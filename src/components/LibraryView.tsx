import React, { useMemo, useState } from 'react';
import { Exercise, ExerciseBest } from '../types';
import { EXERCISES, getGifUrl } from '../data/exercises';
import { getRankForCR } from '../data/ranks';
import { RankCrest } from './RankCrest';

interface LibraryViewProps {
  bests: Record<string, ExerciseBest>;
  onInspectExercise: (exercise: Exercise) => void;
  onZoomGif: (exercise: Exercise) => void;
}

type GroupFilter = 'all' | 'tendons' | 'dayA' | 'dayB' | 'beginner' | 'mobility' | 'cardio' | 'bonus';

const FILTER_OPTIONS: Array<{ key: GroupFilter; label: string }> = [
  { key: 'all', label: `All (${EXERCISES.length})` },
  { key: 'tendons', label: 'Tendons' },
  { key: 'beginner', label: 'Beginner' },
  { key: 'dayA', label: 'Day A' },
  { key: 'dayB', label: 'Day B' },
  { key: 'mobility', label: 'Mobility' },
  { key: 'cardio', label: 'Cardio' },
  { key: 'bonus', label: 'Bonus Lifts' },
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  bests,
  onInspectExercise,
  onZoomGif,
}) => {
  const [filter, setFilter] = useState<GroupFilter>('all');
  const [query, setQuery] = useState<string>('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      if (filter === 'tendons') {
        if (ex.category !== 'tendons') return false;
      } else if (filter !== 'all' && ex.routineGroup !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.targetMuscles.toLowerCase().includes(q) ||
        ex.climbingTransfer.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  return (
    <div className="view-stack">
      <section className="panel-section">
        <div className="section-head">
          <h1 className="section-title">Form GIF Codex</h1>
          <p className="section-sub">
            Every strength, mobility, and conditioning exercise with a looping form demo and
            Division rank standards.
          </p>
        </div>

        <div className="library-controls">
          <input
            type="search"
            className="text-input"
            placeholder={`Search ${EXERCISES.length} lifts, muscles, or cues...`}
            aria-label="Search exercises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="filter-row" role="tablist" aria-label="Filter exercise library">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={filter === opt.key}
                className={`filter-pill ${filter === opt.key ? 'is-active' : ''}`}
                onClick={() => setFilter(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="empty-state-card">
          <h2>No matching exercises</h2>
          <p>
            No exercise matched "{query}". Clear the search filter to browse all {EXERCISES.length}{' '}
            form loops.
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
          >
            Reset Filters
          </button>
        </section>
      ) : (
        <section className="codex-grid" aria-label="Exercise form GIF cards">
          {filtered.map((ex) => {
            const best = bests[ex.id];
            const exRank = getRankForCR(best?.cr ?? 0);
            const isRanked = ex.scoringType !== 'completion';

            return (
              <article key={ex.id} className="codex-card">
                <button
                  type="button"
                  className="codex-gif-btn"
                  onClick={() => onZoomGif(ex)}
                  aria-label={`Zoom ${ex.name} 4-second form animation`}
                >
                  <img
                    src={getGifUrl(ex.gifFile)}
                    alt={`${ex.name} 4-second form loop`}
                    className="codex-gif"
                    loading="lazy"
                  />
                  <span className="zoom-badge">Tap to Zoom</span>
                </button>
                <div className="codex-body">
                  <div className="codex-head">
                    <div>
                      <span className="meta-label">
                        {ex.routineGroup.toUpperCase()} · {ex.defaultSets} × {ex.defaultReps}
                      </span>
                      <h2 className="codex-title">{ex.name}</h2>
                    </div>
                    {isRanked && <RankCrest rank={exRank} size={34} />}
                  </div>
                  <p className="codex-transfer">{ex.climbingTransfer}</p>
                  <div className="codex-foot">
                    <span className="codex-tempo">{ex.tempo}</span>
                    <button
                      type="button"
                      className="btn-form-guide"
                      onClick={() => onInspectExercise(ex)}
                    >
                      Cues &amp; Ranks
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
