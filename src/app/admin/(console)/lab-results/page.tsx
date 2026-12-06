import type { Metadata } from 'next';
import { LabsList } from '@/components/admin/pages/Clinical';

export const metadata: Metadata = { title: 'Lab results' };

export default function Page() {
  return <LabsList />;
}
