import React, { useEffect, useState } from 'react';
import { Profile, RankTier } from '../types';
import { formatWeight } from '../utils/scoring';
import { playPromotionFanfare } from '../utils/storage';
import { RankCrest } from './RankCrest';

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

    if (!summary.promoted || prefersReduced) {
      setStage('settled');
      setDisplayCR(summary.crAfter);
      return;
    }

    setStage('charge');
    setDisplayCR(summary.crBefore);
    playPromotionFanfare(summary.rankAfter.tierIndex >= 7);

    const tImpact = window.setTimeout(() => setStage('impact'), 620);
    const tSettled = window.setTimeout(() => setStage('settled'), 1350);

    // Smoothly animate CR counter from crBefore -> crAfter across 1.15s
    const startMs = performance.now();
    const durationMs = 1150;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startMs;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayCR(Math.round(summary.crBefore + (summary.crAfter - summary.crBefore) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(tImpact);
      window.clearTimeout(tSettled);
      cancelAnimationFrame(rafId);
    };
  }, [summary]);

  if (!summary) return null;

  const delta = summary.crAfter - summary.crBefore;
  const showingNewCrest = !summary.promoted || stage !== 'charge';
  const activeCrestRank = showingNewCrest ? summary.rankAfter : summary.rankBefore;
  const isEliteTier = summary.rankAfter.tierIndex >= 8;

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
        <div className="summary-top">
          <p className="meta-label promo-kicker">
            {summary.isPreview
              ? 'ARENA PROMOTION PREVIEW'
              : summary.promoted
                ? 'ARENA PROMOTION UNLOCKED'
                : 'SESSION LOCKED IN'}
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
              <RankCrest rank={activeCrestRank} size={124} />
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
          <div className="summary-metrics">
            <div>
              <span className="meta-label">Sets Logged</span>
              <strong>{summary.completedSets}</strong>
            </div>
            <div>
              <span className="meta-label">Volume</span>
              <strong>{formatWeight(summary.totalVolumeLbs, profile.unit)}</strong>
            </div>
            <div>
              <span className="meta-label">Conquest XP</span>
              <strong>+{summary.conquestAward}</strong>
            </div>
          </div>
        )}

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
          <button type="button" className={summary.isPreview ? 'btn-primary' : 'btn-secondary'} onClick={onClose}>
            {summary.isPreview ? 'Close Preview' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
