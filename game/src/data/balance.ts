import type { Rank, Rarity } from '../core/types';

/** Starting balance values from the spec. Tune here, not in code. */
export const BALANCE = {
  statPointsPerLevel: 3,
  maxLevel: 100,
  maxMastery: 30,
  /**
   * Trial levels. Counted in kills of the current rank's monsters, each rank takes about 1.4x
   * (or more) the play of the one before: ~440, ~1000, ~1670, ~2390, ~3290.
   */
  rankLevels: { E: 1, D: 10, C: 21, B: 34, A: 50, S: 70 } as Record<Rank, number>,
  /** Highest rank reachable. */
  maxRank: 'S' as Rank,
  tagThresholds: [100, 300, 700],
  hotkeySlots: 4,
  skillUsesPerLevel: 25,
  maxSkillLevel: 10,
  rarityWeights: { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 } as Record<Rarity, number>,
  /** The Lucky Draw never gives less than this table for any rarity above Common. */
  drawFloor: { common: 50, uncommon: 30, rare: 15, epic: 4, legendary: 1 } as Record<Rarity, number>,
  /** Percentage points moved off Common per Luck point. */
  luckShiftPerPoint: 0.2,
  maxLuckShift: 30,
  /** Luck counted for each LUK stat point. */
  luckPerLukPoint: 3,
  /** Extra Legendary weight (percentage points, taken from Common) per LUK stat point. */
  luckLegendaryPerPoint: 0.05,
  maxLuckLegendary: 3,
  /** Crit chance per LUK stat point. */
  critPerLuk: 0.005,
  /** Catch weight bonus per Luck point per tier above 1. */
  catchLuckPerPoint: 0.02,
  affixSlots: { common: 1, uncommon: 2, rare: 2, epic: 3, legendary: 4 } as Record<Rarity, number>,
  pityLimit: 40,
  /** Percentage points added to the Rare-or-better chance per miss. */
  pityStepPct: 0.5,
  essencePerTier: [1, 3, 9],
  essenceTomeCost: 20,
  tomeChance: { fishing: 0.05, mining: 0.05, kill: 0.03 },
  bossTomeTier2Chance: 0.3,
  gearDropChance: 0.1,
  gatesPerDay: { min: 1, max: 2 },
  gateRankUpChance: 0.25,
  dungeonRooms: { min: 5, max: 8 },
  /** A fish caught after waiting at least this long counts as patient. */
  patientWaitMs: 8000,
  /** A kill within this time of the previous kill counts as a chain. */
  chainKillMs: 2000,
};
