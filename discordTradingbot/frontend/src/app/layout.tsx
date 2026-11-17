import type { ReactNode } from 'react';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { UiPrefsProvider } from '../context/UiPrefsContext';
import AppShell from '../components/layout/AppShell';

export const metadata = {
  title: 'Alert Desk · Options Automation',
  description: 'Deshann Jackson Private Options Trading Desk & Discord Alert Ingestion',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-density="comfortable">
      <body className="antialiased">
        <AuthProvider>
          <UiPrefsProvider>
            <AppShell>{children}</AppShell>
          </UiPrefsProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
