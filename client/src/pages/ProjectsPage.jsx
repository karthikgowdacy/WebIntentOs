import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  Edit3,
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  Users,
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

export function ProjectsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();

  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [viewMode, setViewMode] = useState('grid');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    priority: 'medium',
    status: 'active',
    startDate: new Date().toISOString().slice(0, 10),
    deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    members: [],
  });

  const canCreate = user?.role === 'Admin' || user?.role === 'Manager';
  const canDelete = user?.role === 'Admin';

  const fetchAll = async () => {
    try {
      setError('');
      const [projRes, usersRes] = await Promise.all([
        api.get('/projects', {
          params: {
            ...(search ? { search } : {}),
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(priorityFilter ? { priority: priorityFilter } : {}),
          },
        }),
        api.get('/users'),
      ]);
      setProjects(projRes.data.data || []);
      setUsers(usersRes.data.data || []);

      if (id) {
        const detailRes = await api.get(`/projects/${id}`);
        setSelectedProject(detailRes.data.data);
      } else {
        setSelectedProject(null);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [id, statusFilter, priorityFilter]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      priority: 'medium',
      status: 'active',
      startDate: new Date().toISOString().slice(0, 10),
      deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      members: user?._id ? [user._id] : [],
    });
    setModalOpen(true);
  };

  const openEditModal = (proj) => {
    setEditing(proj);
    setForm({
      name: proj.name,
      description: proj.description || '',
      priority: proj.priority,
      status: proj.status,
      startDate: proj.startDate ? new Date(proj.startDate).toISOString().slice(0, 10) : '',
      deadline: proj.deadline ? new Date(proj.deadline).toISOString().slice(0, 10) : '',
      members: (proj.members || []).map((m) => m._id || m),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/projects/${editing._id}`, form);
        toast(`Updated project "${form.name}".`, { type: 'success' });
      } else {
        await api.post('/projects', form);
        toast(`Created project "${form.name}".`, { type: 'success' });
      }
      setModalOpen(false);
      fetchAll();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/projects/${deleteTarget._id}`);
      toast(`Deleted project "${deleteTarget.name}".`, { type: 'success' });
      setDeleteTarget(null);
      if (id === deleteTarget._id) navigate('/projects');
      else fetchAll();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const toggleMember = (memberId) => {
    setForm((prev) => ({
      ...prev,
      members: prev.members.includes(memberId)
        ? prev.members.filter((m) => m !== memberId)
        : [...prev.members, memberId],
    }));
  };

  if (loading) return <PageSkeleton cards={3} />;
  if (error) return <ErrorState message={error} onRetry={fetchAll} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary tracking-tight">Projects</h1>
          <p className="text-xs text-secondary mt-0.5">
            Role-scoped enterprise initiatives with live task progress synchronization.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 rounded-lg surface-card border border-subtle">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                viewMode === 'grid' ? 'bg-violet-600 text-white' : 'text-secondary hover:text-primary'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Grid
            </button>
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
          </div>

          {canCreate && (
            <Button onClick={openCreateModal}>
              <Plus className="w-3.5 h-3.5" />
              New Project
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
            placeholder="Search projects by name or description..."
            className="w-full h-9 pl-8 pr-3 rounded-lg text-xs surface-elevated border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-elevated border border-subtle text-primary"
        >
          <option value="">All Statuses</option>
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-elevated border border-subtle text-primary"
        >
          <option value="">All Priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <Button variant="secondary" onClick={fetchAll}>
          Apply
        </Button>
      </Card>

      {/* Project Detail View */}
      {selectedProject && (
        <Card className="p-5 border-violet-500/35 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h2 className="text-base font-semibold text-primary">{selectedProject.name}</h2>
                <StatusBadge status={selectedProject.status} />
                <PriorityBadge priority={selectedProject.priority} />
              </div>
              <p className="text-xs text-secondary max-w-2xl">{selectedProject.description}</p>
            </div>
            <Link
              to="/projects"
              className="text-xs text-secondary hover:text-primary px-2.5 py-1 rounded-md surface-elevated border border-subtle"
            >
              Close Detail
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="surface-elevated rounded-lg p-3 border border-subtle">
              <div className="text-muted">Owner</div>
              <div className="font-medium text-primary mt-0.5">{selectedProject.ownerId?.name}</div>
            </div>
            <div className="surface-elevated rounded-lg p-3 border border-subtle">
              <div className="text-muted">Deadline</div>
              <div className="font-medium text-primary mt-0.5 tabular-nums">
                {new Date(selectedProject.deadline).toLocaleDateString()}
              </div>
            </div>
            <div className="surface-elevated rounded-lg p-3 border border-subtle">
              <div className="text-muted">Team Members</div>
              <div className="font-medium text-primary mt-0.5">
                {(selectedProject.members || []).map((m) => m.name).join(', ')}
              </div>
            </div>
          </div>

          {selectedProject.tasks?.length > 0 && (
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-subtle text-muted">
                    <th className="pb-2 font-medium">Task</th>
                    <th className="pb-2 font-medium">Assignee</th>
                    <th className="pb-2 font-medium">Priority</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 font-medium">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {selectedProject.tasks.map((t) => (
                    <tr key={t._id}>
                      <td className="py-2 font-medium text-primary">
                        <span className="font-mono text-muted mr-1.5">#{t.taskNumber}</span>
                        {t.title}
                      </td>
                      <td className="py-2 text-secondary">{t.assignedTo?.name || 'Unassigned'}</td>
                      <td className="py-2"><PriorityBadge priority={t.priority} /></td>
                      <td className="py-2"><StatusBadge status={t.status} /></td>
                      <td className="py-2 tabular-nums text-secondary">
                        {new Date(t.dueDate).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Projects Grid or Table */}
      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No matching projects"
          description="Adjust your filters or create a new project to begin tracking deliverables."
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((proj) => (
            <Card
              key={proj._id}
              hover
              className="p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    to={`/projects/${proj._id}`}
                    className="text-sm font-semibold text-primary hover:text-violet-400 transition-colors"
                  >
                    {proj.name}
                  </Link>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <PriorityBadge priority={proj.priority} />
                    <StatusBadge status={proj.status} />
                  </div>
                </div>
                <p className="text-xs text-secondary line-clamp-2 leading-relaxed">
                  {proj.description || 'No description provided.'}
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted">Completion</span>
                    <span className="font-medium text-primary tabular-nums">{proj.progress}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-600 to-indigo-500"
                      style={{ width: `${proj.progress}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted pt-2 border-t border-subtle">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {proj.members?.length || 0} members
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(proj.deadline).toLocaleDateString()}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Link
                    to={`/projects/${proj._id}`}
                    className="text-xs text-violet-400 hover:text-violet-300 font-medium"
                  >
                    View details ({proj.taskStats?.totalTasks || 0} tasks)
                  </Link>
                  <div className="flex items-center gap-1">
                    {canCreate && (
                      <button
                        type="button"
                        onClick={() => openEditModal(proj)}
                        className="p-1.5 rounded-md text-muted hover:text-primary hover:bg-[var(--bg-hover)]"
                        title="Edit project"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(proj)}
                        className="p-1.5 rounded-md text-muted hover:text-rose-400 hover:bg-rose-500/10"
                        title="Delete project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <DataTable>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-subtle bg-white/[0.02] text-muted">
                <th className="py-3 px-4 font-medium">Project</th>
                <th className="py-3 px-4 font-medium">Owner</th>
                <th className="py-3 px-4 font-medium">Priority</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Progress</th>
                <th className="py-3 px-4 font-medium">Deadline</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {projects.map((proj) => (
                <tr key={proj._id} className="hover:bg-[var(--bg-hover)]/40">
                  <td className="py-3 px-4">
                    <Link
                      to={`/projects/${proj._id}`}
                      className="font-medium text-primary hover:text-violet-400"
                    >
                      {proj.name}
                    </Link>
                  </td>
                  <td className="py-3 px-4 text-secondary">{proj.ownerId?.name || '—'}</td>
                  <td className="py-3 px-4"><PriorityBadge priority={proj.priority} /></td>
                  <td className="py-3 px-4"><StatusBadge status={proj.status} /></td>
                  <td className="py-3 px-4 tabular-nums text-primary">{proj.progress}%</td>
                  <td className="py-3 px-4 tabular-nums text-secondary">
                    {new Date(proj.deadline).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {canCreate && (
                      <button
                        type="button"
                        onClick={() => openEditModal(proj)}
                        className="p-1.5 rounded text-muted hover:text-primary"
                        title="Edit project"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(proj)}
                        className="p-1.5 rounded text-muted hover:text-rose-400"
                        title="Delete project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create New Project'}
        description="Configure timeline, ownership, and team membership."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Project Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-md text-xs surface-elevated border border-subtle text-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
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
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              >
                <option value="planning">Planning</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Start Date</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary mb-1">Deadline</label>
              <input
                type="date"
                required
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary mb-1.5">Team Members</label>
            <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2.5 rounded-md surface-elevated border border-subtle">
              {users.map((u) => (
                <label key={u._id} className="flex items-center gap-2 text-xs text-primary cursor-pointer py-0.5">
                  <input
                    type="checkbox"
                    checked={form.members.includes(u._id)}
                    onChange={() => toggleMember(u._id)}
                    className="accent-violet-600"
                  />
                  <span className="truncate">{u.name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        destructive
        loading={deleting}
        title={`Delete ${deleteTarget?.name}?`}
        description="This permanently deletes the project and all associated tasks from MongoDB. This action is audited and cannot be undone."
        confirmLabel="Delete Project"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
