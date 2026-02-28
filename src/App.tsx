import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './store/authStore';
import Sidebar from './components/Sidebar';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import PatientList from './pages/PatientList';
import PatientProfile from './pages/PatientProfile';
import AppointmentList from './pages/AppointmentList';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore(state => state.token);
  if (!token) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const token = useAuthStore(state => state.token);

  return (
    <Router>
      <Toaster position="top-right" />
      <div className="flex min-h-screen bg-slate-50">
        {token && <Sidebar />}
        <main className="flex-1 overflow-auto">
          <Routes>
            <Route path="/" element={token ? <Navigate to="/dashboard" /> : <AuthPage />} />
            
            <Route path="/dashboard" element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } />

            <Route path="/patients" element={
              <ProtectedRoute>
                <PatientList />
              </ProtectedRoute>
            } />

            <Route path="/patients/:id" element={
              <ProtectedRoute>
                <PatientProfile />
              </ProtectedRoute>
            } />

            <Route path="/appointments" element={
              <ProtectedRoute>
                <AppointmentList />
              </ProtectedRoute>
            } />

            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}
