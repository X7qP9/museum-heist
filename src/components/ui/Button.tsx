import { motion, type HTMLMotionProps } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'mint' | 'soft' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  children?: ReactNode;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-gold-400 to-gold-600 text-ink-950 shadow-[0_10px_24px_-10px_rgba(242,174,46,0.9)] border border-gold-300/60',
  mint: 'bg-gradient-to-b from-mint-400 to-mint-500 text-ink-950 shadow-[0_10px_24px_-10px_rgba(24,192,143,0.9)] border border-mint-300/50',
  soft: 'bg-white/10 text-white border border-white/15 hover:bg-white/15',
  ghost: 'bg-transparent text-slate-300 border border-transparent hover:bg-white/8',
  danger: 'bg-gradient-to-b from-candy-pink to-rose-500 text-ink-950 border border-candy-pink/50',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-xl gap-1.5',
  md: 'h-11 px-4 text-sm rounded-2xl gap-2',
  lg: 'h-14 px-6 text-base rounded-2xl gap-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <motion.button
      type="button"
      whileTap={disabled ? undefined : { scale: 0.95, y: 1 }}
      whileHover={disabled ? undefined : { y: -1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 24 }}
      disabled={disabled}
      className={cn(
        'focus-ring relative inline-flex select-none items-center justify-center overflow-hidden font-extrabold uppercase tracking-wide',
        'transition-colors disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      <span className="pointer-events-none absolute inset-0 bg-sheen opacity-30 mix-blend-overlay" aria-hidden />
      {children}
    </motion.button>
  );
}
