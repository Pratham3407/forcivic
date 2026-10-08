import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import './CityZoneManagement.css';

export default function CityWardManagement() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [wardAdmins, setWardAdmins] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [selectedState, setSelectedState] = useState(user?.stateCode || 'Gujarat');
  const [selectedCity, setSelectedCity] = useState(user?.cityId || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAdmins = async () => {
    setLoading(true);
    setError(null);
    try {
      const stateData = await api.getStates();
      if (stateData && stateData.states) setStates(stateData.states);

      if (selectedState) {
        const cData = await api.getDbCities(selectedState);
        if (cData && cData.cities) setCities(cData.cities);
      }
      const wardData = await api.getAdmins({ role: 'ward_admin' });
      setWardAdmins(Array.isArray(wardData) ? wardData : []);
    } catch (err) {
      console.error('Fetch admins error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load Ward Admins');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, [selectedState]);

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

  const filteredAdmins = wardAdmins.filter(admin => {
    const matchesCity = selectedCity ? admin.cityId === selectedCity : true;
    const query = searchQuery.toLowerCase();
    const matchesSearch = !query || 
      admin.name?.toLowerCase().includes(query) || 
      admin.email?.toLowerCase().includes(query) || 
      admin.adminId?.toLowerCase().includes(query) || 
      admin.department?.toLowerCase().includes(query) ||
      admin.cityId?.toLowerCase().includes(query);
    
    return matchesCity && matchesSearch;
  });

  if (loading && wardAdmins.length === 0) {
    return (
      <Layout>
        <div className="zone-page loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading Ward Administrators...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="zone-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">City Ward Admin Management</h1>
            <p className="page-subtitle">Manage ward administrators and their localized departments.</p>
          </div>
          <div className="header-actions">
            <div className="search-bar" style={{ marginRight: 'auto', display: 'flex', alignItems: 'center', background: '#f5f7fa', padding: '5px 15px', borderRadius: '20px' }}>
              <span className="material-symbols-outlined" style={{ color: '#888', marginRight: '5px' }}>search</span>
              <input 
                type="text" 
                placeholder="Search wards, departments, names..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ border: 'none', background: 'transparent', outline: 'none', width: '250px' }}
              />
            </div>
            {user?.role === 'super_admin' && (
              <>
                <select 
                  className="filter-select" 
                  value={selectedState} 
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedCity('');
                  }}
                  style={{ marginRight: '10px' }}
                >
                  <option value="">-- All States --</option>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select 
                  className="filter-select" 
                  value={selectedCity} 
                  onChange={(e) => setSelectedCity(e.target.value)}
                  style={{ marginRight: '15px' }}
                  disabled={!selectedState}
                >
                  <option value="">-- All Cities --</option>
                  {cities.map(c => <option key={c._id || c} value={c._id || c}>{c.name || c}</option>)}
                </select>
              </>
            )}
            <button className="btn-refresh" onClick={fetchAdmins} title="Refresh List">
              <span className="material-symbols-outlined">refresh</span>
            </button>
            <button className="btn-primary" onClick={() => navigate('/ward-management/create')} style={{ marginRight: '10px' }}>
              <span className="material-symbols-outlined">person_add</span>
              Add Ward Admin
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
                <th>State & City</th>
                <th>Ward & Department</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAdmins.length > 0 ? filteredAdmins.map(admin => (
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
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '12px', color: '#666' }}>{admin.stateCode || 'N/A'}</span>
                      <span style={{ fontWeight: '500' }}>{admin.cityId || 'N/A'}</span>
                    </div>
                  </td>
                  <td>
                    <span className="zone-badge" style={{ backgroundColor: '#e3f2fd', color: '#1565c0' }}>
                      <span className="material-symbols-outlined">business</span>
                      {admin.department}
                    </span>
                  </td>
                  <td>
                    <span className="status-badge available">Active</span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="action-btn" style={{ color: 'var(--color-primary)' }} title="View Workers" onClick={() => navigate(`/workers?wardId=${admin._id}`)}>
                        <span className="material-symbols-outlined">group</span>
                      </button>
                      <button className="action-btn edit" title="Edit Admin" onClick={() => navigate(`/ward-management/edit/${admin._id}`)}>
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
                  <td colSpan="6" className="empty-table">
                    No Ward Admins found. Create one to get started.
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
