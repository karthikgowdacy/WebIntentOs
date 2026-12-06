import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GitBranch,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useSocket } from '../../context/SocketContext.jsx';
import { api } from '../../services/api.js';
import { RoleBadge } from '../ui/Badges.jsx';
import { Tooltip } from '../ui/Tooltip.jsx';

const NAV_GROUPS = [
  {
    label: 'OVERVIEW',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Operational metrics, trends, and active workspace summary' },
    ],
  },
  {
    label: 'INTELLIGENCE',
    items: [
      { to: '/command', label: 'AI Command Center', icon: Terminal, desc: 'Plan, validate, and execute intent-driven workflows' },
      { to: '/workflows', label: 'Workflows', icon: GitBranch, desc: 'Inspect multi-stage execution traces and tool outputs' },
      { to: '/approvals', label: 'Approvals', icon: ShieldCheck, desc: 'Human-in-the-loop governance for sensitive operations', badgeKey: 'approvals' },
      { to: '/role-requests', label: 'Role Requests', icon: ShieldCheck, desc: 'Request or review Manager role upgrades', badgeKey: 'roleRequests' },
    ],
  },
  {
    label: 'WORKSPACE',
    items: [
      { to: '/projects', label: 'Projects', icon: FolderKanban, desc: 'Enterprise initiatives, ownership, and delivery progress' },
      { to: '/tasks', label: 'Tasks', icon: CheckSquare, desc: 'Task assignments, Kanban boards, and deadline tracking' },
      { to: '/team', label: 'Team', icon: Users, desc: 'Organization profile, directory, and role governance' },
    ],
  },
  {
    label: 'INSIGHTS',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3, desc: 'Completion trends, workload balance, and delay analysis' },
      { to: '/activity', label: 'Activity History', icon: Activity, desc: 'Immutable backend audit log of intents and mutations' },
      { to: '/notifications', label: 'Notifications', icon: Bell, desc: 'Workspace approvals, assignments, comments and account activity' },
    ],
  },
];

