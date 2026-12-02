import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  GitBranch,
  History,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { api, getErrorMessage, getErrorPayload } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/ui/Badges.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { DynamicResultRenderer } from '../components/command/DynamicResultRenderer.jsx';
import { WorkflowStageStrip, WorkflowTimeline } from '../components/workflow/WorkflowTimeline.jsx';

const SUGGESTED_COMMANDS = [
  'Find all overdue tasks.',
  'Analyze team workload.',
  'Generate a weekly report.',
  'Assign task 15 to Rahul.',
  'Identify the most delayed project.',
  'Mark task 20 as completed.',
  'Show my assigned tasks.',
];

export function CommandCenterPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { socket } = useSocket();
  const location = useLocation();

  const [command, setCommand] = useState(location.state?.initialCommand || '');
  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [approvalLoading, setApprovalLoading] = useState(false);

  const [activeWorkflow, setActiveWorkflow] = useState(null);
  const [pendingApproval, setPendingApproval] = useState(null);
  const [history, setHistory] = useState([]);
  const [geminiAlert, setGeminiAlert] = useState(null);

  const loadHistory = async () => {
    try {
      const res = await api.get('/workflows', { params: { limit: 12 } });
      setHistory(res.data.data || []);
    } catch {
      // silent
    }
  };

  const syncPendingApproval = async (workflowId) => {
    try {
      const res = await api.get('/approvals', { params: { status: 'pending', limit: 20 } });
      const found = (res.data.data || []).find(
        (a) => (a.workflowId?._id || a.workflowId) === workflowId
      );
      setPendingApproval(found || null);
    } catch {
      setPendingApproval(null);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const onWorkflowUpdated = (payload) => {
      if (activeWorkflow && payload.workflowId === activeWorkflow._id) {
        setActiveWorkflow(payload.workflow);
        if (payload.status === 'awaiting_approval') {
          syncPendingApproval(payload.workflowId);
        }
      }
      loadHistory();
    };
    socket.on('workflow:updated', onWorkflowUpdated);
    return () => socket.off('workflow:updated', onWorkflowUpdated);
  }, [socket, activeWorkflow?._id]);

  const handlePlan = async (e, { allowFallback = false, overrideCommand = null } = {}) => {
    if (e) e.preventDefault();
    const text = (overrideCommand ?? command).trim();
    if (!text) return;

    setPlanning(true);
    setGeminiAlert(null);
    setPendingApproval(null);

    try {
      const res = await api.post('/intent/plan', { command: text, allowFallback });
      const planned = res.data.data;
      setActiveWorkflow(planned);
      loadHistory();

      if (planned.interpretationSource === 'rule_fallback') {
        toast('Gemini API unavailable — used deterministic intent parser fallback.', {
          type: 'warning',
          title: 'Fallback Parser Active',
        });
      }
    } catch (err) {
      const payload = getErrorPayload(err);
      if (payload.code === 'GEMINI_UNAVAILABLE') {
        setGeminiAlert({
          command: text,
          message: payload.message,
        });
      } else {
        toast(getErrorMessage(err), { type: 'error', title: 'Intent Planning Failed' });
      }
    } finally {
      setPlanning(false);
    }
  };

  const handleExecutePlan = async () => {
    if (!activeWorkflow) return;
    setExecuting(true);
    try {
      const res = await api.post(`/workflows/${activeWorkflow._id}/execute`);
      const updated = res.data.data;
      setActiveWorkflow(updated);
      loadHistory();

      if (updated.status === 'awaiting_approval') {
        await syncPendingApproval(updated._id);
        toast('Workflow paused for human approval before write execution.', { type: 'warning' });
      } else if (updated.status === 'completed') {
        toast('Workflow executed and verified against MongoDB.', { type: 'success' });
      }
    } catch (err) {
      try {
        const latest = await api.get(`/workflows/${activeWorkflow._id}`);
        setActiveWorkflow(latest.data.data);
      } catch {
        // ignore
      }
      loadHistory();
      toast(getErrorMessage(err), { type: 'error', title: 'Execution Blocked' });
    } finally {
      setExecuting(false);
    }
  };

  const handleApprove = async (approvalId) => {
    setApprovalLoading(true);
    try {
      const res = await api.post(`/approvals/${approvalId}/approve`);
      setActiveWorkflow(res.data.data.workflow);
      setPendingApproval(null);
      loadHistory();
      toast('Approved action executed and verified in MongoDB.', { type: 'success' });
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error', title: 'Approval Failed' });
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleReject = async (approvalId) => {
    setApprovalLoading(true);
    try {
      const res = await api.post(`/approvals/${approvalId}/reject`, {
        reason: 'Rejected from AI Command Center.',
      });
      setActiveWorkflow(res.data.data.workflow);
      setPendingApproval(null);
      loadHistory();
      toast('Proposed write operation rejected.', { type: 'info' });
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error', title: 'Rejection Failed' });
    } finally {
      setApprovalLoading(false);
    }
  };

  const selectHistoricalWorkflow = async (wf) => {
    setCommand(wf.originalCommand);
    setActiveWorkflow(wf);
    setGeminiAlert(null);
    if (wf.status === 'awaiting_approval') {
      await syncPendingApproval(wf._id);
    } else {
      setPendingApproval(null);
    }
  };

  const permStep = activeWorkflow?.steps?.find((s) => s.stage === 'Permissions Validated');

  return (
    <div className="space-y-6">
      {/* Centerpiece Command Workspace */}
      <Card className="p-5 sm:p-7 space-y-5 border-strong relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-500/12 border border-violet-500/25 text-violet-400 text-[11px] font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Intent & Execution Kernel</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-primary">
              Tell WebIntentOS what you need done.
            </h1>
            <p className="text-xs sm:text-sm text-secondary max-w-2xl">
              Describe your objective. WebIntentOS will plan, validate and execute the permitted workflow.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md surface-elevated border border-subtle text-[11px] text-secondary">
              <Lock className="w-3 h-3 text-emerald-400" />
              Role: {user?.role}
            </span>
            {activeWorkflow && (
              <Link
                to={`/workflows/${activeWorkflow._id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md surface-elevated border border-subtle hover:border-strong text-[11px] text-violet-400"
              >
                <GitBranch className="w-3 h-3" />
                Inspect Full Timeline
              </Link>
            )}
          </div>
        </div>

        <form onSubmit={(e) => handlePlan(e)} className="space-y-3">
          <div className="relative">
            <Terminal className="w-4 h-4 text-violet-400 absolute left-3.5 top-3.5 pointer-events-none" />
            <textarea
              rows={3}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  handlePlan(e);
                }
              }}
              placeholder="Tell WebIntentOS what you want to accomplish..."
              className="w-full pl-10 pr-9 py-3 rounded-xl text-sm surface-elevated border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500 resize-none transition-colors"
            />
            {command && (
              <button
                type="button"
                onClick={() => setCommand('')}
                className="absolute right-3 top-3 text-muted hover:text-primary p-1 rounded-md transition-colors"
                aria-label="Clear command"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-muted">
              Press{' '}
              <kbd className="px-1.5 py-0.5 rounded surface-elevated border border-subtle font-mono text-secondary">
                Ctrl+Enter
              </kbd>{' '}
              to generate a structured workflow. Write operations require explicit approval.
            </span>
            <Button type="submit" loading={planning} disabled={!command.trim()}>
              <Cpu className="w-3.5 h-3.5" />
              <span>{planning ? 'Interpreting Intent...' : 'Execute'}</span>
            </Button>
          </div>
        </form>

        {/* Suggested Commands */}
        <div className="pt-3 border-t border-subtle">
          <div className="text-[11px] font-medium text-muted mb-2">Suggested Objectives</div>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_COMMANDS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setCommand(preset);
                  handlePlan(null, { overrideCommand: preset });
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs surface-elevated border border-subtle text-secondary hover:text-primary hover:border-strong transition-colors text-left cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Gemini Unavailable Recovery Banner */}
      {geminiAlert && (
        <Card className="p-5 border-amber-500/35 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <h3 className="text-sm font-semibold text-primary">Gemini AI Service Unavailable</h3>
              <p className="text-xs text-secondary leading-relaxed">{geminiAlert.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handlePlan(null, { allowFallback: false, overrideCommand: geminiAlert.command })}
            >
              Retry Gemini API
            </Button>
            <Button
              size="sm"
              className="bg-amber-600 hover:bg-amber-500 border-amber-500/40"
              onClick={() => handlePlan(null, { allowFallback: true, overrideCommand: geminiAlert.command })}
            >
              Run with Deterministic NLU Fallback
            </Button>
          </div>
        </Card>
      )}

      {/* Main Split: 7-Part Structured Execution Workspace + Command History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          {activeWorkflow ? (
            <>
              {/* 1. Interpreted Intent + Execution Control + Connected Workflow Nodes */}
              <Card className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-subtle">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-primary">Structured Execution Plan</span>
                      <StatusBadge status={activeWorkflow.status} />
                      {activeWorkflow.interpretationSource === 'rule_fallback' ? (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/25">
                          Deterministic Fallback
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-violet-500/15 text-violet-400 border border-violet-500/25">
                          Gemini AI
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-secondary">
                      {activeWorkflow.interpretedIntent?.summary || activeWorkflow.originalCommand}
                    </div>
                  </div>

                  {activeWorkflow.status === 'planned' && (
                    <Button variant="success" loading={executing} onClick={handleExecutePlan}>
                      <Play className="w-3.5 h-3.5" />
                      <span>{executing ? 'Validating & Executing...' : 'Run Workflow Plan'}</span>
                    </Button>
                  )}
                </div>

                {/* Metadata Grid: Intent, Permission Validation, Approval Requirement, Execution Status */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="surface-elevated rounded-lg p-3 border border-subtle">
                    <div className="text-[10px] uppercase tracking-wider text-muted">Interpreted Intent</div>
                    <div className="font-mono text-violet-400 font-medium mt-1 truncate">
                      {activeWorkflow.interpretedIntent?.intent || '—'}
                    </div>
                  </div>
                  <div className="surface-elevated rounded-lg p-3 border border-subtle">
                    <div className="text-[10px] uppercase tracking-wider text-muted">Permissions</div>
                    <div className="mt-1">
                      <StatusBadge status={permStep?.status || 'pending'} />
                    </div>
                  </div>
                  <div className="surface-elevated rounded-lg p-3 border border-subtle">
                    <div className="text-[10px] uppercase tracking-wider text-muted">Approval Gate</div>
                    <div className="text-primary font-medium mt-1">
                      {activeWorkflow.requiresApproval ? 'Required (Write)' : 'Not Required (Read)'}
                    </div>
                  </div>
                  <div className="surface-elevated rounded-lg p-3 border border-subtle">
                    <div className="text-[10px] uppercase tracking-wider text-muted">Current Stage</div>
                    <div className="text-primary font-medium mt-1 truncate">
                      {activeWorkflow.currentStage}
                    </div>
                  </div>
                </div>

                {/* Required Application Actions */}
                {activeWorkflow.executionPlan?.steps?.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-muted">Required Application Actions</div>
                    {activeWorkflow.executionPlan.steps.map((step, i) => (
                      <div
                        key={i}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg surface-elevated border border-subtle text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-violet-400 font-medium">{step.tool}()</span>
                            {step.isWriteOperation ? (
                              <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/25">
                                <ShieldCheck className="w-3 h-3" />
                                Write · Approval Gate
                              </span>
                            ) : (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/12 text-blue-400 border border-blue-500/25">
                                Read
                              </span>
                            )}
                          </div>
                          <div className="text-secondary">{step.description}</div>
                        </div>
                        <code className="text-[11px] font-mono text-muted bg-[var(--bg-primary)] border border-subtle px-2 py-1 rounded max-w-full overflow-x-auto">
                          {JSON.stringify(step.arguments)}
                        </code>
                      </div>
                    ))}
                  </div>
                )}

                {/* Connected Workflow Nodes */}
                <div className="pt-2 border-t border-subtle space-y-3">
                  <div className="text-[11px] font-medium text-muted">Connected Workflow Pipeline</div>
                  <WorkflowStageStrip steps={activeWorkflow.steps} />
                  <details className="text-xs">
                    <summary className="cursor-pointer text-violet-400 hover:text-violet-300 text-[11px] font-medium select-none">
                      Expand step-by-step execution timeline
                    </summary>
                    <div className="mt-3">
                      <WorkflowTimeline steps={activeWorkflow.steps} />
                    </div>
                  </details>
                </div>
              </Card>

              {/* Final Dynamic Result */}
              <DynamicResultRenderer
                workflow={activeWorkflow}
                pendingApproval={pendingApproval}
                onApprove={handleApprove}
                onReject={handleReject}
                actionLoading={approvalLoading}
              />
            </>
          ) : (
            <Card className="p-10 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-violet-500/12 border border-violet-500/25 text-violet-400 flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-primary">Ready for Intent Interpretation</h3>
              <p className="text-xs text-secondary max-w-md mx-auto leading-relaxed">
                Enter an objective above or pick a suggested command to inspect the generated workflow
                plan, permission checks, and live execution results.
              </p>
            </Card>
          )}
        </div>

        {/* Command History Sidebar */}
        <Card className="lg:col-span-4 p-5 h-fit space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-violet-400" />
              <h2 className="text-sm font-semibold text-primary">Recent Intents</h2>
            </div>
            <Link to="/workflows" className="text-xs text-violet-400 hover:text-violet-300">
              All runs
            </Link>
          </div>

          <div className="space-y-2">
            {history.length === 0 ? (
              <p className="text-xs text-muted py-4 text-center">No commands submitted yet.</p>
            ) : (
              history.map((wf) => (
                <button
                  key={wf._id}
                  type="button"
                  onClick={() => selectHistoricalWorkflow(wf)}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    activeWorkflow?._id === wf._id
                      ? 'bg-violet-500/10 border-violet-500/35'
                      : 'surface-elevated border-subtle hover:border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-mono text-violet-400 truncate">
                      {wf.interpretedIntent?.intent || 'workflow'}
                    </span>
                    <StatusBadge status={wf.status} />
                  </div>
                  <div className="text-xs text-primary font-medium line-clamp-2">
                    {wf.originalCommand}
                  </div>
                  <div className="text-[11px] text-muted mt-1.5 flex items-center justify-between">
                    <span>{new Date(wf.createdAt).toLocaleTimeString()}</span>
                    <span className="inline-flex items-center gap-0.5 text-secondary">
                      Inspect <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
