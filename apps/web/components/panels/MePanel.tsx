'use client';

import { AVATARS, type Avatar as AvatarId, LIMITS, SPECIES_NAME, usernameSchema } from '@lilotri/shared';
import { Droplet, MessageCircle, Pencil, Sprout, Trophy } from 'lucide-react';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { humanizeError } from '@/lib/api';
import { formatNumber, timeAgo } from '@/lib/format';
import { useLogout, useMarkRead, useMe, useNotifications, useUpdateMe } from '@/lib/queries';
import { useToken } from '@/lib/session';
import { Avatar } from '../Avatar';
import { Badge, Button, Notice, Skeleton } from '../ui';

type Props = { onJoin: () => void; onSignIn: () => void; onOpenTree: (id: string) => void };

export function MePanel({ onJoin, onSignIn, onOpenTree }: Props) {
  const token = useToken();
  const { data: me, isLoading, error } = useMe();
  const [editing, setEditing] = useState(false);

  if (!token) return <Intro onJoin={onJoin} onSignIn={onSignIn} />;
  if (isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-16" />
        <Skeleton className="h-20" />
        <Skeleton className="h-32" />
      </div>
    );
  }
  if (error || !me) return <Notice title={humanizeError(error)} />;

  return (
    <div className="flex flex-col gap-5">
      {editing ? (
        <EditProfile username={me.user.username} avatar={me.user.avatar} onClose={() => setEditing(false)} />
      ) : (
        <div className="flex items-center gap-3">
          <Avatar id={me.user.avatar} size={56} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5">
              <b className="truncate font-brand text-xl">{me.user.username}</b>
              {me.user.isCreator && <Badge>Creator</Badge>}
            </p>
            <p className="text-sm text-muted">
              <b className="text-ink tabular-nums">{formatNumber(me.user.points)}</b> points
            </p>
          </div>
          <Button variant="secondary" onClick={() => setEditing(true)} aria-label="Edit name and avatar">
            <Pencil className="size-4" aria-hidden="true" />
            Edit
          </Button>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-2xl bg-leaf-soft p-3">
          <dt className="text-xs font-semibold text-leaf-dark">Trees planted</dt>
          <dd className="font-brand text-2xl font-bold tabular-nums">{me.totals.trees}</dd>
        </div>
        <div className="rounded-2xl bg-water-soft p-3">
          <dt className="text-xs font-semibold text-water-ink">Trees watered</dt>
          <dd className="font-brand text-2xl font-bold tabular-nums">{me.totals.waters}</dd>
        </div>
      </dl>

      <p className="text-sm text-muted">
        Today: {me.today.plantsLeft ? 'your tree is waiting to be planted' : 'tree planted'} · {me.today.watersLeft} of{' '}
        {LIMITS.watersPerDay} waters left
      </p>

      {me.latestTree && (
        <Button variant="secondary" onClick={() => onOpenTree(me.latestTree!.id)}>
          Show my latest tree ({SPECIES_NAME[me.latestTree.species]})
        </Button>
      )}

      <Notifications unread={me.unread} onOpenTree={onOpenTree} />
      <SignOut />
    </div>
  );
}

function Notifications({ unread, onOpenTree }: { unread: number; onOpenTree: (id: string) => void }) {
  const { data, isLoading, error } = useNotifications(true);
  const markRead = useMarkRead();
  // biome-ignore lint/correctness/useExhaustiveDependencies: mark read once when the list is seen
  useEffect(() => {
    if (unread > 0 && data) markRead.mutate();
  }, [unread > 0, !!data]);

  return (
    <section className="flex flex-col gap-2 border-t border-line pt-4" aria-label="Notifications">
      <h3 className="text-sm font-bold">Around your trees</h3>
      {isLoading && <Skeleton className="h-14" />}
      {error && <p className="text-sm text-muted">{humanizeError(error)}</p>}
      {data?.length === 0 && (
        <p className="text-sm text-muted">When someone waters or comments on your tree, it shows up here.</p>
      )}
      <ul className="-mx-2 flex flex-col">
        {data?.map((n) => {
          const Icon = n.type === 'water' ? Droplet : MessageCircle;
          const from = n.payload.byArea ? ` from ${n.payload.byArea}` : '';
          return (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => onOpenTree(n.payload.treeId)}
                className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-ground"
              >
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-xl ${n.type === 'water' ? 'bg-water-soft text-water' : 'bg-marigold-soft text-marigold-ink'}`}
                >
                  <Icon className="size-[18px]" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-sm leading-snug">
                  <b>{n.payload.by}</b>
                  {from}{' '}
                  {n.type === 'water'
                    ? 'watered your'
                    : n.type === 'reply'
                      ? 'replied to you on the'
                      : 'commented on your'}{' '}
                  {SPECIES_NAME[n.payload.species]} in {n.payload.treeArea}
                  <span className="block text-xs text-muted">{timeAgo(n.createdAt)}</span>
                </span>
                {!n.read && <span className="size-2 shrink-0 rounded-full bg-marigold" role="img" aria-label="New" />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function EditProfile({ username, avatar, onClose }: { username: string; avatar: AvatarId; onClose: () => void }) {
  const update = useUpdateMe();
  const [name, setName] = useState(username);
  const [pick, setPick] = useState<AvatarId>(avatar);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const errorId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = usernameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Pick another name.');
    try {
      await update.mutateAsync({ username: parsed.data === username ? undefined : parsed.data, avatar: pick });
      onClose();
    } catch (err) {
      setError(humanizeError(err));
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl bg-ground p-3" noValidate>
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-xs font-semibold text-muted">
          Display name
        </label>
        <input
          id={id}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          placeholder="Your display name"
          maxLength={20}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className="h-11 rounded-xl border border-field bg-surface px-3 text-base placeholder:text-muted"
        />
        {error && (
          <p id={errorId} className="text-xs text-danger">
            {error}
          </p>
        )}
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-semibold text-muted">Avatar</legend>
        <div className="grid grid-cols-5 gap-2">
          {AVATARS.map((a) => (
            <label key={a} className="grid cursor-pointer place-items-center">
              <input
                type="radio"
                name="edit-avatar"
                aria-label={a}
                value={a}
                checked={pick === a}
                onChange={() => setPick(a)}
                className="peer sr-only"
              />
              <span className="grid size-12 place-items-center rounded-2xl ring-2 ring-transparent peer-checked:ring-leaf peer-focus-visible:outline-3 peer-focus-visible:outline-marigold">
                <Avatar id={a} size={40} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" loading={update.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}

const STEPS = [
  {
    icon: Sprout,
    tone: 'bg-leaf-soft text-leaf',
    title: 'Plant one tree a day',
    text: 'Pin it on a real public spot near you.',
  },
  {
    icon: Droplet,
    tone: 'bg-water-soft text-water',
    title: 'Water your neighbours',
    text: '3 waters a day. Trees grow faster with care.',
  },
  {
    icon: MessageCircle,
    tone: 'bg-marigold-soft text-marigold-ink',
    title: 'Leave a local tip',
    text: 'Best chai, shady bench, quiet walk.',
  },
  {
    icon: Trophy,
    tone: 'bg-ground text-ink',
    title: 'Turn your city green',
    text: 'Cities and areas climb the leaderboard.',
  },
];

function Intro({ onJoin, onSignIn }: { onJoin: () => void; onSignIn: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">A shared map of Gujarat that grows a little every day. No ads, ever.</p>
      <ol className="flex flex-col gap-3">
        {STEPS.map(({ icon: Icon, tone, title, text }) => (
          <li key={title} className="flex items-start gap-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <b className="block text-sm">{title}</b>
              <span className="text-sm text-muted">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <Button onClick={onJoin}>Plant my first tree</Button>
      <button
        type="button"
        onClick={onSignIn}
        className="-mt-2 min-h-11 text-sm font-semibold text-leaf hover:underline"
      >
        Already joined? Sign in with your email
      </button>
    </div>
  );
}

function SignOut() {
  const logout = useLogout();
  return (
    <Button
      variant="ghost"
      className="self-start text-muted"
      loading={logout.isPending}
      onClick={() => logout.mutate()}
    >
      Sign out of this device
    </Button>
  );
}
