import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import './CityZoneManagement.css';

export default function CityZoneManagement() {
  const navigate = useNavigate();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAdmins = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdmins({ role: 'district_admin' });
      setAdmins(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Fetch admins error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load Zone Admins');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const handleDelete = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete ${name}? This will revoke their access completely.`)) {
      try {
        await api.deleteAdmin(id);
        fetchAdmins();
      } catch (err) {
        alert(err instanceof AdminApiError ? err.message : 'Failed to delete admin');
      }
    }
  };

  if (loading && admins.length === 0) {
    return (
      <Layout>
        <div className="zone-page loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading Zone Administrators...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="zone-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">City Zone Admin Management</h1>
            <p className="page-subtitle">Manage regional administrators and their geographical zones.</p>
          </div>
          <div className="header-actions">
            <button className="btn-refresh" onClick={fetchAdmins} title="Refresh List">
              <span className="material-symbols-outlined">refresh</span>
            </button>
            <button className="btn-primary" onClick={() => navigate('/zone-management/create')}>
              <span className="material-symbols-outlined">person_add</span>
              Add Zone Admin
            </button>
          </div>
        </header>

        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
          </div>
        )}

        <div className="table-card">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Admin ID</th>
                <th>Name / Contact</th>
                <th>Assigned Zone</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins.length > 0 ? admins.map(admin => (
                <tr key={admin._id}>
                  <td className="fw-600 color-primary">{admin.adminId}</td>
                  <td>
                    <div className="admin-contact">
                      <span className="admin-name">{admin.name}</span>
                      <span className="admin-email">{admin.email}</span>
                      {admin.phone && <span className="admin-phone">📞 {admin.phone}</span>}
                    </div>
                  </td>
                  <td>
                    <span className="zone-badge">
                      <span className="material-symbols-outlined">map</span>
                      {admin.assignedArea?.startsWith('{') ? 'Geofence Defined' : (admin.assignedArea || 'Global')}
                    </span>
                  </td>
                  <td>
                    <span className="status-badge available">Active</span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="action-btn" style={{ color: 'var(--color-primary)' }} title="View Workers" onClick={() => navigate(`/workers?zoneId=${admin._id}`)}>
                        <span className="material-symbols-outlined">group</span>
                      </button>
                      <button className="action-btn edit" title="Edit Admin" onClick={() => navigate(`/zone-management/edit/${admin._id}`)}>
                        <span className="material-symbols-outlined">edit</span>
                      </button>
                      <button 
                        className="action-btn delete" 
                        title="Revoke Access"
                        onClick={() => handleDelete(admin._id, admin.name)}
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="5" className="empty-table">
                    No Zone Admins found. Create one to get started.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  );
}
