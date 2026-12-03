const compactFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const fullFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 12500 -> "12.5K" (used for balances and big numbers). */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) < 1000) return fullFormatter.format(Math.floor(value));
  return compactFormatter.format(value);
}

/** Whole-number balance formatting with thousands separators. */
export function formatCoins(value: number): string {
  return fullFormatter.format(Math.floor(Math.max(0, value)));
}

/** Income rate, always at least one decimal for small values. */
export function formatRate(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value < 100) return value.toFixed(1).replace(/\.0$/, '');
  return compactFormatter.format(value);
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  if (minutes <= 0) return `${seconds}s`;
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
}
