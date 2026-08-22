import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';
import { setAccessToken, clearAccessToken } from '../services/tokenStore';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const initialized = React.useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const verifyUser = async () => {
      try {
        // Silently obtain a new accessToken from the httpOnly refresh cookie
        const refreshRes = await axios.post(
          `${API_BASE_URL}/auth/refresh-token`,
          {},
          { withCredentials: true }
        );
        const newAccessToken = refreshRes.data.data.accessToken;
        setAccessToken(newAccessToken); // Store in memory, never localStorage

        // Verify session and load user profile
        const meRes = await api.get('/auth/me');
        setUser(meRes.data.user);
        localStorage.setItem('user', JSON.stringify(meRes.data.user));
      } catch {
        // No valid refresh cookie — user is not logged in
        clearAccessToken();
        setUser(null);
        localStorage.removeItem('user');
      } finally {
        setLoading(false);
      }
    };

    verifyUser();
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { user, accessToken } = res.data;

    // Store accessToken in memory only — never localStorage
    setAccessToken(accessToken);
    // refreshToken is set as httpOnly cookie by the server automatically

    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
    return user;
  };

  const logout = async () => {
    try {
      // Server clears the httpOnly cookie + revokes token from DB
      await api.post('/auth/logout');
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      clearAccessToken();
      localStorage.removeItem('user');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
