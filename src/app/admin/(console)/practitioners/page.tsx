import type { Metadata } from 'next';
import { PractitionersList } from '@/components/admin/pages/People';

export const metadata: Metadata = { title: 'Practitioners' };

export default function Page() {
  return <PractitionersList />;
}
