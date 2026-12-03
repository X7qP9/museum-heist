import type { Player } from '@/types/game';

/**
 * Local stand-in for the Telegram user. A backend adapter will hydrate this
 * from the signed initData payload later.
 */
export const DEFAULT_PLAYER: Player = {
  id: 'local-curator',
  displayName: 'Pixel Curator',
  title: 'Rookie Curator',
  monogram: 'PC',
  avatarHue: 262,
  coins: 1280,
  gems: 12,
  museumLevel: 4,
  prestige: 2,
};
