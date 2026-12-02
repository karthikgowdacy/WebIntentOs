export function StatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase();
  const map = {
    completed: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    approved: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    success: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25',
    active: 'bg-blue-500/12 text-blue-400 border-blue-500/25',
    'in progress': 'bg-blue-500/12 text-blue-400 border-blue-500/25',
    in_progress: 'bg-blue-500/12 text-blue-400 border-blue-500/25',
    executing: 'bg-blue-500/12 text-blue-400 border-blue-500/25',
    planned: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
    planning: 'bg-violet-500/12 text-violet-400 border-violet-500/25',
    awaiting_approval: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    pending: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    pending_approval: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    on_hold: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    needs_clarification: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    todo: 'bg-slate-500/12 text-slate-400 border-slate-500/25',
    archived: 'bg-slate-500/12 text-slate-400 border-slate-500/25',
    skipped: 'bg-slate-500/12 text-slate-400 border-slate-500/25',
    blocked: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    failed: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    failure: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    denied: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    rejected: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    stale: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    partial_failure: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
  };

  const label = String(status || 'unknown').replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border capitalize whitespace-nowrap ${
        map[normalized] || 'bg-slate-500/12 text-slate-400 border-slate-500/25'
      }`}
    >
      {label}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const normalized = String(priority || 'medium').toLowerCase();
  const map = {
    critical: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    urgent: 'bg-rose-500/12 text-rose-400 border-rose-500/25',
    high: 'bg-amber-500/12 text-amber-400 border-amber-500/25',
    medium: 'bg-blue-500/12 text-blue-400 border-blue-500/25',
    low: 'bg-slate-500/12 text-slate-400 border-slate-500/25',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border capitalize whitespace-nowrap ${
        map[normalized] || map.medium
      }`}
    >
      {normalized}
    </span>
  );
}

export function RoleBadge({ role }) {
  const map = {
    Admin: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    Manager: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    Member: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap ${
        map[role] || map.Member
      }`}
    >
      {role || 'Member'}
    </span>
  );
}
