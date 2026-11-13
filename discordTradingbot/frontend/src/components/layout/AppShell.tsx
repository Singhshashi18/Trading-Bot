'use client';
import { ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import LoginScreen from '../LoginScreen';

export default function AppShell({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 min-w-0 overflow-y-auto">
        <main className="max-w-[1280px] mx-auto p-6 sm:p-8 lg:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}

