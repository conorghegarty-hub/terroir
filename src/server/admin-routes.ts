import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { loadCatalog, type ProducerFields, type Tier } from "./catalog";
import { generateDaily, parisDateKey, shiftDate } from "./challenges";
import { APPELLATIONS, REGIONS, type RegionId } from "./data/appellations";
import { resolveReview, saveCatalogOverlay } from "./editorial";
import { readEnv } from "./env";
import { takeToken } from "./game";
import { body, cookie, handleError, HttpError, ipAddress, json, sameOrigin, setCookie } from "./http";
import { normalize } from "./matcher";
import { assertDate } from "./player-routes";
import { TYPE_LABELS } from "./public-api";
import { eligibleProducers, playableQuestions, QUESTIONS } from "./questions";
import { buildSnapshot } from "./rarity";
import { getStore, type Store } from "./store";

const COOKIE = "terroir_admin";
const MAX_AGE = 8 * 3600;
const signature = (payload: string, secret: string, password: string) =>
  createHmac("sha256", secret).update(JSON.stringify(["admin", payload, password])).digest("hex");
const equal = (a: string, b: string) => timingSafeEqual(
  createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

function adminStatus(request: Request) {
  const [expiry, nonce, mac, extra] = cookie(request, COOKIE).split(".");
  const { adminPassword, sessionSecret } = readEnv();
  if (!adminPassword) return { enabled: false, authenticated: false };
  const authenticated = Boolean(!extra && nonce && mac && /^\d+$/.test(expiry)
    && Number(expiry) > Date.now() && equal(mac, signature(`${expiry}.${nonce}`, sessionSecret, adminPassword)));
  return { enabled: true, authenticated };
}

export const adminSession = (request: Request) => json(adminStatus(request));

export async function adminLogin(request: Request) {
  try {
    sameOrigin(request);
    const { adminPassword, sessionSecret } = readEnv();
    if (!adminPassword) throw new HttpError(503, "Admin access is disabled");
    if (!takeToken(`admin:${ipAddress(request) ?? "local"}`, Date.now())) throw new HttpError(429, "Too many login attempts");
    const { password } = await body(request);
    if (typeof password !== "string" || !equal(password, adminPassword)) throw new HttpError(401, "Invalid password");
    const payload = `${Date.now() + MAX_AGE * 1000}.${randomUUID()}`;
    const response = json({ enabled: true, authenticated: true });
    setCookie(response, COOKIE, `${payload}.${signature(payload, sessionSecret, adminPassword)}`, MAX_AGE, "/api/admin");
    return response;
  } catch (error) { return handleError(error); }
}

async function asAdmin(request: Request, action: (store: Store) => Promise<Response>) {
  try {
    if (request.method !== "GET") sameOrigin(request);
    const { enabled, authenticated } = adminStatus(request);
    if (!enabled) throw new HttpError(503, "Admin access is disabled");
    if (!authenticated) throw new HttpError(401, "Admin login required");
    return await action(getStore());
  } catch (error) { return handleError(error); }
}

export const adminLogout = (request: Request) => asAdmin(request, async () => {
  const response = json({ enabled: true, authenticated: false });
  setCookie(response, COOKIE, "", 0, "/api/admin");
  return response;
});

type Context = { params: Promise<{ section: string }> };

export const adminData = (request: Request, { params }: Context) => asAdmin(request, async store => {
  const { section } = await params;
  const state = await store.read();
  const catalog = loadCatalog(state);
  const now = Date.now();
  switch (section) {
    case "producers": {
      const query = normalize(new URL(request.url).searchParams.get("q") ?? "");
      const producers = catalog.filter(item => !query || [item.name, item.commune, ...item.aliases]
        .some(value => normalize(value).includes(query))).sort((a, b) => a.name.localeCompare(b.name, "fr"));
      return json({ producers: producers.slice(0, 100), total: producers.length });
    }
    case "review":
      return json({ requests: state.reviewRequests.map(item => ({ ...item,
        submission: state.submissions.find(submission => submission.id === item.submissionId) })) });
    case "daily": {
      const today = parisDateKey(now);
      return json({ days: Array.from({ length: 7 }, (_, index) => {
        const date = shiftDate(today, index);
        return { ...generateDaily(date, state), frozen: state.challenges.some(item => item.date === date) };
      }), choices: playableQuestions(catalog).map(({ id, appellationName, difficulty }) => ({ id, appellationName, difficulty })) });
    }
    case "rarity": {
      const names = new Map(catalog.map(item => [item.id, item.name]));
      return json({ rows: QUESTIONS.map(question => {
        const { basis, sampleSize, shares } = buildSnapshot(state, question.id, now);
        return { id: question.id, name: question.appellationName, basis, sampleSize,
          top: Object.entries(shares).sort((a, b) => b[1] - a[1]).slice(0, 5)
            .map(([id, share]) => ({ name: names.get(id) ?? id, share })) };
      }) });
    }
    case "coverage":
      return json({ rows: QUESTIONS.map(question => {
        const count = eligibleProducers(question, catalog).length;
        const threshold = question.difficulty <= 3 ? 12 : 6;
        return { id: question.id, name: question.appellationName, kind: question.kind, count, threshold };
      }) });
    case "flags":
      return json({ flags: state.flags.map(item => ({ ...item,
        challengeDate: state.sessions.find(session => session.id === item.sessionId)?.challengeDate })) });
    default: throw new HttpError(404, "Unknown admin section");
  }
});

function required(value: unknown, label: string, max = 250) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new HttpError(400, `Invalid ${label}`);
  return value.trim();
}

