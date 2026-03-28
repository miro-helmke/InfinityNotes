import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';

import '@/app/globals.css';

import { ThemeController } from '@/app/theme-controller';
import { WorkspaceLayout } from '@/app/workspace-layout';
import { DashboardPage } from '@/pages/DashboardPage';
import { SettingsPage } from '@/pages/SettingsPage';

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
            element={<DashboardPage />}
          />
          <Route
            path="/notes"
            element={<Navigate to="/" replace />}
          />
          <Route
            path="/notes/:id"
            element={<Navigate to="/" replace />}
          />
          <Route
            path="/tasks"
            element={<Navigate to="/" replace />}
          />
          <Route
            path="/folders"
            element={<Navigate to="/" replace />}
          />
          <Route
            path="/rewards"
            element={<Navigate to="/" replace />}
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
