import { useEffect, useState, useCallback, useMemo } from 'react';
import Layout from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api, AdminApiError } from '../services/api';
import { useNavigate } from 'react-router-dom';
import { subscribeEvents } from '../services/socket';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import './Dashboard.css';
import './IssueManagementAudit.css';

// No extra libraries needed since HeatmapLayer was removed (deprecated in Maps API v3.65)

// Helper component to control map camera
function MapController({ hotspot }) {
  const map = useMap();
  useEffect(() => {
    if (hotspot && hotspot.bounds) {
      map.flyToBounds(hotspot.bounds, { duration: 1.5, padding: [20, 20] });
    }
  }, [hotspot, map]);
  return null;
}

export default function Dashboard() {
  const { user } = useAuth();
  const isContractor = user?.role === 'contractor';
  const [kpis, setKpis] = useState({
    totalIssues: { value: 0, change: '+0%', open: 0 },
    criticalHazards: { value: 0, change: '+0', active: 0 },
    resolvedToday: { value: 0, change: '0%', tickets: 0 },
  });
  const [priorityQueue, setPriorityQueue] = useState([]);
  const [mapMarkers, setMapMarkers] = useState([]);
  const [departmentPerformance, setDepartmentPerformance] = useState([]);
  const [recentIssues, setRecentIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const [activeMapFilter, setActiveMapFilter] = useState('All');
  const [hotspotIndex, setHotspotIndex] = useState(0);
  const [showAllRecords, setShowAllRecords] = useState(false);

  // Helper to format time ago
  const formatTimeAgo = (dateString) => {
    if (!dateString) return 'Unknown';
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const handleMapFilterChange = (filter) => {
    setActiveMapFilter(filter);
    setHotspotIndex(0);
  };

  // Removed useJsApiLoader as Leaflet doesn't require an API key load

  const defaultCenter = useMemo(() => {
    if (mapMarkers.length > 0) {
      const sumLat = mapMarkers.reduce((sum, m) => sum + m.lat, 0);
      const sumLng = mapMarkers.reduce((sum, m) => sum + m.lng, 0);
      return { lat: sumLat / mapMarkers.length, lng: sumLng / mapMarkers.length };
    }
    
    // Fallback to user's geographic area if defined
    if (user?.assignedArea) {
      try {
        const area = JSON.parse(user.assignedArea);
        if (area.type === 'Polygon' || area.type === 'MultiPolygon') {
          // Flatten all coordinate arrays to find the bounding box center
          let coords = [];
          const extractCoords = (arr) => {
            if (typeof arr[0] === 'number') coords.push(arr);
            else arr.forEach(extractCoords);
          };
          extractCoords(area.coordinates);
          
          if (coords.length > 0) {
            const sumLat = coords.reduce((sum, c) => sum + c[1], 0);
            const sumLng = coords.reduce((sum, c) => sum + c[0], 0);
            return { lat: sumLat / coords.length, lng: sumLng / coords.length };
          }
        } else if (area.type === 'Point') {
          return { lat: area.coordinates[1], lng: area.coordinates[0] };
        }
      } catch (e) {
        // eslint-disable-next-line no-unused-vars
        const _ignore = e;
        // ignore malformed JSON
      }
    }

    // Default fallback to India approx center if no issues
    return { lat: 20.5937, lng: 78.9629 };
  }, [mapMarkers, user]);

  // Fetch all dashboard data
  const fetchDashboardData = useCallback(async (isBackground = false) => {
    if (!isBackground) {
      setLoading(true);
    }
    setError(null);

    try {
      // Fetch data
      const issuesData = await api.getIssues(); // Removed limit to get true totals per scope

      // Process issues for KPIs
      const issues = issuesData || [];
      const totalIssues = issues.length;
      const openIssues = issues.filter(i => i.status !== 'Resolved' && i.status !== 'Verified/Closed').length;
      const criticalIssues = issues.filter(i => i.priority === 'Critical' || i.priorityScore >= 4.5).length;
      const resolvedToday = issues.filter(i => {
        if (i.status === 'Resolved' || i.status === 'Verified/Closed') {
          const resolvedDate = new Date(i.updatedAt || i.createdAt);
          const today = new Date();
          return resolvedDate.toDateString() === today.toDateString();
        }
        return false;
      }).length;

      setKpis({
        totalIssues: {
          value: totalIssues,
          change: totalIssues > 0 ? '—' : '0',
          open: openIssues,
        },
        criticalHazards: {
          value: criticalIssues,
          change: criticalIssues > 0 ? '—' : '0',
          active: criticalIssues,
        },
        resolvedToday: {
          value: resolvedToday,
          change: resolvedToday > 0 ? '—' : '0',
          tickets: resolvedToday,
        }
      });

      // Process priority queue from issues
      const queue = issues
        .filter(i => i.status !== 'Resolved' && i.status !== 'Verified/Closed')
        .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0))
        .slice(0, 10)
        .map(issue => ({
          id: issue.ticketId || issue._id,
          priority: issue.priorityScore >= 4.5 ? 'CRITICAL' : issue.priorityScore >= 3.5 ? 'HIGH' : issue.priorityScore >= 2.5 ? 'MEDIUM' : 'LOW',
          title: issue.title,
          department: issue.department,
          location: issue.locationName,
          timeAgo: formatTimeAgo(issue.createdAt),
        }));

      setPriorityQueue(queue);

      // Map markers from open/in-progress issues with coordinates
      const markers = issues
        .filter(i => i.location?.coordinates && i.status !== 'Resolved' && i.status !== 'Verified/Closed')
        .slice(0, 50)
        .map(issue => ({
          id: issue.ticketId || issue._id,
          lat: issue.location.coordinates[1],
          lng: issue.location.coordinates[0],
          priority: issue.priorityScore >= 4.5 ? 'critical' : issue.priorityScore >= 3.5 ? 'high' : 'medium',
          title: issue.title,
          status: issue.status,
          department: issue.department
        }));

      setMapMarkers(markers);

      // Department performance from issue resolution rates
      const depts = [...new Set(issues.map(i => i.department).filter(Boolean))];
      const perf = depts.slice(0, 4).map(dept => {
        const deptIssues = issues.filter(i => i.department === dept);
        const resolved = deptIssues.filter(i => i.status === 'Resolved' || i.status === 'Verified/Closed').length;
        const rate = deptIssues.length > 0 ? Math.round((resolved / deptIssues.length) * 100) : 0;
        return {
          name: dept,
          rate,
        };
      });

      setDepartmentPerformance(perf);

      // Recent issues (storing full objects for the rich data grid)
      setRecentIssues(issues);

    } catch (err) {
      console.error('Dashboard fetch error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line
    fetchDashboardData(false);

    // Set up real-time updates via polling (or Socket.io later)
    const interval = setInterval(() => fetchDashboardData(true), 30000); // Every 30 seconds
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  // Live updates: real-time events arrive on scope rooms (Socket.io), each
  // triggering a silent background refresh. Polling stays as a fallback.
  useEffect(() => {
    return subscribeEvents(() => {
      fetchDashboardData(true);
    });
  }, [fetchDashboardData]);

  // Get priority badge class for map popup and AI queue
  function getPriorityClass(priority) {
    const classes = {
      CRITICAL: 'priority-critical',
      HIGH: 'priority-high',
      MEDIUM: 'priority-medium',
      LOW: 'priority-low',
    };
    return classes[priority] || 'priority-medium';
  }

  // Get status badge class for map popup
  function getStatusClass(status) {
    const classes = {
      'Reported': 'status-reported',
      'Acknowledged': 'status-acknowledged',
      'Assigned': 'status-assigned',
      'In Progress': 'status-in-progress',
      'Resolved': 'status-resolved',
      'Verified/Closed': 'status-verified',
      'Flagged': 'status-flagged',
    };
    return classes[status] || 'status-default';
  }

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

  const filteredMapMarkers = useMemo(() => {
    if (activeMapFilter === 'All') return mapMarkers;
    return mapMarkers.filter(m => m.department && m.department.toLowerCase().includes(activeMapFilter.toLowerCase()));
  }, [mapMarkers, activeMapFilter]);

  const hotspots = useMemo(() => {
    if (!filteredMapMarkers || filteredMapMarkers.length === 0) return [];
    
    const HOTSPOT_RADIUS = 0.15; // Roughly 15-20km distance to group markers
    const clusters = [];
    
    filteredMapMarkers.forEach(marker => {
      let added = false;
      for (let cluster of clusters) {
        const dist = Math.sqrt(
          Math.pow(cluster.center.lat - marker.lat, 2) + 
          Math.pow(cluster.center.lng - marker.lng, 2)
        );
        if (dist < HOTSPOT_RADIUS) {
          cluster.markers.push(marker);
          cluster.bounds[0][0] = Math.min(cluster.bounds[0][0], marker.lat);
          cluster.bounds[0][1] = Math.min(cluster.bounds[0][1], marker.lng);
          cluster.bounds[1][0] = Math.max(cluster.bounds[1][0], marker.lat);
          cluster.bounds[1][1] = Math.max(cluster.bounds[1][1], marker.lng);
          
          cluster.center.lat = (cluster.center.lat * (cluster.markers.length - 1) + marker.lat) / cluster.markers.length;
          cluster.center.lng = (cluster.center.lng * (cluster.markers.length - 1) + marker.lng) / cluster.markers.length;
          added = true;
          break;
        }
      }
      if (!added) {
        clusters.push({
          center: { lat: marker.lat, lng: marker.lng },
          markers: [marker],
          bounds: [
            [marker.lat, marker.lng], // sw
            [marker.lat, marker.lng]  // ne
          ]
        });
      }
    });

    // Pad the bounds slightly so markers aren't sitting on the exact edge of the screen
    clusters.forEach(c => {
      c.bounds[0][0] -= 0.05; // min lat
      c.bounds[0][1] -= 0.05; // min lng
      c.bounds[1][0] += 0.05; // max lat
      c.bounds[1][1] += 0.05; // max lng
    });

    // Sort hotspots by severity (number of issues)
    return clusters.sort((a, b) => b.markers.length - a.markers.length);
  }, [filteredMapMarkers]);

  if (loading) {
    return (
      <Layout>
        <div className="dashboard-container loading">
          <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {[1,2,3].map(i => (
              <div key={i} className="bento-card kpi-card skeleton">
                <div className="kpi-header">
                  <div className="skeleton-text short"></div>
                  <div className="skeleton-text tiny"></div>
                </div>
                <div className="kpi-value-group">
                  <div className="skeleton-text large"></div>
                  <div className="skeleton-text small"></div>
                </div>
              </div>
            ))}
          </div>
          <div className="middle-row">
            <div className="bento-card map-section skeleton">
              <div className="card-header">
                <div className="skeleton-text medium"></div>
              </div>
              <div className="map-container skeleton"></div>
            </div>
            <div className="bento-card queue-section skeleton">
              <div className="card-header">
                <div className="skeleton-text medium"></div>
              </div>
              <div className="queue-list">
                {[1,2,3,4].map(i => (
                  <div key={i} className="queue-item skeleton">
                    <div className="skeleton-text short"></div>
                    <div className="skeleton-text medium"></div>
                    <div className="skeleton-text small"></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="dashboard-container">
        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
            <button className="retry-btn" onClick={fetchDashboardData}>Retry</button>
          </div>
        )}

        {/* Greeting Section */}
        <div className="dashboard-greeting" style={{ marginBottom: '8px', paddingLeft: '8px' }}>
          <h1 style={{ 
            fontSize: '32px', 
            fontWeight: '800', 
            color: '#0f172a', 
            marginBottom: '8px', 
            fontFamily: "'Outfit', sans-serif",
            letterSpacing: '-0.02em'
          }}>
            {getGreeting()}, <span style={{ color: 'var(--color-primary)' }}>{user?.name || 'Innovator'}</span>!
          </h1>
          <p style={{ 
            fontSize: '16px', 
            color: '#64748b', 
            margin: 0, 
            fontFamily: "'Inter', sans-serif",
            fontWeight: '500'
          }}>
            Welcome back to the Admin Panel. Your Admin ID is: <span style={{ color: '#0f172a', fontWeight: '700' }}>{user?.ticketId || user?._id || 'Unknown'}</span>
          </p>
        </div>

        {/* Top Row: KPI Cards */}
        <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Total Issues</span>
              <span className="kpi-badge badge-secondary">{kpis.totalIssues.change}</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value">{kpis.totalIssues.value.toLocaleString()}</span>
              <span className="kpi-unit">{kpis.totalIssues.open} Open</span>
            </div>
          </div>
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Critical Hazards</span>
              <span className="kpi-badge badge-error">{kpis.criticalHazards.change}</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value error">{kpis.criticalHazards.value}</span>
              <span className="kpi-unit">{kpis.criticalHazards.active} Active</span>
            </div>
          </div>
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Resolved Today</span>
              <span className="kpi-badge badge-secondary">{kpis.resolvedToday.change}</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value">{kpis.resolvedToday.value}</span>
              <span className="kpi-unit">{kpis.resolvedToday.tickets} Tickets</span>
            </div>
          </div>
        </div>

        {/* Middle Row: Map & Priority Queue */}
        <div className="middle-row">
          {/* Interactive City Map */}
          <div className="bento-card map-section">
            <div className="card-header">
              <div className="card-title-group">
                <span className="material-symbols-outlined" style={{color: 'var(--color-primary)'}}>location_on</span>
                <h2 className="card-title">City Infrastructure Live View</h2>
              </div>
              <div className="map-filters">
                <button className={`map-filter-btn ${activeMapFilter === 'Water' ? 'active' : 'inactive'}`} onClick={() => handleMapFilterChange('Water')}>Water</button>
                <button className={`map-filter-btn ${activeMapFilter === 'Power' ? 'active' : 'inactive'}`} onClick={() => handleMapFilterChange('Power')}>Power</button>
                <button className={`map-filter-btn ${activeMapFilter === 'Roads' ? 'active' : 'inactive'}`} onClick={() => handleMapFilterChange('Roads')}>Roads</button>
                <button className={`map-filter-btn ${activeMapFilter === 'All' ? 'active' : 'inactive'}`} onClick={() => handleMapFilterChange('All')}>All</button>
              </div>
            </div>
            <div className="map-container" style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', borderRadius: '12px' }}>
                <MapContainer
                  center={[defaultCenter.lat, defaultCenter.lng]}
                  zoom={12}
                  zoomControl={true}
                  style={{ width: '100%', height: '100%', zIndex: 1 }}
                >
                  <MapController hotspot={hotspots[hotspotIndex]} />
                  <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    className="map-tiles"
                  />

                  {filteredMapMarkers.map(marker => {
                    const isWater = activeMapFilter === 'Water';
                    const width = marker.priority === 'critical' ? '32px' : marker.priority === 'high' ? '28px' : '24px';
                    const dotWidth = marker.priority === 'critical' ? '12px' : marker.priority === 'high' ? '10px' : '8px';
                    
                    const outerBg = isWater ? 'rgba(0, 61, 155, 0.2)' : 
                                  marker.priority === 'critical' ? 'rgba(186, 26, 26, 0.2)' :
                                  marker.priority === 'high' ? 'rgba(0, 61, 155, 0.2)' :
                                  'rgba(0, 109, 65, 0.2)';
                    
                    const innerBg = isWater ? 'var(--color-primary)' :
                                    marker.priority === 'critical' ? 'var(--color-error)' :
                                    marker.priority === 'high' ? 'var(--color-primary)' :
                                    'var(--color-secondary)';
                                    
                    const html = `
                      <div class="map-marker" style="transform: translate(-50%, -50%); position: absolute;">
                        <div class="marker-inner ${marker.priority === 'critical' ? 'marker-pulse' : ''}" style="width: ${width}; height: ${width}; background-color: ${outerBg};">
                          <div class="marker-dot" style="width: ${dotWidth}; height: ${dotWidth}; background-color: ${innerBg};"></div>
                        </div>
                      </div>
                    `;
                    
                    const icon = L.divIcon({
                      className: 'custom-leaflet-icon',
                      html: html,
                      iconSize: [0, 0],
                      iconAnchor: [0, 0]
                    });

                    return (
                      <Marker key={marker.id} position={[marker.lat, marker.lng]} icon={icon}>
                        <Popup>
                          <div style={{ padding: '4px', maxWidth: '200px' }}>
                            <h4 style={{ margin: '0 0 8px 0', fontSize: '14px', color: '#1a1a1a' }}>{marker.title}</h4>
                            <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                              <span className={`status-badge ${getStatusClass(marker.status)}`} style={{ padding: '2px 6px', fontSize: '10px' }}>
                                {marker.status}
                              </span>
                              <span className={`priority-badge ${getPriorityClass(marker.priority.toUpperCase())}`} style={{ padding: '2px 6px', fontSize: '10px' }}>
                                {marker.priority.toUpperCase()}
                              </span>
                            </div>
                            <p style={{ margin: 0, fontSize: '12px', color: '#666' }}>
                              Dept: {marker.department || 'Unassigned'}
                            </p>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>

              {/* Map HUD */}
              <div className="map-hud" style={{ position: 'absolute', bottom: '20px', left: '20px', zIndex: 10, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                
                {hotspots.length > 0 && (
                  <div className="hotspot-nav" style={{ backgroundColor: 'var(--color-surface)', padding: '12px', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
                    <button 
                      onClick={() => setHotspotIndex(prev => Math.max(0, prev - 1))}
                      disabled={hotspotIndex === 0}
                      style={{ background: 'var(--color-surface-container)', border: '1px solid var(--color-outline-variant)', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', opacity: hotspotIndex === 0 ? 0.4 : 1 }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>chevron_left</span>
                    </button>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--color-on-surface)' }}>Hotspot {hotspotIndex + 1} of {hotspots.length}</div>
                      <div style={{ fontSize: '11px', color: 'var(--color-outline)' }}>{hotspots[hotspotIndex].markers.length} issues in this area</div>
                    </div>
                    <button 
                      onClick={() => setHotspotIndex(prev => Math.min(hotspots.length - 1, prev + 1))}
                      disabled={hotspotIndex === hotspots.length - 1}
                      style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)', border: 'none', borderRadius: '50%', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', opacity: hotspotIndex === hotspots.length - 1 ? 0.4 : 1 }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>chevron_right</span>
                    </button>
                  </div>
                )}

                <div style={{ backgroundColor: 'var(--color-surface)', padding: '12px', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div className="hud-item" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div className="marker-dot" style={{width: '10px', height: '10px', backgroundColor: 'var(--color-error)'}}></div>
                    <span style={{ fontSize: '13px', fontWeight: '500', color: 'var(--color-on-surface)' }}>High Priority ({filteredMapMarkers.filter(m => m.priority === 'critical' || m.priority === 'high').length})</span>
                  </div>
                  <div className="hud-item" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div className="marker-dot" style={{width: '10px', height: '10px', backgroundColor: 'var(--color-secondary)'}}></div>
                    <span style={{ fontSize: '13px', fontWeight: '500', color: 'var(--color-on-surface)' }}>Maintenance ({filteredMapMarkers.filter(m => m.priority === 'medium').length})</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* AI Priority Queue */}
          {!isContractor && (
            <div className="bento-card queue-section">
              <div className="card-header">
                <div className="card-title-group">
                  <span className="material-symbols-outlined" style={{color: 'var(--color-tertiary)'}}>psychology</span>
                  <h2 className="card-title">AI Priority Queue</h2>
                </div>
                <span className="queue-badge">Active Sort</span>
              </div>
              <div className="queue-list">
                {priorityQueue.length > 0 ? priorityQueue.map(item => (
                  <div key={item.id} className="queue-item">
                    <div className="queue-item-header">
                      <span className={`priority-badge ${getPriorityClass(item.priority)}`}>{item.priority}</span>
                      <span className="queue-dept">{item.department || 'Unassigned'}</span>
                    </div>
                    <h4>{item.title}</h4>
                    <div className="queue-meta">
                      <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>location_on</span> {item.location}</span>
                      <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>schedule</span> {item.timeAgo}</span>
                    </div>
                  </div>
                )) : (
                  <div className="queue-empty">
                    <span className="material-symbols-outlined">inbox</span>
                    <p>No pending issues in queue</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Row: Analytics & Table */}
        <div className="bottom-row">
          {/* Performance Analytics */}
          {!isContractor && (
            <div className="bento-card analytics-section">
              <div className="analytics-title">
                <span className="material-symbols-outlined" style={{color: 'var(--color-secondary)'}}>bar_chart</span>
                <h3>Department Performance</h3>
              </div>
              <div className="bars-container">
                {departmentPerformance.length > 0 ? departmentPerformance.map((dept, i) => (
                  <div key={dept.name} className="bar-group">
                    <div className="bar-header"><span>{dept.name}</span><strong>{dept.rate}%</strong></div>
                    <div className="bar-track"><div className="bar-fill" style={{width: `${dept.rate}%`, backgroundColor: `var(--color-${['primary', 'secondary', 'tertiary', 'error'][i % 4]})`}}></div></div>
                  </div>
                )) : (
                  <div className="bars-empty">No department data yet</div>
                )}
              </div>
            </div>
          )}

          {/* Recent Issue Reports Table */}
          {!isContractor && (
          <div className="bento-card table-section">
            <div className="card-header">
              <div className="card-title-group">
                <span className="material-symbols-outlined" style={{color: 'var(--color-primary)'}}>table_rows</span>
                <h2 className="card-title">Recent Issue Reports</h2>
              </div>
              <button className="view-all-btn" onClick={() => setShowAllRecords(!showAllRecords)}>
                {showAllRecords ? 'Show Less' : 'View All Records'}
              </button>
            </div>
            <div className="data-grid-wrapper" style={{ maxHeight: '600px', overflow: 'auto', border: 'none' }}>
              <div className="data-grid-scroll">
                <table className="data-grid" style={{ width: '100%' }}>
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
                    {recentIssues.length > 0 ? (showAllRecords ? recentIssues : recentIssues.slice(0, 5)).map(issue => {
                      const priorityInfo = getPriorityInfo(issue.priorityScore);
                      const statusColor = getStatusColor(issue.status);
                      const slaClass = getSlaClass(issue);
                      const slaText = (issue.status === 'Resolved' || issue.status === 'Verified/Closed')
                        ? 'Completed' : formatSLA(issue.slaHoursRemaining);

                      return (
                        <tr key={issue._id} className="data-row" style={{cursor: 'pointer'}} onClick={() => navigate(`/issues/${issue._id}`)}>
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
                            </div>
                          </td>
                        </tr>
                      );
                    }) : (
                      <tr>
                        <td colSpan="9" className="no-data">
                          <span className="material-symbols-outlined">inbox</span>
                          <p>No recent issues</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          )}
        </div>
      </div>
    </Layout>
  );
}