import type { Metadata } from 'next';
import { TemplateDetail } from '@/components/admin/pages/Comms';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Email templates` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <TemplateDetail id={decodeURIComponent(id)} />;
}
