import { ArrowUp, Coins, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { RarityChip } from '@/components/ui/RarityChip';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Sheet } from '@/components/ui/Sheet';
import { EXHIBIT_BY_ID } from '@/data/exhibits';
import { RARITIES } from '@/data/rarities';
import { SHAPE_ICON } from '@/lib/assets';
import { formatCompact, formatRate } from '@/lib/format';
import { exhibitIncome, upgradeCost } from '@/domain/economy';
import { useGame } from '@/state/GameProvider';

export function ExhibitDetailSheet() {
  const { state, selectExhibit, upgradeExhibit } = useGame();
  const exhibit = state.selectedExhibitId ? EXHIBIT_BY_ID[state.selectedExhibitId] : undefined;
  const progress = exhibit ? state.exhibits[exhibit.id] : undefined;
  const open = Boolean(exhibit && progress);

  if (!exhibit || !progress) {
    return <Sheet open={false} onClose={() => selectExhibit(null)} title="" children={null} />;
  }

  const rarity = RARITIES[exhibit.rarity];
  const Icon = SHAPE_ICON[exhibit.shape];
  const cost = upgradeCost(exhibit, progress.level);
  const maxed = progress.level >= exhibit.maxLevel;
  const nextIncome = exhibitIncome(exhibit, progress.level + 1);
  const affordable = state.player.coins >= cost;

  return (
    <Sheet
      open={open}
      onClose={() => selectExhibit(null)}
      title={exhibit.name}
      subtitle={<RarityChip rarity={exhibit.rarity} />}
      footer={
        <div className="flex items-center gap-2.5">
          <div className="flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">
              {maxed ? 'Fully restored' : 'Upgrade cost'}
            </p>
            <p className="font-display text-lg font-extrabold text-gold-300">
              {maxed ? (
                'Max level'
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <Coins className="size-4" aria-hidden />
                  {formatCompact(cost)}
                </span>
              )}
            </p>
          </div>
          <Button
            variant="primary"
            size="lg"
            onClick={() => upgradeExhibit(exhibit.id)}
            disabled={maxed || !affordable}
            className="min-w-[9.5rem]"
          >
            <ArrowUp className="size-4" aria-hidden />
            {maxed ? 'Maxed' : 'Upgrade'}
          </Button>
        </div>
      }
    >
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-ink-800/60 p-4">
        <span
          className="pointer-events-none absolute -right-10 -top-12 size-40 rounded-full opacity-30 blur-3xl"
          style={{ backgroundColor: rarity.color }}
          aria-hidden
        />
        <div className="relative flex items-center gap-3">
          <span
            className="flex size-16 items-center justify-center rounded-2xl border border-white/15"
            style={{ backgroundImage: `linear-gradient(150deg, ${rarity.color}55, ${rarity.color}15)` }}
          >
            <Icon className="size-8" style={{ color: rarity.color }} aria-hidden />
          </span>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Income</p>
            <p className="font-display text-2xl font-extrabold text-mint-300">
              +{formatRate(exhibitIncome(exhibit, progress.level))}
              <span className="text-sm text-mint-300/70">/s</span>
            </p>
            {!maxed && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                <TrendingUp className="size-3 text-mint-400" aria-hidden />+
                {formatRate(nextIncome - exhibitIncome(exhibit, progress.level))}/s next level
              </p>
            )}
          </div>
        </div>

        <p className="relative mt-3 text-sm leading-relaxed text-slate-300">{exhibit.blurb}</p>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-400">
          <span>
            Level {progress.level} / {exhibit.maxLevel}
          </span>
          <span>{Math.round((progress.level / exhibit.maxLevel) * 100)}%</span>
        </div>
        <ProgressBar
          value={progress.level / exhibit.maxLevel}
          barClassName="bg-gradient-to-r from-royal-500 to-candy-violet"
          label="Exhibit level"
        />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2">
        {[
          ['Rarity', rarity.label],
          ['Base income', `${formatRate(exhibit.baseIncome)}/s`],
          ['Rarity bonus', `×${rarity.multiplier}`],
          ['Slot', exhibit.slot.toUpperCase()],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
            <dt className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500">{label}</dt>
            <dd className="text-sm font-bold text-slate-200">{value}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}
