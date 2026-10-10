import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import './ZoneAdminForm.css';
import { MapContainer, TileLayer, GeoJSON, Tooltip } from 'react-leaflet';

export default function WardAdminForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const { user } = useAuth();

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  
  const [zones, setZones] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const defaultState = (user?.stateCode?.toUpperCase() === 'GJ' ? 'Gujarat' : user?.stateCode) || 'Gujarat';
  const [selectedState, setSelectedState] = useState(defaultState);
  const [selectedCity, setSelectedCity] = useState(user?.cityId || '');

  const [formData, setFormData] = useState({
    adminId: 'WARD-' + Math.floor(1000 + Math.random() * 9000),
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    photoUrl: '',
    department: 'Electricity',
    cityId: '',
    wardName: '',
    zoneIds: []
  });

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const stateData = await api.getStates();
        if (stateData && stateData.states) setStates(stateData.states);

        if (selectedState) {
          const cData = await api.getCities(selectedState);
          if (cData && cData.cities) setCities(cData.cities);
        }

        const [allDistrictAdmins, allWardAdmins] = await Promise.all([
          api.getAdmins({ role: 'district_admin' }),
          api.getAdmins({ role: 'ward_admin' })
        ]);
        
        setZones(allDistrictAdmins);

        if (isEditMode) {
          const admin = allWardAdmins.find(a => a._id === id);
          if (!admin) throw new Error("Ward Admin not found");
          
          if (admin.stateCode) {
            const adminState = admin.stateCode.toUpperCase() === 'GJ' ? 'Gujarat' : admin.stateCode;
            setSelectedState(adminState);
          }
          if (admin.cityId) {
            setSelectedCity(admin.cityId);
          }
          
          setFormData({
            adminId: admin.adminId || '',
            name: admin.name || '',
            email: admin.email || '',
            password: '',
            confirmPassword: '',
            phone: admin.phone || '',
            photoUrl: admin.avatarUrl || admin.profilePhoto || admin.photoUrl || '',
            department: admin.department || 'Electricity',
            cityId: admin.cityId || '',
            wardName: admin.wardName || '',
            zoneIds: admin.zoneIds || []
          });
        }
      } catch (err) {
        setError(err instanceof AdminApiError ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    fetchInitialData();
  }, [id, isEditMode, selectedState]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const filteredZones = zones.filter(z => selectedCity ? z.cityId === selectedCity : true);

  const handleZoneToggle = (zoneId, cityId) => {
    setFormData(prev => {
       const has = prev.zoneIds.includes(zoneId);
       const newZones = has ? prev.zoneIds.filter(id => id !== zoneId) : [...prev.zoneIds, zoneId];
       return {
         ...prev,
         zoneIds: newZones,
         cityId: newZones.length === 1 ? cityId : prev.cityId
       };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (formData.password && formData.password !== formData.confirmPassword) {
      alert("Passwords do not match!");
      return;
    }
    if (formData.zoneIds.length === 0) {
      alert("Please select at least one Zone from the map.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...formData,
        cityId: selectedCity || formData.cityId,
        role: 'ward_admin',
        avatarUrl: formData.photoUrl
      };
      
      if (!isEditMode) {
        payload.stateCode = selectedState;
      }
      
      if (isEditMode && !formData.password) {
        delete payload.password;
        delete payload.confirmPassword;
      }

      if (isEditMode) {
        await api.updateAdmin(id, payload);
      } else {
        await api.createAdmin(payload);
      }
      navigate('/ward-management');
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : `Failed to ${isEditMode ? 'update' : 'create'} Ward Admin`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="form-page loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading Profile Data...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="form-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">{isEditMode ? 'Edit Ward Admin Profile' : 'Create New Ward Admin'}</h1>
            <p className="page-subtitle">Configure credentials, department, and assign pre-existing Zones.</p>
          </div>
          <div className="header-actions">
            <button className="btn-cancel-header" onClick={() => navigate('/ward-management')}>
              Cancel
            </button>
          </div>
        </header>

        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="split-layout-form">
          <div className="form-section details-section">
            <h2 className="section-title">Admin Details</h2>
            
            <div className="form-group photo-upload">
              <label>Profile Photo</label>
              <div className="photo-input-wrapper">
                <div className="photo-preview">
                  {formData.photoUrl ? (
                    <img src={formData.photoUrl} alt="Profile" />
                  ) : (
                    <span className="material-symbols-outlined">person</span>
                  )}
                </div>
                <input type="file" id="photo-upload-input" accept="image/*" onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      setFormData(prev => ({ ...prev, photoUrl: reader.result }));
                    };
                    reader.readAsDataURL(e.target.files[0]);
                  }
                }} style={{ display: 'none' }} />
                <label htmlFor="photo-upload-input" className="btn-upload-photo">
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>upload</span> Upload Photo
                </label>
              </div>
            </div>

            <div className="form-group">
              <label>Admin ID (Auto-Generated)</label>
              <input type="text" name="adminId" value={formData.adminId} readOnly className="readonly-input" />
            </div>

            <div className="form-group">
              <label>Full Name *</label>
              <input required type="text" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g. Rahul Sharma" />
            </div>
            
            <div className="form-group">
              <label>Email Address *</label>
              <input required type="email" name="email" value={formData.email} onChange={handleInputChange} placeholder="wardadmin@forcivic.gov.in" />
            </div>

            <div className="form-group">
              <label>Contact Number</label>
              <input type="text" name="phone" value={formData.phone} onChange={handleInputChange} placeholder="+91 98765 43210" />
            </div>

            <h2 className="section-title" style={{ marginTop: '24px' }}>Ward Configuration</h2>

            <div className="form-group">
              <label>Ward Name *</label>
              <input required type="text" name="wardName" value={formData.wardName} onChange={handleInputChange} placeholder="e.g. Electricity Ward (North)" />
            </div>

            <div className="form-group">
              <label>Department *</label>
              <select required name="department" value={formData.department} onChange={handleInputChange} className="filter-select">
                <option value="Electricity">Electricity (e.g. MGVCL)</option>
                <option value="Water Supply">Water Supply & Sewerage</option>
                <option value="Sanitation">Sanitation & Solid Waste</option>
                <option value="PWD / Roads">Public Works (PWD) / Roads</option>
                <option value="Health">Public Health</option>
              </select>
            </div>

            <div className="form-group" style={{ display: 'flex', gap: '15px' }}>
              <div style={{ flex: 1 }}>
                <label>Country *</label>
                <input type="text" value="India" readOnly className="readonly-input" />
              </div>
              <div style={{ flex: 1 }}>
                <label>State *</label>
                <select 
                  required 
                  value={selectedState} 
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedCity('');
                  }} 
                  className="filter-select"
                  disabled={isEditMode || user?.role === 'city_admin'}
                  title={isEditMode ? "State cannot be modified once Ward Admin profile is created" : (user?.role === 'city_admin' ? "State is fixed to City Admin jurisdiction" : "")}
                >
                  <option value="">-- Select State --</option>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>City Filter (For Map) *</label>
              <select 
                required 
                value={selectedCity} 
                onChange={(e) => setSelectedCity(e.target.value)} 
                className="filter-select" 
                disabled={!selectedState || isEditMode || (user?.role === 'city_admin' && Boolean(user?.cityId))}
                title={isEditMode ? "City cannot be modified once Ward Admin profile is created" : (user?.role === 'city_admin' ? "City is fixed to City Admin jurisdiction" : "")}
              >
                <option value="">-- Select City --</option>
                {cities.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label>{isEditMode ? 'New Password (Optional)' : 'Enter Password *'}</label>
              <div className="password-wrapper">
                <input required={!isEditMode} type={showPassword ? 'text' : 'password'} name="password" value={formData.password} onChange={handleInputChange} placeholder="••••••••" minLength="6" />
                <span className="material-symbols-outlined toggle-icon" onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </div>
            </div>

            <div className="form-group">
              <label>{isEditMode ? 'Confirm New Password' : 'Confirm Password *'}</label>
              <div className="password-wrapper">
                <input required={!isEditMode && !!formData.password} type={showConfirmPassword ? 'text' : 'password'} name="confirmPassword" value={formData.confirmPassword} onChange={handleInputChange} placeholder="••••••••" minLength="6" />
                <span className="material-symbols-outlined toggle-icon" onClick={() => setShowConfirmPassword(!showConfirmPassword)}>
                  {showConfirmPassword ? 'visibility_off' : 'visibility'}
                </span>
              </div>
            </div>

          </div>

          <div className="form-section map-section">
            <h2 className="section-title">Zone Assignment</h2>
            <p className="section-hint">Select one or more existing Zones on the map that this Ward Admin will cover for their department.</p>
            
            <div className="map-container-wrapper" style={{ height: '400px' }}>
              <MapContainer center={[22.3072, 73.1812]} zoom={12} style={{ height: '100%', width: '100%' }}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                
                {filteredZones.map(z => {
                  if (!z.assignedArea?.startsWith('{') || !z.zoneId) return null;
                  const isSelected = formData.zoneIds.includes(z.zoneId);
                  
                  return (
                    <GeoJSON 
                      key={z.zoneId} 
                      data={JSON.parse(z.assignedArea)} 
                      style={{ 
                        color: isSelected ? '#16a34a' : '#3b82f6', 
                        weight: isSelected ? 4 : 2, 
                        fillOpacity: isSelected ? 0.4 : 0.1,
                        dashArray: isSelected ? '' : '5, 5'
                      }}
                      eventHandlers={{
                        click: () => handleZoneToggle(z.zoneId, z.cityId)
                      }}
                    >
                      <Tooltip sticky>{z.name || `Zone ${z.zoneId}`} {isSelected ? '(Selected)' : '(Click to select)'}</Tooltip>
                    </GeoJSON>
                  );
                })}
              </MapContainer>
            </div>
            
            <div style={{ marginTop: '15px' }}>
              <label style={{ fontSize: '14px', fontWeight: 'bold' }}>Selected Zones: {formData.zoneIds.length}</label>
              <ul style={{ listStyleType: 'none', padding: 0, marginTop: '8px', maxHeight: '100px', overflowY: 'auto' }}>
                {formData.zoneIds.map(zid => {
                   const zObj = zones.find(z => z.zoneId === zid);
                   return <li key={zid} style={{ padding: '5px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '4px', marginBottom: '5px' }}>{zObj ? zObj.name : zid}</li>
                })}
                {formData.zoneIds.length === 0 && <li style={{ color: '#ef4444', fontSize: '13px' }}>No zones selected yet. Please click on the map.</li>}
              </ul>
            </div>
            
            <div className="form-actions-footer" style={{ marginTop: 'auto' }}>
              <button type="submit" className="btn-save-large" disabled={saving}>
                {saving ? (isEditMode ? 'Saving...' : 'Creating...') : (isEditMode ? 'Save Ward Admin' : 'Create Ward Admin')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Layout>
  );
}
