import { useEffect, useState } from 'react';
import { Cpu, Moon, ShieldCheck, Sun, Users } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { RoleBadge, StatusBadge } from '../components/ui/Badges.jsx';

export function SettingsPage() {
  const { user, resetDemo } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [health, setHealth] = useState(null);
  const [users, setUsers] = useState([]);

  const fetchSettingsData = async () => {
    try {
      const [hRes, uRes] = await Promise.all([api.get('/health'), api.get('/users')]);
      setHealth(hRes.data.data);
      setUsers(uRes.data.data || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchSettingsData();
  }, []);

  const handleRoleChange = async (userId, role) => {
    try {
      await api.patch(`/users/${userId}/role`, { role });
      toast('User role updated.', { type: 'success' });
      fetchSettingsData();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  const handleResetDemo = async () => {
    if (!window.confirm('Reset only the dedicated evaluator demo workspace?')) return;
    try {
      await resetDemo();
      toast('Evaluator demo workspace reset successfully.', { type: 'success' });
      fetchSettingsData();
    } catch (err) {
      toast(getErrorMessage(err), { type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-primary tracking-tight">Settings</h1>
        <p className="text-xs text-secondary mt-0.5">
          Workspace appearance, session identity, system health, and role administration.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Account & Theme */}
        <div className="surface-card rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <ShieldCheck className="w-4 h-4 text-violet-400" />
            <span>Profile & Appearance</span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-2 border-b border-subtle">
              <span className="text-muted">Full Name</span>
              <span className="text-primary font-medium">{user?.name}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-subtle">
              <span className="text-muted">Email</span>
              <span className="text-primary">{user?.email}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-subtle">
              <span className="text-muted">Role</span>
              <RoleBadge role={user?.role} />
            </div>
            <div className="flex justify-between items-center pt-2">
              <div>
                <div className="text-primary font-medium">Interface Theme</div>
                <div className="text-[11px] text-muted">Dark midnight is default; light theme supported</div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md surface-elevated border border-subtle text-xs font-medium text-primary"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>{theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Backend & AI Diagnostics */}
        <div className="surface-card rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Cpu className="w-4 h-4 text-violet-400" />
            <span>AI & Database Health</span>
          </div>
          {health ? (
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-2 border-b border-subtle">
                <span className="text-muted">API Service</span>
                <StatusBadge status={health.status === 'healthy' ? 'success' : 'failed'} />
              </div>
              <div className="flex justify-between py-2 border-b border-subtle">
                <span className="text-muted">MongoDB Connection</span>
                <span className="text-primary font-medium capitalize">{health.database}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-subtle">
                <span className="text-muted">Gemini API Key Configured</span>
                <span className={health.geminiConfigured ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                  {health.geminiConfigured ? 'Configured (Server-side)' : 'Not Set'}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted">Gemini Model</span>
                <span className="font-mono text-primary">{health.geminiModel}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">Checking backend diagnostics...</p>
          )}
        </div>
      </div>

      {/* Admin User Role Management */}
      {user?.role === 'Admin' && (
        <div className="surface-card rounded-lg p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Users className="w-4 h-4 text-violet-400" />
            <span>Workspace Role Administration (Admin Only)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-subtle text-muted">
                  <th className="pb-2 font-medium">Name</th>
                  <th className="pb-2 font-medium">Email</th>
                  <th className="pb-2 font-medium">Department</th>
                  <th className="pb-2 font-medium">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {users.map((u) => (
                  <tr key={u._id}>
                    <td className="py-2.5 font-medium text-primary">{u.name}</td>
                    <td className="py-2.5 text-secondary">{u.email}</td>
                    <td className="py-2.5 text-muted">{u.department}</td>
                    <td className="py-2.5">
                      <select
                        value={u.role}
                        disabled={u._id === user._id}
                        onChange={(e) => handleRoleChange(u._id, e.target.value)}
                        className="px-2 py-1 rounded surface-elevated border border-subtle text-primary text-xs disabled:opacity-60"
                      >
                        <option value="Manager">Manager</option>
                        <option value="Member">Member</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Demo Reset Control - Admins Only */}
      {user?.isDemo && user?.role === 'Admin' && (
        <div className="surface-card rounded-lg p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-primary">Evaluator Demo Reset</div>
            <p className="text-[11px] text-secondary mt-1">
              Recreate demo accounts, projects, tasks, approvals, and audit logs. Production data is excluded.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDemo}
            className="shrink-0 px-3 py-2 rounded-md border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-rose-300"
          >
            Reset Demo
          </button>
        </div>
      )}
    </div>
  );
}
