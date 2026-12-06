import type { Metadata } from 'next';
import { TicketDetail } from '@/components/admin/pages/Comms';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Support tickets` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <TicketDetail id={decodeURIComponent(id)} />;
}
