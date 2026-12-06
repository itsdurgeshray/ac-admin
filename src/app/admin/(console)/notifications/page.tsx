import type { Metadata } from 'next';
import { NotificationsLog } from '@/components/admin/pages/Comms';

export const metadata: Metadata = { title: 'Notifications log' };

export default function Page() {
  return <NotificationsLog />;
}
