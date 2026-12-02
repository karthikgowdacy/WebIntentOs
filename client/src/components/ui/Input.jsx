export function Input({
  label,
  hint,
  error,
  icon: Icon,
  className = '',
  containerClassName = '',
  ...props
}) {
  return (
    <div className={containerClassName}>
      {label && (
        <label className="block text-xs font-medium text-secondary mb-1.5">{label}</label>
      )}
      <div className="relative">
        {Icon && (
          <Icon className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        <input
          className={`w-full h-9 rounded-md text-xs surface-elevated border text-primary placeholder:text-muted focus:outline-none focus:border-violet-500 transition-colors ${
            Icon ? 'pl-8 pr-3' : 'px-3'
          } ${error ? 'border-rose-500/60' : 'border-subtle'} ${className}`}
          {...props}
        />
      </div>
      {error && <p className="text-[11px] text-rose-400 mt-1">{error}</p>}
      {hint && !error && <p className="text-[11px] text-muted mt-1">{hint}</p>}
    </div>
  );
}

export function Textarea({
  label,
  error,
  className = '',
  containerClassName = '',
  rows = 3,
  ...props
}) {
  return (
    <div className={containerClassName}>
      {label && (
        <label className="block text-xs font-medium text-secondary mb-1.5">{label}</label>
      )}
      <textarea
        rows={rows}
        className={`w-full px-3 py-2 rounded-md text-xs surface-elevated border text-primary placeholder:text-muted focus:outline-none focus:border-violet-500 transition-colors ${
          error ? 'border-rose-500/60' : 'border-subtle'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-[11px] text-rose-400 mt-1">{error}</p>}
    </div>
  );
}

export function Select({
  label,
  children,
  className = '',
  containerClassName = '',
  ...props
}) {
  return (
    <div className={containerClassName}>
      {label && (
        <label className="block text-xs font-medium text-secondary mb-1.5">{label}</label>
      )}
      <select
        className={`h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary focus:outline-none focus:border-violet-500 transition-colors ${className}`}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}
