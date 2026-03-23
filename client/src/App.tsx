import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import DashboardLayoutSkeleton from '@/components/DashboardLayoutSkeleton';
import NotFound from '@/pages/NotFound';
import Plans from '@/pages/Plans';
import { Redirect, Route, Switch } from 'wouter';

import ErrorBoundary from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';

import AuthPage from './pages/Auth';
import BookmakerAccounts from './pages/BookmakerAccounts';
import Bookmakers from './pages/Bookmakers';
import Dashboard from './pages/Dashboard';
import Movements from './pages/Movements';
import NewOperation from './pages/NewOperation';
import Operations from './pages/Operations';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

function FullScreenLoader() {
  return <DashboardLayoutSkeleton />;
}

function PrivateRoute({
  component: Component,
}: {
  component: React.ComponentType<any>;
}) {
  const { user, loading } = useAuth();

  if (loading) return <FullScreenLoader />;
  if (!user) return <Redirect to="/auth" />;

  return <Component />;
}

function PublicOnlyRoute({
  component: Component,
}: {
  component: React.ComponentType<any>;
}) {
  const { user, loading } = useAuth();

  if (loading) return <FullScreenLoader />;
  if (user) return <Redirect to="/" />;

  return <Component />;
}

function AppRoutes() {
  return (
    <Switch>
      <Route path="/auth">
        <PublicOnlyRoute component={AuthPage} />
      </Route>

      <Route path="/bookmakers">
        <PrivateRoute component={Bookmakers} />
      </Route>

      <Route path="/bookmaker-accounts">
        <PrivateRoute component={BookmakerAccounts} />
      </Route>

      <Route path="/operations/new">
        <PrivateRoute component={NewOperation} />
      </Route>

      <Route path="/operations/:id/edit">
        <PrivateRoute component={NewOperation} />
      </Route>

      <Route path="/operations">
        <PrivateRoute component={Operations} />
      </Route>

      <Route path="/movements">
        <PrivateRoute component={Movements} />
      </Route>

      <Route path="/reports">
        <PrivateRoute component={Reports} />
      </Route>

      <Route path="/settings">
        <PrivateRoute component={Settings} />
      </Route>

      <Route path="/plans">
        <PrivateRoute component={Plans} />
      </Route>

      <Route path="/">
        <PrivateRoute component={Dashboard} />
      </Route>

      <Route>
        <NotFound />
      </Route>
    </Switch>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <AppRoutes />
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}