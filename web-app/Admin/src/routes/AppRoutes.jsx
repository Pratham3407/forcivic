import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Dashboard from '../pages/Dashboard';
import Login from '../pages/Login';
import IssueManagementAudit from '../pages/IssueManagementAudit';
import WorkforceOperations from '../pages/WorkforceOperations';

function ProtectedRoute({ children }) {
  // For now, let's allow access without forcing login so we can build the UI easily.
  // We will uncomment the redirect later.
  const { user } = useAuth();
  // if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route 
        path="/" 
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/issues" 
        element={
          <ProtectedRoute>
            <IssueManagementAudit />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/workers" 
        element={
          <ProtectedRoute>
            <WorkforceOperations />
          </ProtectedRoute>
        } 
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
