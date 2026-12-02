import { useState } from 'react';

export function Tooltip({ content, children, side = 'right', enabled = true }) {
  const [visible, setVisible] = useState(false);
  if (!enabled || !content) return children;

  const posClass =
    side === 'right'
      ? 'left-full ml-2.5 top-1/2 -translate-y-1/2'
      : 'bottom-full mb-2 left-1/2 -translate-x-1/2';

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <div
          role="tooltip"
          className={`pointer-events-none absolute z-50 px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap surface-elevated border border-strong text-primary shadow-lg ${posClass}`}
        >
          {content}
        </div>
      )}
    </div>
  );
}
