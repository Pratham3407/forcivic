import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import ContractorDetailPanel from '../components/ContractorDetailPanel';
import { api, AdminApiError } from '../services/api';
import './ContractorOperations.css';

export default function ContractorOperations() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const zoneId = searchParams.get('zoneId');
  const [contractors, setContractors] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedContractorId, setSelectedContractorId] = useState(null);
  const [departmentFilter, setDepartmentFilter] = useState('');

  const fetchContractorsAndStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { role: 'contractor' };
      if (zoneId) params.zoneId = zoneId;
      
      const contractorsData = await api.getAdmins(params);
      const dataArray = Array.isArray(contractorsData) ? contractorsData : [];
      setContractors(dataArray);
      
      // Calculate basic stats manually since backend doesn't have a specific stats endpoint anymore
      const active = dataArray.filter(c => c.isActive).length;
      setStats({
        totalContractors: dataArray.length,
        statusCounts: { available: active, leave: dataArray.length - active },
        topPerformers: []
      });
    } catch (err) {
      console.error('Fetch error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load contractor data');
    } finally {
      setLoading(false);
    }
  }, [zoneId]);

  useEffect(() => {
    fetchContractorsAndStats();
  }, [fetchContractorsAndStats]);

  const filteredContractors = useMemo(() => {
    if (!departmentFilter) return contractors;
    return contractors.filter(w => w.department === departmentFilter);
  }, [contractors, departmentFilter]);

  const departments = useMemo(() => {
    return [...new Set(contractors.map(w => w.department).filter(Boolean))].sort();
  }, [contractors]);

  const getStatusDisplay = (status) => {
    if (status === 'active' || status === 'AVAILABLE') return { label: 'AVAILABLE', cls: 'available' };
    if (status === 'on_leave' || status === 'ON LEAVE') return { label: 'ON LEAVE', cls: 'leave' };
    if (status === 'left') return { label: 'LEFT', cls: 'leave' };
    return { label: 'BUSY', cls: 'busy' }; // Fallback
  };

  if (loading && contractors.length === 0) {
    return (
      <Layout>
        <div className="contractors-page">
          <div className="panel-loading" style={{ height: '50vh' }}>
            <span className="material-symbols-outlined spinner">progress_activity</span>
            <p>Loading contractor data...</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="contractors-page">
        <div className="contractors-layout">
          {/* Left: Header + Grid */}
          <div className="contractors-main">
            <header className="contractors-header">
              <div>
                <h1 className="page-title">Contractor Management Hub</h1>
                <p className="page-subtitle">Manage assigned contractors for municipal work.</p>
              </div>
              <div className="contractors-filters">
                <select 
                  className="filter-select-sm" 
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                >
                  <option value="">All Departments</option>
                  {departments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
                {zoneId && (
                  <button className="btn-filter" style={{ color: 'var(--color-error)', borderColor: 'var(--color-error)' }} onClick={() => setSearchParams({})}>
                    <span className="material-symbols-outlined">close</span>
                    <span>Clear Zone</span>
                  </button>
                )}
                <button className="btn-filter" onClick={fetchContractorsAndStats}>
                  <span className="material-symbols-outlined">refresh</span>
                  <span>Refresh</span>
                </button>
                <button className="btn-primary" onClick={() => navigate('/contractors/create')}>
                  <span className="material-symbols-outlined">add</span>
                  <span>New Contractor</span>
                </button>
              </div>
            </header>

            {error && (
              <div className="error-banner mb-16">
                <span className="material-symbols-outlined">error</span>
                <span>{error}</span>
              </div>
            )}

            <div className="contractors-grid">
              {filteredContractors.length > 0 ? filteredContractors.map((w) => {
                const statusInfo = getStatusDisplay(w.status);
                // If they are active but have a heavy workload, visually mark them as busy
                if (statusInfo.cls === 'available' && w.workload >= 80) {
                  statusInfo.label = 'BUSY';
                  statusInfo.cls = 'busy';
                }

                return (
                  <div key={w._id} className={`contractor-card ${statusInfo.cls === 'leave' ? 'on-leave' : ''}`}>
                    <div className="contractor-top">
                      <div className="contractor-identity">
                        <div className="contractor-avatar">
                          {w.name?.charAt(0) || '?'}
                        </div>
                        <div>
                          <h3 className="contractor-name">{w.name}</h3>
                          <p className="contractor-dept">{w.department}</p>
                        </div>
                      </div>
                      <div className="contractor-status-area">
                        <div className={`status-toggle ${statusInfo.cls}`}></div>
                        <span className={`status-label ${statusInfo.cls}`}>{statusInfo.label}</span>
                      </div>
                    </div>

                    <div className={`workload-section ${statusInfo.cls === 'leave' ? 'dimmed' : ''}`}>
                      <div className="workload-header">
                        <span>Workload Capacity</span>
                        <strong>{w.workload || 0}%</strong>
                      </div>
                      <div className="workload-track">
                        <div 
                          className="workload-fill" 
                          style={{
                            width: `${w.workload || 0}%`, 
                            backgroundColor: (w.workload || 0) >= 80 ? 'var(--color-error)' : 'var(--color-primary)'
                          }}
                        ></div>
                      </div>
                    </div>

                    <div className="contractor-stats">
                      <div className="stat-box">
                        <p className="stat-label">Active Issues</p>
                        <p className="stat-value">{w.activeIssuesCount || 0}</p>
                      </div>
                      <div className="stat-box stat-divider">
                        <p className="stat-label">ID</p>
                        <p className="stat-value text-sm">{w.contractorId?.slice(-6) || 'N/A'}</p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button 
                        className="contractor-action-btn"
                        onClick={() => setSelectedContractorId(w._id)}
                      >
                        View Details
                      </button>
                      <button 
                        className="contractor-action-btn"
                        style={{ backgroundColor: 'var(--color-surface-container-high)', color: 'var(--color-on-surface)' }}
                        onClick={() => navigate(`/contractors/edit/${w._id}`)}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>edit</span>
                        Edit
                      </button>
                    </div>
                  </div>
                );
              }) : (
                <div className="no-contractors-found">
                  <span className="material-symbols-outlined">engineering</span>
                  <p>No contractors found matching your criteria.</p>
                </div>
              )}
            </div>
          </div>

          {/* Right: Insights Panel */}
          <aside className="insights-panel">
            <h2 className="insights-title">Insights Panel</h2>

            {/* Fleet Statistics */}
            <section className="insight-section">
              <h3 className="insight-heading">Fleet Statistics</h3>
              <div className="stat-cards">
                <div className="stat-card">
                  <p className="stat-card-label">TOTAL CONTRACTORS</p>
                  <p className="stat-card-value primary">{stats?.totalContractors || 0}</p>
                </div>
                <div className="stat-card">
                  <p className="stat-card-label">AVAILABLE</p>
                  <p className="stat-card-value secondary">{stats?.statusBreakdown?.active || 0}</p>
                </div>
              </div>
            </section>

            {/* Dept Capacity */}
            <section className="insight-section">
              <div className="insight-heading-row">
                <h3 className="insight-heading">Dept. Distribution</h3>
                <span className="material-symbols-outlined" style={{fontSize: '16px', color: 'var(--color-outline)'}}>info</span>
              </div>
              <div className="capacity-bars">
                {stats?.departmentCounts && Object.entries(stats.departmentCounts).map(([dept, count], idx) => {
                  const percentage = Math.round((count / (stats.totalContractors || 1)) * 100);
                  const colors = ['var(--color-primary)', 'var(--color-secondary)', 'var(--color-error)', 'var(--color-tertiary)'];
                  const color = colors[idx % colors.length];
                  
                  return (
                    <div key={dept} className="cap-bar">
                      <div className="cap-bar-header">
                        <span>{dept}</span>
                        <strong>{count} ({percentage}%)</strong>
                      </div>
                      <div className="cap-track">
                        <div className="cap-fill" style={{width: `${percentage}%`, backgroundColor: color}}></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Personnel Status Chart */}
            <section className="insight-section chart-section">
              <h3 className="insight-heading">Personnel Status</h3>
              <div className="bar-chart">
                {(() => {
                  const total = stats?.totalContractors || 1;
                  const active = stats?.statusBreakdown?.active || 0;
                  const leave = stats?.statusBreakdown?.onLeave || 0;
                  // Busy is just simulated here based on workload or we can just say "active"
                  return (
                    <>
                      <div className="bar-col">
                        <div className="bar-visual" style={{height: `${(active/total)*100}%`, backgroundColor: 'var(--color-secondary)'}}></div>
                        <span className="bar-label">AVAIL</span>
                      </div>
                      <div className="bar-col">
                        <div className="bar-visual" style={{height: `${(leave/total)*100}%`, backgroundColor: 'var(--color-outline)'}}></div>
                        <span className="bar-label">LEAVE</span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </section>

          </aside>
        </div>
      </div>

      {selectedContractorId && (
        <ContractorDetailPanel
          contractorId={selectedContractorId}
          onClose={() => setSelectedContractorId(null)}
          onUpdated={fetchContractorsAndStats}
        />
      )}
    </Layout>
  );
}
