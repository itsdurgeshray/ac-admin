import type { Metadata } from 'next';
import { PayoutDetail } from '@/components/admin/pages/Finance';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Practitioner payouts` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PayoutDetail id={decodeURIComponent(id)} />;
}
