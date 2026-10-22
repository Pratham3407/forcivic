import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import './ZoneAdminForm.css';
import { MapContainer, TileLayer, FeatureGroup, useMap, GeoJSON } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet-draw';
import * as turf from '@turf/turf';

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
  const [searchParams] = useSearchParams();
  const assignZoneId = searchParams.get('zoneId') || '';
  const isEditMode = Boolean(id);
  const isAssignmentMode = !isEditMode && Boolean(assignZoneId);

  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  
  const { user } = useAuth();
  
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const defaultState = (user?.stateCode?.toUpperCase() === 'GJ' ? 'Gujarat' : user?.stateCode) || 'Gujarat';
  const [selectedState, setSelectedState] = useState(defaultState);
  const [selectedCityId, setSelectedCityId] = useState(user?.cityId || '');
  
  const [numZones, setNumZones] = useState(1);
  const [autoZones, setAutoZones] = useState([]);
  
  // Single form data for Edit Mode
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

  const [multiForms, setMultiForms] = useState([]);

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const stateData = await api.getStates();
        if (stateData && stateData.states) setStates(stateData.states);

        if (selectedState) {
          // Use db-cities to get actual ObjectIds
          const cData = await api.getDbCities(selectedState);
          if (cData && cData.cities) {
            setCities(cData.cities);
          }
        }

        if (isEditMode) {
          const allAdmins = await api.getAdmins({ role: 'district_admin', includeArea: 'true' });
          const admin = allAdmins.find(a => a._id === id);
          if (!admin) throw new Error("Admin not found");
          
          if (admin.stateCode) {
            const adminState = admin.stateCode.toUpperCase() === 'GJ' ? 'Gujarat' : admin.stateCode;
            setSelectedState(adminState);
          }
          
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
          setSelectedCityId(admin.cityId || '');
        } else if (isAssignmentMode) {
          const availableZones = await api.getAdmins({
            role: 'district_admin',
            includeUnassignedZones: 'true',
          });
          const zone = (availableZones || []).find(
            (entry) => String(entry.zoneId) === assignZoneId && entry.zoneStatus === 'unassigned'
          );
          if (!zone) throw new Error('The selected Zone is unavailable or already assigned');
          setSelectedCityId(String(zone.cityId));
          setFormData((previous) => ({ ...previous, cityId: String(zone.cityId) }));
          initMultiForms(1);
        } else {
          // Initialize empty multiForms
          initMultiForms(1);
        }
      } catch (err) {
        setError(err instanceof AdminApiError ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    fetchInitialData();
  }, [id, isEditMode, selectedState, isAssignmentMode, assignZoneId]);

  const initMultiForms = (count) => {
    const forms = [];
    for(let i=0; i<count; i++) {
      forms.push({
        id: i,
        adminId: 'ZONE-' + Math.floor(1000 + Math.random() * 9000) + '-' + i,
        name: `Zone ${i+1} Admin`,
        email: `zone${i+1}@forcivic.gov.in`,
        password: '',
        assignedArea: '',
        phone: '',
      });
    }
    setMultiForms(forms);
  };

  const handleNumZonesChange = (e) => {
    const val = parseInt(e.target.value);
    setNumZones(val);
    initMultiForms(val);
    setAutoZones([]);
  };

  const handleMultiInputChange = (index, field, value) => {
    const updated = [...multiForms];
    updated[index][field] = value;
    setMultiForms(updated);
  };

  const handleAutoDivide = async () => {
    if (!selectedCityId) {
      alert("Please select a City first!");
      return;
    }
    try {
      const city = await api.getCityPolygon(selectedCityId);
      if (!city.boundary) {
        alert("This city does not have a GIS boundary in the database.");
        return;
      }
      
      const cityFeature = turf.feature(city.boundary);
      
      if (numZones === 1) {
        setAutoZones([city.boundary]);
        const updated = [...multiForms];
        updated[0].assignedArea = JSON.stringify(city.boundary);
        setMultiForms(updated);
        return;
      }

      // Math Split: Bounding Box slices
      const bbox = turf.bbox(cityFeature);
      const [minX, minY, maxX, maxY] = bbox;
      const width = maxX - minX;
      const sliceWidth = width / numZones;
      
      const slices = [];
      const updatedForms = [...multiForms];

      for(let i = 0; i < numZones; i++) {
        const sliceMinX = minX + (i * sliceWidth);
        const sliceMaxX = minX + ((i + 1) * sliceWidth);
        const strip = turf.bboxPolygon([sliceMinX, minY, sliceMaxX, maxY]);
        
        try {
          const intersection = turf.intersect(turf.featureCollection([cityFeature, strip]));
          if (intersection) {
            slices.push(intersection.geometry);
            updatedForms[i].assignedArea = JSON.stringify(intersection.geometry);
          } else {
            slices.push(strip.geometry);
            updatedForms[i].assignedArea = JSON.stringify(strip.geometry);
          }
        } catch(e) {
          console.warn("Intersection failed", e);
          slices.push(strip.geometry);
          updatedForms[i].assignedArea = JSON.stringify(strip.geometry);
        }
      }
      
      setAutoZones(slices);
      setMultiForms(updatedForms);

    } catch (err) {
      console.error(err);
      alert("Failed to auto-divide map: " + err.message);
    }
  };

  const fileInputRef = useRef(null);

  const handleGeoJsonUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const geojson = JSON.parse(event.target.result);
        let features = geojson.features || (geojson.type === 'Feature' ? [geojson] : []);
        
        // If it's a raw geometry or GeometryCollection
        if (geojson.type === 'GeometryCollection') {
          features = geojson.geometries.map(geom => ({ type: 'Feature', geometry: geom }));
        } else if (['Polygon', 'MultiPolygon'].includes(geojson.type)) {
          features = [{ type: 'Feature', geometry: geojson }];
        }

        if (features.length === 0) {
          throw new Error("No valid Polygon features found in GeoJSON");
        }

        if (features.length > 5) {
          alert("Warning: GeoJSON contains more than 5 zones. Only the first 5 will be imported.");
          features = features.slice(0, 5);
        }

        setNumZones(features.length);
        
        const forms = [];
        const slices = [];
        
        features.forEach((feature, i) => {
          slices.push(feature.geometry);
          forms.push({
            id: i,
            adminId: 'ZONE-' + Math.floor(1000 + Math.random() * 9000) + '-' + i,
            name: feature.properties?.name || feature.properties?.Name || `Zone ${i+1} Admin`,
            email: `zone${i+1}@forcivic.gov.in`,
            password: '',
            assignedArea: JSON.stringify(feature.geometry),
            phone: '',
          });
        });

        setAutoZones(slices);
        setMultiForms(forms);
      } catch (err) {
        alert("Invalid GeoJSON file: " + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = null;
  };

  const handleSaveBatch = async (e) => {
    e.preventDefault();
    if (!selectedCityId) {
      alert("Please select a City.");
      return;
    }

    setSaving(true);
    try {
      if (isAssignmentMode) {
        const form = multiForms[0];
        if (!form || !form.name || !form.email || !form.password) {
          alert('Name, email, and password are required.');
          setSaving(false);
          return;
        }
        await api.createAdmin({
          ...form,
          role: 'district_admin',
          cityId: selectedCityId,
          zoneId: assignZoneId,
          department: 'Zone Administration',
        });
        navigate('/zone-management');
        return;
      }
      for (const form of multiForms) {
        if (!form.assignedArea) {
          alert(`Missing geographic boundary for ${form.name}`);
          setSaving(false);
          return;
        }
        if (!form.password) {
          alert(`Missing password for ${form.name}`);
          setSaving(false);
          return;
        }

        const payload = {
          ...form,
          cityId: selectedCityId,
          stateCode: selectedState,
          role: 'district_admin',
          department: 'Zone Administration',
        };
        await api.createAdmin(payload);
      }
      navigate('/zone-management');
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : 'Failed to create Zone Admins');
    } finally {
      setSaving(false);
    }
  };

  // Single save for Edit Mode
  const handleSaveSingle = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        assignedArea: formData.assignedArea,
        role: 'district_admin',
      };
      if (formData.password) payload.password = formData.password;
      await api.updateAdmin(id, payload);
      navigate('/zone-management');
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : "Failed to update Zone Admin");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="form-page loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading...</p>
        </div>
      </Layout>
    );
  }

  const mapColors = ['#ff4444', '#33b5e5', '#99cc00', '#ffbb33', '#aa66cc'];

  return (
    <Layout>
      <div className="form-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">{isEditMode ? 'Edit Zone Minister' : isAssignmentMode ? 'Assign Zone Admin' : 'Divide City & Create Zones'}</h1>
            <p className="page-subtitle">
              {isEditMode ? 'Update credentials and geography.' : isAssignmentMode ? 'Create an account for the selected Zone.' : 'Use the mathematical Auto-Divide tool to perfectly slice the city into zones and provision ministers.'}
            </p>
          </div>
          <div className="header-actions">
            <button className="btn-cancel-header" onClick={() => navigate('/zone-management')}>
              Cancel
            </button>
          </div>
        </header>

        {error && <div className="error-banner">{error}</div>}

        <div className="split-layout-form">
          {/* Left Column: Details */}
          <div className="form-section details-section">
            <h2 className="section-title">{isAssignmentMode ? 'Zone Admin Details' : 'City & Division Setup'}</h2>
            
            <div className="form-group" style={{ display: 'flex', gap: '15px' }}>
              <div style={{ flex: 1 }}>
                <label>State *</label>
                <select 
                  required 
                  value={selectedState} 
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedCityId('');
                  }} 
                  className="filter-select"
                  disabled={isEditMode || user?.role === 'city_admin'}
                  title={isEditMode ? "State cannot be modified once Zone Admin profile is created" : (user?.role === 'city_admin' ? "State is fixed to your City Admin jurisdiction" : "")}
                >
                  <option value="">-- Select State --</option>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label>City *</label>
                <select 
                  required 
                  value={selectedCityId} 
                  onChange={(e) => setSelectedCityId(e.target.value)} 
                  className="filter-select"
                  disabled={isEditMode || isAssignmentMode || (user?.role === 'city_admin' && Boolean(user?.cityId))}
                  title={isEditMode ? "City cannot be modified once Zone Admin profile is created" : (user?.role === 'city_admin' ? "City is fixed to your jurisdiction" : "")}
                >
                  <option value="">-- Select DB City --</option>
                  {cities.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
            </div>

            {!isEditMode && !isAssignmentMode && (
              <div className="form-group">
                <label>Number of Zones to Divide Into (Max 5)</label>
                <select value={numZones} onChange={handleNumZonesChange} className="filter-select">
                  {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} Zone{n > 1 ? 's' : ''}</option>)}
                </select>
                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                  <button type="button" onClick={handleAutoDivide} className="btn-upload-photo" style={{ flex: 1, display: 'flex', justifyContent: 'center', backgroundColor: 'var(--color-primary)', color: 'white' }}>
                    <span className="material-symbols-outlined">auto_fix_high</span> Auto-Divide Map
                  </button>
                  <button type="button" onClick={() => fileInputRef.current.click()} className="btn-upload-photo" style={{ flex: 1, display: 'flex', justifyContent: 'center', backgroundColor: '#33b5e5', color: 'white' }}>
                    <span className="material-symbols-outlined">upload_file</span> Upload GeoJSON
                  </button>
                  <input
                    type="file"
                    accept=".json,.geojson"
                    ref={fileInputRef}
                    style={{ display: 'none' }}
                    onChange={handleGeoJsonUpload}
                  />
                </div>
              </div>
            )}

            {!isEditMode && multiForms.length > 0 && (
              <div className="multi-forms-container" style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {multiForms.map((form, idx) => (
                  <div key={idx} className="zone-subform" style={{ padding: '15px', border: `2px solid ${mapColors[idx]}`, borderRadius: '8px' }}>
                    <h3 style={{ color: mapColors[idx], marginTop: 0 }}>Zone {idx + 1} Profile</h3>
                    
                    <div className="form-group">
                      <label>Admin ID</label>
                      <input type="text" value={form.adminId} readOnly className="readonly-input" style={{ backgroundColor: '#f5f7fa', color: '#888' }} />
                    </div>
                    <div className="form-group">
                      <label>Name</label>
                      <input type="text" value={form.name} onChange={(e) => handleMultiInputChange(idx, 'name', e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Email</label>
                      <input type="email" value={form.email} onChange={(e) => handleMultiInputChange(idx, 'email', e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Password</label>
                      <input type="text" value={form.password} onChange={(e) => handleMultiInputChange(idx, 'password', e.target.value)} required minLength="6" />
                    </div>
                    
                    {form.assignedArea && (
                      <div className="geofence-status success" style={{ padding: '5px', fontSize: '12px', marginTop: '10px' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>check_circle</span> Boundary imported/generated successfully
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {isEditMode && (
               <div className="multi-forms-container" style={{ marginTop: '20px' }}>
                 <div className="form-group">
                   <label>Admin ID</label>
                   <input type="text" value={formData.adminId} readOnly className="readonly-input" />
                 </div>
                 <div className="form-group">
                   <label>Full Name *</label>
                   <input type="text" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required />
                 </div>
                 <div className="form-group">
                   <label>Email Address *</label>
                   <input type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} required />
                 </div>
                 <div className="form-group">
                   <label>Contact Number</label>
                   <input type="text" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} placeholder="+91 98765 43210" />
                 </div>
                 <div className="form-group">
                   <label>New Password (Optional)</label>
                   <input type="password" value={formData.password} onChange={(e) => setFormData({...formData, password: e.target.value})} placeholder="••••••••" minLength="6" />
                 </div>
               </div>
            )}

          </div>

          {/* Right Column: Map */}
          <div className="form-section map-section">
            <h2 className="section-title">Geographic Jurisdiction</h2>
            <p className="section-hint">{isAssignmentMode ? 'The existing Zone boundary is preserved.' : 'Auto-divided zones will appear here mathematically perfect.'}</p>
            
            <div className="map-container-wrapper">
              <MapContainer center={[22.3072, 73.1812]} zoom={11} style={{ height: '100%', width: '100%' }}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                
                {/* Render auto-divided zones */}
                {!isEditMode && !isAssignmentMode && autoZones.map((geom, idx) => (
                  <GeoJSON 
                    key={idx} 
                    data={geom} 
                    style={{ color: mapColors[idx], weight: 3, fillOpacity: 0.3 }}
                  />
                ))}

                {isEditMode && formData.assignedArea?.startsWith('{') && (
                  <GeoJSON 
                    key={`current-${formData.adminId}`}
                    data={JSON.parse(formData.assignedArea)} 
                    style={{ color: 'var(--color-primary)', weight: 3, fillOpacity: 0.3 }}
                  />
                )}

                {isEditMode && (
                  <FeatureGroup>
                    <EditControl
                      onCreated={(e) => {
                        const layer = e.layer;
                        const geojson = layer.toGeoJSON();
                        setFormData(prev => ({ ...prev, assignedArea: JSON.stringify(geojson.geometry) }));
                      }}
                    />
                  </FeatureGroup>
                )}
              </MapContainer>
            </div>
            
            <div className="form-actions-footer">
              {!isEditMode ? (
                <button type="button" onClick={handleSaveBatch} className="btn-save-large" disabled={saving}>
                  {saving ? (isAssignmentMode ? 'Assigning Zone Admin...' : 'Creating Zones...') : (isAssignmentMode ? 'Assign Zone Admin' : `Create ${numZones} Zones`)}
                </button>
              ) : (
                <button type="button" onClick={handleSaveSingle} className="btn-save-large" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Updates'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
