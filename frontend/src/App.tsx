import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { apiClient } from './api/client';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { CommunityChatPage } from './pages/CommunityChatPage';
import { CommunitySettingsPage } from './pages/CommunitySettingsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DirectMessagesPage } from './pages/DirectMessagesPage';
import { JoinCommunityPage } from './pages/JoinCommunityPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { useAuthStore } from './stores/authStore';

export function App() {
  const { setAuth, clearAuth } = useAuthStore();

  useEffect(() => {
    apiClient
      .post('/auth/refresh')
      .then((res) => {
        const { user, accessToken } = res.data.data;
        setAuth(user, accessToken);
      })
      .catch(() => {
        clearAuth();
      });
  }, [setAuth, clearAuth]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/join"
          element={
            <ProtectedRoute>
              <JoinCommunityPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/communities/:id"
          element={
            <ProtectedRoute>
              <CommunityChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/communities/:id/settings"
          element={
            <ProtectedRoute>
              <CommunitySettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/communities/:id/admin"
          element={
            <ProtectedRoute>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dm"
          element={
            <ProtectedRoute>
              <DirectMessagesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

