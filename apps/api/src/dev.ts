// Local development: same Hono app on Node, against a SQLite file (or Turso if TURSO_URL is set).
import { serve } from '@hono/node-server';
import { createClient } from '@libsql/client';
import { createApp } from './app';
import { makeDb } from './db/client';
import type { Bindings } from './lib/context';

const env: Bindings = {
  TURSO_URL: process.env.TURSO_URL ?? 'file:local.db',
  TURSO_TOKEN: process.env.TURSO_TOKEN,
  WEB_ORIGINS: process.env.WEB_ORIGINS ?? 'http://localhost:3000',
  ADMIN_SECRET: process.env.ADMIN_SECRET,
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
  TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID,
  BREVO_API_KEY: process.env.BREVO_API_KEY,
  MAIL_FROM: process.env.MAIL_FROM,
  DEV_MAIL_LOG: process.env.DEV_MAIL_LOG,
};
const db = makeDb(createClient({ url: env.TURSO_URL!, authToken: env.TURSO_TOKEN }));
const app = createApp(() => db);

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: (req) => app.fetch(req, env), port }, () => console.log(`Lilotri API on http://localhost:${port}`));
