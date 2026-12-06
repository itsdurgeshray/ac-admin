import type { Metadata } from 'next';
import { PatientsList } from '@/components/admin/pages/People';

export const metadata: Metadata = { title: 'Patients' };

export default function Page() {
  return <PatientsList />;
}
