import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api, { TOKEN_STORAGE_KEY, getErrorMessage } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState('');

  const logout = useCallback((reason = '') => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    if (reason) {
      setSessionMessage(reason);
    }
  }, []);

  // Verify token on initial app load
  useEffect(() => {
    const verifySession = async () => {
      const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!storedToken) {
        setLoading(false);
        return;
      }

      try {
        const { data } = await api.get('/api/auth/me');
        setUser(data.user);
        setToken(storedToken);
      } catch (err) {
        logout(getErrorMessage(err, 'Session expired. Please log in again.'));
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, [logout]);

  // Listen for 401 token expiration events triggered by Axios interceptor
  useEffect(() => {
    const handleExpired = () => {
      logout('Your session expired. Please log in again.');
    };
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, [logout]);

  const register = async (name, email, password) => {
    setSessionMessage('');
    const { data } = await api.post('/api/auth/register', { name, email, password });
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    return data;
  };

  const login = async (email, password) => {
    setSessionMessage('');
    const { data } = await api.post('/api/auth/login', { email, password });
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    return data;
  };

  const clearSessionMessage = () => setSessionMessage('');

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        sessionMessage,
        clearSessionMessage,
        register,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
};
