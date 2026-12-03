import { DEFENSE_MODULES } from '@/data/defenses';
import { DEFAULT_MUSEUM } from '@/data/museums';
import { DEFAULT_PLAYER } from '@/data/player';
import type { DefenseModuleId, DefenseProgress, GameState, ScreenId } from '@/types/game';
import { defenseUpgradeCost, incomePerSecond, storageCap, upgradeCost } from '@/domain/economy';
import { EXHIBIT_BY_ID } from '@/data/exhibits';

export const SAVE_VERSION = 1;

const STARTING_LEVELS: Record<string, number> = {
  'prism-heart': 3,
  'marble-mascot': 6,
  'bubble-vase': 4,
  'sugar-crown': 2,
  'tiki-totem': 3,
  'moon-marble': 2,
  'pizza-scroll': 5,
  'candy-meteor': 1,
};

const STARTING_DEFENSES: Record<DefenseModuleId, number> = {
  guards: 3,
  cameras: 2,
  lasers: 1,
  vault: 1,
};

export function createInitialState(now = Date.now()): GameState {
  const exhibits = Object.fromEntries(
    Object.entries(STARTING_LEVELS).map(([exhibitId, level]) => [exhibitId, { exhibitId, level }]),
  );

  const defenses = Object.fromEntries(
    (Object.keys(STARTING_DEFENSES) as DefenseModuleId[]).map((moduleId) => [
      moduleId,
      { moduleId, level: STARTING_DEFENSES[moduleId] } satisfies DefenseProgress,
    ]),
  ) as Record<DefenseModuleId, DefenseProgress>;

  return {
    version: SAVE_VERSION,
    player: { ...DEFAULT_PLAYER },
    museum: { ...DEFAULT_MUSEUM },
    exhibits,
    defenses,
    selectedExhibitId: null,
    screen: 'museum',
    pendingIncome: 96,
    totalCollected: 0,
    totalUpgrades: 0,
    lastTickAt: now,
    hasCollected: false,
  };
}

export type GameAction =
  | { type: 'hydrate'; state: GameState }
  | { type: 'tick'; now: number }
  | { type: 'collect' }
  | { type: 'upgradeExhibit'; exhibitId: string }
  | { type: 'upgradeDefense'; moduleId: DefenseModuleId }
  | { type: 'selectExhibit'; exhibitId: string | null }
  | { type: 'navigate'; screen: ScreenId }
  | { type: 'reset' };

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'hydrate': {
      if (action.state.version !== SAVE_VERSION) return state;
      return action.state;
    }

    case 'tick': {
      const elapsed = Math.min(Math.max((action.now - state.lastTickAt) / 1000, 0), 3600);
      if (elapsed <= 0) return { ...state, lastTickAt: action.now };
      const cap = storageCap(state);
      if (state.pendingIncome >= cap) return { ...state, lastTickAt: action.now };
      const gained = incomePerSecond(state) * elapsed;
      return {
        ...state,
        pendingIncome: Math.min(cap, state.pendingIncome + gained),
        lastTickAt: action.now,
      };
    }

    case 'collect': {
      const amount = Math.floor(state.pendingIncome);
      if (amount < 1) return state;
      return {
        ...state,
        player: { ...state.player, coins: state.player.coins + amount },
        pendingIncome: state.pendingIncome - amount,
        totalCollected: state.totalCollected + amount,
        lastTickAt: Date.now(),
        hasCollected: true,
      };
    }

    case 'upgradeExhibit': {
      const progress = state.exhibits[action.exhibitId];
      const exhibit = EXHIBIT_BY_ID[action.exhibitId];
      if (!progress || !exhibit || progress.level >= exhibit.maxLevel) return state;
      const cost = upgradeCost(exhibit, progress.level);
      if (state.player.coins < cost) return state;

      return {
        ...state,
        player: { ...state.player, coins: state.player.coins - cost },
        exhibits: {
          ...state.exhibits,
          [action.exhibitId]: {
            ...progress,
            level: progress.level + 1,
            upgradedAt: Date.now(),
          },
        },
        totalUpgrades: state.totalUpgrades + 1,
      };
    }

    case 'upgradeDefense': {
      const progress = state.defenses[action.moduleId];
      const module = DEFENSE_MODULES.find((item) => item.id === action.moduleId);
      if (!progress || !module || progress.level >= module.maxLevel) return state;
      const cost = defenseUpgradeCost(module.baseCost, progress.level);
      if (state.player.coins < cost) return state;

      return {
        ...state,
        player: { ...state.player, coins: state.player.coins - cost },
        defenses: {
          ...state.defenses,
          [action.moduleId]: { ...progress, level: progress.level + 1 },
        },
        totalUpgrades: state.totalUpgrades + 1,
      };
    }

    case 'selectExhibit':
      return { ...state, selectedExhibitId: action.exhibitId };

    case 'navigate':
      return { ...state, screen: action.screen, selectedExhibitId: null };

    case 'reset':
      return createInitialState();

    default:
      return state;
  }
}
