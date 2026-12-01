import React from 'react';
import { RankTier } from '../types';

interface RankCrestProps {
  rank: RankTier;
  size?: number;
  className?: string;
}

/**
 * Custom angular WoW PvP-inspired forged steel & crimson rank crests.
 * Scales progressively in silhouette complexity from Unranked (0) -> Rank 1 Gladiator (10).
 */
export const RankCrest: React.FC<RankCrestProps> = ({ rank, size = 48, className }) => {
  const tier = rank.tierIndex;
  const primary = rank.accentColor;
  const trim = rank.trimColor;
  const isR1 = tier >= 10;
  const hasWings = tier >= 7; // Duelist, Elite, Gladiator, R1 Gladiator
  const hasCrown = tier >= 8; // Elite, Gladiator, R1 Gladiator
  const hasCrossedBlades = tier >= 3; // Challenger I+
  const hasSpikes = tier >= 5; // Rival I+

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={`${rank.name} crest`}
      role="img"
    >
      {/* Outer angular wings for Duelist -> Rank 1 Gladiator */}
      {hasWings && (
        <g>
          <path
            d={
              isR1
                ? 'M18 32L4 20L10 38L4 44L16 52L10 60L22 62Z'
                : 'M20 34L6 24L13 42L8 50L22 58Z'
            }
            fill={isR1 ? '#D92638' : trim}
            stroke={isR1 ? '#E2A83E' : primary}
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <path
            d={
              isR1
                ? 'M78 32L92 20L86 38L92 44L80 52L86 60L74 62Z'
                : 'M76 34L90 24L83 42L88 50L74 58Z'
            }
            fill={isR1 ? '#D92638' : trim}
            stroke={isR1 ? '#E2A83E' : primary}
            strokeWidth="2"
            strokeLinejoin="miter"
          />
        </g>
      )}

      {/* Crossed arena blades behind shield for Challenger I+ */}
      {hasCrossedBlades && (
        <g stroke={tier >= 9 ? '#F2F4F7' : '#8B95A3'} strokeWidth="3.2" strokeLinecap="square">
          <line x1="20" y1="22" x2="76" y2="78" />
          <line x1="76" y1="22" x2="20" y2="78" />
          <line x1="16" y1="28" x2="26" y2="18" stroke={primary} strokeWidth="2.5" />
          <line x1="80" y1="28" x2="70" y2="18" stroke={primary} strokeWidth="2.5" />
        </g>
      )}

      {/* Crown / Sovereign Horns for Elite -> R1 Gladiator */}
      {hasCrown && (
        <path
          d={
            isR1
              ? 'M30 22L36 8L48 16L60 8L66 22H30Z'
              : 'M34 22L40 12L48 18L56 12L62 22H34Z'
          }
          fill={isR1 ? '#E2A83E' : primary}
          stroke="#0E0F12"
          strokeWidth="2"
        />
      )}

      {/* Base forged shield body */}
      <path
        d="M48 16L76 28V54C76 70 63 81 48 86C33 81 20 70 20 54V28L48 16Z"
        fill="#16181D"
        stroke={primary}
        strokeWidth={tier >= 7 ? '3.5' : '2.8'}
      />

      {/* Inner beveled iron plate */}
      <path
        d="M48 23L69 32V53C69 65 59 74 48 78C37 74 27 65 27 53V32L48 23Z"
        fill="#1E2129"
        stroke={trim}
        strokeWidth="1.8"
      />

      {/* Rival+ side plate spikes */}
      {hasSpikes && (
        <g fill={primary}>
          <polygon points="20,40 12,45 20,50" />
          <polygon points="76,40 84,45 76,50" />
        </g>
      )}

      {/* Center insignia scaled by tier */}
      {tier === 0 && (
        <rect x="44" y="38" width="8" height="24" fill="#6A7280" />
      )}
      {tier >= 1 && tier <= 2 && (
        <g fill={primary}>
          <polygon points="48,32 56,50 48,68 40,50" />
          {tier === 2 && <rect x="35" y="47" width="26" height="5" fill="#F2F4F7" />}
        </g>
      )}
      {tier >= 3 && tier <= 6 && (
        <g>
          <polygon points="48,30 58,48 48,70 38,48" fill={primary} />
          <polygon points="48,37 53,48 48,62 43,48" fill="#0E0F12" />
          {tier % 2 === 0 && <circle cx="48" cy="48" r="3.5" fill="#F2F4F7" />}
        </g>
      )}
      {tier >= 7 && (
        <g>
          <path
            d="M48 29L60 47L48 71L36 47L48 29Z"
            fill={tier >= 9 ? '#D92638' : primary}
            stroke={isR1 ? '#E2A83E' : '#F2F4F7'}
            strokeWidth="1.8"
          />
          <path
            d="M34 45L44 49L34 53V45ZM62 45L52 49L62 53V45Z"
            fill={isR1 ? '#E2A83E' : '#F2F4F7'}
          />
          {isR1 && (
            <text
              x="48"
              y="54"
              textAnchor="middle"
              fill="#F2F4F7"
              fontSize="11"
              fontWeight="800"
              fontFamily="Barlow Condensed, sans-serif"
            >
              R1
            </text>
          )}
        </g>
      )}
    </svg>
  );
};
