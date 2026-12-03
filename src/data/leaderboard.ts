import type { LeaderboardEntry } from '@/types/game';

/**
 * Hand-authored local standings. The UI labels them clearly as mock data so no
 * fake "real player" statistics are implied.
 */
export const LEADERBOARD_SEED: LeaderboardEntry[] = [
  { id: 'lb-1', name: 'VelvetRook', museumName: 'Hall of Hums', score: 482_300, rank: 1, monogram: 'VR', hue: 288 },
  { id: 'lb-2', name: 'Marzipan', museumName: 'Sticky Archive', score: 401_120, rank: 2, monogram: 'MZ', hue: 22 },
  { id: 'lb-3', name: 'Glowfox', museumName: 'Neon Reliquary', score: 377_540, rank: 3, monogram: 'GF', hue: 168 },
  { id: 'lb-4', name: 'TinKettle', museumName: 'Pocket Pantry', score: 288_900, rank: 4, monogram: 'TK', hue: 205 },
  { id: 'lb-5', name: 'OddSox', museumName: 'Wing of Mismatch', score: 210_450, rank: 5, monogram: 'OS', hue: 330 },
  { id: 'lb-6', name: 'BurntToast', museumName: 'Crumb Vault', score: 155_870, rank: 7, monogram: 'BT', hue: 38 },
  { id: 'lb-7', name: 'Puddlejump', museumName: 'Rain Room', score: 121_010, rank: 8, monogram: 'PJ', hue: 190 },
];
