import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-violet-600 hover:bg-violet-500 text-white border border-violet-500/40 shadow-xs shadow-violet-600/20',
  secondary:
    'surface-elevated hover:bg-[var(--bg-hover)] text-primary border border-subtle hover:border-strong',
  ghost:
    'bg-transparent hover:bg-[var(--bg-hover)] text-secondary hover:text-primary border border-transparent',
  danger:
    'bg-rose-600 hover:bg-rose-500 text-white border border-rose-500/40',
  success:
    'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500/40',
};

const SIZES = {
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-md',
  md: 'h-9 px-3.5 text-xs gap-2 rounded-md',
  lg: 'h-10 px-4 text-sm gap-2 rounded-lg',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/60 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
