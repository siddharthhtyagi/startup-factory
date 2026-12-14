'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** the agents work in the background, so keep the idea page fresh */
export function AutoRefresh({ every = 4000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
