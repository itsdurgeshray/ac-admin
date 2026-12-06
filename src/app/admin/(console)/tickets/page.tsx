import type { Metadata } from 'next';
import { TicketsList } from '@/components/admin/pages/Comms';

export const metadata: Metadata = { title: 'Support tickets' };

export default function Page() {
  return <TicketsList />;
}
