import type { Exhibit } from '@/types/game';

/**
 * Local prototype catalogue. All copy and numbers are original content.
 * A backend can serve the exact same records later.
 */
export const EXHIBITS: Exhibit[] = [
  {
    id: 'prism-heart',
    name: 'Prism Heart',
    rarity: 'rare',
    shape: 'diamond',
    baseIncome: 9,
    upgradeBaseCost: 340,
    maxLevel: 40,
    slot: 'a1',
    blurb: 'Cut from a rainbow comet. It hums in C-sharp when the lights go down.',
  },
  {
    id: 'marble-mascot',
    name: 'Marble Mascot',
    rarity: 'common',
    shape: 'bust',
    baseIncome: 1.1,
    upgradeBaseCost: 42,
    maxLevel: 30,
    slot: 'a2',
    blurb: 'Every museum needs a slightly smug stone founder in the lobby.',
  },
  {
    id: 'bubble-vase',
    name: 'Bubble Vase',
    rarity: 'uncommon',
    shape: 'vase',
    baseIncome: 3.4,
    upgradeBaseCost: 130,
    maxLevel: 30,
    slot: 'a3',
    blurb: 'Blown from soap and stubbornness. Please do not sneeze nearby.',
  },
  {
    id: 'sugar-crown',
    name: 'Sugar Crown',
    rarity: 'epic',
    shape: 'crown',
    baseIncome: 21,
    upgradeBaseCost: 820,
    maxLevel: 45,
    slot: 'a4',
    blurb: 'Worn by the Candied Monarch. Still faintly smells of marshmallow.',
  },
  {
    id: 'tiki-totem',
    name: 'Tiki Totem',
    rarity: 'uncommon',
    shape: 'totem',
    baseIncome: 3.9,
    upgradeBaseCost: 150,
    maxLevel: 30,
    slot: 'b1',
    blurb: 'Three stacked grins that allegedly ward off rainy weekends.',
  },
  {
    id: 'moon-marble',
    name: 'Moon Marble',
    rarity: 'rare',
    shape: 'orb',
    baseIncome: 11,
    upgradeBaseCost: 380,
    maxLevel: 40,
    slot: 'b2',
    blurb: 'A pocket-sized moon. Permanently set to golden hour.',
  },
  {
    id: 'pizza-scroll',
    name: 'Pizza Scroll',
    rarity: 'common',
    shape: 'scroll',
    baseIncome: 1.3,
    upgradeBaseCost: 48,
    maxLevel: 30,
    slot: 'b3',
    blurb: 'Ancient recipes. The ancients also argued about pineapple.',
  },
  {
    id: 'candy-meteor',
    name: 'Candy Meteor',
    rarity: 'legendary',
    shape: 'meteor',
    baseIncome: 62,
    upgradeBaseCost: 2400,
    maxLevel: 50,
    slot: 'b4',
    blurb: 'Crash-landed into the courtyard and immediately became a gift shop hit.',
  },
];

export const EXHIBIT_BY_ID: Record<string, Exhibit> = Object.fromEntries(
  EXHIBITS.map((exhibit) => [exhibit.id, exhibit]),
);

export const EXHIBIT_ORDER: string[] = EXHIBITS.map((exhibit) => exhibit.id);
