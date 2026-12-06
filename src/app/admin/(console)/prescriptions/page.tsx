import type { Metadata } from 'next';
import { PrescriptionsList } from '@/components/admin/pages/Clinical';

export const metadata: Metadata = { title: 'Prescriptions' };

export default function Page() {
  return <PrescriptionsList />;
}
