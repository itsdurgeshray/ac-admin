import type { Metadata } from 'next';
import { MemberDetail } from '@/components/admin/pages/Team';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Team` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <MemberDetail id={decodeURIComponent(id)} />;
}
