import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import './CityZoneManagement.css';

export default function CityZoneManagement() {
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [zoneAdmins, setZoneAdmins] = useState([]);
  const [cityAdmins, setCityAdmins] = useState([]);
  const [wardAdmins, setWardAdmins] = useState([]);
  
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [selectedState, setSelectedState] = useState(user?.stateCode || 'Gujarat');
  const [selectedCity, setSelectedCity] = useState(user?.cityId || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [expandedCities, setExpandedCities] = useState({});
  const [expandedZones, setExpandedZones] = useState({});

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
      
      const [zData, cDataAdmins, wDataAdmins] = await Promise.all([
        api.getAdmins({ role: 'district_admin' }),
        api.getAdmins({ role: 'city_admin' }),
        api.getAdmins({ role: 'ward_admin' })
      ]);
      
      setZoneAdmins(Array.isArray(zData) ? zData : []);
      setCityAdmins(Array.isArray(cDataAdmins) ? cDataAdmins : []);
      setWardAdmins(Array.isArray(wDataAdmins) ? wDataAdmins : []);
      
    } catch (err) {
      console.error('Fetch admins error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load Admins');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, [selectedState]);

  const handleDelete = async (id, name, e) => {
    if (e) e.stopPropagation();
    if (window.confirm(`Are you sure you want to delete ${name}? This will revoke their access completely.`)) {
      try {
        await api.deleteAdmin(id);
        fetchAdmins();
      } catch (err) {
        alert(err instanceof AdminApiError ? err.message : 'Failed to delete admin');
      }
    }
  };
  
  const toggleCity = (cityId) => {
    setExpandedCities(prev => ({ ...prev, [cityId]: !prev[cityId] }));
  };

  const toggleZone = (zoneId, e) => {
    if (e) e.stopPropagation();
    setExpandedZones(prev => ({ ...prev, [zoneId]: !prev[zoneId] }));
  };

  // Grouping logic
  const cityGroups = {};
  
  cityAdmins.forEach(cAdmin => {
    if (!cAdmin.cityId) return;
    if (!cityGroups[cAdmin.cityId]) {
      cityGroups[cAdmin.cityId] = { cityAdmin: cAdmin, zones: {} };
    } else {
      cityGroups[cAdmin.cityId].cityAdmin = cAdmin;
    }
  });

  zoneAdmins.forEach(zAdmin => {
    if (!zAdmin.cityId) return;
    if (!cityGroups[zAdmin.cityId]) {
      cityGroups[zAdmin.cityId] = { cityAdmin: null, zones: {} };
    }
    const zoneKey = zAdmin.zoneId || zAdmin._id;
    if (!cityGroups[zAdmin.cityId].zones[zoneKey]) {
      cityGroups[zAdmin.cityId].zones[zoneKey] = { zoneAdmin: zAdmin, wards: [] };
    } else {
      cityGroups[zAdmin.cityId].zones[zoneKey].zoneAdmin = zAdmin;
    }
  });
  
  wardAdmins.forEach(wAdmin => {
    if (!wAdmin.cityId) return;
    if (!cityGroups[wAdmin.cityId]) {
       cityGroups[wAdmin.cityId] = { cityAdmin: null, zones: {} };
    }
    const zoneKey = wAdmin.zoneId || 'unassigned';
    if (!cityGroups[wAdmin.cityId].zones[zoneKey]) {
      cityGroups[wAdmin.cityId].zones[zoneKey] = { zoneAdmin: null, wards: [] };
    }
    cityGroups[wAdmin.cityId].zones[zoneKey].wards.push(wAdmin);
  });
  
  // Filter the grouped cities based on search/filters
  const filteredCityIds = Object.keys(cityGroups).filter(cityId => {
    const group = cityGroups[cityId];
    const cAdmin = group.cityAdmin;
    
    if (selectedCity && cityId !== selectedCity) return false;
    
    const stateToMatch = cAdmin?.stateCode || Object.values(group.zones)[0]?.zoneAdmin?.stateCode;
    const matchesState = selectedState ? (stateToMatch === selectedState || (selectedState === 'Gujarat' && stateToMatch === 'GJ')) : true;
    if (!matchesState) return false;
    
    const query = searchQuery.toLowerCase();
    if (!query) return true;
    
    if (cAdmin && (
      cAdmin.name?.toLowerCase().includes(query) ||
      cAdmin.email?.toLowerCase().includes(query)
    )) return true;
    
    const hasMatchingZone = Object.values(group.zones).some(zGroup => {
      const z = zGroup.zoneAdmin;
      if (z && (z.name?.toLowerCase().includes(query) || z.email?.toLowerCase().includes(query) || z.adminId?.toLowerCase().includes(query))) return true;
      return zGroup.wards.some(w => w.name?.toLowerCase().includes(query) || w.email?.toLowerCase().includes(query) || w.adminId?.toLowerCase().includes(query));
    });
    
    if (hasMatchingZone) return true;
    
    const cityName = cities.find(c => c._id === cityId)?.name?.toLowerCase() || '';
    if (cityName.includes(query)) return true;
    
    return false;
  });

  if (loading && Object.keys(cityGroups).length === 0) {
    return (
      <Layout>
        <div className="zone-page loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading Hierarchy Data...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="zone-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">City, Zone & Ward Management</h1>
            <p className="page-subtitle">Manage regional administrators hierarchically. Click a City to view Zones, and click a Zone to view Wards.</p>
          </div>
          <div className="header-actions">
            <div className="search-bar" style={{ marginRight: 'auto', display: 'flex', alignItems: 'center', background: '#f5f7fa', padding: '5px 15px', borderRadius: '20px' }}>
              <span className="material-symbols-outlined" style={{ color: '#888', marginRight: '5px' }}>search</span>
              <input 
                type="text" 
                placeholder="Search admins..." 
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
            {user?.role === 'super_admin' ? (
              <button className="btn-primary" onClick={() => navigate('/city-admin-management/create')}>
                <span className="material-symbols-outlined">add</span>
                Add City Admin
              </button>
            ) : (
              <div className="dropdown" style={{ display: 'inline-block', position: 'relative' }}>
                <button className="btn-primary" onClick={(e) => {
                  e.currentTarget.nextSibling.style.display = e.currentTarget.nextSibling.style.display === 'block' ? 'none' : 'block';
                }}>
                  <span className="material-symbols-outlined">add</span>
                  Add Sub-Admin
                </button>
                <div className="dropdown-menu" style={{ display: 'none', position: 'absolute', right: 0, top: '100%', background: 'white', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', zIndex: 10, borderRadius: '8px', overflow: 'hidden', minWidth: '150px' }}>
                  <div style={{ padding: '10px 15px', cursor: 'pointer', borderBottom: '1px solid #eee' }} onClick={() => navigate('/zone-management/create')}>Add Zone Admin</div>
                  <div style={{ padding: '10px 15px', cursor: 'pointer' }} onClick={() => navigate('/ward-management/create')}>Add Ward Admin</div>
                </div>
              </div>
            )}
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
                <th style={{ width: '40px' }}></th>
                <th>Admin ID</th>
                <th>Role & Name</th>
                <th>Geographic Boundary</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCityIds.length > 0 ? filteredCityIds.map(cityId => {
                const group = cityGroups[cityId];
                const cAdmin = group.cityAdmin;
                const cityName = cities.find(c => c._id === cityId)?.name || 'Unknown City';
                const isExpanded = expandedCities[cityId];
                const zoneCount = Object.keys(group.zones).length;
                
                return (
                  <React.Fragment key={`city-${cityId}`}>
                    {/* CITY LEVEL */}
                    <tr 
                      className={`city-group-row ${isExpanded ? 'expanded' : ''}`}
                      onClick={() => toggleCity(cityId)}
                      style={{ cursor: 'pointer', background: isExpanded ? '#f0f4f8' : '#ffffff', borderBottom: isExpanded ? 'none' : '1px solid #eee' }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <span className="material-symbols-outlined" style={{ color: '#0052cc', transition: 'transform 0.2s', transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                          expand_more
                        </span>
                      </td>
                      <td className="fw-600 color-primary">
                        {cAdmin ? cAdmin.adminId : 'N/A'}
                      </td>
                      <td>
                        <div className="admin-contact">
                          <span className="admin-name" style={{ fontSize: '15px', color: '#0052cc' }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '16px', marginRight: '5px', verticalAlign: 'text-bottom' }}>location_city</span>
                            {cAdmin ? cAdmin.name : `${cityName} (No Admin)`}
                          </span>
                          {cAdmin && <span className="admin-email">{cAdmin.email}</span>}
                          <span style={{ fontSize: '12px', color: '#666', marginTop: '2px' }}>
                            {zoneCount} Zone{zoneCount !== 1 ? 's' : ''} defined
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="zone-badge" style={{ background: '#e1e5f2', color: '#333' }}>
                          <span className="material-symbols-outlined">map</span>
                          {cityName} City Border
                        </span>
                      </td>
                      <td>
                        {cAdmin ? <span className="status-badge available">Active</span> : <span className="status-badge inactive">Missing</span>}
                      </td>
                      <td>
                        {cAdmin && (
                          <div className="row-actions" onClick={e => e.stopPropagation()}>
                            <button className="action-btn edit" title="Edit City Admin" onClick={() => navigate(`/city-admin-management/edit/${cAdmin._id}`)}>
                              <span className="material-symbols-outlined">edit</span>
                            </button>
                            <button 
                              className="action-btn delete" 
                              title="Delete City Admin"
                              onClick={(e) => handleDelete(cAdmin._id, cAdmin.name, e)}
                            >
                              <span className="material-symbols-outlined">delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                    
                    {/* ZONE LEVEL */}
                    {isExpanded && Object.entries(group.zones).map(([zoneKey, zGroup]) => {
                      const zAdmin = zGroup.zoneAdmin;
                      const isZoneExpanded = expandedZones[zoneKey];
                      const wardCount = zGroup.wards.length;
                      
                      return (
                        <React.Fragment key={`zone-${zoneKey}`}>
                          <tr 
                            onClick={(e) => toggleZone(zoneKey, e)}
                            style={{ background: '#fafbfc', cursor: 'pointer', borderTop: '1px solid #f0f0f0' }}
                          >
                            <td style={{ textAlign: 'right', paddingRight: '10px' }}>
                              <span className="material-symbols-outlined" style={{ color: '#555', fontSize: '18px', transition: 'transform 0.2s', transform: isZoneExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                                expand_more
                              </span>
                            </td>
                            <td className="fw-600" style={{ color: '#555' }}>
                              {zAdmin ? zAdmin.adminId : 'Unassigned Zone'}
                            </td>
                            <td>
                              <div className="admin-contact">
                                <span className="admin-name">
                                  <span className="material-symbols-outlined" style={{ fontSize: '14px', marginRight: '5px', verticalAlign: 'text-bottom', color: '#777' }}>dashboard</span>
                                  {zAdmin ? zAdmin.name : 'Unknown Zone'}
                                </span>
                                {zAdmin && <span className="admin-email">{zAdmin.email}</span>}
                                <span style={{ fontSize: '11px', color: '#888', marginTop: '2px' }}>
                                  {wardCount} Ward{wardCount !== 1 ? 's' : ''} defined
                                </span>
                              </div>
                            </td>
                            <td>
                              <span className="zone-badge">
                                <span className="material-symbols-outlined">layers</span>
                                {zAdmin?.assignedArea?.startsWith('{') ? 'Zone Polygon' : (zAdmin?.assignedArea || 'Global')}
                              </span>
                            </td>
                            <td>
                              {zAdmin ? <span className="status-badge available">Active</span> : <span className="status-badge inactive">N/A</span>}
                            </td>
                            <td>
                              {zAdmin && (
                                <div className="row-actions" onClick={e => e.stopPropagation()}>
                                  <button className="action-btn edit" title="Edit Zone Admin" onClick={() => navigate(`/zone-management/edit/${zAdmin._id}`)}>
                                    <span className="material-symbols-outlined">edit</span>
                                  </button>
                                  <button 
                                    className="action-btn delete" 
                                    title="Revoke Zone Admin"
                                    onClick={(e) => handleDelete(zAdmin._id, zAdmin.name, e)}
                                  >
                                    <span className="material-symbols-outlined">delete</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                          
                          {/* WARD LEVEL */}
                          {isZoneExpanded && zGroup.wards.map(wAdmin => (
                            <tr key={`ward-${wAdmin._id}`} style={{ background: '#ffffff', borderTop: '1px solid #f8f8f8' }}>
                              <td></td>
                              <td className="fw-600" style={{ paddingLeft: '35px', color: '#888', fontSize: '13px' }}>
                                ↳ {wAdmin.adminId}
                              </td>
                              <td style={{ paddingLeft: '35px' }}>
                                <div className="admin-contact">
                                  <span className="admin-name" style={{ fontSize: '13px' }}>{wAdmin.name}</span>
                                  <span className="admin-email" style={{ fontSize: '11px' }}>{wAdmin.email}</span>
                                </div>
                              </td>
                              <td>
                                <span className="zone-badge" style={{ background: '#f5f5f5', fontSize: '11px' }}>
                                  <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>corporate_fare</span>
                                  Ward Area
                                </span>
                              </td>
                              <td>
                                <span className="status-badge available" style={{ transform: 'scale(0.85)' }}>Active</span>
                              </td>
                              <td>
                                <div className="row-actions">
                                  <button className="action-btn edit" title="Edit Ward Admin" onClick={() => navigate(`/ward-management/edit/${wAdmin._id}`)}>
                                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>edit</span>
                                  </button>
                                  <button 
                                    className="action-btn delete" 
                                    title="Revoke Ward Admin"
                                    onClick={(e) => handleDelete(wAdmin._id, wAdmin.name, e)}
                                  >
                                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>delete</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          
                          {isZoneExpanded && zGroup.wards.length === 0 && (
                            <tr style={{ background: '#ffffff' }}>
                              <td></td>
                              <td colSpan="5" style={{ padding: '10px 10px 10px 35px', color: '#999', fontStyle: 'italic', fontSize: '13px' }}>
                                No Wards created in this Zone yet.
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    
                    {/* Empty State for Zones */}
                    {isExpanded && zoneCount === 0 && (
                      <tr style={{ background: '#fafbfc' }}>
                        <td></td>
                        <td colSpan="5" style={{ padding: '20px', color: '#777', fontStyle: 'italic' }}>
                          No zones have been divided for {cityName} yet. Click "Add Admin" to set them up.
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              }) : (
                <tr>
                  <td colSpan="6" className="empty-table">
                    No City, Zone, or Ward Admins found matching your filters.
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
