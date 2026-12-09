// v5.9.18 (2 Dec 2026): the coach scorecard on ONE permanent link — 4-digit code, token, skip, dedupe, one push when he finishes.
// Run: deno test -A --no-check supabase/tests/v5918_test.ts
const DB: Record<string, any[]> = {};
const CALLS: string[] = [];
let NOTES_FAIL = false, IGNORE_KEY = false, PUSH_FAIL = false, STALE_CARD = false;
const PINGS: { title: string; body: string }[] = [];
const reset = () => { for (const k of Object.keys(DB)) delete DB[k]; CALLS.length = 0; NOTES_FAIL = false; IGNORE_KEY = false; PUSH_FAIL = false; STALE_CARD = false; PINGS.length = 0; };
const qv = (qs: string, k: string) => { const m = qs.match(new RegExp("(?:^|&)" + k + "=([^&]*)")); return m ? decodeURIComponent(m[1]) : null; };
(globalThis as any).__WINSTON_TEST__ = {
  db: async (path: string, init: any = {}) => {
    const [t, qs = ""] = path.split("?"); const m = String(init.method || "GET").toUpperCase(); CALLS.push(m + " " + t);
    const rows = (DB[t] = DB[t] || []);
    if (t === "winston_coach_notes" && NOTES_FAIL && m === "GET") throw new Error("db 500");
    const cond = (list: any[]) => { let r = list; for (const [k, v] of qs.split("&").map((x) => x.split("="))) {
      if (!v || ["select", "order", "limit", "on_conflict"].includes(k)) continue;
      const op = v.split(".")[0], val = decodeURIComponent(v.split(".").slice(1).join("."));
      if (op === "eq") r = r.filter((x) => String(x[k]) === val);
      if (op === "is" && val === "null") r = r.filter((x) => x[k] == null);
    } return r; };
    if (m === "PATCH") { const hit = cond(rows); const b = JSON.parse(init.body); for (const x of hit) Object.assign(x, b); return hit.map((x) => ({ ...x })); }
    if (m === "POST") {
      if (t === "winston_settings") { const b = JSON.parse(init.body); const i = rows.findIndex((r) => r.key === b.key); if (i >= 0) rows[i] = b; else rows.push(b); return []; }
      const body = JSON.parse(init.body); const list = Array.isArray(body) ? body : [body];
      const out = list.map((b) => ({ id: rows.length + 1, created_at: new Date((globalThis as any).__WINSTON_TEST__.now() + rows.length * 1000).toISOString(), ...(t === "winston_coach_cards" ? { pushed_all: false, pushed_at: null } : {}), ...b }));
      rows.push(...out); return out;
    }
    let r = rows.slice();
    r = cond(r);
    for (const [k, v] of qs.split("&").map((x) => x.split("="))) {
      if (!v || ["select", "order", "limit", "on_conflict"].includes(k)) continue;
      const [op, val] = [v.split(".")[0], decodeURIComponent(v.split(".").slice(1).join("."))];
      if (op === "eq" && !(IGNORE_KEY && k === "key")) r = r.filter((x) => String(x[k]) === val);
      if (op === "gte") r = r.filter((x) => String(x[k]) >= val);
    }
    if (STALE_CARD && t === "winston_coach_cards") r = r.map((x) => ({ ...x, pushed_all: false, pushed_at: null }));   // a second request that read the card before the first one marked it
    const o = qv(qs, "order"); if (o) { const [f, d] = o.split("."); r.sort((a, b) => String(a[f]).localeCompare(String(b[f])) * (d === "desc" ? -1 : 1)); }
    const l = qv(qs, "limit"); if (l) r = r.slice(0, Number(l));
    return r;
  },
  ai: () => { throw new Error("no AI in this test"); },
  pingOtto: async (m: { title: string; body: string; url: string }) => { if (PUSH_FAIL) throw new Error("otto down"); PINGS.push({ title: m.title, body: m.body }); return true; },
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


const BASE = "https://x.supabase.co/functions/v1/winston";
const unlock = async () => { const code = DB.winston_settings.find((r: any) => r.key === "coach_access").value.code; const r = await X.coachUnlock(code); return r.body.token as string; };
const fresh = async (qs: string[] = ["Q one?"]) => { seed(); const m = await X.coachMake(qs); await X.coachAccessGet?.(); await X.coachUnlock("0000"); return m; };
const setup = async (qs: string[] = ["Q one?"]) => { seed(); await X.coachMake(qs); await X.coachUnlock("not"); const t = await unlock(); return t; };
const allItems = (c: any, g = "good") => [
  ...c.snapshot.trades.map((x: any) => ({ item: x.key, grade: g })),
  ...c.snapshot.skips.map((x: any) => ({ item: x.key, grade: "right_skip" })),
  ...c.snapshot.questions.map((x: any) => ({ item: x.key, note: "My answer" })),
];

Deno.test("L1: the code is 4 digits, made once, kept; a right code gives a token that is stored hashed, never plain", async () => {
  seed(); await X.coachMake(["Q?"]);
  const bad = await X.coachUnlock("abcd");
  assert(bad.status === 401 && bad.body.tries_left === 4, "bad shape counts as a wrong try");
  const a = DB.winston_settings.find((r: any) => r.key === "coach_access").value;
  assert(/^\d{4}$/.test(a.code), "4-digit code " + a.code);
  const ok = await X.coachUnlock(a.code);
  assert(ok.status === 200 && /^[0-9a-f]{48}$/.test(ok.body.token), "token");
  const a2 = DB.winston_settings.find((r: any) => r.key === "coach_access").value;
  assert(a2.code === a.code && a2.n === 0 && a2.tokens.length === 1, "code unchanged, counter reset");
  assert(a2.tokens[0].h !== ok.body.token && /^[0-9a-f]{64}$/.test(a2.tokens[0].h) && !JSON.stringify(a2).includes(ok.body.token), "only the hash is stored");
});

Deno.test("L2: 5 wrong codes lock it for an hour (even the right code is refused) and push Ifoma once; after the hour it opens again", async () => {
  seed(); await X.coachMake(["Q?"]);
  await X.coachUnlock("x"); const code = DB.winston_settings.find((r: any) => r.key === "coach_access").value.code;
  const wrong = code === "1234" ? "4321" : "1234";
  for (let i = 0; i < 3; i++) assert((await X.coachUnlock(wrong)).status === 401, "wrong " + i);
  assert(PINGS.length === 0, "no push before the lock");
  const fifth = await X.coachUnlock(wrong);
  assert(fifth.status === 429 && PINGS.length === 1 && /guessing the scorecard code/.test(PINGS[0].title), "locked + one push");
  assert((await X.coachUnlock(code)).status === 429, "right code refused while locked");
  assert(PINGS.length === 1, "refusals do not push again");
  const T = (globalThis as any).__WINSTON_TEST__, real = T.now; T.now = () => real() + 3600000 + 1000;
  const ok = await X.coachUnlock(code); T.now = real;
  assert(ok.status === 200, "opens after the hour");
});

Deno.test("L3: the token door: no token / a made-up token / the old key as a token all get 'need code'; a real token reads the latest card and the weeks list", async () => {
  const t = await setup();
  for (const bad of [undefined, "", "f".repeat(48), "abc"]) { const r = await X.coachReadToken(bad); assert(r.status === 401 && r.body.need_code === true && !r.body.card, "no card for " + bad); }
  const key = DB.winston_coach_cards[0].key;
  assert((await X.coachReadToken(key)).status === 401, "a card key is not a token");
  assert((await X.coachSaveToken("f".repeat(48), null, [{ item: "x", note: "n" }])).status === 401 && !DB.winston_coach_notes, "bad token cannot write");
  const r = await X.coachReadToken(t);
  assert(r.status === 200 && r.body.card.trades.length === 10 && r.body.weeks.length === 1 && r.body.current === r.body.latest, "good token");
  assert(r.body.next === "2026-12-09", "next scorecard is Wed 9 Dec (this card is 2 Dec, made at 4:20 PM): " + r.body.next);
  const g = await X.handle(new Request(BASE + "?fn=coach", { headers: { "x-coach-token": t } }));
  assert(g.status === 200 && (await g.json()).card.trades.length === 10, "over HTTP with the header");
  const o = await X.handle(new Request(BASE + "?fn=coach", { method: "OPTIONS" }));
  assert(/x-coach-token/.test(o.headers.get("access-control-allow-headers") || ""), "CORS allows the header");
});

Deno.test("L4: unlock over HTTP is open (no sign-in) but only ever returns a token for the right code", async () => {
  seed(); await X.coachMake(["Q?"]);
  const post = (c: string) => X.handle(new Request(BASE + "?fn=coach_unlock", { method: "POST", body: JSON.stringify({ code: c }) }));
  assert((await post("0")).status === 401, "wrong");
  const code = DB.winston_settings.find((r: any) => r.key === "coach_access").value.code;
  const j = await (await post(code)).json();
  assert(j.ok && j.token.length === 48, "right code over HTTP");
  assert(!JSON.stringify(await (await post("9999")).json()).includes(code), "a wrong answer never leaks the code");
});

Deno.test("L5: one item at a time: grading saves as he goes, 'answered' counts, and the same tap twice makes no second row", async () => {
  const t = await setup();
  const a = await X.coachSaveToken(t, null, [{ item: "t:77", grade: "wrong", note: "Too early" }]);
  assert(a.status === 200 && a.body.saved === 1 && a.body.answered === 1 && a.body.total === 14 && !a.body.done, JSON.stringify(a.body));
  const b = await X.coachSaveToken(t, null, [{ item: "t:77", grade: "wrong", note: "Too early" }]);
  assert(b.body.saved === 0 && DB.winston_coach_notes.length === 1, "unchanged re-save: no new row");
  const c = await X.coachSaveToken(t, null, [{ item: "t:77", grade: "good", note: "Changed my mind" }]);
  assert(c.body.saved === 1 && DB.winston_coach_notes.length === 2 && c.body.answered === 1, "a changed answer is a new row, still one answered");
  const w = await X.coachReadToken(t);
  assert(w.body.weeks[0].answered === 1 && w.body.weeks[0].total === 14, "weeks list shows 1 of 14");
});

Deno.test("L6: 'skip' counts as answered, never reaches Winston's brain, and never overwrites a real answer", async () => {
  const t = await setup();
  await X.coachSaveToken(t, null, [{ item: "t:76", grade: "skip" }]);
  const r = await X.coachSaveToken(t, null, [{ item: "t:75", grade: "good", note: "Fine" }]);
  assert(r.body.answered === 2, "skip + grade = 2 answered");
  const over = await X.coachSaveToken(t, null, [{ item: "t:75", grade: "skip" }]);
  assert(over.body.saved === 0 && over.body.answered === 2, "a skip does not wipe a real grade");
  const redo = await X.coachSaveToken(t, null, [{ item: "t:76", grade: "wrong" }]);
  assert(redo.body.saved === 1, "a skipped item can still be graded later");
  X.resetBrainCache(); const b = await X.brainExcerpt();
  assert(/WRONG TRADE/.test(b) && !/\bSkipped\b|=> $/m.test(b.split("\n").filter((l: string) => l.includes("AMZN")).join("")), "brain has the grade");
  const only = X.coachBrainLines([{ card_id: 1, item: "t:1", label: "L", grade: "skip", note: "", author: "coach", created_at: "2026-12-02T10:00:00Z" },
    { card_id: 1, item: "t:2", label: "L2", grade: "skip", note: "this must not reach Winston", author: "coach", created_at: "2026-12-02T10:00:01Z" }]);
  assert(only.length === 0, "a skip gives the brain nothing, even one that carries text");
});

Deno.test("L7: the push: not before he is finished; ONCE when every item is answered; never again on later edits", async () => {
  const t = await setup(); const c = DB.winston_coach_cards[0], items = allItems(c);
  const first = items.slice(0, items.length - 1);
  for (const it of first) await X.coachSaveToken(t, null, [it]);
  assert(PINGS.length === 0, "13 of 14: no push");
  const last = await X.coachSaveToken(t, null, [items[items.length - 1]]);
  assert(last.body.done === true && last.body.pushed === true && PINGS.length === 1, "all done: one push");
  assert(/finished Winston's scorecard/.test(PINGS[0].title) && /14 of 14 answered/.test(PINGS[0].body) && /agree/.test(PINGS[0].body), PINGS[0].body);
  await X.coachSaveToken(t, null, [{ item: "t:77", grade: "wrong", note: "edit after" }]);
  await X.coachSaveToken(t, null, [], true);
  assert(PINGS.length === 1, "edits and a late finish do not push again");
  assert(DB.winston_coach_cards[0].pushed_all === true, "card marked");
});

Deno.test("L8: two taps at once on the last item send ONE push (the card row is claimed first)", async () => {
  const t = await setup(); const items = allItems(DB.winston_coach_cards[0]);
  for (const it of items.slice(0, -1)) await X.coachSaveToken(t, null, [it]);
  await Promise.all([X.coachSaveToken(t, null, [items[items.length - 1]]), X.coachSaveToken(t, null, [items[items.length - 1]])]);
  assert(PINGS.length === 1, "pings " + PINGS.length);
  // the race for real: the second request read the card BEFORE the first marked it (stale copy), then finishes
  STALE_CARD = true;
  const late = await X.coachSaveToken(t, null, [items[items.length - 1]]);
  assert(late.body.done === true && late.body.pushed === false && PINGS.length === 1, "the stale second request is refused by the database, not by luck: " + JSON.stringify(late.body) + " pings " + PINGS.length);
});

Deno.test("L9: 'I'm done for now' pushes once as a partial; finishing it later pushes once more as complete; finishing with nothing answered is refused", async () => {
  const t = await setup();
  assert((await X.coachSaveToken(t, null, [], true)).body.pushed === false && PINGS.length === 0, "nothing answered: no push");
  await X.coachSaveToken(t, null, [{ item: "t:77", grade: "wrong" }, { item: "t:75", grade: "good" }]);
  const f = await X.coachSaveToken(t, null, [], true);
  assert(f.body.pushed === true && PINGS.length === 1 && /answered part/.test(PINGS[0].title) && /2 of 14/.test(PINGS[0].body), "partial push: " + JSON.stringify(PINGS));
  await X.coachSaveToken(t, null, [], true);
  assert(PINGS.length === 1, "tapping again does not push again");
  const items = allItems(DB.winston_coach_cards[0]).filter((i: any) => i.item !== "t:77" && i.item !== "t:75");
  await X.coachSaveToken(t, null, items);
  assert(PINGS.length === 2 && /finished/.test(PINGS[1].title), "completing it later pushes once more");
});

Deno.test("L10: a push that fails never fails the save, and the grades are kept", async () => {
  const t = await setup(); PUSH_FAIL = true;
  const items = allItems(DB.winston_coach_cards[0]);
  for (const it of items.slice(0, -1)) await X.coachSaveToken(t, null, [it]);
  const r = await X.coachSaveToken(t, null, [items[items.length - 1]]);
  assert(r.status === 200 && r.body.ok && r.body.done && r.body.pushed === false, JSON.stringify(r.body));
  assert(DB.winston_coach_notes.length === 14, "all 14 saved");
  assert(DB.winston_coach_cards[0].pushed_all === false && PINGS.length === 0, "the claim is given back so a later save retries");
  PUSH_FAIL = false;
  const again = await X.coachSaveToken(t, null, [{ item: "t:77", grade: "wrong", note: "retry trigger" }]);
  assert(again.body.pushed === true && PINGS.length === 1 && /finished/.test(PINGS[0].title), "the next save sends it, once");
});

Deno.test("L11: the old key link still works (read + save + finish) and shares the same rules (skip, dedupe, push)", async () => {
  seed(); const { key_link } = await X.coachMake(["Q?"]); const k = key_link.split("#k=")[1];
  const r = await X.coachRead(k);
  assert(r.status === 200 && r.body.mode === "key" && r.body.card.id && r.body.notes.length === 0, "key read");
  const s = await X.coachSave(k, [{ item: "t:77", grade: "good" }, { item: "t:76", grade: "skip" }]);
  assert(s.status === 200 && s.body.saved === 2 && s.body.answered === 2, "key save");
  assert((await X.coachSave(k, [{ item: "t:77", grade: "good" }])).body.saved === 0, "dedupe on the key door too");
  const f = await X.coachSave(k, [], true);
  assert(f.status === 200 && f.body.pushed === true && PINGS.length === 1, "key door finish pushes");
  assert((await X.coachSave(k, [])).status === 400, "empty and not finish = nothing to save");
});

Deno.test("L12: past weeks are kept for good (an old card still opens by id with the token) and a card id that does not exist is 404", async () => {
  const t = await setup();
  DB.winston_coach_cards[0].expires_at = "2026-11-01T00:00:00Z";
  assert((await X.coachReadToken(t)).status === 200, "expired by the old clock, still opens on the code door");
  const old = { ...DB.winston_coach_cards[0], id: 99, key: "a".repeat(48), created_at: "2026-11-25T21:20:00Z", snapshot: { ...DB.winston_coach_cards[0].snapshot, day: "2026-11-25" } };
  DB.winston_coach_cards.push(old);
  const r = await X.coachReadToken(t, 99);
  assert(r.status === 200 && r.body.current === 99 && r.body.latest !== 99 && r.body.weeks.length === 2, "older week by id");
  assert((await X.coachReadToken(t, 12345)).status === 404, "no such card");
  const w = await X.coachSaveToken(t, 99, [{ item: "t:77", grade: "good" }]);
  assert(w.status === 200 && DB.winston_coach_notes[0].card_id === 99, "an older card can still be graded");
});

Deno.test("L13: coachNextDate is the next Wednesday after the card, or after today if the card is old; Wed before 4:20 PM still counts as today's card", () => {
  const T = (globalThis as any).__WINSTON_TEST__, real = T.now;
  T.now = () => Date.parse("2026-12-02T22:53:00Z");   // Wed 2 Dec 5:53 PM ET
  assert(X.coachNextDate("2026-12-02") === "2026-12-09", "card of today -> next Wed");
  assert(X.coachNextDate("2026-11-25") === "2026-12-09", "an old card, now after the 4:20 card time -> next Wed");
  T.now = () => Date.parse("2026-12-02T18:00:00Z");   // Wed 2 Dec 1:00 PM ET, today's card is not made yet
  assert(X.coachNextDate("2026-11-25") === "2026-12-02", "before 4:20 PM on a Wed: next card is today");
  T.now = () => Date.parse("2026-12-05T15:00:00Z");   // Sat
  assert(X.coachNextDate("2026-12-02") === "2026-12-09", "Sat -> Wed 9 Dec");
  assert(X.coachNextDate(null) === "2026-12-09", "no card -> next Wed");
  T.now = real;
});

Deno.test("L14: coachGrades (the Otto section): link, his code, status, verdicts, weeks and one row per item with his word", async () => {
  const t = await setup();
  const none = await X.coachGrades();
  assert(none.link === "https://vinespaces.github.io/otto-trader/coach" && /^\d{4}$/.test(none.code) && none.phones === 1 && none.card.answered === 0 && none.card.total === 14, "empty week");
  await X.coachSaveToken(t, null, [
    { item: "t:77", grade: "wrong", note: "Too early" }, { item: "t:75", grade: "good" }, { item: "s:24", grade: "should_take", note: "Take it" },
    { item: "t:76", grade: "skip" }, { item: "q:0", note: "Yes" }, { item: "x", note: "Be patient" }]);
  const g = await X.coachGrades();
  assert(g.card.answered === 5 && !g.card.done && !g.card.finished, "5 of 14 (the extra is not counted)");
  assert(g.verdicts.agree === 1 && g.verdicts.disagree === 2 && g.verdicts.skipped === 1 && g.verdicts.questions === 1, JSON.stringify(g.verdicts));
  const row = (k: string) => g.rows.find((r: any) => r.key === k);
  assert(row("t:77").grade === "wrong" && row("t:77").note === "Too early" && /real/.test(row("t:77").result) && row("t:77").author === "coach", "trade row");
  assert(/skipped/.test(row("s:24").result) && row("q:0").kind === "question" && row("x").kind === "extra" && row("x").note === "Be patient", "skip / question / extra rows");
  assert(g.rows.length === 10 + 3 + 1 + 1, "10 trades + 3 skips + 1 question + the extra = " + g.rows.length);
  assert(g.weeks.length === 1 && g.next === "2026-12-09", "weeks + next");
  const http = await X.handle(new Request(BASE + "?fn=coach_grades"));
  assert(http.status === 401, "the Otto section needs the desk sign-in");
});

Deno.test("L15: the code is never in anything the coach's page gets; a card read returns no code and no hashes", async () => {
  const t = await setup(); const code = DB.winston_settings.find((r: any) => r.key === "coach_access").value.code;
  const r = JSON.stringify((await X.coachReadToken(t)).body);
  assert(!r.includes('"code"') && !/"h":/.test(r) && !r.includes("tokens"), "no secrets in the card read");
  const key = DB.winston_coach_cards[0].key;
  const k = JSON.stringify((await X.coachRead(key)).body);
  assert(!k.includes("tokens") && !k.includes("coach_access"), "none in the key read");
  void code;
});

Deno.test("L16: the wall: Winston may use only his own coach tables; coach_access lives in winston_settings (his own table)", () => {
  X.dbGuard("winston_settings?key=eq.coach_access", "GET"); X.dbGuard("winston_coach_cards?id=eq.1", "PATCH");
});

Deno.test("L17: the app BUILD and the service-worker VERSION are bumped together (5.9.18 at the time; later releases pin their own number)", () => {
  const html = Deno.readTextFileSync(new URL("../../index.html", import.meta.url)), sw = Deno.readTextFileSync(new URL("../../sw.js", import.meta.url));
  const b = /const BUILD="(\d+\.\d+\.\d+)";/.exec(html)?.[1], v = /const VERSION = 'otto-v(\d+\.\d+\.\d+)';/.exec(sw)?.[1];
  assert(!!b && b === v, "the two numbers match: " + b + " / " + v);
});

Deno.test("L18: the Otto desk has the Coach grades button, the popup route, and the scoreboard strip keeps its scroll (no scrollIntoView)", () => {
  const html = Deno.readTextFileSync(new URL("../../index.html", import.meta.url));
  assert(html.includes('data-wpop="coachgrades">Coach grades</button>') && html.includes('if(kind==="coachgrades")return winCoachGrades(arg);') && html.includes('winApi("coach_grades"'), "button + route");
  const sb = html.slice(html.indexOf("function sbDraw(keep)"), html.indexOf("async function dkScoreboard"));
  assert(/oldStrip=pg\.querySelector\("\.sb-strip"\)/.test(sb) && /st\.scrollLeft=sx/.test(sb) && /sb-dchip\.on/.test(sb), "restores the strip and finds the chosen day");
  assert(!/scrollIntoView/.test(sb), "never scrolls the page vertically");
});

Deno.test("L19: the coach page: blue/orange with words (no red/green), the code gate, one-at-a-time, and the old #k= link still read", () => {
  const h = Deno.readTextFileSync(new URL("../../coach.html", import.meta.url));
  assert(h.includes("--blue:#8fc0ff") && h.includes("--orange:#f5b041"), "the two colours");
  assert(!/#(f00|0f0|ff0000|00ff00|e53935|43a047|2ecc71|e74c3c)\b/i.test(h), "no red/green hexes");
  for (const w of ["✓ Good trade", "✕ Wrong trade", "✓ Right to skip", "✕ Should've taken"]) assert(h.includes(w), "word: " + w);
  assert(h.includes("coach_unlock") && h.includes("x-coach-token") && h.includes('HASH.get("k")'), "gate + token + old key");
  assert(h.includes("Skip this one") && h.includes("done</b>") && h.includes("All done. Thank you.") && h.includes("Past weeks"), "the approved screens");
});