const ALL_NAV_ITEMS = [
  ...NAV_GROUPS.flatMap((g) => g.items),
  { to: '/settings', label: 'Settings', icon: Settings, desc: 'Appearance, profile, and system diagnostics' },
  { to: '/help', label: 'Help', icon: HelpCircle, desc: 'Shortcuts, RBAC guide, and documentation' },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { socket, connected } = useSocket();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [pendingPreview, setPendingPreview] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [orgOpen, setOrgOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState('');
  const [roleRequestCount, setRoleRequestCount] = useState(0);
  const [roleNotifications, setRoleNotifications] = useState([]);

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const orgRef = useRef(null);

  const currentNav =
    ALL_NAV_ITEMS.find(
      (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
    ) || ALL_NAV_ITEMS[0];

  useEffect(() => {
    setMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    setOrgOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onOutsideClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
      if (orgRef.current && !orgRef.current.contains(e.target)) setOrgOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const fetchPendingApprovals = async () => {
    try {
      const res = await api.get('/approvals', { params: { status: 'pending', limit: 5 } });
      setPendingApprovals(res.data?.pagination?.total || 0);
      setPendingPreview(res.data?.data || []);
    } catch {
      // silent
    }
  };

  const fetchRoleNotifications = async () => {
    try {
      const [countRes, notificationsRes] = await Promise.all([
        user?.role === 'Admin' ? api.get('/role-requests/pending-count') : Promise.resolve(null),
        api.get('/notifications'),
      ]);
      if (countRes) setRoleRequestCount(countRes.data?.data?.pending || 0);
      setRoleNotifications((notificationsRes.data?.data || []).filter((item) => !item.read));
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchPendingApprovals();
    fetchRoleNotifications();
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const handler = () => {
      fetchPendingApprovals();
      fetchRoleNotifications();
    };
    socket.on('approval:created', handler);
    socket.on('approval:updated', handler);
    return () => {
      socket.off('approval:created', handler);
      socket.off('approval:updated', handler);
    };
  }, [socket]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        navigate('/command');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  const handleHeaderSearch = (e) => {
    e.preventDefault();
    const q = headerQuery.trim();
    if (!q) {
      navigate('/command');
      return;
    }
    setHeaderQuery('');
    navigate('/command', { state: { initialCommand: q } });
  };

  const renderSidebarNavItem = (item, mobile) => {
    const Icon = item.icon;
    const showBadge = item.badgeKey === 'approvals' && pendingApprovals > 0;
    const isCollapsedDesktop = collapsed && !mobile;

    const linkNode = (
      <NavLink
        key={item.to}
        to={item.to}
        className={({ isActive }) =>
          `group relative flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all duration-150 ${
            isActive
              ? 'bg-violet-600/14 text-violet-400 border border-violet-500/25'
              : 'text-secondary hover:text-primary hover:bg-[var(--bg-hover)] border border-transparent'
          } ${isCollapsedDesktop ? 'justify-center px-2' : ''}`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-violet-500" />
            )}
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              {!isCollapsedDesktop && <span className="truncate">{item.label}</span>}
            </div>
            {showBadge && !isCollapsedDesktop && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-amber-500/18 text-amber-400 border border-amber-500/30 tabular-nums">
                {pendingApprovals}
              </span>
            )}
            {showBadge && isCollapsedDesktop && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
            )}
          </>
        )}
      </NavLink>
    );

    return (
      <Tooltip key={item.to} content={item.label} enabled={isCollapsedDesktop}>
        {linkNode}
      </Tooltip>
    );
  };

  const renderSidebarContent = ({ mobile = false } = {}) => {
    const isCollapsedDesktop = collapsed && !mobile;
    return (
      <div className="flex flex-col h-full select-none">
        {/* Top Brand + Collapse */}
        <div className="h-14 px-3 flex items-center justify-between border-b border-subtle shrink-0">
          <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white shrink-0 shadow-xs shadow-violet-600/30">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            {!isCollapsedDesktop && (
              <div className="min-w-0">
                <div className="text-[13px] font-semibold tracking-tight text-primary truncate">
                  WebIntentOS
                </div>
                <div className="text-[10px] text-muted leading-none mt-0.5">Intent OS v1.0</div>
              </div>
            )}
          </Link>

          {!mobile ? (
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="p-1.5 rounded-md text-muted hover:text-primary hover:bg-[var(--bg-hover)] transition-colors"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-md text-muted hover:text-primary"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Workspace / Organization Selector */}
        {!isCollapsedDesktop && (
          <div className="px-3 pt-3 pb-1 relative" ref={orgRef}>
            <button
              type="button"
              onClick={() => setOrgOpen((o) => !o)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg surface-elevated border border-subtle hover:border-strong transition-colors text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-5 h-5 rounded bg-indigo-500/18 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-3 h-3" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-primary truncate">WebIntentOS Org</div>
                  <div className="text-[10px] text-muted truncate">Production Workspace</div>
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" />
            </button>

            <AnimatePresence>
              {orgOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute left-3 right-3 mt-1.5 p-2 rounded-lg surface-elevated border border-strong shadow-xl z-40 space-y-1 text-xs"
                >
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    Active Organization
                  </div>
                  <Link
                    to="/team"
                    className="flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-[var(--bg-hover)] text-primary"
                  >
                    <span>WebIntentOS Org</span>
                    <span className="text-[10px] text-emerald-400 font-medium">Active</span>
                  </Link>
                  <Link
                    to="/settings"
                    className="block px-2 py-1.5 rounded-md hover:bg-[var(--bg-hover)] text-secondary"
                  >
                    Organization Settings
                  </Link>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Categorized Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {!isCollapsedDesktop && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => renderSidebarNavItem(item, mobile))}
            </div>
          ))}
        </nav>

        {/* Bottom Section: Settings, Help, User Profile */}
        <div className="p-2.5 border-t border-subtle space-y-1.5 shrink-0">
          {renderSidebarNavItem({ to: '/settings', label: 'Settings', icon: Settings }, mobile)}
          {renderSidebarNavItem({ to: '/help', label: 'Help', icon: HelpCircle }, mobile)}

          <div
            className={`mt-2 flex items-center gap-2.5 p-2 rounded-lg surface-elevated border border-subtle ${
              isCollapsedDesktop ? 'justify-center' : ''
            }`}
          >
            <div className="w-7 h-7 rounded-full bg-violet-600/20 border border-violet-500/35 text-violet-300 flex items-center justify-center text-xs font-semibold shrink-0">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            {!isCollapsedDesktop && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-primary truncate">{user?.name}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <RoleBadge role={user?.role} />
                </div>
              </div>
            )}
            {!isCollapsedDesktop && (
              <button
                type="button"
                onClick={handleLogout}
                title="Logout"
                aria-label="Logout"
                className="p-1.5 rounded-md text-muted hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {isCollapsedDesktop && (
            <Tooltip content="Logout" enabled>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="w-full flex items-center justify-center p-2 rounded-lg text-muted hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </Tooltip>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-x-hidden">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden md:flex flex-col fixed inset-y-0 left-0 z-30 surface-card border-r border-subtle transition-all duration-200 ${
          collapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        {renderSidebarContent({ mobile: false })}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.18 }}
              className="relative w-68 max-w-[82vw] h-full surface-card border-r border-subtle z-10"
            >
              {renderSidebarContent({ mobile: true })}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Wrapper */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? 'md:pl-[70px]' : 'md:pl-64'
        }`}
      >
        {/* Top Navigation */}
        <header className="h-14 sticky top-0 z-20 surface-glass border-b border-subtle px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 rounded-md text-secondary hover:text-primary hover:bg-[var(--bg-hover)]"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted hidden sm:inline">WebIntentOS</span>
                <span className="text-muted hidden sm:inline">/</span>
                <span className="font-semibold text-primary truncate">{currentNav.label}</span>
              </div>
              <p className="text-[11px] text-muted truncate hidden lg:block">{currentNav.desc}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Search / Intent Launch */}
            <form onSubmit={handleHeaderSearch} className="hidden lg:flex items-center relative">
              <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder="Run intent or search..."
                className="w-56 lg:w-64 h-8 pl-8 pr-14 rounded-lg text-xs surface-elevated border border-subtle text-primary placeholder:text-muted focus:outline-none focus:border-violet-500 transition-colors"
              />
              <kbd className="absolute right-2 px-1.5 py-0.5 text-[10px] rounded surface-card border border-subtle text-muted font-mono pointer-events-none">
                Ctrl+K
              </kbd>
            </form>

            {/* Live Indicator */}
            <div
              className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded-lg surface-elevated border border-subtle text-[11px] text-secondary"
              title={connected ? 'Real-time Socket.IO stream connected' : 'Real-time stream syncing'}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`}
              />
              <span>{connected ? 'Live' : 'Sync'}</span>
            </div>

            {/* Notification Bell Popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative h-8 w-8 rounded-lg surface-elevated border border-subtle text-secondary hover:text-primary flex items-center justify-center transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-3.5 h-3.5" />
                {pendingApprovals > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[10px] font-semibold text-slate-950 flex items-center justify-center tabular-nums">
                    {pendingApprovals}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl surface-card border border-strong shadow-2xl p-3 z-40 space-y-2.5"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-subtle">
                      <span className="text-xs font-semibold text-primary">Pending Approvals</span>
                      <Link to="/approvals" className="text-[11px] text-violet-400 hover:text-violet-300">
                        View all
                      </Link>
                    </div>
                    {pendingPreview.length === 0 ? (
                      <p className="text-xs text-muted py-3 text-center">No pending notifications.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {pendingPreview.map((item) => (
                          <Link
                            key={item._id}
                            to="/approvals"
                            className="block p-2 rounded-lg surface-elevated border border-subtle hover:border-strong transition-colors"
                          >
                            <div className="text-xs font-medium text-primary truncate">
                              {item.proposedAction}
                            </div>
                            <div className="text-[11px] text-muted mt-0.5">
                              Requested by {item.requestedBy?.name || 'User'}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="h-8 w-8 rounded-lg surface-elevated border border-subtle text-secondary hover:text-primary flex items-center justify-center transition-colors"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* User Avatar Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 h-8 pl-1.5 pr-2 rounded-lg surface-elevated border border-subtle hover:border-strong transition-colors"
                aria-label="User profile menu"
              >
                <div className="w-5 h-5 rounded-full bg-violet-600/25 text-violet-300 text-[11px] font-semibold flex items-center justify-center">
                  {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <span className="hidden sm:inline text-xs font-medium text-primary max-w-[110px] truncate">
                  {user?.name?.split(' ')[0]}
                </span>
                <ChevronDown className="w-3 h-3 text-muted" />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-56 rounded-xl surface-card border border-strong shadow-2xl p-2 z-40 space-y-1 text-xs"
                  >
                    <div className="px-2.5 py-2 border-b border-subtle mb-1">
                      <div className="font-semibold text-primary truncate">{user?.name}</div>
                      <div className="text-[11px] text-muted truncate">{user?.email}</div>
                      <div className="mt-1.5">
                        <RoleBadge role={user?.role} />
                      </div>
                    </div>
                    <Link
                      to="/team"
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-secondary hover:text-primary hover:bg-[var(--bg-hover)]"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Team & Organization
                    </Link>
                    <Link
                      to="/settings"
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-secondary hover:text-primary hover:bg-[var(--bg-hover)]"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      Settings
                    </Link>
                    <Link
                      to="/help"
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-secondary hover:text-primary hover:bg-[var(--bg-hover)]"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      Help & Shortcuts
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-rose-400 hover:bg-rose-500/10"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Container with Subtle Motion */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            className="min-w-0 w-full"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  );
}
