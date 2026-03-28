import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';

import '@/app/globals.css';

import { ThemeController } from '@/app/theme-controller';
import { WorkspaceLayout } from '@/app/workspace-layout';
import { useAppConfigQuery } from '@/hooks/use-studyflow';
import { DashboardPage } from '@/pages/DashboardPage';
import { HomePage } from '@/pages/HomePage';
import { LandingIntroPage } from '@/pages/LandingIntroPage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { SettingsPage } from '@/pages/SettingsPage';

const LandingPage = () => {
  const appConfigQuery = useAppConfigQuery();
  const location = useLocation();
  const [introComplete, setIntroComplete] = useState(false);
  const introStartedAtRef = useRef(performance.now());
  const skipIntro = Boolean(location.state && (location.state as { skipIntro?: boolean }).skipIntro);
  const skipOnboarding = Boolean(
    location.state && (location.state as { skipOnboarding?: boolean }).skipOnboarding,
  );

  useEffect(() => {
    if (skipIntro) {
      setIntroComplete(true);
      return;
    }

    const minimumIntroMs = 700;
    const elapsedMs = performance.now() - introStartedAtRef.current;
    const remainingMs = Math.max(0, minimumIntroMs - elapsedMs);
    const timeoutId = window.setTimeout(() => {
      setIntroComplete(true);
    }, remainingMs);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [skipIntro]);

  if (!introComplete || appConfigQuery.isLoading) {
    return <LandingIntroPage />;
  }

  if (!skipOnboarding && !appConfigQuery.data?.is_complete && !appConfigQuery.data?.onboarding_seen) {
    return <OnboardingPage />;
  }

  return <HomePage skipSplash />;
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
