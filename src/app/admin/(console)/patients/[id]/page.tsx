import type { Metadata } from 'next';
import { PatientDetail } from '@/components/admin/pages/People';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Patients` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PatientDetail id={decodeURIComponent(id)} />;
}
