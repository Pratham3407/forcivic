import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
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

function MapBoundsFitter({ geojsonStr }) {
  const map = useMap();
  useEffect(() => {
    if (!geojsonStr || !geojsonStr.startsWith('{')) return;
    try {
      const geojson = JSON.parse(geojsonStr);
      const layer = L.geoJSON(geojson);
      map.fitBounds(layer.getBounds(), { padding: [20, 20] });
    } catch (e) {
      console.error("Failed to fit bounds:", e);
    }
  }, [geojsonStr, map]);
  return null;
}

export default function CityAdminForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otherZones, setOtherZones] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [selectedState, setSelectedState] = useState('Gujarat');

  const [loadingBoundary, setLoadingBoundary] = useState(false);

  const [formData, setFormData] = useState({
    adminId: 'CITY-' + Math.floor(1000 + Math.random() * 9000),
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    assignedArea: '',
    cityId: '',
    phone: '',
    photoUrl: '',
  });

  const fetchCityBoundary = async (cityName, stateName) => {
    if (!cityName) return;
    try {
      setLoadingBoundary(true);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(cityName)}&state=${encodeURIComponent(stateName)}&country=India&polygon_geojson=1&format=json`);
      const data = await res.json();
      if (data && data.length > 0) {
        let match = data.find(item => item.geojson && (item.geojson.type === 'Polygon' || item.geojson.type === 'MultiPolygon'));
        
        // Fallback: If OSM only has a point node for this city, create a polygon from its bounding box
        if (!match && data[0].boundingbox) {
          match = data[0];
          const [minLat, maxLat, minLon, maxLon] = match.boundingbox.map(Number);
          match.geojson = {
            type: 'Polygon',
            coordinates: [[
              [minLon, minLat],
              [maxLon, minLat],
              [maxLon, maxLat],
              [minLon, maxLat],
              [minLon, minLat]
            ]]
          };
        }

        if (match && match.geojson) {
          setFormData(prev => ({ ...prev, assignedArea: JSON.stringify(match.geojson) }));
        } else {
          alert(`Could not find an exact map boundary polygon for ${cityName} automatically.`);
          setFormData(prev => ({ ...prev, assignedArea: '' }));
        }
      } else {
        alert(`No geographic data found for ${cityName} in dictionary.`);
        setFormData(prev => ({ ...prev, assignedArea: '' }));
      }
    } catch (e) {
      console.error(e);
      alert('Failed to fetch boundary from dictionary.');
    } finally {
      setLoadingBoundary(false);
    }
  };

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const stateData = await api.getStates();
        if (stateData && stateData.states) setStates(stateData.states);

        if (selectedState) {
          const cData = await api.getCities(selectedState);
          if (cData && cData.cities) {
            setCities(cData.cities);
          }
        }

        const allAdmins = await api.getAdmins({ role: 'city_admin' });
        // Filter out the current admin if editing, to show OTHER zones
        const others = allAdmins.filter(a => a._id !== id && a.assignedArea?.startsWith('{'));
        setOtherZones(others);

        if (isEditMode) {
          const admin = allAdmins.find(a => a._id === id);
          if (!admin) throw new Error("Admin not found");
          
          let stateName = selectedState;
          if (admin.stateCode) {
            stateName = admin.stateCode.toUpperCase() === 'GJ' ? 'Gujarat' : admin.stateCode;
            setSelectedState(stateName);
          }
          
          let mappedCityId = admin.cityId || '';
          if (stateName && admin.cityId) {
            try {
              const dbCitiesRes = await api.getDbCities(stateName);
              if (dbCitiesRes && dbCitiesRes.cities) {
                const dbCity = dbCitiesRes.cities.find(c => c._id === admin.cityId);
                if (dbCity) mappedCityId = dbCity.name;
              }
            } catch (err) {
              console.warn("Could not map db city ID to name", err);
            }
          }
          
          setFormData({
            adminId: admin.adminId || '',
            name: admin.name || '',
            email: admin.email || '',
            password: '',
            confirmPassword: '',
            assignedArea: admin.assignedArea || '',
            cityId: mappedCityId,
            phone: admin.phone || '',
            photoUrl: admin.profilePhoto || '',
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
    setSaving(true);
    try {
      const payload = {
        ...formData,
        role: 'city_admin',
        department: 'City Administration',
        profilePhoto: formData.photoUrl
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
      navigate('/zone-management');
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : `Failed to ${isEditMode ? 'update' : 'create'} City Admin`);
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
            <h1 className="page-title">{isEditMode ? 'Edit City Admin Profile' : 'Create New City Admin'}</h1>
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
            <h2 className="section-title">City Admin Credentials</h2>
            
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
            
            <div className="form-group">
              <label>Email Address *</label>
              <input required type="email" name="email" value={formData.email} onChange={handleInputChange} placeholder="admin@forcivic.gov.in" />
            </div>

            <div className="form-group">
              <label>Contact Number</label>
              <input type="text" name="phone" value={formData.phone} onChange={handleInputChange} placeholder="+91 98765 43210" />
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
                    setFormData(prev => ({ ...prev, cityId: '' }));
                  }} 
                  className="filter-select"
                  disabled={isEditMode}
                  title={isEditMode ? "State cannot be modified once City Admin profile is created" : ""}
                >
                  <option value="">-- Select State --</option>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Assign to City *</label>
              <select name="cityId" value={formData.cityId} onChange={(e) => {
                handleInputChange(e);
                if (!isEditMode && e.target.value) fetchCityBoundary(e.target.value, selectedState);
              }} required className="filter-select" disabled={!selectedState || isEditMode}>
                <option value="">Select City</option>
                {cities.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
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

          {/* Right Column: Map */}
          <div className="form-section map-section">
            <h2 className="section-title">Geographic Jurisdiction</h2>
            <p className="section-hint">The boundaries are automatically fetched, but you can use the drawing tool to manually redraw or perfect them if needed.</p>
            
            <div style={{ marginBottom: '15px' }}>
              <label className="upload-geojson-btn" style={{ cursor: 'pointer', fontSize: '13px', padding: '8px 12px', display: 'inline-flex', alignItems: 'center', background: '#e1e5f2', color: '#1a365d', borderRadius: '4px', fontWeight: '500' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '16px', marginRight: '6px' }}>upload_file</span>
                Upload Official Govt. GeoJSON File
                <input type="file" accept=".json,.geojson" style={{ display: 'none' }} onChange={(e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (event) => {
                    try {
                      const geojson = JSON.parse(event.target.result);
                      let features = geojson.features || (geojson.type === 'Feature' ? [geojson] : []);
                      
                      if (geojson.type === 'GeometryCollection') {
                        features = geojson.geometries.map(geom => ({ type: 'Feature', geometry: geom }));
                      } else if (['Polygon', 'MultiPolygon'].includes(geojson.type)) {
                        features = [{ type: 'Feature', geometry: geojson }];
                      }

                      if (features.length === 0) {
                        alert("No valid Polygon features found in GeoJSON");
                        return;
                      }
                      
                      const geom = features[0].geometry;
                      
                      if (geom.type === 'Polygon' || geom.type === 'MultiPolygon') {
                        setFormData(prev => ({ ...prev, assignedArea: JSON.stringify(geom) }));
                      } else {
                        alert("The file does not contain a valid Polygon geometry.");
                      }
                    } catch (err) {
                      alert("Invalid GeoJSON file formatting.");
                    }
                  };
                  reader.readAsText(file);
                }} />
              </label>
            </div>
            
            <div className="map-container-wrapper">
              {loadingBoundary && (
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(255,255,255,0.7)', zIndex: 1000, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <span className="material-symbols-outlined spinner" style={{ fontSize: '32px', color: 'var(--color-primary)' }}>sync</span>
                  <p style={{ marginTop: '10px', fontWeight: '500' }}>Fetching boundaries from dictionary...</p>
                </div>
              )}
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

                {/* Always render the current assignedArea if it exists */}
                {formData.assignedArea?.startsWith('{') && (
                  <>
                    <GeoJSON 
                      key={`current-${formData.adminId}-${formData.assignedArea.length}`}
                      data={JSON.parse(formData.assignedArea)} 
                      style={{ color: 'var(--color-primary)', weight: 3, fillOpacity: 0.2 }}
                    />
                    <MapBoundsFitter geojsonStr={formData.assignedArea} />
                  </>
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
                <span className="material-symbols-outlined">check_circle</span> Geographic dictionary boundary successfully loaded
              </div>
            )}
            {!formData.assignedArea.startsWith('{') && (
               <input type="hidden" name="assignedArea" value={formData.assignedArea} required />
            )}
            
            <div className="form-actions-footer">
              <button type="submit" className="btn-save-large" disabled={saving}>
                {saving ? (isEditMode ? 'Saving...' : 'Creating...') : (isEditMode ? 'Save Admin Profile' : 'Create Admin')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Layout>
  );
}
