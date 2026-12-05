import React, { useEffect, useState } from 'react';
import { ExerciseCategory, Profile, RankTier } from '../types';
import { formatWeight } from '../utils/scoring';
import { playLiftRankUpChime, playPromotionFanfare } from '../utils/storage';
import { RankCrest } from './RankCrest';

export interface SessionExerciseOutcome {
  exerciseId: string;
  name: string;
  category: ExerciseCategory;
  setsCount: number;
  bestDisplay: string;
  newCR: number;
  crGain: number;
  newRank: RankTier;
  isNewPR: boolean;
  isFirstPlacement: boolean;
  prDeltaLabel?: string | null;
  rankUpTo?: string;
}

export interface SessionAchievement {
  label: string;
  detail: string;
  tone: 'crimson' | 'green' | 'gold';
}

export interface XpLineItem {
  label: string;
  xp: number;
}

export interface SessionResultSummary {
  routineLabel: string;
  crBefore: number;
  crAfter: number;
  rankBefore: RankTier;
  rankAfter: RankTier;
  promoted: boolean;
  totalVolumeLbs: number;
  conquestAward: number;
  completedSets: number;
  durationMin: number;
  achievements?: SessionAchievement[];
  outcomes?: SessionExerciseOutcome[];
  xpBreakdown?: XpLineItem[];
  isPreview?: boolean;
}

interface SessionSummaryModalProps {
  summary: SessionResultSummary | null;
  profile: Profile;
  onClose: () => void;
  onViewArena: () => void;
}

const EMBER_ANGLES = Array.from({ length: 16 }, (_, i) => i * 22.5);

