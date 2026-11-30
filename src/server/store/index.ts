import "server-only";
import { readEnv } from "../env";
import { FileStore } from "./file";
import { PostgresStore } from "./postgres";
import type { Store } from "./types";

export type { Store, StoreState } from "./types";
export { FileStore, PostgresStore };

let store: Store | undefined;

export function getStore(): Store {
  const { databaseUrl } = readEnv();
  return store ??= databaseUrl ? new PostgresStore(databaseUrl) : new FileStore();
}

