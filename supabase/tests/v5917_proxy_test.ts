// v5.9.17 (1 Dec 2026): ONE shared economic calendar for all of Otto (it was 9 of the first 25 TradingView calls on 1 Dec).
// Run: deno test -A --no-check supabase/tests/v5917_proxy_test.ts   (no network: db and TradingView are stubs)
const S: Record<string, any> = {};
let TV: Record<string, number> = {};
const CALLS: any[] = [];
let FAIL = false;
const ny = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const add = (date: string, n: number) => { const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const TODAY = ny();
const EVENTS = [
  { date: TODAY + "T13:30:00Z", title: "CPI m/m", importance: 1, country: "US" },
  { date: TODAY + "T15:00:00Z", title: "Wholesale Inventories", importance: 0, country: "US" },
  { date: add(TODAY, 1) + "T19:00:00Z", title: "FOMC Statement", importance: 1, country: "US" },
  { date: add(TODAY, 6) + "T13:30:00Z", title: "Retail Sales m/m", importance: 1, country: "US" },
];
(globalThis as any).__OTTO_TEST__ = {
  db: async (path: string, init: any = {}) => {
    if (path.startsWith("otto_settings?key=eq.")) { const k = decodeURIComponent(path.slice(21).split("&")[0]); return k in S ? [{ value: S[k] }] : []; }
    if (path.startsWith("otto_settings?on_conflict=key")) { const b = JSON.parse(init.body); S[b.key] = b.value; return []; }
    if (path.startsWith("rpc/otto_tv_tick")) { const b = JSON.parse(init.body); const k = b.p_tool + "|" + b.p_route; TV[k] = (TV[k] || 0) + 1; return Object.values(TV).reduce((a, x) => a + x, 0); }
    if (path.startsWith("otto_tv_calls?")) return Object.entries(TV).map(([k, n]) => ({ tool: k.split("|")[0], route: k.split("|")[1], n }));
    return [];
  },
  call: async (_s: string, tool: string, args: any) => {
    CALLS.push({ tool, args });
    if (FAIL) throw new Error("TradingView quota exceeded");
    if (tool === "mcp-tv-get-economic-calendar") return { content: [{ type: "text", text: JSON.stringify({ result: EVENTS }) }] };
    return { content: [{ type: "text", text: "{}" }] };
  },
};
Deno.env.set("SUPABASE_URL", "http://localhost"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "x");
const X: any = await import("../otto-proxy.ts");
const reset = () => { for (const k of Object.keys(S)) delete S[k]; TV = {}; CALLS.length = 0; FAIL = false; };
const assert = (c: unknown, m: string) => { if (!c) throw new Error("ASSERT: " + m); };
const cal = async (from: string, to: string, imp: number, countries: any = "US") => {
  const res = await X.__test_tvCall("tv", "mcp-tv-get-economic-calendar", { date_from: from, date_to: to + "T23:59:59Z", min_importance: imp, countries });
  return (res?.structuredContent ?? JSON.parse(res.content[0].text)).result;
};

Deno.test("E1: five parts of Otto asking for the calendar in different windows cost ONE TradingView call, and each gets exactly its own window", async () => {
  reset();
  const a = await cal(TODAY, TODAY, 1), b = await cal(TODAY, TODAY, 0), c = await cal(TODAY, add(TODAY, 7), 0), d = await cal(add(TODAY, 1), add(TODAY, 1), 2), e = await cal(TODAY, add(TODAY, 3), 1);
  assert(CALLS.length === 1, "one TradingView call, got " + CALLS.length);
  assert(CALLS[0].args.date_from === add(TODAY, -1) && CALLS[0].args.date_to === add(TODAY, 45) + "T23:59:59Z" && CALLS[0].args.min_importance === 0 && CALLS[0].args.countries === "US", "the wide read: " + JSON.stringify(CALLS[0].args));
  assert(a.length === 1 && a[0].title === "CPI m/m", "today, high only");
  assert(b.length === 2, "today, all");
  assert(c.length === 4, "a week");
  assert(d.length === 0, "importance 2 filter");
  assert(e.length === 2 && e[1].title === "FOMC Statement", "today..+3, high");
  assert(S.econ_cal_cache?.day === TODAY && S.econ_cal_cache.rows.length === 4, "kept in otto_settings for every worker");
  const used = Object.values(TV).reduce((x, y) => x + y, 0);
  assert(used === 1, "the budget counter sees one call, got " + used);
});

Deno.test("E2: the saved copy is re-read after econ_every_s (90 min by default; a setting), and on a new day", async () => {
  reset();
  await cal(TODAY, TODAY, 1);
  S.econ_cal_cache.at = new Date(Date.now() - 89 * 60e3).toISOString(); await cal(TODAY, TODAY, 1);
  assert(CALLS.length === 1, "89 minutes: still the copy");
  S.econ_cal_cache.at = new Date(Date.now() - 91 * 60e3).toISOString(); await cal(TODAY, TODAY, 1);
  assert(CALLS.length === 2, "91 minutes: read again");
  S.tv_budget = { econ_every_s: 600 }; S.econ_cal_cache.at = new Date(Date.now() - 11 * 60e3).toISOString(); await cal(TODAY, TODAY, 1);
  assert(CALLS.length === 3, "the setting is obeyed");
  S.econ_cal_cache.day = add(TODAY, -1); S.econ_cal_cache.at = new Date().toISOString(); await cal(TODAY, TODAY, 1);
  assert(CALLS.length === 4, "yesterday's copy is never today's");
  S.econ_cal_cache.at = new Date(Date.now() + 3600e3).toISOString(); await cal(TODAY, TODAY, 1);
  assert(CALLS.length === 5, "a copy stamped in the future is not trusted");
});

Deno.test("E3: anything outside the shared copy goes to TradingView exactly as asked (other country, importance below 0, beyond 45 days, no dates)", async () => {
  reset();
  await cal(TODAY, TODAY, 1, "GB"); await cal(TODAY, TODAY, -1); await cal(TODAY, add(TODAY, 60), 0); await cal(add(TODAY, -5), TODAY, 0);
  await X.__test_tvCall("tv", "mcp-tv-get-economic-calendar", {});
  assert(CALLS.length === 5 && CALLS.every((c) => c.args.date_from !== add(TODAY, -1) || c.args.countries !== "US" || c.args.min_importance !== 0), "all direct: " + JSON.stringify(CALLS.map((c) => c.args)));
  assert(CALLS[0].args.countries === "GB" && CALLS[2].args.date_to === add(TODAY, 60) + "T23:59:59Z", "original args kept");
  assert(!("econ_cal_cache" in S), "nothing saved from direct calls");
});

Deno.test("E4: a failed refresh serves today's older copy; with no copy from today the error stands (never an empty calendar)", async () => {
  reset();
  await cal(TODAY, TODAY, 1);
  S.econ_cal_cache.at = new Date(Date.now() - 3 * 3600e3).toISOString(); FAIL = true;
  const r = await cal(TODAY, TODAY, 1);
  assert(r.length === 1 && r[0].title === "CPI m/m", "stale copy from today served");
  S.econ_cal_cache.day = add(TODAY, -1);
  let err = ""; try { await cal(TODAY, TODAY, 1); } catch (e) { err = String((e as Error).message); }
  assert(/quota/i.test(err), "no copy from today: the error stands, got " + err);
  delete S.econ_cal_cache;
  err = ""; try { await cal(TODAY, TODAY, 1); } catch (e) { err = String((e as Error).message); }
  assert(/quota/i.test(err), "no copy at all: the error stands");
});

Deno.test("E5: a wrong-shaped answer is never saved as the calendar", async () => {
  reset();
  (globalThis as any).__OTTO_TEST__.call = async (_s: string, tool: string, args: any) => { CALLS.push({ tool, args }); return { content: [{ type: "text", text: JSON.stringify({ error: "x" }) }] }; };
  let err = ""; try { await cal(TODAY, TODAY, 1); } catch (e) { err = String((e as Error).message); }
  assert(/unexpected answer/.test(err) && !("econ_cal_cache" in S), "not saved: " + err);
});
