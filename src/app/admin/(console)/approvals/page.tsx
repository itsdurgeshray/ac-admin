import type { Metadata } from 'next';
import { Approvals } from '@/components/admin/pages/Finance';

export const metadata: Metadata = { title: 'Approvals' };

export default function Page() {
  return <Approvals />;
}
