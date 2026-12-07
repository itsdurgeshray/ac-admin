import type { Metadata } from 'next';
import { AccessControl } from '@/components/admin/pages/Workflow';

export const metadata: Metadata = { title: 'Access and control' };

export default function Page() {
  return <AccessControl />;
}
