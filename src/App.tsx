import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, type ComponentType } from 'react';
import { BottomNav } from '@/components/layout/BottomNav';
import { Header } from '@/components/layout/Header';
import { ExhibitDetailSheet } from '@/components/museum/ExhibitDetailSheet';
import { CollectionScreen } from '@/components/screens/CollectionScreen';
import { DefenseScreen } from '@/components/screens/DefenseScreen';
import { HeistsScreen } from '@/components/screens/HeistsScreen';
import { LeaderboardScreen } from '@/components/screens/LeaderboardScreen';
import { MuseumScreen } from '@/components/screens/MuseumScreen';
import { initTelegramShell } from '@/services/telegram';
import { useGame } from '@/state/GameProvider';
import type { ScreenId } from '@/types/game';

const SCREENS: Record<ScreenId, ComponentType> = {
  museum: MuseumScreen,
  heists: HeistsScreen,
  collection: CollectionScreen,
  defense: DefenseScreen,
  leaderboard: LeaderboardScreen,
};

export default function App() {
  const { state } = useGame();
  const Screen = SCREENS[state.screen];

  useEffect(() => initTelegramShell(), []);

  return (
    <div className="flex min-h-full w-full justify-center">
      <div className="app-shell relative flex w-full max-w-2xl flex-col overflow-hidden">
        <Header />

        <main className="relative min-h-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={state.screen}
              className="h-full"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
              <Screen />
            </motion.div>
          </AnimatePresence>
        </main>

        <BottomNav />
        <ExhibitDetailSheet />
      </div>
    </div>
  );
}
