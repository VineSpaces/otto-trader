// v5.9.18 (2 Dec 2026): otto-proxy's one new route, coach_notify — Winston asks Otto for ONE phone alert. Cron secret only, fixed kind, no Winston table.
// Run: deno test -A --no-check supabase/tests/v5918_proxy_test.ts   (no network)
const SENT: { kind: string; title: string; body: string }[] = [];
const DBCALLS: string[] = [];
(globalThis as any).__OTTO_TEST__ = {
  db: async (path: string) => { DBCALLS.push(path); return []; },
  notify: (kind: string, title: string, body: string) => { SENT.push({ kind, title, body }); },
};
let HANDLER: any = null;
(Deno as any).serve = (h: any) => { HANDLER = h; return { finished: Promise.resolve() }; };
Deno.env.set("SUPABASE_URL", "http://localhost"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "x");
Deno.env.set("OTTO_CRON_SECRET", "0123456789abcdef-secret");
const X: any = await import("../otto-proxy.ts");
const assert = (c: unknown, m: string) => { if (!c) throw new Error("ASSERT: " + m); };
const call = (init: RequestInit & { headers?: Record<string, string> } = {}) => HANDLER(new Request("https://x/functions/v1/otto-proxy?fn=coach_notify", init));
const good = { "x-otto-cron": "0123456789abcdef-secret", "content-type": "application/json" };

Deno.test("N1: coach_notify needs the cron secret (no secret, a wrong one, or a signed-in-looking header are all refused and nothing is sent)", async () => {
  SENT.length = 0;
  assert((await call({ method: "POST", body: JSON.stringify({ title: "t" }) })).status === 401, "no secret");
  assert((await call({ method: "POST", headers: { "x-otto-cron": "wrong-secret-0123456789" }, body: JSON.stringify({ title: "t" }) })).status === 401, "wrong secret");
  assert((await call({ method: "POST", headers: { authorization: "Bearer anything" }, body: JSON.stringify({ title: "t" }) })).status === 401, "bearer is not the secret");
  assert(SENT.length === 0, "nothing sent");
});

Deno.test("N2: POST only; a title is required; the kind is always 'coach'; the body is cut to 300", async () => {
  SENT.length = 0;
  assert((await call({ method: "GET", headers: good })).status === 405, "GET refused");
  assert((await call({ method: "POST", headers: good, body: JSON.stringify({ body: "no title" }) })).status === 400, "no title");
  const r = await call({ method: "POST", headers: good, body: JSON.stringify({ title: "The coach finished Winston's scorecard", body: "x".repeat(500), url: "https://evil.example/", kind: "kill" }) });
  assert(r.status === 200 && (await r.json()).ok === true, "ok");
  assert(SENT.length === 1 && SENT[0].kind === "coach" && SENT[0].body.length === 300 && /finished/.test(SENT[0].title), "one alert, fixed kind, body cut: " + JSON.stringify(SENT[0]).slice(0, 120));
});

Deno.test("N3: the coach alert is a push kind that is on by default and always sent; the route reads no Winston table (G4 wall)", () => {
  const src = Deno.readTextFileSync(new URL("../otto-proxy.ts", import.meta.url));
  assert(/coach:\s*\{[^}]*always:\s*true/.test(src) && /coach:\s*\{[^}]*on:\s*true/.test(src), "PUSH_KINDS.coach on + always");
  const route = src.slice(src.indexOf('fn0 === "coach_notify"'), src.indexOf('fn0 === "cron_charts"'));
  assert(route.length > 100 && !/winston_/.test(route) && !/db\(/.test(route), "no table access in the route");
  assert(DBCALLS.every((p) => !/winston_/.test(p)), "no Winston table was queried while routing");
});
