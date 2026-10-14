import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
// Lifecycle + transition rules are shared with the backend validator, so this
// panel can only ever offer an action the API will accept (shared/constants.js).
import { STATUS_LIFECYCLE, STATUS_TRANSITIONS, VERIFIER_ROLES } from '../shared/constants';
import './IssueDetailPanel.css';

// In-panel guidance styling (kept local so the panel stays self-contained).
const GUIDANCE = { display: 'flex', alignItems: 'center', gap: '6px', margin: '10px 0 0', fontSize: '13px', color: '#475569' };
const GUIDANCE_WARN = { ...GUIDANCE, color: '#b45309', fontWeight: 500 };

// Read the picked photo as a data: URL. The API persists the image string
// itself, and a blob: URL is only valid inside the tab that created it.
function readPhotoAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Could not read the selected photo'));
    reader.readAsDataURL(file);
  });
}

export default function IssueDetailPanel({ issueId, onClose, onUpdated }) {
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
  
  // Resolution Form State
  const [showResolveForm, setShowResolveForm] = useState(false);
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
      fetchContractors();
    }
  }, [issueId, fetchIssue, fetchContractors]);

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

  const handleStatusChange = async (newStatus) => {
    // Resolving always collects a fresh report: the backend requires an after
    // photo on every Resolved transition (including a second round of rework),
    // so an earlier report on the issue would not satisfy it.
    if (newStatus === 'Resolved' && !showResolveForm && !resolvePhotoUrl) {
      setShowResolveForm(true);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const targetId = issue.ticketId || issue._id;

      let resolutionReport = null;
      if (newStatus === 'Resolved') {
        if (!resolvePhotoUrl) {
           setError("Please upload an After photo to resolve this issue.");
           setSaving(false);
           return;
        }
        // No capture location is claimed: the resolved photo's location is not
        // verified (the worker may upload it after returning to the office).
        resolutionReport = {
          description: resolveDescription || statusNote,
          afterPhotoUrl: resolvePhotoUrl,
        };
      }

      await api.updateIssueStatus(targetId, newStatus, statusNote || undefined, resolutionReport);
      
      setSuccessMsg(`Status updated to "${newStatus}"`);
      setStatusNote('');
      setShowResolveForm(false);
      setResolveDescription('');
      setResolvePhotoUrl('');
      
      await fetchIssue();
      if (onUpdated) onUpdated();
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
      // Only the roster id is sent — the backend resolves the name/contact from
      // the contractor record, so client text can never become the assignment.
      await api.assignContractorToIssue(targetId, { contractorId: selectedContractorId });
      setSuccessMsg(`Contractor assigned successfully`);
      await fetchIssue();
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to assign contractor');
    } finally {
      setSaving(false);
    }
  };

  const getPriorityLabel = (score) => {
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

  // Which status moves this account may actually perform from here. Driven by
  // the same map the backend enforces, so an invalid jump is never offered (the
  // API rejects it regardless of the UI).
  const hasAssignee = Boolean(issue?.assignedWorker?.workerId || issue?.assignedWorker?.name);
  const validNextStatuses = (STATUS_TRANSITIONS[issue?.status] || []).filter((s) => {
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

  if (!issueId) return null;

  return (
    <div className="panel-container">
      <div className="panel-overlay" onClick={onClose}></div>
      <div className="issue-detail-panel slide-in">
        {/* ── Panel Header ── */}
        <header className="panel-header">
          <div className="header-titles">
            <h2 className="panel-title">Issue Details</h2>
            <span className="panel-subtitle">{issue?.ticketId || 'Loading...'}</span>
          </div>
          <button className="panel-close-btn" onClick={onClose} aria-label="Close panel">
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>

        {loading ? (
          <div className="panel-loading">
            <span className="material-symbols-outlined spinner">progress_activity</span>
            <p>Loading issue details...</p>
          </div>
        ) : error && !issue ? (
          <div className="panel-error-state">
            <span className="material-symbols-outlined">error</span>
            <p>{error}</p>
            <button className="btn-retry" onClick={fetchIssue}>Retry</button>
          </div>
        ) : issue ? (
          <div className="panel-body">
            {/* Notifications */}
            {error && <div className="panel-alert alert-error">{error}</div>}
            {successMsg && <div className="panel-alert alert-success">{successMsg}</div>}

            {/* ── Core Details ── */}
            <section className="panel-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">info</span>
                General Information
              </h3>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="label">Title</span>
                  <span className="value fw-500">{issue.title || 'N/A'}</span>
                </div>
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
                    {getPriorityLabel(issue.priorityScore).label} ({issue.priorityScore?.toFixed(1) || '0.0'})
                  </span>
                </div>
                <div className="detail-item">
                  <span className="label">Location</span>
                  <span className="value">{issue.locationName || 'N/A'}</span>
                </div>
                <div className="detail-item">
                  <span className="label">Pincode / Ward</span>
                  <span className="value">{issue.pincode || 'N/A'}</span>
                </div>
                <div className="detail-item">
                  <span className="label">Reported By</span>
                  <span className="value">{issue.reportedBy?.name || 'Anonymous'}</span>
                </div>
                <div className="detail-item">
                  <span className="label">Reported At</span>
                  <span className="value">{formatDate(issue.reportedAt || issue.createdAt)}</span>
                </div>
              </div>

              {issue.description && (
                <div className="detail-block">
                  <span className="label">Description</span>
                  <p className="description-text">{issue.description}</p>
                </div>
              )}

              {issue.photoUrl && !issue.resolutionReport && (
                <div className="detail-block">
                  <span className="label">Photo Evidence</span>
                  <div className="media-container">
                    <img src={issue.photoUrl} alt="Issue evidence" className="evidence-img" />
                  </div>
                </div>
              )}
            </section>

            {issue.resolutionReport && (
              <>
                <hr className="section-divider" />
                <section className="panel-section resolution-section" style={{ backgroundColor: '#f0fdf4', padding: '20px', borderRadius: '12px' }}>
                  <h3 className="section-title" style={{ color: '#166534', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="material-symbols-outlined">verified</span>
                    Resolution Report
                  </h3>
                  
                  <div className="detail-item" style={{ marginBottom: '20px' }}>
                    <span className="label" style={{ color: '#166534' }}>Action Taken / Notes</span>
                    <p className="description-text" style={{ fontSize: '15px', color: '#14532d' }}>
                      {issue.resolutionReport.description || 'No description provided.'}
                    </p>
                  </div>
                  
                  <div className="comparison-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                    <div className="photo-box">
                      <span className="label">Before (Reported)</span>
                      {issue.photoUrl ? (
                        <img src={issue.photoUrl} alt="Before" className="evidence-img" style={{ maxHeight: '250px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #e2e8f0' }} />
                      ) : (
                        <div style={{ height: '250px', background: '#e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>No Before Photo</div>
                      )}
                    </div>
                    <div className="photo-box">
                      <span className="label" style={{ color: '#166534', fontWeight: 'bold' }}>After (Resolved)</span>
                      {(issue.resolutionReport.afterPhotoUrl || issue.resolutionPhotoUrl) ? (
                        <img src={issue.resolutionReport.afterPhotoUrl || issue.resolutionPhotoUrl} alt="After" className="evidence-img" style={{ maxHeight: '250px', objectFit: 'cover', borderRadius: '8px', border: '3px solid #22c55e' }} />
                      ) : (
                        <div className="no-photo-placeholder">No resolution photo uploaded.</div>
                      )}
                    </div>
                  </div>
                </section>
              </>
            )}

            <hr className="section-divider" />

            {/* ── Status Controller ── */}
            <section className="panel-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">sync_alt</span>
                Status Lifecycle
              </h3>

              {issue.status === 'Flagged' && (
                <div className="flagged-notice">
                  <span className="material-symbols-outlined">flag</span>
                  This issue has been flagged for moderation. Review it, then set a lifecycle status or assign a worker to clear the flag.
                </div>
              )}
              
              <div className="status-stepper">
                {STATUS_LIFECYCLE.map((s, i) => {
                  const currentIdx = STATUS_LIFECYCLE.indexOf(issue.status);
                  const isCompleted = i < currentIdx;
                  const isCurrent = i === currentIdx;
                  
                  return (
                    <div key={s} className={`step ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''}`}>
                      <div className="step-indicator">
                        {isCompleted ? <span className="material-symbols-outlined">check</span> : (i + 1)}
                      </div>
                      <span className="step-label">{s}</span>
                      {i < STATUS_LIFECYCLE.length - 1 && <div className="step-line"></div>}
                    </div>
                  );
                })}
              </div>

              <div className="status-controls">
                {showResolveForm ? (
                  <div className="resolve-form-card" style={{ backgroundColor: '#f0fdf4', padding: '15px', borderRadius: '8px', border: '1px solid #bbf7d0', marginBottom: '15px' }}>
                    <h4 style={{ margin: '0 0 10px 0', color: '#166534', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>assignment_turned_in</span>
                      Submit Resolution Report
                    </h4>
                    
                    <div style={{ marginBottom: '10px' }}>
                      <label style={{ display: 'block', fontSize: '13px', color: '#14532d', marginBottom: '5px' }}>Action Taken Description *</label>
                      <textarea
                        className="note-input"
                        placeholder="What was done to fix the issue?"
                        value={resolveDescription}
                        onChange={(e) => setResolveDescription(e.target.value)}
                        rows={3}
                        style={{ borderColor: '#86efac' }}
                      />
                    </div>
                    
                    <div style={{ marginBottom: '15px' }}>
                      <label style={{ display: 'block', fontSize: '13px', color: '#14532d', marginBottom: '5px' }}>After Photo *</label>
                      <div className="photo-upload-container" style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        {resolvePhotoUrl ? (
                          <div style={{ position: 'relative' }}>
                            <img src={resolvePhotoUrl} alt="Resolved" style={{ width: '100px', height: '100px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #22c55e' }} />
                            <button onClick={() => setResolvePhotoUrl('')} style={{ position: 'absolute', top: '-8px', right: '-8px', background: 'white', color: '#ef4444', border: '1px solid #ef4444', borderRadius: '50%', width: '24px', height: '24px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>×</button>
                          </div>
                        ) : (
                          <>
                            <input type="file" id="resolve-photo" accept="image/*" style={{ display: 'none' }} onChange={async (e) => {
                              const file = e.target.files && e.target.files[0];
                              if (!file) return;
                              try {
                                // The API stores the image string itself, so it must be
                                // sendable data (a blob: URL only lives in this tab).
                                setResolvePhotoUrl(await readPhotoAsDataUrl(file));
                              } catch (readErr) {
                                setError('Could not read the selected photo. Please try another image.');
                              }
                            }} />
                            <label htmlFor="resolve-photo" className="btn-upload" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100px', height: '100px', border: '2px dashed #4ade80', borderRadius: '8px', color: '#15803d', cursor: 'pointer', backgroundColor: 'white' }}>
                              <span className="material-symbols-outlined">add_a_photo</span>
                              <span style={{ fontSize: '11px', marginTop: '5px' }}>Upload</span>
                            </label>
                          </>
                        )}
                        <div style={{ fontSize: '12px', color: '#166534', flex: 1 }}>
                          <p style={{ margin: '0 0 5px 0' }}><strong>Important:</strong> Please provide proof that this issue has been fixed — the photo must clearly show the resolved problem.</p>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button className="btn-status btn-success" onClick={() => handleStatusChange('Resolved')} disabled={saving || !resolvePhotoUrl || !resolveDescription}>
                        {saving ? 'Submitting...' : 'Submit Resolution'}
                      </button>
                      <button className="btn-status" style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }} onClick={() => setShowResolveForm(false)} disabled={saving}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <textarea
                      className="note-input"
                      placeholder="Optional note for status update..."
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      rows={2}
                    />
                    <div className="action-buttons-grid">
                      {offeredStatuses.map((s) => {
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
                      {offeredStatuses.length === 0 && (
                        <p style={GUIDANCE}>
                          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>info</span>
                          No status change is available to your role from "{issue.status}".
                        </p>
                      )}
                    </div>
                    {offeredStatuses.length > 0 && (
                      <p style={GUIDANCE}>
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>info</span>
                        From "{issue.status}" the valid next action is: {offeredStatuses.join(' or ')}.
                      </p>
                    )}
                    {needsContractorFirst && (
                      <p style={GUIDANCE_WARN}>
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>assignment_ind</span>
                        Assign a contractor first — "Assigned" means a contractor has taken the work.
                      </p>
                    )}
                    {officerWillBeRecorded && (
                      <p style={GUIDANCE_WARN}>
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>badge</span>
                        No contractor is assigned. Starting or resolving this work records you as the acting officer on the issue.
                      </p>
                    )}
                  </>
                )}
              </div>
            </section>

            {!isContractor && (
              <>
                <hr className="section-divider" />

                {/* ── Assignment Hub ── */}
                <section className="panel-section">
                  <h3 className="section-title">
                    <span className="material-symbols-outlined">engineering</span>
                    Contractor Assignment
                  </h3>
              <div className="assignment-card">
                <div className="current-assignee">
                  <span className="label">Currently Assigned:</span>
                  <div className="assignee-details">
                    <div className="avatar">{issue.assignedWorker?.name?.charAt(0) || '?'}</div>
                    <div className="info">
                      <span className="name">{issue.assignedWorker?.name || 'Unassigned'}</span>
                      {issue.assignedWorker?.contact && <span className="contact">{issue.assignedWorker.contact}</span>}
                    </div>
                  </div>
                </div>
                
                <div className="assignment-form">
                  {contractorError && (
                    <div className="error-banner">
                      {contractorError}
                      <button type="button" onClick={fetchContractors}>Retry</button>
                    </div>
                  )}
                  <select
                    className="worker-dropdown"
                    value={selectedContractorId}
                    onChange={(e) => setSelectedContractorId(e.target.value)}
                  >
                    <option value="">-- Select Contractor --</option>
                    {departmentContractors.length > 0 ? (
                      <optgroup label={`${issue.department} Contractors`}>
                        {departmentContractors.map(c => (
                          <option key={c._id} value={c._id}>{c.name} ({c.status || 'Available'})</option>
                        ))}
                      </optgroup>
                    ) : (
                      <option disabled>{contractorError ? 'Contractor list unavailable' : 'No contractors available'}</option>
                    )}
                  </select>
                  <button
                    className="btn-assign"
                    onClick={handleAssignContractor}
                    disabled={saving || !selectedContractorId || selectedContractorId === issue.assignedWorker?.workerId}
                  >
                    {saving ? 'Assigning...' : 'Assign'}
                  </button>
                </div>
              </div>
            </section>
            </>
            )}

            <hr className="section-divider" />

            {/* ── Audit Trail ── */}
            <section className="panel-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">history</span>
                Audit Trail & History
              </h3>
              <div className="timeline-container">
                {issue.auditTrail && issue.auditTrail.length > 0 ? (
                  [...issue.auditTrail].reverse().map((entry, i) => (
                    <div key={i} className="timeline-item">
                      <div className="timeline-marker"></div>
                      <div className="timeline-content">
                        <div className="timeline-header">
                          <span className="actor">{entry.actor}</span>
                          <span className="role tag">{entry.actorRole || 'System'}</span>
                          <span className="time">{formatDate(entry.timestamp)}</span>
                        </div>
                        <p className="note">{entry.note}</p>
                        {entry.oldValue && entry.newValue && (
                          <div className="change-log">
                            <span className="old">{entry.oldValue}</span>
                            <span className="material-symbols-outlined arrow">arrow_right_alt</span>
                            <span className="new">{entry.newValue}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="no-history">No audit trail available for this issue.</p>
                )}
                
                {/* Legacy timeline fallback */}
                {issue.timeline && issue.timeline.length > 0 && (
                  <div className="legacy-timeline">
                    <h4 className="legacy-title">Initial Reports</h4>
                    {[...issue.timeline].reverse().map((entry, i) => (
                      <div key={`tl-${i}`} className="timeline-item">
                        <div className="timeline-marker"></div>
                        <div className="timeline-content">
                          <div className="timeline-header">
                            <span className="actor">{entry.status}</span>
                            <span className="time">{entry.time}</span>
                          </div>
                          <p className="note">{entry.note}</p>
                        </div>
                      </div>
                    ))}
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
