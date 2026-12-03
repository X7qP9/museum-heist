import { EXHIBIT_BY_ID } from '@/data/exhibits';
import type { Exhibit } from '@/types/game';

/** World-space anchor of every display slot (x, z). */
const SLOT_POSITIONS: Record<string, [number, number]> = {
  a1: [-4.35, -2.35],
  a2: [-1.45, -2.35],
  a3: [1.45, -2.35],
  a4: [4.35, -2.35],
  b1: [-4.35, 1.75],
  b2: [-1.45, 1.75],
  b3: [1.45, 1.75],
  b4: [4.35, 1.75],
};

export interface PlacedExhibit {
  exhibit: Exhibit;
  position: [number, number];
}

/** Exhibits with a known slot, ordered for a stable render. */
export const PLACED_EXHIBITS: PlacedExhibit[] = Object.values(EXHIBIT_BY_ID)
  .filter((exhibit) => Boolean(SLOT_POSITIONS[exhibit.slot]))
  .map((exhibit) => ({ exhibit, position: SLOT_POSITIONS[exhibit.slot] }));

export const ROOM = {
  width: 12.4,
  depth: 10.6,
  wallHeight: 5.2,
};
