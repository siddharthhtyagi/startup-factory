import type { IdeaFeed } from '@/lib/dashboard/feed';
import { cn } from '@/lib/utils';

const TEAM = {
  customer: { label: 'Customer dev', tone: 'bg-violet-50 text-violet-700 ring-violet-200' },
  product: { label: 'Product dev', tone: 'bg-sky-50 text-sky-700 ring-sky-200' },
  founder: { label: 'Needs you', tone: 'bg-amber-50 text-amber-800 ring-amber-200' },
};

export function Feed({ feed }: { feed: IdeaFeed }) {
  return (
    <div className="space-y-3">
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-zinc-900 px-4 py-3 text-[15px] leading-relaxed text-white">{feed.idea}</div>
      {feed.items.map((item) => (
        <div key={item.id} className="max-w-[92%] rounded-2xl rounded-bl-sm border bg-white px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className={cn('rounded-full px-2 py-0.5 font-medium ring-1', TEAM[item.team].tone)}>{TEAM[item.team].label}</span>
            <span className="font-mono text-zinc-500">{item.who}</span>
            <span className="text-zinc-400">{item.headline}</span>
          </div>
          <p className={cn('mt-2 text-sm leading-relaxed whitespace-pre-line', ['ready', 'claimed', 'waiting'].includes(item.state) ? 'text-zinc-400 italic' : 'text-zinc-700')}>
            {item.text}
          </p>
        </div>
      ))}
    </div>
  );
}
