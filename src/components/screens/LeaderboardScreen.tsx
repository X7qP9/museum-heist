import { Crown, Info, Medal, Trophy } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { ScreenHeader } from '@/components/layout/ScreenHeader';
import { LEADERBOARD_SEED } from '@/data/leaderboard';
import { cn } from '@/lib/cn';
import { formatCoins } from '@/lib/format';
import { useGame } from '@/state/GameProvider';
import type { LeaderboardEntry } from '@/types/game';

const PODIUM_STYLES = [
  { ring: 'ring-gold-400/70', badge: 'bg-gold-400 text-ink-950', icon: Crown },
  { ring: 'ring-slate-300/60', badge: 'bg-slate-300 text-ink-950', icon: Medal },
  { ring: 'ring-amber-600/70', badge: 'bg-amber-600 text-ink-950', icon: Medal },
];

export function LeaderboardScreen() {
  const { state } = useGame();

  const playerEntry: LeaderboardEntry = {
    id: 'player',
    name: state.player.displayName,
    museumName: state.museum.wing,
    score: Math.round(state.totalCollected + state.museum.level * 1500),
    rank: 0,
    isPlayer: true,
    monogram: state.player.monogram,
    hue: state.player.avatarHue,
  };

  const rows = [...LEADERBOARD_SEED, playerEntry]
    .sort((a, b) => b.score - a.score)
    .map((entry, index) => ({ ...entry, rank: index + 1 }));

  const topThree = rows.slice(0, 3);
  const rest = rows.slice(3);
  const playerRank = rows.find((entry) => entry.isPlayer)?.rank ?? rows.length;

  return (
    <div className="h-full overflow-y-auto overscroll-contain px-3 pb-4 no-scrollbar">
      <ScreenHeader
        eyebrow="Curator ranks"
        title="Leaderboard"
        subtitle="Season 0 standings. These are local mock entries — no live player data is pulled yet."
        action={
          <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest text-slate-300">
            <Info className="size-3" aria-hidden />
            Mock
          </span>
        }
      />

      <div className="mb-3 grid grid-cols-3 gap-2">
        {[1, 0, 2].map((order, index) => {
          const entry = topThree[order];
          if (!entry) return <div key={index} />;
          const podium = PODIUM_STYLES[order];
          const Icon = podium.icon;
          const isPlayer = entry.isPlayer;
          return (
            <div
              key={entry.id}
              className={cn(
                'panel relative flex flex-col items-center px-2 pb-3 pt-4 text-center',
                order === 0 && 'pt-5',
                isPlayer && 'border-gold-400/50',
              )}
            >
              <span
                className={cn(
                  'absolute -top-2.5 inline-flex size-7 items-center justify-center rounded-full text-xs font-extrabold shadow-panel',
                  podium.badge,
                )}
              >
                {entry.rank}
              </span>
              <Avatar monogram={entry.monogram} hue={entry.hue} size={order === 0 ? 'lg' : 'md'} className={cn('ring-2', podium.ring)} />
              <p className="mt-2 w-full truncate font-display text-xs font-extrabold text-white">{entry.name}</p>
              <p className="w-full truncate text-[10px] font-bold text-slate-500">{entry.museumName}</p>
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-gold-300">
                <Icon className="size-3" aria-hidden />
                {formatCoins(entry.score)}
              </p>
            </div>
          );
        })}
      </div>

      <ul className="panel divide-y divide-white/8 overflow-hidden p-1.5">
        {rest.map((entry) => (
          <li
            key={entry.id}
            className={cn(
              'flex items-center gap-3 rounded-2xl px-2 py-2.5',
              entry.isPlayer && 'border border-gold-400/40 bg-gold-500/10',
            )}
          >
            <span className="w-6 shrink-0 text-center text-xs font-extrabold text-slate-500">{entry.rank}</span>
            <Avatar monogram={entry.monogram} hue={entry.hue} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-extrabold text-white">
                {entry.name}
                {entry.isPlayer && (
                  <span className="ml-1.5 rounded-full bg-gold-400/20 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-gold-300">
                    You
                  </span>
                )}
              </p>
              <p className="truncate text-[10px] font-bold text-slate-500">{entry.museumName}</p>
            </div>
            <span className="shrink-0 text-[11px] font-extrabold tabular-nums text-slate-300">
              {formatCoins(entry.score)}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-gold-400/25 bg-gold-500/10 px-3.5 py-3">
        <Trophy className="size-5 shrink-0 text-gold-300" aria-hidden />
        <p className="text-[11px] leading-relaxed text-gold-100/90">
          You are #{playerRank}. Score grows with every coin you collect — keep the vault turning.
        </p>
      </div>
    </div>
  );
}
