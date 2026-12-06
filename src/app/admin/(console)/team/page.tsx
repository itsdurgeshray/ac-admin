import type { Metadata } from 'next';
import { TeamList } from '@/components/admin/pages/Team';

export const metadata: Metadata = { title: 'Team' };

export default function Page() {
  return <TeamList />;
}
