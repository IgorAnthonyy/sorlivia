import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index.js';

export function createDbClient(connectionString: string) {
  const queryClient = postgres(connectionString, {
    prepare: false
  });
  const db = drizzle(queryClient, { schema });

  return {
    db,
    close: async () => {
      await queryClient.end();
    }
  };
}

export type SorliviaDb = ReturnType<typeof createDbClient>['db'];
