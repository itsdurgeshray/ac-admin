import type { Metadata } from 'next';
import { Cancellations } from '@/components/admin/pages/Workflow';

export const metadata: Metadata = { title: 'Cancellations' };

export default function Page() {
  return <Cancellations />;
}
