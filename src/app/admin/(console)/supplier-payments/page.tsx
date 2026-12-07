import type { Metadata } from 'next';
import { SupplierPayments } from '@/components/admin/pages/Workflow';

export const metadata: Metadata = { title: 'Supplier payments' };

export default function Page() {
  return <SupplierPayments />;
}
