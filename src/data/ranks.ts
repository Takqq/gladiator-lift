import { RankTier } from '../types';

export const WOW_RANK_TIERS: RankTier[] = [
  {
    id: 'unranked',
    name: 'Unranked',
    shortName: 'Unranked',
    minCR: 0,
    maxCR: 999,
    title: 'Initiate',
    accentColor: '#949DA9',
    trimColor: '#484E5B',
    tierIndex: 0,
  },
  {
    id: 'combatant-1',
    name: 'Combatant I',
    shortName: 'Comb I',
    minCR: 1000,
    maxCR: 1199,
    title: 'Combatant',
    accentColor: '#8B95A3',
    trimColor: '#4B5260',
    tierIndex: 1,
  },
  {
    id: 'combatant-2',
    name: 'Combatant II',
    shortName: 'Comb II',
    minCR: 1200,
    maxCR: 1399,
    title: 'Veteran Combatant',
    accentColor: '#A1AAB8',
    trimColor: '#5B6474',
    tierIndex: 2,
  },
  {
    id: 'challenger-1',
    name: 'Challenger I',
    shortName: 'Chal I',
    minCR: 1400,
    maxCR: 1599,
    title: 'Challenger',
    accentColor: '#B88456',
    trimColor: '#6E4B2E',
    tierIndex: 3,
  },
  {
    id: 'challenger-2',
    name: 'Challenger II',
    shortName: 'Chal II',
    minCR: 1600,
    maxCR: 1799,
    title: 'Blood Challenger',
    accentColor: '#CD9361',
    trimColor: '#8A3038',
    tierIndex: 4,
  },
  {
    id: 'rival-1',
    name: 'Rival I',
    shortName: 'Rival I',
    minCR: 1800,
    maxCR: 1949,
    title: 'Rival',
    accentColor: '#C9D1DC',
    trimColor: '#9E222F',
    tierIndex: 5,
  },
  {
    id: 'rival-2',
    name: 'Rival II',
    shortName: 'Rival II',
    minCR: 1950,
    maxCR: 2099,
    title: 'Iron Rival',
    accentColor: '#DCE2EC',
    trimColor: '#B92030',
    tierIndex: 6,
  },
  {
    id: 'duelist',
    name: 'Duelist',
    shortName: 'Duelist',
    minCR: 2100,
    maxCR: 2299,
    title: 'Crimson Duelist',
    accentColor: '#E84858',
    trimColor: '#8F1926',
    tierIndex: 7,
  },
  {
    id: 'elite',
    name: 'Elite',
    shortName: 'Elite',
    minCR: 2300,
    maxCR: 2399,
    title: 'Arena Elite',
    accentColor: '#F25767',
    trimColor: '#C42334',
    tierIndex: 8,
  },
  {
    id: 'gladiator',
    name: 'Gladiator',
    shortName: 'Gladiator',
    minCR: 2400,
    maxCR: 2699,
    title: 'Gladiator',
    accentColor: '#F44E5E',
    trimColor: '#E5ECF5',
    tierIndex: 9,
  },
  {
    id: 'r1-gladiator',
    name: 'Rank 1 Gladiator',
    shortName: 'R1 Glad',
    minCR: 2700,
    maxCR: 3200,
    title: 'Crimson Gladiator (R1)',
    accentColor: '#F03E4F',
    trimColor: '#E2A83E',
    tierIndex: 10,
  },
];

export function getRankForCR(cr: number): RankTier {
  const safeCR = Math.max(0, Math.round(cr));
  for (let i = WOW_RANK_TIERS.length - 1; i >= 0; i--) {
    if (safeCR >= WOW_RANK_TIERS[i].minCR) {
      return WOW_RANK_TIERS[i];
    }
  }
  return WOW_RANK_TIERS[0];
}

export function getNextRank(current: RankTier): RankTier | null {
  const idx = WOW_RANK_TIERS.findIndex((t) => t.id === current.id);
  if (idx < 0 || idx >= WOW_RANK_TIERS.length - 1) return null;
  return WOW_RANK_TIERS[idx + 1];
}
