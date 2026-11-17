'use client';
import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  clearSession,
  displayNameFor,
  persistSession,
  readStoredToken,
  readStoredUsername,
  verifyApiToken,
} from '../lib/auth';

interface User {
  username: string;
  name: string;
  role: string;
}

interface AuthContextType {
  isAuthenticated: boolean;
  ready: boolean;
  user: User | null;
  token: string;
  login: (username: string, token: string, remember?: boolean) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  ready: false,
  user: null,
  token: '',
  login: async () => {},
  logout: () => {},
});

function buildUser(username: string): User {
  return {
    username: username.trim() || 'deshann',
    name: displayNameFor(username),
    role: 'Principal Trader',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState('');

  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        const savedToken = readStoredToken();
        const savedUser = readStoredUsername() || 'deshann';
        if (savedToken.length >= 16 && (await verifyApiToken(savedToken))) {
          if (!active) return;
          setToken(savedToken);
          setUser(buildUser(savedUser));
          setIsAuthenticated(true);
        } else {
          clearSession();
        }
      } catch {
        clearSession();
      } finally {
        if (active) setReady(true);
      }
    };
    void restore();
    return () => {
      active = false;
    };
  }, []);

  const login = async (username: string, apiToken: string, remember = true) => {
    const cleanedToken = apiToken.trim();
    const cleanedUser = username.trim() || 'deshann';
    if (cleanedToken.length < 16) {
      throw new Error('API token must be at least 16 characters');
    }
    const ok = await verifyApiToken(cleanedToken);
    if (!ok) {
      throw new Error('Invalid API token');
    }
    persistSession(cleanedUser, cleanedToken, remember);
    setToken(cleanedToken);
    setUser(buildUser(cleanedUser));
    setIsAuthenticated(true);
  };

  const logout = () => {
    clearSession();
    setToken('');
    setUser(null);
    setIsAuthenticated(false);
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, ready, user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
