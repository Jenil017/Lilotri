'use client';

import {
  AVATARS,
  type Avatar as AvatarId,
  type CreateUserInput,
  emailSchema,
  LIMITS,
  type Species,
  usernameSchema,
} from '@lilotri/shared';
import { motion } from 'motion/react';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { ApiError, humanizeError } from '@/lib/api';
import { useEmailStart, useEmailVerify, useJoin } from '@/lib/queries';
import { spriteUrl } from '@/lib/sprites';
import { Avatar } from '../Avatar';
import { Button } from '../ui';

type Props = {
  /** Species picked in the plant panel, used for the growth preview. */
  species: Species;
  /** Called once the device is signed in (existing account) or the new account exists. */
  onDone: () => void;
};

type Step = { kind: 'email' } | { kind: 'code'; email: string } | { kind: 'profile'; ticket: string };

/** Email → 6-digit code → (new people only) name and avatar. No passwords, no recovery codes. */
export function JoinPanel({ species, onDone }: Props) {
  const [step, setStep] = useState<Step>({ kind: 'email' });
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  if (step.kind === 'email') {
    return (
      <EmailStep
        email={email}
        onEmail={setEmail}
        notice={notice}
        onSent={(e) => {
          setNotice(null);
          setStep({ kind: 'code', email: e });
        }}
      />
    );
  }
  if (step.kind === 'code') {
    return (
      <CodeStep
        email={step.email}
        onBack={() => setStep({ kind: 'email' })}
        onSignedIn={onDone}
        onNewAccount={(ticket) => setStep({ kind: 'profile', ticket })}
      />
    );
  }
  return (
    <ProfileStep
      ticket={step.ticket}
      species={species}
      onDone={onDone}
      onExpired={(message) => {
        setNotice(message);
        setStep({ kind: 'email' });
      }}
    />
  );
}

const inputClass =
  'h-11 rounded-xl border border-field bg-surface px-3 text-base placeholder:text-muted aria-[invalid=true]:border-danger';

function FieldError({ id, text }: { id: string; text: string | null }) {
  return text ? (
    <p id={id} role="alert" className="text-xs text-danger">
      {text}
    </p>
  ) : null;
}

function EmailStep({
  email,
  onEmail,
  notice,
  onSent,
}: {
  email: string;
  onEmail: (v: string) => void;
  notice: string | null;
  onSent: (email: string) => void;
}) {
  const start = useEmailStart();
  const [error, setError] = useState<string | null>(notice);
  const id = useId();
  const errorId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Enter a valid email address');
    try {
      await start.mutateAsync(parsed.data);
      onSent(parsed.data);
    } catch (err) {
      // A code sent moments ago is still valid: go on to the code step instead of blocking.
      if (err instanceof ApiError && err.code === 'CODE_WAIT') return onSent(parsed.data);
      setError(humanizeError(err));
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted">
        We'll email you a 6-digit code. No password needed. Your email is never shown to anyone.
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-xs font-semibold text-muted">
          Email
        </label>
        <input
          id={id}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            onEmail(e.target.value);
            setError(null);
          }}
          placeholder="you@example.com"
          maxLength={254}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={inputClass}
        />
        <FieldError id={errorId} text={error} />
      </div>
      <Button type="submit" loading={start.isPending}>
        Send code
      </Button>
    </form>
  );
}

