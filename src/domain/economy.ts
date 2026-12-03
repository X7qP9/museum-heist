import { DEFENSE_MODULES } from '@/data/defenses';
import { EXHIBIT_BY_ID, EXHIBIT_ORDER } from '@/data/exhibits';
import { RARITIES } from '@/data/rarities';
import type { Exhibit, GameState } from '@/types/game';

/**
 * Pure game economy rules. Framework-independent: no React, no DOM, no state
 * container - only data in, numbers out. A future backend can import the same
 * formulas unchanged.
 */

/** Income of one owned exhibit at its current level, in coins per second. */
export function exhibitIncome(exhibit: Exhibit, level: number): number {
  const rarity = RARITIES[exhibit.rarity];
  return exhibit.baseIncome * rarity.multiplier * level;
}

/** Total passive income of the museum, in coins per second. */
export function incomePerSecond(state: GameState): number {
  return EXHIBIT_ORDER.reduce((total, id) => {
    const progress = state.exhibits[id];
    const exhibit = EXHIBIT_BY_ID[id];
    if (!progress || !exhibit) return total;
    return total + exhibitIncome(exhibit, progress.level);
  }, 0);
}

/** How many coins the display cases can hold before collection. */
export function storageCap(state: GameState): number {
  return Math.max(75, incomePerSecond(state) * state.museum.storageSeconds);
}

/** Seconds until storage is full (0 when already full). */
export function secondsToFull(state: GameState): number {
  const rate = incomePerSecond(state);
  if (rate <= 0) return 0;
  return Math.max(0, (storageCap(state) - state.pendingIncome) / rate);
}

/** Upgrade price for the next level of an exhibit. */
export function upgradeCost(exhibit: Exhibit, currentLevel: number): number {
  const growth = Math.pow(currentLevel, 1.42);
  return Math.round(exhibit.upgradeBaseCost * growth);
}

/** Upgrade price for a security module. */
export function defenseUpgradeCost(baseCost: number, currentLevel: number): number {
  return Math.round(baseCost * Math.pow(currentLevel, 1.5));
}

export function securityScore(state: GameState): number {
  return DEFENSE_MODULES.reduce((total, module) => {
    const level = state.defenses[module.id]?.level ?? 0;
    return total + level * module.pointsPerLevel;
  }, 0);
}

export function maxSecurityScore(): number {
  return DEFENSE_MODULES.reduce((total, module) => total + module.maxLevel * module.pointsPerLevel, 0);
}

export function canAfford(state: GameState, cost: number): boolean {
  return state.player.coins >= cost;
}
