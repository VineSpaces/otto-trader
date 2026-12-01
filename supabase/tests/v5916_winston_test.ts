// v5.9.16 (1 Dec 2026): Winston reads the day's economic calendar ONCE and the blackout check uses the saved copy.
// Run: deno test -A --no-check supabase/tests/v5916_winston_test.ts
const WS: Record<string, any> = {};
const MD: string[] = [];
let CAL: any = { result: [{ title: "CPI m/m", date: "2026-12-01T13:30:00Z", importance: 1 }] };
let MD_FAIL = false;
(globalThis as any).__WINSTON_TEST__ = {
  db: async (path: string, init: any = {}) => {
    if (path.startsWith("winston_settings?key=eq.")) { const k = path.slice(24).split("&")[0]; return k in WS ? [{ value: WS[k] }] : []; }
    if (path.startsWith("winston_settings?on_conflict=key")) { const b = JSON.parse(init.body); WS[b.key] = b.value; return []; }
    return [];
  },
  md: async (_s: string, tool: string) => { MD.push(tool); if (MD_FAIL) throw new Error("TradingView budget: 35 of today's 50 calls are used"); return CAL; },
  ai: () => { throw new Error("no AI in this test"); },
  now: () => Date.parse("2026-12-01T15:00:00Z"),
};
(globalThis as any).fetch = (u: any) => Promise.reject(new Error("network disabled in tests: " + String(u).slice(0, 80)));
(Deno as any).serve = () => ({ finished: Promise.resolve() });
const X: any = await import("../winston.ts");
const assert = (c: unknown, m: string) => { if (!c) throw new Error("ASSERT: " + m); };
const reset = () => { for (const k of Object.keys(WS)) delete WS[k]; MD.length = 0; MD_FAIL = false; CAL = { result: [{ title: "CPI m/m", date: "2026-12-01T13:30:00Z", importance: 1 }] }; };

Deno.test("C1: the calendar is read from TradingView once a day; later reads use the saved copy", async () => {
  reset();
  const a = await X.econCalendar("2026-12-01"); const b = await X.econCalendar("2026-12-01"); const c = await X.econCalendar("2026-12-01");
  assert(MD.length === 1, "one TradingView call for the day, got " + MD.length);
  assert(a.length === 1 && a[0].title === "CPI m/m" && JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(b) === JSON.stringify(c), "same rows");
  assert(WS.econ_cal?.day === "2026-12-01", "saved under the day");
  await X.econCalendar("2026-12-02");
  assert(MD.length === 2, "a new day reads again");
});

Deno.test("C2: a failed read returns null (unknown, not 'no events'), is not saved, and is tried again next time", async () => {
  reset(); MD_FAIL = true;
  assert((await X.econCalendar("2026-12-01")) === null, "failure = null");
  assert(!("econ_cal" in WS), "a failure must not be saved as an empty calendar");
  MD_FAIL = false;
  const r = await X.econCalendar("2026-12-01");
  assert(r && r.length === 1 && MD.length === 2, "retried and read");
});

Deno.test("C3: an empty but successful calendar is saved as empty (a real 'no events today')", async () => {
  reset(); CAL = { result: [] };
  const r = await X.econCalendar("2026-12-01");
  assert(Array.isArray(r) && r.length === 0 && Array.isArray(WS.econ_cal?.rows), "empty list saved");
  await X.econCalendar("2026-12-01");
  assert(MD.length === 1, "no second call");
});

Deno.test("C4: an answer with no calendar in it (wrong shape) is unknown: null, not saved, read again", async () => {
  reset(); CAL = { note: "something else" };
  assert((await X.econCalendar("2026-12-01")) === null, "wrong shape = null");
  assert(!("econ_cal" in WS), "a wrong-shaped answer must not be saved as an empty calendar");
  CAL = { result: [{ title: "FOMC", date: "2026-12-01T19:00:00Z" }] };
  const r = await X.econCalendar("2026-12-01");
  assert(r && r[0].title === "FOMC" && MD.length === 2, "read again next time");
});