function CodeStep({
  email,
  onBack,
  onSignedIn,
  onNewAccount,
}: {
  email: string;
  onBack: () => void;
  onSignedIn: () => void;
  onNewAccount: (ticket: string) => void;
}) {
  const verify = useEmailVerify();
  const resend = useEmailStart();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(Math.round(LIMITS.codeResendMs / 1000));
  const id = useId();
  const errorId = useId();

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function check(value: string) {
    if (!/^\d{6}$/.test(value)) return setError('Enter the 6-digit code from the email');
    try {
      const res = await verify.mutateAsync({ email, code: value });
      if (res.status === 'signed_in') onSignedIn();
      else onNewAccount(res.ticket);
    } catch (err) {
      setError(humanizeError(err));
      setCode('');
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void check(code);
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <p className="text-sm">
        We sent a code to <b className="break-all">{email}</b>. Check spam if it isn't there in a minute.
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="text-xs font-semibold text-muted">
          6-digit code
        </label>
        <input
          id={id}
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 6);
            setCode(v);
            setError(null);
            if (v.length === 6 && !verify.isPending) void check(v);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          maxLength={6}
          // biome-ignore lint/a11y/noAutofocus: the person just asked for this code; focus saves a tap
          autoFocus
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={`${inputClass} font-mono text-xl tracking-[0.4em]`}
        />
        <FieldError id={errorId} text={error} />
      </div>
      <Button type="submit" loading={verify.isPending}>
        Continue
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={onBack}
          className="min-h-11 rounded-lg px-2 font-semibold text-leaf hover:bg-leaf-soft"
        >
          Different email
        </button>
        <button
          type="button"
          disabled={wait > 0 || resend.isPending}
          onClick={() =>
            resend.mutateAsync(email).then(
              () => setWait(Math.round(LIMITS.codeResendMs / 1000)),
              (err) => setError(humanizeError(err)),
            )
          }
          className="min-h-11 rounded-lg px-2 font-semibold text-leaf hover:bg-leaf-soft disabled:text-muted disabled:hover:bg-transparent"
        >
          {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
        </button>
      </div>
    </form>
  );
}

const GENDERS: { value: NonNullable<CreateUserInput['gender']> | ''; label: string }[] = [
  { value: '', label: 'Prefer not to say' },
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];

function GrowthPreview({ species }: { species: Species }) {
  return (
    <div className="flex items-end justify-between rounded-2xl bg-leaf-soft px-4 pt-3 pb-2" aria-hidden="true">
      {[0, 1, 2, 3].map((stage) => (
        <motion.img
          key={stage}
          src={spriteUrl(species, stage)}
          alt=""
          width={48 + stage * 6}
          height={(48 + stage * 6) * 1.125}
          style={{ transformOrigin: '50% 100%' }}
          initial={{ scaleY: 0.2, opacity: 0 }}
          animate={{ scaleY: 1, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.1 + stage * 0.18, ease: [0.25, 1, 0.5, 1] }}
        />
      ))}
    </div>
  );
}

function ProfileStep({
  ticket,
  species,
  onDone,
  onExpired,
}: {
  ticket: string;
  species: Species;
  onDone: () => void;
  onExpired: (message: string) => void;
}) {
  const join = useJoin();
  const [username, setUsername] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('kite');
  const [gender, setGender] = useState<CreateUserInput['gender'] | ''>('');
  const [error, setError] = useState<string | null>(null);
  const nameId = useId();
  const genderId = useId();
  const errorId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = usernameSchema.safeParse(username);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Pick another name.');
    try {
      await join.mutateAsync({ ticket, username: parsed.data, avatar, gender: gender || undefined });
      onDone();
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'TICKET_EXPIRED' || err.code === 'EMAIL_TAKEN')) {
        return onExpired(err.message);
      }
      setError(humanizeError(err));
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <GrowthPreview species={species} />
      <p className="text-sm text-muted">
        Email verified. Your tree grows a stage every few days, faster when people water it. Pick the name people will
        see on the map. You can change it later.
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor={nameId} className="text-xs font-semibold text-muted">
          Display name
        </label>
        <input
          id={nameId}
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setError(null);
          }}
          placeholder="e.g. surti_patang"
          autoComplete="nickname"
          maxLength={20}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={inputClass}
        />
        <FieldError id={errorId} text={error} />
      </div>
      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1 text-xs font-semibold text-muted">Avatar</legend>
        <div className="grid grid-cols-5 gap-2">
          {AVATARS.map((a) => (
            <label key={a} className="relative grid cursor-pointer place-items-center">
              <input
                type="radio"
                name="avatar"
                aria-label={a}
                value={a}
                checked={avatar === a}
                onChange={() => setAvatar(a)}
                className="peer sr-only"
              />
              <span className="grid size-12 place-items-center rounded-2xl ring-2 ring-transparent transition-shadow duration-150 peer-checked:ring-leaf peer-focus-visible:outline-3 peer-focus-visible:outline-marigold">
                <Avatar id={a} size={44} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1">
        <label htmlFor={genderId} className="text-xs font-semibold text-muted">
          Gender (optional, never shown)
        </label>
        <select
          id={genderId}
          value={gender}
          onChange={(e) => setGender(e.target.value as CreateUserInput['gender'] | '')}
          className="h-11 rounded-xl border border-field bg-surface px-3 text-base"
        >
          {GENDERS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" loading={join.isPending}>
        Join Lilotri
      </Button>
    </form>
  );
}
