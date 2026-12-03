import { cn } from '@/lib/cn';

interface AvatarProps {
  monogram: string;
  hue: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  ring?: boolean;
}

const SIZES = {
  sm: 'size-8 text-[11px]',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
};

export function Avatar({ monogram, hue, size = 'md', className, ring }: AvatarProps) {
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-2xl font-display font-extrabold text-white',
        SIZES[size],
        ring && 'ring-2 ring-gold-400/60 ring-offset-2 ring-offset-ink-900',
        className,
      )}
      style={{
        backgroundImage: `linear-gradient(150deg, hsl(${hue} 88% 64%), hsl(${hue + 42} 82% 46%))`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,.45), 0 8px 20px -10px hsl(${hue} 90% 55% / .9)`,
      }}
      aria-hidden
    >
      <span className="absolute inset-0 rounded-2xl bg-sheen opacity-40" />
      <span className="relative drop-shadow">{monogram}</span>
    </span>
  );
}
