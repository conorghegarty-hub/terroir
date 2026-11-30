"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { GeoResponse } from "@/lib/api-types";
import type { ReviewRequest } from "@/server/store/types";
import type { Producer, ProducerFields } from "@/server/catalog";

const tabs = {
  producers: "Producers", review: "Review queue", daily: "Daily challenges",
  rarity: "Rarity audit", coverage: "Coverage", flags: "Suspicious sessions",
} as const;
type Tab = keyof typeof tabs;
const input = "w-full rounded-[2px] border border-gold/60 bg-ivory px-3 py-2 text-charcoal";
const button = "rounded-[2px] border border-burgundy px-4 py-2 text-sm text-burgundy hover:bg-burgundy hover:text-ivory disabled:opacity-50";
const panel = "rounded-[2px] border border-gold/50 p-4 sm:p-6";
type Status = { enabled: boolean; authenticated: boolean };
interface Data {
  producers?: Producer[];
  total?: number;
  pending?: Producer[];
  duplicateCount?: number;
  requests?: (ReviewRequest & { submission?: { answer: string; questionId: string } })[];
  days?: { date: string; number: number; questions: string[]; frozen: boolean }[];
  choices?: { id: string; appellationName: string; difficulty: number }[];
  rows?: { id: string; name: string; kind?: string; count?: number; threshold?: number; basis?: string;
    sampleSize?: number; top?: { name: string; share: number }[] }[];
  flags?: { sessionId: string; reason: string; count: number; status: string; challengeDate?: string }[];
}
const types = { domaine: "Domaine", chateau: "Château", maison: "Maison", cooperative: "Cooperative", grower: "Grower", estate: "Estate" };

async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(path, { method, cache: "no-store",
    ...(data === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(data) }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Request failed");
  return result as T;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1 text-sm"><span>{label}</span>{children}</label>;
}

function RelationshipForm({ producer, appellationId, save }: {
  producer?: Producer; appellationId?: string;
  save: (fields: Record<string, unknown>) => void;
}) {
  const [picked, setPicked] = useState(appellationId ?? producer?.relationships[0]?.appellationId ?? "");
  const relationship = producer?.relationships.find(item => item.appellationId === picked);
  return <form className={panel + " grid gap-3 sm:grid-cols-2"} onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save({ action: "relationship", producerId: producer?.id ?? fields.get("producerId"),
      appellationId: picked, status: fields.get("status"),
      sourceUrls: String(fields.get("sourceUrls")).split(/\s+/).filter(Boolean) });
  }}>
    <h3 className="font-display text-xl sm:col-span-2">Appellation relationship</h3>
    {!producer && <Field label="Producer ID"><input className={input} name="producerId" required /></Field>}
    <Field label="Appellation ID"><input className={input} required value={picked} onChange={event => setPicked(event.target.value)} /></Field>
    <Field label="Status"><select key={picked} className={input} name="status" defaultValue={relationship?.status ?? "editorial"}>
      <option>editorial</option><option>verified</option><option>disputed</option>
    </select></Field>
    <Field label="Source URLs, one per line"><textarea key={picked} className={input} name="sourceUrls"
      defaultValue={relationship?.sourceUrls.join("\n")} /></Field>
    <div><button className={button}>Save relationship</button></div>
  </form>;
}

