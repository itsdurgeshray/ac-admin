import type { Metadata } from 'next';
import { WalletDetail } from '@/components/admin/pages/Finance';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Wallets` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <WalletDetail id={decodeURIComponent(id)} />;
}
