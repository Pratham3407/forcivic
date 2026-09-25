import { BrowserRouter as Router } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AppRoutes from './routes/AppRoutes';
import SocketLifecycle from './components/SocketLifecycle';
import ErrorBoundary from './components/ErrorBoundary';
import './styles/theme.css';

function App() {
  return (
    <AuthProvider>
      <SocketLifecycle />
      <Router>
        <ErrorBoundary>
          <AppRoutes />
        </ErrorBoundary>
      </Router>
    </AuthProvider>
  );
}

export default App;
