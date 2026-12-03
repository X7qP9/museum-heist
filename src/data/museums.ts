import type { Museum } from '@/types/game';

/** The single playable museum wing of this prototype. */
export const DEFAULT_MUSEUM: Museum = {
  id: 'museum-bubble-wing',
  name: 'Bubble Wing',
  wing: 'Hall of Curiosities',
  level: 4,
  maxLevel: 25,
  prestige: 2,
  storageSeconds: 120,
};

/** Room layout: slot ids map to world positions in the 3D scene. */
export const EXHIBIT_SLOTS = ['a1', 'a2', 'a3', 'a4', 'b1', 'b2', 'b3', 'b4'] as const;

export type ExhibitSlot = (typeof EXHIBIT_SLOTS)[number];
