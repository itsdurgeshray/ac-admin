import type { Metadata } from 'next';
import { ShipmentsList } from '@/components/admin/pages/Sales';

export const metadata: Metadata = { title: 'Shipments' };

export default function Page() {
  return <ShipmentsList />;
}
