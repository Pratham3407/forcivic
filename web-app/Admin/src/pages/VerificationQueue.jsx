import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
// Same authority rule the API enforces for Resolved → Verified/Closed.
import { VERIFIER_ROLES } from '../shared/constants';
import './VerificationQueue.css';

export default function VerificationQueue() {
  const { user } = useAuth();
  const canApprove = VERIFIER_ROLES.includes(user?.role);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [processingId, setProcessingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [reworkNote, setReworkNote] = useState('');

  const fetchVerifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getIssues({ status: 'Resolved' }); // 'Resolved' means pending verification
      setIssues(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Fetch verification issues error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load verification queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVerifications();
  }, []);

  const handleApprove = async (id) => {
    setProcessingId(id);
    try {
      await api.updateIssueStatus(id, 'Verified/Closed', 'Work verified and approved by Admin.');
      setIssues(prev => prev.filter(issue => (issue.ticketId || issue._id) !== id));
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : 'Failed to approve issue');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (id) => {
    if (!reworkNote.trim()) {
      alert('Please provide a note for rework.');
      return;
    }
    setProcessingId(id);
    try {
      await api.updateIssueStatus(id, 'In Progress', `REWORK REQUIRED: ${reworkNote}`);
      setIssues(prev => prev.filter(issue => (issue.ticketId || issue._id) !== id));
      setRejectingId(null);
      setReworkNote('');
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : 'Failed to reject issue');
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    return new Date(dateStr).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <Layout>
        <div className="verification-page loading">
          <span className="material-symbols-outlined spinner">progress_activity</span>
          <p>Loading Verification Queue...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="verification-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">Verification & Approval Queue</h1>
            <p className="page-subtitle">Review worker resolutions and approve or send for rework.</p>
          </div>
          <div className="header-actions">
            <span className="queue-count">{issues.length} Pending</span>
            <button className="btn-refresh" onClick={fetchVerifications}>
              <span className="material-symbols-outlined">refresh</span>
            </button>
          </div>
        </header>

        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
          </div>
        )}

        {issues.length === 0 && !error ? (
          <div className="empty-state">
            <span className="material-symbols-outlined">verified</span>
            <h3>All Caught Up!</h3>
            <p>No issues pending verification.</p>
          </div>
        ) : (
          <div className="verification-grid">
            {issues.map(issue => {
              const id = issue.ticketId || issue._id;
              const beforePhoto = issue.photoUrl || (issue.media && issue.media.length > 0 ? issue.media[0].url : 'https://via.placeholder.com/400x300?text=No+Before+Photo');
              const rawAfter = issue.resolutionReport?.afterPhotoUrl;
              const afterPhoto = rawAfter || issue.resolutionPhotoUrl;
              
              return (
                <div key={id} className="verification-card">
                  <div className="card-header">
                    <div className="issue-meta">
                      <span className="issue-id">{id}</span>
                      <span className="issue-category">{issue.category}</span>
                    </div>
                    <span className="issue-time">{formatDate(issue.updatedAt)}</span>
                  </div>

                  <h3 className="issue-title">{issue.title}</h3>
                  <p className="issue-location">
                    <span className="material-symbols-outlined">location_on</span>
                    {issue.locationName || 'Unknown Location'}
                  </p>

                  <div className="worker-info">
                    <span className="material-symbols-outlined">engineering</span>
                    <span>Resolved by: <strong>{issue.assignedWorker?.name || 'Unknown Worker'}</strong></span>
                  </div>

                  <div className="photo-comparison">
                    <div className="photo-box">
                      <span className="photo-label before">Before (Reported)</span>
                      <img src={beforePhoto} alt="Before" className="issue-photo" />
                    </div>
                    <div className="photo-box">
                      <span className="photo-label after">After (Resolved)</span>
                      {afterPhoto ? (
                        <img src={afterPhoto} alt="After" className="issue-photo" />
                      ) : (
                        <div className="no-photo-placeholder">No resolution photo uploaded.</div>
                      )}
                    </div>
                  </div>

                  {canApprove ? (
                    rejectingId === id ? (
                      <div className="rework-form">
                        <label>Reason for Rework:</label>
                        <textarea 
                          value={reworkNote}
                          onChange={(e) => setReworkNote(e.target.value)}
                          placeholder="Explain what needs to be fixed..."
                          rows="2"
                          className="rework-input"
                        />
                        <div className="rework-actions">
                          <button className="btn-cancel" onClick={() => setRejectingId(null)}>Cancel</button>
                          <button 
                            className="btn-submit-rework" 
                            onClick={() => handleReject(id)}
                            disabled={processingId === id}
                          >
                            {processingId === id ? 'Processing...' : 'Send to Rework'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="card-actions">
                        <button 
                          className="btn-reject" 
                          onClick={() => { setRejectingId(id); setReworkNote(''); }}
                          disabled={processingId === id}
                        >
                          <span className="material-symbols-outlined">close</span>
                          Reject & Rework
                        </button>
                        <button 
                          className="btn-approve" 
                          onClick={() => handleApprove(id)}
                          disabled={processingId === id}
                        >
                          <span className="material-symbols-outlined">check</span>
                          {processingId === id ? 'Approving...' : 'Approve & Close'}
                        </button>
                      </div>
                    )
                  ) : (
                    <div className="pending-zone-admin-badge" style={{ padding: '16px', textAlign: 'center', backgroundColor: '#f1f5f9', borderRadius: '8px', color: '#64748b', fontWeight: '500' }}>
                      <span className="material-symbols-outlined" style={{ verticalAlign: 'middle', marginRight: '8px', fontSize: '20px' }}>hourglass_empty</span>
                      Pending Zone Admin Approval
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
