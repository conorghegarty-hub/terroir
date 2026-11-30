import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("database schema", () => {
  it("embedded SQL matches db/schema.sql", async () => {
    const { SCHEMA_SQL } = await import("../store/schema");
    const file = readFileSync("db/schema.sql", "utf8").replace(/^BEGIN;\s*/m, "").replace(/\s*COMMIT;\s*$/m, "\n");
    expect(SCHEMA_SQL.replace(/\r\n/g, "\n")).toBe(file.replace(/\r\n/g, "\n"));
  });

  it("falls back to the Neon integration variable", async () => {
    const { readEnv } = await import("../env");
    expect(readEnv({ NODE_ENV: "test", DATABASE_URL: "", NEON_DATABASE_URL: "postgres://neon" } as NodeJS.ProcessEnv).databaseUrl).toBe("postgres://neon");
    expect(readEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://primary", NEON_DATABASE_URL: "postgres://neon" } as NodeJS.ProcessEnv).databaseUrl).toBe("postgres://primary");
  });
});
