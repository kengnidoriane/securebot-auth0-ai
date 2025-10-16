import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth0 } from '@auth0/auth0-react';
import { Toaster } from 'react-hot-toast';

import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { Layout } from './components/layout/Layout';
import { LoadingSpinner } from './components/common/LoadingSpinner';

import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ChatPage } from './pages/ChatPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';

// Placeholder components for routes that will be implemented in later tasks
const AnalyticsPage = () => <div className="p-6">Analytics dashboard coming soon...</div>;
const AuditPage = () => <div className="p-6">Audit logs coming soon...</div>;
const SettingsPage = () => <div className="p-6">Settings coming soon...</div>;

function App() {
  const { isLoading } = useAuth0();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <Router>
      <AuthProvider>
        <div className="App">
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            
            <Route path="/" element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="chat" element={<ChatPage />} />
              <Route path="incidents" element={<IncidentsPage />} />
              <Route path="documents" element={<DocumentsPage />} />
              <Route 
                path="analytics" 
                element={
                  <ProtectedRoute requiredRole={['incident_manager', 'security_admin']}>
                    <AnalyticsPage />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="audit" 
                element={
                  <ProtectedRoute requiredRole={['security_admin']}>
                    <AuditPage />
                  </ProtectedRoute>
                } 
              />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Routes>
          
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: '#363636',
                color: '#fff',
              },
            }}
          />
        </div>
      </AuthProvider>
    </Router>
  );
}

export default App;