import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import './Settings.css';

export default function Settings() {
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  
  // Default values
  const [settings, setSettings] = useState({
    slaWater: 24,
    slaRoads: 72,
    slaPower: 12,
    slaSanitation: 48,
    escalationThreshold: 3,
    autoCloseDays: 7,
    enableNotifications: true,
    maintenanceMode: false
  });

  useEffect(() => {
    // In a real app, this would fetch from a backend /api/v1/settings endpoint
    // For now, we simulate persistence via localStorage
    const stored = localStorage.getItem('forlok_system_settings');
    if (stored) {
      try {
        setSettings(JSON.parse(stored));
      } catch (e) {
        console.error('Failed to parse settings');
      }
    }
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setSettings(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : (type === 'number' ? Number(value) : value)
    }));
    setSaved(false);
  };

  const handleSave = (e) => {
    e.preventDefault();
    setLoading(true);
    
    // Simulate API delay
    setTimeout(() => {
      localStorage.setItem('forlok_system_settings', JSON.stringify(settings));
      setLoading(false);
      setSaved(true);
      
      // Hide success message after 3 seconds
      setTimeout(() => setSaved(false), 3000);
    }, 800);
  };

  return (
    <Layout>
      <div className="settings-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">System Configuration</h1>
            <p className="page-subtitle">Manage global SLA timers, escalation rules, and platform settings.</p>
          </div>
          <div className="header-actions">
            {saved && <span className="save-success"><span className="material-symbols-outlined">check_circle</span> Saved Successfully</span>}
            <button className="btn-primary" onClick={handleSave} disabled={loading}>
              <span className="material-symbols-outlined">save</span>
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </header>

        <form className="settings-grid" onSubmit={handleSave}>
          
          {/* SLA Configuration */}
          <div className="settings-section">
            <div className="section-header">
              <span className="material-symbols-outlined">timer</span>
              <h2>Service Level Agreements (SLA)</h2>
            </div>
            <p className="section-desc">Set the maximum allowed resolution time (in hours) per category before auto-escalation.</p>
            
            <div className="settings-form-grid">
              <div className="form-group">
                <label>Water & Plumbing (Hours)</label>
                <input type="number" min="1" max="168" name="slaWater" value={settings.slaWater} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label>Roads & Infrastructure (Hours)</label>
                <input type="number" min="1" max="168" name="slaRoads" value={settings.slaRoads} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label>Power & Grid (Hours)</label>
                <input type="number" min="1" max="168" name="slaPower" value={settings.slaPower} onChange={handleChange} />
              </div>
              <div className="form-group">
                <label>Sanitation & Waste (Hours)</label>
                <input type="number" min="1" max="168" name="slaSanitation" value={settings.slaSanitation} onChange={handleChange} />
              </div>
            </div>
          </div>

          {/* Workflow & Escalation */}
          <div className="settings-section">
            <div className="section-header">
              <span className="material-symbols-outlined">rule</span>
              <h2>Workflow Rules</h2>
            </div>
            <p className="section-desc">Configure how the AI priority queue and automated ticket states behave.</p>
            
            <div className="settings-form-grid">
              <div className="form-group">
                <label>Escalation Threshold (Regenerations)</label>
                <input type="number" min="1" max="10" name="escalationThreshold" value={settings.escalationThreshold} onChange={handleChange} />
                <span className="helper-text">Auto-escalate to Super Admin if citizen rejects worker resolution this many times.</span>
              </div>
              <div className="form-group">
                <label>Auto-Close Window (Days)</label>
                <input type="number" min="1" max="30" name="autoCloseDays" value={settings.autoCloseDays} onChange={handleChange} />
                <span className="helper-text">Automatically close tickets in 'Verified' state if citizen doesn't confirm within this window.</span>
              </div>
            </div>
          </div>

          {/* Platform Toggles */}
          <div className="settings-section">
            <div className="section-header">
              <span className="material-symbols-outlined">toggle_on</span>
              <h2>Platform Controls</h2>
            </div>
            
            <div className="toggle-list">
              <label className="toggle-item">
                <div className="toggle-info">
                  <span className="toggle-title">Push Notifications</span>
                  <span className="toggle-desc">Send automated SMS/Push updates to citizens on status change.</span>
                </div>
                <div className="switch">
                  <input type="checkbox" name="enableNotifications" checked={settings.enableNotifications} onChange={handleChange} />
                  <span className="slider round"></span>
                </div>
              </label>

              <label className="toggle-item warning">
                <div className="toggle-info">
                  <span className="toggle-title">Maintenance Mode</span>
                  <span className="toggle-desc">Disable civilian app access. Use only during severe system upgrades.</span>
                </div>
                <div className="switch">
                  <input type="checkbox" name="maintenanceMode" checked={settings.maintenanceMode} onChange={handleChange} />
                  <span className="slider round"></span>
                </div>
              </label>
            </div>
          </div>

        </form>
      </div>
    </Layout>
  );
}
