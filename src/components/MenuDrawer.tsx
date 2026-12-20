import React, { useEffect } from 'react';
import { BlockPhase, Profile, RankTier, TrainingLevel } from '../types';
import { TRAINING_LEVEL_META } from '../data/exercises';
import { THEMES, ThemeId, ThemeOption } from '../data/themes';
import { HeartRateStatus } from '../hooks/useHeartRateMonitor';
import { normalizeBlockOrder } from '../utils/storage';
import { RankCrest } from './RankCrest';

interface MenuDrawerProps {
  open: boolean;
  profile: Profile;
  rank: RankTier;
  overallCR: number;
  showInlineGifs: boolean;
  showMuscleMap: boolean;
  voiceEnabled: boolean;
  themeId: ThemeId;
  hrStatus: HeartRateStatus;
  hrBpm: number | null;
  hrDeviceName: string | null;
  onClose: () => void;
  onOpenHeartRate: () => void;
  onSelectTheme: (themeId: ThemeId) => void;
  onSetTrainingLevel: (level: TrainingLevel) => void;
  onSetBlockOrder: (order: BlockPhase[]) => void;
  onToggleInlineGifs: () => void;
  onToggleMuscleMap: () => void;
  onToggleVoice: () => void;
  onOpenAddLift: () => void;
  onLoadKeepItSimple: () => void;
  onJumpToSettings: () => void;
}

const PHASE_LABELS: Record<BlockPhase, { title: string; sub: string }> = {
  mobility: { title: 'Mobility & Stretches', sub: '10 min' },
  strength: { title: 'Strength Training', sub: '35 min' },
  cardio: { title: 'Cardio & Conditioning', sub: '15 min' },
};

