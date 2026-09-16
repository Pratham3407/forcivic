import { useState } from 'react';
import './Login.css';

export default function Login() {
  const [loginType, setLoginType] = useState('admin');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = loginType === 'admin' 
        ? '/api/v1/auth/admin-login' 
        : '/api/v1/auth/worker-login';
      
      const payload = loginType === 'admin' 
        ? { adminId: userId, password } 
        : { workerId: userId, password };

      // Make API call assuming backend runs on same domain or proxy is set in Vite
      const response = await fetch(`http://localhost:5000${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Login failed');
      }

      // Save token to localStorage (matching what api.js expects)
      localStorage.setItem('admin_token', data.token);
      localStorage.setItem('admin_data', JSON.stringify(data.admin || data.worker));

      // Force a reload so AuthContext picks up the new localStorage items
      // (Alternatively, we could wire this up through the context properly)
      window.location.href = '/';
      
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      {/* Left Side: Professional Illustration Canvas */}
      <section className="illustration-section">
        <div className="bg-illustration"></div>
        <div className="overlay-content">
          <div className="overlay-content-inner fade-in">
            <h1>Empowering Governments. Engaging Citizens.</h1>
            <p>
              Integrated municipal management solutions for the modern civil servant. Access GIS analytics, worker dispatch, and civic monitoring from a unified administrative command center.
            </p>
          </div>
        </div>
        <div className="data-grid-overlay"></div>
      </section>

      {/* Right Side: Login Form */}
      <section className="form-section">
        <div className="form-wrapper">
          <div className="form-header">
            <img 
              alt="ForCivic Logo" 
              className="logo" 
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuCCQTxCWrgM3ZDZw-chfYLnpg7R5s6BqYUjPFfsbPOTo4U65n4CA_uBgrvkGnCzrlvvwX_crJLWJ2VGYsKJ-FQcoE7fNFIc4VQamEf9XpcJ_JuYrmx183KjFubMfGJ1OFHoAAG98CZ_9LjPDcX4NGN9vp8ruxUuF4ylVZBoFQJPH-bA04Bz4lptnRrL-lVksXvXUKLd15B_cFRX3yXlFxRszyw3DqmZIqKIYNMSHll8z9tEX53QH8X4NA" 
            />
            <h2>Welcome Back</h2>
            <p>Please enter your credentials to access the Admin Portal.</p>
          </div>

          <div className="security-chip">
            <span className="material-symbols-outlined icon">verified_user</span>
            <span className="text">Institutional Security Enabled</span>
          </div>

          <div className="role-tabs">
            <button 
              className={`role-tab ${loginType === 'admin' ? 'active' : ''}`}
              onClick={() => setLoginType('admin')}
            >
              Admin Login
            </button>
            <button 
              className={`role-tab ${loginType === 'worker' ? 'active' : ''}`}
              onClick={() => setLoginType('worker')}
            >
              Worker Login
            </button>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="userId">
                <span className="material-symbols-outlined icon">badge</span> {loginType === 'admin' ? 'Admin ID' : 'Worker ID'}
              </label>
              <input 
                className="form-control" 
                id="userId" 
                placeholder={loginType === 'admin' ? 'e.g. CITY-ADMIN-01' : 'e.g. WORKER-01'} 
                type="text" 
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">
                <span className="material-symbols-outlined icon">lock</span> Password
              </label>
              <div className="password-wrapper">
                <input 
                  className="form-control" 
                  id="password" 
                  placeholder="••••••••" 
                  type={showPassword ? 'text' : 'password'} 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button 
                  className="toggle-password" 
                  type="button" 
                  onClick={() => setShowPassword(!showPassword)}
                >
                  <span className="material-symbols-outlined">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {error && <div className="error-message">{error}</div>}

            <div className="form-actions">
              <label className="remember-me">
                <input type="checkbox" />
                <span>Remember Me</span>
              </label>
              <a className="forgot-password" href="#forgot">Forgot Password?</a>
            </div>

            <button className="submit-btn" type="submit" disabled={loading}>
              {loading ? 'Logging in...' : 'Login to Portal'}
            </button>
          </form>

          <div className="divider">
            <div className="divider-text">
              <span>External Auth</span>
            </div>
          </div>

          <div className="sso-options">
            <button className="sso-btn">
              <span className="material-symbols-outlined">account_balance</span>
              Login with Government ID
            </button>
          </div>
        </div>

        <footer className="login-footer">
          <div className="footer-top">
            <div className="footer-links">
              <a href="#terms">Terms of Service</a>
              <a href="#privacy">Privacy Policy</a>
              <a href="#support">Support</a>
            </div>
            <span className="version">v4.2.0-stable</span>
          </div>
          <p className="disclaimer">
            Official Government System: Unauthorized access is prohibited and subject to prosecution. Access and usage are monitored and logged.
          </p>
        </footer>
      </section>
    </div>
  );
}
