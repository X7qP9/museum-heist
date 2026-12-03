import { motion } from 'framer-motion';
import { NAV_ITEMS } from '@/data/navigation';
import { cn } from '@/lib/cn';
import { useGame } from '@/state/GameProvider';

export function BottomNav() {
  const { state, navigate } = useGame();

  return (
    <nav
      className="safe-bottom relative z-30 px-3 pt-1"
      aria-label="Main navigation"
    >
      <div className="mx-auto flex max-w-xl items-stretch gap-0.5 rounded-3xl border border-white/10 bg-ink-900/90 p-1.5 shadow-panel backdrop-blur-xl">
        {NAV_ITEMS.map((item) => {
          const active = state.screen === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'focus-ring relative flex flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[10px] font-extrabold uppercase tracking-wide transition-colors',
                active ? 'text-gold-200' : 'text-slate-400 hover:text-slate-200',
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 rounded-2xl border border-gold-400/35 bg-gradient-to-b from-gold-500/25 to-gold-500/5"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <span className="relative z-10">
                <Icon
                  className={cn('size-5 transition-transform', active && '-translate-y-0.5 scale-110')}
                  strokeWidth={active ? 2.6 : 2}
                  aria-hidden
                />
              </span>
              <span className="relative z-10 leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
