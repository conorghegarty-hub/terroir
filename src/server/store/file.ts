import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { emptyState, validateState, type Store, type StoreState } from "./types";

let writeQueue: Promise<void> = Promise.resolve();

export class FileStore implements Store {
  private readonly directory: string;
  private readonly file: string;

  constructor(directory = ".data") {
    this.directory = resolve(/*turbopackIgnore: true*/ process.cwd(), directory);
    this.file = join(this.directory, "store.json");
  }

  async read(): Promise<StoreState> {
    try {
      return { ...emptyState(), ...JSON.parse(await readFile(this.file, "utf8")) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyState();
      throw error;
    }
  }

  transaction<T>(update: (state: StoreState) => T): Promise<T> {
    const operation = writeQueue.then(async () => {
      const state = await this.read();
      const result = update(state);
      validateState(state);
      await mkdir(this.directory, { recursive: true });
      const temporary = `${this.file}.tmp`;
      await writeFile(temporary, JSON.stringify(state), "utf8");
      await rename(temporary, this.file);
      return result;
    });
    writeQueue = operation.then(() => undefined, () => undefined);
    return operation;
  }
}

