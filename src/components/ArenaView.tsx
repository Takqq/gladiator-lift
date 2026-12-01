import React from 'react';
import { CategorySummary, Exercise, ExerciseBest, Profile, RankTier } from '../types';
import { EXERCISES } from '../data/exercises';
import { WOW_RANK_TIERS, getNextRank, getRankForCR } from '../data/ranks';
import { formatWeight } from '../utils/scoring';
import { RankCrest } from './RankCrest';

interface ArenaViewProps {
  profile: Profile;
  overallCR: number;
  categories: CategorySummary[];
  bests: Record<string, ExerciseBest>;
  sessionCount: number;
  totalVolumeLbs: number;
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
  onInspectExercise,
  onJumpToWorkout,
  onPreviewPromotion,
}) => {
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
              {profile.name} · {Math.round(profile.bodyweightLbs)} lbs · Season 1 Chop Shop Ladder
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
            <span className="meta-label">Sessions Logged</span>
            <strong>{sessionCount}</strong>
          </div>
          <div className="telemetry-item">
            <span className="meta-label">Conquest XP</span>
            <strong>{profile.conquestXP}</strong>
          </div>
          <div className="telemetry-item">
            <span className="meta-label">Total Tonnage</span>
            <strong>{formatWeight(totalVolumeLbs, profile.unit)}</strong>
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

      {/* 5 Muscle Group Brackets */}
      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">Arena Brackets (5 Strength Pillars)</h2>
          <p className="section-sub">
            Your Overall CR blends your top lifts across all 5 climbing &amp; gym strength brackets.
          </p>
        </div>

        <div className="bracket-grid">
          {categories.map((cat) => (
            <div key={cat.category} className="bracket-card">
              <div className="bracket-top">
                <RankCrest rank={cat.rank} size={46} />
                <div>
                  <div className="bracket-name">{cat.label}</div>
                  <div className="bracket-rank" style={{ color: cat.rank.accentColor }}>
                    {cat.rank.name}
                  </div>
                </div>
                <div className="bracket-cr">{cat.cr} CR</div>
              </div>
              <div className="bracket-meta">
                <span>
                  {cat.loggedCount > 0
                    ? `Top: ${cat.topExerciseName}`
                    : 'Not placed yet'}
                </span>
                <span>
                  {cat.loggedCount}/{cat.totalCount} lifts
                </span>
              </div>
            </div>
          ))}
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
                        ? ex.scoringType === 'reps_only'
                          ? `Best: ${best.bestReps} reps`
                          : ex.scoringType === 'timed_carry'
                            ? `Best: ${formatWeight(best.bestWeightLbs, profile.unit)}/hand × ${best.bestReps}s`
                            : ex.scoringType === 'bodyweight_plus'
                              ? `Best: BW+${formatWeight(best.bestWeightLbs, profile.unit)} × ${best.bestReps}`
                              : `Best: ${formatWeight(best.bestWeightLbs, profile.unit)} × ${best.bestReps}`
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

      {/* Full WoW PvP Ladder Reference */}
      <section className="panel-section">
        <div className="section-head">
          <h2 className="section-title">WoW PvP Division Ladder</h2>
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
