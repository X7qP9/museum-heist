/**
 * Minimal, dependency-free bridge to the Telegram Mini App SDK.
 * Everything is optional-guarded so the app runs in a normal browser too.
 */

type HapticStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
type HapticNotification = 'error' | 'success' | 'warning';

interface TelegramWebApp {
  ready: () => void;
  expand: () => void;
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  onEvent?: (event: string, handler: () => void) => void;
  offEvent?: (event: string, handler: () => void) => void;
  HapticFeedback?: {
    impactOccurred: (style: HapticStyle) => void;
    notificationOccurred: (type: HapticNotification) => void;
    selectionChanged: () => void;
  };
  initDataUnsafe?: {
    user?: { first_name?: string; username?: string };
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

function app(): TelegramWebApp | undefined {
  return window.Telegram?.WebApp;
}

export function isTelegramMiniApp(): boolean {
  return Boolean(app());
}

/**
 * Boots the mini app: expands the viewport, locks the theme colour and keeps a
 * `--tg-viewport-height` CSS variable in sync for safe-area aware layouts.
 * Returns a cleanup function.
 */
export function initTelegramShell(): () => void {
  const webApp = app();
  if (!webApp) {
    document.documentElement.style.setProperty('--tg-viewport-height', '100dvh');
    return () => undefined;
  }

  webApp.ready();
  webApp.expand();
  webApp.setHeaderColor?.('#0B1020');
  webApp.setBackgroundColor?.('#070A16');
  webApp.disableVerticalSwipes?.();

  const syncViewport = () => {
    const height = webApp.viewportStableHeight ?? webApp.viewportHeight ?? window.innerHeight;
    document.documentElement.style.setProperty('--tg-viewport-height', `${height}px`);
  };

  syncViewport();
  webApp.onEvent?.('viewportChanged', syncViewport);

  return () => {
    webApp.offEvent?.('viewportChanged', syncViewport);
  };
}

export function hapticImpact(style: HapticStyle = 'light'): void {
  app()?.HapticFeedback?.impactOccurred(style);
}

export function hapticNotify(type: HapticNotification): void {
  app()?.HapticFeedback?.notificationOccurred(type);
}

export function hapticSelection(): void {
  app()?.HapticFeedback?.selectionChanged();
}
