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
import CityWardManagement from '../pages/CityWardManagement';
import ZoneAdminForm from '../pages/ZoneAdminForm';
import WorkerForm from '../pages/WorkerForm';
import WardAdminForm from '../pages/WardAdminForm';
import Settings from '../pages/Settings';
import NotFound from '../pages/NotFound';

const ADMIN_ROLES = ['super_admin', 'city_admin', 'district_admin', 'ward_admin'];

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) return <div>Loading...</div>; // Avoid redirecting while initializing auth state
  if (!user) return <Navigate to="/login" replace />;
  // Role-scoped route guard (mirrors the backend authorize()): worker-login
  // accounts (D5) only reach their own surface, even by direct URL.
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;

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
          <ProtectedRoute roles={ADMIN_ROLES}>
            <WorkforceOperations />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workers/create"
        element={
          <ProtectedRoute roles={ADMIN_ROLES}>
            <WorkerForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workers/edit/:id"
        element={
          <ProtectedRoute roles={ADMIN_ROLES}>
            <WorkerForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/verification"
        element={
          <ProtectedRoute roles={ADMIN_ROLES}>
            <VerificationQueue />
          </ProtectedRoute>
        }
      />
      <Route
        path="/zone-management"
        element={
          <ProtectedRoute roles={['super_admin']}>
            <CityZoneManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/zone-management/create"
        element={
          <ProtectedRoute roles={['super_admin']}>
            <ZoneAdminForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/zone-management/edit/:id"
        element={
          <ProtectedRoute roles={['super_admin']}>
            <ZoneAdminForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/ward-management"
        element={
          <ProtectedRoute roles={['super_admin']}>
            <CityWardManagement />
          </ProtectedRoute>
        }
      />
      <Route
        path="/ward-management/create"
        element={
          <ProtectedRoute roles={['super_admin', 'city_admin']}>
            <WardAdminForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/ward-management/edit/:id"
        element={
          <ProtectedRoute roles={['super_admin', 'city_admin']}>
            <WardAdminForm />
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
          <ProtectedRoute roles={['super_admin', 'city_admin']}>
            <Approvals />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute roles={['super_admin']}>
            <Settings />
          </ProtectedRoute>
        }
      />
      <Route
        path="*"
        element={
          <ProtectedRoute>
            <NotFound />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

