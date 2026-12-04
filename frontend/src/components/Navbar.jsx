import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Navbar = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand">
          <span className="brand-badge">WS</span>
          <div>
            <span className="brand-title">WebScraper</span>
            <span className="brand-sub">CSE 3395 MERN</span>
          </div>
        </Link>

        <nav className="nav-actions">
          {isAuthenticated ? (
            <>
              <span className="user-pill" title={user?.email}>
                Hi, <strong>{user?.name}</strong>
              </span>
              <Link to="/dashboard" className="btn btn-ghost">
                Dashboard
              </Link>
              <button type="button" onClick={handleLogout} className="btn btn-outline">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary">
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
};

export default Navbar;
