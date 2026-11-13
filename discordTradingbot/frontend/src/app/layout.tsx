import type { ReactNode } from 'react';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import AppShell from '../components/layout/AppShell';

export const metadata = {
  title: 'Alert Desk · Options Automation',
  description: 'Deshann Jackson Private Options Trading Desk & Discord Alert Ingestion',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#1F1E1D] text-[#FAF9F5] antialiased">
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}
