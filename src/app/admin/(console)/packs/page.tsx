import type { Metadata } from 'next';
import { Packs } from '@/components/admin/pages/Catalogue';

export const metadata: Metadata = { title: 'Packs and pricing' };

export default function Page() {
  return <Packs />;
}
