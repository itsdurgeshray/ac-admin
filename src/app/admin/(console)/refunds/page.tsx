import type { Metadata } from 'next';
import { RefundsList } from '@/components/admin/pages/Finance';

export const metadata: Metadata = { title: 'Refunds' };

export default function Page() {
  return <RefundsList />;
}
