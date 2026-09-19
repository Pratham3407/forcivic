import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Dashboard from '../pages/Dashboard';
import Login from '../pages/Login';
import Profile from '../pages/Profile';
import Approvals from '../pages/Approvals';
import IssueManagementAudit from '../pages/IssueManagementAudit';
import WorkforceOperations from '../pages/WorkforceOperations';
import VerificationQueue from '../pages/VerificationQueue';
import CityZoneManagement from '../pages/CityZoneManagement';
import ZoneAdminForm from '../pages/ZoneAdminForm';
import WorkerForm from '../pages/WorkerForm';
import Settings from '../pages/Settings';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <div>Loading...</div>; // Avoid redirecting while initializing auth state
  if (!user) return <Navigate to="/login" replace />;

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
      <Route
        path="/workers/create"
        element={
          <ProtectedRoute>
            <WorkerForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workers/edit/:id"
        element={
          <ProtectedRoute>
            <WorkerForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/verification"
        element={
          <ProtectedRoute>
            <VerificationQueue />
          </ProtectedRoute>
        }
      />
      <Route
        path="/zone-management"
        element={
          <ProtectedRoute>
            <CityZoneManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/zone-management/create"
        element={
          <ProtectedRoute>
            <ZoneAdminForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/zone-management/edit/:id"
        element={
          <ProtectedRoute>
            <ZoneAdminForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/approvals"
        element={
          <ProtectedRoute>
            <Approvals />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <Settings />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
