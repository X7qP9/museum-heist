import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ToastProvider, useToast } from './components/ui/ToastProvider';
import { GameProvider } from './state/GameProvider';
import type { Notifier } from './state/notifier';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root container is missing');

/** Wires the toast UI into the state layer; the only place the two meet. */
function GameRoot() {
  const { pushToast } = useToast();
  const notifier = useMemo<Notifier>(() => ({ notify: pushToast }), [pushToast]);
  return (
    <GameProvider notifier={notifier}>
      <App />
    </GameProvider>
  );
}

createRoot(container).render(
  <StrictMode>
    <ToastProvider>
      <GameRoot />
    </ToastProvider>
  </StrictMode>,
);
