import type { ReactNode } from 'react';
import './globals.css';
export const metadata = {title: 'Deshann · Trading Cockpit', description: 'Options alert monitoring and execution controls'};
export default function RootLayout({children}: {children: ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
