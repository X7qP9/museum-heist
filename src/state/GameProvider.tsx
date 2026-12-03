import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { EXHIBIT_BY_ID } from '@/data/exhibits';
import { gameRepository } from '@/services/gameRepository';
import { hapticImpact, hapticNotify, hapticSelection } from '@/services/telegram';
import type { DefenseModuleId, GameState, ScreenId } from '@/types/game';
import { createInitialState, gameReducer } from './gameReducer';
import { incomePerSecond, storageCap, upgradeCost, defenseUpgradeCost } from './rules';
import { DEFENSE_MODULES } from '@/data/defenses';
import { useToast } from '@/components/ui/ToastProvider';

export type UpgradeResult = 'ok' | 'insufficient' | 'maxed';

interface GameContextValue {
  state: GameState;
  income: number;
  storageLimit: number;
  collect: () => number;
  upgradeExhibit: (exhibitId: string) => UpgradeResult;
  upgradeDefense: (moduleId: DefenseModuleId) => UpgradeResult;
  selectExhibit: (exhibitId: string | null) => void;
  navigate: (screen: ScreenId) => void;
  resetGame: () => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const { pushToast } = useToast();
  const [state, dispatch] = useReducer(gameReducer, undefined, () => gameRepository.load());
  const stateRef = useRef(state);
  stateRef.current = state;

  // Passive income heartbeat. One hour of offline progress is replayed (capped
  // by storage) the moment the app becomes visible again.
  useEffect(() => {
    dispatch({ type: 'tick', now: Date.now() });
    const timer = window.setInterval(() => {
      dispatch({ type: 'tick', now: Date.now() });
    }, 320);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        dispatch({ type: 'tick', now: Date.now() });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Persist (debounced) so the prototype survives reloads.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void gameRepository.save(state);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const flush = () => {
      void gameRepository.save(stateRef.current);
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  const collect = useCallback((): number => {
    const amount = Math.floor(stateRef.current.pendingIncome);
    if (amount < 1) {
      hapticImpact('light');
      return 0;
    }
    dispatch({ type: 'collect' });
    hapticNotify('success');
    return amount;
  }, []);

  const upgradeExhibit = useCallback(
    (exhibitId: string): UpgradeResult => {
      const current = stateRef.current;
      const progress = current.exhibits[exhibitId];
      const exhibit = EXHIBIT_BY_ID[exhibitId];
      if (!progress || !exhibit) return 'insufficient';
      if (progress.level >= exhibit.maxLevel) {
        hapticNotify('warning');
        pushToast(`${exhibit.name} is maxed out`, 'warning');
        return 'maxed';
      }
      const cost = upgradeCost(exhibit, progress.level);
      if (current.player.coins < cost) {
        hapticNotify('error');
        pushToast('Not enough coins yet', 'warning');
        return 'insufficient';
      }
      dispatch({ type: 'upgradeExhibit', exhibitId });
      hapticImpact('medium');
      return 'ok';
    },
    [pushToast],
  );

  const upgradeDefense = useCallback(
    (moduleId: DefenseModuleId): UpgradeResult => {
      const current = stateRef.current;
      const progress = current.defenses[moduleId];
      const module = DEFENSE_MODULES.find((item) => item.id === moduleId);
      if (!progress || !module) return 'insufficient';
      if (progress.level >= module.maxLevel) {
        hapticNotify('warning');
        pushToast(`${module.name} is fully upgraded`, 'warning');
        return 'maxed';
      }
      const cost = defenseUpgradeCost(module.baseCost, progress.level);
      if (current.player.coins < cost) {
        hapticNotify('error');
        pushToast('Not enough coins yet', 'warning');
        return 'insufficient';
      }
      dispatch({ type: 'upgradeDefense', moduleId });
      hapticImpact('medium');
      return 'ok';
    },
    [pushToast],
  );

  const selectExhibit = useCallback((exhibitId: string | null) => {
    hapticSelection();
    dispatch({ type: 'selectExhibit', exhibitId });
  }, []);

  const navigate = useCallback((screen: ScreenId) => {
    hapticSelection();
    dispatch({ type: 'navigate', screen });
  }, []);

  const resetGame = useCallback(() => {
    void gameRepository.clear();
    dispatch({ type: 'hydrate', state: createInitialState() });
    pushToast('Museum reset to a fresh wing', 'info');
  }, [pushToast]);

  const value = useMemo<GameContextValue>(
    () => ({
      state,
      income: incomePerSecond(state),
      storageLimit: storageCap(state),
      collect,
      upgradeExhibit,
      upgradeDefense,
      selectExhibit,
      navigate,
      resetGame,
    }),
    [state, collect, upgradeExhibit, upgradeDefense, selectExhibit, navigate, resetGame],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const context = useContext(GameContext);
  if (!context) throw new Error('useGame must be used inside <GameProvider>');
  return context;
}
