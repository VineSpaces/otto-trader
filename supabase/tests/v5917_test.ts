// v5.9.17 (1 Dec 2026): the coach scorecard — Winston's last 10 trades + 3 telling skips, graded by the coach, into the brain.
// Run: deno test -A --no-check supabase/tests/v5917_test.ts
const DB: Record<string, any[]> = {};
const CALLS: string[] = [];
let NOTES_FAIL = false, IGNORE_KEY = false;
const reset = () => { for (const k of Object.keys(DB)) delete DB[k]; CALLS.length = 0; NOTES_FAIL = false; IGNORE_KEY = false; };
const qv = (qs: string, k: string) => { const m = qs.match(new RegExp("(?:^|&)" + k + "=([^&]*)")); return m ? decodeURIComponent(m[1]) : null; };
(globalThis as any).__WINSTON_TEST__ = {
  db: async (path: string, init: any = {}) => {
    const [t, qs = ""] = path.split("?"); const m = String(init.method || "GET").toUpperCase(); CALLS.push(m + " " + t);
    const rows = (DB[t] = DB[t] || []);
    if (t === "winston_coach_notes" && NOTES_FAIL && m === "GET") throw new Error("db 500");
    if (m === "POST") {
      if (t === "winston_settings") { const b = JSON.parse(init.body); const i = rows.findIndex((r) => r.key === b.key); if (i >= 0) rows[i] = b; else rows.push(b); return []; }
      const body = JSON.parse(init.body); const list = Array.isArray(body) ? body : [body];
      const out = list.map((b) => ({ id: rows.length + 1, created_at: new Date((globalThis as any).__WINSTON_TEST__.now() + rows.length * 1000).toISOString(), ...b }));
      rows.push(...out); return out;
    }
    let r = rows.slice();
    for (const [k, v] of qs.split("&").map((x) => x.split("="))) {
      if (!v || ["select", "order", "limit", "on_conflict"].includes(k)) continue;
      const [op, val] = [v.split(".")[0], decodeURIComponent(v.split(".").slice(1).join("."))];
      if (op === "eq" && !(IGNORE_KEY && k === "key")) r = r.filter((x) => String(x[k]) === val);
      if (op === "gte") r = r.filter((x) => String(x[k]) >= val);
    }
    const o = qv(qs, "order"); if (o) { const [f, d] = o.split("."); r.sort((a, b) => String(a[f]).localeCompare(String(b[f])) * (d === "desc" ? -1 : 1)); }
    const l = qv(qs, "limit"); if (l) r = r.slice(0, Number(l));
    return r;
  },
  ai: () => { throw new Error("no AI in this test"); },
  now: () => Date.parse("2026-12-02T21:20:00Z"),
};
(globalThis as any).fetch = (u: any) => Promise.reject(new Error("network disabled in tests: " + String(u).slice(0, 80)));
(Deno as any).serve = () => ({ finished: Promise.resolve() });
const X: any = await import("../winston.ts");
const assert = (c: unknown, m: string) => { if (!c) throw new Error("ASSERT: " + m); };

// The real last 10 trades (ids 69-78) and the real shadows of 18-30 Nov, as stored on 1 Dec.
const tr = (id: number, day: string, o: string, c: string, label: string, side: string, qty: number, ef: number, xf: number, eu: number, xu: number, ex: string, paper: number, trend: string, bias: any, live: any) =>
  ({ id, day, opened_at: `${day}T${o}:00-05:00`, closed_at: `${day}T${c}:00-05:00`, status: "closed", ticker: label.split(" ")[0], side, label, qty, entry_fill: ef, exit_fill: xf, entry_under: eu, exit_under: xu, exit_reason: ex, pnl_realistic: paper, plan: { v55: { trend, day_bias: bias }, live } });
