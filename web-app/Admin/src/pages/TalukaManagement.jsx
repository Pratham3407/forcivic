import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import './TalukaManagement.css';

export default function TalukaManagement() {
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    assignedArea: '',
    phone: '',
  });

  const fetchAdmins = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdmins({ role: 'district_admin' });
      setAdmins(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Fetch admins error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load Taluka Admins');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.createAdmin({
        ...formData,
        role: 'district_admin',
        department: 'Taluka Administration'
      });
      setShowModal(false);
      setFormData({ name: '', email: '', password: '', assignedArea: '', phone: '' });
      fetchAdmins();
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : 'Failed to create Taluka Admin');
    } finally {
      setSaving(false);
    }
  };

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
        <div className="taluka-page loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading Taluka Administrators...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="taluka-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">Taluka Admin Management</h1>
            <p className="page-subtitle">Manage regional administrators and their geographical zones.</p>
          </div>
          <div className="header-actions">
            <button className="btn-refresh" onClick={fetchAdmins} title="Refresh List">
              <span className="material-symbols-outlined">refresh</span>
            </button>
            <button className="btn-primary" onClick={() => setShowModal(true)}>
              <span className="material-symbols-outlined">person_add</span>
              Add Taluka Admin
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
                      {admin.assignedArea || 'Global'}
                    </span>
                  </td>
                  <td>
                    <span className="status-badge available">Active</span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="action-btn edit" title="Edit Admin">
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
                    No Taluka Admins found. Create one to get started.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-container">
            <div className="modal-header">
              <h2>Create New Taluka Admin</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <form onSubmit={handleCreate} className="modal-form">
              <div className="form-group">
                <label>Full Name *</label>
                <input required type="text" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g. Rahul Sharma" />
              </div>
              
              <div className="form-group">
                <label>Email Address *</label>
                <input required type="email" name="email" value={formData.email} onChange={handleInputChange} placeholder="admin@forcivic.gov.in" />
              </div>

              <div className="form-group">
                <label>Temporary Password *</label>
                <input required type="password" name="password" value={formData.password} onChange={handleInputChange} placeholder="••••••••" minLength="6" />
              </div>

              <div className="form-group">
                <label>Assigned Zone (Taluka) *</label>
                <input required type="text" name="assignedArea" value={formData.assignedArea} onChange={handleInputChange} placeholder="e.g. Market Char Rasta" />
              </div>

              <div className="form-group">
                <label>Contact Number</label>
                <input type="text" name="phone" value={formData.phone} onChange={handleInputChange} placeholder="+91 98765 43210" />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-save" disabled={saving}>
                  {saving ? 'Creating...' : 'Create Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