function ProducerForm({ producer, geo, save, cancel, fromReview = false }: {
  producer?: Producer; geo?: GeoResponse; fromReview?: boolean; save: (value: ProducerFields) => void; cancel: () => void;
}) {
  const [status, setStatus] = useState<ProducerFields["verification"]["status"]>(producer?.verification.status ?? "editorial");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const get = (key: string) => String(data.get(key) ?? "").trim();
    const split = (key: string, delimiter: string) => get(key).split(delimiter).map(value => value.trim()).filter(Boolean);
    save({ name: get("name"), commune: get("commune"), type: get("type") as ProducerFields["type"],
      pending: data.has("pending"), officialWebsite: get("website") || null,
      aliases: split("aliases", ";"), appellations: split("appellations", ","),
      regionsOther: split("regions", ",") as ProducerFields["regionsOther"],
      estimatedTier: Number(get("tier")) as ProducerFields["estimatedTier"],
      verification: { status, sourceUrl: get("source") || null, verifiedAt: get("date") || null, note: get("note") } });
  }
  return <form onSubmit={submit} className={panel + " grid gap-4 sm:grid-cols-2"}>
    <h2 className="font-display text-3xl sm:col-span-2">{producer ? "Edit producer" : "Add producer"}</h2>
    <Field label="Producer name"><input className={input} name="name" required defaultValue={producer?.name} /></Field>
    <Field label="Commune"><input className={input} name="commune" required defaultValue={producer?.commune} /></Field>
    <Field label="Type"><select className={input} name="type" defaultValue={producer?.type}>
      {Object.entries(types).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></Field>
    <Field label="Estimated tier"><select className={input} name="tier" defaultValue={producer?.estimatedTier ?? 3}>
      {[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}
    </select></Field>
    <Field label="Aliases, separated by semicolons"><input className={input} name="aliases" defaultValue={producer?.aliases.join("; ")} /></Field>
    <Field label="Appellation IDs, separated by commas"><input className={input} name="appellations" defaultValue={producer?.appellations.join(", ")} /></Field>
    <Field label="Other region IDs, separated by commas"><input className={input} name="regions" defaultValue={producer?.regionsOther.join(", ")} /></Field>
    <Field label="Official website"><input className={input} name="website" type="url" defaultValue={producer?.officialWebsite ?? ""} /></Field>
    <Field label="Pending verification"><input name="pending" type="checkbox" defaultChecked={producer?.pending} /></Field>
    {!fromReview && <Field label="Verification status"><select className={input} value={status} onChange={e => setStatus(e.target.value as typeof status)}>
      {["editorial", "verified", "disputed"].map(value => <option key={value}>{value}</option>)}
    </select></Field>}
    {!fromReview && <Field label="Source URL"><input className={input} name="source" type="url" required={status === "verified"} defaultValue={producer?.verification.sourceUrl ?? ""} /></Field>}
    {!fromReview && <Field label="Verification date"><input className={input} name="date" type="date" required={status === "verified"} defaultValue={producer?.verification.verifiedAt?.slice(0, 10) ?? ""} /></Field>}
    <Field label="Verification note"><textarea className={input} name="note" defaultValue={producer?.verification.note} /></Field>
    <details className="text-sm sm:col-span-2"><summary>Appellation and region IDs</summary>
      <p className="mt-2">Appellations · {geo?.appellations.map(item => item.id).join(", ")}</p>
      <p className="mt-2">Regions · {geo?.regions.map(item => item.id).join(", ")}</p>
    </details>
    <div className="flex gap-3 sm:col-span-2"><button className={button}>Save producer</button>
      <button className={button} type="button" onClick={cancel}>Cancel</button></div>
  </form>;
}

export default function AdminPage() {
  const [status, setStatus] = useState<Status>();
  const [tab, setTab] = useState<Tab>("producers");
  const [data, setData] = useState<Data>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<Producer | "new" | null>(null);
  const [reviewAdd, setReviewAdd] = useState<string | null>(null);
  const [geo, setGeo] = useState<GeoResponse>();
  const [busy, setBusy] = useState(false);
  const showError = useCallback((value: unknown) => setError(value instanceof Error ? value.message : "Request failed"), []);
  const refresh = useCallback(async () => {
    setData(await api<Data>(`/api/admin/${tab}?q=${encodeURIComponent(query)}`));
  }, [tab, query]);
  useEffect(() => {
    api<Status>("/api/admin/session").then(setStatus).catch(showError);
    api<GeoResponse>("/api/geo").then(setGeo).catch(showError);
  }, [showError]);
  useEffect(() => {
    if (!status?.authenticated) return;
    let valid = true;
    api<Data>(`/api/admin/${tab}?q=${encodeURIComponent(query)}`).then(value => {
      if (valid) setData(value);
    }).catch(value => { if (valid) showError(value); });
    return () => { valid = false; };
  }, [tab, query, status?.authenticated, showError]);

  async function sessionAction(method: "POST" | "DELETE", payload?: unknown) {
    setError("");
    try { setStatus(await api<Status>("/api/admin/session", method, payload)); } catch (value) { showError(value); }
  }

  async function change(payload: unknown, done?: () => void) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/admin/${tab}`, "POST", payload);
      done?.();
      setNotice("Saved.");
      await refresh();
    } catch (value) { showError(value); } finally { setBusy(false); }
  }

  return <main className="mx-auto max-w-6xl space-y-6 bg-ivory px-5 py-10 text-burgundy sm:px-8">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gold/60 pb-4">
      <h1 className="font-display text-5xl sm:text-6xl">Administration</h1>
      {status?.authenticated && <button className={button} onClick={() => void sessionAction("DELETE")}>Sign out</button>}
    </header>
    {error && <p role="alert" className="border-l-2 border-burgundy pl-3">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!status && !error && <p>Loading admin access…</p>}
    {status && !status.enabled && <p>Administration is disabled. Set ADMIN_PASSWORD to enable it.</p>}
    {status?.enabled && !status.authenticated && <form className={panel + " max-w-sm space-y-4"} onSubmit={event => {
      event.preventDefault();
      void sessionAction("POST", { password: new FormData(event.currentTarget).get("password") });
    }}>
      <Field label="Admin password"><input className={input} name="password" type="password" autoComplete="current-password" required /></Field>
      <button className={button}>Sign in</button>
    </form>}
    {status?.authenticated && <>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
        {(Object.keys(tabs) as Tab[]).map(key => <button key={key} className={button}
          aria-pressed={tab === key} onClick={() => { setTab(key); setData({}); setError(""); setNotice(""); }}>{tabs[key]}</button>)}
      </nav>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        {tab === "producers" && <>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Search producers"><input className={input} value={query} onChange={e => setQuery(e.target.value)} /></Field>
            <button className={button} onClick={() => setEditor("new")}>Add producer</button>
            {data.total !== undefined && <span className="text-sm">{data.total} results · up to 100 shown</span>}
          </div>
          {editor && <ProducerForm key={editor === "new" ? editor : editor.id} producer={editor === "new" ? undefined : editor}
            geo={geo} cancel={() => setEditor(null)} save={producer => void change({
              action: editor === "new" ? "add" : "edit", id: editor === "new" ? undefined : editor.id, producer,
            }, () => setEditor(null))} />}
          {editor && editor !== "new" && <RelationshipForm key={editor.id} producer={editor}
            save={fields => void change({ ...fields, id: editor.id }, () => setEditor(null))} />}
          <section className={panel}>
            <h2 className="font-display text-2xl">Pending verification</h2>
            {data.pending?.length === 0 && <p>No pending producers.</p>}
            {data.pending?.map(producer => <div key={producer.id} className="flex items-center justify-between gap-3 py-2">
              <p>{producer.name} ? {producer.commune} ? <code>{producer.id}</code></p>
              <button className={button} onClick={() => setEditor(producer)}>Edit</button>
            </div>)}
          </section>
          <ul className="divide-y divide-gold/40 border-y border-gold/50">
            {data.producers?.map(producer => <li key={producer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-display text-2xl">{producer.name}</p>
                <p className="text-sm">{producer.commune} · {producer.verification.status} · <code>{producer.id}</code></p></div>
              <div className="flex flex-wrap gap-2">
                <button className={button} onClick={() => setEditor(producer)}>Edit</button>
                <button className={button} onClick={() => {
                  if (confirm(`Delete ${producer.name} from the catalog?`)) void change({ action: "delete", id: producer.id });
                }}>Delete</button>
              </div>
            </li>)}
          </ul>
          <form className={panel + " grid gap-3 sm:grid-cols-2"} onSubmit={event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            if (confirm("Merge these entries and rewrite their submission history?")) void change({
              action: "merge", id: fields.get("id"), into: fields.get("into"),
            });
          }}>
            <h2 className="font-display text-3xl sm:col-span-2">Merge duplicates</h2>
            <Field label="Duplicate producer ID"><input name="id" className={input} required /></Field>
            <Field label="Producer ID to keep"><input name="into" className={input} required /></Field>
            <div><button className={button}>Merge producers</button></div>
          </form>
        </>}
        {tab === "review" && <>
          {data.requests?.length === 0 && <p>No review requests.</p>}
          {data.requests?.map(item => <section className={panel + " space-y-3"} key={item.id}>
            <h2 className="font-display text-2xl">{item.answer ?? item.submission?.answer ?? "Submission"}</h2>
            <p>{item.submission?.questionId} · {item.status}</p>
            {item.note && <p>{item.note}</p>}
            {item.status === "pending" && <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
              event.preventDefault();
              void change({ id: item.id, action: "accept", producerId: new FormData(event.currentTarget).get("producerId") });
            }}>
              <Field label="Existing producer ID"><input className={input} name="producerId" required /></Field>
              <button className={button}>Approve as alias</button>
              <button className={button} type="button" onClick={() => setReviewAdd(item.id)}>Create producer</button>
              <button className={button} type="button" onClick={() => void change({ id: item.id, action: "reject" })}>Reject</button>
            </form>}
            {item.status === "pending" && <RelationshipForm
              appellationId={(item.questionId ?? item.submission?.questionId)?.match(/^app:(.+)$/)?.[1]}
              save={fields => void change({ ...fields, id: item.id })} />}
            {reviewAdd === item.id && item.status === "pending" && <ProducerForm geo={geo} fromReview
              cancel={() => setReviewAdd(null)} save={producer => void change({ id: item.id, action: "accept", producer }, () => setReviewAdd(null))} />}
          </section>)}
        </>}
        {tab === "daily" && data.days?.map(day => <form key={day.date + day.questions.join(",")} className={panel + " grid gap-3 sm:grid-cols-2"}
          onSubmit={event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void change({ date: day.date, questions: form.getAll("question") });
          }}>
          <h2 className="font-display text-3xl sm:col-span-2">No. {day.number} · {day.date}{day.frozen && " · Frozen"}</h2>
          {day.questions.map((question, index) => <Field key={index} label={`Round ${index + 1}`}>
            <select className={input} name="question" defaultValue={question} disabled={day.frozen}>
              {data.choices?.map(choice => <option key={choice.id} value={choice.id}>{choice.appellationName} · {choice.difficulty}</option>)}
              {!data.choices?.some(choice => choice.id === question) && <option value={question}>{question}</option>}
            </select></Field>)}
          {!day.frozen && <div className="self-end"><button className={button}>Save override</button></div>}
        </form>)}
        {tab === "coverage" && <p>Duplicate entries ? {data.duplicateCount ?? 0}</p>}
        {(tab === "rarity" || tab === "coverage") && <ul className="divide-y divide-gold/40 border-y border-gold/50">
          {data.rows?.slice().sort((a, b) => tab === "coverage"
            ? Number((b.count ?? 0) < (b.threshold ?? 0)) - Number((a.count ?? 0) < (a.threshold ?? 0)) : 0)
            .map(row => <li key={row.id} className="py-3">
              <span className="font-display text-2xl">{row.name}</span>
              {tab === "coverage" ? <p>{row.kind} · {row.count} producers · {row.threshold} required
                {(row.count ?? 0) < (row.threshold ?? 0) && " · Below threshold"}</p>
                : <p>{row.basis} · {row.sampleSize} samples{row.top?.map(item => ` · ${item.name} ${(item.share * 100).toFixed(1)}%`)}</p>}
            </li>)}
        </ul>}
        {tab === "flags" && <>
          {data.flags?.length === 0 && <p>No flagged sessions.</p>}
          {data.flags?.map(flag => <section key={flag.sessionId + flag.reason} className={panel + " space-y-3"}>
            <h2 className="font-display text-2xl">{flag.reason.replaceAll("_", " ")}</h2>
            <p className="break-all text-sm">{flag.sessionId} · {flag.challengeDate ?? "Other mode"} · {flag.count} · {flag.status}</p>
            <div className="flex gap-2">{(["cleared", "confirmed"] as const).map(status => <button key={status}
              disabled={flag.status === status} className={button}
              onClick={() => void change({ ...flag, status })}>{status === "cleared" ? "Clear" : "Confirm"}</button>)}</div>
          </section>)}
        </>}
      </fieldset>
    </>}
  </main>;
}

