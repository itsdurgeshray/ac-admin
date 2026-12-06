import type { Metadata } from 'next';
import { ShipmentDetail } from '@/components/admin/pages/Sales';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Shipments` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <ShipmentDetail id={decodeURIComponent(id)} />;
}
