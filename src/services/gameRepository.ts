import { createInitialState, SAVE_VERSION } from '@/state/gameReducer';
import type { GameState } from '@/types/game';

const STORAGE_KEY = 'museum-heist:save:v1';

/**
 * Persistence boundary. Swap the implementation for an HTTP client once the
 * backend exists - the provider only relies on this interface.
 */
export interface GameRepository {
  /** Synchronous read so the first paint already shows the saved museum. */
  load(): GameState;
  save(state: GameState): Promise<void>;
  clear(): Promise<void>;
  isPersistent(): boolean;
}

class LocalGameRepository implements GameRepository {
  load(): GameState {
    const fallback = createInitialState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;

      const parsed = JSON.parse(raw) as Partial<GameState>;
      if (!parsed || parsed.version !== SAVE_VERSION) return fallback;

      // Merge so new fields added in later builds keep sane defaults.
      return {
        ...fallback,
        ...parsed,
        player: { ...fallback.player, ...parsed.player },
        museum: { ...fallback.museum, ...parsed.museum },
        exhibits: { ...fallback.exhibits, ...parsed.exhibits },
        defenses: { ...fallback.defenses, ...parsed.defenses },
        screen: 'museum',
        selectedExhibitId: null,
      };
    } catch {
      return fallback;
    }
  }

  async save(state: GameState): Promise<void> {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage might be unavailable (private mode) - prototype keeps running */
    }
  }

  async clear(): Promise<void> {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  isPersistent(): boolean {
    try {
      const probe = `${STORAGE_KEY}:probe`;
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }
}

export const gameRepository: GameRepository = new LocalGameRepository();
