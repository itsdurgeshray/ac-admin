import type { Metadata } from 'next';
import { PractitionerDetail } from '@/components/admin/pages/People';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Practitioners` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PractitionerDetail id={decodeURIComponent(id)} />;
}
