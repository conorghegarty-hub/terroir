import { getStore } from "@/server/store";

/**
 * Deployment self-check. Reports which settings are present (never their values)
 * and whether the configured store can be read.
 */
export async function GET(request: Request) {
  void request.headers; // request-time route
  const env = process.env;
  const has = (k: string) => Boolean(env[k]?.trim());
  const config = {
    SESSION_SECRET: has("SESSION_SECRET"),
    CHALLENGE_SECRET: has("CHALLENGE_SECRET"),
    ADMIN_PASSWORD: has("ADMIN_PASSWORD"),
    DATABASE_URL: has("DATABASE_URL") || has("NEON_DATABASE_URL") || has("POSTGRES_URL"),
  };
  let store: { kind: string; ok: boolean; error?: string } = { kind: config.DATABASE_URL ? "postgres" : "file", ok: false };
  try {
    await getStore().read();
    store.ok = true;
  } catch (e) {
    const err = e as Error & { code?: string };
    // Strip anything that looks like a connection string before reporting.
    store = { ...store, error: `${err.code ?? ""} ${err.message}`.replace(/postgres(ql)?:\/\/\S+/gi, "<connection string>").trim().slice(0, 300) };
  }
  const ok = config.SESSION_SECRET && config.CHALLENGE_SECRET && config.DATABASE_URL && store.ok;
  return Response.json({ ok, config, store }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
