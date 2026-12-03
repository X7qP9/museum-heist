import { AnimatePresence, motion } from 'framer-motion';
import { Coins, Vault } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { formatCompact, formatRate } from '@/lib/format';
import { useGame } from '@/state/GameProvider';

interface Burst {
  id: number;
  amount: number;
  offset: number;
  rotation: number;
}

/** Passive income meter plus the main collect action. */
export function CollectDock() {
  const { state, income, storageLimit, collect } = useGame();
  const [bursts, setBursts] = useState<Burst[]>([]);

  const fill = storageLimit > 0 ? state.pendingIncome / storageLimit : 0;
  const amount = Math.floor(state.pendingIncome);
  const ready = amount >= 1;
  const almostFull = fill > 0.92;

  const handleCollect = () => {
    const collected = collect();
    if (collected < 1) return;
    const id = Date.now() + Math.random();
    setBursts((current) => [
      ...current.slice(-3),
      { id, amount: collected, offset: (Math.random() - 0.5) * 120, rotation: (Math.random() - 0.5) * 40 },
    ]);
    window.setTimeout(() => {
      setBursts((current) => current.filter((burst) => burst.id !== id));
    }, 1100);
  };

  return (
    <section className="panel relative overflow-hidden px-3.5 pb-3 pt-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">
            Passive income
          </p>
          <p className="font-display text-xl font-extrabold leading-tight text-mint-300">
            +{formatRate(income)}
            <span className="text-sm text-mint-300/70">/s</span>
          </p>
        </div>
        <div className="text-right">
          <p className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">
            <Vault className="size-3" aria-hidden />
            {almostFull ? 'Full — collect!' : 'Vault'}
          </p>
          <p className="text-xs font-bold tabular-nums text-slate-200">
            {formatCompact(amount)}
            <span className="text-slate-500"> / {formatCompact(storageLimit)}</span>
          </p>
        </div>
      </div>

      <ProgressBar
        value={fill}
        className="my-2.5 h-2.5"
        barClassName={
          almostFull
            ? 'bg-gradient-to-r from-gold-500 to-gold-300'
            : 'bg-gradient-to-r from-mint-500 via-mint-400 to-mint-300'
        }
        label="Vault fill"
      />

      <div className="relative">
        {ready && (
          <span className="pointer-events-none absolute inset-x-8 inset-y-0 rounded-2xl bg-gold-400/25 blur-md" aria-hidden />
        )}
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={handleCollect}
          disabled={!ready}
          className={almostFull ? 'animate-pulse-ring' : undefined}
          aria-label={ready ? `Collect ${amount} coins` : 'Nothing to collect yet'}
        >
          <Coins className="size-5" aria-hidden />
          {ready ? `Collect ${formatCompact(amount)}` : 'Collecting…'}
        </Button>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 h-full">
        <AnimatePresence>
          {bursts.map((burst) => (
            <motion.div
              key={burst.id}
              className="absolute left-1/2 top-6"
              initial={{ opacity: 0, y: 10, x: burst.offset, scale: 0.8 }}
              animate={{ opacity: 1, y: -54, x: burst.offset * 1.4, scale: 1.08 }}
              exit={{ opacity: 0, y: -84, scale: 0.9 }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            >
              <span className="whitespace-nowrap rounded-full border border-gold-300/50 bg-ink-950/80 px-2.5 py-1 font-display text-sm font-extrabold text-gold-300 shadow-glow-gold">
                +{formatCompact(burst.amount)}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>

        {bursts.map((burst) => (
          <motion.span
            key={`coin-${burst.id}`}
            className="absolute left-1/2 top-8 text-gold-400"
            initial={{ opacity: 1, y: 0, x: 0, rotate: 0, scale: 0.7 }}
            animate={{ opacity: 0, y: -110, x: burst.offset * 1.8, rotate: burst.rotation, scale: 1.15 }}
            transition={{ duration: 1, ease: 'easeOut' }}
            aria-hidden
          >
            <Coins className="size-5" />
          </motion.span>
        ))}
      </div>
    </section>
  );
}
