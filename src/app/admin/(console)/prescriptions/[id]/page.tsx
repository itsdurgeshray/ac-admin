import type { Metadata } from 'next';
import { PrescriptionDetail } from '@/components/admin/pages/Clinical';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Prescriptions` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PrescriptionDetail id={decodeURIComponent(id)} />;
}
