import "server-only";

let warned = false;

export function readEnv(env = process.env) {
  const missing = ["SESSION_SECRET", "CHALLENGE_SECRET"].filter(key => !env[key]?.trim());
  if (missing.length && env.NODE_ENV === "production") {
    throw new Error(`Missing required secrets: ${missing.join(", ")}`);
  }
  if (missing.length && !warned) {
    console.warn(`Using development defaults for ${missing.join(", ")}.`);
    warned = true;
  }
  return {
    sessionSecret: env.SESSION_SECRET?.trim() || "terroir-local-session",
    challengeSecret: env.CHALLENGE_SECRET?.trim() || "terroir-local-challenge",
    adminPassword: env.ADMIN_PASSWORD || undefined,
    // DATABASE_URL, or the pooled URL the Vercel–Neon integration creates (prefix "NEON").
    databaseUrl: env.DATABASE_URL?.trim() || env.NEON_DATABASE_URL?.trim() || env.POSTGRES_URL?.trim() || undefined,
  };
}

