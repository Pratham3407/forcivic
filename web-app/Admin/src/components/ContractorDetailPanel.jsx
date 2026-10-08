import { useState, useEffect, useCallback } from 'react';
import { api, AdminApiError } from '../services/api';
import './ContractorDetailPanel.css';

const DEPARTMENTS = ['Public Works', 'Sanitation', 'Utilities', 'Parks & Rec'];
const STATUSES = ['active', 'on_leave', 'left'];

export default function ContractorDetailPanel({ contractorId, onClose, onUpdated }) {
  const [contractor, setContractor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Editable fields
  const [editMode, setEditMode] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    contact: '',
    department: '',
    status: '',
    address: '',
    aadharNumber: ''
  });

  const fetchContractor = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getContractorById(contractorId);
      setContractor(data);
      setFormData({
        name: data.name || '',
        contact: data.contact || '',
        department: data.department || '',
        status: data.status || 'active',
        address: data.address || '',
        aadharNumber: data.aadharNumber || ''
      });
    } catch (err) {
      console.error('Fetch contractor detail error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load contractor details');
    } finally {
      setLoading(false);
    }
  }, [contractorId]);

  useEffect(() => {
    if (contractorId) {
      fetchContractor();
    }
  }, [contractorId, fetchContractor]);

  // Clear success message automatically
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  // Handle outside click to close
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.updateContractor(contractor._id, formData);
      setSuccessMsg('Contractor details updated successfully');
      setEditMode(false);
      await fetchContractor();
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to update contractor');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm(`Are you sure you want to completely delete ${contractor.name}? This cannot be undone.`)) {
      setSaving(true);
      try {
        await api.deleteContractor(contractor._id);
        if (onUpdated) onUpdated();
        onClose();
      } catch (err) {
        setError(err instanceof AdminApiError ? err.message : 'Failed to delete contractor');
        setSaving(false);
      }
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
  };

  const getStatusDisplay = (status) => {
    const map = {
      'active': { label: 'AVAILABLE', cls: 'available' },
      'on_leave': { label: 'ON LEAVE', cls: 'leave' },
      'left': { label: 'LEFT', cls: 'left' }
    };
    // Also support old UI states temporarily
    if (status === 'AVAILABLE') return map['active'];
    if (status === 'BUSY') return { label: 'BUSY', cls: 'busy' };
    if (status === 'ON LEAVE') return map['on_leave'];
    return map[status] || { label: status, cls: 'busy' };
  };

  if (!contractorId) return null;

  return (
    <div className="panel-container">
      <div className="panel-overlay" onClick={onClose}></div>
      <div className="contractor-detail-panel slide-in">
        {/* ── Panel Header ── */}
        <header className="panel-header">
          <div className="header-titles">
            <h2 className="panel-title">Contractor Profile</h2>
            <span className="panel-subtitle">{contractor?.contractorId || 'Loading...'}</span>
          </div>
          <div className="header-actions">
            {!loading && !error && contractor && (
              <>
                {!editMode ? (
                  <button className="btn-icon" onClick={() => setEditMode(true)} title="Edit Profile">
                    <span className="material-symbols-outlined">edit</span>
                  </button>
                ) : (
                  <button className="btn-icon" onClick={() => setEditMode(false)} title="Cancel Edit">
                    <span className="material-symbols-outlined">close</span>
                  </button>
                )}
                <button className="btn-icon delete" onClick={handleDelete} title="Delete Contractor">
                  <span className="material-symbols-outlined">delete</span>
                </button>
              </>
            )}
            <button className="panel-close-btn" onClick={onClose} aria-label="Close panel">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </header>

        {loading ? (
          <div className="panel-loading">
            <span className="material-symbols-outlined spinner">progress_activity</span>
            <p>Loading contractor details...</p>
          </div>
        ) : error && !contractor ? (
          <div className="panel-error-state">
            <span className="material-symbols-outlined">error</span>
            <p>{error}</p>
            <button className="btn-retry" onClick={fetchContractor}>Retry</button>
          </div>
        ) : contractor ? (
          <div className="panel-body">
            {/* Notifications */}
            {error && <div className="panel-alert alert-error">{error}</div>}
            {successMsg && <div className="panel-alert alert-success">{successMsg}</div>}

            {/* ── Profile Section ── */}
            <section className="profile-section">
              <div className="profile-header">
                <div className="profile-avatar">
                  {contractor.name?.charAt(0) || '?'}
                </div>
                <div className="profile-info">
                  {editMode ? (
                    <input 
                      type="text" 
                      className="edit-input name-input" 
                      name="name"
                      value={formData.name} 
                      onChange={handleInputChange} 
                      placeholder="Contractor Name" 
                    />
                  ) : (
                    <h3 className="profile-name">{contractor.name}</h3>
                  )}
                  <p className="profile-dept">{contractor.department}</p>
                </div>
              </div>
            </section>

            {/* ── Core Details ── */}
            <section className="panel-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">badge</span>
                General Information
              </h3>
              
              {editMode ? (
                <div className="edit-form">
                  <div className="form-group">
                    <label>Department</label>
                    <select name="department" value={formData.department} onChange={handleInputChange} className="edit-input">
                      {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Status</label>
                    <select name="status" value={formData.status} onChange={handleInputChange} className="edit-input">
                      {STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Contact Phone</label>
                    <input type="text" name="contact" value={formData.contact} onChange={handleInputChange} className="edit-input" />
                  </div>
                  <div className="form-group">
                    <label>Aadhar Number</label>
                    <input type="text" name="aadharNumber" value={formData.aadharNumber} onChange={handleInputChange} className="edit-input" />
                  </div>
                  <div className="form-group full-width">
                    <label>Address</label>
                    <textarea name="address" value={formData.address} onChange={handleInputChange} className="edit-input" rows="2" />
                  </div>
                  <div className="form-actions">
                    <button className="btn-cancel" onClick={() => setEditMode(false)}>Cancel</button>
                    <button className="btn-save" onClick={handleSave} disabled={saving}>
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="label">Status</span>
                    <span className={`value status-badge ${getStatusDisplay(contractor.status).cls}`}>
                      {getStatusDisplay(contractor.status).label}
                    </span>
                  </div>
                  <div className="detail-item">
                    <span className="label">Contact</span>
                    <span className="value fw-500">{contractor.contact || 'N/A'}</span>
                  </div>
                  <div className="detail-item">
                    <span className="label">Aadhar Number</span>
                    <span className="value">{contractor.aadharNumber || 'N/A'}</span>
                  </div>
                  <div className="detail-item">
                    <span className="label">Joined Date</span>
                    <span className="value">{formatDate(contractor.createdAt)}</span>
                  </div>
                  <div className="detail-item full-width">
                    <span className="label">Address</span>
                    <span className="value">{contractor.address || 'N/A'}</span>
                  </div>
                </div>
              )}
            </section>

            <hr className="section-divider" />

            {/* ── Workload & Assignments ── */}
            <section className="panel-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">assignment</span>
                Current Active Assignments ({contractor.activeIssuesCount || 0})
              </h3>
              
              <div className="workload-overview">
                <div className="workload-header">
                  <span>Capacity Utilization</span>
                  <strong>{contractor.workload || 0}%</strong>
                </div>
                <div className="workload-track">
                  <div className="workload-fill" style={{ width: `${contractor.workload || 0}%`, backgroundColor: (contractor.workload || 0) > 80 ? 'var(--color-error)' : 'var(--color-primary)' }}></div>
                </div>
              </div>

              <div className="assignments-list">
                {contractor.assignedIssuesData && contractor.assignedIssuesData.length > 0 ? (
                  contractor.assignedIssuesData.map(issue => (
                    <div key={issue._id} className="assignment-item">
                      <div className="assignment-header">
                        <span className="assignment-id">{issue.ticketId}</span>
                        <span className="assignment-status">{issue.status}</span>
                      </div>
                      <p className="assignment-title">{issue.title}</p>
                      <p className="assignment-location">
                        <span className="material-symbols-outlined">location_on</span>
                        {issue.locationName}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="no-assignments">
                    <span className="material-symbols-outlined">inbox</span>
                    <p>No active assignments.</p>
                  </div>
                )}
              </div>
            </section>

          </div>
        ) : null}
      </div>
    </div>
  );
}
