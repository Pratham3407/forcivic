import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import NetworkStatusBar from './NetworkStatusBar';
import './Layout.css';

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const { user } = useAuth();
  const role = user?.role;
  const isSuperAdmin = role === 'super_admin';
  const isContractor = role === 'contractor';
  const canApprove = role === 'super_admin' || role === 'city_admin';

  // Sidebar surface is role-scoped. A contractor-login account sees only what
  // the backend lets it touch: dashboard + scoped issue management. Admin-only
  // surfaces (verification queue, workforce, zone management, settings,
  // approvals) belong to the admin tiers backing them.
  const navItems = [
    { path: '/', label: 'Dashboard', icon: 'dashboard' },
    { path: '/issues', label: 'Issue Management', icon: 'report_problem' },
    { path: '/archive', label: 'Investigation Archive', icon: 'history' },
  ];
  if (!isContractor) {
    navItems.push({ path: '/verification', label: 'Verification Queue', icon: 'verified' });
  }

  if (role === 'super_admin' || role === 'city_admin') {
    navItems.push({ path: '/zone-management', label: 'City Zone Management', icon: 'admin_panel_settings' });
    navItems.push({ path: '/ward-management', label: 'Gov Department (Wards)', icon: 'account_balance' });
  }
  
  if (role === 'super_admin' || role === 'city_admin' || role === 'district_admin') {
    navItems.push({ path: '/contractors', label: 'Manage Contractors', icon: 'engineering' });
  }

  if (isSuperAdmin) {
    navItems.push({ path: '/settings', label: 'Settings', icon: 'settings' });
  }
  
  if (canApprove) {
    navItems.push({ path: '/approvals', label: 'Approvals', icon: 'fact_check' });
  }

  const handleLogout = (e) => {
    e.preventDefault();
    api.logout();
    window.location.href = '/login';
  };

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="layout">
      {/* Mobile Header - only visible on small screens */}
      <header className="mobile-header">
        <button className="hamburger-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
          <span className="material-symbols-outlined">menu</span>
        </button>
      </header>

      {/* Sidebar Overlay (mobile only) */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={closeSidebar}
      ></div>

      {/* SideNavBar */}
      <aside className={`side-navbar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <img
            alt="ForCivic Logo"
            className="brand-logo"
            src="https://lh3.googleusercontent.com/aida-public/AB6AXuCCQTxCWrgM3ZDZw-chfYLnpg7R5s6BqYUjPFfsbPOTo4U65n4CA_uBgrvkGnCzrlvvwX_crJLWJ2VGYsKJ-FQcoE7fNFIc4VQamEf9XpcJ_JuYrmx183KjFubMfGJ1OFHoAAG98CZ_9LjPDcX4NGN9vp8ruxUuF4ylVZBoFQJPH-bA04Bz4lptnRrL-lVksXvXUKLd15B_cFRX3yXlFxRszyw3DqmZIqKIYNMSHll8z9tEX53QH8X4NA"
          />
          <span className="brand-name">ForCivic</span>
        </div>

        <div className="new-request-wrapper">
          {!isContractor && (
            <button className="new-request-btn">
              <span className="material-symbols-outlined" style={{fontSize: '20px'}}>add</span>
              <span>New Request</span>
            </button>
          )}
        </div>

        <nav className="side-nav-links">
          {navItems.map((item) => (
            <a
              key={item.path}
              href={item.path}
              className={`side-link ${pathname === item.path ? 'active' : ''}`}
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
          <a href="/login" className="side-link" onClick={handleLogout}>
            <span className="material-symbols-outlined">logout</span>
            <span>Log Out</span>
          </a>
          
          <a href="/profile" className="sidebar-user-profile" style={{textDecoration: 'none'}} onClick={closeSidebar}>
            <div className="avatar">
              <img
                src={user?.avatarUrl || "https://lh3.googleusercontent.com/aida-public/AB6AXuB89KWhR6_p9qi37Fmno5JrENXRvWQa1J2JMmgzXIQ4H2bU1kruaUtuLmab1AOLw0zO9uYZFzhVHXSpZU_eNCEArB4rHT8nQ8Bu0RAw2nSm67XzVCeT4JhSatAX0V1t0hHY-qr9ia-uX6KyN85Sd1lSq_IIe52z2080KGGRG13CwC2krV-4ssfPXT4vAdzNmfxHpHXkN-3B0z_9fO8HG_l7HTYr1s0jeIHARkptKP0_Oiv3xP_KHOi23w"}
                alt="User"
              />
            </div>
            <div className="user-info">
              <p className="user-name">{user?.name || 'Admin Portal'}</p>
              <p className="user-role">{user?.department || 'City Management'}</p>
            </div>
          </a>
        </footer>
      </aside>

      <main className="main-content">
        <NetworkStatusBar />
        {children}
      </main>
    </div>
  );
}
