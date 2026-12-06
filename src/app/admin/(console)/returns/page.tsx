import type { Metadata } from 'next';
import { ReturnsList } from '@/components/admin/pages/Sales';

export const metadata: Metadata = { title: 'Returns' };

export default function Page() {
  return <ReturnsList />;
}
