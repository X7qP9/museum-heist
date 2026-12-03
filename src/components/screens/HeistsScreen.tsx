import { Clock3, Coins, MapPin, Swords, Users } from 'lucide-react';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { HEIST_TARGETS, RISK_LABEL } from '@/data/heists';
import { cn } from '@/lib/cn';
import { formatCompact } from '@/lib/format';
import type { HeistRisk } from '@/types/game';

const RISK_CLASS: Record<HeistRisk, string> = {
  low: 'border-mint-400/40 bg-mint-500/15 text-mint-300',
  medium: 'border-gold-400/45 bg-gold-500/15 text-gold-300',
  high: 'border-candy-pink/45 bg-candy-pink/15 text-candy-pink',
};

export function HeistsScreen() {
  return (
    <div className="h-full overflow-y-auto overscroll-contain px-3 pb-4 no-scrollbar">
      <ScreenHeader
        eyebrow="Crew board"
        title="Heist jobs"
        subtitle="Preview destinations for the next update. Loot values are local design targets, not live player statistics."
        action={
          <span className="mt-1 shrink-0 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-300">
            Preview
          </span>
        }
      />

      <div className="space-y-2.5">
        {HEIST_TARGETS.map((target) => (
          <article key={target.id} className="panel relative overflow-hidden p-3.5">
            <span
              className="pointer-events-none absolute -left-12 top-0 size-36 rounded-full opacity-25 blur-3xl"
              style={{ backgroundColor: target.accent }}
              aria-hidden
            />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold leading-tight text-white">{target.name}</h2>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                  <MapPin className="size-3" aria-hidden />
                  {target.city}
                </p>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest',
                  RISK_CLASS[target.risk],
                )}
              >
                {RISK_LABEL[target.risk]}
              </span>
            </div>

            <div className="relative mt-3 grid grid-cols-3 gap-1.5">
              {[
                {
                  icon: <Coins className="size-3.5 text-gold-300" aria-hidden />,
                  label: 'Loot',
                  value: formatCompact(target.lootPreview),
                },
                {
                  icon: <Clock3 className="size-3.5 text-candy-cyan" aria-hidden />,
                  label: 'Time',
                  value: `${target.durationMinutes}m`,
                },
                {
                  icon: <Users className="size-3.5 text-candy-violet" aria-hidden />,
                  label: 'Crew',
                  value: `${target.crewSize}`,
                },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-white/10 bg-black/20 px-2.5 py-1.5">
                  <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
                    {stat.icon}
                    {stat.label}
                  </div>
                  <p className="font-display text-sm font-extrabold text-slate-100">{stat.value}</p>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled
              className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-extrabold uppercase tracking-widest text-slate-400"
            >
              <Swords className="size-4" aria-hidden />
              Send crew · coming soon
            </button>
          </article>
        ))}
      </div>

      <p className="mt-3 rounded-2xl border border-dashed border-white/12 bg-white/[0.03] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
        Heist runs are not simulated in this milestone. The Museum tab is fully playable: collect income,
        upgrade exhibits and inspect cases.
      </p>
    </div>
  );
}
