import type { Metadata } from 'next';
import { EnrolmentsList } from '@/components/admin/pages/Workflow';

export const metadata: Metadata = { title: 'Leads and enrolments' };

export default function Page() {
  return <EnrolmentsList />;
}
