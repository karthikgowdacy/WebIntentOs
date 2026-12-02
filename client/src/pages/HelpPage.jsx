import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Cpu, HelpCircle, Keyboard, ShieldCheck, Terminal } from 'lucide-react';
import { api } from '../services/api.js';
import { Card } from '../components/ui/Card.jsx';
import { StatusBadge } from '../components/ui/Badges.jsx';

export function HelpPage() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api
      .get('/health')
      .then((res) => setHealth(res.data.data))
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-primary tracking-tight">Help & Documentation</h1>
        <p className="text-xs text-secondary mt-0.5">
          Keyboard shortcuts, RBAC governance matrix, and live backend execution diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Keyboard className="w-4 h-4 text-violet-400" />
            <span>Keyboard Shortcuts</span>
          </div>
          <div className="space-y-2.5 text-xs">
            {[
              { keys: 'Ctrl + K / Cmd + K', desc: 'Open AI Command Center from anywhere' },
              { keys: 'Ctrl + Enter', desc: 'Interpret & plan natural-language objective' },
              { keys: 'Escape', desc: 'Close active dialogs and inspection modals' },
            ].map((item) => (
              <div
                key={item.keys}
                className="flex items-center justify-between py-2 border-b border-subtle last:border-0"
              >
                <span className="text-secondary">{item.desc}</span>
                <kbd className="px-2 py-1 rounded surface-elevated border border-subtle font-mono text-[11px] text-primary">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Cpu className="w-4 h-4 text-violet-400" />
            <span>Live System Diagnostics</span>
          </div>
          {health ? (
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-subtle">
                <span className="text-muted">API Status</span>
                <StatusBadge status={health.status === 'healthy' ? 'success' : 'failed'} />
              </div>
              <div className="flex justify-between py-1.5 border-b border-subtle">
                <span className="text-muted">MongoDB</span>
                <span className="text-primary font-medium capitalize">{health.database}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-subtle">
                <span className="text-muted">Gemini Configuration</span>
                <span className={health.geminiConfigured ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                  {health.geminiConfigured ? `Active (${health.geminiModel})` : 'Not Configured'}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">Loading diagnostics...</p>
          )}
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <ShieldCheck className="w-4 h-4 text-violet-400" />
          <span>Role-Based Permission Matrix</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-subtle text-muted">
                <th className="pb-2.5 font-medium">Capability</th>
                <th className="pb-2.5 font-medium">Admin</th>
                <th className="pb-2.5 font-medium">Manager</th>
                <th className="pb-2.5 font-medium">Member</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-secondary">
              {[
                { cap: 'Execute read-only AI intents & reports', admin: 'All scope', mgr: 'Assigned projects', mem: 'Assigned tasks' },
                { cap: 'Create projects & assign tasks', admin: 'Yes', mgr: 'Assigned projects', mem: 'Denied (403)' },
                { cap: 'Update task status', admin: 'All tasks', mgr: 'Team tasks', mem: 'Own tasks' },
                { cap: 'Delete projects', admin: 'With approval', mgr: 'Denied (403)', mem: 'Denied (403)' },
                { cap: 'Manage user roles & audit history', admin: 'Full access', mgr: 'Own audit logs', mem: 'Own audit logs' },
              ].map((row) => (
                <tr key={row.cap}>
                  <td className="py-2.5 font-medium text-primary">{row.cap}</td>
                  <td className="py-2.5 text-emerald-400">{row.admin}</td>
                  <td className="py-2.5">{row.mgr}</td>
                  <td className="py-2.5">{row.mem}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <Link
            to="/command"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white"
          >
            <Terminal className="w-3.5 h-3.5" />
            Launch AI Command Center
          </Link>
          <Link
            to="/workflows"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium surface-elevated border border-subtle text-primary"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Inspect Workflows
          </Link>
        </div>
      </Card>
    </div>
  );
}
