import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import './NotFound.css';

export default function NotFound() {
  return (
    <Layout>
      <div className="not-found-container">
        <span className="material-symbols-outlined not-found-icon">search_off</span>
        <h1 className="not-found-code">404</h1>
        <p className="not-found-text">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link className="not-found-link" to="/">Back to Dashboard</Link>
      </div>
    </Layout>
  );
}