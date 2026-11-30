import "server-only";
import { Pool, type PoolClient } from "pg";
import { emptyState, tables, validateState, type Store, type StoreState } from "./types";
import { SCHEMA_SQL } from "./schema";

const collections = Object.keys(tables) as (keyof StoreState)[];

async function readState(client: PoolClient): Promise<StoreState> {
  const state = emptyState();
  for (const key of collections) {
    const { rows } = await client.query<{ data: unknown }>(`SELECT data FROM ${tables[key]} ORDER BY position`);
    Object.assign(state, { [key]: rows.map(row => row.data) });
  }
  return state;
}

export class PostgresStore implements Store {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(connectionString);
    this.pool = new Pool({
      connectionString,
      // Hosted Postgres (Supabase) requires TLS; its pooler certificate is not in Node's default CA store.
      ssl: local ? undefined : { rejectUnauthorized: false },
      // Serverless functions run many instances: keep each instance's pool small.
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });
  }

  private schemaReady: Promise<void> | undefined;

  /** Creates the tables on first use (idempotent; serialised with an advisory lock). */
  private ensureSchema(): Promise<void> {
    this.schemaReady ??= (async () => {
      const client = await this.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(713490027)");
        await client.query(SCHEMA_SQL);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        this.schemaReady = undefined;
        throw error;
      } finally {
        client.release();
      }
    })();
    return this.schemaReady;
  }

  private async withTransaction<T>(begin: string, operation: (client: PoolClient) => Promise<T>): Promise<T> {
    await this.ensureSchema();
    const client = await this.pool.connect();
    try {
      await client.query(begin);
      const result = await operation(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  read(): Promise<StoreState> {
    return this.withTransaction("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY", readState);
  }

  transaction<T>(update: (state: StoreState) => T): Promise<T> {
    return this.withTransaction("BEGIN", async client => {
      await client.query("SELECT pg_advisory_xact_lock(713490026)");
      const state = await readState(client);
      const previous = Object.fromEntries(collections.map(key => [key, state[key].map(row => JSON.stringify(row))]));
      const result = update(state);
      validateState(state);
      for (const key of collections) {
        const table = tables[key];
        const before = previous[key];
        const after = state[key].map(row => JSON.stringify(row));
        const changed = after.flatMap((row, position) => row === before[position] ? [] : [position]);
        if (after.length < before.length || changed.length) {
          await client.query(`DELETE FROM ${table} WHERE position >= $1 OR position = ANY($2::integer[])`,
            [after.length, changed]);
        }
        if (changed.length) {
          await client.query(`INSERT INTO ${table} (position, data) SELECT * FROM unnest($1::integer[], $2::jsonb[])`,
            [changed, changed.map(position => after[position])]);
        }
      }
      return result;
    });
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}

