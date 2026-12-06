import type { Metadata } from 'next';
import { PayoutsList } from '@/components/admin/pages/Finance';

export const metadata: Metadata = { title: 'Practitioner payouts' };

export default function Page() {
  return <PayoutsList />;
}
