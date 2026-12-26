import { createClient } from '@libsql/client/web';
import { createApp } from './app';
import { makeDb } from './db/client';

// One libSQL client per isolate; reused across requests.
let db: ReturnType<typeof makeDb> | undefined;

export default createApp((env) => {
  db ??= makeDb(createClient({ url: env.TURSO_URL ?? '', authToken: env.TURSO_TOKEN }));
  return db;
});
