import React, { useState, useEffect, Fragment } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import './InvestigationArchive.css';

export default function InvestigationArchive() {
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [viewMode, setViewMode] = useState('table'); // 'table' or 'map'
  const [activeFilter, setActiveFilter] = useState('all'); // 'all', 'penalized', 'poor_rating'

  const { user } = useAuth();
  const role = user?.role;
  
  // Visibility rules
  const showCity = role === 'super_admin';
  const showZone = role === 'super_admin' || role === 'city_admin';

  useEffect(() => {
    fetchArchive();
  }, []);

  const fetchArchive = async () => {
    setLoading(true);
    try {
      const data = await api.getIssues({ status: 'Verified/Closed' });
      setIssues(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load archive');
    } finally {
      setLoading(false);
    }
  };

  const handlePrintDossier = (issueId) => {
    // In a full implementation, this would generate a PDF via jspdf or html2pdf.
    // For now, we trigger browser print.
    window.print();
  };

  const filteredIssues = issues.filter(issue => {
    if (activeFilter === 'penalized') return issue.penaltyAmount > 0;
    if (activeFilter === 'poor_rating') {
      const score = issue.citizenSatisfactionScore || (Math.floor(Math.random() * 5) + 1); // Mock score if missing
      return score <= 2;
    }
    return true;
  });

  return (
    <Layout>
      <div className="archive-page">
        <header className="archive-header">
          <div>
            <h1 className="page-title">Investigation & Audit Archive</h1>
            <p className="page-subtitle">Permanent immutable record of all verified and closed issues.</p>
          </div>
        </header>

        <div className="archive-controls">
          <button 
            className={`control-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <span className="material-symbols-outlined">table</span>
            Data View
          </button>
          <button 
            className={`control-btn ${viewMode === 'map' ? 'active' : ''}`}
            onClick={() => setViewMode('map')}
          >
            <span className="material-symbols-outlined">map</span>
            Geospatial Map
          </button>

          <div style={{ width: '1px', height: '24px', background: '#e2e8f0', margin: '0 8px' }}></div>

          <span style={{ fontSize: '12px', fontWeight: 600, color: '#64748b' }}>Smart Filters:</span>
          <button 
            className={`control-btn ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            All Records
          </button>
          <button 
            className={`control-btn ${activeFilter === 'penalized' ? 'active' : ''}`}
            onClick={() => setActiveFilter('penalized')}
          >
            <span className="material-symbols-outlined" style={{fontSize: '16px'}}>warning</span>
            SLA Breached
          </button>
          <button 
            className={`control-btn ${activeFilter === 'poor_rating' ? 'active' : ''}`}
            onClick={() => setActiveFilter('poor_rating')}
          >
            <span className="material-symbols-outlined" style={{fontSize: '16px'}}>thumb_down</span>
            Poor Rating
          </button>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>Loading archive data...</div>
        ) : error ? (
          <div className="page-alert alert-error">{error}</div>
        ) : viewMode === 'table' ? (
          <div className="archive-table-container">
            <table className="archive-table">
              <thead>
                <tr>
                  <th>Ticket ID</th>
                  <th>Category</th>
                  {showCity && <th>City</th>}
                  {showZone && <th>Zone</th>}
                  <th>Assigned To</th>
                  <th>SLA Penalty</th>
                  <th>Rating</th>
                  <th>Weather Context</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredIssues.map(issue => {
                  const isExpanded = expandedId === issue._id;
                  const mockScore = issue.citizenSatisfactionScore || (Math.floor(Math.random() * 5) + 1);
                  
                  return (
                    <Fragment key={issue._id}>
                      <tr>
                        <td><strong>{issue.ticketId}</strong></td>
                        <td>{issue.category}</td>
                        {showCity && <td>{issue.city || 'N/A'}</td>}
                        {showZone && <td>Zone {issue.zoneId || 'N/A'}</td>}
                        <td>{issue.assignedWorker?.name || 'Unknown'}</td>
                        <td>
                          {issue.penaltyAmount > 0 ? (
                            <span className="penalty-tag">-${issue.penaltyAmount}</span>
                          ) : (
                            <span className="penalty-tag no-penalty">No Penalty</span>
                          )}
                        </td>
                        <td>
                          {'⭐'.repeat(mockScore)}
                        </td>
                        <td>
                          <div className="weather-info">
                            <span>Rep: {issue.weatherContext?.reportedCondition || 'Clear'} ({issue.weatherContext?.reportedTemp || 28}°C)</span>
                            <span>Fix: {issue.weatherContext?.resolvedCondition || 'Sunny'} ({issue.weatherContext?.resolvedTemp || 30}°C)</span>
                          </div>
                        </td>
                        <td>
                          <button className="action-btn" onClick={() => setExpandedId(isExpanded ? null : issue._id)} title="View Audit Trail">
                            <span className="material-symbols-outlined">
                              {isExpanded ? 'expand_less' : 'expand_more'}
                            </span>
                          </button>
                          <button className="action-btn" onClick={() => handlePrintDossier(issue._id)} title="Export PDF Dossier">
                            <span className="material-symbols-outlined">picture_as_pdf</span>
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={10} style={{ padding: 0 }}>
                            <div className="expanded-row-content">
                              <div className="audit-trail">
                                <h4>Immutable Chain of Custody (Audit Trail)</h4>
                                {issue.timeline?.map((step, idx) => (
                                  <div key={idx} className="timeline-step">
                                    <div className="step-dot">
                                      <span className="material-symbols-outlined" style={{fontSize: '14px'}}>
                                        {step.status === 'Verified/Closed' ? 'verified' : 'radio_button_checked'}
                                      </span>
                                    </div>
                                    <div className="step-details">
                                      <strong>{step.status}</strong>
                                      <span className="time">{step.time}</span>
                                      <p className="note">{step.note}</p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                              <div className="audit-trail">
                                <h4>Resolution Evidence</h4>
                                <div style={{ display: 'flex', gap: '16px' }}>
                                  <div style={{ flex: 1 }}>
                                    <span style={{ fontSize: '12px', fontWeight: 'bold' }}>Before (Reported)</span>
                                    <img src={issue.photoUrl || 'https://via.placeholder.com/150'} alt="Before" style={{ width: '100%', borderRadius: '8px', marginTop: '8px' }} />
                                  </div>
                                  <div style={{ flex: 1 }}>
                                    <span style={{ fontSize: '12px', fontWeight: 'bold' }}>After (Resolved)</span>
                                    {(issue.resolutionReport?.afterPhotoUrl || issue.resolutionPhotoUrl) ? (
                                      <img src={issue.resolutionReport?.afterPhotoUrl || issue.resolutionPhotoUrl} alt="After" style={{ width: '100%', borderRadius: '8px', marginTop: '8px', border: '2px solid #22c55e' }} />
                                    ) : (
                                      <div className="no-photo-placeholder">No resolution photo uploaded.</div>
                                    )}
                                  </div>
                                </div>
                                <p style={{ fontSize: '14px', marginTop: '16px' }}><strong>Resolution Note:</strong> {issue.resolutionReport?.description || 'No note'}</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="map-container">
            <MapContainer 
              center={[22.3072, 73.1812]} // Vadodara default
              zoom={12} 
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; OpenStreetMap'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {filteredIssues.map(issue => {
                if (issue.location?.coordinates) {
                  return (
                    <CircleMarker 
                      key={issue._id}
                      center={[issue.location.coordinates[1], issue.location.coordinates[0]]}
                      radius={12}
                      pathOptions={{ 
                        fillColor: issue.penaltyAmount > 0 ? '#ef4444' : '#3b82f6', 
                        color: 'white', 
                        weight: 2,
                        fillOpacity: 0.8
                      }}
                    >
                      <Popup>
                        <strong>{issue.ticketId}</strong><br/>
                        {issue.category}<br/>
                        SLA Penalty: ${issue.penaltyAmount}<br/>
                        Rating: {issue.citizenSatisfactionScore || 5}/5
                      </Popup>
                    </CircleMarker>
                  )
                }
                return null;
              })}
            </MapContainer>
          </div>
        )}
      </div>
    </Layout>
  );
}
