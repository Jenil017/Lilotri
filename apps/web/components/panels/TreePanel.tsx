'use client';

import { LIMITS, SPECIES_NAME, STAGES } from '@lilotri/shared';
import { Droplet, MapPin, Share2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect } from 'react';
import { humanizeError } from '@/lib/api';
import { useMe, useTree, useWater } from '@/lib/queries';
import { useToken } from '@/lib/session';
import { shareTree } from '@/lib/shareCard';
import { spriteUrl } from '@/lib/sprites';
import { Avatar } from '../Avatar';
import type { LngLat } from '../MapView';
import { useToast } from '../Toast';
import { Badge, Button, IconButton, Notice, Skeleton } from '../ui';
import { Comments } from './Comments';

const STAGE_LABEL = ['Seed', 'Sapling', 'Young', 'Full'];

type Props = {
  id: string;
  onLoaded: (at: LngLat) => void;
  onWatered: (at: LngLat, points: number) => void;
  onJoin: () => void;
};

export function TreePanel({ id, onLoaded, onWatered, onJoin }: Props) {
  const { data: tree, isLoading, error } = useTree(id);
  const token = useToken();
  const { data: me } = useMe();
  const water = useWater(id);
  const toast = useToast();

  // biome-ignore lint/correctness/useExhaustiveDependencies: fly once per opened tree, not on every refetch
  useEffect(() => {
    if (tree) onLoaded({ lng: tree.lng, lat: tree.lat });
  }, [tree?.id]);

  if (isLoading) return <TreeSkeleton />;
  if (error || !tree) {
    return <Notice title={error ? humanizeError(error) : 'That tree is no longer on the map.'} />;
  }

  const name = SPECIES_NAME[tree.species];
  const days = Math.max(0, Math.floor((Date.now() - tree.plantedAt) / 86_400_000));
  const watersLeft = me?.today.watersLeft ?? 0;
  const nextStage = STAGE_LABEL[tree.stage + 1];

  async function doWater() {
    if (!token) return onJoin();
    try {
      const res = await water.mutateAsync();
      onWatered({ lng: tree!.lng, lat: tree!.lat }, res.pointsEarned);
      toast(
        res.pointsEarned
          ? `You watered ${tree!.owner.username}'s ${name}. +${res.pointsEarned} pts`
          : `You watered your ${name}.`,
      );
    } catch (err) {
      toast(humanizeError(err));
    }
  }

  const waterLabel = !token
    ? 'Join to water'
    : tree.wateredToday
      ? 'Watered today'
      : watersLeft === 0
        ? 'No waters left today'
        : `Water${tree.isMine ? '' : ' · +3 pts'}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3.5">
        <motion.span
          key={`${tree.id}-${tree.stage}`}
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.25, 1, 0.5, 1] }}
          className="grid size-[72px] shrink-0 place-items-center rounded-2xl bg-leaf-soft"
        >
          <img src={spriteUrl(tree.species, tree.stage, tree.wilted)} alt="" width={56} height={63} />
        </motion.span>
        <div className="min-w-0">
          <h3 className="font-brand text-2xl leading-tight font-bold">{name}</h3>
          <p className="text-sm text-muted">
            {STAGE_LABEL[tree.stage]} · {days === 0 ? 'planted today' : `${days} day${days === 1 ? '' : 's'} old`}
          </p>
          {tree.wilted && (
            <p className="mt-1">
              <Badge tone="marigold">Thirsty, needs water</Badge>
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-4 gap-1" aria-hidden="true">
          {STAGES.map((s, i) => (
            <span key={s} className={`h-1.5 rounded-full ${i <= tree.stage ? 'bg-leaf' : 'bg-line'}`} />
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1 text-xs text-muted">
          {STAGE_LABEL.map((s, i) => (
            <span key={s} className={i === tree.stage ? 'font-bold text-leaf' : ''}>
              {s}
            </span>
          ))}
        </div>
        <p className="text-xs text-muted">
          {nextStage && tree.toNext !== null
            ? `${tree.toNext} more growth point${tree.toNext === 1 ? '' : 's'} to ${nextStage.toLowerCase()} · each day and each water adds one`
            : 'Fully grown. Keep watering so it stays green.'}
        </p>
      </div>

      <div className="flex flex-col gap-2 text-sm">
        <span className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0 text-muted" aria-hidden="true" />
          {tree.area === tree.city ? tree.city : `${tree.area}, ${tree.city}`}
        </span>
        <span className="flex items-center gap-2">
          <Avatar id={tree.owner.avatar} size={22} />
          <span className="min-w-0 truncate">
            Planted by <b>{tree.isMine ? 'you' : tree.owner.username}</b>
          </span>
          {tree.owner.isCreator && <Badge>Creator</Badge>}
        </span>
      </div>

      {tree.note && (
        <div className="rounded-2xl bg-marigold-soft px-4 py-3">
          <p className="text-xs font-bold text-marigold-ink">Local tip</p>
          <p className="mt-1 leading-relaxed">{tree.note}</p>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          <Button
            variant="water"
            className="flex-1"
            onClick={doWater}
            loading={water.isPending}
            disabled={!!token && (tree.wateredToday || watersLeft === 0)}
          >
            <Droplet className="size-4" aria-hidden="true" />
            {waterLabel}
          </Button>
          <IconButton
            label="Share this tree"
            className="border border-field"
            onClick={() =>
              shareTree({
                species: tree.species,
                stage: tree.stage,
                place: tree.area === tree.city ? tree.city : `${tree.area}, ${tree.city}`,
                treeId: tree.id,
                mine: tree.isMine,
              }).then((r) => r === 'copied' && toast('Link copied'))
            }
          >
            <Share2 className="size-[18px]" aria-hidden="true" />
          </IconButton>
        </div>
        <p className="text-xs text-muted">
          <span className="tabular-nums">{tree.waterCount}</span> water{tree.waterCount === 1 ? '' : 's'} so far
          {token && (
            <>
              {' '}
              · {watersLeft} of {LIMITS.watersPerDay} waters left today
            </>
          )}
        </p>
      </div>

      <Comments treeId={tree.id} onJoin={onJoin} />
    </div>
  );
}

function TreeSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status">
      <span className="sr-only">Loading tree</span>
      <div className="flex items-center gap-3.5">
        <Skeleton className="size-[72px] rounded-2xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-40" />
        </div>
      </div>
      <Skeleton className="h-8" />
      <Skeleton className="h-16" />
      <Skeleton className="h-11" />
    </div>
  );
}
