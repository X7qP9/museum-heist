import { motion } from 'framer-motion';
import { ArrowUp, Coins } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { RARITIES } from '@/data/rarities';
import { EXHIBIT_BY_ID } from '@/data/exhibits';
import { SHAPE_ICON } from '@/lib/assets';
import { cn } from '@/lib/cn';
import { formatCompact, formatRate } from '@/lib/format';
import { exhibitIncome, upgradeCost } from '@/domain/economy';
import { RarityChip } from '@/components/ui/RarityChip';
import { useGame } from '@/state/GameProvider';

interface ExhibitCardProps {
  exhibitId: string;
  selected?: boolean;
  onUpgraded?: () => void;
}

export function ExhibitCard({ exhibitId, selected, onUpgraded }: ExhibitCardProps) {
  const { state, selectExhibit, upgradeExhibit } = useGame();
  const exhibit = EXHIBIT_BY_ID[exhibitId];
  const progress = state.exhibits[exhibitId];
  const previousLevel = useRef(progress?.level ?? 0);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    if (!progress) return;
    if (progress.level > previousLevel.current) {
      setFlash(true);
      const timer = window.setTimeout(() => setFlash(false), 700);
      previousLevel.current = progress.level;
      return () => window.clearTimeout(timer);
    }
    previousLevel.current = progress.level;
    return undefined;
  }, [progress]);

  if (!exhibit || !progress) return null;

  const rarity = RARITIES[exhibit.rarity];
  const Icon = SHAPE_ICON[exhibit.shape];
  const income = exhibitIncome(exhibit, progress.level);
  const cost = upgradeCost(exhibit, progress.level);
  const maxed = progress.level >= exhibit.maxLevel;
  const affordable = state.player.coins >= cost;

  return (
    <motion.article
      onClick={() => selectExhibit(exhibit.id)}
      whileTap={{ scale: 0.985 }}
      animate={flash ? { scale: [1, 1.035, 1] } : { scale: 1 }}
      transition={{ duration: 0.45 }}
      className={cn(
        'relative cursor-pointer overflow-hidden rounded-2xl border bg-ink-850/80 p-2.5 transition-colors',
        selected ? 'border-gold-400/60 ring-1 ring-gold-400/40' : 'border-white/10 hover:border-white/20',
      )}
    >
      <span
        className="pointer-events-none absolute -right-8 -top-10 size-24 rounded-full opacity-25 blur-2xl"
        style={{ backgroundColor: rarity.color }}
        aria-hidden
      />

      <div className="relative flex items-start gap-2">
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/15 text-white shadow-inset"
          style={{ backgroundImage: `linear-gradient(145deg, ${rarity.color}55, ${rarity.color}18)` }}
        >
          <Icon className="size-5" style={{ color: rarity.color }} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-sm font-extrabold leading-tight text-white">{exhibit.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <RarityChip rarity={exhibit.rarity} />
            <span className="rounded-full bg-white/8 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-300">
              Lv {progress.level}
            </span>
          </div>
        </div>
      </div>

      <div className="relative mt-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-mint-300">
          <Coins className="size-3.5" aria-hidden />+{formatRate(income)}/s
        </span>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            if (upgradeExhibit(exhibit.id) === 'ok') onUpgraded?.();
          }}
          disabled={maxed || !affordable}
          className={cn(
            'focus-ring inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-extrabold tabular-nums transition',
            maxed
              ? 'cursor-default border-white/10 bg-white/5 text-slate-400'
              : affordable
                ? 'border-gold-400/45 bg-gold-500/20 text-gold-200 active:scale-95'
                : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-400',
          )}
          aria-label={maxed ? `${exhibit.name} is maxed` : `Upgrade ${exhibit.name} for ${cost} coins`}
        >
          {maxed ? (
            'MAX'
          ) : (
            <>
              <ArrowUp className="size-3" aria-hidden />
              {formatCompact(cost)}
            </>
          )}
        </button>
      </div>
    </motion.article>
  );
}
