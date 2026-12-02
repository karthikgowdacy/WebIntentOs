import { useEffect, useState } from 'react';
import { Building2, Check, Copy, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { RoleBadge, StatusBadge } from '../components/ui/Badges.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { ErrorState } from '../components/ui/EmptyState.jsx';
import { Modal } from '../components/ui/Modal.jsx';
import { PageSkeleton } from '../components/ui/Skeleton.jsx';
import { DataTable } from '../components/ui/Table.jsx';

export function TeamPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteDept, setInviteDept] = useState('Engineering');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [generatedInvites, setGeneratedInvites] = useState([]);

  const isAdmin = user?.role === 'Admin';
  const canInvite = user?.role === 'Admin' || user?.role === 'Manager';

  const fetchUsers = async () => {
    try {
      setError('');
      const res = await api.get('/users', {
        params: {
          ...(search ? { search } : {}),
          ...(roleFilter ? { role: roleFilter } : {}),
        },
      });
      setUsers(res.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [roleFilter]);

  const handleRoleChange = async (userId, role) => {
    try {
      await api.patch(`/users/${userId}/role`, { role });
      toast('Employee role updated.', { type: 'success' });
      fetchUsers();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  const handleStatusChange = async (userId, status) => {
    try {
      await api.patch(`/users/${userId}/status`, { status });
      toast(`Employee account marked ${status}.`, { type: 'success' });
      fetchUsers();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  const inviteCode = `WIO-${inviteDept.slice(0, 3).toUpperCase()}-2026`;
  const inviteLink = `${window.location.origin}/auth?mode=register&invite=${encodeURIComponent(
    inviteCode
  )}&dept=${encodeURIComponent(inviteDept)}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setInviteCopied(true);
      setGeneratedInvites((prev) => [
        { code: inviteCode, dept: inviteDept, createdAt: new Date().toLocaleTimeString() },
        ...prev.slice(0, 4),
      ]);
      toast('Invitation onboarding link copied to clipboard.', { type: 'success' });
      setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      toast('Copy failed — select the link manually.', { type: 'warning' });
    }
  };

  if (loading) return <PageSkeleton cards={3} />;
  if (error) return <ErrorState message={error} onRetry={fetchUsers} />;

  const counts = {
    total: users.length,
    admins: users.filter((u) => u.role === 'Admin').length,
    managers: users.filter((u) => u.role === 'Manager').length,
    members: users.filter((u) => u.role === 'Member').length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-primary tracking-tight">Team & Organization</h1>
          <p className="text-xs text-secondary mt-0.5">
            Organization profile, employee directory, invitation onboarding, and role governance.
          </p>
        </div>

        {canInvite && (
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus className="w-3.5 h-3.5" />
            Invite Employee
          </Button>
        )}
      </div>

      {/* Organization Profile & Role Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-primary">WebIntentOS Org</h2>
              <p className="text-xs text-secondary">Enterprise AI Operating Environment</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
            <div className="surface-elevated rounded-lg p-2.5 border border-subtle">
              <div className="text-[11px] text-muted">Access Model</div>
              <div className="font-medium text-primary mt-0.5">Strict JWT + RBAC</div>
            </div>
            <div className="surface-elevated rounded-lg p-2.5 border border-subtle">
              <div className="text-[11px] text-muted">Your Role</div>
              <div className="mt-1"><RoleBadge role={user?.role} /></div>
            </div>
          </div>
        </Card>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {[
            { label: 'Total Employees', value: counts.total, tone: 'text-primary' },
            { label: 'Admins', value: counts.admins, tone: 'text-violet-400' },
            { label: 'Managers', value: counts.managers, tone: 'text-blue-400' },
            { label: 'Members', value: counts.members, tone: 'text-slate-300' },
          ].map((stat) => (
            <Card key={stat.label} className="p-4 flex flex-col justify-between">
              <div className="text-[11px] text-muted">{stat.label}</div>
              <div className={`text-2xl font-semibold tabular-nums mt-1 ${stat.tone}`}>{stat.value}</div>
            </Card>
          ))}
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3.5 flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchUsers();
          }}
          className="relative flex-1 min-w-[200px]"
        >
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employees by name, email, or department..."
            className="w-full h-9 pl-8 pr-3 rounded-lg text-xs surface-elevated border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
          />
        </form>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 px-3 rounded-lg text-xs surface-elevated border border-subtle text-primary"
        >
          <option value="">All Roles</option>
          <option value="Admin">Admin</option>
          <option value="Manager">Manager</option>
          <option value="Member">Member</option>
        </select>

        <Button variant="secondary" onClick={fetchUsers}>
          Filter
        </Button>
      </Card>

      {/* Employee Directory */}
      <DataTable>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-subtle bg-white/[0.02] text-muted">
              <th className="py-3 px-4 font-medium">Employee</th>
              <th className="py-3 px-4 font-medium">Title & Department</th>
              <th className="py-3 px-4 font-medium">Role</th>
              <th className="py-3 px-4 font-medium">Status</th>
              {isAdmin && <th className="py-3 px-4 font-medium text-right">Governance</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {users.map((emp) => (
              <tr key={emp._id} className="hover:bg-[var(--bg-hover)]/40">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-violet-600/20 border border-violet-500/30 text-violet-300 flex items-center justify-center text-xs font-semibold shrink-0">
                      {emp.name?.charAt(0)?.toUpperCase()}
                    </div>
                    <div>
                      <div className="font-medium text-primary">{emp.name}</div>
                      <div className="text-[11px] text-muted">{emp.email}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4">
                  <div className="text-primary">{emp.jobTitle || 'Engineer'}</div>
                  <div className="text-[11px] text-muted">{emp.department || 'Engineering'}</div>
                </td>
                <td className="py-3 px-4">
                  {isAdmin ? (
                    <select
                      value={emp.role}
                      disabled={emp._id === user?._id}
                      onChange={(e) => handleRoleChange(emp._id, e.target.value)}
                      className="h-8 px-2 rounded-md surface-elevated border border-subtle text-primary text-xs disabled:opacity-60"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Manager">Manager</option>
                      <option value="Member">Member</option>
                    </select>
                  ) : (
                    <RoleBadge role={emp.role} />
                  )}
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={emp.status === 'active' ? 'active' : 'archived'} />
                </td>
                {isAdmin && (
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      disabled={emp._id === user?._id}
                      onClick={() =>
                        handleStatusChange(emp._id, emp.status === 'active' ? 'inactive' : 'active')
                      }
                      className="text-xs text-secondary hover:text-primary disabled:opacity-40 cursor-pointer"
                    >
                      {emp.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </DataTable>

      {generatedInvites.length > 0 && (
        <Card className="p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <Users className="w-4 h-4 text-violet-400" />
            <span>Recent Onboarding Links Generated (This Session)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {generatedInvites.map((inv, idx) => (
              <div
                key={idx}
                className="px-3 py-1.5 rounded-lg surface-elevated border border-subtle text-xs flex items-center gap-2"
              >
                <span className="font-mono text-violet-400">{inv.code}</span>
                <span className="text-secondary">{inv.dept}</span>
                <span className="text-muted text-[11px]">{inv.createdAt}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Invitation Onboarding Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Employee to WebIntentOS Org"
        description="Share a pre-configured invitation link. New accounts onboard with Member permissions."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-secondary mb-1.5">Target Department</label>
            <select
              value={inviteDept}
              onChange={(e) => setInviteDept(e.target.value)}
              className="w-full h-9 px-3 rounded-md surface-elevated border border-subtle text-primary"
            >
              <option value="Engineering">Engineering</option>
              <option value="Core Platform">Core Platform</option>
              <option value="AI & Automation">AI & Automation</option>
              <option value="Security">Security</option>
              <option value="Analytics">Analytics</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-secondary mb-1.5">Onboarding Link</label>
            <div className="p-2.5 rounded-lg surface-elevated border border-subtle font-mono text-[11px] text-secondary break-all">
              {inviteLink}
            </div>
          </div>

          <div className="flex items-center gap-2 p-2.5 rounded-lg bg-violet-500/10 border border-violet-500/25 text-[11px] text-secondary">
            <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0" />
            <span>Admins can elevate a member to Manager or Admin after registration.</span>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Close
            </Button>
            <Button onClick={handleCopyInvite}>
              {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {inviteCopied ? 'Copied' : 'Copy Invite Link'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
