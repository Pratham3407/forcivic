import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import './ZoneAdminForm.css';
import { MapContainer, TileLayer, FeatureGroup, useMap, GeoJSON } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet-draw';

function EditControl({ onCreated }) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    const drawnItems = new L.FeatureGroup();
    map.addLayer(drawnItems);

    const drawControl = new L.Control.Draw({
      position: 'topright',
      edit: { featureGroup: drawnItems },
      draw: {
        polygon: true,
        polyline: false,
        rectangle: false,
        circle: false,
        marker: false,
        circlemarker: false,
      }
    });

    map.addControl(drawControl);

    const handleCreated = (e) => {
      drawnItems.addLayer(e.layer);
      if (onCreated) onCreated(e);
    };

    map.on(L.Draw.Event.CREATED, handleCreated);

    return () => {
      map.removeControl(drawControl);
      map.removeLayer(drawnItems);
      map.off(L.Draw.Event.CREATED, handleCreated);
    };
  }, [map, onCreated]);

  return null;
}

export default function ZoneAdminForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const { user } = useAuth();
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otherZones, setOtherZones] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [selectedState, setSelectedState] = useState(user?.stateCode || 'Gujarat');

  const [formData, setFormData] = useState({
    adminId: 'ZONE-' + Math.floor(1000 + Math.random() * 9000),
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    assignedArea: '',
    phone: '',
    photoUrl: '',
    cityId: user?.cityId || '',
  });

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const allAdmins = await api.getAdmins({ role: 'district_admin' });
        
        // Filter out the current admin if editing, to show OTHER zones
        const stateData = await api.getStates();
        if (stateData && stateData.states) setStates(stateData.states);

        if (selectedState) {
          const cData = await api.getCities(selectedState);
          if (cData && cData.cities) {
            setCities(cData.cities);
          }
        }

        const others = allAdmins.filter(a => a._id !== id && a.assignedArea?.startsWith('{'));
        setOtherZones(others);

        if (isEditMode) {
          const admin = allAdmins.find(a => a._id === id);
          if (!admin) throw new Error("Admin not found");
          
          setFormData({
            adminId: admin.adminId || '',
            name: admin.name || '',
            email: admin.email || '',
            password: '',
            confirmPassword: '',
            assignedArea: admin.assignedArea || '',
            phone: admin.phone || '',
            photoUrl: admin.profilePhoto || '',
            cityId: admin.cityId || '',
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

  const handleSave = async (e) => {
    e.preventDefault();
    if (formData.password && formData.password !== formData.confirmPassword) {
      alert("Passwords do not match!");
      return;
    }
    if (!formData.cityId) {
      alert("Please select a City.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...formData,
        stateCode: selectedState,
        role: 'district_admin',
        department: 'Zone Administration',
        profilePhoto: formData.photoUrl
      };
      
      if (isEditMode && !formData.password) {
        delete payload.password;
        delete payload.confirmPassword;
      }

      if (isEditMode) {
        await api.updateAdmin(id, payload);
      } else {
        await api.createAdmin(payload);
      }
      navigate('/zone-management');
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : `Failed to ${isEditMode ? 'update' : 'create'} Zone Admin`);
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
            <h1 className="page-title">{isEditMode ? 'Edit Zone Minister Profile' : 'Create New Zone Minister'}</h1>
            <p className="page-subtitle">Configure credentials and define geographic jurisdiction.</p>
          </div>
          <div className="header-actions">
            <button className="btn-cancel-header" onClick={() => navigate('/zone-management')}>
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
          {/* Left Column: Details */}
          <div className="form-section details-section">
            <h2 className="section-title">Minister Credentials</h2>
            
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
                    const url = URL.createObjectURL(e.target.files[0]);
                    setFormData(prev => ({ ...prev, photoUrl: url }));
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

            <div className="form-group" style={{ display: 'flex', gap: '15px' }}>
              <div style={{ flex: 1 }}>
                <label>Country *</label>
                <input type="text" value="India" readOnly className="readonly-input" />
              </div>
              <div style={{ flex: 1 }}>
                <label>State *</label>
                <select required value={selectedState} onChange={(e) => {
                  setSelectedState(e.target.value);
                  setFormData(prev => ({ ...prev, cityId: '' }));
                }} className="filter-select">
                  <option value="">-- Select State --</option>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>City *</label>
              <select required name="cityId" value={formData.cityId} onChange={handleInputChange} className="filter-select" disabled={!selectedState}>
                <option value="">-- Select City --</option>
                {cities.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            
            <div className="form-group">
              <label>Email Address *</label>
              <input required type="email" name="email" value={formData.email} onChange={handleInputChange} placeholder="admin@forcivic.gov.in" />
            </div>

            <div className="form-group">
              <label>Contact Number</label>
              <input type="text" name="phone" value={formData.phone} onChange={handleInputChange} placeholder="+91 98765 43210" />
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

          {/* Right Column: Map */}
          <div className="form-section map-section">
            <h2 className="section-title">Geographic Jurisdiction</h2>
            <p className="section-hint">Draw a polygon around the area this minister will manage. Red zones are already assigned.</p>
            
            <div className="map-container-wrapper">
              <MapContainer center={[22.3072, 73.1812]} zoom={12} style={{ height: '100%', width: '100%' }}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                
                {/* Render OTHER zones in red to prevent overlap */}
                {otherZones.map((admin, idx) => (
                  <GeoJSON 
                    key={admin._id || idx} 
                    data={JSON.parse(admin.assignedArea)} 
                    style={{ color: '#ff4444', weight: 2, fillOpacity: 0.15, dashArray: '5, 5' }}
                  />
                ))}

                {/* If editing and has existing polygon, render it so they can see it */}
                {isEditMode && formData.assignedArea?.startsWith('{') && (
                  <GeoJSON 
                    key={`current-${formData.adminId}`}
                    data={JSON.parse(formData.assignedArea)} 
                    style={{ color: 'var(--color-primary)', weight: 3, fillOpacity: 0.2 }}
                  />
                )}

                <FeatureGroup>
                  <EditControl
                    onCreated={(e) => {
                      const layer = e.layer;
                      const geojson = layer.toGeoJSON();
                      setFormData(prev => ({ ...prev, assignedArea: JSON.stringify(geojson.geometry) }));
                    }}
                  />
                </FeatureGroup>
              </MapContainer>
            </div>
            
            {formData.assignedArea && formData.assignedArea.startsWith('{') && (
              <div className="geofence-status success">
                <span className="material-symbols-outlined">check_circle</span> Geographic boundary captured
              </div>
            )}
            {!formData.assignedArea.startsWith('{') && (
               <input type="hidden" name="assignedArea" value={formData.assignedArea} required />
            )}
            
            <div className="form-actions-footer">
              <button type="submit" className="btn-save-large" disabled={saving}>
                {saving ? (isEditMode ? 'Saving...' : 'Creating...') : (isEditMode ? 'Save Minister Profile' : 'Create Minister')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Layout>
  );
}
