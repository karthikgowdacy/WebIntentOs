import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { StatusBadge } from '../ui/Badges.jsx';

const STEP_META = {
  completed: {
    Icon: CheckCircle2,
    nodeClass: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400',
    lineClass: 'bg-emerald-500/35',
  },
  in_progress: {
    Icon: Loader2,
    spin: true,
    nodeClass: 'bg-blue-500/15 border-blue-500/40 text-blue-400',
    lineClass: 'bg-blue-500/30',
  },
  awaiting_approval: {
    Icon: ShieldAlert,
    nodeClass: 'bg-amber-500/15 border-amber-500/40 text-amber-400',
    lineClass: 'bg-amber-500/30',
  },
  needs_clarification: {
    Icon: HelpCircle,
    nodeClass: 'bg-amber-500/15 border-amber-500/40 text-amber-400',
    lineClass: 'bg-amber-500/30',
  },
  failed: {
    Icon: AlertCircle,
    nodeClass: 'bg-rose-500/15 border-rose-500/40 text-rose-400',
    lineClass: 'bg-rose-500/30',
  },
  pending: {
    Icon: Clock,
    nodeClass: 'surface-elevated border-subtle text-muted',
    lineClass: 'bg-[var(--border-subtle)]',
  },
  skipped: {
    Icon: Clock,
    nodeClass: 'surface-elevated border-subtle text-muted opacity-70',
    lineClass: 'bg-[var(--border-subtle)]',
  },
};

export function WorkflowStageStrip({ steps = [] }) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
      {steps.map((step, idx) => {
        const meta = STEP_META[step.status] || STEP_META.pending;
        const Icon = meta.Icon;
        return (
          <div key={step.stepIndex ?? idx} className="flex items-center gap-1.5 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium ${meta.nodeClass}`}
            >
              <Icon className={`w-3 h-3 ${meta.spin ? 'animate-spin' : ''}`} />
              <span>{step.name}</span>
            </div>
            {idx < steps.length - 1 && (
              <div className={`w-4 h-px ${meta.lineClass}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function WorkflowTimeline({ steps = [] }) {
  return (
    <div className="relative pl-7 space-y-3.5">
      {steps.map((step, idx) => {
        const meta = STEP_META[step.status] || STEP_META.pending;
        const Icon = meta.Icon;
        const isLast = idx === steps.length - 1;
        return (
          <div key={step.stepIndex ?? idx} className="relative">
            {!isLast && (
              <div
                className={`absolute -left-[18px] top-6 bottom-[-18px] w-px ${meta.lineClass}`}
              />
            )}
            <div
              className={`absolute -left-7 top-1 w-5 h-5 rounded-full border flex items-center justify-center ${meta.nodeClass}`}
            >
              <Icon className={`w-3 h-3 ${meta.spin ? 'animate-spin' : ''}`} />
            </div>

            <div className="surface-elevated rounded-lg p-3.5 border border-subtle space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-primary">{step.name}</span>
                  {step.tool && (
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-violet-500/12 text-violet-400 border border-violet-500/20">
                      {step.tool}()
                    </span>
                  )}
                  {step.isWriteOperation && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/25">
                      Write Gate
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <StatusBadge status={step.status} />
                  {step.completedAt && (
                    <span className="text-[11px] text-muted tabular-nums">
                      {new Date(step.completedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-xs text-secondary leading-relaxed">{step.description}</p>

              {step.error && (
                <div className="p-2.5 rounded-md bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
                  {step.error}
                </div>
              )}

              {step.result && (
                <details className="text-[11px] text-muted">
                  <summary className="cursor-pointer hover:text-primary transition-colors select-none">
                    Inspect step payload
                  </summary>
                  <pre className="mt-2 p-2.5 rounded-md bg-[var(--bg-primary)] border border-subtle text-secondary font-mono overflow-x-auto max-h-48">
                    {JSON.stringify(step.result, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
