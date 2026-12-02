import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GitBranch, Play, Terminal } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { StatusBadge } from '../components/ui/Badges.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { EmptyState, ErrorState } from '../components/ui/EmptyState.jsx';
import { PageSkeleton } from '../components/ui/Skeleton.jsx';
import { DynamicResultRenderer } from '../components/command/DynamicResultRenderer.jsx';
import { WorkflowStageStrip, WorkflowTimeline } from '../components/workflow/WorkflowTimeline.jsx';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'completed', label: 'Completed' },
  { value: 'awaiting_approval', label: 'Awaiting Approval' },
  { value: 'planned', label: 'Planned' },
  { value: 'failed', label: 'Failed' },
  { value: 'rejected', label: 'Rejected' },
];

export function WorkflowsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const { toast } = useToast();

  const [workflows, setWorkflows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [executing, setExecuting] = useState(false);

  const fetchWorkflows = async () => {
    try {
      setError('');
      const res = await api.get('/workflows', {
        params: {
          ...(statusFilter ? { status: statusFilter } : {}),
          limit: 40,
        },
      });
      const list = res.data.data || [];
      setWorkflows(list);

      if (id) {
        const match = list.find((w) => w._id === id);
        if (match) {
          setSelected(match);
        } else {
          const single = await api.get(`/workflows/${id}`);
          setSelected(single.data.data);
        }
      } else if (list.length > 0 && (!selected || !list.some((w) => w._id === selected._id))) {
        setSelected(list[0]);
      } else if (list.length === 0) {
        setSelected(null);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkflows();
  }, [id, statusFilter]);

  useEffect(() => {
    if (!socket) return undefined;
    const onUpdate = (payload) => {
      setWorkflows((prev) =>
        prev.map((w) => (w._id === payload.workflowId ? payload.workflow : w))
      );
      if (selected?._id === payload.workflowId) {
        setSelected(payload.workflow);
      }
    };
    socket.on('workflow:updated', onUpdate);
    return () => socket.off('workflow:updated', onUpdate);
  }, [socket, selected?._id]);

  const handleExecuteSelected = async () => {
    if (!selected) return;
    setExecuting(true);
    try {
      const res = await api.post(`/workflows/${selected._id}/execute`);
      setSelected(res.data.data);
      fetchWorkflows();
      toast('Workflow executed.', { type: 'success' });
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
      fetchWorkflows();
    } finally {
      setExecuting(false);
    }
  };

  if (loading) return <PageSkeleton cards={4} />;
  if (error) return <ErrorState message={error} onRetry={fetchWorkflows} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary tracking-tight">Workflow Visualization</h1>
          <p className="text-xs text-secondary mt-0.5">
            Inspect connected execution stages, tool validation, permissions, and verified outputs.
          </p>
        </div>
        <Link
          to="/command"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors w-fit"
        >
          <Terminal className="w-3.5 h-3.5" />
          New Intent Command
        </Link>
      </div>

      {/* Status Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg surface-card border border-subtle w-fit">
        {STATUS_FILTERS.map((tab) => (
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

      {workflows.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No workflow runs in this filter"
          description="Submit an objective in the AI Command Center or switch status filters."
          action={
            <Link
              to="/command"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-violet-600 text-white"
            >
              <Terminal className="w-3.5 h-3.5" />
              Open AI Command Center
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Execution History List */}
          <div className="lg:col-span-4 space-y-2.5">
            {workflows.map((wf) => (
              <button
                key={wf._id}
                type="button"
                onClick={() => {
                  setSelected(wf);
                  navigate(`/workflows/${wf._id}`);
                }}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  selected?._id === wf._id
                    ? 'bg-violet-500/10 border-violet-500/35'
                    : 'surface-card hover:border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-mono text-violet-400 truncate">
                    {wf.interpretedIntent?.intent || 'workflow'}
                  </span>
                  <StatusBadge status={wf.status} />
                </div>
                <div className="text-xs font-medium text-primary line-clamp-2">{wf.originalCommand}</div>
                <div className="text-[11px] text-muted mt-1.5 flex items-center justify-between">
                  <span>{wf.userId?.name || 'User'}</span>
                  <span className="tabular-nums">{new Date(wf.createdAt).toLocaleString()}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Right Connected Timeline Detail */}
          {selected && (
            <div className="lg:col-span-8 space-y-5">
              <Card className="p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-subtle">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={selected.status} />
                      <span className="text-xs font-mono text-violet-400">
                        Stage: {selected.currentStage}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded surface-elevated border border-subtle text-secondary">
                        Source: {selected.interpretationSource}
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold text-primary">
                      {selected.originalCommand}
                    </h2>
                    <p className="text-[11px] text-muted font-mono">
                      Run ID: {selected._id} · Created {new Date(selected.createdAt).toLocaleString()}
                    </p>
                  </div>

                  {selected.status === 'planned' && (
                    <Button variant="success" loading={executing} onClick={handleExecuteSelected}>
                      <Play className="w-3.5 h-3.5" />
                      {executing ? 'Executing...' : 'Execute Workflow'}
                    </Button>
                  )}
                </div>

                <WorkflowStageStrip steps={selected.steps} />

                <WorkflowTimeline steps={selected.steps} />
              </Card>

              <DynamicResultRenderer workflow={selected} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
