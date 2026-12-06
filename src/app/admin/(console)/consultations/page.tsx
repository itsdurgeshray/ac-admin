import type { Metadata } from 'next';
import { ConsultationsList } from '@/components/admin/pages/Clinical';

export const metadata: Metadata = { title: 'Consultations' };

export default function Page() {
  return <ConsultationsList />;
}
