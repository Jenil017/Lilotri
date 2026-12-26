'use client';

import { Droplet, MessageCircle, Sprout, UserPlus } from 'lucide-react';
import { motion } from 'motion/react';
import { eventText, type FeedEvent, timeAgo } from '@/lib/format';
import { useActivity } from '@/lib/queries';
import { LoadError, Notice, Skeleton } from '../ui';

const ICON: Record<FeedEvent['type'], { icon: typeof Sprout; tone: string }> = {
  plant: { icon: Sprout, tone: 'bg-leaf-soft text-leaf' },
  water: { icon: Droplet, tone: 'bg-water-soft text-water' },
  comment: { icon: MessageCircle, tone: 'bg-marigold-soft text-marigold-ink' },
  join: { icon: UserPlus, tone: 'bg-ground text-muted' },
  bot: { icon: Sprout, tone: 'bg-ground text-muted' },
};

export function ActivityPanel({ onOpenTree }: { onOpenTree: (id: string) => void }) {
  const { data, isLoading, error, refetch } = useActivity();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <span className="sr-only">Loading activity</span>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-xl" />
            <Skeleton className="h-9 flex-1" />
          </div>
        ))}
      </div>
    );
  }
  if (error && !data) return <LoadError what="live activity" onRetry={() => refetch()} />;
  if (!data?.length) return <Notice title="Nothing yet. Plant the first tree in your city." />;

  return (
    <ol className="-mx-2 flex flex-col">
      {data.map((e, i) => {
        const { icon: Icon, tone } = ICON[e.type];
        const body = (
          <>
            <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone}`}>
              <Icon className="size-[18px]" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 text-sm leading-snug">
              <b>{e.actor}</b> {eventText(e)}
              <span className="block text-xs text-muted">{timeAgo(e.createdAt)}</span>
            </span>
          </>
        );
        return (
          <motion.li
            key={e.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: Math.min(i, 10) * 0.025, ease: [0.25, 1, 0.5, 1] }}
          >
            {e.treeId ? (
              <button
                type="button"
                onClick={() => onOpenTree(e.treeId!)}
                className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-ground"
              >
                {body}
              </button>
            ) : (
              <div className="flex min-h-14 items-center gap-3 px-2 py-2">{body}</div>
            )}
          </motion.li>
        );
      })}
    </ol>
  );
}
