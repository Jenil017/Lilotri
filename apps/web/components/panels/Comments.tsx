'use client';

import { LIMITS, REACTIONS, type Reaction } from '@lilotri/shared';
import { Flag, MoreHorizontal, Pencil, Reply, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { humanizeError } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useComment, useCommentActions, useComments, useReport } from '@/lib/queries';
import { useToken } from '@/lib/session';
import { Avatar } from '../Avatar';
import { useToast } from '../Toast';
import { Badge, Button, IconButton, Skeleton } from '../ui';

type Thread = NonNullable<ReturnType<typeof useComments>['data']>[number];
type Item = Omit<Thread, 'replies'>;
type ReplyTo = { parentId: string; username: string };

export function Comments({ treeId, onJoin }: { treeId: string; onJoin: () => void }) {
  const { data, isLoading, error } = useComments(treeId);
  const token = useToken();
  const comment = useComment(treeId);
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<ReplyTo | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = useId();
  const total = data?.reduce((n, t) => n + (t.deleted ? 0 : 1) + t.replies.length, 0) ?? 0;

  function startReply(top: Thread, target: Item) {
    if (!token) return onJoin();
    setReplyTo({ parentId: top.id, username: target.author.username });
    // Replying to a reply: name the person, since the thread itself is one level deep.
    if (target.id !== top.id) setBody((b) => (b ? b : `@${target.author.username} `));
    setFormError(null);
    inputRef.current?.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token) return onJoin();
    const text = body.trim();
    if (!text) return setFormError('Write something first.');
    try {
      await comment.mutateAsync({ body: text, parentId: replyTo?.parentId });
      setBody('');
      setReplyTo(null);
      setFormError(null);
    } catch (err) {
      setFormError(humanizeError(err));
    }
  }

  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4" aria-labelledby={`${inputId}-h`}>
      <h4 id={`${inputId}-h`} className="text-sm font-bold">
        Comments{total ? ` · ${total}` : ''}
      </h4>
      {isLoading && (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      )}
      {error && <p className="text-sm text-muted">{humanizeError(error)}</p>}
      {data?.length === 0 && (
        <p className="text-sm text-muted">No comments yet. Say something kind or ask about the spot.</p>
      )}
      <ul className="flex flex-col gap-4">
        <AnimatePresence initial={false}>
          {data?.map((t) => (
            <motion.li
              key={t.id}
              layout
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <CommentRow item={t} treeId={treeId} onJoin={onJoin} onReply={() => startReply(t, t)}>
                {t.replies.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-3">
                    {t.replies.map((r) => (
                      <li key={r.id}>
                        <CommentRow item={r} treeId={treeId} onJoin={onJoin} onReply={() => startReply(t, r)} small />
                      </li>
                    ))}
                  </ul>
                )}
              </CommentRow>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <form onSubmit={submit} className="flex flex-col gap-1.5" noValidate>
        <div className="flex min-h-6 items-center justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-semibold text-muted">
            {replyTo ? `Replying to ${replyTo.username}` : 'Add a comment'}
          </label>
          {replyTo && (
            <button
              type="button"
              onClick={() => {
                setReplyTo(null);
                setBody('');
              }}
              className="-my-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-ground"
            >
              <X className="size-3.5" aria-hidden="true" />
              Cancel reply
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            id={inputId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onFocus={() => !token && onJoin()}
            maxLength={LIMITS.commentMax}
            placeholder={token ? (replyTo ? 'Write a reply' : 'Say something about this spot') : 'Join to comment'}
            aria-invalid={!!formError}
            aria-describedby={formError ? errorId : undefined}
            className="h-11 min-w-0 flex-1 rounded-xl border border-field bg-surface px-3 text-base placeholder:text-muted"
          />
          <Button type="submit" loading={comment.isPending}>
            {replyTo ? 'Reply' : 'Post'}
          </Button>
        </div>
        {formError && (
          <p id={errorId} className="text-xs text-danger">
            {formError}
          </p>
        )}
      </form>
    </section>
  );
}

function CommentRow({
  item,
  treeId,
  onJoin,
  onReply,
  small,
  children,
}: {
  item: Item;
  treeId: string;
  onJoin: () => void;
  onReply: () => void;
  small?: boolean;
  children?: ReactNode;
}) {
  const token = useToken();
  const { react } = useCommentActions(treeId);
  const toast = useToast();
  const [editing, setEditing] = useState(false);

  function toggle(emoji: Reaction) {
    if (!token) return onJoin();
    react.mutateAsync({ id: item.id, emoji }).catch((err) => toast(humanizeError(err)));
  }

  return (
    <div className="flex gap-2.5 text-sm">
      <Avatar id={item.author.avatar} size={small ? 24 : 28} />
      <div className="min-w-0 flex-1">
        {item.deleted ? (
          <p className="text-muted italic">Comment deleted</p>
        ) : (
          <>
            <div className="flex items-start gap-1">
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5">
                <b>{item.author.username}</b>
                {item.author.isCreator && <Badge>Creator</Badge>}
                <span className="text-xs text-muted">
                  {timeAgo(item.createdAt)}
                  {item.edited && ' · edited'}
                </span>
              </p>
              <CommentMenu
                item={item}
                treeId={treeId}
                onJoin={onJoin}
                onReply={onReply}
                onEdit={() => setEditing(true)}
                onReact={toggle}
              />
            </div>
            {editing ? (
              <EditForm item={item} treeId={treeId} onDone={() => setEditing(false)} />
            ) : (
              <p className="-mt-1.5 leading-snug break-words">{item.body}</p>
            )}
            {item.reactions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {item.reactions.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    onClick={() => toggle(r.emoji)}
                    aria-pressed={item.mine === r.emoji}
                    aria-label={`${r.emoji} ${r.count}${item.mine === r.emoji ? ', yours. Tap to remove' : ''}`}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface px-2 text-xs font-semibold tabular-nums transition-colors duration-150 hover:bg-ground aria-pressed:border-leaf aria-pressed:bg-leaf-soft aria-pressed:text-leaf-dark"
                  >
                    <span aria-hidden="true">{r.emoji}</span>
                    {r.count}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {children}
      </div>
    </div>
  );
}

function CommentMenu({
  item,
  treeId,
  onJoin,
  onReply,
  onEdit,
  onReact,
}: {
  item: Item;
  treeId: string;
  onJoin: () => void;
  onReply: () => void;
  onEdit: () => void;
  onReact: (emoji: Reaction) => void;
}) {
  const token = useToken();
  const { remove } = useCommentActions(treeId);
  const report = useReport(treeId);
  const toast = useToast();
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const canEdit = item.own && Date.now() - item.createdAt < LIMITS.commentEditMs;

  // Top-layer popover: escapes the panel's scroll clipping. Placed under the button, kept on screen.
  function place() {
    const b = buttonRef.current?.getBoundingClientRect();
    const m = menuRef.current;
    if (!b || !m) return;
    const left = Math.max(8, Math.min(b.right - m.offsetWidth, window.innerWidth - m.offsetWidth - 8));
    const below = b.bottom + 4;
    const top = below + m.offsetHeight > window.innerHeight - 8 ? b.top - m.offsetHeight - 4 : below;
    m.style.left = `${left}px`;
    m.style.top = `${Math.max(8, top)}px`;
  }

  useEffect(() => {
    if (!open) return;
    const close = () => menuRef.current?.hidePopover();
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function run(action: () => void) {
    menuRef.current?.hidePopover();
    if (!token) return onJoin();
    action();
  }

  return (
    <>
      <IconButton
        ref={buttonRef}
        label={`More for comment by ${item.author.username}`}
        popoverTarget={menuId}
        aria-expanded={open}
        className="-mt-2.5 -mr-2 size-10 text-muted"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </IconButton>
      <div
        ref={menuRef}
        id={menuId}
        popover="auto"
        onToggle={(e) => {
          const isOpen = e.newState === 'open';
          setOpen(isOpen);
          if (isOpen) place();
        }}
        className="fixed m-0 w-60 rounded-2xl border border-line bg-surface p-1.5 text-sm text-ink shadow-lg"
      >
        {!item.own && (
          <div role="group" aria-label="React" className="mb-1 flex justify-between border-b border-line px-0.5 pb-1.5">
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React ${emoji}`}
                aria-pressed={item.mine === emoji}
                onClick={() => run(() => onReact(emoji))}
                className="grid size-10 place-items-center rounded-xl text-xl transition-transform duration-150 hover:scale-110 hover:bg-ground aria-pressed:bg-leaf-soft"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
        <MenuItem icon={<Reply />} onClick={() => run(onReply)}>
          Reply
        </MenuItem>
        {canEdit && (
          <MenuItem icon={<Pencil />} onClick={() => run(onEdit)}>
            Edit
          </MenuItem>
        )}
        {item.own && (
          <MenuItem
            icon={<Trash2 />}
            danger
            onClick={() =>
              run(() => {
                if (!window.confirm('Delete this comment? This can’t be undone.')) return;
                remove.mutateAsync(item.id).then(
                  () => toast('Comment deleted.'),
                  (err) => toast(humanizeError(err)),
                );
              })
            }
          >
            Delete
          </MenuItem>
        )}
        {!item.own && (
          <MenuItem
            icon={<Flag />}
            onClick={() =>
              run(() =>
                report.mutateAsync(item.id).then(
                  () => toast('Thanks. We’ll take a look.'),
                  (err) => toast(humanizeError(err)),
                ),
              )
            }
          >
            Report
          </MenuItem>
        )}
      </div>
    </>
  );
}

function MenuItem({
  icon,
  danger,
  onClick,
  children,
}: {
  icon: ReactNode;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold hover:bg-ground [&>svg]:size-4 ${danger ? 'text-danger' : ''}`}
    >
      {icon}
      {children}
    </button>
  );
}

function EditForm({ item, treeId, onDone }: { item: Item; treeId: string; onDone: () => void }) {
  const { edit } = useCommentActions(treeId);
  const [body, setBody] = useState(item.body);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  async function save(e: FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return setError('Write something first.');
    if (text === item.body) return onDone();
    try {
      await edit.mutateAsync({ id: item.id, body: text });
      onDone();
    } catch (err) {
      setError(humanizeError(err));
    }
  }

  return (
    <form onSubmit={save} className="mt-1 flex flex-col gap-1.5" noValidate>
      <input
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => e.key === 'Escape' && onDone()}
        maxLength={LIMITS.commentMax}
        aria-label="Edit comment"
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        // biome-ignore lint/a11y/noAutofocus: the person just chose Edit; focus goes to the text they're editing
        autoFocus
        className="h-11 rounded-xl border border-field bg-surface px-3 text-base"
      />
      {error && (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={edit.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}
