import type { Metadata } from 'next';
import '@/styles/admin.css';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Autonomic Wellness admin' },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
