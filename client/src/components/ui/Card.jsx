export function Card({ children, className = '', hover = false, ...props }) {
  return (
    <div
      className={`surface-card rounded-xl ${
        hover ? 'hover:border-strong transition-colors duration-150' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return <div className={`px-5 pt-5 pb-3 flex items-start justify-between gap-3 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = '' }) {
  return <h2 className={`text-sm font-semibold tracking-tight text-primary ${className}`}>{children}</h2>;
}

export function CardDescription({ children, className = '' }) {
  return <p className={`text-xs text-secondary mt-0.5 ${className}`}>{children}</p>;
}
