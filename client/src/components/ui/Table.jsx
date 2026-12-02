export function DataTable({ children, className = '' }) {
  return (
    <div className={`surface-card rounded-xl overflow-hidden ${className}`}>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}
