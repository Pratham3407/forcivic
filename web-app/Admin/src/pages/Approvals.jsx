import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import './Profile.css'; // Reuse some profile CSS

export default function Approvals() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    try {
      const res = await api.getPendingProfileRequests();
      setRequests(res.data);
    } catch (err) {
      setError('Failed to load pending requests.');
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async (id, action) => {
    setProcessingId(id);
    try {
      await api.reviewProfileRequest(id, action);
      // Remove from list
      setRequests(prev => prev.filter(r => r._id !== id));
    } catch (err) {
      alert(err instanceof AdminApiError ? err.message : `Failed to ${action} request`);
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="profile-container loading">Loading Approvals...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="profile-container" style={{maxWidth: '1000px'}}>
        <div className="profile-header">
          <div className="profile-title-group">
            <span className="material-symbols-outlined header-icon">fact_check</span>
            <h2>Profile Update Approvals</h2>
          </div>
          <span className="profile-badge">
            {requests.length} Pending
          </span>
        </div>

        <div className="profile-content">
          {error && <div className="alert alert-error">{error}</div>}
          
          {requests.length === 0 && !error ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--color-on-surface-variant)' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '48px', opacity: 0.5 }}>check_circle</span>
              <p>All caught up! No pending profile requests.</p>
            </div>
          ) : (
            <div className="requests-list" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {requests.map(req => (
                <div key={req._id} style={{ 
                  border: '1px solid var(--color-outline-variant)', 
                  borderRadius: '12px', 
                  padding: '20px',
                  backgroundColor: 'var(--color-surface)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                    <div>
                      <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', color: 'var(--color-on-surface)' }}>
                        {req.requesterId?.name || 'Unknown User'}
                      </h3>
                      <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-on-surface-variant)' }}>
                        {req.requesterModel} • ID: {req.requesterId?.adminId || req.requesterId?.workerId} • Dept: {req.requesterId?.department}
                      </p>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--color-outline)' }}>
                      Requested: {new Date(req.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div style={{ backgroundColor: 'var(--color-surface-container-lowest)', padding: '16px', borderRadius: '8px', marginBottom: '20px' }}>
                    <h4 style={{ margin: '0 0 12px 0', fontSize: '13px', textTransform: 'uppercase', color: 'var(--color-outline)' }}>Requested Changes</h4>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      {Object.entries(req.requestedChanges).map(([field, value]) => (
                        <div key={field}>
                          <span style={{ fontSize: '12px', color: 'var(--color-on-surface-variant)', display: 'block', marginBottom: '2px' }}>{field.charAt(0).toUpperCase() + field.slice(1)}</span>
                          <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--color-on-surface)' }}>{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                    <button 
                      onClick={() => handleReview(req._id, 'reject')}
                      disabled={processingId === req._id}
                      style={{ 
                        padding: '8px 20px', 
                        backgroundColor: 'transparent', 
                        border: '1px solid var(--color-error)', 
                        color: 'var(--color-error)', 
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontWeight: '600'
                      }}
                    >
                      Reject
                    </button>
                    <button 
                      onClick={() => handleReview(req._id, 'approve')}
                      disabled={processingId === req._id}
                      style={{ 
                        padding: '8px 20px', 
                        backgroundColor: 'var(--color-primary)', 
                        border: 'none', 
                        color: 'var(--color-on-primary)', 
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontWeight: '600'
                      }}
                    >
                      {processingId === req._id ? 'Processing...' : 'Approve & Apply'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
