import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Eye, ShieldCheck, XCircle } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { StatusBadge } from '../components/ui/Badges.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState, ErrorState } from '../components/ui/EmptyState.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { PageSkeleton } from '../components/ui/Skeleton.jsx';

export function ApprovalsPage() {
  const { toast } = useToast();
  const { socket } = useSocket();

  const [approvals, setApprovals] = useState([]);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [inspectTarget, setInspectTarget] = useState(null);
  const [confirmState, setConfirmState] = useState(null); // { mode: 'approve' | 'reject', approval }
  const [processing, setProcessing] = useState(false);

  const fetchApprovals = async () => {
    try {
      setError('');
      const res = await api.get('/approvals', {
        params: statusFilter ? { status: statusFilter } : {},
      });
      setApprovals(res.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApprovals();
  }, [statusFilter]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => fetchApprovals();
    socket.on('approval:created', refresh);
    socket.on('approval:updated', refresh);
    return () => {
      socket.off('approval:created', refresh);
      socket.off('approval:updated', refresh);
    };
  }, [socket, statusFilter]);

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    const { mode, approval } = confirmState;
    setProcessing(true);
    try {
      if (mode === 'approve') {
        await api.post(`/approvals/${approval._id}/approve`);
        toast('Action approved, executed, and verified in MongoDB.', { type: 'success' });
      } else {
        await api.post(`/approvals/${approval._id}/reject`, {
          reason: 'Rejected via Approval Center.',
        });
        toast('Proposed action rejected and workflow halted.', { type: 'info' });
      }
      setConfirmState(null);
      fetchApprovals();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error', title: 'Approval Blocked' });
      setConfirmState(null);
      fetchApprovals();
    } finally {
      setProcessing(false);
    }
  };

  if (loading) return <PageSkeleton cards={3} />;
  if (error) return <ErrorState message={error} onRetry={fetchApprovals} />;

  const pendingCount = approvals.filter((a) => a.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary tracking-tight">Approval Center</h1>
          <p className="text-xs text-secondary mt-0.5">
            Human-in-the-loop governance gate. Backend revalidates RBAC and database snapshots before execution.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg surface-card border border-subtle w-fit">
          {[
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
            { value: '', label: 'All' },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.value
                  ? 'bg-violet-600 text-white'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
        <Card className="p-4">
          <div className="text-[11px] text-muted">Items in View</div>
          <div className="text-2xl font-semibold text-primary tabular-nums mt-0.5">{approvals.length}</div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-muted">Pending Confirmation</div>
          <div className="text-2xl font-semibold text-amber-400 tabular-nums mt-0.5">{pendingCount}</div>
        </Card>
        <Card className="p-4 col-span-2 sm:col-span-1">
          <div className="text-[11px] text-muted">Execution Policy</div>
          <div className="text-xs font-medium text-emerald-400 mt-1.5">
            Snapshot & RBAC Revalidation Active
          </div>
        </Card>
      </div>

      {approvals.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No approval requests in this queue"
          description="Sensitive write actions proposed by AI workflows will appear here for human verification."
        />
      ) : (
        <div className="space-y-3.5">
          {approvals.map((app) => {
            const summary = app.summary || {};
            return (
              <Card key={app._id} hover className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-violet-400">{app.tool}()</span>
                      <StatusBadge status={app.status} />
                      <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-400 border border-emerald-500/25">
                        Permission: {app.permissionStatus}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-primary">{app.proposedAction}</h3>
                    <p className="text-xs text-secondary">{app.reason}</p>
                  </div>

                  <div className="text-left sm:text-right text-[11px] text-muted">
                    <div className="text-secondary font-medium">
                      {app.requestedBy?.name} ({app.requestedBy?.role})
                    </div>
                    <div className="tabular-nums mt-0.5">
                      {new Date(app.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Associated Entity Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {Object.entries(summary).map(([key, val]) => (
                    <div key={key} className="surface-elevated rounded-lg p-3 border border-subtle">
                      <div className="text-[11px] text-muted capitalize">
                        {key.replace(/([A-Z])/g, ' $1')}
                      </div>
                      <div className="text-primary font-medium mt-0.5 truncate">{String(val)}</div>
                    </div>
                  ))}
                </div>

                {app.executionResult?.error && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
                    Execution blocked: {app.executionResult.error}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-subtle">
                  <div className="flex items-center gap-3">
                    {app.workflowId?._id && (
                      <Link
                        to={`/workflows/${app.workflowId._id}`}
                        className="text-xs text-violet-400 hover:text-violet-300 font-medium"
                      >
                        Workflow Timeline →
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setInspectTarget(app)}
                      className="inline-flex items-center gap-1 text-xs text-secondary hover:text-primary cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect Details
                    </button>
                  </div>

                  {app.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmState({ mode: 'reject', approval: app })}
                        className="hover:text-rose-400"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </Button>
                      <Button
                        variant="success"
                        size="sm"
                        onClick={() => setConfirmState({ mode: 'approve', approval: app })}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Inspect Details Modal */}
      <Modal
        open={Boolean(inspectTarget)}
        onClose={() => setInspectTarget(null)}
        title="Approval Payload & Snapshot"
        description={inspectTarget?.proposedAction}
      >
        {inspectTarget && (
          <div className="space-y-3 text-xs">
            <div>
              <div className="text-[11px] font-medium text-muted mb-1">Validated Tool Arguments</div>
              <pre className="p-3 rounded-lg surface-elevated border border-subtle font-mono text-secondary overflow-x-auto">
                {JSON.stringify(inspectTarget.actionArguments || {}, null, 2)}
              </pre>
            </div>
            <div>
              <div className="text-[11px] font-medium text-muted mb-1">Entity Snapshot (Stale Guard)</div>
              <pre className="p-3 rounded-lg surface-elevated border border-subtle font-mono text-secondary overflow-x-auto">
                {JSON.stringify(inspectTarget.targetSnapshot || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirmation Dialog before Sensitive Execution */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        destructive={confirmState?.mode === 'reject'}
        loading={processing}
        title={
          confirmState?.mode === 'approve'
            ? 'Confirm & Execute Approved Action?'
            : 'Reject Proposed Action?'
        }
        description={
          confirmState?.mode === 'approve'
            ? `WebIntentOS will revalidate permissions and execute "${confirmState?.approval?.proposedAction}" against MongoDB.`
            : `This will reject "${confirmState?.approval?.proposedAction}" and halt the associated workflow without modifying MongoDB.`
        }
        confirmLabel={confirmState?.mode === 'approve' ? 'Confirm Approve' : 'Confirm Reject'}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
