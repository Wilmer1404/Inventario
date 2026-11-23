import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminLayout } from './layouts/AdminLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { BienesPage } from './pages/BienesPage';
import { GeneradorQrPage } from './pages/GeneradorQrPage';
import { OficinasTrabajadoresPage } from './pages/OficinasTrabajadoresPage';
import { KitsPage } from './pages/KitsPage';
import { CampanasReportesPage } from './pages/CampanasReportesPage';
import { UsuariosPage } from './pages/UsuariosPage';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-red-700 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Cargando plataforma...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const AdminOnlyRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, isAdmin, loading } = useAuth();

  if (loading) return null;
  if (!user || !isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

const PublicOnlyRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Ruta pública */}
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />

          {/* Rutas administrativas protegidas bajo AdminLayout */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="bienes" element={<BienesPage />} />
            <Route
              path="generador-qr"
              element={
                <AdminOnlyRoute>
                  <GeneradorQrPage />
                </AdminOnlyRoute>
              }
            />
            <Route path="oficinas-trabajadores" element={<OficinasTrabajadoresPage />} />
            <Route path="kits" element={<KitsPage />} />
            <Route path="campanas-reportes" element={<CampanasReportesPage />} />
            <Route
              path="usuarios"
              element={
                <AdminOnlyRoute>
                  <UsuariosPage />
                </AdminOnlyRoute>
              }
            />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
