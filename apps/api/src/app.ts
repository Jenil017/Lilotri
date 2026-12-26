import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { Db } from './db/client';
import { loadUser } from './lib/auth';
import { type AppEnv, AppError, type Bindings, fail } from './lib/context';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { boardRoutes } from './routes/board';
import { treesRoutes } from './routes/trees';
import { usersRoutes } from './routes/users';

/** One Hono app for both runtimes; the entry decides how the database is reached. */
export function createApp(getDb: (env: Bindings) => Db) {
  const app = new Hono<AppEnv>();

  app.use('*', secureHeaders());
  app.use(
    '*',
    cors({
      origin: (origin, c) => {
        const allowed = (c.env.WEB_ORIGINS ?? '').split(',').map((o: string) => o.trim());
        return allowed.includes(origin) ? origin : null;
      },
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowHeaders: ['Authorization', 'Content-Type'],
      maxAge: 86_400,
    }),
  );
  app.use('*', async (c, next) => {
    c.set('db', getDb(c.env));
    await next();
  });

  app.onError((err, c) => {
    if (err instanceof AppError) return fail(c, err.status, { code: err.code, message: err.message });
    console.error(err);
    return fail(c, 500, { code: 'SERVER', message: 'Something went wrong on our side. Try again.' });
  });
  app.notFound((c) => fail(c, 404, { code: 'NOT_FOUND', message: 'Not found.' }));

  const routes = app
    .get('/health', (c) => c.json({ ok: true }))
    .route('/admin', adminRoutes)
    .use(loadUser)
    .route('/', authRoutes)
    .route('/', usersRoutes)
    .route('/', treesRoutes)
    .route('/', boardRoutes);
  return routes;
}

export type AppType = ReturnType<typeof createApp>;
