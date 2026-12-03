import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/** Bottom sheet on phones, centred dialog on larger screens. */
export function Sheet({ open, onClose, title, subtitle, children, footer }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.button
            type="button"
            aria-label="Close details"
            className="absolute inset-0 bg-ink-950/75 backdrop-blur-sm"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="panel relative z-10 w-full max-w-lg overflow-hidden rounded-b-none border-b-0 px-5 pb-[calc(var(--safe-bottom)+1rem)] pt-3 sm:rounded-3xl sm:border-b"
            initial={{ y: '100%', scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: '100%', scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />
            <header className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-extrabold leading-tight text-white">{title}</h2>
                {subtitle ? <div className="mt-1 text-sm text-slate-400">{subtitle}</div> : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="focus-ring -mt-1 inline-flex size-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10"
                aria-label="Close"
              >
                <X className="size-4" aria-hidden />
              </button>
            </header>
            <div className="max-h-[58vh] overflow-y-auto overscroll-contain pb-1">{children}</div>
            {footer ? <div className="mt-4 border-t border-white/10 pt-4">{footer}</div> : null}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
