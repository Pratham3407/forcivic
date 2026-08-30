import { useEffect, useState, useCallback, useMemo } from 'react';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import './IssueManagementAudit.css';

export default function IssueManagementAudit() {
  const [issues, setIssues] = useState([]);
  const [filteredIssues, setFilteredIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [filters, setFilters] = useState({
    department: 'All Departments',
    status: 'All Statuses',
    priority: 'All Priorities',
    ward: 'All Wards',
    search: '',
  });

  // Pagination
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Fetch issues from API
  const fetchIssues = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = {
        limit: 100, // Fetch more for client-side filtering
        ...(filters.department !== 'All Departments' && { department: filters.department }),
        ...(filters.status !== 'All Statuses' && { status: filters.status }),
        ...(filters.priority !== 'All Priorities' && { priority: filters.priority }),
        ...(filters.ward !== 'All Wards' && { ward: filters.ward }),
      };

      const data = await api.getIssues(params);
      const issuesData = data || [];

      setIssues(issuesData);
      setTotalCount(issuesData.length);
      setPage(1); // Reset to first page on filter change
    } catch (err) {
      console.error('Fetch issues error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load issues');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Apply filters client-side (for instant feedback)
  useEffect(() => {
    let result = [...issues];

    if (filters.search) {
      const search = filters.search.toLowerCase();
      result = result.filter(issue =>
        (issue.ticketId || '').toLowerCase().includes(search) ||
        (issue.title || '').toLowerCase().includes(search) ||
        (issue.category || '').toLowerCase().includes(search) ||
        (issue.locationName || '').toLowerCase().includes(search)
      );
    }

    if (filters.department !== 'All Departments') {
      result = result.filter(issue => issue.department === filters.department);
    }

    if (filters.status !== 'All Statuses') {
      result = result.filter(issue => issue.status === filters.status);
    }

    if (filters.priority !== 'All Priorities') {
      result = result.filter(issue => {
        const priorityScore = issue.priorityScore || 0;
        if (filters.priority === 'Critical') return priorityScore >= 4.5;
        if (filters.priority === 'High') return priorityScore >= 3.5 && priorityScore < 4.5;
        if (filters.priority === 'Medium') return priorityScore >= 2.5 && priorityScore < 3.5;
        if (filters.priority === 'Low') return priorityScore < 2.5;
        return true;
      });
    }

    if (filters.ward !== 'All Wards') {
      // Ward filtering would need ward data from backend
      // For now, using pincode as proxy
      result = result.filter(issue => issue.pincode === filters.ward);
    }

    setFilteredIssues(result);
    setTotalCount(result.length);
    setPage(1);
  }, [issues, filters]);

  // Pagination
  const paginatedIssues = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return filteredIssues.slice(start, start + rowsPerPage);
  }, [filteredIssues, page, rowsPerPage]);

  const totalPages = Math.ceil(totalCount / rowsPerPage) || 1;

  // Fetch on mount and filter changes
  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  // Handle filter changes
  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const handleSearchChange = (e) => {
    handleFilterChange('search', e.target.value);
  };

  const clearFilters = () => {
    setFilters({
      department: 'All Departments',
      status: 'All Statuses',
      priority: 'All Priorities',
      ward: 'All Wards',
      search: '',
    });
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setPage(newPage);
    }
  };

  // Handle issue actions
  const handleViewIssue = async (issueId) => {
    try {
      const issue = await api.getIssueById(issueId);
      // Could open a modal or navigate to detail view
      console.log('View issue:', issue);
      alert(`Viewing issue ${issue.ticketId || issue._id}`);
    } catch (err) {
      console.error('View issue error:', err);
    }
  };

  const handleEditIssue = async (issueId) => {
    try {
      const issue = await api.getIssueById(issueId);
      console.log('Edit issue:', issue);
      alert(`Editing issue ${issue.ticketId || issue._id}`);
    } catch (err) {
      console.error('Edit issue error:', err);
    }
  };

  const handleStatusChange = async (issueId, newStatus) => {
    try {
      await api.updateIssueStatus(issueId, newStatus, `Status updated via admin portal`);
      await fetchIssues(); // Refresh
    } catch (err) {
      console.error('Status change error:', err);
      alert('Failed to update status');
    }
  };

  // Format date for display
  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Format SLA time
  const formatSLA = (hours) => {
    if (!hours && hours !== 0) return '-';
    if (hours <= 0) return 'OVERDUE';
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return `${h}h ${m}m`;
  };

  // Get priority label and class
  const getPriorityInfo = (priorityScore) => {
    if (priorityScore >= 4.5) return { label: 'Critical', className: 'priority-critical' };
    if (priorityScore >= 3.5) return { label: 'High', className: 'priority-high' };
    if (priorityScore >= 2.5) return { label: 'Medium', className: 'priority-medium' };
    return { label: 'Low', className: 'priority-low' };
  };

  // Get status dot color
  const getStatusColor = (status) => {
    const colors = {
      'Reported': 'var(--color-primary)',
      'Acknowledged': 'var(--color-tertiary)',
      'Assigned': 'var(--color-secondary)',
      'In Progress': 'var(--color-primary)',
      'Resolved': 'var(--color-secondary)',
      'Verified/Closed': 'var(--color-tertiary)',
    };
    return colors[status] || 'var(--color-outline)';
  };

  // Get SLA class
  const getSlaClass = (issue) => {
    if (issue.status === 'Resolved' || issue.status === 'Verified/Closed') return 'sla-done';
    if (!issue.slaHoursRemaining || issue.slaHoursRemaining <= 0) return 'sla-critical';
    if (issue.slaHoursRemaining <= 4) return 'sla-critical';
    if (issue.slaHoursRemaining <= 12) return 'sla-warning';
    return 'sla-normal';
  };

  // Get unique values for filter dropdowns
  const departments = useMemo(() => {
    const depts = [...new Set(issues.map(i => i.department).filter(Boolean))].sort();
    return ['All Departments', ...depts];
  }, [issues]);

  const statuses = useMemo(() => {
    return ['All Statuses', 'Reported', 'Acknowledged', 'Assigned', 'In Progress', 'Resolved', 'Verified/Closed'];
  }, []);

  const priorities = useMemo(() => {
    return ['All Priorities', 'Critical', 'High', 'Medium', 'Low'];
  }, []);

  const wards = useMemo(() => {
    const wardList = [...new Set(issues.map(i => i.pincode).filter(Boolean))].sort();
    return ['All Wards', ...wardList.map(w => `Ward ${w.slice(-2)}`)];
  }, [issues]);

  if (loading && issues.length === 0) {
    return (
      <Layout>
        <div className="issues-page loading">
          <div className="issues-header">
            <div className="skeleton-text medium" style={{width: '300px'}}></div>
          </div>
          <div className="filters-panel skeleton">
            <div className="skeleton-text short"></div>
          </div>
          <div className="data-grid-wrapper">
            <div className="data-grid-scroll">
              <table className="data-grid">
                <thead>
                  <tr>
                    <th></th><th>ID</th><th>Thumbnail</th><th>Category</th><th>Location</th>
                    <th>Ward</th><th>Priority</th><th>Status</th><th>Assigned</th><th>SLA</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {[...Array(5)].map((_, i) => (
                    <tr key={i} className="data-row skeleton-row">
                      <td><div className="skeleton-checkbox"></div></td>
                      <td><div className="skeleton-text short"></div></td>
                      <td><div className="skeleton-thumb"></div></td>
                      <td><div className="skeleton-text short"></div></td>
                      <td><div className="skeleton-text medium"></div></td>
                      <td><div className="skeleton-text short"></div></td>
                      <td><div className="skeleton-badge"></div></td>
                      <td><div className="skeleton-badge"></div></td>
                      <td><div className="skeleton-assignee"></div></td>
                      <td><div className="skeleton-text short"></div></td>
                      <td><div className="skeleton-actions"></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="issues-page">
        {/* Page Header */}
        <div className="issues-header">
          <div>
            <h1 className="page-title">Issue Management</h1>
            <p className="page-subtitle">Manage and monitor city infrastructure requests and alerts across all wards.</p>
          </div>
          <div className="header-actions">
            <button className="btn-outline" onClick={() => fetchIssues()}>
              <span className="material-symbols-outlined">refresh</span>
              <span className="btn-text">Refresh</span>
            </button>
            <button className="btn-outline">
              <span className="material-symbols-outlined">upload</span>
              <span className="btn-text">Export CSV</span>
            </button>
            <button className="btn-outline">
              <span className="material-symbols-outlined">picture_as_pdf</span>
              <span className="btn-text">Export PDF</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
            <button className="retry-btn" onClick={fetchIssues}>Retry</button>
          </div>
        )}

        {/* Filters */}
        <div className="filters-panel">
          <div className="filters-grid">
            <div className="filter-group search-group">
              <label className="filter-label">Search</label>
              <div className="search-input-wrapper">
                <span className="material-symbols-outlined search-icon">search</span>
                <input
                  className="filter-search"
                  placeholder="Search by ID, title, category, location..."
                  type="text"
                  value={filters.search}
                  onChange={handleSearchChange}
                />
              </div>
            </div>
            <div className="filter-group">
              <label className="filter-label">Department</label>
              <select className="filter-select" value={filters.department} onChange={(e) => handleFilterChange('department', e.target.value)}>
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <label className="filter-label">Status</label>
              <select className="filter-select" value={filters.status} onChange={(e) => handleFilterChange('status', e.target.value)}>
                {statuses.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <label className="filter-label">Priority</label>
              <select className="filter-select" value={filters.priority} onChange={(e) => handleFilterChange('priority', e.target.value)}>
                {priorities.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="filter-group">
              <label className="filter-label">Ward</label>
              <select className="filter-select" value={filters.ward} onChange={(e) => handleFilterChange('ward', e.target.value)}>
                {wards.map(w => <option key={w} value={w}>{w}</option>)}
              </select>
            </div>
          </div>
          <div className="filter-actions">
            <button className="btn-text-primary" onClick={clearFilters}>Clear Filters</button>
          </div>
        </div>

        {/* Data Grid */}
        <div className="data-grid-wrapper">
          <div className="data-grid-scroll">
            <table className="data-grid">
              <thead>
                <tr>
                  <th className="col-checkbox"><input type="checkbox" /></th>
                  <th>ID</th>
                  <th className="col-thumb">Thumbnail</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th>Ward</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Assigned</th>
                  <th>SLA</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedIssues.length > 0 ? paginatedIssues.map((issue) => {
                  const priorityInfo = getPriorityInfo(issue.priorityScore);
                  const statusColor = getStatusColor(issue.status);
                  const slaClass = getSlaClass(issue);
                  const slaText = issue.status === 'Resolved' || issue.status === 'Verified/Closed'
                    ? 'Completed'
                    : formatSLA(issue.slaHoursRemaining);

                  return (
                    <tr key={issue._id || issue.ticketId} className="data-row">
                      <td><input type="checkbox" /></td>
                      <td className="cell-id">{issue.ticketId || issue._id}</td>
                      <td>
                        {issue.photoUrl ? (
                          <img className="issue-thumb" src={issue.photoUrl} alt={issue.category} />
                        ) : (
                          <div className="issue-thumb placeholder">
                            <span className="material-symbols-outlined">image</span>
                          </div>
                        )}
                      </td>
                      <td>{issue.category}</td>
                      <td>{issue.locationName}</td>
                      <td className="cell-ward">{issue.pincode ? `Ward ${issue.pincode.slice(-2)}` : '-'}</td>
                      <td><span className={`issue-priority ${priorityInfo.className}`}>{priorityInfo.label}</span></td>
                      <td>
                        <span className="status-indicator">
                          <span className="status-dot" style={{backgroundColor: statusColor}}></span>
                          {issue.status}
                        </span>
                      </td>
                      <td>
                        {issue.assignedWorker ? (
                          <div className="assignee-info">
                            <div className="assignee-avatar">
                              {issue.assignedWorker.avatarUrl ? (
                                <img src={issue.assignedWorker.avatarUrl} alt={issue.assignedWorker.name} />
                              ) : (
                                issue.assignedWorker.name?.charAt(0)
                              )}
                            </div>
                            <span>{issue.assignedWorker.name}</span>
                          </div>
                        ) : (
                          <div className="assignee-info">
                            <span className="unassigned-badge">UN</span>
                            <span className="unassigned-text">Unassigned</span>
                          </div>
                        )}
                      </td>
                      <td className={slaClass}>{slaText}</td>
                      <td className="col-actions">
                        <div className="action-btns">
                          <button className="action-btn" onClick={() => handleViewIssue(issue._id || issue.ticketId)} title="View">
                            <span className="material-symbols-outlined">visibility</span>
                          </button>
                          <button className="action-btn" onClick={() => handleEditIssue(issue._id || issue.ticketId)} title="Edit">
                            <span className="material-symbols-outlined">edit</span>
                          </button>
                          <button className="action-btn" title="More">
                            <span className="material-symbols-outlined">more_vert</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                }) : (
                  <tr>
                    <td colSpan="11" className="no-data">
                      <span className="material-symbols-outlined">inbox</span>
                      <p>No issues found matching your filters</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="pagination-bar">
            <div className="pagination-info">
              Showing <strong>{totalCount > 0 ? (page - 1) * rowsPerPage + 1 : 0}</strong> - <strong>{Math.min(page * rowsPerPage, totalCount)}</strong> of <strong>{totalCount}</strong> issues
            </div>
            <div className="pagination-controls">
              <div className="rows-per-page">
                <span>Rows per page:</span>
                <select className="pagination-select" value={rowsPerPage} onChange={(e) => setRowsPerPage(Number(e.target.value))}>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="page-nav">
                <button className="page-btn" disabled={page === 1} onClick={() => handlePageChange(page - 1)}>
                  <span className="material-symbols-outlined">chevron_left</span>
                </button>
                <span className="current-page">
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                    <button
                      key={p}
                      className={`page-number ${page === p ? 'active' : ''}`}
                      onClick={() => handlePageChange(p)}
                    >
                      {p}
                    </button>
                  ))}
                </span>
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