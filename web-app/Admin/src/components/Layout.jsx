import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import './Layout.css';

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: 'dashboard' },
    { path: '/issues', label: 'Issues', icon: 'report_problem' },
    { path: '/map', label: 'Map', icon: 'map' },
    { path: '/departments', label: 'Departments', icon: 'corporate_fare' },
    { path: '/workers', label: 'Workers', icon: 'engineering' },
    { path: '/analytics', label: 'Analytics', icon: 'analytics' },
  ];

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="layout">
      {/* TopNavBar */}
      <header className="top-navbar">
        <div className="nav-left">
          <button className="hamburger-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <span className="material-symbols-outlined">menu</span>
          </button>
          <div className="brand">
            <img
              alt="ForCivic Logo"
              className="brand-logo"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuCCQTxCWrgM3ZDZw-chfYLnpg7R5s6BqYUjPFfsbPOTo4U65n4CA_uBgrvkGnCzrlvvwX_crJLWJ2VGYsKJ-FQcoE7fNFIc4VQamEf9XpcJ_JuYrmx183KjFubMfGJ1OFHoAAG98CZ_9LjPDcX4NGN9vp8ruxUuF4ylVZBoFQJPH-bA04Bz4lptnRrL-lVksXvXUKLd15B_cFRX3yXlFxRszyw3DqmZIqKIYNMSHll8z9tEX53QH8X4NA"
            />
            <span className="brand-name">ForCivic</span>
          </div>
          <nav className="top-nav-links">
            <a href="/" className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}>Dashboard</a>
            <a href="#" className="nav-link">Emergency Alerts</a>
          </nav>
        </div>

        <div className="nav-right">
          <div className="search-box">
            <span className="material-symbols-outlined search-icon">search</span>
            <input className="search-input" placeholder="Global Search..." type="text" />
          </div>

          <div className="nav-actions">
            <button className="icon-btn">
              <span className="material-symbols-outlined">language</span>
            </button>
            <button className="icon-btn">
              <span className="material-symbols-outlined">notifications</span>
              <span className="notification-dot"></span>
            </button>
            <button className="icon-btn">
              <span className="material-symbols-outlined">settings</span>
            </button>
          </div>

          <div className="user-profile">
            <div className="avatar">
              <img src="https://lh3.googleusercontent.com/aida-public/AB6AXuB89KWhR6_p9qi37Fmno5JrENXRvWQa1J2JMmgzXIQ4H2bU1kruaUtuLmab1AOLw0zO9uYZFzhVHXSpZU_eNCEArB4rHT8nQ8Bu0RAw2nSm67XzVCeT4JhSatAX0V1t0hHY-qr9ia-uX6KyN85Sd1lSq_IIe52z2080KGGRG13CwC2krV-4ssfPXT4vAdzNmfxHpHXkN-3B0z_9fO8HG_l7HTYr1s0jeIHARkptKP0_Oiv3xP_KHOi23w" alt="Admin" />
            </div>
            <div className="user-info">
              <p className="user-name">Admin Portal</p>
              <p className="user-role">City Management</p>
            </div>
          </div>
        </div>
      </header>

      {/* Sidebar Overlay (mobile only) */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={closeSidebar}
      ></div>

      {/* SideNavBar */}
      <aside className={`side-navbar ${sidebarOpen ? 'open' : ''}`}>
        <div className="new-request-wrapper">
          <button className="new-request-btn">
            <span className="material-symbols-outlined" style={{fontSize: '20px'}}>add</span>
            <span>New Request</span>
          </button>
        </div>

        <nav className="side-nav-links">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              className={`side-link ${location.pathname === item.path ? 'active' : ''}`}
              onClick={closeSidebar}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span>{item.label}</span>
            </a>
          ))}
        </nav>

        <footer className="side-nav-footer">
          <a href="/help" className="side-link" onClick={closeSidebar}>
            <span className="material-symbols-outlined">help</span>
            <span>Help Center</span>
          </a>
          <a href="/login" className="side-link" onClick={closeSidebar}>
            <span className="material-symbols-outlined">logout</span>
            <span>Log Out</span>
          </a>
        </footer>
      </aside>

      <main className="main-content">
        {children}
      </main>
    </div>
  );
}
