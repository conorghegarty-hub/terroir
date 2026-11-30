import "server-only";
import { randomUUID } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { isIP } from "node:net";
import { readPlayerId, signPlayerId } from "./game";
import { getStore, type Store } from "./store";

export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function cookie(request: Request, name: string): string {
  return request.headers.get("cookie")?.split(";").map(value => value.trim())
    .find(value => value.startsWith(name + "="))?.slice(name.length + 1) ?? "";
}

export function setCookie(response: Response, name: string, value: string, maxAge: number, path = "/") {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.headers.append("Set-Cookie", `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`);
}

export async function body(request: Request, optional = false): Promise<Record<string, unknown>> {
  if (optional && !request.body) return {};
  const raw = await request.text();
  if (raw.length > 32_768) throw new HttpError(413, "Request is too large");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new HttpError(400, "Invalid JSON"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new HttpError(400, "Expected a JSON object");
  return parsed as Record<string, unknown>;
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, "Invalid request origin");
}

export function ipAddress(request: Request): string | undefined {
  const value = request.headers.get("x-real-ip")?.trim()
    ?? request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return value && isIP(value) ? value : undefined;
}

export function handleError(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  console.error(error);
  return json({ error: "Unable to complete the request" }, 500);
}

export async function withPlayer(request: Request, run: (store: Store, playerId: string) => Promise<Response>) {
  let current: string | undefined;
  try {
    current = readPlayerId(cookie(request, "playerId"));
  } catch (error) {
    unstable_rethrow(error);
    // Misconfiguration (e.g. missing secrets in production): answer with JSON rather than an empty 500.
    console.error(error);
    return json({ error: "Server is not configured. See /api/health." }, 503);
  }
  const id = current ?? randomUUID();
  let response: Response;
  try {
    if (request.method !== "GET") sameOrigin(request);
    response = await run(getStore(), id);
  } catch (error) {
    unstable_rethrow(error);
    response = handleError(error);
  }
  if (!current) setCookie(response, "playerId", signPlayerId(id), 365 * 86400);
  return response;
}

export function nameFrom(value: unknown): string | null {
  if (typeof value !== "string" && value !== undefined && value !== null) throw new HttpError(400, "Invalid display name");
  const name = typeof value === "string" ? value.trim() : "";
  if (name.length > 40 || /\p{Cc}/u.test(name)) throw new HttpError(400, "Use a display name of up to 40 characters");
  return name || null;
}


export function evidenceUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 2_000) throw new HttpError(400, "Invalid URL");
  try {
    const url = new URL(value.trim());
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // Invalid URL syntax.
  }
  throw new HttpError(400, "Invalid URL");
}
