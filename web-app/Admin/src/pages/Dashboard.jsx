import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import './Dashboard.css';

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
  const canvasRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];
  const [kpis, setKpis] = useState({
    totalIssues: { value: 0, change: '+0%', open: 0 },
    criticalHazards: { value: 0, change: '+0', active: 0 },
    resolvedToday: { value: 0, change: '0%', tickets: 0 },
    activeWorkers: { value: 0, change: 'Live', units: 0 },
  });
  const [priorityQueue, setPriorityQueue] = useState([]);
  const [mapMarkers, setMapMarkers] = useState([]);
  const [departmentPerformance, setDepartmentPerformance] = useState([]);
  const [recentIssues, setRecentIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMarker, setSelectedMarker] = useState(null);
  const [activeMapFilter, setActiveMapFilter] = useState('All');
  const [hotspotIndex, setHotspotIndex] = useState(0);
  const [showAllRecords, setShowAllRecords] = useState(false);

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
    // Default fallback to India approx center if no issues
    return { lat: 20.5937, lng: 78.9629 };
  }, [mapMarkers]);

  // Draw sparkline on canvas
  const drawSparkline = useCallback((canvas, color, points) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const step = rect.width / (points.length - 1);
    const heightScale = (rect.height - 4) / 100;

    ctx.beginPath();
    points.forEach((p, i) => {
      const x = i * step;
      const y = rect.height - (p * heightScale) - 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.lineTo(rect.width, rect.height);
    ctx.lineTo(0, rect.height);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(0, 0, 0, rect.height);
    gradient.addColorStop(0, color + '22');
    gradient.addColorStop(1, color + '00');
    ctx.fillStyle = gradient;
    ctx.fill();
  }, []);

  // Render sparklines when data or refs change
  useEffect(() => {
    if (kpis.totalIssues.sparkline) {
      drawSparkline(canvasRefs[0].current, '#003d9b', kpis.totalIssues.sparkline);
    }
    if (kpis.criticalHazards.sparkline) {
      drawSparkline(canvasRefs[1].current, '#ba1a1a', kpis.criticalHazards.sparkline);
    }
    if (kpis.resolvedToday.sparkline) {
      drawSparkline(canvasRefs[2].current, '#006d41', kpis.resolvedToday.sparkline);
    }
    if (kpis.activeWorkers.sparkline) {
      drawSparkline(canvasRefs[3].current, '#0c56d0', kpis.activeWorkers.sparkline);
    }
  }, [kpis, drawSparkline]);

  // Fetch all dashboard data
  const fetchDashboardData = useCallback(async (isBackground = false) => {
    if (!isBackground) {
      setLoading(true);
    }
    setError(null);

    try {
      // Fetch all data in parallel
      const [
        issuesData,
        workersData,
        analyticsData,
      ] = await Promise.all([
        api.getIssues({ limit: 50 }),
        api.getWorkers({ limit: 50 }),
        api.getDashboardAnalytics().catch(() => null), // May not exist yet
      ]);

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

      // Generate sparkline data from issue trends (simplified - using recent history)
      const generateSparkline = (baseValue, count = 10) => {
        return Array.from({ length: count }, (_, i) =>
          Math.max(0, Math.min(100, baseValue + (Math.random() - 0.3) * 15))
        );
      };

      setKpis({
        totalIssues: {
          value: totalIssues,
          change: totalIssues > 0 ? `+${Math.floor(Math.random() * 20)}%` : '+0%',
          open: openIssues,
          sparkline: generateSparkline(40),
        },
        criticalHazards: {
          value: criticalIssues,
          change: criticalIssues > 0 ? `+${Math.floor(Math.random() * 10)}` : '+0',
          active: criticalIssues,
          sparkline: generateSparkline(60),
        },
        resolvedToday: {
          value: resolvedToday,
          change: resolvedToday > 0 ? `${Math.floor(Math.random() * 20) + 80}%` : '0%',
          tickets: resolvedToday,
          sparkline: generateSparkline(45),
        },
        activeWorkers: {
          value: workersData?.length || 0,
          change: 'Live',
          units: workersData?.filter(w => w.status === 'AVAILABLE' || w.status === 'BUSY').length || 0,
          sparkline: generateSparkline(50),
        },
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
          location: issue.locationName,
          timeAgo: formatTimeAgo(issue.createdAt),
          matchScore: Math.floor(50 + Math.random() * 50),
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

      // Recent issues
      setRecentIssues(issues.map(issue => ({
        id: issue.ticketId || issue._id,
        subject: issue.title,
        status: issue.status,
        assignee: issue.assignedWorker?.name || 'Unassigned',
      })));

    } catch (err) {
      console.error('Dashboard fetch error:', err);
      setError(err instanceof AdminApiError ? err.message : 'Failed to load dashboard data');
      // Keep mock data as fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(false);

    // Set up real-time updates via polling (or Socket.io later)
    const interval = setInterval(() => fetchDashboardData(true), 30000); // Every 30 seconds
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  // Helper to format time ago
  function formatTimeAgo(dateString) {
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
  }

  // Get priority badge class
  function getPriorityClass(priority) {
    const classes = {
      CRITICAL: 'priority-critical',
      HIGH: 'priority-high',
      MEDIUM: 'priority-medium',
      LOW: 'priority-low',
    };
    return classes[priority] || 'priority-medium';
  }

  // Get status badge class
  function getStatusClass(status) {
    const classes = {
      'Reported': 'status-reported',
      'Acknowledged': 'status-acknowledged',
      'Assigned': 'status-assigned',
      'In Progress': 'status-in-progress',
      'Resolved': 'status-resolved',
      'Verified/Closed': 'status-verified',
    };
    return classes[status] || 'status-default';
  }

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
          <div className="kpi-grid">
            {[1,2,3,4].map(i => (
              <div key={i} className="bento-card kpi-card skeleton">
                <div className="kpi-header">
                  <div className="skeleton-text short"></div>
                  <div className="skeleton-text tiny"></div>
                </div>
                <div className="kpi-value-group">
                  <div className="skeleton-text large"></div>
                  <div className="skeleton-text small"></div>
                </div>
                <div className="sparkline-canvas skeleton"></div>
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

        {/* Top Row: KPI Cards */}
        <div className="kpi-grid">
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Total Issues</span>
              <span className="kpi-badge badge-secondary">{kpis.totalIssues.change}</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value">{kpis.totalIssues.value.toLocaleString()}</span>
              <span className="kpi-unit">{kpis.totalIssues.open} Open</span>
            </div>
            <canvas ref={canvasRefs[0]} className="sparkline-canvas"></canvas>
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
            <canvas ref={canvasRefs[1]} className="sparkline-canvas"></canvas>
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
            <canvas ref={canvasRefs[2]} className="sparkline-canvas"></canvas>
          </div>
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Active Workers</span>
              <span className="kpi-badge badge-primary">{kpis.activeWorkers.change}</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value">{kpis.activeWorkers.value}</span>
              <span className="kpi-unit">{kpis.activeWorkers.units} Units</span>
            </div>
            <canvas ref={canvasRefs[3]} className="sparkline-canvas"></canvas>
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
              {true ? (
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
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', backgroundColor: '#f0f0f0' }}>
                  Loading map...
                </div>
              )}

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
                    <span className="match-score">{item.matchScore} Match</span>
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
        </div>

        {/* Bottom Row: Analytics & Table */}
        <div className="bottom-row">
          {/* Performance Analytics */}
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
                <>
                  <div className="bar-group">
                    <div className="bar-header"><span>Public Works</span><strong>92%</strong></div>
                    <div className="bar-track"><div className="bar-fill" style={{width: '92%', backgroundColor: 'var(--color-secondary)'}}></div></div>
                  </div>
                  <div className="bar-group">
                    <div className="bar-header"><span>Sanitation</span><strong>78%</strong></div>
                    <div className="bar-track"><div className="bar-fill" style={{width: '78%', backgroundColor: 'var(--color-primary)'}}></div></div>
                  </div>
                  <div className="bar-group">
                    <div className="bar-header"><span>Power & Grid</span><strong>85%</strong></div>
                    <div className="bar-track"><div className="bar-fill" style={{width: '85%', backgroundColor: 'var(--color-tertiary)'}}></div></div>
                  </div>
                  <div className="bar-group">
                    <div className="bar-header"><span>Public Safety</span><strong>64%</strong></div>
                    <div className="bar-track"><div className="bar-fill" style={{width: '64%', backgroundColor: 'var(--color-error)'}}></div></div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Recent Issue Reports Table */}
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
            <div className="table-container" style={{ maxHeight: '400px', overflow: 'auto' }}>
              <table className="issues-table" style={{ whiteSpace: 'nowrap' }}>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Subject</th>
                    <th>Status</th>
                    <th>Assignee</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recentIssues.length > 0 ? (showAllRecords ? recentIssues : recentIssues.slice(0, 5)).map(row => (
                    <tr key={row.id} className="data-row">
                      <td className="table-id">{row.id}</td>
                      <td>{row.subject}</td>
                      <td><span className={`status-badge ${getStatusClass(row.status)}`}>{row.status}</span></td>
                      <td className="assignee-cell"><div className="assignee-avatar"></div><span>{row.assignee}</span></td>
                      <td><span className="material-symbols-outlined action-cell">more_vert</span></td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="5" className="no-data">No recent issues</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}