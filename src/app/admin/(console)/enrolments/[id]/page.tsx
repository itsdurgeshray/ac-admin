import type { Metadata } from 'next';
import { EnrolmentDetail } from '@/components/admin/pages/Workflow';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Enrolments` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <EnrolmentDetail id={decodeURIComponent(id)} />;
}
