import { useState, useEffect, useCallback } from 'react';
import { api, AdminApiError } from '../services/api';
import './IssueDetailPanel.css';

const STATUS_FLOW = ['Reported', 'Acknowledged', 'Assigned', 'In Progress', 'Resolved', 'Verified/Closed'];

export default function IssueDetailPanel({ issueId, onClose, onUpdated }) {
  const [issue, setIssue] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  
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
        setSelectedWorkerId(data.assignedWorker.workerId);
      } else {
        setSelectedWorkerId('');
      }
    } catch (err) {
      console.error('Fetch issue detail error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load issue details');
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  const fetchWorkers = useCallback(async () => {
    try {
      const data = await api.getWorkers({ limit: 100 });
      setWorkers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch workers:', err);
    }
  }, []);

  useEffect(() => {
    if (issueId) {
      fetchIssue();
      fetchWorkers();
    }
  }, [issueId, fetchIssue, fetchWorkers]);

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
    if (newStatus === 'Resolved' && !showResolveForm && !issue.resolutionReport) {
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
        resolutionReport = {
          description: resolveDescription || statusNote,
          afterPhotoUrl: resolvePhotoUrl,
          location: issue.location // Mocking geolocation as the original location for desktop users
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

  const handleAssignWorker = async () => {
    if (!selectedWorkerId) {
      setError('Please select a worker first.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const targetId = issue.ticketId || issue._id;
      const worker = workers.find(w => (w._id === selectedWorkerId || w.workerId === selectedWorkerId));
      await api.assignWorkerToIssue(targetId, {
        workerId: selectedWorkerId,
        workerName: worker?.name || 'Worker',
        workerContact: worker?.contact || '',
      });
      setSuccessMsg(`Worker assigned successfully`);
      await fetchIssue();
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to assign worker');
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

  const departmentWorkers = issue
    ? workers.filter(w => w.department === issue.department || !issue.department)
    : [];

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
                      <img src={issue.resolutionReport.afterPhotoUrl} alt="After" className="evidence-img" style={{ maxHeight: '250px', objectFit: 'cover', borderRadius: '8px', border: '3px solid #22c55e' }} />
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
                {STATUS_FLOW.map((s, i) => {
                  const currentIdx = STATUS_FLOW.indexOf(issue.status);
                  const isCompleted = i < currentIdx;
                  const isCurrent = i === currentIdx;
                  
                  return (
                    <div key={s} className={`step ${isCompleted ? 'completed' : ''} ${isCurrent ? 'current' : ''}`}>
                      <div className="step-indicator">
                        {isCompleted ? <span className="material-symbols-outlined">check</span> : (i + 1)}
                      </div>
                      <span className="step-label">{s}</span>
                      {i < STATUS_FLOW.length - 1 && <div className="step-line"></div>}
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
                            <input type="file" id="resolve-photo" accept="image/*" style={{ display: 'none' }} onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                setResolvePhotoUrl(URL.createObjectURL(e.target.files[0]));
                              }
                            }} />
                            <label htmlFor="resolve-photo" className="btn-upload" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100px', height: '100px', border: '2px dashed #4ade80', borderRadius: '8px', color: '#15803d', cursor: 'pointer', backgroundColor: 'white' }}>
                              <span className="material-symbols-outlined">add_a_photo</span>
                              <span style={{ fontSize: '11px', marginTop: '5px' }}>Upload</span>
                            </label>
                          </>
                        )}
                        <div style={{ fontSize: '12px', color: '#166534', flex: 1 }}>
                          <p style={{ margin: '0 0 5px 0' }}><strong>Important:</strong> Please ensure the photo clearly shows the resolved problem.</p>
                          <p style={{ margin: 0 }}>The location must match the original reported location.</p>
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
                      {STATUS_FLOW.map(s => {
                        if (s === issue.status) return null;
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
                  </>
                )}
              </div>
            </section>

            <hr className="section-divider" />

            {/* ── Assignment Hub ── */}
            <section className="panel-section">
              <h3 className="section-title">
                <span className="material-symbols-outlined">engineering</span>
                Worker Assignment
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
                  <select
                    className="worker-dropdown"
                    value={selectedWorkerId}
                    onChange={(e) => setSelectedWorkerId(e.target.value)}
                  >
                    <option value="">-- Select Worker --</option>
                    {departmentWorkers.length > 0 ? (
                      <optgroup label={`${issue.department} Workers`}>
                        {departmentWorkers.map(w => (
                          <option key={w._id} value={w._id}>{w.name} ({w.status || 'Available'})</option>
                        ))}
                      </optgroup>
                    ) : null}
                    <optgroup label="All Workers">
                      {workers.map(w => (
                        <option key={w._id} value={w._id}>{w.name} — {w.department}</option>
                      ))}
                    </optgroup>
                  </select>
                  <button
                    className="btn-assign"
                    onClick={handleAssignWorker}
                    disabled={saving || !selectedWorkerId || selectedWorkerId === issue.assignedWorker?.workerId}
                  >
                    {saving ? 'Assigning...' : 'Assign'}
                  </button>
                </div>
              </div>
            </section>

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
