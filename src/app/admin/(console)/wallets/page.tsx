import type { Metadata } from 'next';
import { WalletsList } from '@/components/admin/pages/Finance';

export const metadata: Metadata = { title: 'Wallets' };

export default function Page() {
  return <WalletsList />;
}
