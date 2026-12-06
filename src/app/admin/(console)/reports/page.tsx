import type { Metadata } from 'next';
import { Reports } from '@/components/admin/pages/Overview';

export const metadata: Metadata = { title: 'Reports' };

export default function Page() {
  return <Reports />;
}
