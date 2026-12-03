import type { ReactNode } from 'react';

interface ScreenHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function ScreenHeader({ eyebrow, title, subtitle, action }: ScreenHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-3 px-1 pb-3 pt-1">
      <div>
        {eyebrow ? (
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-gold-400/90">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-2xl font-extrabold leading-tight text-white">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  );
}
