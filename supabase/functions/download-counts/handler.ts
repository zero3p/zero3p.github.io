// download-counts: public download counters, hardened against inflation.
// Pure logic (no Deno globals) so it can be unit-tested under Node.

export const SITE_ORIGIN = "https://zero3p.github.io";
const cors = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Headers": "apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};

// Limits (best-effort, per function instance; no DB table needed).
export const LIMITS = {
  sameKeyMs: 30_000,        // same visitor + same game: 1 count / 30s
  perIpWindowMs: 60_000,    // per visitor window
  perIpMax: 30,             // max counted downloads per visitor per window
  catalogTtlMs: 300_000,    // valid-game-key cache lifetime
  maxBody: 4096,
  catalogPage: 1000,        // rows per catalog page (PostgREST default max-rows)
  catalogMaxPages: 100,     // safety stop (100k games)
};

export interface Env { url: string; publishableKey: string; secretKey: string }
export interface Deps {
  fetch: typeof fetch;
  now: () => number;
  log?: (...a: unknown[]) => void; // defaults to console.error; never receives keys/secrets
}

// Same transform the site uses (ckey in ze-core.js).
export const ckey = (n: string) => String(n).replace(/[.$#\[\]\/]/g, "_");

// Client IP for rate limiting. cf-connecting-ip is set by Cloudflare (overwrites client values).
// x-forwarded-for is APPENDED to by the proxy, so its first entries are client-controlled
// (spoofable); only the LAST entry (added by the proxy) is trusted.
export function clientIp(req: Request): string {
  const cf = (req.headers.get("cf-connecting-ip") || "").trim();
  if (cf) return cf;
  const parts = (req.headers.get("x-forwarded-for") || "").split(",").map((x) => x.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "unknown";
}

export function createHandler(env: Env, deps: Deps) {
  const hdr = (): Record<string, string> =>
    env.secretKey.startsWith("sb_secret_")
      ? { apikey: env.secretKey }
      : { apikey: env.secretKey, Authorization: `Bearer ${env.secretKey}` };

  // lookup key (trimmed) -> canonical key exactly as the site computes it (ckey of the stored name)
  let catalog: { keys: Map<string, string>; at: number } | null = null;
  const inFlight = new Set<string>();
  const sameKey = new Map<string, number>();
  const perIp = new Map<string, number[]>();

  const log = deps.log || ((...a: unknown[]) => console.error(...a));
  // Log only a status code and a short body from Supabase; scrub anything that looks like a key.
  const safe = (t: string) => t.slice(0, 300).replace(/sb_(secret|publishable)_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_.-]+/g, "[redacted]");

  function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { ...cors, ...extra, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  async function validKeys(): Promise<Map<string, string>> {
    const now = deps.now();
    if (catalog && now - catalog.at < LIMITS.catalogTtlMs) return catalog.keys;
    const keys = new Map<string, string>();
    for (let page = 0; page < LIMITS.catalogMaxPages; page++) {
      const r = await deps.fetch(
        `${env.url}/rest/v1/items?select=n:data->>n,a:data->>archived&order=id.asc&limit=${LIMITS.catalogPage}&offset=${page * LIMITS.catalogPage}`,
        { headers: hdr() },
      );
      if (!r.ok) throw new Error("catalog_" + r.status);
      const rows = await r.json();
      if (!Array.isArray(rows)) throw new Error("catalog_shape");
      for (const row of rows) {
        if (row && typeof row.n === "string" && row.n && row.a !== "true") { const k = ckey(row.n.trim()); if (k) keys.set(k, ckey(row.n)); }
      }
      if (rows.length < LIMITS.catalogPage) break;
    }
    catalog = { keys, at: now };
    return keys;
  }

  // Seconds to wait before this visitor may count this game again, or 0. Does NOT record anything.
  function waitFor(ip: string, key: string): number {
    const now = deps.now();
    for (const [k, t] of sameKey) if (now - t > LIMITS.sameKeyMs) sameKey.delete(k);
    const last = sameKey.get(ip + "|" + key);
    if (last !== undefined && now - last < LIMITS.sameKeyMs) return Math.ceil((LIMITS.sameKeyMs - (now - last)) / 1000);
    const hits = (perIp.get(ip) || []).filter((t) => now - t < LIMITS.perIpWindowMs);
    perIp.set(ip, hits);
    if (hits.length >= LIMITS.perIpMax) return Math.ceil((LIMITS.perIpWindowMs - (now - hits[0])) / 1000);
    return 0;
  }

  // Called only after the count was really saved in the database.
  function record(ip: string, key: string) {
    const now = deps.now();
    const hits = (perIp.get(ip) || []).filter((t) => now - t < LIMITS.perIpWindowMs);
    hits.push(now);
    perIp.set(ip, hits);
    sameKey.set(ip + "|" + key, now);
    if (perIp.size > 5000) for (const [k, v] of perIp) if (!v.some((t) => now - t < LIMITS.perIpWindowMs)) perIp.delete(k);
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "GET" && req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (req.headers.get("origin") !== SITE_ORIGIN) return json({ error: "origin_not_allowed" }, 403);
    if (!env.publishableKey || (req.headers.get("apikey") || "") !== env.publishableKey) return json({ error: "invalid_api_key" }, 401);
    if (!env.url || !env.secretKey) return json({ error: "server_not_configured" }, 500);

    if (req.method === "GET") {
      const response = await deps.fetch(`${env.url}/rest/v1/download_counts?select=game_key,count&order=game_key.asc`, { headers: hdr() });
      if (!response.ok) { log("download_counts read failed", response.status, safe(await response.text())); return json({ error: "read_failed" }, 502); }
      const rows = await response.json();
      const counts: Record<string, number> = {};
      for (const row of rows) counts[String(row.game_key)] = Number(row.count) || 0;
      return json(counts);
    }

    let body: Record<string, unknown>;
    try {
      const raw = await req.text();
      if (raw.length > LIMITS.maxBody) return json({ error: "payload_too_large" }, 413);
      body = JSON.parse(raw);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("shape");
    } catch {
      return json({ error: "invalid_json" }, 400);
    }
    if (typeof body.key !== "string") return json({ error: "key_required" }, 400);
    const key = body.key.trim();
    if (!key || key.length > 200) return json({ error: "key_required" }, 400);

    let keys: Set<string>;
    try { keys = await validKeys(); } catch (e) { log("download-counts catalog failed:", e instanceof Error ? e.message : "error"); return json({ error: "catalog_unavailable" }, 502); }
    const canonical = keys.get(key);
    if (!canonical) return json({ error: "unknown_game" }, 404);

    const ip = clientIp(req);
    const slot = ip + "|" + canonical;
    const wait = waitFor(ip, canonical);
    // A request for the same visitor+game already being saved counts as a repeat (blocks double-clicks racing).
    if (wait > 0 || inFlight.has(slot)) {
      const w = wait || 1;
      return json({ error: "rate_limited", retry_after: w }, 429, { "Retry-After": String(w) });
    }
    inFlight.add(slot);
    let response: Response;
    try {
      response = await deps.fetch(`${env.url}/rest/v1/rpc/increment_download_count`, {
        method: "POST",
        headers: { ...hdr(), "Content-Type": "application/json" },
        body: JSON.stringify({ p_game_key: canonical }),
      });
    } catch (e) {
      inFlight.delete(slot);
      log("download count increment failed:", e instanceof Error ? e.message : "error");
      return json({ error: "increment_failed" }, 502);
    }
    inFlight.delete(slot);
    if (!response.ok) { log("download count increment failed", response.status, safe(await response.text())); return json({ error: "increment_failed" }, 502); }
    record(ip, canonical); // consume the limits only after a successful save
    return json({ ok: true, count: Number(await response.json()) || 0 });
  };
}
