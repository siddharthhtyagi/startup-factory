'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { withIdea } from '@/lib/dashboard/idea-href';

/** Returns the founder to the idea they came from, or to a fresh input. */
export function BackLink() {
  const ref = useSearchParams().get('idea');
  return (
    <Link href={withIdea('/', ref)} className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white">
      {ref ? '← Back to your idea' : 'Validate an idea'}
    </Link>
  );
}
