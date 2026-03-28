import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';

import '@/app/globals.css';

import { ThemeController } from '@/app/theme-controller';
import { WorkspaceLayout } from '@/app/workspace-layout';
import { useAppConfigQuery } from '@/hooks/use-studyflow';
import { DashboardPage } from '@/pages/DashboardPage';
import { HomePage } from '@/pages/HomePage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { SettingsPage } from '@/pages/SettingsPage';

const LandingPage = () => {
  const appConfigQuery = useAppConfigQuery();

  if (appConfigQuery.isLoading) {
    return <div className="sf-canvas-shell min-h-screen" />;
  }

  if (!appConfigQuery.data?.is_complete && !appConfigQuery.data?.onboarding_seen) {
    return <OnboardingPage />;
  }

  return <HomePage />;
};

export const App = () => (
  <>
    <ThemeController />
    <BrowserRouter>
      <Routes>
        <Route
          element={<WorkspaceLayout />}
        >
          <Route
            index
            element={<LandingPage />}
          />
          <Route
            path="/workspace"
            element={<DashboardPage />}
          />
          <Route
            path="/notes"
            element={<Navigate to="/workspace" replace />}
          />
          <Route
            path="/notes/:id"
            element={<Navigate to="/workspace" replace />}
          />
          <Route
            path="/tasks"
            element={<Navigate to="/workspace" replace />}
          />
          <Route
            path="/folders"
            element={<Navigate to="/workspace" replace />}
          />
          <Route
            path="/rewards"
            element={<Navigate to="/workspace" replace />}
          />
          <Route
            path="/settings"
            element={<SettingsPage />}
          />
        </Route>
        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </BrowserRouter>
    <Toaster
      richColors
      position="top-right"
      theme="system"
    />
  </>
);
