import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import '@/styles/globals.css';
import '@/styles/ds.css';

const aeonik = localFont({
  src: [
    { path: '../fonts/Aeonik-Regular.woff2', weight: '400' },
    { path: '../fonts/Aeonik-Medium.woff2', weight: '500' },
    { path: '../fonts/Aeonik-Bold.woff2', weight: '700' },
  ],
  variable: '--font-aeonik',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Autonomic Wellness admin',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#022721' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={aeonik.variable}>
      <body>
        <div className="app-root">{children}</div>
      </body>
    </html>
  );
}
