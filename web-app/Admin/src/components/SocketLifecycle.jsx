import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { connectSocket, disconnectSocket } from '../services/socket';

// Keeps the socket lifecycle in sync with auth: connect once the cached session
// is restored or a login succeeds, and disconnect on logout/mount-when-guest.
export default function SocketLifecycle() {
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (user) {
      connectSocket();
    } else {
      disconnectSocket();
    }
  }, [user, loading]);

  return null;
}