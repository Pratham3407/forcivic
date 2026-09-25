import { useState, useEffect } from 'react';
import Layout from '../components/Layout';
import { api, AdminApiError } from '../services/api';
import './Settings.css';

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [settings, setSettings] = useState(null);

  const loadSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const value = await api.getSettings();
      setSettings(value);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setSettings(prev => ({
      ...prev,
      [name]: value === '' ? '' : Number(value),
    }));
    setSaved(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const updated = await api.updateSettings({ value: settings });
      setSettings(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !settings) {
    return (
      <Layout>
        <div className="settings-page">
          <header className="page-header">
            <div>
              <h1 className="page-title">System Configuration</h1>
              <p className="page-subtitle">Manage escalation rules and platform settings.</p>
            </div>
          </header>
          <div className="settings-grid">
            {[1, 2].map(i => (
              <div key={i} className="settings-section skeleton" style={{ height: '180px' }}></div>
            ))}
          </div>
        </div>
      </Layout>
    );
  }

  if (error && !settings) {
    return (
      <Layout>
        <div className="settings-page">
          <header className="page-header">
            <div>
              <h1 className="page-title">System Configuration</h1>
              <p className="page-subtitle">Manage escalation rules and platform settings.</p>
            </div>
          </header>
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
            <button className="retry-btn" onClick={loadSettings}>Retry</button>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="settings-page">
        <header className="page-header">
          <div>
            <h1 className="page-title">System Configuration</h1>
            <p className="page-subtitle">Manage escalation rules and platform settings.</p>
          </div>
          <div className="header-actions">
            {saved && <span className="save-success"><span className="material-symbols-outlined">check_circle</span> Saved Successfully</span>}
            <button className="btn-primary" onClick={handleSave} disabled={saving || !settings}>
              <span className="material-symbols-outlined">save</span>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </header>

        {error && (
          <div className="error-banner">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
          </div>
        )}

        <form className="settings-grid" onSubmit={handleSave}>

          {/* Escalation Rules */}
          <div className="settings-section">
            <div className="section-header">
              <span className="material-symbols-outlined">rule</span>
              <h2>Escalation Rules</h2>
            </div>
            <p className="section-desc">These values are persisted server-side (escalation.defaults) and applied by the automated SLA checker on its next pass.</p>

            <div className="settings-form-grid">
              <div className="form-group">
                <label>Reopen Escalation Threshold</label>
                <input type="number" min="1" max="10" step="1" name="ZONE_REOPEN_THRESHOLD" value={settings.ZONE_REOPEN_THRESHOLD ?? ''} onChange={handleChange} />
                <span className="helper-text">A citizen reopens a zone-level issue this many times before it escalates to the City Admin.</span>
              </div>
              <div className="form-group">
                <label>Critical-Unresolved Escalation (Hours)</label>
                <input type="number" min="0" max="168" step="1" name="CRITICAL_UNRESOLVED_HOURS" value={settings.CRITICAL_UNRESOLVED_HOURS ?? ''} onChange={handleChange} />
                <span className="helper-text">A critical issue (score &ge; Critical Priority) unresolved this long escalates directly to the Super Admin.</span>
              </div>
              <div className="form-group">
                <label>Critical Priority Score</label>
                <input type="number" min="0" max="5" step="0.1" name="CRITICAL_PRIORITY" value={settings.CRITICAL_PRIORITY ?? ''} onChange={handleChange} />
                <span className="helper-text">Issues with priorityScore at or above this value are treated as critical for escalation.</span>
              </div>
              <div className="form-group">
                <label>City SLA-Breach Grace (Hours)</label>
                <input type="number" min="0" max="168" step="1" name="CITY_BREACH_GRACE_HOURS" value={settings.CITY_BREACH_GRACE_HOURS ?? ''} onChange={handleChange} />
                <span className="helper-text">After a zone-level SLA breach reaches the City Admin, grace period before it escalates to the Super Admin.</span>
              </div>
              <div className="form-group">
                <label>City Inaction Escalation (Hours)</label>
                <input type="number" min="0" max="168" step="1" name="CITY_INACTION_HOURS" value={settings.CITY_INACTION_HOURS ?? ''} onChange={handleChange} />
                <span className="helper-text">No admin action on a city-level issue for this long escalates it to the Super Admin.</span>
              </div>
            </div>
          </div>

          {/* Display */}
          <div className="settings-section">
            <div className="section-header">
              <span className="material-symbols-outlined">schedule</span>
              <h2>SLA Timezone</h2>
            </div>
            <p className="section-desc">SLA timestamps are stored in UTC and rendered in this timezone by all clients.</p>

            <div className="settings-form-grid">
              <div className="form-group">
                <label>Display Timezone</label>
                <input type="text" name="DISPLAY_TZ" value={settings.DISPLAY_TZ ?? ''} disabled />
                <span className="helper-text">Read-only in the portal; change it through the API if a different zone is ever required.</span>
              </div>
            </div>
          </div>

        </form>
      </div>
    </Layout>
  );
}