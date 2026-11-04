import type { ReactNode } from 'react';
import './globals.css';
import Sidebar from '../components/layout/Sidebar';

export const metadata = {
  title: 'Alert Desk · Options Automation',
  description: 'Deshann Jackson Private Options Trading Desk & Discord Alert Ingestion',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#1F1E1D] text-[#FAF9F5] antialiased">
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="flex-1 min-w-0 overflow-y-auto">
            <main className="max-w-[1280px] mx-auto p-6 sm:p-8 lg:p-10">
              {children}
            </main>
          </div>
        </div>
      </body>
    </html>
  );
}
