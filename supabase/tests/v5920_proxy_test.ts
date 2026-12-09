// v5.9.20 (9 Dec 2026): POWER — four switches for the house's API spend (signals, watcher, chat, auto). Off = no Claude call for that part.
// Run: deno test -A --no-check supabase/tests/v5920_proxy_test.ts   (no network)
const ST: Record<string, any> = {};
const POSTS: { path: string; body: any }[] = [];
let POWER: any = null, CLAUDE = 0;
(globalThis as any).__OTTO_TEST__ = {
  db: async (path: string, init: any = {}) => {
    if (path.startsWith("otto_settings?key=eq.")) { const k = path.slice(21).split("&")[0]; return k in ST ? [{ value: ST[k] }] : []; }
    if (path.startsWith("otto_settings?on_conflict=key")) { const b = JSON.parse(init.body); ST[b.key] = b.value; return []; }
    if (init?.method === "POST" || init?.method === "PATCH") POSTS.push({ path, body: JSON.parse(init.body || "{}") });
    return [];
  },
  notify: () => {},
  power: () => POWER,
  claude: () => { CLAUDE++; throw new Error("Claude must not be reached in this test"); },
};
(globalThis as any).fetch = (u: any) => Promise.reject(new Error("network disabled in tests: " + String(u).slice(0, 80)));
(Deno as any).serve = () => ({ finished: Promise.resolve() });
Deno.env.set("SUPABASE_URL", "http://localhost"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "x");
const X: any = await import("../otto-proxy.ts");
const assert = (c: unknown, m: string) => { if (!c) throw new Error("ASSERT: " + m); };
const reset = () => { for (const k of Object.keys(ST)) delete ST[k]; POSTS.length = 0; POWER = null; CLAUDE = 0; };

Deno.test("P1: every usage tag lands in one of the four switches", () => {
  const g = X.powerGroupOfTag;
  for (const t of ["run:signals", "run:selftest", "signal_extract", "post_extract", "ears"]) assert(g(t) === "signals", t);
  for (const t of ["run:watcher", "run:scanner", "run:alert"]) assert(g(t) === "watcher", t);
  for (const t of ["run:ottotrader@vinecreativestudio.com", "run:desk", "help", "quiz_grade", "performance", "tool:autopilot_plan", "tool:prep_grade"]) assert(g(t) === "chat", t);
  for (const t of ["run:cron", "run:check", "whats_moving", "weekly_review", "report_card", "text", "tool:pick_boxes", "write", "plan", "other"]) assert(g(t) === "auto", t);
  assert(g("") === "chat" && g(undefined) === "chat", "an unknown tag counts as something a person asked for");
});

Deno.test("P2: a missing or broken setting means everything is ON; only a real false switches a part off", async () => {
  reset();
  assert(JSON.stringify(X.powerMerge(null)) === JSON.stringify({ signals: true, watcher: true, chat: true, auto: true }), "null");
  assert(JSON.stringify(X.powerMerge({ signals: "no", watcher: 0, rates: { in: 9 } })) === JSON.stringify({ signals: true, watcher: true, chat: true, auto: true }), "junk values are ignored");
  assert(X.powerMerge({ watcher: false }).watcher === false && X.powerMerge({ watcher: false }).signals === true, "false is honoured");
  assert((await X.powerOn("signals")) === true, "on by default");
  POWER = { signals: false };
  assert((await X.powerOn("signals")) === false && (await X.powerOn("watcher")) === true, "one off, the rest on");
});

Deno.test("P3: the cost per part is the log's tokens at the rates (1 Dec 2026 totals come to $10.59)", () => {
  const rows = [{ tag: "run:signals", tin: 908031, tout: 55639, cache_w: 1610074, cache_r: 3310247 }];
  const c = X.powerCost(rows);
  assert(c.signals === 10.59 && c.watcher === 0 && c.chat === 0 && c.auto === 0, JSON.stringify(c));
  const c2 = X.powerCost([{ tag: "run:watcher", tin: 1e6 }, { tag: "help", tout: 1e6 }, { tag: "text", cache_r: 1e6 }, { tag: "ears", cache_w: 1e6 }]);
  assert(c2.watcher === 3 && c2.chat === 15 && c2.auto === 0.3 && c2.signals === 3.75, JSON.stringify(c2));
  assert(X.powerCost([{ tag: "run:watcher", tin: 1e6 }], { in: 1, out: 1, cache_w: 1, cache_r: 1 }).watcher === 1, "rates can be overridden");
});

Deno.test("P4: Signals off — the self-test is skipped, a new post is saved as 'not read', and no Claude call is made", async () => {
  reset(); POWER = { signals: false };
  const r = await X.signalSelfTest();
  assert(r.ok === true && /switched off/.test(String(r.skipped)), "self-test skipped: " + JSON.stringify(r));
  await X.signalProcess(77, [{ posted_at: new Date().toISOString(), text: "AMD above 540" }], [], {});
  const p = POSTS.find((x) => x.path.startsWith("otto_signal_batches?id=eq.77"));
  assert(p && p.body.status === "nothing" && /switched off/.test(p.body.read), "the batch says why: " + JSON.stringify(p));
  await X.signalJarvis(77);
  assert(CLAUDE === 0, "no Claude call");
});

