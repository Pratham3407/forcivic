import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import WorkerDetailPanel from '../components/WorkerDetailPanel';
import { api, AdminApiError } from '../services/api';
import './WorkforceOperations.css';

export default function WorkforceOperations() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const zoneId = searchParams.get('zoneId');
  const [workers, setWorkers] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState(null);
  const [departmentFilter, setDepartmentFilter] = useState('');

  const fetchWorkersAndStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = zoneId ? { zoneId } : {};
      const [workersData, statsData] = await Promise.all([
        api.getWorkers(params),
        api.getWorkerStats()
      ]);
      setWorkers(Array.isArray(workersData) ? workersData : []);
      setStats(statsData);
    } catch (err) {
      console.error('Fetch error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load workforce data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkersAndStats();
  }, [fetchWorkersAndStats, zoneId]);

  const filteredWorkers = useMemo(() => {
    if (!departmentFilter) return workers;
    return workers.filter(w => w.department === departmentFilter);
  }, [workers, departmentFilter]);

  const departments = useMemo(() => {
    return [...new Set(workers.map(w => w.department).filter(Boolean))].sort();
  }, [workers]);

  const getStatusDisplay = (status) => {
    if (status === 'active' || status === 'AVAILABLE') return { label: 'AVAILABLE', cls: 'available' };
    if (status === 'on_leave' || status === 'ON LEAVE') return { label: 'ON LEAVE', cls: 'leave' };
    if (status === 'left') return { label: 'LEFT', cls: 'leave' };
    return { label: 'BUSY', cls: 'busy' }; // Fallback
  };

  if (loading && workers.length === 0) {
    return (
      <Layout>
        <div className="workers-page">
          <div className="panel-loading" style={{ height: '50vh' }}>
            <span className="material-symbols-outlined spinner">progress_activity</span>
            <p>Loading workforce data...</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="workers-page">
        <div className="workers-layout">
          {/* Left: Header + Grid */}
          <div className="workers-main">
            <header className="workers-header">
              <div>
                <h1 className="page-title">Worker Management Hub</h1>
                <p className="page-subtitle">Real-time status and allocation for municipal personnel.</p>
              </div>
              <div className="workers-filters">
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
                <button className="btn-filter" onClick={fetchWorkersAndStats}>
                  <span className="material-symbols-outlined">refresh</span>
                  <span>Refresh</span>
                </button>
                <button className="btn-primary" onClick={() => navigate('/workers/create')}>
                  <span className="material-symbols-outlined">add</span>
                  <span>New Worker</span>
                </button>
              </div>
            </header>

            {error && (
              <div className="error-banner mb-16">
                <span className="material-symbols-outlined">error</span>
                <span>{error}</span>
              </div>
            )}

            <div className="workers-grid">
              {filteredWorkers.length > 0 ? filteredWorkers.map((w) => {
                const statusInfo = getStatusDisplay(w.status);
                // If they are active but have a heavy workload, visually mark them as busy
                if (statusInfo.cls === 'available' && w.workload >= 80) {
                  statusInfo.label = 'BUSY';
                  statusInfo.cls = 'busy';
                }

                return (
                  <div key={w._id} className={`worker-card ${statusInfo.cls === 'leave' ? 'on-leave' : ''}`}>
                    <div className="worker-top">
                      <div className="worker-identity">
                        <div className="worker-avatar">
                          {w.name?.charAt(0) || '?'}
                        </div>
                        <div>
                          <h3 className="worker-name">{w.name}</h3>
                          <p className="worker-dept">{w.department}</p>
                        </div>
                      </div>
                      <div className="worker-status-area">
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

                    <div className="worker-stats">
                      <div className="stat-box">
                        <p className="stat-label">Active Issues</p>
                        <p className="stat-value">{w.activeIssuesCount || 0}</p>
                      </div>
                      <div className="stat-box stat-divider">
                        <p className="stat-label">ID</p>
                        <p className="stat-value text-sm">{w.workerId?.slice(-6) || 'N/A'}</p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button 
                        className="btn-assign"
                        onClick={() => setSelectedWorkerId(w._id)}
                      >
                        View Details
                      </button>
                      <button 
                        className="btn-assign"
                        style={{ backgroundColor: 'var(--color-surface-container-high)', color: 'var(--color-on-surface)' }}
                        onClick={() => navigate(`/workers/edit/${w._id}`)}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>edit</span>
                        Edit
                      </button>
                    </div>
                  </div>
                );
              }) : (
                <div className="no-workers-found">
                  <span className="material-symbols-outlined">engineering</span>
                  <p>No workers found matching your criteria.</p>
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
                  <p className="stat-card-label">TOTAL WORKERS</p>
                  <p className="stat-card-value primary">{stats?.totalWorkers || 0}</p>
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
                  const percentage = Math.round((count / (stats.totalWorkers || 1)) * 100);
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
                  const total = stats?.totalWorkers || 1;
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

      {selectedWorkerId && (
        <WorkerDetailPanel
          workerId={selectedWorkerId}
          onClose={() => setSelectedWorkerId(null)}
          onUpdated={fetchWorkersAndStats}
        />
      )}
    </Layout>
  );
}
