import { motion } from 'framer-motion';
import { Hand, Radio } from 'lucide-react';
import { CollectDock } from '@/components/museum/CollectDock';
import { ExhibitCard } from '@/components/museum/ExhibitCard';
import { MuseumScene } from '@/components/museum/scene/MuseumScene';
import { EXHIBIT_ORDER } from '@/data/exhibits';
import { useGame } from '@/state/GameProvider';

export function MuseumScreen() {
  const { state, income } = useGame();
  const owned = EXHIBIT_ORDER.filter((id) => state.exhibits[id]);

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-y-auto overscroll-contain px-3 pb-3 no-scrollbar">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="relative shrink-0 overflow-hidden rounded-3xl border border-white/10 shadow-panel"
      >
        <div className="relative h-[clamp(13rem,38vh,24rem)] w-full">
          <MuseumScene />

          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-ink-950/75 to-transparent p-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-ink-950/70 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-100 backdrop-blur">
              <Radio className="size-3 text-mint-400" aria-hidden />
              {state.museum.name}
            </span>
            <span className="rounded-full border border-gold-400/35 bg-gold-500/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-gold-200 backdrop-blur">
              +{Math.round(income)}/s
            </span>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-ink-950/80 to-transparent pb-2 pt-6 text-[11px] font-bold text-slate-300">
            <Hand className="size-3.5" aria-hidden />
            Tap a display case to inspect it
          </div>
        </div>
      </motion.section>

      <CollectDock />

      <section className="shrink-0">
        <div className="mb-2 flex items-end justify-between px-1">
          <h2 className="font-display text-base font-extrabold text-white">Your exhibits</h2>
          <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
            {owned.length} on display
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
          {owned.map((id) => (
            <ExhibitCard key={id} exhibitId={id} selected={state.selectedExhibitId === id} />
          ))}
        </div>
      </section>
    </div>
  );
}