export const SessionSummaryModal: React.FC<SessionSummaryModalProps> = ({
  summary,
  profile,
  onClose,
  onViewArena,
}) => {
  // 3-stage cinematic promotion choreography: 'charge' -> 'impact' -> 'settled'
  const [stage, setStage] = useState<'charge' | 'impact' | 'settled'>('settled');
  const [displayCR, setDisplayCR] = useState<number>(0);

  useEffect(() => {
    if (!summary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [summary, onClose]);

  useEffect(() => {
    if (!summary) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setStage('settled');
      setDisplayCR(summary.crAfter);
      return;
    }

    const crMoved = summary.crAfter !== summary.crBefore;
    const hasPRs = Boolean(summary.outcomes?.some((o) => o.isNewPR));

    if (summary.promoted) {
      setStage('charge');
      setDisplayCR(summary.crBefore);
      playPromotionFanfare(summary.rankAfter.tierIndex >= 7);
    } else {
      setStage('settled');
      setDisplayCR(crMoved ? summary.crBefore : summary.crAfter);
      if (hasPRs || summary.crAfter > summary.crBefore) {
        playLiftRankUpChime();
      }
    }

    const tImpact = summary.promoted ? window.setTimeout(() => setStage('impact'), 620) : undefined;
    const tSettled = summary.promoted ? window.setTimeout(() => setStage('settled'), 1350) : undefined;

    if (!crMoved) {
      return () => {
        if (tImpact) window.clearTimeout(tImpact);
        if (tSettled) window.clearTimeout(tSettled);
      };
    }

    // Smoothly animate CR counter from crBefore -> crAfter
    const startMs = performance.now();
    const durationMs = summary.promoted ? 1150 : 850;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startMs;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayCR(Math.round(summary.crBefore + (summary.crAfter - summary.crBefore) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (tImpact) window.clearTimeout(tImpact);
      if (tSettled) window.clearTimeout(tSettled);
      cancelAnimationFrame(rafId);
    };
  }, [summary]);

  if (!summary) return null;

  const delta = summary.crAfter - summary.crBefore;
  const showingNewCrest = !summary.promoted || stage !== 'charge';
  const activeCrestRank = showingNewCrest ? summary.rankAfter : summary.rankBefore;
  const isEliteTier = summary.rankAfter.tierIndex >= 8;
  const achievements = summary.achievements ?? [];
  const outcomes = summary.outcomes ?? [];
  const xpBreakdown = summary.xpBreakdown ?? [];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal-panel summary-modal ${summary.promoted ? 'is-promotion' : ''} stage-${stage}`}
      >
        <div className="summary-scroll-body">
          <div className="summary-top">
            <p className="meta-label promo-kicker">
              {summary.isPreview
                ? 'ARENA PROMOTION PREVIEW'
                : summary.promoted
                  ? 'ARENA PROMOTION UNLOCKED'
                  : 'WORKOUT COMPLETE'}
            </p>
            <h2
              id="summary-modal-title"
              className="summary-headline"
              style={showingNewCrest && summary.promoted ? { color: summary.rankAfter.accentColor } : undefined}
            >
              {summary.promoted
                ? showingNewCrest
                  ? summary.rankAfter.name
                  : summary.rankBefore.name
                : summary.routineLabel}
            </h2>
            {summary.promoted && showingNewCrest && (
              <div className="promo-subtitle">{summary.rankAfter.title}</div>
            )}
          </div>

          {/* Animated Crest Stage with Shockwave & Forged Ember Sparks */}
          <div className="summary-crest-block">
            <div className={`crest-stage stage-${stage} ${isEliteTier ? 'is-elite' : ''}`}>
              {summary.promoted && stage === 'charge' && <span className="charge-ring" aria-hidden="true" />}

              {summary.promoted && stage !== 'charge' && (
                <>
                  <span className="impact-shockwave" aria-hidden="true" />
                  <span className="impact-shockwave is-secondary" aria-hidden="true" />
                  <div className="ember-burst" aria-hidden="true">
                    {EMBER_ANGLES.map((deg, idx) => (
                      <span
                        key={deg}
                        className={`ember-spark ${idx % 3 === 0 ? 'is-steel' : ''}`}
                        style={
                          {
                            '--angle': `${deg}deg`,
                            '--dist': `${idx % 2 === 0 ? 86 : 64}px`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>
                </>
              )}

              <div className={`crest-actor ${showingNewCrest && summary.promoted ? 'is-slam' : ''}`}>
                <RankCrest rank={activeCrestRank} size={summary.isPreview ? 124 : 96} />
                {summary.promoted && showingNewCrest && <span className="crest-sheen" aria-hidden="true" />}
              </div>
            </div>

            <div className="summary-cr-display">
              <span className="summary-cr-num">{displayCR} CR</span>
              {delta > 0 && <span className="summary-cr-delta">+{delta} CR</span>}
            </div>

            {summary.promoted && (
              <p className="summary-promo-copy">
                {profile.name} promoted from <strong>{summary.rankBefore.name}</strong> to{' '}
                <strong style={{ color: summary.rankAfter.accentColor }}>
                  {summary.rankAfter.name}
                </strong>
              </p>
            )}
          </div>

          {!summary.isPreview && (
            <>
              {/* Key Metrics Row */}
              <div className="summary-metrics">
                <div>
                  <span className="meta-label">Sets</span>
                  <strong>{summary.completedSets}</strong>
                </div>
                <div>
                  <span className="meta-label">Volume</span>
                  <strong>{formatWeight(summary.totalVolumeLbs, profile.unit)}</strong>
                </div>
                <div>
                  <span className="meta-label">Time</span>
                  <strong>{summary.durationMin}m</strong>
                </div>
                <div>
                  <span className="meta-label">XP Earned</span>
                  <strong className="xp-val">+{summary.conquestAward}</strong>
                </div>
              </div>

              {/* Achievements / Dopamine Badges Unlocked */}
              {achievements.length > 0 && (
                <div className="victory-badges">
                  {achievements.map((ach, idx) => (
                    <div key={idx} className={`victory-badge tone-${ach.tone}`}>
                      <strong>{ach.label}</strong>
                      <span>{ach.detail}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* What Gave You Rating & PRs (Exercise-by-Exercise Accomplishment List) */}
              {outcomes.length > 0 && (
                <div className="victory-section">
                  <div className="victory-section-head">
                    <span className="meta-label">Accomplished This Session ({outcomes.length})</span>
                    <span className="meta-label">Rating Impact</span>
                  </div>
                  <div className="victory-outcome-list">
                    {outcomes.map((o) => (
                      <div
                        key={o.exerciseId}
                        className={`victory-outcome-row ${o.isNewPR || o.rankUpTo ? 'is-highlight' : ''}`}
                      >
                        <div className="victory-outcome-left">
                          <RankCrest rank={o.newRank} size={30} />
                          <div className="victory-outcome-copy">
                            <div className="victory-outcome-name">{o.name}</div>
                            <div className="victory-outcome-meta">
                              {o.setsCount} {o.setsCount === 1 ? 'set' : 'sets'} · Best: {o.bestDisplay}
                            </div>
                          </div>
                        </div>
                        <div className="victory-outcome-right">
                          {o.rankUpTo ? (
                            <span className="outcome-pill is-rankup">↑ {o.rankUpTo}</span>
                          ) : o.isNewPR ? (
                            <span className="outcome-pill is-pr">
                              PR {o.prDeltaLabel ? o.prDeltaLabel : ''}
                            </span>
                          ) : o.isFirstPlacement ? (
                            <span className="outcome-pill is-placed">Placed</span>
                          ) : null}
                          <span className={`outcome-cr ${o.crGain > 0 ? 'is-gain' : ''}`}>
                            {o.crGain > 0 ? `+${o.crGain} CR` : `${o.newCR} CR`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Exact Conquest XP Breakdown */}
              {xpBreakdown.length > 0 && (
                <div className="victory-section">
                  <span className="meta-label">Conquest XP Breakdown</span>
                  <div className="xp-receipt">
                    {xpBreakdown.map((item, idx) => (
                      <div key={idx} className="xp-receipt-row">
                        <span>{item.label}</span>
                        <strong>+{item.xp} XP</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="summary-actions">
          {!summary.isPreview && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onClose();
                onViewArena();
              }}
            >
              Inspect Arena Ladder
            </button>
          )}
          <button
            type="button"
            className={summary.isPreview ? 'btn-primary' : 'btn-secondary'}
            onClick={onClose}
          >
            {summary.isPreview ? 'Close Preview' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
