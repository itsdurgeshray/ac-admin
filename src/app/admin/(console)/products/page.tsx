import type { Metadata } from 'next';
import { ProductsList } from '@/components/admin/pages/Catalogue';

export const metadata: Metadata = { title: 'Products' };

export default function Page() {
  return <ProductsList />;
}
