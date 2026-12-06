import { Suspense } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminShell>
      <Suspense>{children}</Suspense>
    </AdminShell>
  );
}
