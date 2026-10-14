import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import Layout from '../components/Layout';
// Lifecycle + transition rules are shared with the backend validator, so this
// page can only ever offer an action the API will accept (shared/constants.js).
import { STATUS_LIFECYCLE, STATUS_TRANSITIONS, VERIFIER_ROLES } from '../shared/constants';
import './IssueDetailPage.css';

export default function IssueDetailPage() {
  const { id: issueId } = useParams();
  const navigate = useNavigate();
  
  const [issue, setIssue] = useState(null);
  const [contractors, setContractors] = useState([]);
  const [contractorError, setContractorError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [selectedContractorId, setSelectedContractorId] = useState('');
  
  const { user } = useAuth();
  const isContractor = user?.role === 'contractor';
  const canUpdateStatus = ['contractor', 'district_admin', 'ward_admin', 'city_admin', 'super_admin']
    .includes(user?.role);
  
  // Resolution Modal State
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [resolveDescription, setResolveDescription] = useState('');
  const [resolvePhotoUrl, setResolvePhotoUrl] = useState('');

  const fetchIssue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getIssueById(issueId);
      setIssue(data);
      if (data && data.assignedWorker && data.assignedWorker.workerId) {
        setSelectedContractorId(data.assignedWorker.workerId);
      } else {
        setSelectedContractorId('');
      }
    } catch (err) {
      console.error('Fetch issue detail error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load issue details');
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  const fetchContractors = useCallback(async () => {
    setContractorError(null);
    try {
      const data = await api.getAdmins({ role: 'contractor', limit: 100 });
      setContractors(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch contractors:', err);
      setContractorError(err instanceof AdminApiError ? err.message : 'Could not load contractors');
    }
  }, []);

  useEffect(() => {
    if (issueId) {
      fetchIssue();
      if (!isContractor) {
        fetchContractors();
      }
    }
  }, [issueId, fetchIssue, fetchContractors, isContractor]);

  // Clear success message automatically
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  const handleStatusChange = async (newStatus) => {
    if (newStatus === 'Resolved' && !showResolveModal) {
      setShowResolveModal(true);
      // Pre-populate if exists
      if (issue.resolutionReport) {
        if (!resolveDescription) setResolveDescription(issue.resolutionReport.description || '');
        // Note: We cannot pre-populate a File input with a URL easily, so we let them see the existing one in the UI.
      }
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const targetId = issue.ticketId || issue._id;
      
      let finalResolutionReport = null;
      if (newStatus === 'Resolved') {
        const finalPhoto = resolvePhotoUrl || (issue.resolutionReport ? issue.resolutionReport.afterPhotoUrl : null);
        if (!finalPhoto) {
           setError("Please upload an After photo to resolve this issue.");
           setSaving(false);
           return;
        }
        finalResolutionReport = {
          description: resolveDescription || statusNote || (issue.resolutionReport?.description),
          afterPhotoUrl: finalPhoto,
        };
      }

      await api.updateIssueStatus(targetId, newStatus, statusNote || undefined, finalResolutionReport);
      
      setSuccessMsg(`Status updated to "${newStatus}"`);
      setStatusNote('');
      setShowResolveModal(false);
      
      await fetchIssue();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to update status');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignContractor = async () => {
    if (!selectedContractorId) {
      setError('Please select a contractor first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const targetId = issue.ticketId || issue._id;
      await api.assignContractorToIssue(targetId, {
        contractorId: selectedContractorId,
      });
      setSuccessMsg(`Contractor assigned successfully`);
      await fetchIssue();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to assign contractor');
    } finally {
      setSaving(false);
    }
  };

  const getPriorityLabel = (score) => {
    if (!score) return { label: 'Low', cls: 'priority-low' };
    if (score >= 4.5) return { label: 'Critical', cls: 'priority-critical' };
    if (score >= 3.5) return { label: 'High', cls: 'priority-high' };
    if (score >= 2.5) return { label: 'Medium', cls: 'priority-medium' };
    return { label: 'Low', cls: 'priority-low' };
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  const departmentContractors = issue
    ? contractors.filter(c => c.department === issue.department || !issue.department)
    : [];

  if (loading) {
    return (
      <Layout>
        <div className="page-loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading issue details...</p>
        </div>
      </Layout>
    );
  }

  if (error && !issue) {
    return (
      <Layout>
        <div className="page-error">
          <span className="material-symbols-outlined">error</span>
          <p>{error}</p>
          <button className="btn-primary" onClick={fetchIssue}>Retry</button>
        </div>
      </Layout>
    );
  }

  if (!issue) return <Layout><div className="page-error">Issue not found.</div></Layout>;

  const currentIndex = STATUS_LIFECYCLE.indexOf(issue.status);

  // Which status moves this account may actually perform from here. Driven by
  // the same map the backend enforces, so an invalid jump is never offered in
  // the first place (the API rejects it regardless of the UI).
  const hasAssignee = Boolean(issue.assignedWorker?.workerId || issue.assignedWorker?.name);
  const validNextStatuses = (STATUS_TRANSITIONS[issue.status] || []).filter((s) => {
    if (isContractor) return s === 'In Progress' || s === 'Resolved';
    if (s === 'Verified/Closed') return VERIFIER_ROLES.includes(user?.role);
    return true;
  });
  // 'Assigned' is the outcome of assigning a contractor, so it is only offered
  // once somebody is actually assigned.
  const offeredStatuses = validNextStatuses.filter((s) => s !== 'Assigned' || hasAssignee);
  const needsContractorFirst = validNextStatuses.includes('Assigned') && !hasAssignee;
  const officerWillBeRecorded = !hasAssignee && !isContractor
    && offeredStatuses.some((s) => s === 'In Progress' || s === 'Resolved');

  return (
    <Layout>
      <div className="issue-page-container">
        
        {/* Header */}
        <div className="issue-page-header">
          <button className="back-btn" onClick={() => navigate('/issues')}>
            <span className="material-symbols-outlined">arrow_back</span>
            Back to Issues
          </button>
          <div className="header-title-row">
            <div>
              <h1 className="page-title">{issue.ticketId}</h1>
              <p className="page-subtitle">{issue.title}</p>
            </div>
            <div className={`status-pill status-${issue.status.replace(/[\/\s]/g, '-').toLowerCase()}`}>
              {issue.status}
            </div>
          </div>
        </div>

        {/* Alerts */}
        {error && <div className="page-alert alert-error">{error}</div>}
        {successMsg && <div className="page-alert alert-success">{successMsg}</div>}

        <div className="issue-page-grid">
          
          {/* Main Column */}
          <div className="main-column">
            
            {/* Status Lifecycle Timeline */}
            <div className="card-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">timeline</span>
                Status Lifecycle
              </h3>
              <div className="timeline-container horizontal-timeline">
                {STATUS_LIFECYCLE.map((s, index) => {
                  const isCompleted = index <= currentIndex;
                  const isCurrent = index === currentIndex;
                  return (
                    <div key={s} className={`timeline-step ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''}`}>
                      <div className="step-icon">
                        {isCompleted ? <span className="material-symbols-outlined">check</span> : (index + 1)}
                      </div>
                      <div className="step-label">{s}</div>
                      {index < STATUS_LIFECYCLE.length - 1 && <div className="step-connector"></div>}
                    </div>
                  );
                })}
              </div>

              {/* Status Update Actions */}
              {canUpdateStatus && (
                <div className="status-actions">
                  <p className="status-guidance">
                    {issue.status === 'Flagged'
                      ? 'This issue is flagged for moderation. Acknowledging it, or assigning a contractor, clears the flag and returns it to the lifecycle.'
                      : offeredStatuses.length === 0
                        ? `No further status change is available from "${issue.status}" for your role.`
                        : `Next valid action${offeredStatuses.length > 1 ? 's' : ''} from "${issue.status}": ${offeredStatuses.join(', ')}.`}
                  </p>
                  {needsContractorFirst && (
                    <p className="status-guidance warning">
                      <span className="material-symbols-outlined">engineering</span>
                      Assign a contractor first — "Assigned" means a contractor has been assigned.
                    </p>
                  )}
                  {officerWillBeRecorded && (
                    <p className="status-guidance warning">
                      <span className="material-symbols-outlined">badge</span>
                      No contractor is assigned. Starting or resolving this work records you as the acting officer on the issue.
                    </p>
                  )}
                  <textarea
                    className="note-input"
                    placeholder="Optional note for status update..."
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    rows={2}
                  />
                  <div className="action-buttons-grid">
                    {offeredStatuses.map(s => {
                      const isSuccess = s === 'Verified/Closed' || s === 'Resolved';
                      return (
                        <button
                          key={s}
                          className={`btn-status ${isSuccess ? 'btn-success' : 'btn-primary'}`}
                          onClick={() => handleStatusChange(s)}
                          disabled={saving}
                        >
                          {saving ? 'Updating...' : `Set ${s}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Resolution Report */}
            {issue.resolutionReport && (
              <div className="card-section resolution-card">
                <h3 className="section-title text-success">
                  <span className="material-symbols-outlined">verified</span>
                  Resolution Report
                </h3>
                <div className="resolution-notes">
                  <span className="label">Action Taken / Notes</span>
                  <p>{issue.resolutionReport.description || 'No description provided.'}</p>
                </div>
                <div className="comparison-grid">
                  <div className="photo-box">
                    <span className="label">Before (Reported)</span>
                    {issue.photoUrl ? (
                      <img src={issue.photoUrl} alt="Before" className="evidence-img" />
                    ) : (
                      <div className="no-photo-placeholder">No Before Photo</div>
                    )}
                  </div>
                  <div className="photo-box">
                    <span className="label text-success">After (Resolved)</span>
                    <img src={issue.resolutionReport.afterPhotoUrl?.startsWith('blob:') ? issue.resolutionReport.afterPhotoUrl : (issue.resolutionReport.afterPhotoUrl || issue.resolutionPhotoUrl)} alt="After" className="evidence-img success-border" style={{objectFit: 'contain'}} />
                  </div>
                </div>
              </div>
            )}

            {/* Original Evidence */}
            {!issue.resolutionReport && (issue.photoUrl || (issue.media && issue.media.length > 0)) && (
              <div className="card-section">
                <h3 className="section-title">
                  <span className="material-symbols-outlined">image</span>
                  Photo Evidence
                </h3>
                <div style={{ display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '8px' }}>
                  {issue.media && issue.media.length > 0 ? (
                    issue.media.map((m, i) => (
                      m.type === 'video' ? (
                        <video key={i} src={m.url} controls className="evidence-img-large" style={{maxHeight: '300px', objectFit: 'contain'}} />
                      ) : (
                        <img key={i} src={m.url} alt="Issue evidence" className="evidence-img-large" style={{maxHeight: '300px', objectFit: 'contain'}} />
                      )
                    ))
                  ) : (
                    <img src={issue.photoUrl} alt="Issue evidence" className="evidence-img-large" style={{maxHeight: '300px', objectFit: 'contain'}} />
                  )}
                </div>
              </div>
            )}
            
          </div>

          {/* Sidebar Column */}
          <div className="side-column">
            
            {/* General Info */}
            <div className="card-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">info</span>
                General Info
              </h3>
              <div className="detail-list">
                <div className="detail-item">
                  <span className="label">Category</span>
                  <span className="value">{issue.category || 'N/A'}</span>
                </div>
                <div className="detail-item">
                  <span className="label">Department</span>
                  <span className="value">{issue.department || 'N/A'}</span>
                </div>
                <div className="detail-item">
                  <span className="label">Priority</span>
                  <span className={`value badge ${getPriorityLabel(issue.priorityScore).cls}`}>
                    {getPriorityLabel(issue.priorityScore).label}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="label">Location</span>
                  <span className="value">{issue.locationName || 'N/A'}</span>
                </div>
                <div className="detail-item">
                  <span className="label">Reported At</span>
                  <span className="value">{formatDate(issue.reportedAt || issue.createdAt)}</span>
                </div>
              </div>
              
              {issue.description && (
                <div className="detail-item mt-3">
                  <span className="label">Description</span>
                  <p className="value description-text">{issue.description}</p>
                </div>
              )}
            </div>

            {/* Contractor Assignment (Admin Only) */}
            {!isContractor && (
              <div className="card-section">
                <h3 className="section-title">
                  <span className="material-symbols-outlined">engineering</span>
                  Contractor Assignment
                </h3>
                
                <div className="current-assignee">
                  <span className="label">Assigned To:</span>
                  <div className="assignee-details">
                    <div className="avatar">{issue.assignedWorker?.name?.charAt(0) || '?'}</div>
                    <div className="info">
                      <span className="name">{issue.assignedWorker?.name || 'Unassigned'}</span>
                      {issue.assignedWorker?.contact && <span className="contact">{issue.assignedWorker.contact}</span>}
                    </div>
                  </div>
                </div>

                {!issue.assignedWorker?.name && (
                  <div className="assignment-form mt-3">
                    {contractorError && (
                      <div className="error-banner">
                        {contractorError}
                        <button type="button" onClick={fetchContractors}>Retry</button>
                      </div>
                    )}
                    <select
                      className="form-select"
                      value={selectedContractorId}
                      onChange={(e) => setSelectedContractorId(e.target.value)}
                    >
                      <option value="">-- Select Contractor --</option>
                      {departmentContractors.length > 0 ? (
                        <optgroup label={`${issue.department} Contractors`}>
                          {departmentContractors.map(c => (
                            <option key={c._id} value={c._id}>{c.name}</option>
                          ))}
                        </optgroup>
                      ) : (
                        <option disabled>{contractorError ? 'Contractor list unavailable' : 'No contractors in this department'}</option>
                      )}
                    </select>
                    <button 
                      className="btn-primary mt-2 w-100" 
                      onClick={handleAssignContractor} 
                      disabled={saving || !selectedContractorId}
                    >
                      {saving ? 'Assigning...' : 'Assign Contractor'}
                    </button>
                  </div>
                )}
              </div>
            )}
            
          </div>
        </div>

        {/* Confirmation Modal for Resolution */}
        {showResolveModal && (
          <div className="modal-overlay">
            <div className="modal-content resolution-modal">
              <header className="modal-header">
                <h2>Submit Resolution Report</h2>
                <button className="close-btn" onClick={() => setShowResolveModal(false)}>
                  <span className="material-symbols-outlined">close</span>
                </button>
              </header>
              <div className="modal-body">
                <p className="modal-instructions">
                  Please provide proof that this issue has been fixed — an "After" photo is required.
                </p>
                
                <div className="form-group">
                  <label>After Photo Evidence (Required)</label>
                  <div className="photo-upload-container">
                    {resolvePhotoUrl ? (
                      <div className="photo-preview-wrapper">
                        <img src={resolvePhotoUrl} alt="Resolved" className="photo-preview" />
                        <button className="remove-photo-btn" onClick={() => setResolvePhotoUrl('')}>
                          <span className="material-symbols-outlined">close</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        <input type="file" id="resolve-photo" accept="image/*" style={{ display: 'none' }} onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              setResolvePhotoUrl(event.target.result);
                            };
                            reader.readAsDataURL(e.target.files[0]);
                          }
                        }} />
                        <label htmlFor="resolve-photo" className="upload-label">
                          <span className="material-symbols-outlined">add_a_photo</span>
                          <span>Upload Photo</span>
                        </label>
                      </>
                    )}
                  </div>
                </div>

                <div className="form-group">
                  <label>Action Taken / Notes (Optional)</label>
                  <textarea
                    className="form-textarea"
                    placeholder="Describe what was fixed..."
                    value={resolveDescription}
                    onChange={(e) => setResolveDescription(e.target.value)}
                    rows={3}
                  />
                </div>
              </div>
              <footer className="modal-footer">
                <button className="btn-outline" onClick={() => setShowResolveModal(false)} disabled={saving}>Cancel</button>
                <button className="btn-success" onClick={() => handleStatusChange('Resolved')} disabled={saving || (!resolvePhotoUrl && !(issue.resolutionReport && issue.resolutionReport.afterPhotoUrl))}>
                  {saving ? 'Submitting...' : 'Confirm & Resolve'}
                </button>
              </footer>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
}
