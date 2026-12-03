import { Cctv, ScanLine, ShieldCheck, Vault, type LucideIcon } from 'lucide-react';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { DEFENSE_MODULES } from '@/data/defenses';
import { formatCoins } from '@/lib/format';
import { defenseUpgradeCost, maxSecurityScore, securityScore } from '@/domain/economy';
import { useGame } from '@/state/GameProvider';
import type { DefenseModuleId } from '@/types/game';

const MODULE_ICON: Record<DefenseModuleId, LucideIcon> = {
  guards: ShieldCheck,
  cameras: Cctv,
  lasers: ScanLine,
  vault: Vault,
};

export function DefenseScreen() {
  const { state, upgradeDefense } = useGame();
  const score = securityScore(state);
  const maxScore = maxSecurityScore();
  const coverage = score / maxScore;

  return (
    <div className="h-full overflow-y-auto overscroll-contain px-3 pb-4 no-scrollbar">
      <ScreenHeader
        eyebrow="Security"
        title="Defense"
        subtitle="Upgrades lower the damage heisters can do to your wing. Spending uses the same wallet as exhibit upgrades."
      />

      <div className="panel relative mb-3 overflow-hidden p-4">
        <div className="pointer-events-none absolute -right-10 -top-14 size-40 rounded-full bg-candy-cyan/25 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl border border-candy-cyan/35 bg-candy-cyan/15 text-candy-cyan">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <div className="flex-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Security score</p>
            <p className="font-display text-2xl font-extrabold text-white">
              {score}
              <span className="text-sm text-slate-500"> / {maxScore}</span>
            </p>
          </div>
          <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-300">
            {Math.round(coverage * 100)}% covered
          </span>
        </div>
        <ProgressBar
          value={coverage}
          className="mt-3"
          barClassName="bg-gradient-to-r from-candy-cyan to-royal-400"
          label="Security coverage"
        />
      </div>

      <div className="space-y-2.5">
        {DEFENSE_MODULES.map((module) => {
          const progress = state.defenses[module.id];
          if (!progress) return null;
          const cost = defenseUpgradeCost(module.baseCost, progress.level);
          const maxed = progress.level >= module.maxLevel;
          const affordable = state.player.coins >= cost;
          const Icon = MODULE_ICON[module.id];

          return (
            <article key={module.id} className="panel p-3.5">
              <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-candy-cyan">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-sm font-extrabold text-white">{module.name}</h2>
                    <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                      Lv {progress.level}
                      <span className="text-slate-600"> / {module.maxLevel}</span>
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{module.description}</p>
                  <div className="mt-2 flex gap-1">
                    {Array.from({ length: 6 }).map((_, index) => {
                      const threshold = (index + 1) / 6;
                      const filled = progress.level / module.maxLevel >= threshold;
                      return (
                        <span
                          key={index}
                          className={`h-1.5 flex-1 rounded-full ${filled ? 'bg-candy-cyan' : 'bg-white/10'}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-400">
                  +{module.pointsPerLevel} safety per level
                </span>
                <Button
                  size="sm"
                  variant={maxed ? 'soft' : 'mint'}
                  disabled={maxed || !affordable}
                  onClick={() => upgradeDefense(module.id)}
                  aria-label={maxed ? `${module.name} maxed` : `Upgrade ${module.name} for ${cost} coins`}
                  className="min-w-[6.5rem] tabular-nums"
                >
                  {maxed ? 'Maxed' : `${formatCoins(cost)} c`}
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      <p className="mt-3 rounded-2xl border border-dashed border-white/12 bg-white/[0.03] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
        Defense levels persist locally with the rest of your museum. Raid resolution arrives with the backend
        milestone.
      </p>
    </div>
  );
}
