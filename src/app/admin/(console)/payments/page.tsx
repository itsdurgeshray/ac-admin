import type { Metadata } from 'next';
import { PaymentsList } from '@/components/admin/pages/Finance';

export const metadata: Metadata = { title: 'Payments' };

export default function Page() {
  return <PaymentsList />;
}
