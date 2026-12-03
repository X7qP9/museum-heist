import type { Rarity, RarityId } from '@/types/game';

/**
 * Rarity ladder. Colours are intentionally candy-like so rarities read at a
 * glance in both the 3D room and the 2D cards.
 */
export const RARITIES: Record<RarityId, Rarity> = {
  common: {
    id: 'common',
    label: 'Common',
    color: '#9FB3D9',
    multiplier: 1,
    textClass: 'text-slate-200',
    bgClass: 'bg-slate-400/15',
    borderClass: 'border-slate-300/25',
    ringClass: 'ring-slate-300/35',
    chipClass: 'bg-slate-300/15 text-slate-100 border-slate-200/25',
  },
  uncommon: {
    id: 'uncommon',
    label: 'Uncommon',
    color: '#5BE68B',
    multiplier: 1.2,
    textClass: 'text-mint-300',
    bgClass: 'bg-mint-500/15',
    borderClass: 'border-mint-400/35',
    ringClass: 'ring-mint-400/45',
    chipClass: 'bg-mint-500/20 text-mint-300 border-mint-400/35',
  },
  rare: {
    id: 'rare',
    label: 'Rare',
    color: '#59C8FF',
    multiplier: 1.5,
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-500/15',
    borderClass: 'border-sky-400/35',
    ringClass: 'ring-sky-400/45',
    chipClass: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
  },
  epic: {
    id: 'epic',
    label: 'Epic',
    color: '#B98CFF',
    multiplier: 1.9,
    textClass: 'text-candy-violet',
    bgClass: 'bg-candy-violet/15',
    borderClass: 'border-candy-violet/40',
    ringClass: 'ring-candy-violet/50',
    chipClass: 'bg-candy-violet/20 text-candy-violet border-candy-violet/40',
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary',
    color: '#FFC85B',
    multiplier: 2.6,
    textClass: 'text-gold-300',
    bgClass: 'bg-gold-500/15',
    borderClass: 'border-gold-400/45',
    ringClass: 'ring-gold-400/55',
    chipClass: 'bg-gold-500/20 text-gold-300 border-gold-400/45',
  },
};

export const RARITY_ORDER: RarityId[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