export const MenuDrawer: React.FC<MenuDrawerProps> = ({
  open,
  profile,
  rank,
  overallCR,
  showInlineGifs,
  showMuscleMap,
  voiceEnabled,
  themeId,
  hrStatus,
  hrBpm,
  hrDeviceName,
  onClose,
  onOpenHeartRate,
  onSelectTheme,
  onSetTrainingLevel,
  onSetBlockOrder,
  onToggleInlineGifs,
  onToggleMuscleMap,
  onToggleVoice,
  onOpenAddLift,
  onLoadKeepItSimple,
  onJumpToSettings,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const blockOrder = normalizeBlockOrder(profile.blockOrder);
  const originalTheme = THEMES.find((t) => t.group === 'original')!;
  const darkThemes = THEMES.filter((t) => t.group === 'dark');
  const lightThemes = THEMES.filter((t) => t.group === 'light');

  const renderThemeBtn = (t: ThemeOption, isFull = false) => {
    const active = themeId === t.id;
    return (
      <button
        key={t.id}
        type="button"
        aria-pressed={active}
        className={`theme-swatch-btn ${active ? 'is-active' : ''} ${isFull ? 'is-full' : ''}`}
        onClick={() => onSelectTheme(t.id)}
      >
        <span
          className="theme-swatch-dot"
          style={{ backgroundColor: t.bgSwatch }}
          aria-hidden="true"
        >
          <span
            className="theme-swatch-accent"
            style={{ backgroundColor: t.accentSwatch }}
          />
        </span>
        <span className="theme-swatch-name">{t.name}</span>
        {isFull && <span className="theme-swatch-tag">Original</span>}
      </button>
    );
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= blockOrder.length) return;
    const next = [...blockOrder];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onSetBlockOrder(next);
  };

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Workout options menu"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer-panel">
        <div className="drawer-header">
          <div className="drawer-brand">
            <RankCrest rank={rank} size={34} />
            <div>
              <div className="drawer-title">{profile.name}</div>
              <div className="drawer-sub">
                {rank.shortName} · <span className="cr-inline">{overallCR} CR</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close menu"
          >
            ✕
          </button>
        </div>

        <div className="drawer-scroll">
          {/* 1. Workout Difficulty */}
          <section className="drawer-section">
            <h3 className="drawer-section-title">Workout Difficulty</h3>
            <div className="drawer-level-pills" role="tablist" aria-label="Workout difficulty">
              {(['beginner', 'intermediate', 'advanced'] as TrainingLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  role="tab"
                  aria-selected={profile.trainingLevel === lvl}
                  className={`level-pill ${profile.trainingLevel === lvl ? 'is-active' : ''}`}
                  onClick={() => onSetTrainingLevel(lvl)}
                >
                  {TRAINING_LEVEL_META[lvl].label}
                </button>
              ))}
            </div>
            <p className="drawer-hint">{TRAINING_LEVEL_META[profile.trainingLevel].summary}</p>
          </section>

          {/* 2. Display & Sound Toggles */}
          <section className="drawer-section">
            <h3 className="drawer-section-title">Workout Display</h3>

            <button
              type="button"
              role="switch"
              aria-checked={showInlineGifs}
              className="drawer-toggle-row"
              onClick={onToggleInlineGifs}
            >
              <div className="drawer-toggle-copy">
                <strong>Exercise Form GIFs</strong>
                <span>Show looping form clips on cards</span>
              </div>
              <span className={`toggle-switch ${showInlineGifs ? 'is-on' : ''}`} aria-hidden="true">
                <span className="toggle-knob" />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={showMuscleMap}
              className="drawer-toggle-row"
              onClick={onToggleMuscleMap}
            >
              <div className="drawer-toggle-copy">
                <strong>Muscle Body Map</strong>
                <span>Show glowing target muscle diagram</span>
              </div>
              <span className={`toggle-switch ${showMuscleMap ? 'is-on' : ''}`} aria-hidden="true">
                <span className="toggle-knob" />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={voiceEnabled}
              className="drawer-toggle-row"
              onClick={onToggleVoice}
            >
              <div className="drawer-toggle-copy">
                <strong>Timer Voice Cues</strong>
                <span>Spoken countdown &amp; milestone alerts</span>
              </div>
              <span className={`toggle-switch ${voiceEnabled ? 'is-on' : ''}`} aria-hidden="true">
                <span className="toggle-knob" />
              </span>
            </button>
          </section>

          {/* 3. App Theme (Original + 5 Dark + 5 Light) */}
          <section className="drawer-section">
            <h3 className="drawer-section-title">App Theme</h3>
            <div className="theme-group-block">
              <div className="theme-swatch-grid">
                {renderThemeBtn(originalTheme, true)}
              </div>
            </div>
            <div className="theme-group-block">
              <span className="theme-group-label">Dark Themes (5)</span>
              <div className="theme-swatch-grid">
                {darkThemes.map((t) => renderThemeBtn(t))}
              </div>
            </div>
            <div className="theme-group-block">
              <span className="theme-group-label">Light Themes (5)</span>
              <div className="theme-swatch-grid">
                {lightThemes.map((t) => renderThemeBtn(t))}
              </div>
            </div>
          </section>

          {/* 4. Workout Block Order */}
          <section className="drawer-section">
            <h3 className="drawer-section-title">Workout Order</h3>
            <p className="drawer-hint">Choose which block you like to do first, second, and third.</p>
            <div className="drawer-order-list">
              {blockOrder.map((phase, idx) => (
                <div key={phase} className="drawer-order-row">
                  <div className="drawer-order-left">
                    <span className="drawer-order-num">{idx + 1}</span>
                    <div>
                      <strong>{PHASE_LABELS[phase].title}</strong>
                      <span>{PHASE_LABELS[phase].sub}</span>
                    </div>
                  </div>
                  <div className="drawer-order-arrows">
                    <button
                      type="button"
                      className="btn-mini btn-reorder"
                      aria-label={`Move ${PHASE_LABELS[phase].title} earlier`}
                      disabled={idx === 0}
                      onClick={() => moveBlock(idx, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn-mini btn-reorder"
                      aria-label={`Move ${PHASE_LABELS[phase].title} later`}
                      disabled={idx === blockOrder.length - 1}
                      onClick={() => moveBlock(idx, 1)}
                    >
                      ↓
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Quick Actions */}
          <section className="drawer-section">
            <h3 className="drawer-section-title">Quick Actions</h3>
            <div className="drawer-actions">
              <button
                type="button"
                className="btn-keep-simple-drawer"
                onClick={() => {
                  onClose();
                  onLoadKeepItSimple();
                }}
              >
                <strong>Keep It Simple · The Big 3</strong>
                <span>Dead Hangs · Plank Hold · Wall Sit Iso</span>
              </button>
              <button
                type="button"
                className="btn-secondary btn-full drawer-hr-btn"
                onClick={() => {
                  onClose();
                  onOpenHeartRate();
                }}
              >
                <span className="drawer-hr-heart" aria-hidden="true">
                  ♥
                </span>
                <span>
                  {hrStatus === 'connected'
                    ? `Live HR: ${hrBpm ?? '--'} BPM (${hrDeviceName ?? 'Connected'})`
                    : 'Connect Fitbit Air / Heart Rate'}
                </span>
              </button>
              <button
                type="button"
                className="btn-secondary btn-full"
                onClick={() => {
                  onClose();
                  onOpenAddLift();
                }}
              >
                + Add an Exercise to Workout
              </button>
              <button
                type="button"
                className="btn-ghost btn-full drawer-settings-btn"
                onClick={() => {
                  onClose();
                  onJumpToSettings();
                }}
              >
                Profile Calibration &amp; Backup
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