const TRADES = [
  tr(78, "2026-11-25", "10:51", "11:51", "HOOD 60P 12/04", "put", 2, 2.58, 2.58, 62.14, 61.75, "breakeven", 0, "down", { dir: "short", name: "yesterday's low", level: 63.64 }, { mode: "on", refused: "1 open is the cap of 1" }),
  tr(77, "2026-11-25", "10:41", "12:10", "NVDA 137P 12/04", "put", 2, 5.95, 5.75, 142.86, 143.92, "rebalance", -40, "down", { dir: "short", name: "the coach's 147", level: 147 }, { mode: "on", filled: true, pnl: -14 }),
  tr(76, "2026-11-23", "10:41", "11:30", "AMZN 265C 12/04", "call", 2, 4.45, 4.15, 257.64, 257.24, "coach_exit", -60, "down", { dir: "long", name: "61.8% of the swing", level: 246.93 }, { mode: "on", refused: "1 open is the cap of 1" }),
  tr(75, "2026-11-23", "10:11", "10:50", "AAPL 352.5C 12/04", "call", 2, 5.6, 6.05, 348.9, 350.785, "rebalance", 90, "down", { dir: "long", name: "50% of the swing", level: 343.08 }, { mode: "on", filled: true, pnl: 45 }),
  tr(74, "2026-11-19", "10:21", "10:40", "SPY 727P 11/27", "put", 1, 6.89, 9.65, 732.19, 726.82, "target", 276, "down", null, { mode: "on", filled: true, pnl: 283 }),
  tr(73, "2026-11-18", "10:11", "10:31", "COIN 110P 11/27", "put", 2, 4.3, 4.1, 112.78, 112.22, "breakeven", -40, "down", { dir: "short", name: "yesterday's low", level: 114.11 }, { mode: "on", filled: true, pnl_live: 5 }),
  tr(72, "2026-11-16", "10:11", "10:50", "COIN 115P 11/27", "put", 2, 4.35, 4.25, 119.495, 119.19, "rebalance", -20, "down", { dir: "short", name: "last week's low", level: 125.38 }, { mode: "dry" }),
  tr(71, "2026-11-16", "10:01", "10:50", "SPY 743P 11/23", "put", 2, 6.47, 6.24, 745.84, 745.88, "rebalance", -46, "down", { dir: "short", name: "prior-month low", level: 750.36 }, { mode: "dry" }),
  tr(70, "2026-11-13", "10:11", "11:10", "CRWD 215P 11/20", "put", 2, 5.85, 5.4, 222.0281, 222.66, "rebalance", -90, "down", null, { mode: "dry" }),
  tr(69, "2026-11-13", "10:11", "11:20", "NVDA 157.5P 11/20", "put", 2, 6.75, 7.35, 160.775, 159.14, "coach_exit", 120, "down", null, { mode: "dry" }),
];
const sh = (id: number, day: string, t: string, ticker: string, side: string, rule: string, source: string, spot: number, xu: number, status: string, pnl: number) =>
  ({ id, day, created_at: `${day}T${t}:00-05:00`, ticker, side, rule, why: "why " + rule, source, spot, exit_under: xu, status, pnl_est: pnl });
const SHADOWS = [
  sh(21, "2026-11-18", "11:21", "NVDA", "put", "time", "coach:939", 151.72, 150.92, "time", 32),
  sh(22, "2026-11-18", "11:51", "SPY", "put", "time", "own", 728.48, 733.15, "loss", -186.8),
  sh(24, "2026-11-19", "10:41", "SPY", "put", "C1", "coach:984", 726.82, 718, "win", 352.8),
  sh(26, "2026-11-20", "09:41", "NVDA", "put", "PICK", "own", 139.39, 136, "win", 135.6),
  sh(27, "2026-11-20", "10:51", "META", "put", "PICK", "own", 578.22, 565, "win", 528.8),
  sh(29, "2026-11-23", "10:41", "AMZN", "call", "LIVE_CAP", "own", 257.64, 257.08, "time", -22.4),
  sh(30, "2026-11-24", "10:41", "SPY", "put", "W21", "own", 715.91, 712.4, "win", 140.4),
  sh(36, "2026-11-25", "11:21", "TSLA", "put", "time", "own", 361.9, 368.6, "loss", -268),
  sh(38, "2026-11-27", "10:11", "AMD", "put", "PICK", "own", 401.48, 415.63, "loss", -566),
  sh(39, "2026-11-27", "11:11", "DELL", "call", "T1", "coach:1131", 315.92, 312.61, "time", -132.3),
  sh(41, "2026-11-30", "11:11", "AAPL", "put", "T1", "coach:1150", 354.5, 356.17, "time", -66.9),
];
const seed = () => { reset(); DB.winston_trades = TRADES.map((t) => ({ ...t })); DB.winston_shadows = SHADOWS.map((s) => ({ ...s })); };

