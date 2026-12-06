import type { Metadata } from 'next';
import { ConsultationDetail } from '@/components/admin/pages/Clinical';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Consultations` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <ConsultationDetail id={decodeURIComponent(id)} />;
}
