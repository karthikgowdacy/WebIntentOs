import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  GitBranch,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-subtle surface-glass">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white shadow-sm shadow-violet-600/30">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="font-semibold text-base tracking-tight text-primary">WebIntentOS</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-secondary">
            <a href="#how-it-works" className="hover:text-primary transition-colors">
              Architecture
            </a>
            <a href="#capabilities" className="hover:text-primary transition-colors">
              Capabilities
            </a>
            <a href="#security" className="hover:text-primary transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to={isAuthenticated ? '/dashboard' : '/auth'}
              className="text-xs font-medium text-secondary hover:text-primary px-3 py-1.5 transition-colors"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign In'}
            </Link>
            <Link
              to={isAuthenticated ? '/command' : '/auth'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors shadow-xs shadow-violet-600/25"
            >
              Get Started
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="max-w-3xl mx-auto text-center">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-violet-500/30 bg-violet-500/10 text-violet-400 text-xs font-medium mb-6"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Stop Navigating. Start Intending.</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.04 }}
              className="text-3xl sm:text-5xl font-semibold tracking-tight text-primary leading-[1.12] mb-5"
            >
              Your Intent. Our Intelligence. Real Execution.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.08 }}
              className="text-base sm:text-lg text-secondary leading-relaxed max-w-2xl mx-auto mb-8"
            >
              Transform natural language into secure, intelligent workflows. WebIntentOS understands
              what you want and executes it inside your application.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.12 }}
              className="flex flex-wrap items-center justify-center gap-3"
            >
              <Link
                to={isAuthenticated ? '/command' : '/auth'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors shadow-sm shadow-violet-600/25"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={isAuthenticated ? '/dashboard' : '/auth'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium surface-card hover:border-strong text-primary transition-colors"
              >
                Explore Platform
              </Link>
            </motion.div>
          </div>

          {/* Interactive Product Preview */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.16 }}
            className="mt-14 rounded-xl border border-strong surface-card shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-subtle surface-elevated flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
                <span className="ml-2 text-xs font-mono text-secondary">
                  WebIntentOS // Intent Execution Kernel
                </span>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                RBAC + Human Gate Active
              </span>
            </div>

            <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-lg border border-subtle bg-[var(--bg-primary)] p-4">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted mb-2">
                    Natural Language Objective
                  </div>
                  <p className="text-sm text-primary font-medium">
                    "Find all overdue tasks, identify the employees responsible, assign the most
                    urgent task to Rahul, and generate a priority report."
                  </p>
                </div>

                <div className="rounded-lg border border-subtle bg-[var(--bg-primary)] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-primary">
                      Structured Execution Plan
                    </span>
                    <span className="text-[11px] font-mono text-violet-400">
                      intent: overdue_triage_assign_and_report
                    </span>
                  </div>
                  {[
                    { step: '01', tool: 'getOverdueTasks()', desc: 'Query overdue tasks & rank urgency in MongoDB', state: 'Completed' },
                    { step: '02', tool: 'assignTask()', desc: 'Reassign Task #15 to Rahul Sharma (Approval Gate)', state: 'Awaiting Approval' },
                    { step: '03', tool: 'generateReport()', desc: 'Compile executive priority report & audit trail', state: 'Queued' },
                  ].map((row) => (
                    <div
                      key={row.step}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-md surface-card"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[11px] font-mono text-muted">{row.step}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-mono text-violet-400">{row.tool}</div>
                          <div className="text-[11px] text-secondary truncate">{row.desc}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded border whitespace-nowrap ${
                          row.state === 'Completed'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                            : row.state === 'Awaiting Approval'
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/25'
                            : 'bg-slate-500/15 text-slate-400 border-slate-500/25'
                        }`}
                      >
                        {row.state}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between rounded-lg border border-subtle bg-[var(--bg-primary)] p-4 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold text-primary">Approval Checkpoint</span>
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between py-1.5 border-b border-subtle">
                      <span className="text-muted">Proposed Action</span>
                      <span className="text-primary font-medium">Assign Task #15</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-subtle">
                      <span className="text-muted">Current Assignee</span>
                      <span className="text-secondary">Devansh Patel</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-subtle">
                      <span className="text-muted">Proposed Assignee</span>
                      <span className="text-violet-400 font-medium">Rahul Sharma</span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-muted">RBAC Validation</span>
                      <span className="text-emerald-400 font-medium">Authorized</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-subtle flex items-center justify-between text-[11px] text-muted">
                  <span>Zero blind AI execution</span>
                  <span className="font-mono text-secondary">AuditLog Verified</span>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Architecture */}
        <section id="how-it-works" className="border-t border-subtle py-16 surface-card">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl font-semibold text-primary tracking-tight mb-2">
                From natural language to verified state mutations
              </h2>
              <p className="text-sm text-secondary">
                Every intent passes through a deterministic 8-stage pipeline before touching MongoDB.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  num: '01',
                  title: 'Intent Understanding',
                  desc: 'Structured JSON output maps user objectives strictly to allowlisted tool schemas.',
                  icon: Cpu,
                },
                {
                  num: '02',
                  title: 'Workflow Planning',
                  desc: 'Dependencies, entities, and execution steps are ordered into a transparent DAG.',
                  icon: GitBranch,
                },
                {
                  num: '03',
                  title: 'RBAC & Approval Gate',
                  desc: 'Permissions are validated from JWT; write operations pause for human sign-off.',
                  icon: ShieldCheck,
                },
                {
                  num: '04',
                  title: 'Verified Execution',
                  desc: 'Backend executes mutations, re-queries MongoDB to verify, and logs an audit entry.',
                  icon: Database,
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="rounded-xl border border-subtle bg-[var(--bg-primary)] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-violet-400">{step.num}</span>
                      <Icon className="w-4 h-4 text-muted" />
                    </div>
                    <h3 className="text-sm font-semibold text-primary">{step.title}</h3>
                    <p className="text-xs text-secondary leading-relaxed">{step.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Capabilities & Security */}
        <section id="capabilities" className="border-t border-subtle py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="space-y-4">
              <h2 className="text-2xl font-semibold text-primary tracking-tight">
                Adaptive interfaces, not static forms
              </h2>
              <p className="text-sm text-secondary leading-relaxed">
                WebIntentOS synthesizes the exact operational view your intent demands — overdue
                triage tables, team workload charts, executive reports, or human approval cards.
              </p>
              <ul className="space-y-2.5 pt-2">
                {[
                  'Full Project & Task CRUD with real-time MongoDB aggregations',
                  'Live 8-stage Workflow Visualization synced over authenticated Socket.IO',
                  'Dedicated Approval Center with stale-snapshot & duplicate-execution defense',
                  'Exportable Executive & Priority Reports grounded in live records',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs text-secondary">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div id="security" className="rounded-xl border border-subtle surface-card p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-violet-500/15 border border-violet-500/25 text-violet-400">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-primary">Zero-Trust AI Execution</h3>
                  <p className="text-xs text-secondary">Defense-in-depth between Gemini and MongoDB</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { title: 'Restricted Tool Registry', body: 'AI can only propose allowlisted tools validated via Zod schemas.' },
                  { title: 'No Direct DB Access', body: 'AI never generates raw MongoDB queries or executable code.' },
                  { title: 'Server-Derived Identity', body: 'User identity and RBAC roles are read strictly from verified JWTs.' },
                  { title: 'Immutable Audit Trail', body: 'Every command, denial, approval, and mutation is persisted.' },
                ].map((card) => (
                  <div
                    key={card.title}
                    className="p-3.5 rounded-lg bg-[var(--bg-primary)] border border-subtle"
                  >
                    <div className="font-semibold text-primary mb-1">{card.title}</div>
                    <p className="text-secondary leading-relaxed">{card.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-subtle py-8 surface-card">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            <span className="text-primary font-medium">WebIntentOS</span>
            <span>— SNH-WD-05 Intent-Based Web Navigation</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/auth" className="hover:text-primary transition-colors">
              Sign In
            </Link>
            <Link to="/dashboard" className="hover:text-primary transition-colors">
              Workspace
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
