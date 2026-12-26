'use client';

import { ArrowLeft, X } from 'lucide-react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { IconButton } from './ui';

type Props = {
  open: boolean;
  title: string;
  /** Hide the title visually (the panel shows its own heading). */
  titleHidden?: boolean;
  compact?: boolean;
  onClose: () => void;
  onBack?: () => void;
  children: ReactNode;
};

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Phone bottom sheet. Non-modal: the map stays usable above it (planting needs that).
 * Closes on Escape, the close button or a downward drag on the handle; focus goes back to the trigger.
 */
export function Sheet({ open, title, titleHidden, compact, onClose, onBack, children }: Props) {
  const titleId = useId();
  const drag = useDragControls();
  const heading = useRef<HTMLHeadingElement>(null);
  const returnTo = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    heading.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (returnTo.current instanceof HTMLElement && returnTo.current.isConnected)
        returnTo.current.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%', transition: { duration: 0.2, ease: [0.5, 0, 0.75, 0] } }}
          transition={{ duration: 0.36, ease: EASE }}
          drag="y"
          dragListener={false}
          dragControls={drag}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.7 }}
          onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 600) && onClose()}
          className={`fixed inset-x-0 bottom-0 z-[var(--z-sheet)] flex flex-col rounded-t-3xl bg-surface shadow-[var(--shadow-sheet)] ${compact ? 'max-h-[50dvh]' : 'max-h-[68dvh]'}`}
        >
          <div className="shrink-0 touch-none cursor-grab px-4 pt-2" onPointerDown={(e) => drag.start(e)}>
            <span className="mx-auto block h-1 w-10 rounded-full bg-field" aria-hidden="true" />
            <div className="flex min-h-12 items-center gap-1">
              {onBack && (
                <IconButton label="Back" onClick={onBack} className="-ml-2">
                  <ArrowLeft className="size-5" aria-hidden="true" />
                </IconButton>
              )}
              <h2
                ref={heading}
                id={titleId}
                tabIndex={-1}
                className={`flex-1 font-brand text-xl font-bold outline-none ${titleHidden ? 'sr-only' : ''}`}
              >
                {title}
              </h2>
              {titleHidden && <span className="flex-1" />}
              <IconButton label="Close" onClick={onClose} className="-mr-2">
                <X className="size-5" aria-hidden="true" />
              </IconButton>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
