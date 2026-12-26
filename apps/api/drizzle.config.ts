import { defineConfig } from 'drizzle-kit';

const url = process.env.TURSO_URL ?? 'file:local.db';

// A local libsql file has no auth token; drizzle-kit's turso dialect insists on one, so use sqlite there.
export default url.startsWith('file:')
  ? defineConfig({ dialect: 'sqlite', schema: './src/db/schema.ts', out: './drizzle', dbCredentials: { url } })
  : defineConfig({
      dialect: 'turso',
      schema: './src/db/schema.ts',
      out: './drizzle',
      dbCredentials: { url, authToken: process.env.TURSO_TOKEN },
    });
