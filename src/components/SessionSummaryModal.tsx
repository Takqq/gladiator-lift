import React, { useEffect } from 'react';
import { Profile, RankTier } from '../types';
import { formatWeight } from '../utils/scoring';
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
}

interface SessionSummaryModalProps {
  summary: SessionResultSummary | null;
  profile: Profile;
  onClose: () => void;
  onViewArena: () => void;
}

export const SessionSummaryModal: React.FC<SessionSummaryModalProps> = ({
  summary,
  profile,
  onClose,
  onViewArena,
}) => {
  useEffect(() => {
    if (!summary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [summary, onClose]);

  if (!summary) return null;

  const delta = summary.crAfter - summary.crBefore;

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
      <div className="modal-panel summary-modal">
        <div className="summary-top">
          <p className="meta-label">
            {summary.promoted ? 'ARENA PROMOTION UNLOCKED' : 'SESSION LOCKED IN'}
          </p>
          <h2 id="summary-modal-title" className="summary-headline">
            {summary.promoted ? summary.rankAfter.name : summary.routineLabel}
          </h2>
        </div>

        <div className="summary-crest-block">
          <RankCrest rank={summary.rankAfter} size={108} />
          <div className="summary-cr-display">
            <span className="summary-cr-num">{summary.crAfter} CR</span>
            {delta > 0 && <span className="summary-cr-delta">+{delta} CR</span>}
          </div>
          {summary.promoted && (
            <p className="summary-promo-copy">
              {profile.name} promoted from {summary.rankBefore.name} to{' '}
              <strong>{summary.rankAfter.name}</strong> ({summary.rankAfter.title}).
            </p>
          )}
        </div>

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

        <div className="summary-actions">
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
          <button type="button" className="btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
