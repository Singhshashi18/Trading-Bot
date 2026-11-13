'use client';
import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface User {
  username: string;
  name: string;
  role: string;
}

interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  login: (username?: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
  isAuthenticated: false,
  user: null,
  login: () => {},
  logout: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);
  const [user, setUser] = useState<User | null>({
    username: 'deshann',
    name: 'Deshann Jackson',
    role: 'Principal Trader',
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem('alertdesk_session');
      if (stored === 'unauthenticated') {
        setIsAuthenticated(false);
        setUser(null);
      } else {
        setIsAuthenticated(true);
        setUser({
          username: 'deshann',
          name: 'Deshann Jackson',
          role: 'Principal Trader',
        });
      }
    } catch {
      // In SSR or storage restricted environments, default to authenticated
      setIsAuthenticated(true);
    }
  }, []);

  const login = (username = 'deshann') => {
    setIsAuthenticated(true);
    setUser({
      username: username || 'deshann',
      name: 'Deshann Jackson',
      role: 'Principal Trader',
    });
    try {
      localStorage.setItem('alertdesk_session', 'authenticated');
    } catch {
      /* ignore */
    }
  };

  const logout = () => {
    setIsAuthenticated(false);
    setUser(null);
    try {
      localStorage.setItem('alertdesk_session', 'unauthenticated');
    } catch {
      /* ignore */
    }
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