Deno.test("P5: the Watcher off — the price tick, a level read and the 9:20 scan all stop early", async () => {
  reset(); POWER = { watcher: false };
  const open = Date.parse("2026-12-02T15:00:00Z");                      // Wed 10:00 AM New York
  const t = await X.watchTick(open);
  assert(t.ok === true && /switched off/.test(String(t.skipped)), "tick: " + JSON.stringify(t));
  assert((await X.watchJarvis(5, "up")).skipped === true, "level read skipped");
  const s = await X.watchScan();
  assert(/switched off/.test(String(s.skipped)), "scan skipped");
  assert(CLAUDE === 0, "no Claude call");
  POWER = null;
  const t2 = await X.watchTick(open);
  assert(!/switched off/.test(String(t2.skipped || "")), "on again: the tick runs");
});

Deno.test("P6: the last line of defence — a run for a switched-off part throws before Claude is reached; other parts still reach it", async () => {
  reset(); POWER = { watcher: false };
  const run = (who: string) => X.runDesk({ msgs: [{ role: "user", content: "hi" }], sys: "s", tools: [], cs: [], who, send: () => {}, maxRounds: 1 });
  let err = ""; try { await run("watcher"); } catch (e) { err = String((e as Error).message); }
  assert(/The Watcher is switched off in Power/.test(err), "watcher run refused: " + err);
  assert(CLAUDE === 0, "Claude not reached for the off part");
  err = ""; try { await run("signals"); } catch (e) { err = String((e as Error).message); }
  assert(/must not be reached/.test(err) && CLAUDE === 1, "the signals run got as far as Claude (the test stub): " + err);
});

Deno.test("P7: power_set changes one switch or all four, keeps the rates, writes the Desk log, and refuses junk", async () => {
  reset(); ST.power = { rates: { in: 2 } };
  let r = await X.powerSet({ group: "signals", on: false }, "ifoma@x.com");
  assert(ST.power.signals === false && ST.power.watcher === true && ST.power.rates.in === 2, "saved: " + JSON.stringify(ST.power));
  assert(r.power.signals === false && r.changed.length === 1 && /Signals OFF/.test(r.changed[0]) && r.rates.in === 2 && r.rates.out === 15, "answer: " + JSON.stringify(r.changed));
  assert(POSTS.some((p) => /Power: ifoma@x.com switched Signals OFF/.test(JSON.stringify(p.body))), "Desk log line");
  POSTS.length = 0;
  r = await X.powerSet({ group: "signals", on: false }, "ifoma@x.com");
  assert(r.changed.length === 0 && POSTS.length === 0, "no change, no log");
  r = await X.powerSet({ all: false }, "ifoma@x.com");
  assert(["signals", "watcher", "chat", "auto"].every((g) => ST.power[g] === false) && r.changed.length === 3, "all off: " + JSON.stringify(r.changed));
  r = await X.powerSet({ all: true }, "ifoma@x.com");
  assert(["signals", "watcher", "chat", "auto"].every((g) => ST.power[g] === true) && r.changed.length === 4, "all on");
  for (const bad of [{ group: "winston", on: false }, { group: "signals", on: "no" }, {}]) {
    let threw = false; try { await X.powerSet(bad, "x"); } catch { threw = true; }
    assert(threw, "refused: " + JSON.stringify(bad));
  }
});

Deno.test("P8: exits are never behind a switch, the set route is owner-only, and Power reads no Winston table (G4)", () => {
  const src = Deno.readTextFileSync(new URL("../otto-proxy.ts", import.meta.url));
  const ex = src.split("\n").filter((l) => l.includes("await exitsTick(true)"));
  assert(ex.length === 1 && !ex[0].includes("powerOn"), "exitsTick is not gated");
  assert(/fn === "power_set"\) \{ if \(!isAdmin\) return json\(\{ ok: false, error: "admin only" \}, 403\)/.test(src), "owner only");
  const mod = src.slice(src.indexOf("v5.9.20 (Ifoma, 9 Dec 2026"), src.indexOf("export async function powerSet") + 1200);
  assert(mod.length > 2000 && !/db\([^)]*winston_/.test(mod), "no Winston table in the Power code");
  assert((src.match(/await powerGate\(tag\)/g) || []).length === 2, "both ways out to Claude pass the gate");
});

Deno.test("P9: the app version matches in both places and Settings has the Power panel wired to the two routes and Winston's own switch", () => {
  const html = Deno.readTextFileSync(new URL("../../index.html", import.meta.url)), sw = Deno.readTextFileSync(new URL("../../sw.js", import.meta.url));
  const bv = (html.match(/const BUILD="([\d.]+)";/) || [])[1];
  assert(bv && sw.includes("const VERSION = 'otto-v" + bv + "';"), "BUILD and VERSION match: " + bv);
  assert(html.includes('id="sPowerBox"') && html.includes('dkApi("power_get")') && html.includes('dkApi("power_set",{group:k,on})') && html.includes('winApi("config_set",{enabled:on})'), "panel + routes");
  assert(/if\(!on&&PW\.win===true\)\{await winApi\("config_set",\{enabled:false\}\)/.test(html) && !/winApi\("config_set",\{enabled:true\}\)/.test(html), "the master button can switch Winston off but never on");
  assert(html.includes("if(typeof pwLoad===\"function\")pwLoad();"), "Settings loads it");
});
