import type { Metadata } from 'next';
import { Dashboard } from '@/components/admin/pages/Overview';

export const metadata: Metadata = { title: 'Dashboard' };

export default function Page() {
  return <Dashboard />;
}
