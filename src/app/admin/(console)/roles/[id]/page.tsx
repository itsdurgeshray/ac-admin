import type { Metadata } from 'next';
import { RoleDetail } from '@/components/admin/pages/Team';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${decodeURIComponent(id)} · Roles and permissions` };
}

export default async function Page({ params, searchParams }: Props) {
  const [{ id }, { edit }] = await Promise.all([params, searchParams]);
  return <RoleDetail id={decodeURIComponent(id)} startEditing={edit === '1'} />;
}
