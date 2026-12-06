import type { Metadata } from 'next';
import { ProductDetail } from '@/components/admin/pages/Catalogue';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Products` };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <ProductDetail id={decodeURIComponent(id)} />;
}
