import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import './Profile.css';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [pendingRequest, setPendingRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const { updateUser } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    aadharNumber: '',
    designation: '',
    stateCode: '',
    assignedArea: '',
    avatarUrl: '',
  });

  const currentUser = api.getAdmin();
  const isSuperAdmin = currentUser?.role === 'city_admin';
  const isContractor = currentUser?.role === 'contractor';

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const res = await api.getProfile();
      setProfile(res.data);
      setPendingRequest(res.pendingRequest);
      
      setFormData({
        name: res.data.name || '',
        phone: res.data.phone || res.data.contact || '', // Contact is for worker, phone is for admin
        address: res.data.address || '',
        aadharNumber: res.data.aadharNumber || '',
        designation: res.data.designation || res.data.department || '',
        stateCode: res.data.stateCode || '',
        assignedArea: res.data.assignedArea || '',
        avatarUrl: res.data.avatarUrl || '',
      });
    } catch (err) {
      setError('Failed to load profile data.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, avatarUrl: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.updateProfile(formData);
      setSuccessMsg(res.message);
      if (res.pendingRequest) {
        setPendingRequest(res.pendingRequest);
      }
      if (res.data) {
        setProfile(res.data);
        updateUser(res.data);
      }
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="profile-container loading">Loading Profile...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="profile-container">
        <div className="profile-header">
          <div className="profile-title-group">
            <span className="material-symbols-outlined header-icon">badge</span>
            <h2>{isContractor ? 'Contractor Profile & Credentials' : 'Official Profile Management'}</h2>
          </div>
          <span className="profile-badge">
            {profile?.role === 'city_admin' ? 'Super Admin' : 
             profile?.role === 'ward_admin' ? 'Ward Admin' :
             profile?.role === 'district_admin' ? 'Area Admin' : 'Worker'}
          </span>
        </div>

        <div className="profile-content">
          {error && <div className="alert alert-error">{error}</div>}
          {successMsg && <div className="alert alert-success">{successMsg}</div>}
          
          {pendingRequest && !isSuperAdmin && (
            <div className="alert alert-warning">
              <strong><span className="material-symbols-outlined">pending_actions</span> Pending Approval:</strong> 
              You have a profile update request pending approval from a Super Admin.
              <ul className="pending-changes-list">
                {Object.keys(pendingRequest).map(key => (
                  <li key={key}>{key}: <i>{pendingRequest[key]}</i></li>
                ))}
              </ul>
            </div>
          )}

          {isContractor && (
            <div className="form-section contractor-stats-section" style={{ backgroundColor: '#f8fafc', padding: '20px', borderRadius: '12px', marginBottom: '24px', border: '1px solid #e2e8f0' }}>
              <h3 style={{ color: '#0f172a', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="material-symbols-outlined" style={{ color: '#f59e0b' }}>verified</span>
                Verified Contractor Credentials
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div className="stat-card" style={{ background: 'white', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '13px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Performance Trust Score</p>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                    <span style={{ fontSize: '32px', fontWeight: 'bold', color: '#059669' }}>4.8</span>
                    <span style={{ color: '#64748b', fontSize: '14px', fontWeight: '500' }}>/ 5.0</span>
                  </div>
                  <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#10b981', fontWeight: '500' }}>⭐ Top 10% Reliability</p>
                </div>
                
                <div className="stat-card" style={{ background: 'white', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <p style={{ margin: '0 0 4px 0', fontSize: '13px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Government License Status</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                    <span className="material-symbols-outlined" style={{ color: '#059669', fontSize: '28px' }}>check_circle</span>
                    <span style={{ fontWeight: '600', color: '#0f172a', fontSize: '18px' }}>Active & Verified</span>
                  </div>
                  <p style={{ margin: '6px 0 0 0', fontSize: '13px', color: '#64748b' }}>Expires: Dec 31, 2027</p>
                </div>
              </div>
            </div>
          )}

          <div className="profile-avatar-section" style={{ display: 'flex', alignItems: 'center', gap: '24px', marginBottom: '32px' }}>
            <div className="avatar-preview" style={{ width: '100px', height: '100px', borderRadius: '50%', backgroundColor: '#e2e8f0', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #cbd5e1' }}>
              {formData.avatarUrl || profile?.avatarUrl ? (
                <img src={formData.avatarUrl || profile.avatarUrl} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span className="material-symbols-outlined" style={{ fontSize: '48px', color: '#94a3b8' }}>person</span>
              )}
            </div>
            <div>
              <h3 style={{ margin: '0 0 8px 0', fontSize: '16px', color: '#0f172a' }}>Profile Picture</h3>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} style={{ fontSize: '14px' }} />
            </div>
          </div>

          <form className="profile-form" onSubmit={handleSubmit}>
            <div className="form-section">
              <h3>Mandatory Fields (Read-only)</h3>
              <div className="form-grid">
                <div className="form-group">
                  <label>{isContractor ? 'Business Registration No. (CIN/GST)' : 'Official ID'}</label>
                  <input type="text" value={profile?.adminId || profile?.workerId || 'GSTIN-24AABCU9603R1Z2'} disabled className="readonly-input" />
                </div>
                {profile?.email && (
                  <div className="form-group">
                    <label>Email Address</label>
                    <input type="text" value={profile.email} disabled className="readonly-input" />
                  </div>
                )}
                <div className="form-group">
                  <label>{isContractor ? 'Specialty / Category' : 'Department / Area'}</label>
                  <input type="text" value={profile?.department || profile?.assignedArea || ''} disabled className="readonly-input" />
                </div>
              </div>
            </div>

            <div className="form-section">
              <h3>{isContractor ? 'Primary Point of Contact (PoC)' : 'Personal Details (Govt Portal)'}</h3>
              <p className="section-desc">
                {isSuperAdmin 
                  ? "As a Super Admin, your changes will apply instantly." 
                  : "Changes to these fields will be sent to a Super Admin for approval."}
              </p>
              
              <div className="form-grid">
                <div className="form-group">
                  <label>{isContractor ? 'PoC Full Name' : 'Full Name'}</label>
                  <input type="text" name="name" value={formData.name} onChange={handleChange} required />
                </div>
                
                <div className="form-group">
                  <label>Phone Number</label>
                  <input type="tel" name="phone" value={formData.phone} onChange={handleChange} required />
                </div>

                <div className="form-group">
                  <label>Aadhar Number (Optional)</label>
                  <input type="text" name="aadharNumber" value={formData.aadharNumber} onChange={handleChange} placeholder="XXXX-XXXX-XXXX" />
                </div>

                <div className="form-group">
                  <label>Designation</label>
                  <input type="text" name="designation" value={formData.designation} onChange={handleChange} />
                </div>

                <div className="form-group">
                  <label>State Code (e.g., GJ, MH)</label>
                  <input type="text" name="stateCode" value={formData.stateCode} onChange={handleChange} placeholder="GJ" />
                </div>

                <div className="form-group">
                  <label>City / Assigned Area</label>
                  <input type="text" name="assignedArea" value={formData.assignedArea} onChange={handleChange} />
                </div>

                <div className="form-group full-width">
                  <label>Residential Address (Optional)</label>
                  <textarea name="address" value={formData.address} onChange={handleChange} rows="3" />
                </div>
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Processing...' : 'Update Profile'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
}
