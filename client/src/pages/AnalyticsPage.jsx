import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getErrorMessage } from '../services/api.js';
import { ErrorState } from '../components/ui/EmptyState.jsx';
import { StatusBadge } from '../components/ui/Badges.jsx';
import { Card, CardDescription, CardHeader, CardTitle } from '../components/ui/Card.jsx';
import { DashboardSkeleton } from '../components/ui/Skeleton.jsx';

const STATUS_COLORS = {
  Completed: '#10b981',
  'In Progress': '#3b82f6',
  Todo: '#64748b',
  Blocked: '#ef4444',
};

const TOOLTIP_STYLE = {
  backgroundColor: '#0d1017',
  borderColor: 'rgba(255,255,255,0.12)',
  borderRadius: 8,
  fontSize: 12,
  color: '#f4f6fb',
};

export function AnalyticsPage() {
  const [days, setDays] = useState('all');
  const [overview, setOverview] = useState(null);
  const [workload, setWorkload] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAnalytics = async () => {
    try {
      setError('');
      setLoading(true);
      const [ovRes, wlRes, prRes] = await Promise.all([
        api.get('/analytics/overview', { params: { days } }),
        api.get('/analytics/workload'),
        api.get('/analytics/projects'),
      ]);
      setOverview(ovRes.data.data);
      setWorkload(wlRes.data.data || []);
      setProjects(prRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [days]);

  if (loading) return <DashboardSkeleton />;
  if (error) return <ErrorState message={error} onRetry={fetchAnalytics} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary tracking-tight">Analytics</h1>
          <p className="text-xs text-secondary mt-0.5">
            Live task completion trends, project progress, overdue exposure, and workload metrics.
          </p>
        </div>

        <select
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-card border border-subtle text-primary w-fit"
          aria-label="Date range filter"
        >
          <option value="all">All Time</option>
          <option value="7">Last 7 Days</option>
          <option value="30">Last 30 Days</option>
          <option value="90">Last 90 Days</option>
        </select>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        {[
          { label: 'Completion Rate', value: `${overview?.completionRate ?? 0}%`, tone: 'text-emerald-400' },
          { label: 'Total Tasks', value: overview?.totalTasks ?? 0, tone: 'text-primary' },
          { label: 'Completed', value: overview?.completed ?? 0, tone: 'text-emerald-400' },
          { label: 'Overdue', value: overview?.overdue ?? 0, tone: 'text-rose-400' },
          { label: 'Blocked', value: overview?.blocked ?? 0, tone: 'text-amber-400' },
        ].map((card) => (
          <Card key={card.label} className="p-4">
            <div className="text-[11px] text-muted">{card.label}</div>
            <div className={`text-2xl font-semibold tabular-nums mt-1 ${card.tone}`}>{card.value}</div>
          </Card>
        ))}
      </div>

      {/* Task Completion Trends + Project Progress Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 p-5">
          <div className="mb-4">
            <CardTitle>Task Completion Trends (14 Days)</CardTitle>
            <CardDescription>Tasks completed vs scheduled due dates from MongoDB</CardDescription>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview?.completionTrends || []} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="compGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="dueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="completed" name="Completed" stroke="#10b981" fill="url(#compGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="due" name="Scheduled Due" stroke="#6366f1" fill="url(#dueGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5">
          <div className="mb-4">
            <CardTitle>Project Progress</CardTitle>
            <CardDescription>Completion percentage across active initiatives</CardDescription>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projects} layout="vertical" margin={{ top: 4, right: 16, left: 12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="progress" name="Progress %" fill="#7c3aed" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Workload & Status Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 p-5">
          <div className="mb-4">
            <CardTitle>Employee Task Distribution</CardTitle>
            <CardDescription>Active, completed, and overdue counts per member</CardDescription>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workload} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="shortName" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="inProgress" name="In Progress" stackId="a" fill="#3b82f6" />
                <Bar dataKey="todo" name="Todo" stackId="a" fill="#64748b" />
                <Bar dataKey="blocked" name="Blocked" stackId="a" fill="#ef4444" />
                <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5">
          <div className="mb-4">
            <CardTitle>Task Status Distribution</CardTitle>
            <CardDescription>Proportional breakdown of tracked deliverables</CardDescription>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={overview?.statusBreakdown || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {(overview?.statusBreakdown || []).map((entry) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Overdue Exposure & Project Delay Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="mb-4">
            <CardTitle>Priority vs Overdue Exposure</CardTitle>
            <CardDescription>Total tasks vs overdue tasks across priority tiers</CardDescription>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview?.priorityBreakdown || []} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" vertical={false} />
                <XAxis dataKey="priority" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="total" name="Total Tasks" fill="#7c3aed" radius={[3, 3, 0, 0]} />
                <Bar dataKey="overdue" name="Overdue" fill="#ef4444" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Project Performance & Delay Analysis</CardTitle>
              <CardDescription>Real-time completion and schedule variance</CardDescription>
            </div>
          </CardHeader>
          <div className="px-5 pb-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-subtle text-muted">
                  <th className="pb-2 font-medium">Project</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Progress</th>
                  <th className="pb-2 font-medium">Overdue</th>
                  <th className="pb-2 font-medium">Delay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {projects.map((p) => (
                  <tr key={p.projectId}>
                    <td className="py-2.5 font-medium text-primary">{p.name}</td>
                    <td className="py-2.5"><StatusBadge status={p.status} /></td>
                    <td className="py-2.5 tabular-nums text-primary">{p.progress}%</td>
                    <td className="py-2.5 tabular-nums text-rose-400">{p.overdueTasks}</td>
                    <td className="py-2.5 tabular-nums">
                      {p.delayDays > 0 ? (
                        <span className="text-rose-400 font-medium">{p.delayDays}d past</span>
                      ) : (
                        <span className="text-emerald-400">On track</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
