import type { Metadata } from 'next';
import { TemplatesList } from '@/components/admin/pages/Comms';

export const metadata: Metadata = { title: 'Email templates' };

export default function Page() {
  return <TemplatesList />;
}
