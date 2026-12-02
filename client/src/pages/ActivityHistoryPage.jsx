import { useEffect, useState } from 'react';
import { Activity, Clock, Eye, List, Search } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { StatusBadge } from '../components/ui/Badges.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { EmptyState, ErrorState } from '../components/ui/EmptyState.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { PageSkeleton } from '../components/ui/Skeleton.jsx';
import { DataTable } from '../components/ui/Table.jsx';

function getCategory(action = '') {
  const lower = action.toLowerCase();
  if (lower.startsWith('auth.')) return 'Authentication';
  if (lower.startsWith('project.')) return 'Project';
  if (lower.startsWith('task.')) return 'Task';
  if (lower.startsWith('user.')) return 'Role & User';
  return 'AI Intent';
}

export function ActivityHistoryPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState('table');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const fetchLogs = async () => {
    try {
      setError('');
      const res = await api.get('/audit', {
        params: {
          ...(search ? { search } : {}),
          ...(status ? { status } : {}),
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          limit: 60,
        },
      });
      setLogs(res.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [status, from, to]);

  if (loading) return <PageSkeleton cards={4} />;
  if (error) return <ErrorState message={error} onRetry={fetchLogs} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary tracking-tight">Activity History</h1>
          <p className="text-xs text-secondary mt-0.5">
            Immutable backend audit trail of intents, approvals, denials, and state changes.
          </p>
        </div>

        <div className="flex items-center p-0.5 rounded-lg surface-card border border-subtle w-fit">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              viewMode === 'table' ? 'bg-violet-600 text-white' : 'text-secondary hover:text-primary'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              viewMode === 'timeline' ? 'bg-violet-600 text-white' : 'text-secondary hover:text-primary'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Timeline
          </button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3.5 flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchLogs();
          }}
          className="relative w-full sm:flex-1 sm:min-w-[200px]"
        >
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search command, intent, or action..."
            className="w-full h-9 pl-8 pr-3 rounded-lg text-xs surface-elevated border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
          />
        </form>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-elevated border border-subtle text-primary"
        >
          <option value="">All Statuses</option>
          <option value="success">Success</option>
          <option value="pending_approval">Pending Approval</option>
          <option value="denied">Denied</option>
          <option value="failure">Failure</option>
          <option value="rejected">Rejected</option>
          <option value="needs_clarification">Needs Clarification</option>
        </select>

        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="h-9 px-2.5 rounded-lg text-xs surface-elevated border border-subtle text-primary"
          aria-label="From date"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="h-9 px-2.5 rounded-lg text-xs surface-elevated border border-subtle text-primary"
          aria-label="To date"
        />

        <Button variant="secondary" onClick={fetchLogs}>
          Filter
        </Button>
      </Card>

      {logs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No audit events found"
          description="Execute workflows or update resources to record backend audit entries."
        />
      ) : viewMode === 'table' ? (
        <DataTable>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-subtle bg-white/[0.02] text-muted">
                <th className="py-3 px-4 font-medium">User</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Command / Summary</th>
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {logs.map((log) => (
                <tr key={log._id} className="hover:bg-[var(--bg-hover)]/40 transition-colors">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-medium text-primary">{log.userId?.name || 'System'}</div>
                    <div className="text-[11px] text-muted">{log.userId?.role || ''}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-md surface-elevated border border-subtle text-[11px] text-secondary">
                      {getCategory(log.action)}
                    </span>
                  </td>
                  <td className="py-3 px-4 max-w-[280px]">
                    <div className="font-medium text-primary truncate">
                      {log.originalCommand || log.resultSummary}
                    </div>
                    {log.originalCommand && (
                      <div className="text-[11px] text-muted truncate">{log.resultSummary}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-violet-400">{log.action}</td>
                  <td className="py-3 px-4"><StatusBadge status={log.status} /></td>
                  <td className="py-3 px-4 whitespace-nowrap tabular-nums text-muted">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="p-1.5 rounded text-muted hover:text-primary hover:bg-[var(--bg-hover)]"
                      title="Inspect audit details"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
      ) : (
        <Card className="p-5">
          <div className="relative pl-6 space-y-4">
            <div className="absolute left-2 top-2 bottom-2 w-px bg-[var(--border-subtle)]" />
            {logs.map((log) => (
              <div key={log._id} className="relative">
                <span className="absolute -left-[21px] top-2 w-2.5 h-2.5 rounded-full bg-violet-500 border-2 border-[var(--bg-secondary)]" />
                <div className="surface-elevated rounded-lg p-3.5 border border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-primary">
                        {log.userId?.name || 'System'}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded surface-card border border-subtle text-secondary">
                        {getCategory(log.action)}
                      </span>
                      <span className="font-mono text-[11px] text-violet-400">{log.action}</span>
                      <StatusBadge status={log.status} />
                    </div>
                    <p className="text-xs text-secondary break-words">{log.resultSummary || log.originalCommand}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] text-muted tabular-nums">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="p-1.5 rounded text-muted hover:text-primary"
                      title="Inspect audit details"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Detailed Audit Inspection Modal */}
      <Modal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Audit Record Inspection"
        description={selectedLog?.action}
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="surface-elevated rounded-lg p-2.5 border border-subtle">
                <div className="text-[11px] text-muted">Actor</div>
                <div className="text-primary font-medium mt-0.5">
                  {selectedLog.userId?.name} ({selectedLog.userId?.role})
                </div>
              </div>
              <div className="surface-elevated rounded-lg p-2.5 border border-subtle">
                <div className="text-[11px] text-muted">Category</div>
                <div className="text-primary font-medium mt-0.5">{getCategory(selectedLog.action)}</div>
              </div>
            </div>
            <div>
              <span className="text-muted">Detected Intent:</span>{' '}
              <span className="font-mono text-violet-400">{selectedLog.detectedIntent || 'N/A'}</span>
            </div>
            <div>
              <span className="text-muted">Summary:</span>{' '}
              <span className="text-primary">{selectedLog.resultSummary}</span>
            </div>
            <div>
              <span className="text-muted">Timestamp:</span>{' '}
              <span className="text-secondary">{new Date(selectedLog.timestamp).toLocaleString()}</span>
            </div>
            <div>
              <div className="text-[11px] text-muted mb-1">Result Payload</div>
              <pre className="p-3 rounded-lg surface-elevated border border-subtle text-[11px] font-mono text-secondary overflow-x-auto max-h-56">
                {JSON.stringify(selectedLog.result || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
