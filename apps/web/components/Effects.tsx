'use client';

import type { Species } from '@lilotri/shared';
import { AnimatePresence, motion } from 'motion/react';
import { spriteUrl } from '@/lib/sprites';

export type Effect = { id: number; kind: 'plant' | 'water'; x: number; y: number; sp: Species; points?: number };

const EASE = [0.25, 1, 0.5, 1] as const;
const LEAVES = [-70, -35, 0, 35, 70, 110];

/** Short celebratory moments drawn over the map at a tree's screen position. */
export function Effects({ effects }: { effects: Effect[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-[2] overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        {effects.map((e) => (
          <motion.div
            key={e.id}
            className="absolute"
            style={{ left: e.x, top: e.y }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
          >
            {e.kind === 'plant' ? <PlantBurst sp={e.sp} /> : <WaterDrops points={e.points ?? 0} />}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function PlantBurst({ sp }: { sp: Species }) {
  return (
    <>
      <motion.span
        className="absolute size-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-marigold"
        initial={{ scale: 0.2, opacity: 0.9 }}
        animate={{ scale: 2.6, opacity: 0 }}
        transition={{ duration: 0.9, ease: EASE }}
      />
      {LEAVES.map((deg, i) => (
        <motion.span
          key={deg}
          className="absolute h-2.5 w-1.5 rounded-full bg-[#4e9b4c]"
          style={{ rotate: deg }}
          initial={{ x: 0, y: -8, opacity: 1 }}
          animate={{
            x: Math.sin((deg * Math.PI) / 180) * 56,
            y: -Math.cos((deg * Math.PI) / 180) * 56 - 10,
            opacity: 0,
          }}
          transition={{ duration: 0.8, delay: 0.15 + i * 0.02, ease: EASE }}
        />
      ))}
      <motion.img
        src={spriteUrl(sp, 0)}
        alt=""
        width={64}
        height={72}
        className="absolute -translate-x-1/2 -translate-y-full"
        style={{ transformOrigin: '50% 100%' }}
        initial={{ scaleY: 0.1, scaleX: 0.6, opacity: 0 }}
        animate={{ scaleY: 1, scaleX: 1, opacity: 1 }}
        transition={{ duration: 0.55, ease: EASE }}
      />
    </>
  );
}

function WaterDrops({ points }: { points: number }) {
  return (
    <>
      {[-14, 0, 14].map((dx, i) => (
        <motion.svg
          key={dx}
          width="12"
          height="16"
          viewBox="0 0 24 32"
          className="absolute -translate-x-1/2"
          initial={{ x: dx, y: -90, opacity: 0 }}
          animate={{ y: -26, opacity: [0, 1, 1, 0] }}
          transition={{ duration: 0.55, delay: i * 0.09, ease: 'easeIn' }}
        >
          <path d="M12 2s10 12 10 19a10 10 0 0 1-20 0C2 14 12 2 12 2z" fill="#1f6fc5" />
        </motion.svg>
      ))}
      <motion.span
        className="absolute h-3 w-12 -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-water/70"
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1.8, opacity: [0, 1, 0] }}
        transition={{ duration: 0.6, delay: 0.45, ease: EASE }}
      />
      {points > 0 && (
        <motion.span
          className="absolute -translate-x-1/2 rounded-full bg-water px-2 py-0.5 text-sm font-bold text-white"
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: -84, opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.2, delay: 0.5, ease: EASE }}
        >
          +{points}
        </motion.span>
      )}
    </>
  );
}