function list(value: unknown, max = 100): string[] {
  if (!Array.isArray(value) || value.length > max) throw new HttpError(400, "Invalid list");
  return [...new Set(value.map(item => required(item, "list item")))];
}

function producerFields(value: unknown): ProducerFields {
  if (!value || typeof value !== "object") throw new HttpError(400, "Missing producer details");
  const fields = value as Record<string, unknown>;
  const { type, estimatedTier, verification } = fields;
  if (typeof type !== "string" || !Object.hasOwn(TYPE_LABELS, type)
    || typeof estimatedTier !== "number" || ![1, 2, 3, 4, 5].includes(estimatedTier)
    || !verification || typeof verification !== "object") throw new HttpError(400, "Invalid producer details");
  const { status, sourceUrl, verifiedAt, note } = verification as Record<string, unknown>;
  if (status !== "editorial" && status !== "verified" && status !== "disputed") {
    throw new HttpError(400, "Invalid verification status");
  }
  const source = sourceUrl ? required(sourceUrl, "source URL", 2_000) : null;
  const date = verifiedAt ? required(verifiedAt, "verification date") : null;
  if (status === "verified" && (!source || !date)) throw new HttpError(400, "Verified entries need a source URL and verification date");
  if (source) {
    let url: URL;
    try { url = new URL(source); } catch { throw new HttpError(400, "Invalid source URL"); }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new HttpError(400, "Invalid source URL");
  }
  if (date) assertDate(date);
  const appellations = list(fields.appellations);
  const regionsOther = list(fields.regionsOther) as RegionId[];
  if ((!appellations.length && !regionsOther.length)
    || appellations.some(id => !APPELLATIONS.some(item => item.id === id))
    || regionsOther.some(id => !REGIONS.some(item => item.id === id))) throw new HttpError(400, "Invalid appellation or region ID");
  return { name: required(fields.name, "name"), commune: required(fields.commune, "commune"),
    aliases: list(fields.aliases), appellations, regionsOther, type: type as ProducerFields["type"],
    estimatedTier: estimatedTier as Tier,
    verification: { status, sourceUrl: source, verifiedAt: date, note: note ? required(note, "note", 2_000) : "" } };
}

const producerId = (name: string) => `${normalize(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "producer"}-${randomUUID()}`;

async function mutate(store: Store, section: string, input: Record<string, unknown>) {
  if (section === "producers") {
    const { action } = input;
    if (action === "add") {
      const producer = producerFields(input.producer);
      if (producer.verification.status !== "verified") throw new HttpError(400, "New producers must be verified");
      const id = producerId(producer.name);
      return saveCatalogOverlay(store, { kind: "add", id, producer });
    }
    const id = required(input.id, "producer ID");
    if (action === "edit") return saveCatalogOverlay(store, { kind: "edit", id, changes: producerFields(input.producer) });
    if (action === "merge") return saveCatalogOverlay(store, { kind: "merge", id, into: required(input.into, "target ID") });
    if (action === "delete") return saveCatalogOverlay(store, { kind: "delete", id });
  }
  if (section === "review") {
    const id = required(input.id, "review ID");
    if (input.action === "reject") return resolveReview(store, id, "reject");
    if (input.action === "accept") {
      if (input.producer) {
        const producer = producerFields(input.producer);
        if (producer.verification.status !== "verified") throw new HttpError(400, "New producers must be verified");
        const idForProducer = producerId(producer.name);
        return resolveReview(store, id, { producerId: idForProducer, addition: { kind: "add", id: idForProducer, producer } });
      }
      return resolveReview(store, id, { producerId: required(input.producerId, "producer ID") });
    }
  }
  if (section === "daily") {
    const date = required(input.date, "date", 10);
    assertDate(date);
    const questions = list(input.questions, 7);
    if (date < parisDateKey() || questions.length !== 7) throw new HttpError(400, "Choose seven distinct questions for today or a future date");
    return store.transaction(state => {
      if (state.challenges.some(item => item.date === date)) throw new HttpError(409, "This challenge is already frozen");
      const playable = new Set(playableQuestions(loadCatalog(state)).map(item => item.id));
      if (questions.some(id => !playable.has(id))) throw new HttpError(400, "All questions must be playable");
      const existing = state.dailyOverrides.find(item => item.date === date);
      if (existing) existing.questions = questions;
      else state.dailyOverrides.push({ date, questions });
    });
  }
  if (section === "flags" && (input.status === "cleared" || input.status === "confirmed")) {
    const { sessionId, reason, status } = input;
    return store.transaction(state => {
      const flag = state.flags.find(item => item.sessionId === sessionId && item.reason === reason);
      if (!flag) throw new HttpError(404, "Flag not found");
      flag.status = status;
    });
  }
  throw new HttpError(400, "Invalid admin action");
}

export const adminUpdate = (request: Request, { params }: Context) => asAdmin(request, async store => {
  const { section } = await params;
  const input = await body(request);
  try {
    await mutate(store, section, input);
  } catch (error) {
    if (error instanceof Error && /^(Unknown producer:|Invalid merge target|No pending review request|Producer is ineligible)/.test(error.message)) {
      throw new HttpError(400, error.message);
    }
    throw error;
  }
  return json({ ok: true });
});

