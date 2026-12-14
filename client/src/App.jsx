import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { useThemeStore } from './store/themeStore';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import ToastContainer from './components/ToastContainer';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import CreateAuctionPage from './pages/CreateAuctionPage';
import AuctionDetailPage from './pages/AuctionDetailPage';
import TeamsPage from './pages/TeamsPage';
import PlayersPage from './pages/PlayersPage';
import SelfRegisterPage from './pages/SelfRegisterPage';
import AuctionStartPage from './pages/AuctionStartPage';
import LiveControlPage from './pages/LiveControlPage';
import OwnerJoinPage from './pages/OwnerJoinPage';
import OwnerDashboardPage from './pages/OwnerDashboardPage';
import SpectatorLivePage from './pages/SpectatorLivePage';
import PublicLivePage from './pages/PublicLivePage';

export default function App() {
  const initialize = useAuthStore((state) => state.initialize);
  const user = useAuthStore((state) => state.user);
  const initTheme = useThemeStore((state) => state.initTheme);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    initTheme(user?._id || null);
  }, [initTheme, user?._id]);

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#F5F5F5] text-[#0A0A0A] transition-colors duration-200 dark:bg-[#0A0A0A] dark:text-[#FFFFFF]">
        <Navbar />
        <main>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/register-player/:auctionId" element={<SelfRegisterPage />} />
            <Route path="/join" element={<OwnerJoinPage />} />
            <Route path="/live" element={<PublicLivePage />} />
            <Route path="/public" element={<PublicLivePage />} />
            <Route path="/owner/:auctionId/:teamId" element={<OwnerDashboardPage />} />
            <Route path="/auction/:id/live" element={<SpectatorLivePage />} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/auctions/new"
              element={
                <ProtectedRoute>
                  <CreateAuctionPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/auctions/:id"
              element={
                <ProtectedRoute>
                  <AuctionDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/auctions/:id/teams"
              element={
                <ProtectedRoute>
                  <TeamsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/auctions/:id/players"
              element={
                <ProtectedRoute>
                  <PlayersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/auctions/:id/start"
              element={
                <ProtectedRoute>
                  <AuctionStartPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/auctions/:id/control"
              element={
                <ProtectedRoute>
                  <LiveControlPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <ToastContainer />
      </div>
    </BrowserRouter>
  );
}
