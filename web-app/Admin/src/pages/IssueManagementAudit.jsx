import { useEffect, useState, useCallback, useMemo } from 'react';
import Layout from '../components/Layout';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import './IssueManagementAudit.css';

export default function IssueManagementAudit() {
  const [issues, setIssues] = useState([]);
  const [filteredIssues, setFilteredIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalCount, setTotalCount] = useState(0);

  const navigate = useNavigate();
  const { user } = useAuth();
  const isContractor = user?.role === 'contractor';

  // Filters
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'government', 'contractor'
  const [filters, setFilters] = useState({
    department: '',
    status: '',
    priority: '',
    search: '',
  });

  // Pagination
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // ─── Fetch issues from backend ───
  const fetchIssues = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { limit: 100 };
      if (filters.status) params.status = filters.status;
      const data = await api.getIssues(params);
      // Backend returns a flat array
      setIssues(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Fetch issues error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load issues. Make sure the backend is running.');
    } finally {
      setLoading(false);
    }
  }, [filters.status]);

  // ─── Client-side filtering ───
  useEffect(() => {
    let result = [...issues].filter(issue => issue.status !== 'Verified/Closed');

    if (filters.search) {
      const s = filters.search.toLowerCase();
      result = result.filter(issue =>
        (issue.ticketId || '').toLowerCase().includes(s) ||
        (issue.title || '').toLowerCase().includes(s) ||
        (issue.category || '').toLowerCase().includes(s) ||
        (issue.locationName || '').toLowerCase().includes(s)
      );
    }

    if (filters.department) {
      result = result.filter(issue => issue.department === filters.department);
    }

    if (filters.priority) {
      result = result.filter(issue => {
        const score = issue.priorityScore || 0;
        if (filters.priority === 'Critical') return score >= 4.5;
        if (filters.priority === 'High') return score >= 3.5 && score < 4.5;
        if (filters.priority === 'Medium') return score >= 2.5 && score < 3.5;
        if (filters.priority === 'Low') return score < 2.5;
        return true;
      });
    }

    if (activeTab === 'government') {
      result = result.filter(issue => !!issue.wardId);
    } else if (activeTab === 'contractor') {
      result = result.filter(issue => !issue.wardId);
    }

    setFilteredIssues(result);
    setTotalCount(result.length);
    setPage(1);
  }, [issues, filters, activeTab]);

  // ─── Pagination ───
  const paginatedIssues = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredIssues.slice(start, start + rowsPerPage);
  }, [filteredIssues, page, rowsPerPage]);

  const totalPages = Math.ceil(totalCount / rowsPerPage) || 1;

  useEffect(() => { fetchIssues(); }, [fetchIssues]);

  // ─── Filter helpers ───
  const handleFilterChange = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));
  const clearFilters = () => setFilters({ department: '', status: '', priority: '', search: '' });
  const handlePageChange = (p) => { if (p >= 1 && p <= totalPages) setPage(p); };

  // ─── Open the detail panel ───
  const openIssuePanel = (issueId) => {
    console.log('Opening issue panel for:', issueId);
    setSelectedIssueId(issueId);
  };

  // ─── Utility functions ───
  const getPriorityInfo = (score) => {
    if (score >= 4.5) return { label: 'Critical', className: 'priority-critical' };
    if (score >= 3.5) return { label: 'High', className: 'priority-high' };
    if (score >= 2.5) return { label: 'Medium', className: 'priority-medium' };
    return { label: 'Low', className: 'priority-low' };
  };

  const getStatusColor = (status) => ({
    'Reported': '#0c56d0',
    'Acknowledged': '#6750a4',
    'Assigned': '#006d41',
    'In Progress': '#0c56d0',
    'Resolved': '#006d41',
    'Verified/Closed': '#6750a4',
    'Flagged': '#ba1a1a',
  }[status] || '#666');

  const formatSLA = (hours) => {
    if (hours === undefined || hours === null) return '-';
    if (hours <= 0) return 'OVERDUE';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}m`;
  };

  const getSlaClass = (issue) => {
    if (issue.status === 'Resolved' || issue.status === 'Verified/Closed') return 'sla-done';
    if (!issue.slaHoursRemaining || issue.slaHoursRemaining <= 0) return 'sla-critical';
    if (issue.slaHoursRemaining <= 4) return 'sla-critical';
    if (issue.slaHoursRemaining <= 12) return 'sla-warning';
    return 'sla-normal';
  };

  // ─── Dropdown options from data ───
  const departments = useMemo(() =>
    [...new Set(issues.map(i => i.department).filter(Boolean))].sort()
  , [issues]);

  const STATUSES = ['Reported', 'Acknowledged', 'Assigned', 'In Progress', 'Resolved', 'Verified/Closed', 'Flagged'];
  const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];

  // ─── Loading state ───
  if (loading && issues.length === 0) {
    return (
      <Layout>
        <div className="issues-page">
          <div className="issues-header">
            <div>
              <h1 className="page-title">Issue Management</h1>
              <p className="page-subtitle">Loading issues from server...</p>
            </div>
          </div>
          <div className="data-grid-wrapper">
            <div style={{ padding: '60px', textAlign: 'center', color: 'var(--color-on-surface-variant)' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '48px', animation: 'spin 1s linear infinite' }}>progress_activity</span>
              <p>Loading issues...</p>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="issues-page">
        {/* ── Page Header ── */}
        <div className="issues-header">
          <div>
            <h1 className="page-title">Issue Management</h1>
            <p className="page-subtitle">{isContractor ? 'Manage and update your assigned tasks.' : 'Manage and monitor city infrastructure requests across all wards.'}</p>
          </div>
          <div className="header-actions">
            <button className="btn-outline" onClick={fetchIssues}>
              <span className="material-symbols-outlined">refresh</span>
              <span className="btn-text">Refresh</span>
            </button>
          </div>
        </div>

        {/* ── Error Banner ── */}
        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
            <button className="retry-btn" onClick={fetchIssues}>Retry</button>
          </div>
        )}

        {/* ── Gov vs Contractor Tabs ── */}
        {!isContractor && (
          <div className="role-tabs" style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
            <button 
              className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
              style={{ padding: '8px 16px', background: activeTab === 'all' ? '#e0f2fe' : 'transparent', color: activeTab === 'all' ? '#0369a1' : '#64748b', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}
            >All Issues</button>
            <button 
              className={`tab-btn ${activeTab === 'government' ? 'active' : ''}`}
              onClick={() => setActiveTab('government')}
              style={{ padding: '8px 16px', background: activeTab === 'government' ? '#f0fdf4' : 'transparent', color: activeTab === 'government' ? '#15803d' : '#64748b', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', gap: '5px', alignItems: 'center' }}
            ><span className="material-symbols-outlined" style={{ fontSize: '18px' }}>account_balance</span> Government (Ward Admins)</button>
            <button 
              className={`tab-btn ${activeTab === 'contractor' ? 'active' : ''}`}
              onClick={() => setActiveTab('contractor')}
              style={{ padding: '8px 16px', background: activeTab === 'contractor' ? '#fef3c7' : 'transparent', color: activeTab === 'contractor' ? '#b45309' : '#64748b', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', gap: '5px', alignItems: 'center' }}
            ><span className="material-symbols-outlined" style={{ fontSize: '18px' }}>engineering</span> Contractors (Workers)</button>
          </div>
        )}

        {/* ── Filters ── */}
        <div className="filters-panel">
          <div className="filters-grid">
            <div className="filter-group search-group">
              <label className="filter-label">Search</label>
              <div className="search-input-wrapper">
                <span className="material-symbols-outlined search-icon">search</span>
                <input
                  className="filter-search"
                  placeholder="Search by ID, title, category..."
                  type="text"
                  value={filters.search}
                  onChange={(e) => handleFilterChange('search', e.target.value)}
                />
              </div>
            </div>
            {!isContractor && (
              <div className="filter-group">
                <label className="filter-label">Department</label>
                <select className="filter-select" value={filters.department} onChange={(e) => handleFilterChange('department', e.target.value)}>
                  <option value="">All Departments</option>
                  {departments.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            )}
            <div className="filter-group">
              <label className="filter-label">Status</label>
              <select className="filter-select" value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)}>
                <option value="">All Statuses</option>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <label className="filter-label">Priority</label>
              <select className="filter-select" value={filters.priority} onChange={(e) => handleFilterChange('priority', e.target.value)}>
                <option value="">All Priorities</option>
                {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="filter-actions">
            <button className="btn-text-primary" onClick={clearFilters}>Clear Filters</button>
          </div>
        </div>

        {/* ── Data Grid ── */}
        <div className="data-grid-wrapper">
          <div className="data-grid-scroll">
            <table className="data-grid">
              <thead>
                <tr>
                  <th>ID</th>
                  <th className="col-thumb">Photo</th>
                  <th>Title / Category</th>
                  <th>Location</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Assigned To</th>
                  <th>SLA</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedIssues.length > 0 ? paginatedIssues.map((issue) => {
                  const priorityInfo = getPriorityInfo(issue.priorityScore);
                  const statusColor = getStatusColor(issue.status);
                  const slaClass = getSlaClass(issue);
                  const slaText = (issue.status === 'Resolved' || issue.status === 'Verified/Closed')
                    ? 'Completed' : formatSLA(issue.slaHoursRemaining);

                  return (
                    <tr
                      key={issue._id}
                      className="data-row"
                      onClick={() => navigate(`/issues/${issue._id}`)}
                    >
                      <td className="cell-id">{issue.ticketId || issue._id?.slice(-8)}</td>
                      <td>
                        {issue.photoUrl ? (
                          <img className="issue-thumb" src={issue.photoUrl} alt={issue.category} />
                        ) : (
                          <div className="issue-thumb placeholder">
                            <span className="material-symbols-outlined">image</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="cell-title-group">
                          <span className="cell-title">{issue.title}</span>
                          <span className="cell-category">{issue.category}</span>
                        </div>
                      </td>
                      <td>{issue.locationName || '-'}</td>
                      <td><span className={`issue-priority ${priorityInfo.className}`}>{priorityInfo.label}</span></td>
                      <td>
                        <span className="status-indicator">
                          <span className="status-dot" style={{ backgroundColor: statusColor }}></span>
                          {issue.status}
                        </span>
                      </td>
                      <td>
                        {issue.assignedWorker?.name ? (
                          <div className="assignee-info">
                            <div className="assignee-avatar">{issue.assignedWorker.name?.charAt(0) || '?'}</div>
                            <span>{issue.assignedWorker.name}</span>
                          </div>
                        ) : (
                          <span className="unassigned-text">Unassigned</span>
                        )}
                      </td>
                      <td className={slaClass}>{slaText}</td>
                      <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                        <div className="action-btns">
                          <button className="action-btn" onClick={() => navigate(`/issues/${issue._id}`)} title="View Details">
                            <span className="material-symbols-outlined">visibility</span>
                          </button>
                          <button className="action-btn" onClick={() => navigate(`/issues/${issue._id}`)} title="Edit Issue">
                            <span className="material-symbols-outlined">edit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan="9" className="no-data">
                      <span className="material-symbols-outlined">inbox</span>
                      <p>No issues found{filters.search || filters.department || filters.status || filters.priority ? ' matching your filters' : ''}</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* ── Pagination ── */}
          <div className="pagination-bar">
            <div className="pagination-info">
              Showing <strong>{totalCount > 0 ? (page - 1) * rowsPerPage + 1 : 0}</strong> - <strong>{Math.min(page * rowsPerPage, totalCount)}</strong> of <strong>{totalCount}</strong> issues
            </div>
            <div className="pagination-controls">
              <div className="rows-per-page">
                <span>Rows per page:</span>
                <select className="pagination-select" value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="page-nav">
                <button className="page-btn" disabled={page === 1} onClick={() => handlePageChange(page - 1)}>
                  <span className="material-symbols-outlined">chevron_left</span>
                </button>
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                  const p = i + 1;
                  return (
                    <button key={p} className={`page-number ${page === p ? 'active' : ''}`} onClick={() => handlePageChange(p)}>
                      {p}
                    </button>
                  );
                })}
                <button className="page-btn" disabled={page === totalPages} onClick={() => handlePageChange(page + 1)}>
                  <span className="material-symbols-outlined">chevron_right</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}