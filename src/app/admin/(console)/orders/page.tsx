import type { Metadata } from 'next';
import { OrdersList } from '@/components/admin/pages/Sales';

export const metadata: Metadata = { title: 'Orders' };

export default function Page() {
  return <OrdersList />;
}
