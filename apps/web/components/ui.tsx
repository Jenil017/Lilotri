import { CircleAlert, Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';

type Variant = 'primary' | 'water' | 'secondary' | 'ghost';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-leaf text-white hover:bg-leaf-dark',
  water: 'bg-water text-white hover:bg-water-ink',
  secondary: 'border border-field bg-surface text-ink hover:bg-ground',
  ghost: 'text-ink hover:bg-ground',
};

export function Button({
  variant = 'primary',
  loading,
  className = '',
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT[variant]} ${className}`}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  className = '',
  ...rest
}: ComponentProps<'button'> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={`relative grid size-11 shrink-0 place-items-center rounded-xl text-ink transition-colors duration-150 hover:bg-ground ${className}`}
    >
      {children}
    </button>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-lg bg-line/70 ${className}`} />;
}

export function Badge({ children, tone = 'leaf' }: { children: ReactNode; tone?: 'leaf' | 'marigold' | 'water' }) {
  const tones = {
    leaf: 'bg-leaf-soft text-leaf-dark',
    marigold: 'bg-marigold-soft text-marigold-ink',
    water: 'bg-water-soft text-water-ink',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** One line explaining an empty or failed panel, with an optional way forward. */
/** Quiet, retryable failure line for a widget whose data didn't load. */
export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted" role="alert">
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      Couldn't load {what}.
      <button
        type="button"
        onClick={onRetry}
        className="-my-2 min-h-10 rounded-lg px-1.5 font-semibold text-leaf hover:bg-leaf-soft"
      >
        Try again
      </button>
    </p>
  );
}

export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-2xl bg-ground p-4">
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  );
}
