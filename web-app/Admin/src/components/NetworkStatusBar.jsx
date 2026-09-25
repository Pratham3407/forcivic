import { useState, useEffect } from 'react';
import { api } from '../services/api';
import './NetworkStatusBar.css';

export default function NetworkStatusBar() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    return api.onNetworkChange((down) => setOffline(down));
  }, []);

  if (!offline) return null;

  return (
    <div className="network-status-bar" role="alert">
      <span className="material-symbols-outlined">cloud_off</span>
      <span className="network-status-text">
        Cannot reach the server. Check the connection — retrying automatically.
      </span>
    </div>
  );
}