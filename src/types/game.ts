/**
 * Core domain types for Museum Heist.
 *
 * Everything the UI renders is described here so that a future backend can
 * return the very same shapes (JSON) without touching component code.
 */

export type ScreenId = 'museum' | 'heists' | 'collection' | 'defense' | 'leaderboard';

export type RarityId = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

/** Low-poly primitive used to build an exhibit mesh. */
export type ExhibitShape =
  | 'diamond'
  | 'bust'
  | 'vase'
  | 'crown'
  | 'totem'
  | 'orb'
  | 'scroll'
  | 'meteor';

export interface Rarity {
  id: RarityId;
  label: string;
  /** Base colour used by the 3D scene and the UI accents. */
  color: string;
  /** Income multiplier applied on top of the exhibit base income. */
  multiplier: number;
  /** Static Tailwind helpers (kept literal so the JIT compiler sees them). */
  textClass: string;
  bgClass: string;
  borderClass: string;
  ringClass: string;
  chipClass: string;
}

/** Static exhibit catalogue entry. */
export interface Exhibit {
  id: string;
  name: string;
  rarity: RarityId;
  shape: ExhibitShape;
  /** Coins per second at level 1. */
  baseIncome: number;
  /** Cost of the first upgrade; grows with level. */
  upgradeBaseCost: number;
  maxLevel: number;
  /** Display-case slot in the museum room, e.g. "a1". */
  slot: string;
  blurb: string;
}

/** Player-owned progression for a single exhibit. */
export interface ExhibitProgress {
  exhibitId: string;
  level: number;
  /** Recently upgraded exhibits get a "new" badge. */
  upgradedAt?: number;
}

export interface Museum {
  id: string;
  name: string;
  wing: string;
  /** Level of the building itself (unlocks slots / slots visible in the room). */
  level: number;
  maxLevel: number;
  prestige: number;
  /** Seconds worth of income that can pool before collection. */
  storageSeconds: number;
}

export interface Player {
  id: string;
  displayName: string;
  title: string;
  /** Two-letter monogram used by the avatar fallback. */
  monogram: string;
  avatarHue: number;
  coins: number;
  gems: number;
  museumLevel: number;
  prestige: number;
}

export type DefenseModuleId = 'guards' | 'cameras' | 'lasers' | 'vault';

export interface DefenseModule {
  id: DefenseModuleId;
  name: string;
  description: string;
  baseCost: number;
  maxLevel: number;
  /** Security points granted per level. */
  pointsPerLevel: number;
  icon: 'shield' | 'camera' | 'laser' | 'vault';
}

export interface DefenseProgress {
  moduleId: DefenseModuleId;
  level: number;
}

export type HeistRisk = 'low' | 'medium' | 'high';

/** A heist destination. Purely local prototype content. */
export interface HeistTarget {
  id: string;
  name: string;
  city: string;
  risk: HeistRisk;
  lootPreview: number;
  durationMinutes: number;
  crewSize: number;
  accent: string;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  museumName: string;
  score: number;
  rank: number;
  isPlayer?: boolean;
  monogram: string;
  hue: number;
}

export interface GameState {
  version: number;
  player: Player;
  museum: Museum;
  /** Progress keyed by exhibit id. Exhibits without progress are locked. */
  exhibits: Record<string, ExhibitProgress>;
  defenses: Record<DefenseModuleId, DefenseProgress>;
  selectedExhibitId: string | null;
  screen: ScreenId;
  /** Uncollected passive income, in coins (fractional). */
  pendingIncome: number;
  totalCollected: number;
  totalUpgrades: number;
  lastTickAt: number;
  hasCollected: boolean;
}
