/** Tone vocabulary shared by the state layer and the toast UI. */
export type ToastTone = 'success' | 'info' | 'warning';

/**
 * Narrow boundary the state layer uses to report user-visible feedback. The
 * state layer never imports a component; the composition root supplies an
 * adapter (see `main.tsx`).
 */
export interface Notifier {
  notify(message: string, tone?: ToastTone): void;
}

export const NOOP_NOTIFIER: Notifier = { notify: () => {} };
