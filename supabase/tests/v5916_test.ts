// v5.9.16 (1 Dec 2026): TradingView budget — the true count, the soft budget, one shared alert-log read, no log read with nothing to watch.
// Run: deno test -A --no-check supabase/tests/v5916_test.ts   (no network: db and TradingView are stubs)
const S: Record<string, any> = {};               // otto_settings
let TV: Record<string, number> = {};             // otto_tv_calls: "tool|route" -> n (today)
let ACTIONS: any[] = [];                         // otto_actions rows the queries return
const CALLS: string[] = [];                      // TradingView tools actually called
let LOG_EVENTS: any[] = [];
(globalThis as any).__OTTO_TEST__ = {
  db: async (path: string, init: any = {}) => {
    if (path.startsWith("otto_settings?key=eq.")) { const k = decodeURIComponent(path.slice(21).split("&")[0]); return k in S ? [{ value: S[k] }] : []; }
    if (path.startsWith("otto_settings?on_conflict=key")) { const b = JSON.parse(init.body); S[b.key] = b.value; return []; }
    if (path.startsWith("rpc/otto_tv_tick")) { const b = JSON.parse(init.body); const k = b.p_tool + "|" + b.p_route; TV[k] = (TV[k] || 0) + 1; return Object.values(TV).reduce((a, x) => a + x, 0); }
    if (path.startsWith("otto_tv_calls?")) return Object.entries(TV).map(([k, n]) => ({ tool: k.split("|")[0], route: k.split("|")[1], n }));
    if (path.startsWith("otto_actions?")) return ACTIONS;
    if (path.startsWith("otto_alert_fires?")) return [];
    return [];
  },
  call: async (_s: string, tool: string) => { CALLS.push(tool); if (tool === "mcp-tv-get-alerts-log") return { content: [{ type: "text", text: JSON.stringify({ events: LOG_EVENTS }) }] }; return { content: [{ type: "text", text: "{}" }] }; },
};
Deno.env.set("SUPABASE_URL", "http://localhost"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "x");
const X: any = await import("../otto-proxy.ts");
const reset = () => { for (const k of Object.keys(S)) delete S[k]; TV = {}; ACTIONS = []; CALLS.length = 0; LOG_EVENTS = []; };
const assert = (c: unknown, m: string) => { if (!c) throw new Error("ASSERT: " + m); };
const used = () => Object.values(TV).reduce((a, x) => a + x, 0);
const liveAlertTrade = { id: "a1", exit: { state: "armed", alerts: { wrong: 11, tp1: null } } };

Deno.test("T1: every TradingView call is counted once in Postgres, by tool; the Desk count reads that total", async () => {
  reset();
  await X.__test_tvCall("tv", "mcp-tv-get-ohlcv", {});
  await X.__test_tvCall("tv", "mcp-tv-get-ohlcv", {});
  await X.__test_tvCall("tv", "mcp-tv-get-economic-calendar", {});
  await X.__test_tvCall("rh", "get_equity_quotes", {});                       // Robinhood is not counted
  assert(used() === 3, "3 TradingView calls should be counted, got " + used());
  const u = await X.tvUsed();
  assert(u.n === 3 && u.by["mcp-tv-get-ohlcv"] === 2 && u.by["mcp-tv-get-economic-calendar"] === 1, "tvUsed totals wrong: " + JSON.stringify(u));
});

Deno.test("T2: at the soft budget a non-essential call is refused BEFORE it reaches TradingView (not counted, not called); trade-guarding calls still go", async () => {
  reset(); S.tv_budget = { soft: 3, total: 50 };
  TV = { "mcp-tv-get-ohlcv|x": 3 };
  let err = "";
  try { await X.__test_tvCall("tv", "mcp-tv-get-symbol-data-batch", {}); } catch (e) { err = String((e as Error).message); }
  assert(/TradingView budget: 3 of today's 50/.test(err), "should refuse with the budget message, got: " + err);
  assert(!/quota exceeded|QUOTA_EXCEEDED|timed out|429|rate.?limit|slow right now|unreachable/i.test(err), "the budget message must not trip the all-day breaker");
  assert(CALLS.length === 0 && used() === 3, "a refused call must not be called or counted");
  for (const t of ["mcp-tv-create-alert", "mcp-tv-delete-alert", "mcp-tv-get-alerts-log", "mcp-tv-list-alerts", "mcp-tv-get-economic-calendar", "mcp-tv-update-alert"])
    await X.__test_tvCall("tv", t, {});
  assert(CALLS.length === 6 && used() === 9, "the six trade-guarding tools must still go out and be counted");
});

Deno.test("T3: soft budget 0 switches the budget off; the defaults are 35 of 50, log every 240 s, no idle reads; junk settings fall back", async () => {
  reset(); S.tv_budget = { soft: 0 }; TV = { "x|y": 999 };
  await X.__test_tvCall("tv", "mcp-tv-get-news", {});
  assert(CALLS.length === 1, "soft 0 = no budget");
  reset();
  const d = await X.tvBudgetCfg();
  assert(d.soft === 35 && d.total === 50 && d.log_every_s === 240 && d.idle_log === false, "defaults wrong: " + JSON.stringify(d));
  S.tv_budget = { soft: "lots", total: -4, log_every_s: 5, idle_log: "yes" };
  const j = await X.tvBudgetCfg();
  assert(j.soft === 35 && j.total === 50 && j.log_every_s === 240 && j.idle_log === false, "junk should fall back: " + JSON.stringify(j));
});

Deno.test("T4: the alert log is read at most once per log_every_s and shared (exit engine + watcher); after it expires it is read again", async () => {
  reset(); LOG_EVENTS = [{ alert_id: 5, name: "x", fire_time: "2026-12-01T15:00:00Z" }];
  const a = await X.tvAlertLog(); const b = await X.tvAlertLog(); const c = await X.tvAlertLog();
  assert(CALLS.filter((t) => t === "mcp-tv-get-alerts-log").length === 1, "three reads inside the window = one call");
  assert(a?.events?.length === 1 && JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(b) === JSON.stringify(c), "same log for every caller");
  S.alert_log_cache.at = new Date(Date.now() - 241e3).toISOString();
  await X.tvAlertLog();
  assert(CALLS.filter((t) => t === "mcp-tv-get-alerts-log").length === 2, "an expired copy is read again");
});

Deno.test("T5: the alert watcher does NOT read TradingView with no live Otto alert; it does with one; idle_log brings back the old read", async () => {
  reset(); ACTIONS = [{ id: "a0", exit: { state: "armed", alerts: { wrong: null, tp1: null } } }];
  const r1 = await X.__test_alertWatch("");
  assert(CALLS.length === 0 && /no live Otto alert/.test(r1.skipped || ""), "no live alert = no call: " + JSON.stringify(r1));
  ACTIONS = [liveAlertTrade];
  await X.__test_alertWatch("");
  assert(CALLS.length === 1 && CALLS[0] === "mcp-tv-get-alerts-log", "a live Otto alert = one log read");
  reset(); S.tv_budget = { idle_log: true }; ACTIONS = [];
  await X.__test_alertWatch("");
  assert(CALLS.length === 1, "idle_log = the old behaviour (read with nothing live)");
});

Deno.test("T6: while TradingView is paused (quota lock) the watcher makes no call", async () => {
  reset(); ACTIONS = [liveAlertTrade]; S.tv_slow_until = Date.now() + 3600e3;
  const r = await X.__test_alertWatch("");
  assert(CALLS.length === 0 && /paused/.test(r.skipped || ""), "paused = no call: " + JSON.stringify(r));
  reset();
});
