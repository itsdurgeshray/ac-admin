import type { Metadata } from 'next';
import { LabDetail } from '@/components/admin/pages/Clinical';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Lab results` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <LabDetail id={decodeURIComponent(id)} />;
}
