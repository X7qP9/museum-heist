import { useState } from 'react';
import { Gem, Sparkles } from 'lucide-react';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { ExhibitCard } from '@/components/museum/ExhibitCard';
import { EXHIBITS, EXHIBIT_ORDER } from '@/data/exhibits';
import { RARITIES, RARITY_ORDER } from '@/data/rarities';
import { cn } from '@/lib/cn';
import { formatRate } from '@/lib/format';
import { exhibitIncome } from '@/domain/economy';
import { useGame } from '@/state/GameProvider';
import type { RarityId } from '@/types/game';

type Filter = 'all' | RarityId;

export function CollectionScreen() {
  const { state, resetGame } = useGame();
  const [filter, setFilter] = useState<Filter>('all');

  const visible = EXHIBIT_ORDER.filter((id) => {
    const exhibit = EXHIBITS.find((item) => item.id === id);
    return exhibit && (filter === 'all' || exhibit.rarity === filter);
  });

  const totalIncome = EXHIBIT_ORDER.reduce((total, id) => {
    const exhibit = EXHIBITS.find((item) => item.id === id);
    const progress = state.exhibits[id];
    return exhibit && progress ? total + exhibitIncome(exhibit, progress.level) : total;
  }, 0);

  const ownedCount = EXHIBIT_ORDER.filter((id) => state.exhibits[id]).length;

  return (
    <div className="h-full overflow-y-auto overscroll-contain px-3 pb-4 no-scrollbar">
      <ScreenHeader
        eyebrow="Catalogue"
        title="Collection"
        subtitle="Every piece is hand-made low-poly set dressing. Tap a card to open its dossier."
      />

      <div className="panel mb-3 flex items-center gap-3 p-3.5">
        <span className="flex size-11 items-center justify-center rounded-2xl border border-gold-400/35 bg-gold-500/15 text-gold-300">
          <Gem className="size-5" aria-hidden />
        </span>
        <div className="flex-1">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Total income</p>
          <p className="font-display text-xl font-extrabold text-mint-300">+{formatRate(totalIncome)}/s</p>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">On display</p>
          <p className="font-display text-xl font-extrabold text-white">
            {ownedCount}
            <span className="text-sm text-slate-500"> / {EXHIBITS.length}</span>
          </p>
        </div>
      </div>

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {(['all', ...RARITY_ORDER] as Filter[]).map((option) => {
          const active = filter === option;
          const label = option === 'all' ? 'All' : RARITIES[option].label;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-widest transition',
                active
                  ? 'border-gold-400/60 bg-gold-500/20 text-gold-200'
                  : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-slate-200',
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
        {visible.map((id) => (
          <ExhibitCard key={id} exhibitId={id} selected={state.selectedExhibitId === id} />
        ))}
      </div>

      {visible.length === 0 && (
        <div className="mt-6 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/12 py-8 text-slate-400">
          <Sparkles className="size-6" aria-hidden />
          <p className="text-sm font-bold">Nothing in this rarity yet</p>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-white/12 px-3.5 py-3">
        <p className="text-[11px] leading-relaxed text-slate-400">
          Prototype save lives in this browser only.
        </p>
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Reset the prototype museum and start over?')) resetGame();
          }}
          className="focus-ring shrink-0 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-300 transition hover:bg-white/10"
        >
          Reset save
        </button>
      </div>
    </div>
  );
}
