import type { Metadata } from 'next';
import { RolesList } from '@/components/admin/pages/Team';

export const metadata: Metadata = { title: 'Roles and permissions' };

export default function Page() {
  return <RolesList />;
}
