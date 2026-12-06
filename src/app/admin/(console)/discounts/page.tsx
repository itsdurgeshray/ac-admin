import type { Metadata } from 'next';
import { Discounts } from '@/components/admin/pages/Catalogue';

export const metadata: Metadata = { title: 'Discounts' };

export default function Page() {
  return <Discounts />;
}
