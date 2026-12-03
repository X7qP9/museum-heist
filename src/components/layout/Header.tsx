import { motion } from 'framer-motion';
import { Coins, Gem, Sparkles, Star } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { useGame } from '@/state/GameProvider';
import { formatCompact } from '@/lib/format';
import type { ReactNode } from 'react';

function CurrencyPill({
  icon,
  value,
  tone,
  label,
}: {
  icon: ReactNode;
  value: string;
  tone: string;
  label: string;
}) {
  return (
    <div
      className={`flex h-9 items-center gap-1.5 rounded-full border pl-2 pr-2.5 ${tone}`}
      aria-label={`${label}: ${value}`}
    >
      <span className="flex size-5 items-center justify-center rounded-full bg-black/25">{icon}</span>
      <span className="text-sm font-extrabold tabular-nums">{value}</span>
    </div>
  );
}

export function Header() {
  const { state } = useGame();
  const { player, museum } = state;

  return (
    <header className="safe-top relative z-30 px-4 pb-2">
      <div className="flex items-center gap-3">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 24 }}
        >
          <Avatar monogram={player.monogram} hue={player.avatarHue} ring />
        </motion.div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-display text-base font-extrabold leading-tight text-white">
              {player.displayName}
            </p>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold-400/40 bg-gold-500/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-gold-300">
              <Sparkles className="size-2.5" aria-hidden />
              {player.title}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Star className="size-3 text-gold-400" aria-hidden />
              Wing Lv {museum.level}
            </span>
            <span className="text-slate-600">•</span>
            <span className="truncate text-slate-400">{museum.wing}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <CurrencyPill
            icon={<Coins className="size-3 text-gold-300" aria-hidden />}
            value={formatCompact(player.coins)}
            tone="border-gold-400/35 bg-gold-500/10 text-gold-200"
            label="Coins"
          />
          <CurrencyPill
            icon={<Gem className="size-3 text-candy-cyan" aria-hidden />}
            value={formatCompact(player.gems)}
            tone="border-candy-cyan/30 bg-candy-cyan/10 text-cyan-100"
            label="Gems"
          />
        </div>
      </div>
    </header>
  );
}
