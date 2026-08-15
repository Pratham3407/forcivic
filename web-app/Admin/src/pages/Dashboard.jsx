import { useEffect, useRef } from 'react';
import Layout from '../components/Layout';
import './Dashboard.css';

export default function Dashboard() {
  const canvasRefs = [useRef(null), useRef(null), useRef(null), useRef(null)];

  useEffect(() => {
    // Simple mock sparkline drawer
    const drawSparkline = (canvas, color, points) => {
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
    };

    drawSparkline(canvasRefs[0].current, '#003d9b', [20, 35, 25, 45, 40, 55, 45, 60, 65, 55]);
    drawSparkline(canvasRefs[1].current, '#ba1a1a', [60, 50, 70, 65, 80, 75, 85, 80, 90, 85]);
    drawSparkline(canvasRefs[2].current, '#006d41', [40, 30, 50, 45, 60, 70, 65, 80, 75, 95]);
    drawSparkline(canvasRefs[3].current, '#0c56d0', [30, 35, 40, 38, 42, 40, 45, 43, 44, 42]);
  }, []);

  return (
    <Layout>
      <div className="dashboard-container">
        {/* Top Row: KPI Cards */}
        <div className="kpi-grid">
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Total Issues</span>
              <span className="kpi-badge badge-secondary">+12%</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value">1,284</span>
              <span className="kpi-unit">Open</span>
            </div>
            <canvas ref={canvasRefs[0]} className="sparkline-canvas"></canvas>
          </div>
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Critical Hazards</span>
              <span className="kpi-badge badge-error">+4</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value error">18</span>
              <span className="kpi-unit">Active</span>
            </div>
            <canvas ref={canvasRefs[1]} className="sparkline-canvas"></canvas>
          </div>
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Resolved Today</span>
              <span className="kpi-badge badge-secondary">94%</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value">142</span>
              <span className="kpi-unit">Tickets</span>
            </div>
            <canvas ref={canvasRefs[2]} className="sparkline-canvas"></canvas>
          </div>
          <div className="bento-card kpi-card">
            <div className="kpi-header">
              <span className="kpi-label">Active Workers</span>
              <span className="kpi-badge badge-primary">Live</span>
            </div>
            <div className="kpi-value-group">
              <span className="kpi-value">42</span>
              <span className="kpi-unit">Units</span>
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
                <button className="map-filter-btn inactive">Water</button>
                <button className="map-filter-btn active">Power</button>
                <button className="map-filter-btn inactive">Roads</button>
              </div>
            </div>
            <div className="map-container">
              <div className="map-bg"></div>
              
              {/* Map Markers Mock */}
              <div className="map-marker" style={{top: '25%', left: '33.33%'}}>
                <div className="marker-inner marker-pulse" style={{width: '32px', height: '32px', backgroundColor: 'rgba(186, 26, 26, 0.2)'}}>
                  <div className="marker-dot" style={{width: '12px', height: '12px', backgroundColor: 'var(--color-error)'}}></div>
                </div>
                <div className="marker-tooltip">Critical Hazard #402</div>
              </div>
              
              <div className="map-marker" style={{top: '50%', right: '25%'}}>
                <div className="marker-inner" style={{width: '24px', height: '24px', backgroundColor: 'rgba(0, 61, 155, 0.2)'}}>
                  <div className="marker-dot" style={{width: '8px', height: '8px', backgroundColor: 'var(--color-primary)'}}></div>
                </div>
              </div>
              
              <div className="map-marker" style={{bottom: '33.33%', left: '50%'}}>
                <div className="marker-inner marker-pulse" style={{width: '40px', height: '40px', backgroundColor: 'rgba(0, 109, 65, 0.2)'}}>
                  <div className="marker-dot" style={{width: '16px', height: '16px', backgroundColor: 'var(--color-secondary)'}}></div>
                </div>
              </div>

              {/* Map HUD */}
              <div className="map-hud">
                <div className="hud-item">
                  <div className="marker-dot" style={{width: '8px', height: '8px', backgroundColor: 'var(--color-error)'}}></div>
                  <span>High Priority (12)</span>
                </div>
                <div className="hud-item">
                  <div className="marker-dot" style={{width: '8px', height: '8px', backgroundColor: 'var(--color-secondary)'}}></div>
                  <span>Maintenance (45)</span>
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
              <div className="queue-item">
                <div className="queue-item-header">
                  <span className="priority-badge priority-critical">CRITICAL</span>
                  <span className="match-score">98 Match</span>
                </div>
                <h4>Broken Manhole Cover</h4>
                <div className="queue-meta">
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>location_on</span> 5th Ave & 23rd St</span>
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>schedule</span> 12m ago</span>
                </div>
              </div>
              <div className="queue-item">
                <div className="queue-item-header">
                  <span className="priority-badge priority-medium">MEDIUM</span>
                  <span className="match-score">84 Match</span>
                </div>
                <h4>Water Main Leakage</h4>
                <div className="queue-meta">
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>location_on</span> West Park District</span>
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>schedule</span> 45m ago</span>
                </div>
              </div>
              <div className="queue-item">
                <div className="queue-item-header">
                  <span className="priority-badge priority-medium">MEDIUM</span>
                  <span className="match-score">72 Match</span>
                </div>
                <h4>Traffic Light Outage</h4>
                <div className="queue-meta">
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>location_on</span> Terminal 4 Access</span>
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>schedule</span> 1h ago</span>
                </div>
              </div>
              <div className="queue-item">
                <div className="queue-item-header">
                  <span className="priority-badge priority-low">LOW</span>
                  <span className="match-score">45 Match</span>
                </div>
                <h4>Pothole Reported</h4>
                <div className="queue-meta">
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>location_on</span> 14th St Subway</span>
                  <span className="meta-item"><span className="material-symbols-outlined" style={{fontSize: '14px'}}>schedule</span> 2h ago</span>
                </div>
              </div>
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
            </div>
          </div>

          {/* Recent Issue Reports Table */}
          <div className="bento-card table-section">
            <div className="card-header">
              <div className="card-title-group">
                <span className="material-symbols-outlined" style={{color: 'var(--color-primary)'}}>table_rows</span>
                <h2 className="card-title">Recent Issue Reports</h2>
              </div>
              <button className="view-all-btn">View All Records</button>
            </div>
            <div className="table-container">
              <table className="issues-table">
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
                  <tr>
                    <td className="table-id">#CIV-2910</td>
                    <td>Fallen Tree - Central Blvd</td>
                    <td><span className="status-badge status-in-progress">IN PROGRESS</span></td>
                    <td className="assignee-cell"><div className="assignee-avatar"></div><span>D. Miller</span></td>
                    <td><span className="material-symbols-outlined action-cell">more_vert</span></td>
                  </tr>
                  <tr>
                    <td className="table-id">#CIV-2911</td>
                    <td>Illegal Dumping Alley 4</td>
                    <td><span className="status-badge status-reassigned">RE-ASSIGNED</span></td>
                    <td className="assignee-cell"><div className="assignee-avatar"></div><span>R. Sanchez</span></td>
                    <td><span className="material-symbols-outlined action-cell">more_vert</span></td>
                  </tr>
                  <tr>
                    <td className="table-id">#CIV-2912</td>
                    <td>Streetlight Flickering</td>
                    <td><span className="status-badge status-review">REVIEW</span></td>
                    <td className="assignee-cell"><div className="assignee-avatar"></div><span>M. Chen</span></td>
                    <td><span className="material-symbols-outlined action-cell">more_vert</span></td>
                  </tr>
                  <tr>
                    <td className="table-id">#CIV-2913</td>
                    <td>Hydrant Inspection</td>
                    <td><span className="status-badge status-completed">COMPLETED</span></td>
                    <td className="assignee-cell"><div className="assignee-avatar"></div><span>K. Jones</span></td>
                    <td><span className="material-symbols-outlined action-cell">more_vert</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
