import type { Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from './schema';

export const makeDb = (client: Client) => drizzle(client, { schema });
export type Db = ReturnType<typeof makeDb>;
