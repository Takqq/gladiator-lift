import React, { useState } from 'react';
import { CategorySummary, Exercise, ExerciseBest, ExerciseCategory, Profile, RankTier } from '../types';
import { EXERCISES } from '../data/exercises';
import { WOW_RANK_TIERS, getNextRank, getRankForCR } from '../data/ranks';
import { ConsistencyStats, formatSetPerformance, formatWeight } from '../utils/scoring';
import { RankCrest } from './RankCrest';

interface ArenaViewProps {
  profile: Profile;
  overallCR: number;
  categories: CategorySummary[];
  bests: Record<string, ExerciseBest>;
  sessionCount: number;
  totalVolumeLbs: number;
  consistency: ConsistencyStats;
  onInspectExercise: (exercise: Exercise) => void;
  onJumpToWorkout: () => void;
  onPreviewPromotion: (targetRank: RankTier) => void;
}

export const ArenaView: React.FC<ArenaViewProps> = ({
  profile,
  overallCR,
  categories,
  bests,
  sessionCount,
  totalVolumeLbs,
  consistency,
  onInspectExercise,
  onJumpToWorkout,
  onPreviewPromotion,
}) => {
  const [expandedBracket, setExpandedBracket] = useState<ExerciseCategory | null>(null);
  const rank = getRankForCR(overallCR);
  const nextRank = getNextRank(rank);

  const progressPct = nextRank
    ? Math.max(
        0,
        Math.min(100, ((overallCR - rank.minCR) / (nextRank.minCR - rank.minCR)) * 100)
      )
    : 100;

  const crNeeded = nextRank ? Math.max(0, nextRank.minCR - overallCR) : 0;
  const rankedExercises = EXERCISES.filter((e) => e.scoringType !== 'completion');

  return (
    <div className="view-stack">
      {/* Hero Arena Rank Banner */}
      <section className="arena-hero">
        <div className="arena-hero-top">
          <div className="arena-crest-wrap">
            <RankCrest rank={rank} size={104} />
          </div>
          <div className="arena-identity">
            <p className="meta-label">
              {profile.name} · {Math.round(profile.bodyweightLbs)} lbs · Season 1 Arena Ladder
            </p>
            <h1 className="arena-rank-title" style={{ color: rank.accentColor }}>
              {rank.name}
            </h1>
            <div className="arena-cr-row">
              <span className="arena-cr-value">{overallCR}</span>
              <span className="arena-cr-unit">CR</span>
              <span className="arena-title-tag">{rank.title}</span>
            </div>
          </div>
        </div>

        <div className="arena-progress-block">
          <div className="arena-progress-labels">
            <span>{rank.name} ({rank.minCR})</span>
            <span>
              {nextRank
                ? `${crNeeded} CR to ${nextRank.name} (${nextRank.minCR})`
                : 'Maximum Title Unlocked (Rank 1 Gladiator)'}
            </span>
          </div>
          <div className="arena-bar-track">
            <div className="arena-bar-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        <div className="arena-telemetry-strip">
          <div className="telemetry-item">
            <span className="meta-label">This Week</span>
            <strong>{consistency.thisWeekCount}</strong>
          </div>
          <div className="telemetry-item">
            <span className="meta-label">Week Streak</span>
            <strong className={consistency.weekStreak > 0 ? 'streak-val' : undefined}>
              {consistency.weekStreak} {consistency.weekStreak === 1 ? 'wk' : 'wks'}
            </strong>
          </div>
          <div className="telemetry-item">
            <span className="meta-label">Sessions</span>
            <strong>{sessionCount}</strong>
          </div>
          <div className="telemetry-item">
            <span className="meta-label">Conquest XP</span>
            <strong>{profile.conquestXP}</strong>
          </div>
          <div className="telemetry-item">
            <span className="meta-label">Tonnage</span>
            <strong>{formatWeight(totalVolumeLbs, profile.unit)}</strong>
          </div>
          <div className="telemetry-item">
            <span className="meta-label">Lifts Placed</span>
            <strong>
              {Object.keys(bests).length} / {rankedExercises.length}
            </strong>
          </div>
        </div>

        {sessionCount === 0 && (
          <div className="empty-callout">
            <p>
              No ranked lifts logged for {profile.name} yet. Complete Day A or Day B in the Workout
              tab to earn your placement Arena Rating.
            </p>
            <button type="button" className="btn-primary" onClick={onJumpToWorkout}>
              Start Placement Workout
            </button>
          </div>
        )}
      </section>

      {/* 7 Training Pillar Brackets (Tap any bracket to drill into logged & unplaced exercises) */}
      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Arena Brackets (7 Training Pillars)</h2>
          <p className="section-sub">
            Tap any bracket to see which exercises you&apos;ve logged, which ones are unplaced, and your rating on each.
          </p>
        </div>

        <div className="bracket-grid">
          {categories.map((cat) => {
            const isOpen = expandedBracket === cat.category;
            const catExercises = rankedExercises.filter((ex) => ex.category === cat.category);
            const loggedInCat = catExercises
              .filter((ex) => Boolean(bests[ex.id]))
              .sort((a, b) => (bests[b.id]?.cr ?? 0) - (bests[a.id]?.cr ?? 0));
            const unplacedInCat = catExercises.filter((ex) => !bests[ex.id]);

            return (
              <article
                key={cat.category}
                className={`bracket-card cat-${cat.category} ${isOpen ? 'is-open' : ''}`}
              >
                <button
                  type="button"
                  className="bracket-toggle-btn"
                  aria-expanded={isOpen}
                  onClick={() => setExpandedBracket(isOpen ? null : cat.category)}
                >
                  <div className="bracket-top">
                    <RankCrest rank={cat.rank} size={46} />
                    <div className="bracket-title-copy">
                      <div className="bracket-name">{cat.label}</div>
                      <div className="bracket-rank" style={{ color: cat.rank.accentColor }}>
                        {cat.rank.name}
                      </div>
                    </div>
                    <div className="bracket-cr-wrap">
                      <div className="bracket-cr">{cat.cr} CR</div>
                      <span className="bracket-chevron" aria-hidden="true">
                        {isOpen ? '▴' : '▾'}
                      </span>
                    </div>
                  </div>
                  <div className="bracket-meta">
                    <span>
                      {cat.loggedCount > 0 ? `Top: ${cat.topExerciseName}` : 'Not placed yet'}
                    </span>
                    <span className="bracket-count-pill">
                      {cat.loggedCount}/{cat.totalCount} done
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="bracket-drawer">
                    {loggedInCat.length > 0 && (
                      <div className="bracket-group">
                        <div className="bracket-group-label">
                          Logged ({loggedInCat.length}) · Top 2 count toward bracket CR
                        </div>
                        <div className="bracket-ex-list">
                          {loggedInCat.map((ex, idx) => {
                            const best = bests[ex.id]!;
                            const exRank = getRankForCR(best.cr);
                            return (
                              <button
                                key={ex.id}
                                type="button"
                                className="bracket-ex-row is-logged"
                                onClick={() => onInspectExercise(ex)}
                              >
                                <div className="bracket-ex-left">
                                  <RankCrest rank={exRank} size={30} />
                                  <div className="bracket-ex-copy">
                                    <div className="bracket-ex-name">
                                      <span>{ex.shortName}</span>
                                      {idx < 2 && <span className="top2-badge">TOP {idx + 1}</span>}
                                    </div>
                                    <div className="bracket-ex-meta">
                                      PR: {formatSetPerformance(ex, best.bestWeightLbs, best.bestReps, profile.unit, best.bestSpeedMph, best.bestDistanceFt)}
                                    </div>
                                  </div>
                                </div>
                                <div className="bracket-ex-right">
                                  <span className="bracket-ex-tier" style={{ color: exRank.accentColor }}>
                                    {exRank.shortName}
                                  </span>
                                  <span className="bracket-ex-cr">{best.cr} CR</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {unplacedInCat.length > 0 && (
                      <div className="bracket-group">
                        <div className="bracket-group-label">
                          Not Logged Yet ({unplacedInCat.length})
                        </div>
                        <div className="bracket-ex-list">
                          {unplacedInCat.map((ex) => {
                            const unranked = getRankForCR(0);
                            return (
                              <button
                                key={ex.id}
                                type="button"
                                className="bracket-ex-row is-unplaced"
                                onClick={() => onInspectExercise(ex)}
                              >
                                <div className="bracket-ex-left">
                                  <RankCrest rank={unranked} size={28} />
                                  <div className="bracket-ex-copy">
                                    <div className="bracket-ex-name">{ex.shortName}</div>
                                    <div className="bracket-ex-meta">
                                      Target: {ex.defaultSets} × {ex.defaultReps} · Tap for form
                                    </div>
                                  </div>
                                </div>
                                <div className="bracket-ex-right">
                                  <span className="bracket-ex-unplaced">Unranked</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Per-Exercise Rank Breakdown */}
      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Lift-by-Lift Arena Ratings</h2>
          <p className="section-sub">
            Tap any lift to inspect its 4-second form GIF and exact Rank 1 Gladiator targets.
          </p>
        </div>

        <div className="lift-rank-list">
          {rankedExercises.map((ex) => {
            const best = bests[ex.id];
            const cr = best?.cr ?? 0;
            const exRank = getRankForCR(cr);

            return (
              <button
                key={ex.id}
                type="button"
                className="lift-rank-row"
                onClick={() => onInspectExercise(ex)}
              >
                <div className="lift-rank-left">
                  <RankCrest rank={exRank} size={36} />
                  <div>
                    <div className="lift-rank-name">{ex.shortName}</div>
                    <div className="lift-rank-meta">
                      {best
                        ? `Best: ${formatSetPerformance(ex, best.bestWeightLbs, best.bestReps, profile.unit, best.bestSpeedMph, best.bestDistanceFt)}`
                        : 'Tap for form & rank targets'}
                    </div>
                  </div>
                </div>
                <div className="lift-rank-right">
                  <span className="lift-rank-tier" style={{ color: exRank.accentColor }}>
                    {exRank.shortName}
                  </span>
                  <span className="lift-rank-cr">{cr} CR</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Full Division Ladder Reference */}
      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Division Ladder</h2>
          <p className="section-sub">
            Every tier from Unranked Initiate to Rank 1 Gladiator (2700+ CR). Tap any tier to
            preview its rank-up animation.
          </p>
        </div>

        <div className="ladder-table">
          {[...WOW_RANK_TIERS].reverse().map((tier) => {
            const isCurrent = tier.id === rank.id;
            const isUnlocked = overallCR >= tier.minCR && overallCR > 0;
            return (
              <button
                key={tier.id}
                type="button"
                className={`ladder-row ladder-btn ${isCurrent ? 'is-current' : ''} ${isUnlocked ? 'is-unlocked' : ''}`}
                disabled={tier.tierIndex === 0}
                onClick={() => onPreviewPromotion(tier)}
              >
                <div className="ladder-left">
                  <RankCrest rank={tier} size={34} />
                  <div>
                    <div className="ladder-name" style={{ color: tier.accentColor }}>
                      {tier.name}
                      {isCurrent && <span className="you-tag">YOU</span>}
                    </div>
                    <div className="ladder-title">{tier.title}</div>
                  </div>
                </div>
                <div className="ladder-right">
                  <span className="ladder-cr">
                    {tier.tierIndex === 10 ? `${tier.minCR}+ CR` : `${tier.minCR} - ${tier.maxCR} CR`}
                  </span>
                  {tier.tierIndex > 0 && <span className="ladder-preview-hint">Preview</span>}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