Deno.test("K1: each trade row shows real dollars only when a real order filled, and says plainly why a trade stayed paper", () => {
  const r = TRADES.map(X.coachTradeRow);
  const by = (id: number) => r.find((x: any) => x.id === id);
  assert(by(77).real === -14 && by(75).real === 45 && by(74).real === 283 && by(73).real === 5, "real P&L from live.pnl or live.pnl_live");
  assert(by(78).real === null && /1 open trade at a time/.test(by(78).paper_why), "refused by the cap");
  assert(by(69).real === null && /switched off/.test(by(69).paper_why), "dry mode");
  assert(by(77).why === "Short below your 147", "the coach's level is 'your' level, the number not repeated: " + by(77).why);
  assert(/^Long at 50% of the swing \(343.08\) · trend read: down$/.test(by(75).why), "a call against a down trend is flagged: " + by(75).why);
  assert(!/trend read/.test(by(77).why), "a put with a down trend is not flagged");
  assert(by(74).why === "Trend down · no day level" && by(74).exit === "Target hit", "no bias / plain exit");
  assert(/rebalance rule/.test(by(77).exit) && by(77).times === "10:41 → 12:10", "rebalance in words, New York times");
});

Deno.test("K2: the summary on the real 10 trades: real +$319 on 4, paper +$190, 3 wins / 6 losses / 1 flat, 8 puts", () => {
  const s = X.coachSummary(TRADES.map(X.coachTradeRow));
  assert(s.real_total === 319 && s.real_n === 4, "real " + s.real_total + " on " + s.real_n);
  assert(s.paper_total === 190, "paper " + s.paper_total);
  assert(s.wins === 3 && s.losses === 6 && s.flat === 1 && s.puts === 8 && s.calls === 2, "counts");
  assert(s.first_entry === "10:01" && s.last_entry === "10:51", "entry window");
  assert(s.exits.rebalance === 5 && s.exits.coach_exit === 2 && s.exits.breakeven === 2 && s.exits.target === 1, "exits");
  assert(s.paper_only_cap.length === 2 && s.best.paper === 276, "cap + best");
});

Deno.test("K3: the 3 skips are the ones about reading the market and the coach (SPY 19 Nov, SPY 24 Nov, DELL 27 Nov), never size/cash/clock limits", () => {
  const k = X.pickSkips(SHADOWS.filter((s) => s.day >= "2026-11-18"));
  assert(k.map((x: any) => x.id).join(",") === "24,30,39", "got " + k.map((x: any) => x.id).join(","));
  assert(k[0].name === "SPY put — your post" && k[1].name === "SPY put" && k[2].est === -132.3, "names / estimates");
  assert(k[0].what === "SPY went 726.82 → 718 (target).", k[0].what);
  assert(X.pickSkips([]).length === 0 && X.pickSkips(SHADOWS.filter((s) => s.rule === "PICK")).length === 0, "nothing telling = nothing shown");
});

