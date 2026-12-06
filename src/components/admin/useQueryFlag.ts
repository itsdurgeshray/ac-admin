'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';

/** Opens a dialog when the URL carries ?flag=1 (quick actions link here), and clears the flag on close */
export function useQueryFlag(flag: string) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [manual, setManual] = useState(false);
  const fromUrl = !!params.get(flag);
  const close = useCallback(() => {
    setManual(false);
    if (fromUrl) router.replace(path, { scroll: false });
  }, [fromUrl, router, path]);
  return { isOpen: manual || fromUrl, open: () => setManual(true), close };
}
