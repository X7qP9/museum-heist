import type { DefenseModule } from '@/types/game';

/** Local security modules. Upgrades run through the same reducer as exhibits. */
export const DEFENSE_MODULES: DefenseModule[] = [
  {
    id: 'guards',
    name: 'Night Guards',
    description: 'Cheerful retirees with flashlights and a very loud whistle.',
    baseCost: 90,
    maxLevel: 20,
    pointsPerLevel: 8,
    icon: 'shield',
  },
  {
    id: 'cameras',
    name: 'Bubble Cams',
    description: 'Ceiling cameras that stream straight to the gift shop TV.',
    baseCost: 180,
    maxLevel: 20,
    pointsPerLevel: 14,
    icon: 'camera',
  },
  {
    id: 'lasers',
    name: 'Laser Ribbons',
    description: 'Criss-crossing beams tuned to a dramatic museum heist playlist.',
    baseCost: 420,
    maxLevel: 18,
    pointsPerLevel: 26,
    icon: 'laser',
  },
  {
    id: 'vault',
    name: 'Candy Vault',
    description: 'The final door. Chews politely on lockpicks.',
    baseCost: 900,
    maxLevel: 16,
    pointsPerLevel: 45,
    icon: 'vault',
  },
];
