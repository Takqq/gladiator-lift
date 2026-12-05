import React, { useMemo, useState } from 'react';
import {
  MUSCLE_META,
  MuscleHeatEntry,
  MuscleId,
  computeBlockMuscleHeat,
} from '../data/muscles';

interface MuscleBodyMapProps {
  exercises: Array<{ id: string; shortName: string }>;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  defaultOpen?: boolean;
  collapsible?: boolean;
  storageKey?: string;
  scopeToggle?: {
    activeScope: 'block' | 'all';
    onChangeScope: (scope: 'block' | 'all') => void;
    blockLabel: string;
    allCount: number;
  };
}

/** Mirror a path string across x = 200 (centerline x = 100) by wrapping inside transform */
const MIRROR_TRANSFORM = 'translate(200, 0) scale(-1, 1)';

const HEAT_FILL: Record<0 | 1 | 2 | 3, string> = {
  0: '#1c212c',
  1: '#d97706', // amber secondary
  2: '#dc2626', // gladiator crimson primary
  3: '#ff2e4c', // molten scarlet heavy focus
};

const HEAT_STROKE: Record<0 | 1 | 2 | 3, string> = {
  0: '#2d3545',
  1: '#fbbf24',
  2: '#f87171',
  3: '#ff8a9b',
};

const HEAT_LABEL: Record<0 | 1 | 2 | 3, string> = {
  0: 'Untargeted',
  1: 'Secondary',
  2: 'Primary',
  3: 'Heavy Focus',
};

function readInitialOpen(storageKey: string | undefined, defaultOpen: boolean): boolean {
  if (!storageKey) return defaultOpen;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw === '0') return false;
    if (raw === '1') return true;
  } catch {
    // ignore storage errors
  }
  return defaultOpen;
}

