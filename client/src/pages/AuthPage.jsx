import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MailCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getBackendOrigin, getErrorMessage } from '../services/api.js';
import { Modal } from '../components/ui/Modal.jsx';
import { Button } from '../components/ui/Button.jsx';

export function AuthPage() {
  const { login, register, completeGoogleLogin, demoLogin } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState(searchParams.get('dept') || 'Engineering');
  const [requestedRole, setRequestedRole] = useState('Member');
  const [reason, setReason] = useState('');
  const [inviteCode, setInviteCode] = useState(searchParams.get('invite') || '');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [googleOpen, setGoogleOpen] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState('');

  const passwordChecks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'One uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'One lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'One number', ok: /[0-9]/.test(password) },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await login(email, password, { remember: rememberMe });
        toast(`Signed in as ${loggedUser.name} (${loggedUser.role})`, { type: 'success' });
      } else {
        if (!passwordChecks.every((c) => c.ok)) {
          setError('Please satisfy all password security requirements.');
          setSubmitting(false);
          return;
        }
        const registered = await register({ name, email, password, jobTitle, department, requestedRole, reason });
        if (registered.pendingApproval) {
          toast('Registration submitted. Awaiting Admin approval.', { type: 'success' });
          navigate('/auth', { replace: true });
          return;
        }
        toast(`Account verified & onboarded as ${registered.role}`, { type: 'success' });
      }
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = (e) => {
    e.preventDefault();
    setForgotSent(true);
  };

  const handleGoogleLogin = () => {
    setGoogleLoading(true);
    window.location.assign(`${getBackendOrigin()}/api/auth/google`);
  };

  const handleDemoLogin = async (role) => {
    setError('');
    setDemoLoading(role);
    try {
      const loggedUser = await demoLogin(role);
      toast(`Evaluator demo signed in as ${loggedUser.role}`, { type: 'success' });
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDemoLoading('');
    }
  };

  useEffect(() => {
    const googleCode = searchParams.get('code');
    const googleError = searchParams.get('google_error');
    const registrationPending = searchParams.get('registration_pending');

    if (registrationPending) {
      setError('Registration submitted. Awaiting Admin approval before workspace access.');
      navigate('/auth', { replace: true });
      return;
    }

    if (googleError) {
      setError(
        googleError === 'cancelled'
          ? 'Google sign-in was cancelled.'
          : 'Google authentication failed. Please try again.'
      );
      setGoogleLoading(false);
      navigate('/auth', { replace: true });
      return;
    }

    if (googleCode) {
      setGoogleLoading(true);
      completeGoogleLogin(googleCode)
        .then((user) => {
          toast(`Signed in with Google as ${user.name} (${user.role})`, { type: 'success' });
          navigate('/dashboard', { replace: true });
        })
        .catch((err) => {
          setError(getErrorMessage(err));
          navigate('/auth', { replace: true });
        })
        .finally(() => setGoogleLoading(false));
    }
  }, [searchParams, completeGoogleLogin, navigate, toast]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Enter' && document.activeElement.tagName === 'INPUT') {
        e.preventDefault();
        if (mode === 'login') {
          handleSubmit(e);
        } else {
          setForgotSent(false);
          handleForgotSubmit(e);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleSubmit, handleForgotSubmit, mode]);

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* Left Enterprise Brand Panel */}
      <div className="hidden lg:flex lg:col-span-6 flex-col justify-between p-12 border-r border-subtle bg-[var(--bg-secondary)]">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white shadow-sm shadow-violet-600/30">
              <Sparkles className="w-4 h-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-primary">WebIntentOS</span>
          </Link>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded-md surface-elevated border border-subtle text-secondary">
            Zero-Trust AI Workspace
          </span>
        </div>

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-violet-500/10 border border-violet-500/25 text-violet-400 text-xs font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Stop Navigating. Start Intending.</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-primary leading-tight">
            Intent-driven operations with verifiable governance.
          </h1>
          <p className="text-sm text-secondary leading-relaxed">
            Every natural-language objective is parsed into structured schemas, checked against your
            role permissions, gated by human approval for state changes, and logged immutably.
          </p>

          <div className="space-y-3 pt-2">
            {[
              'Server-derived JWT authentication with Admin, Manager & Member RBAC',
              'Approval checkpoints with stale-snapshot & duplicate-execution defense',
              'Full MongoDB audit logs across projects, tasks, and AI workflows',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-xs text-secondary">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-muted flex items-center justify-between border-t border-subtle pt-5">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            bcrypt password hashing & JWT session verification
          </span>
          <span className="font-mono">SNH-WD-05</span>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-semibold text-sm text-primary">WebIntentOS</span>
            </Link>
          </div>

          <div>
            <h2 className="text-xl font-semibold text-primary tracking-tight">
              {mode === 'login' ? 'Sign in to WebIntentOS' : 'Accept workspace invitation'}
            </h2>
            <p className="text-xs text-secondary mt-1">
              {mode === 'login'
                ? 'Authenticate with your organization credentials to access your workspace.'
                : 'Complete your employee onboarding profile. New members start with Member access.'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg surface-card border border-subtle">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-violet-600 text-white'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                mode === 'register'
                  ? 'bg-violet-600 text-white'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              Register
            </button>
          </div>

          {/* Continue with Google SSO */}
          <button
            type="button"
            disabled={googleLoading}
            onClick={handleGoogleLogin}
            className="w-full h-10 rounded-lg surface-card hover:border-strong border border-subtle text-xs font-medium text-primary flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-70"
          >
            {googleLoading ? (
              <>
                <svg
                  className="animate-spin -ml-1 mr-3 h-5 w-5 text-primary"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    strokeWidth="4"
                    stroke="currentColor"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4.293 12.293a1 1 0 011.414 0L12 18.586l6.293-6.293a1 1 0 111.414 1.414l-7 7a1 1 0 01-1.414 0l-7-7a1 1 0 010-1.414z"
                  />
                </svg>
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google Workspace'}</span>
              </>
            )}
          </button>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-subtle" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-muted">or with email</span>
            <div className="flex-1 border-t border-subtle" />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-400">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-secondary mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Arjun Deshmukh"
                      className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-secondary mb-1.5">
                      Invitation Code (Optional)
                    </label>
                    <input
                      type="text"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="e.g., WIO-INV-2026"
                      className="w-full h-9 px-3 rounded-md text-xs font-mono surface-card border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-secondary mb-1.5">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="e.g., Backend Engineer"
                      className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-secondary mb-1.5">
                      Department
                    </label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary focus:outline-none focus:border-violet-500"
                    >
                      <option value="Engineering">Engineering</option>
                      <option value="Core Platform">Core Platform</option>
                      <option value="AI & Automation">AI & Automation</option>
                      <option value="Security">Security</option>
                      <option value="Analytics">Analytics</option>
                      <option value="Design Systems">Design Systems</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-secondary mb-1.5">Requested Access</label>
                    <select
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value)}
                      className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary"
                    >
                      <option value="Member">Member</option>
                      <option value="Manager">Manager</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-secondary mb-1.5">Request Reason</label>
                    <input
                      type="text"
                      required
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Why do you need this access?"
                      className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary placeholder:text-muted"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-secondary mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@webintentos.dev"
                className="w-full h-9 px-3 rounded-md text-xs surface-card border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-secondary">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setForgotSent(false);
                      setForgotOpen(true);
                    }}
                    className="text-[11px] text-violet-400 hover:text-violet-300"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-9 px-3 pr-9 rounded-md text-xs surface-card border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-primary"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {mode === 'register' && (
                <div className="grid grid-cols-2 gap-1.5 mt-2">
                  {passwordChecks.map((check) => (
                    <div
                      key={check.label}
                      className={`text-[11px] flex items-center gap-1.5 ${
                        check.ok ? 'text-emerald-400' : 'text-muted'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>{check.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {mode === 'login' ? (
              <label className="flex items-center gap-2 text-xs text-secondary cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="accent-violet-600 rounded"
                />
                <span>Remember me on this device</span>
              </label>
            ) : (
              <div className="flex items-start gap-2 p-2.5 rounded-lg surface-elevated border border-subtle text-[11px] text-secondary">
                <MailCheck className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                <span>
                  Registration validates email format and provisions an active Member workspace
                  session immediately.
                </span>
              </div>
            )}

            <Button type="submit" loading={submitting} size="lg" className="w-full">
              <span>{submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>

            {/* Evaluator Demo Access */}
            {mode === 'login' && (
              <div className="p-3 rounded-lg border border-violet-500/25 bg-violet-500/5 space-y-2">
                <div>
                  <p className="text-xs font-semibold text-primary">Evaluator Demo Access</p>
                  <p className="text-[11px] text-secondary mt-0.5">Independent, isolated accounts for testing every role.</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {['Admin', 'Manager', 'Member'].map((role) => (
                    <button
                      key={role}
                      type="button"
                      disabled={Boolean(demoLoading)}
                      onClick={() => handleDemoLogin(role)}
                      className="h-9 rounded-md border border-violet-500/30 bg-violet-500/10 text-[11px] font-medium text-violet-300 hover:bg-violet-500/20 disabled:opacity-60"
                    >
                      {demoLoading === role ? 'Signing in...' : role}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Workspace Password Recovery"
        description="Reset instructions for enterprise member accounts."
        maxWidth="max-w-md"
      >
        {forgotSent ? (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-violet-500/10 border border-violet-500/25 text-secondary leading-relaxed">
              Recovery verification noted for <span className="text-primary font-medium">{forgotEmail}</span>.
              Because outbound SMTP is not configured on this deployment, contact your Organization
              Administrator (<span className="text-primary">Team → Role Governance</span>) to reset or
              re-provision access.
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setForgotOpen(false)}>Back to Sign In</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-secondary mb-1.5">Work Email</label>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="name@webintentos.dev"
                className="w-full h-9 px-3 rounded-md text-xs surface-elevated border border-subtle text-primary"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setForgotOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <KeyRound className="w-3.5 h-3.5" />
                Request Recovery
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Google Workspace SSO Modal */}
      <Modal
        open={googleOpen}
        onClose={() => setGoogleOpen(false)}
        title="Google Workspace SSO"
        description="Enterprise OAuth 2.0 authentication status."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 rounded-lg surface-elevated border border-subtle text-secondary leading-relaxed">
            Google OAuth SSO requires <code className="font-mono text-primary">GOOGLE_CLIENT_ID</code>{' '}
            and <code className="font-mono text-primary">GOOGLE_CLIENT_SECRET</code> to be configured
            in the backend environment. Use email and password sign-in to access this deployment.
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setGoogleOpen(false)}>Continue with Email</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
