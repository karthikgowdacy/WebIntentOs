import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  GitBranch,
  Layers,
  Plus,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { DashboardSkeleton } from '../components/ui/Skeleton.jsx';
import { ErrorState } from '../components/ui/EmptyState.jsx';
import { PriorityBadge, StatusBadge } from '../components/ui/Badges.jsx';
import { Card, CardDescription, CardHeader, CardTitle } from '../components/ui/Card.jsx';

const PIE_COLORS = {
  Todo: '#64748b',
  'In Progress': '#3b82f6',
  Completed: '#10b981',
  Blocked: '#ef4444',
};

const TOOLTIP_STYLE = {
  backgroundColor: '#0d1017',
  borderColor: 'rgba(255,255,255,0.12)',
  borderRadius: 8,
  fontSize: 12,
  color: '#f4f6fb',
};

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quickIntent, setQuickIntent] = useState('');

  const fetchDashboard = async () => {
    try {
      setError('');
      const res = await api.get('/dashboard');
      setData(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => fetchDashboard();
    socket.on('workspace:updated', refresh);
    socket.on('workflow:updated', refresh);
    socket.on('approval:updated', refresh);
    return () => {
      socket.off('workspace:updated', refresh);
      socket.off('workflow:updated', refresh);
      socket.off('approval:updated', refresh);
    };
  }, [socket]);

  const handleQuickLaunch = (e) => {
    e.preventDefault();
    if (!quickIntent.trim()) {
      navigate('/command');
      return;
    }
    navigate('/command', { state: { initialCommand: quickIntent.trim() } });
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <ErrorState message={error} onRetry={fetchDashboard} />;

  const stats = data?.stats || {};
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const completionPct =
    stats.totalTasks > 0 ? Math.round((stats.completedTasks / stats.totalTasks) * 100) : 0;

  const statCards = [
    {
      label: 'Total Projects',
      value: stats.totalProjects ?? 0,
      sub: 'Scoped to your role',
      icon: FolderKanban,
      tone: 'text-indigo-400',
      to: '/projects',
    },
    {
      label: 'Active Projects',
      value: stats.activeProjects ?? 0,
      sub: 'Currently in delivery',
      icon: Layers,
      tone: 'text-blue-400',
      to: '/projects',
    },
    {
      label: 'Total Tasks',
      value: stats.totalTasks ?? 0,
      sub: 'Tracked deliverables',
      icon: CheckCircle2,
      tone: 'text-slate-300',
      to: '/tasks',
    },
    {
      label: 'Completed Tasks',
      value: stats.completedTasks ?? 0,
      sub: `${completionPct}% completion rate`,
      icon: CheckCircle2,
      tone: 'text-emerald-400',
      to: '/tasks',
    },
    {
      label: 'Overdue Tasks',
      value: stats.overdueTasks ?? 0,
      sub: 'Past scheduled deadline',
      icon: AlertCircle,
      tone: 'text-rose-400',
      to: '/tasks',
    },
    {
      label: 'Pending Approvals',
      value: stats.pendingApprovals ?? 0,
      sub: 'Awaiting human sign-off',
      icon: ShieldAlert,
      tone: 'text-amber-400',
      to: '/approvals',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-2 border-b border-subtle">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md surface-elevated border border-subtle text-secondary font-medium">
              <Building2 className="w-3 h-3 text-violet-400" />
              WebIntentOS Org
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {formattedDate}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-primary">
            {getGreeting()}, {user?.name}
          </h1>
          <p className="text-xs sm:text-sm text-secondary">
            Live workspace telemetry and execution pipelines from MongoDB.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <form onSubmit={handleQuickLaunch} className="flex items-center gap-2 sm:w-80">
            <div className="relative flex-1">
              <Terminal className="w-3.5 h-3.5 text-violet-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickIntent}
                onChange={(e) => setQuickIntent(e.target.value)}
                placeholder="Express an intent..."
                className="w-full h-9 pl-8 pr-3 rounded-lg text-xs surface-card border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors shrink-0 cursor-pointer"
            >
              <span>Intend</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="flex items-center gap-2">
            <Link
              to="/projects"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium surface-card hover:border-strong text-secondary hover:text-primary transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Projects
            </Link>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium surface-card hover:border-strong text-secondary hover:text-primary transition-colors"
            >
              Tasks
            </Link>
          </div>
        </div>
      </div>

      {/* 6 KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="surface-card rounded-xl p-4 hover:border-strong transition-all duration-150 flex flex-col justify-between gap-2.5 group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-secondary group-hover:text-primary transition-colors">
                  {card.label}
                </span>
                <Icon className={`w-3.5 h-3.5 ${card.tone}`} />
              </div>
              <div>
                <div className="text-2xl font-semibold tracking-tight text-primary tabular-nums">
                  {card.value}
                </div>
                <div className="text-[11px] text-muted mt-0.5 truncate">{card.sub}</div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Primary Charts: Team Workload + Task Status + Activity Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <CardTitle>Team Workload</CardTitle>
              <CardDescription>Active, completed & overdue tasks by member</CardDescription>
            </div>
            <Link to="/analytics" className="text-xs text-violet-400 hover:text-violet-300">
              Analytics →
            </Link>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.teamWorkload || []} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="active" name="Active" fill="#7c3aed" radius={[3, 3, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[3, 3, 0, 0]} />
                <Bar dataKey="overdue" name="Overdue" fill="#ef4444" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-4 p-5">
          <div className="mb-4">
            <CardTitle>Activity Trends (7 Days)</CardTitle>
            <CardDescription>Audit operations & AI workflow runs</CardDescription>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.activityTrends || []} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
                <defs>
                  <linearGradient id="actionsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="wfGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area type="monotone" dataKey="actions" name="Audit Events" stroke="#7c3aed" fill="url(#actionsGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="workflows" name="Workflows" stroke="#3b82f6" fill="url(#wfGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-3 p-5 flex flex-col">
          <div className="mb-2">
            <CardTitle>Task Status</CardTitle>
            <CardDescription>Current deliverable distribution</CardDescription>
          </div>
          <div className="h-44 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.taskStatusDistribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={68}
                  paddingAngle={3}
                >
                  {(data?.taskStatusDistribution || []).map((entry) => (
                    <Cell key={entry.name} fill={PIE_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-subtle">
            {(data?.taskStatusDistribution || []).map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-secondary">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[item.name] || '#64748b' }}
                  />
                  {item.name}
                </span>
                <span className="font-medium text-primary tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Project Progress + Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Recent Projects & Progress</CardTitle>
              <CardDescription>Calculated live from MongoDB task completions</CardDescription>
            </div>
            <Link to="/projects" className="text-xs text-violet-400 hover:text-violet-300 shrink-0">
              All projects
            </Link>
          </CardHeader>
          <div className="px-5 pb-5 space-y-4">
            {(data?.projectProgress || []).map((proj) => (
              <div key={proj.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <Link
                    to={`/projects/${proj.id}`}
                    className="font-medium text-primary hover:text-violet-400 truncate transition-colors"
                  >
                    {proj.name}
                  </Link>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={proj.status} />
                    <span className="text-primary tabular-nums font-medium">{proj.progress}%</span>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-600 to-indigo-500 transition-all duration-300"
                    style={{ width: `${proj.progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>
                    {proj.completedTasks}/{proj.totalTasks} tasks completed
                  </span>
                  <span>Due {new Date(proj.deadline).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Upcoming & Overdue Deadlines</CardTitle>
              <CardDescription>Prioritized open deliverables requiring attention</CardDescription>
            </div>
            <Link to="/tasks" className="text-xs text-violet-400 hover:text-violet-300 shrink-0">
              Manage tasks
            </Link>
          </CardHeader>
          <div className="px-5 pb-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-subtle text-muted">
                  <th className="pb-2.5 font-medium">Task</th>
                  <th className="pb-2.5 font-medium">Assignee</th>
                  <th className="pb-2.5 font-medium">Priority</th>
                  <th className="pb-2.5 font-medium">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {(data?.upcomingDeadlines || []).slice(0, 6).map((task) => (
                  <tr key={task._id} className="hover:bg-[var(--bg-hover)]/40 transition-colors">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-primary flex items-center gap-1.5">
                        <span className="font-mono text-[11px] text-muted">#{task.taskNumber}</span>
                        <span className="truncate max-w-[240px]">{task.title}</span>
                      </div>
                      <div className="text-[11px] text-muted">{task.project}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-secondary whitespace-nowrap">{task.assignee}</td>
                    <td className="py-2.5 pr-3">
                      <PriorityBadge priority={task.priority} />
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 tabular-nums ${
                          task.isOverdue ? 'text-rose-400 font-medium' : 'text-secondary'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Pending Approvals + Recent Workflows + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Pending Approvals</CardTitle>
              <CardDescription>Human governance queue</CardDescription>
            </div>
            <Link to="/approvals" className="text-xs text-violet-400 hover:text-violet-300">
              Review
            </Link>
          </CardHeader>
          <div className="px-5 pb-5 space-y-2.5">
            {(data?.pendingApprovalsList || []).length === 0 ? (
              <p className="text-xs text-muted py-4 text-center">All approvals cleared.</p>
            ) : (
              (data?.pendingApprovalsList || []).map((app) => (
                <Link
                  key={app._id}
                  to="/approvals"
                  className="block p-3 rounded-lg surface-elevated border border-subtle hover:border-strong transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-mono text-violet-400">{app.tool}()</span>
                    <StatusBadge status={app.status} />
                  </div>
                  <div className="text-xs font-medium text-primary line-clamp-1">
                    {app.proposedAction}
                  </div>
                  <div className="text-[11px] text-muted mt-0.5">
                    By {app.requestedBy?.name || 'User'}
                  </div>
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Workflows</CardTitle>
              <CardDescription>Latest AI execution runs</CardDescription>
            </div>
            <Link to="/workflows" className="text-xs text-violet-400 hover:text-violet-300">
              View all
            </Link>
          </CardHeader>
          <div className="px-5 pb-5 space-y-2.5">
            {(data?.recentWorkflows || []).length === 0 ? (
              <p className="text-xs text-muted py-4 text-center">No workflows executed yet.</p>
            ) : (
              (data?.recentWorkflows || []).slice(0, 4).map((wf) => (
                <Link
                  key={wf._id}
                  to={`/workflows/${wf._id}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg surface-elevated border border-subtle hover:border-strong transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GitBranch className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-primary truncate">
                        {wf.originalCommand}
                      </div>
                      <div className="text-[11px] text-muted truncate">
                        {wf.interpretedIntent?.intent || 'workflow'}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={wf.status} />
                </Link>
              ))
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest audit events</CardDescription>
            </div>
            <Link to="/activity" className="text-xs text-violet-400 hover:text-violet-300">
              Audit log
            </Link>
          </CardHeader>
          <div className="px-5 pb-5 space-y-2.5">
            {(data?.recentActivities || []).slice(0, 4).map((act) => (
              <div
                key={act._id}
                className="flex items-start justify-between gap-3 p-3 rounded-lg surface-elevated border border-subtle"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-primary truncate">
                    {act.resultSummary || act.action}
                  </div>
                  <div className="text-[11px] text-muted mt-0.5 truncate">
                    {act.userId?.name || 'System'} · {new Date(act.timestamp).toLocaleTimeString()}
                  </div>
                </div>
                <StatusBadge status={act.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
