import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import './ContractorForm.css';

export default function ContractorForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const { user } = useAuth();
  const isCityAdmin = user?.role === 'city_admin' || user?.role === 'super_admin';

  const [loading, setLoading] = useState(isEditMode || isCityAdmin);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [zones, setZones] = useState([]);
  
  const defaultState = (user?.stateCode?.toUpperCase() === 'GJ' ? 'Gujarat' : user?.stateCode) || 'Gujarat';
  const [selectedState, setSelectedState] = useState(defaultState);
  const [selectedCity, setSelectedCity] = useState(user?.cityId || '');
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);

  const [formData, setFormData] = useState(() => {
    const defaultPassword = isEditMode ? '' : Math.random().toString(36).slice(-8) + '!';
    return {
      contractorId: 'WRK-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000),
      name: '',
      contact: '',
      department: 'Sanitation',
      address: '',
      aadharNumber: '',
      password: defaultPassword,
      confirmPassword: defaultPassword,
      assignedArea: '',
      photoUrl: '',
      status: 'active',
      zoneIds: [],
    };
  });

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard!');
  };

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        let allContractors = [];
        if (isEditMode) {
          allContractors = await api.getAdmins({ role: 'contractor' });
        }

        const stateData = await api.getStates();
        if (stateData && stateData.states) setStates(stateData.states);

        if (selectedState) {
          const cData = await api.getCities(selectedState);
          if (cData && cData.cities) setCities(cData.cities);
        }

        const fetchedZones = await api.getAdmins({ role: 'district_admin' });
        setZones(fetchedZones || []);

        if (isEditMode) {
          const contractor = allContractors.find(w => w._id === id) || await api.getAdminById(id);
          if (!contractor) throw new Error("Contractor not found");
          
          setFormData({
            contractorId: contractor.adminId || '',
            name: contractor.name || '',
            contact: contractor.contact || '',
            department: contractor.department || 'Sanitation',
            address: contractor.address || '',
            aadharNumber: contractor.aadharNumber || '',
            password: '',
            confirmPassword: '',
            assignedArea: contractor.assignedArea || '',
            photoUrl: contractor.photoUrl || contractor.avatarUrl || '',
            status: contractor.status || 'active',
            zoneIds: contractor.zoneIds || (contractor.zoneId ? [contractor.zoneId] : []),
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
        avatarUrl: formData.photoUrl,
        cityId: selectedCity || undefined
      };
      
      if (isEditMode && !formData.password) {
        delete payload.password;
        delete payload.confirmPassword;
      }

      if (isEditMode) {
        await api.updateAdmin(id, payload);
      } else {
        await api.createAdmin({ 
          ...payload, 
          adminId: payload.contractorId,
          role: 'contractor',
          email: `${payload.contractorId.toLowerCase()}@contractor.forcivic.gov.in` 
        });
      }
      navigate('/contractors');
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : `Failed to ${isEditMode ? 'update' : 'create'} Contractor`);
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
            <h1 className="page-title">{isEditMode ? 'Edit Contractor Profile' : 'Create New Contractor'}</h1>
            <p className="page-subtitle">Configure contractor credentials and define their geographic sub-zone.</p>
          </div>
          <div className="header-actions">
            <button className="btn-cancel-header" onClick={() => navigate('/contractors')}>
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

        <form onSubmit={handleSave} className="contractor-form-layout">
          {/* Left Column: Details */}
          <div className="form-section details-section">
            <h2 className="section-title">Contractor Credentials</h2>
            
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
              <label>Contractor ID (Auto-Generated)</label>
              <div className="password-wrapper">
                <input type="text" name="contractorId" value={formData.contractorId} readOnly className="readonly-input" style={{ paddingRight: '44px' }} />
                <span className="material-symbols-outlined toggle-icon" onClick={() => copyToClipboard(formData.contractorId)} title="Copy ID">
                  content_copy
                </span>
              </div>
            </div>

            <div className="form-group">
              <label>Full Name *</label>
              <input required type="text" name="name" value={formData.name} onChange={handleInputChange} placeholder="e.g. Sanjay Kumar" />
            </div>
            
            <div className="form-group">
              <label>Contact Number *</label>
              <input required type="text" name="contact" value={formData.contact} onChange={handleInputChange} placeholder="+91 98765 43210" />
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
                  className="form-select"
                  disabled={isEditMode || isCityAdmin}
                >
                  <option value="">-- Select State --</option>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>City Filter *</label>
              <select 
                required 
                value={selectedCity} 
                onChange={(e) => setSelectedCity(e.target.value)} 
                className="form-select" 
                disabled={!selectedState || isEditMode || (isCityAdmin && Boolean(user?.cityId))}
              >
                <option value="">-- Select City --</option>
                {cities.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label>Assign to Zones *</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '10px', border: '1px solid var(--color-outline)', borderRadius: 'var(--radius-md)' }}>
                {zones.filter(z => selectedCity ? z.cityId === selectedCity || z.cityId?.name === selectedCity : true).map(z => (
                  <label key={z.zoneId || z._id} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      checked={formData.zoneIds.includes(z.zoneId || z._id)}
                      onChange={(e) => {
                        const id = z.zoneId || z._id;
                        if (e.target.checked) {
                          setFormData(prev => ({ ...prev, zoneIds: [...prev.zoneIds, id] }));
                        } else {
                          setFormData(prev => ({ ...prev, zoneIds: prev.zoneIds.filter(zid => zid !== id) }));
                        }
                      }}
                    />
                    {z.name}
                  </label>
                ))}
              </div>
            </div>
            
            <div className="form-group">
              <label>Department *</label>
              <select required name="department" value={formData.department} onChange={handleInputChange} className="form-select">
                <option value="Sanitation">Sanitation</option>
                <option value="Roads & Maintenance">Roads & Maintenance</option>
                <option value="Water Supply">Water Supply</option>
                <option value="Electrical">Electrical</option>
                <option value="Public Health">Public Health</option>
              </select>
            </div>

            <div className="form-group">
              <label>Aadhar Number</label>
              <input type="text" name="aadharNumber" value={formData.aadharNumber} onChange={handleInputChange} placeholder="XXXX XXXX XXXX" />
            </div>

            <div className="form-group">
              <label>{isEditMode ? 'New Password (Optional)' : 'Auto-Generated Password *'}</label>
              <div className="password-wrapper">
                <input required={!isEditMode} type={showPassword ? 'text' : 'password'} name="password" value={formData.password} onChange={(e) => {
                  handleInputChange(e);
                  if (!isEditMode) setFormData(prev => ({...prev, confirmPassword: e.target.value}));
                }} placeholder="••••••••" minLength="6" style={{ paddingRight: '80px' }} />
                <div style={{ position: 'absolute', right: '12px', display: 'flex', gap: '8px' }}>
                  <span className="material-symbols-outlined toggle-icon" style={{ position: 'relative', right: 0 }} onClick={() => setShowPassword(!showPassword)} title="Toggle Visibility">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                  <span className="material-symbols-outlined toggle-icon" style={{ position: 'relative', right: 0 }} onClick={() => copyToClipboard(formData.password)} title="Copy Password">
                    content_copy
                  </span>
                </div>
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

            {isEditMode && (
              <div className="form-group">
                <label>Status</label>
                <select name="status" value={formData.status} onChange={handleInputChange} className="form-select">
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="left">Left</option>
                </select>
              </div>
            )}

          </div>
          
          <div className="form-actions-footer">
            <button type="submit" className="btn-save-large" disabled={saving}>
              {saving ? (isEditMode ? 'Saving...' : 'Creating...') : (isEditMode ? 'Save Contractor Profile' : 'Create Contractor')}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