Deno.test("K4: coach_make freezes a card with a random 48-hex key, a 14-day life, and this week's questions from the setting", async () => {
  seed();
  DB.winston_settings = [{ key: "coach_questions", value: ["Did you say Micron 712?", "  "] }];
  const r = await X.coachMake();
  assert(r.ok && r.link === "https://vinespaces.github.io/otto-trader/coach" && /^https:\/\/vinespaces\.github\.io\/otto-trader\/coach#k=[0-9a-f]{48}$/.test(r.key_link), "link " + r.link + " / " + r.key_link);
  const c = DB.winston_coach_cards[0];
  assert(c.snapshot.trades.length === 10 && c.snapshot.skips.map((s: any) => s.id).join(",") === "24,30,39", "10 trades + 3 skips (14 days back = from 18 Nov)");
  assert(c.snapshot.questions.length === 1 && c.snapshot.questions[0].key === "q:0", "blank questions dropped");
  assert(Date.parse(c.expires_at) - Date.parse("2026-12-02T21:20:00Z") === 14 * 86400000, "14 days");
  const r2 = await X.coachMake(["Other question"]);
  assert(r2.key_link !== r.key_link && DB.winston_coach_cards[1].snapshot.questions[0].text === "Other question", "new key each time; passed questions win");
});

Deno.test("K5: reading a card needs the exact key; an expired card says so; notes come back", async () => {
  seed(); const { key_link } = await X.coachMake(["Q?"]); const k = key_link.split("#k=")[1];
  assert((await X.coachRead("")).status === 404 && (await X.coachRead("abc")).status === 404 && (await X.coachRead("0".repeat(48))).status === 404, "bad keys");
  const ok = await X.coachRead(k);
  assert(ok.status === 200 && ok.body.card.trades.length === 10 && ok.body.card.summary.real_total === 319 && Array.isArray(ok.body.notes), "good key");
  DB.winston_coach_cards[0].expires_at = "2026-12-01T00:00:00Z";
  const ex = await X.coachRead(k);
  assert(ex.status === 410 && /expired/.test(ex.body.error) && !ex.body.card, "expired: no data");
});

Deno.test("K6: saving grades: only the card's own items, only the four grades, labels from the card (never the page), caps on size", async () => {
  seed(); const { key_link } = await X.coachMake(["Did you say Micron 712?"]); const k = key_link.split("#k=")[1];
  assert((await X.coachSave(k, [{ item: "t:999", grade: "good" }])).status === 400, "unknown item");
  assert((await X.coachSave(k, [{ item: "t:77", grade: "great" }])).status === 400, "bad grade");
  assert((await X.coachSave(k, [{ item: "t:77" }])).status === 400, "empty = nothing to save");
  assert((await X.coachSave(k, Array.from({ length: 41 }, () => ({ item: "x", note: "n" })))).status === 400, "too many");
  assert((await X.coachSave("f".repeat(48), [{ item: "x", note: "n" }])).status === 404, "wrong key cannot write");
  const r = await X.coachSave(k, [
    { item: "t:77", grade: "wrong", note: "Too early. Wait for the retest of 147.", label: "FAKE LABEL" },
    { item: "s:24", grade: "should_take", note: "x".repeat(1500), author: "ifoma" },
    { item: "q:0", note: "Yes, 712." },
    { item: "t:75" },
  ]);
  assert(r.status === 200 && r.body.saved === 3, "3 saved, the empty one skipped: " + JSON.stringify(r.body));
  const n = DB.winston_coach_notes;
  assert(n[0].label.startsWith("TRADE NVDA 137P 12/04") && !/FAKE/.test(n[0].label), "server label");
  assert(n[0].author === "coach" && n[1].author === "ifoma" && n[1].note.length === 1000, "author + length cap");
  assert(n[2].label === "QUESTION: Did you say Micron 712?", "question label");
  DB.winston_coach_cards[0].expires_at = "2026-12-01T00:00:00Z";
  assert((await X.coachSave(k, [{ item: "x", note: "late" }])).status === 410, "expired cannot write");
});

Deno.test("K7: the grades reach the brain FIRST, newest grade per item wins, the money limits stay Ifoma's, and a failed read never blanks the brain", async () => {
  seed(); const { key_link } = await X.coachMake(); const k = key_link.split("#k=")[1];
  DB.brain_versions = [{ version: 13, payload: [{ call: { date: "2026-11-25" }, rules: [{ id: "PB-1125-01", rule: "One trade a day." }] }] }];
  await X.coachSave(k, [{ item: "t:77", grade: "good", note: "first thought" }]);
  await X.coachSave(k, [{ item: "t:77", grade: "wrong", note: "Too early. Wait for the retest." }]);
  X.resetBrainCache();
  const b = await X.brainExcerpt();
  assert(b.startsWith(X.COACH_BRAIN_HEAD), "coach section first");
  assert(/WRONG TRADE: Too early\. Wait for the retest\./.test(b) && !/first thought/.test(b), "newest per item wins");
  assert(/Ifoma decides those/.test(X.COACH_BRAIN_HEAD) && /number of contracts/.test(X.COACH_BRAIN_HEAD), "money stays Ifoma's");
  assert(/PB-1125-01/.test(b), "the call rules still follow");
  NOTES_FAIL = true; X.resetBrainCache();
  const b2 = await X.brainExcerpt();
  assert(!b2.includes("COACH'S GRADES") && /PB-1125-01/.test(b2), "failed read: calls still there");
  NOTES_FAIL = false; DB.winston_coach_notes = []; X.resetBrainCache();
  assert(!(await X.brainExcerpt()).includes("COACH'S GRADES"), "no grades = no section");
});

Deno.test("K8: the page needs no sign-in but the key; making a card needs the cron secret or the Otto email", async () => {
  seed(); const { key_link } = await X.coachMake(); const k = key_link.split("#k=")[1];
  const base = "https://x.supabase.co/functions/v1/winston";
  const g = await X.handle(new Request(base + "?fn=coach&k=" + k));
  assert(g.status === 200 && (await g.json()).card.trades.length === 10, "GET with key");
  assert((await X.handle(new Request(base + "?fn=coach"))).status === 401, "no key and no token: needs the code");
  const p = await X.handle(new Request(base + "?fn=coach", { method: "POST", body: JSON.stringify({ k, items: [{ item: "x", note: "Size up on A+ setups." }] }) }));
  assert(p.status === 200, "POST with key");
  assert((await X.handle(new Request(base + "?fn=coach_make", { method: "POST", body: "{}" }))).status === 401, "make without cron/sign-in");
  assert((await X.handle(new Request(base + "?fn=coach_link"))).status === 401, "link without sign-in");
});

Deno.test("K9: the wall lets Winston use only his own scorecard tables", () => {
  X.dbGuard("winston_coach_cards", "POST"); X.dbGuard("winston_coach_notes?card_id=eq.1", "GET");
  let threw = false; try { X.dbGuard("otto_coach_notes", "GET"); } catch { threw = true; }
  assert(threw, "other tables stay walled");
});

Deno.test("K10: belt and braces — a malformed key never reaches the database, a card is only opened when its key matches exactly, and an unfilled real order never counts as real money", async () => {
  seed(); const { key_link } = await X.coachMake(); const k = key_link.split("#k=")[1];
  CALLS.length = 0;
  for (const bad of ["abc&key=neq.x", k.toUpperCase(), k + "0", "' or 1=1"]) assert((await X.coachRead(bad)).status === 404, "bad key " + bad);
  assert(!CALLS.some((c) => c.includes("winston_coach_cards")), "malformed keys never queried: " + CALLS.join(","));
  IGNORE_KEY = true;   // pretend the database ignored the key filter
  assert((await X.coachRead("e".repeat(48))).status === 404, "the key is checked again in code");
  IGNORE_KEY = false;
  const r = X.coachTradeRow({ ...TRADES[1], plan: { v55: {}, live: { mode: "on", pnl: 50 } } });
  assert(r.real === null, "no fill = no real dollars");
});
