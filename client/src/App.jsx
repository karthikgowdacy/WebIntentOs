import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { AppLayout } from './components/layout/AppLayout.jsx';
import { PageSkeleton } from './components/ui/Skeleton.jsx';

import { LandingPage } from './pages/LandingPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.jsx').then((m) => ({ default: m.DashboardPage }))
);
const CommandCenterPage = lazy(() =>
  import('./pages/CommandCenterPage.jsx').then((m) => ({ default: m.CommandCenterPage }))
);
const WorkflowsPage = lazy(() =>
  import('./pages/WorkflowsPage.jsx').then((m) => ({ default: m.WorkflowsPage }))
);
const ProjectsPage = lazy(() =>
  import('./pages/ProjectsPage.jsx').then((m) => ({ default: m.ProjectsPage }))
);
const TasksPage = lazy(() =>
  import('./pages/TasksPage.jsx').then((m) => ({ default: m.TasksPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage.jsx').then((m) => ({ default: m.AnalyticsPage }))
);
const ApprovalsPage = lazy(() =>
  import('./pages/ApprovalsPage.jsx').then((m) => ({ default: m.ApprovalsPage }))
);
const ActivityHistoryPage = lazy(() =>
  import('./pages/ActivityHistoryPage.jsx').then((m) => ({ default: m.ActivityHistoryPage }))
);
const TeamPage = lazy(() =>
  import('./pages/TeamPage.jsx').then((m) => ({ default: m.TeamPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage.jsx').then((m) => ({ default: m.SettingsPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage.jsx').then((m) => ({ default: m.NotificationsPage }))
);
const HelpPage = lazy(() =>
  import('./pages/HelpPage.jsx').then((m) => ({ default: m.HelpPage }))
);
const RoleRequestsPage = lazy(() =>
  import('./pages/RoleRequestsPage.jsx').then((m) => ({ default: m.RoleRequestsPage }))
);

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)] text-xs text-secondary">
        Verifying workspace session...
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }
  return children;
}

function AuthGate({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return children;
}

function LazyPage({ children }) {
  return <Suspense fallback={<PageSkeleton cards={3} />}>{children}</Suspense>;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SocketProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/" element={<LandingPage />} />
                  <Route
                    path="/auth"
                    element={
                      <AuthGate>
                        <AuthPage />
                      </AuthGate>
                    }
                  />
                  <Route
                    path="/auth/google/callback"
                    element={
                      <AuthGate>
                        <AuthPage />
                      </AuthGate>
                    }
                  />

                  <Route
                    element={
                      <ProtectedRoute>
                        <AppLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/dashboard" element={<LazyPage><DashboardPage /></LazyPage>} />
                    <Route path="/command" element={<LazyPage><CommandCenterPage /></LazyPage>} />
                    <Route path="/projects" element={<LazyPage><ProjectsPage /></LazyPage>} />
                    <Route path="/projects/:id" element={<LazyPage><ProjectsPage /></LazyPage>} />
                    <Route path="/tasks" element={<LazyPage><TasksPage /></LazyPage>} />
                    <Route path="/team" element={<LazyPage><TeamPage /></LazyPage>} />
                    <Route path="/workflows" element={<LazyPage><WorkflowsPage /></LazyPage>} />
                    <Route path="/workflows/:id" element={<LazyPage><WorkflowsPage /></LazyPage>} />
                    <Route path="/analytics" element={<LazyPage><AnalyticsPage /></LazyPage>} />
                    <Route path="/approvals" element={<LazyPage><ApprovalsPage /></LazyPage>} />
                    <Route path="/activity" element={<LazyPage><ActivityHistoryPage /></LazyPage>} />
                    <Route path="/notifications" element={<LazyPage><NotificationsPage /></LazyPage>} />
                    <Route path="/settings" element={<LazyPage><SettingsPage /></LazyPage>} />
                    <Route path="/help" element={<LazyPage><HelpPage /></LazyPage>} />
                    <Route path="/role-requests" element={<LazyPage><RoleRequestsPage /></LazyPage>} />
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </SocketProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export default App;
