import { RARITIES } from '@/data/rarities';
import { cn } from '@/lib/cn';
import type { RarityId } from '@/types/game';

const GEM_CLASS: Record<RarityId, string> = {
  common: 'bg-slate-300',
  uncommon: 'bg-mint-400',
  rare: 'bg-sky-400',
  epic: 'bg-candy-violet',
  legendary: 'bg-gold-400',
};

export function RarityChip({ rarity, className }: { rarity: RarityId; className?: string }) {
  const meta = RARITIES[rarity];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest',
        meta.chipClass,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', GEM_CLASS[rarity])} aria-hidden />
      {meta.label}
    </span>
  );
}

// Re-exported for convenience in places that only need the colour tokens.
export { RARITIES as RARITY_META };
