// v5.9.20 (9 Dec 2026): Winston paused (config.enabled false) makes NO AI call — the 8:45 routine and the 9:15 pre-open read stop early too.
// Run: deno test -A --no-check supabase/tests/v5920_winston_test.ts
const WS: Record<string, any> = {};
let NOW = Date.parse("2026-12-01T13:45:00Z"), AI = 0, MD = 0;
(globalThis as any).__WINSTON_TEST__ = {
  db: async (path: string, init: any = {}) => {
    if (path.startsWith("winston_settings?key=eq.")) { const k = path.slice(24).split("&")[0]; return k in WS ? [{ value: WS[k] }] : []; }
    if (path.startsWith("winston_settings?on_conflict=key")) { const b = JSON.parse(init.body); WS[b.key] = b.value; return []; }
    return [];
  },
  md: async () => { MD++; return {}; },
  ai: () => { AI++; throw new Error("no AI in this test"); },
  now: () => NOW,
};
(globalThis as any).fetch = (u: any) => Promise.reject(new Error("network disabled in tests: " + String(u).slice(0, 80)));
(Deno as any).serve = () => ({ finished: Promise.resolve() });
const X: any = await import("../winston.ts");
const assert = (c: unknown, m: string) => { if (!c) throw new Error("ASSERT: " + m); };

Deno.test("W1: paused — the 8:45 routine is skipped before any data or AI call", async () => {
  WS.config = { enabled: false }; NOW = Date.parse("2026-12-01T13:45:00Z"); AI = 0; MD = 0;      // Tue 8:45 AM New York
  const r = await X.routine();
  assert(r.ok === true && r.skipped === "Winston is paused", JSON.stringify(r));
  assert(AI === 0 && MD === 0, "nothing was asked for");
});

Deno.test("W2: paused — the 9:15 pre-open read is skipped the same way", async () => {
  WS.config = { enabled: false }; NOW = Date.parse("2026-12-01T14:15:00Z"); AI = 0; MD = 0;      // Tue 9:15 AM New York
  const r = await X.sentiment();
  assert(r.ok === true && r.skipped === "Winston is paused", JSON.stringify(r));
  assert(AI === 0 && MD === 0, "nothing was asked for");
});

Deno.test("W3: switched on, the same two jobs are not stopped by the pause check", async () => {
  WS.config = { enabled: true }; NOW = Date.parse("2026-12-01T13:45:00Z");
  let a: any = null; try { a = await X.routine(); } catch (e) { a = { threw: String((e as Error).message) }; }
  assert(a?.skipped !== "Winston is paused", "routine went past the pause check: " + JSON.stringify(a).slice(0, 120));
  NOW = Date.parse("2026-12-01T14:15:00Z");
  let b: any = null; try { b = await X.sentiment(); } catch (e) { b = { threw: String((e as Error).message) }; }
  assert(b?.skipped !== "Winston is paused", "sentiment went past the pause check: " + JSON.stringify(b).slice(0, 120));
});
