import type { Metadata } from 'next';
import { PaymentDetail } from '@/components/admin/pages/Finance';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Payments` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <PaymentDetail id={decodeURIComponent(id)} />;
}
