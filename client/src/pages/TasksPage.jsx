import { useEffect, useState } from 'react';
import {
  CheckSquare,
  Edit3,
  Kanban,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PriorityBadge, StatusBadge } from '../components/ui/Badges.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { EmptyState, ErrorState } from '../components/ui/EmptyState.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { PageSkeleton } from '../components/ui/Skeleton.jsx';
import { DataTable } from '../components/ui/Table.jsx';

const TASK_STATUS_LIST = ['Todo', 'In Progress', 'Completed', 'Blocked'];

export function TasksPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('dueDate_asc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    projectId: '',
    assignedTo: '',
    priority: 'medium',
    status: 'Todo',
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  const canManageTasks = user?.role === 'Admin' || user?.role === 'Manager';

  const fetchAll = async () => {
    try {
      setError('');
      const [tasksRes, projRes, usersRes] = await Promise.all([
        api.get('/tasks', {
          params: {
            ...(search ? { search } : {}),
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(priorityFilter ? { priority: priorityFilter } : {}),
            sort: sortOrder,
            limit: 100,
          },
        }),
        api.get('/projects'),
        api.get('/users'),
      ]);
      setTasks(tasksRes.data.data || []);
      setProjects(projRes.data.data || []);
      setUsers(usersRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [statusFilter, priorityFilter, sortOrder]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      projectId: projects[0]?._id || '',
      assignedTo: '',
      priority: 'medium',
      status: 'Todo',
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    });
    setModalOpen(true);
  };

  const openEditModal = (task) => {
    setEditing(task);
    setForm({
      title: task.title,
      description: task.description || '',
      projectId: task.projectId?._id || task.projectId || '',
      assignedTo: task.assignedTo?._id || task.assignedTo || '',
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().slice(0, 10) : '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form, assignedTo: form.assignedTo || null };
      if (editing) {
        await api.put(`/tasks/${editing._id}`, payload);
        toast(`Updated Task #${editing.taskNumber}.`, { type: 'success' });
      } else {
        await api.post('/tasks', payload);
        toast(`Created task "${form.title}".`, { type: 'success' });
      }
      setModalOpen(false);
      fetchAll();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (task, nextStatus) => {
    try {
      await api.put(`/tasks/${task._id}`, { status: nextStatus });
      toast(`Task #${task.taskNumber} marked as ${nextStatus}.`, { type: 'success' });
      fetchAll();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/tasks/${deleteTarget._id}`);
      toast(`Deleted Task #${deleteTarget.taskNumber}.`, { type: 'success' });
      setDeleteTarget(null);
      fetchAll();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageSkeleton cards={4} />;
  if (error) return <ErrorState message={error} onRetry={fetchAll} />;

  const now = new Date();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary tracking-tight">Task Management</h1>
          <p className="text-xs text-secondary mt-0.5">
            Track deliverables, assign owners, and manage task execution across projects.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 rounded-lg surface-card border border-subtle">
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
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                viewMode === 'kanban' ? 'bg-violet-600 text-white' : 'text-secondary hover:text-primary'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              Kanban
            </button>
          </div>

          {canManageTasks && (
            <Button onClick={openCreateModal}>
              <Plus className="w-3.5 h-3.5" />
              New Task
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3.5 flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchAll();
          }}
          className="relative flex-1 min-w-[200px]"
        >
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by #number, title, or description..."
            className="w-full h-9 pl-8 pr-3 rounded-lg text-xs surface-elevated border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-elevated border border-subtle text-primary"
        >
          <option value="">All Statuses</option>
          {TASK_STATUS_LIST.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-elevated border border-subtle text-primary"
        >
          <option value="">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-elevated border border-subtle text-primary"
        >
          <option value="dueDate_asc">Deadline: Soonest first</option>
          <option value="dueDate_desc">Deadline: Latest first</option>
          <option value="created_desc">Recently created</option>
        </select>

        <Button variant="secondary" onClick={fetchAll}>
          Search
        </Button>
      </Card>

      {tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks match your filters"
          description="Try clearing search filters or create a new task."
        />
      ) : viewMode === 'table' ? (
        <DataTable>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-subtle bg-white/[0.02] text-muted">
                <th className="py-3 px-4 font-medium">ID</th>
                <th className="py-3 px-4 font-medium">Task Title</th>
                <th className="py-3 px-4 font-medium">Project</th>
                <th className="py-3 px-4 font-medium">Assignee</th>
                <th className="py-3 px-4 font-medium">Priority</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Due Date</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {tasks.map((task) => {
                const isOverdue = task.status !== 'Completed' && new Date(task.dueDate) < now;
                const canUpdateThisStatus =
                  canManageTasks || task.assignedTo?._id === user?._id;
                return (
                  <tr key={task._id} className="hover:bg-[var(--bg-hover)]/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-muted">#{task.taskNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-primary max-w-[260px] truncate">{task.title}</div>
                      {task.description && (
                        <div className="text-[11px] text-muted max-w-[260px] truncate">{task.description}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-secondary whitespace-nowrap">
                      {task.projectId?.name || '—'}
                    </td>
                    <td className="py-3 px-4 text-secondary whitespace-nowrap">
                      {task.assignedTo?.name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4"><PriorityBadge priority={task.priority} /></td>
                    <td className="py-3 px-4">
                      {canUpdateThisStatus ? (
                        <select
                          value={task.status}
                          onChange={(e) => handleQuickStatus(task, e.target.value)}
                          className="px-2 py-1 rounded text-[11px] surface-elevated border border-subtle text-primary"
                        >
                          {TASK_STATUS_LIST.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        <StatusBadge status={task.status} />
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                      <span className={isOverdue ? 'text-rose-400 font-medium' : 'text-secondary'}>
                        {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {canManageTasks && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(task)}
                            className="p-1.5 rounded text-muted hover:text-primary hover:bg-[var(--bg-hover)]"
                            title="Edit task"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(task)}
                            className="p-1.5 rounded text-muted hover:text-rose-400 hover:bg-rose-500/10"
                            title="Delete task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DataTable>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {TASK_STATUS_LIST.map((colStatus) => {
            const colTasks = tasks.filter((t) => t.status === colStatus);
            return (
              <Card key={colStatus} className="p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-subtle">
                  <StatusBadge status={colStatus} />
                  <span className="text-xs text-muted tabular-nums">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <p className="text-[11px] text-muted text-center py-4">No tasks</p>
                  ) : (
                    colTasks.map((t) => (
                      <div
                        key={t._id}
                        className="surface-elevated rounded-lg p-3 border border-subtle hover:border-strong transition-colors space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-muted">#{t.taskNumber}</span>
                          <PriorityBadge priority={t.priority} />
                        </div>
                        <div className="text-xs font-medium text-primary">{t.title}</div>
                        <div className="text-[11px] text-secondary truncate">
                          {t.projectId?.name || 'Unassigned'}
                        </div>
                        <div className="text-[11px] text-muted flex items-center justify-between pt-1 border-t border-subtle">
                          <span>{t.assignedTo?.name || 'Unassigned'}</span>
                          <span className="tabular-nums">{new Date(t.dueDate).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create/Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Task #${editing.taskNumber}` : 'Create New Task'}
        description="Assign owner, priority, project, and target deadline."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-md text-xs surface-elevated border border-subtle text-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Project</label>
              <select
                required
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              >
                <option value="">Select project</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Assign Employee</label>
              <select
                value={form.assignedTo}
                onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>{u.name} ({u.role})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              >
                {TASK_STATUS_LIST.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Due Date</label>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        destructive
        loading={deleting}
        title={`Delete Task #${deleteTarget?.taskNumber}?`}
        description={`Are you sure you want to delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete Task"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