export const MuscleBodyMap: React.FC<MuscleBodyMapProps> = ({
  exercises,
  title = 'Target Muscle Map',
  subtitle,
  compact = false,
  defaultOpen = true,
  collapsible = false,
  storageKey,
  scopeToggle,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(() => readInitialOpen(storageKey, defaultOpen));
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleId | null>(null);

  const heatMap = useMemo(() => computeBlockMuscleHeat(exercises), [exercises]);

  const targetedList = useMemo(() => {
    return (Object.values(heatMap) as MuscleHeatEntry[])
      .filter((e) => e.level > 0)
      .sort((a, b) => b.score - a.score || b.primaryExercises.length - a.primaryExercises.length);
  }, [heatMap]);

  const primaryCount = targetedList.filter((e) => e.level >= 2).length;
  const secondaryCount = targetedList.filter((e) => e.level === 1).length;

  const toggleOpen = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, next ? '1' : '0');
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const handleSelect = (id: MuscleId) => {
    setSelectedMuscle((prev) => (prev === id ? null : id));
  };

  const renderMuscleGroup = (
    id: MuscleId,
    leftPaths: React.ReactNode,
    options?: { symmetric?: boolean; centerPaths?: React.ReactNode }
  ) => {
    const entry = heatMap[id];
    const level = entry?.level ?? 0;
    const isSelected = selectedMuscle === id;
    const symmetric = options?.symmetric ?? true;

    return (
      <g
        key={id}
        role="button"
        tabIndex={0}
        aria-label={`${MUSCLE_META[id].label}: ${HEAT_LABEL[level]}`}
        className={`muscle-zone level-${level} ${isSelected ? 'is-selected' : ''}`}
        fill={HEAT_FILL[level]}
        stroke={isSelected ? '#fbbf24' : HEAT_STROKE[level]}
        strokeWidth={isSelected ? 2 : level > 0 ? 1.1 : 0.9}
        strokeLinejoin="round"
        filter={level === 3 ? 'url(#muscle-glow-heavy)' : level === 2 ? 'url(#muscle-glow-primary)' : undefined}
        onClick={() => handleSelect(id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleSelect(id);
          }
        }}
      >
        {leftPaths}
        {symmetric && <g transform={MIRROR_TRANSFORM}>{leftPaths}</g>}
        {options?.centerPaths}
      </g>
    );
  };

  const activeDetail = selectedMuscle ? heatMap[selectedMuscle] : null;

  return (
    <section
      className={`muscle-map-card ${compact ? 'is-compact' : ''} ${!isOpen && collapsible ? 'is-collapsed' : ''}`}
      aria-label={title}
    >
      <div className="muscle-map-head">
        <div className="muscle-map-head-row1">
          <div className="muscle-map-title-row">
            <h3 className="muscle-map-title">{title}</h3>
            <span className="muscle-map-count-pill">
              {primaryCount} primary{secondaryCount > 0 ? ` · ${secondaryCount} sec` : ''}
            </span>
          </div>
          {collapsible && (
            <button
              type="button"
              className="muscle-collapse-btn"
              onClick={toggleOpen}
              aria-expanded={isOpen}
            >
              {isOpen ? 'Hide ▴' : 'Show Body Map ▾'}
            </button>
          )}
        </div>

        {isOpen && (scopeToggle || subtitle) && (
          <div className="muscle-map-head-row2">
            {scopeToggle && (
              <div className="muscle-scope-tabs" role="tablist" aria-label="Muscle map scope">
                <button
                  type="button"
                  role="tab"
                  aria-selected={scopeToggle.activeScope === 'block'}
                  className={`muscle-scope-btn ${scopeToggle.activeScope === 'block' ? 'is-active' : ''}`}
                  onClick={() => scopeToggle.onChangeScope('block')}
                >
                  {scopeToggle.blockLabel}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scopeToggle.activeScope === 'all'}
                  className={`muscle-scope-btn ${scopeToggle.activeScope === 'all' ? 'is-active' : ''}`}
                  onClick={() => scopeToggle.onChangeScope('all')}
                >
                  Full Session ({scopeToggle.allCount})
                </button>
              </div>
            )}
            {subtitle && <p className="muscle-map-sub">{subtitle}</p>}
          </div>
        )}
      </div>

      {(!collapsible || isOpen) && (
        <div className="muscle-map-body">
          {/* Dual Front + Back Anatomical SVG */}
          <div className="muscle-svg-grid">
            {/* Shared SVG glow filters */}
            <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
              <defs>
                <filter id="muscle-glow-heavy" x="-25%" y="-25%" width="150%" height="150%">
                  <feDropShadow dx="0" dy="0" stdDeviation="2.6" floodColor="#ff2e4c" floodOpacity="0.65" />
                </filter>
                <filter id="muscle-glow-primary" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="0" stdDeviation="1.6" floodColor="#dc2626" floodOpacity="0.45" />
                </filter>
              </defs>
            </svg>

            {/* ================= FRONT (ANTERIOR) ================= */}
            <div className="muscle-figure-col">
              <span className="muscle-side-label">FRONT</span>
              <svg
                viewBox="0 0 200 400"
                className="muscle-body-svg"
                role="img"
                aria-label="Front view anatomical muscle diagram"
              >
                {/* Base Human Silhouette (Anterior) */}
                <g className="body-silhouette" fill="#13161d" stroke="#2c3342" strokeWidth="1.4" strokeLinejoin="round">
                  {/* Head & Neck */}
                  <ellipse cx="100" cy="31" rx="14.5" ry="18.5" />
                  <path d="M 91 47 L 90 61 L 110 61 L 109 47 Z" />
                  {/* Torso + Shoulders + Pelvis */}
                  <path d="M 90 59 C 78 63 63 66 55 75 C 48 84 46 98 46 112 L 42 146 L 35 190 L 30 208 C 28 216 32 223 36 223 C 40 223 44 216 45 206 L 52 192 L 60 148 L 65 112 L 69 138 L 72 178 C 67 192 64 214 66 244 L 72 296 C 69 314 68 336 74 368 L 71 384 C 69 390 78 393 87 390 C 92 388 92 380 90 370 L 94 318 L 96 294 L 99 224 L 101 224 L 104 294 L 106 318 L 110 370 C 108 380 108 388 113 390 C 122 393 131 390 129 384 L 126 368 C 132 336 131 314 128 296 L 134 244 C 136 214 133 192 128 178 L 131 138 L 135 112 L 140 148 L 148 192 L 155 206 C 156 216 160 223 164 223 C 168 223 172 216 170 208 L 165 190 L 158 146 L 154 112 C 154 98 152 84 145 75 C 137 66 122 63 110 59 Z" />
                  {/* Subtle Clavicle & Knee Anatomical Guides */}
                  <path d="M 69 72 Q 85 75 98 73 M 131 72 Q 115 75 102 73" fill="none" stroke="#262c3a" strokeWidth="1" />
                  <ellipse cx="83" cy="298" rx="6.5" ry="5" fill="#171b24" stroke="#283040" strokeWidth="1" />
                  <ellipse cx="117" cy="298" rx="6.5" ry="5" fill="#171b24" stroke="#283040" strokeWidth="1" />
                </g>

                {/* Upper Traps (front slope) */}
                {renderMuscleGroup(
                  'traps-upper-back',
                  <path d="M 90 58 C 82 63 72 67 66 71 L 78 73 L 91 67 Z" />
                )}

                {/* Front Deltoids */}
                {renderMuscleGroup(
                  'front-delts',
                  <path d="M 67 72 C 57 73 50 82 49 95 C 49 101 53 105 58 104 C 63 97 67 86 69 76 Z" />
                )}

                {/* Chest (Pecs) */}
                {renderMuscleGroup(
                  'chest',
                  <path d="M 70 76 C 78 74 92 75 98 78 L 98 110 C 89 115 76 113 69 105 C 67 96 68 85 70 76 Z" />
                )}

                {/* Lats (Anterior V-Taper Flare) */}
                {renderMuscleGroup(
                  'lats',
                  <path d="M 67 107 C 71 112 73 116 74 124 L 73 147 C 69 138 66 122 67 107 Z" />
                )}

                {/* Biceps */}
                {renderMuscleGroup(
                  'biceps',
                  <path d="M 59 106 C 53 106 48 110 47 122 C 46 134 48 144 53 148 C 58 145 61 134 62 121 C 62 113 61 108 59 106 Z" />
                )}

                {/* Forearms (Anterior Flexors & Brachioradialis) */}
                {renderMuscleGroup(
                  'forearms',
                  <path d="M 53 151 C 47 151 43 158 41 171 L 37 196 L 44 198 L 52 175 C 55 165 56 156 53 151 Z" />
                )}

                {/* Core (6-Pack Rectus Abdominis + Obliques) */}
                {renderMuscleGroup(
                  'core',
                  <>
                    {/* Oblique Wing */}
                    <path d="M 75 119 C 78 121 81 124 82 132 L 83 177 C 77 175 73 168 73 156 Z" />
                    {/* 3 Abdominal Segments (left column) */}
                    <path d="M 85 117 L 98 117 L 98 134 L 85 133 Z" />
                    <path d="M 85 137 L 98 137 L 98 154 L 85 153 Z" />
                    <path d="M 86 157 L 98 157 L 98 182 C 92 183 87 177 86 168 Z" />
                  </>
                )}

                {/* Hip Flexors (Psoas / TFL Diagonal Crease) */}
                {renderMuscleGroup(
                  'hip-flexors',
                  <path d="M 73 181 C 79 183 86 187 93 196 L 87 205 C 79 200 73 195 70 190 Z" />
                )}

                {/* Inner Thighs (Adductors) */}
                {renderMuscleGroup(
                  'adductors',
                  <path d="M 94 205 L 98 214 L 94 268 L 87 254 C 86 236 89 218 94 205 Z" />
                )}

                {/* Quads (Sweep + Teardrop) */}
                {renderMuscleGroup(
                  'quads',
                  <>
                    {/* Outer & Rectus Femoris */}
                    <path d="M 70 196 C 66 214 66 244 71 278 L 78 287 L 84 274 L 86 210 Z" />
                    {/* Vastus Medialis Teardrop */}
                    <path d="M 87 248 L 93 266 C 93 279 88 288 81 288 L 81 273 Z" />
                  </>
                )}

                {/* Calves / Anterior Shin & Ankle */}
                {renderMuscleGroup(
                  'calves',
                  <path d="M 75 312 C 71 324 72 344 77 368 L 86 368 C 89 346 90 326 87 312 Z" />
                )}
              </svg>
            </div>

            {/* ================= BACK (POSTERIOR) ================= */}
            <div className="muscle-figure-col">
              <span className="muscle-side-label">BACK</span>
              <svg
                viewBox="0 0 200 400"
                className="muscle-body-svg"
                role="img"
                aria-label="Back view anatomical muscle diagram"
              >
                {/* Base Human Silhouette (Posterior) */}
                <g className="body-silhouette" fill="#13161d" stroke="#2c3342" strokeWidth="1.4" strokeLinejoin="round">
                  {/* Head & Neck */}
                  <ellipse cx="100" cy="31" rx="14.5" ry="18.5" />
                  <path d="M 91 47 L 90 61 L 110 61 L 109 47 Z" />
                  {/* Torso + Arms + Legs */}
                  <path d="M 90 59 C 78 63 63 66 55 75 C 48 84 46 98 46 112 L 42 146 L 35 190 L 30 208 C 28 216 32 223 36 223 C 40 223 44 216 45 206 L 52 192 L 60 148 L 65 112 L 69 138 L 72 178 C 67 192 64 214 66 244 L 72 296 C 69 314 68 336 74 368 L 71 384 C 69 390 78 393 87 390 C 92 388 92 380 90 370 L 94 318 L 96 294 L 99 224 L 101 224 L 104 294 L 106 318 L 110 370 C 108 380 108 388 113 390 C 122 393 131 390 129 384 L 126 368 C 132 336 131 314 128 296 L 134 244 C 136 214 133 192 128 178 L 131 138 L 135 112 L 140 148 L 148 192 L 155 206 C 156 216 160 223 164 223 C 168 223 172 216 170 208 L 165 190 L 158 146 L 154 112 C 154 98 152 84 145 75 C 137 66 122 63 110 59 Z" />
                  {/* Spine Center Groove */}
                  <line x1="100" y1="62" x2="100" y2="180" stroke="#262c3a" strokeWidth="1" />
                </g>

                {/* Upper Back & Traps (Diamond Trapezius + Rhomboids) */}
                {renderMuscleGroup(
                  'traps-upper-back',
                  <path d="M 98 58 L 91 58 C 82 64 73 68 68 74 L 76 96 L 86 116 L 98 136 Z" />
                )}

                {/* Rear Delts & Rotator Cuff */}
                {renderMuscleGroup(
                  'rear-delts',
                  <path d="M 67 74 C 56 76 49 85 49 97 C 50 104 56 107 62 104 L 72 95 Z" />
                )}

                {/* Lats (Wide Athletic V-Taper Wings) */}
                {renderMuscleGroup(
                  'lats',
                  <path d="M 73 98 L 66 110 C 66 130 70 148 76 165 L 82 150 L 96 140 L 84 118 Z" />
                )}

                {/* Triceps */}
                {renderMuscleGroup(
                  'triceps',
                  <path d="M 60 106 C 53 107 48 112 47 124 C 46 136 48 145 53 149 C 58 145 62 134 62 120 Z" />
                )}

                {/* Forearms (Posterior Extensors) */}
                {renderMuscleGroup(
                  'forearms',
                  <path d="M 53 152 C 47 152 43 159 41 172 L 37 196 L 44 198 L 52 175 C 55 165 56 156 53 152 Z" />
                )}

                {/* Lower Back (Lumbar Erectors) */}
                {renderMuscleGroup(
                  'lower-back',
                  <path d="M 97 143 L 84 152 L 78 175 L 97 180 Z" />
                )}

                {/* Glutes & Hip Rotators */}
                {renderMuscleGroup(
                  'glutes',
                  <path d="M 76 181 L 98 183 L 98 228 C 86 235 72 230 68 214 C 67 199 70 187 76 181 Z" />
                )}

                {/* Inner Thighs (Adductors Posterior Peek) */}
                {renderMuscleGroup(
                  'adductors',
                  <path d="M 94 232 L 98 231 L 96 270 L 92 260 Z" />
                )}

                {/* Hamstrings */}
                {renderMuscleGroup(
                  'hamstrings',
                  <path d="M 69 229 C 75 235 83 236 89 234 L 88 287 C 82 291 75 289 72 281 C 69 264 68 244 69 229 Z" />
                )}

                {/* Calves & Achilles */}
                {renderMuscleGroup(
                  'calves',
                  <>
                    {/* Gastrocnemius Twin Bellies */}
                    <path d="M 73 309 C 69 321 70 338 76 349 L 87 349 C 93 338 93 321 89 309 C 84 313 78 313 73 309 Z" />
                    {/* Soleus & Achilles Tendon */}
                    <path d="M 77 351 L 86 351 L 84 373 L 78 373 Z" />
                  </>
                )}
              </svg>
            </div>
          </div>

          {/* Heat Legend */}
          <div className="muscle-legend-row" aria-label="Muscle heat intensity legend">
            <span className="legend-item">
              <span className="legend-dot level-3" /> Heavy
            </span>
            <span className="legend-item">
              <span className="legend-dot level-2" /> Primary
            </span>
            <span className="legend-item">
              <span className="legend-dot level-1" /> Secondary
            </span>
            <span className="legend-item">
              <span className="legend-dot level-0" /> Rested
            </span>
          </div>

          {/* Interactive Muscle Detail Popout (when tapped) */}
          {activeDetail && (
            <div className="muscle-detail-box" role="status">
              <div className="muscle-detail-top">
                <div className="muscle-detail-title-wrap">
                  <span className={`legend-dot level-${activeDetail.level}`} />
                  <strong>{MUSCLE_META[activeDetail.muscleId].label}</strong>
                  <span className={`muscle-intensity-tag level-${activeDetail.level}`}>
                    {HEAT_LABEL[activeDetail.level]}
                  </span>
                </div>
                <button
                  type="button"
                  className="muscle-detail-close"
                  onClick={() => setSelectedMuscle(null)}
                  aria-label="Clear selected muscle"
                >
                  ✕
                </button>
              </div>
              {activeDetail.level === 0 ? (
                <p className="muscle-detail-empty">
                  Not targeted by the exercises currently selected.
                </p>
              ) : (
                <div className="muscle-detail-lists">
                  {activeDetail.primaryExercises.length > 0 && (
                    <div className="muscle-detail-line">
                      <span className="detail-role primary">Primary:</span>{' '}
                      <span>{activeDetail.primaryExercises.join(' · ')}</span>
                    </div>
                  )}
                  {activeDetail.secondaryExercises.length > 0 && (
                    <div className="muscle-detail-line">
                      <span className="detail-role secondary">Secondary:</span>{' '}
                      <span>{activeDetail.secondaryExercises.join(' · ')}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tappable Top Targeted Muscle Chips */}
          {!compact && targetedList.length > 0 && (
            <div className="muscle-chip-strip" aria-label="Targeted muscle groups">
              {targetedList.map((entry) => {
                const isSel = selectedMuscle === entry.muscleId;
                const totalHits = entry.primaryExercises.length + entry.secondaryExercises.length;
                return (
                  <button
                    key={entry.muscleId}
                    type="button"
                    className={`muscle-chip level-${entry.level} ${isSel ? 'is-selected' : ''}`}
                    onClick={() => handleSelect(entry.muscleId)}
                  >
                    <span className={`legend-dot level-${entry.level}`} />
                    <span>{MUSCLE_META[entry.muscleId].shortLabel}</span>
                    <span className="muscle-chip-hits">{totalHits}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!compact && targetedList.length === 0 && (
            <p className="muscle-empty-hint">
              Add exercises to this block to light up your target muscle zones.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
