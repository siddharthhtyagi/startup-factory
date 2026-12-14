'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { withIdea } from '@/lib/dashboard/idea-href';

/** A link that keeps the current page's ?idea=, so the founder's idea stays open (needs a Suspense boundary). */
export function IdeaLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const ref = useSearchParams().get('idea');
  return (
    <Link href={withIdea(href, ref)} className={className}>
      {children}
    </Link>
  );
}
