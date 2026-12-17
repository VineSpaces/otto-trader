// v5.9.24 (17 Dec 2026): FEELINGS + PRACTICE DIARY. Josh picks a feeling after a practice fill and when the trade closes; a diary and a
// summary for Jason (read-only link). Nothing touches the network: Supabase is faked, the Deno.serve handler is captured and called directly.
// Run: deno test -A --no-check supabase/tests/v5924_test.ts
Deno.env.set("SUPABASE_URL", "http://localhost"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "x");
Deno.env.set("OTTO_TOKEN_KEY", "test-token-key-0123456789abcdef");
const HOUSE = "ottotrader@vinecreativestudio.com";
const ID1 = "71717171-7171-4171-8171-717171717171", ID2 = "72727272-7272-4272-8272-727272727272", ID3 = "73737373-7373-4373-8373-737373737373";
const ID4 = "74747474-7474-4474-8474-747474747474", ID5 = "75757575-7575-4575-8575-757575757575";
const ago = (min: number) => new Date(Date.now() - min * 60e3).toISOString();
const mk = (id: string, fillMin: number, extra: any = {}, plan: any = {}) => ({
  id, owner: HOUSE, title: "PRACTICE — SPY 600C 12/19", status: "paper_taken", created_at: ago(fillMin + 2), decided_at: ago(fillMin), decided_by: "Josh",
  plan: { practice: true, paper_fill: { ask: 1.25, at: ago(fillMin) }, ...plan }, outcome: null, exit: {}, ...extra,
});
let ROWS: any[] = [], SETTINGS: Record<string, any> = {}, ACTIVITY: string[] = [];
const rhCalls: string[] = [];
(globalThis as any).__OTTO_TEST__ = {
  db: (path: string, init: any = {}) => {
    const m = (init.method || "GET").toUpperCase();
    if (path.startsWith("otto_actions?")) {
      const id = /id=eq\.([0-9a-f-]{36})/i.exec(path)?.[1];
      let rows = ROWS.filter((r) => !id || r.id === id);
      const st = /status=eq\.(\w+)/.exec(path)?.[1];
      if (st) rows = rows.filter((r) => r.status === st);
      const own = /owner=eq\.([^&]+)/.exec(path)?.[1];
      if (own) rows = rows.filter((r) => r.owner === decodeURIComponent(own));
      if (m === "PATCH") { rows.forEach((r) => Object.assign(r, JSON.parse(init.body))); return Promise.resolve([]); }
      return Promise.resolve(rows.map((r) => structuredClone(r)));
    }
    if (path.startsWith("otto_settings?")) {
      const key = /key=eq\.(\w+)/.exec(path)?.[1];
      if (m === "POST") { const b = JSON.parse(init.body); SETTINGS[b.key] = b.value; return Promise.resolve([]); }
      return Promise.resolve(key && SETTINGS[key] !== undefined ? [{ key, value: structuredClone(SETTINGS[key]) }] : []);
    }
    if (path.startsWith("otto_activity")) { if (m === "POST") ACTIVITY.push(JSON.parse(init.body).text || ""); return Promise.resolve([]); }
    return Promise.resolve([]);
  },
  call: (_s: string, tool: string) => { rhCalls.push(tool); return Promise.reject(new Error("no Robinhood call expected: " + tool)); },
  brain: () => [], notify: () => {}, extract: () => [],
};
(globalThis as any).fetch = (u: any) => Promise.reject(new Error("network disabled in tests: " + String(u).slice(0, 80)));
let HANDLER: any = null;
(Deno as any).serve = (h: any) => { HANDLER = h; return { finished: Promise.resolve() }; };
const M: any = await import("../otto-proxy.ts");
const b64 = (o: any) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const jwt = (claims: any) => b64({ alg: "none" }) + "." + b64(claims) + ".x";
const GOOD = jwt({ role: "authenticated", sub: "u1", email: HOUSE });
const post = (fn: string, body: any, token = GOOD) => HANDLER(new Request("https://x.test/functions/v1/otto-proxy?fn=" + fn, { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify(body) }));
const view = (key: string) => HANDLER(new Request("https://x.test/functions/v1/otto-proxy?fn=diary_view", { headers: { "x-diary-key": key } }));
const assert = (c: unknown, msg: string) => { if (!c) throw new Error("ASSERT: " + msg); };
// The exercise started 2 hours ago (so trades filled 1 hour ago count, a trade filled 3 hours ago does not).
const reset = () => { ROWS = []; ACTIVITY = []; rhCalls.length = 0; SETTINGS = { feel_diary: { [HOUSE]: { start: ago(120) } } }; };

Deno.test("F1 the feeling lists match the mockup, and the app shows the same words", async () => {
  assert(M.FEEL_IN.length === 8 && M.FEEL_OUT.length === 8, "8 each");
  assert(M.FEEL_IN.includes("Rushed, didn’t want to miss it") && M.FEEL_OUT.includes("Regret"), "words");
  assert(M.FEEL_DAYS === 10, "two weeks of trading days");
});

Deno.test("F2 feel in: saved on the card, first save wins, a wrong word or a missing card is refused, no Robinhood call", async () => {
  reset(); ROWS = [mk(ID1, 60)];
  const bad = await (await post("feel", { id: ID1, side: "in", feel: "Happy" })).json();     // Happy is a coming-out word
  assert(!bad.ok && /Pick how you feel/.test(bad.error), "wrong list: " + JSON.stringify(bad));
  const nope = await (await post("feel", { id: ID2, side: "in", feel: "Calm" })).json();
  assert(!nope.ok, "no such card");
  const r = await (await post("feel", { id: ID1, side: "in", feel: "Nervous", note: "  first   one  " })).json();
  assert(r.ok && r.row.feel_in.feel === "Nervous" && r.row.feel_in.note === "first one", JSON.stringify(r));
  assert(ROWS[0].plan.feel_in.feel === "Nervous" && ROWS[0].plan.feel_in.by === "ottotrader" && ROWS[0].plan.paper_fill.ask === 1.25, "plan kept: " + JSON.stringify(ROWS[0].plan));
  const again = await (await post("feel", { id: ID1, side: "in", feel: "Calm" })).json();
  assert(again.ok && again.already && ROWS[0].plan.feel_in.feel === "Nervous", "first save wins");
  assert(ACTIVITY.some((t) => /Feeling going in .*Nervous/.test(t)), "activity line");
  assert(rhCalls.length === 0, "no Robinhood call");
});

Deno.test("F3 feel out: refused while open; after any close it saves, with his why when he closed it himself", async () => {
  reset(); ROWS = [mk(ID1, 60)];
  const open = await (await post("feel", { id: ID1, side: "out", feel: "Proud" })).json();
  assert(!open.ok && /still open/.test(open.error), "open: " + JSON.stringify(open));
  ROWS[0].outcome = { state: "loss", practice_close: true, closed_at: ago(5), pnl_est: -40 };
  const short = await (await post("feel", { id: ID1, side: "out", feel: "Regret", why_out: "scared" })).json();
  assert(!short.ok && !ROWS[0].plan.feel_out, "why too short is refused, nothing saved");
  const r = await (await post("feel", { id: ID1, side: "out", feel: "Regret", why_out: "It broke the level and I got scared" })).json();
  assert(r.ok && r.row.feel_out.feel === "Regret" && r.row.how === "you" && r.row.pnl === -40, JSON.stringify(r));
  assert(ROWS[0].plan.josh_exit_why.text === "It broke the level and I got scared" && ROWS[0].plan.feel_out.feel === "Regret", "why and feeling both kept");
  // a trade closed by the target / wrong-if / end of day
  ROWS.push(mk(ID2, 50, { outcome: { state: "win", at: Math.floor(Date.now() / 1000) - 60, pnl_est: 85 } }));
  const w = await (await post("feel", { id: ID2, side: "out", feel: "Happy" })).json();
  assert(w.ok && w.row.how === "target" && w.row.pnl === 85 && w.row.closed_at, JSON.stringify(w));
  assert(M.feelHow({ outcome: { state: "loss" } }) === "wrong_if" && M.feelHow({ outcome: { state: "scratch" } }) === "end_of_day" && M.feelHow({ outcome: null }) === null, "how");
});

Deno.test("F4 feel_due: closed trades with no feeling (the pop-up) and open ones with none; OttoPilot and older trades are left out", async () => {
  reset();
  ROWS = [
    mk(ID1, 60),                                                                                  // open, no feeling -> in
    mk(ID2, 50, { outcome: { state: "scratch", at: Math.floor(Date.now() / 1000) - 30, pnl_est: 0 } }),  // closed, no feeling -> out
    mk(ID3, 40, { decided_by: "autopilot" }, { autopilot: true }),                                // OttoPilot -> never asked
    mk(ID4, 180),                                                                                 // before the start -> never asked
    mk(ID5, 30, { outcome: { state: "win", at: 1, pnl_est: 20 } }, { feel_in: { feel: "Calm" }, feel_out: { feel: "Happy" } }),  // all done
  ];
  const d = await (await post("feel_due", {})).json();
  assert(d.ok && d.in.map((r: any) => r.id).join() === ID1 && d.out.map((r: any) => r.id).join() === ID2, JSON.stringify({ in: d.in.map((r: any) => r.id), out: d.out.map((r: any) => r.id) }));
  assert(d.feel_in.length === 8 && d.feel_out.length === 8, "lists sent to the app");
  // a room with no start yet: the start is set now, so nothing older is ever asked
  SETTINGS = {};
  const d2 = await (await post("feel_due", {})).json();
  assert(d2.ok && d2.in.length === 0 && d2.out.length === 0 && SETTINGS.feel_diary?.[HOUSE]?.start, "fresh start: " + JSON.stringify(d2));
  // an older trade that already has a feeling still counts
  assert(M.feelCounts(mk(ID4, 999, {}, { feel_in: { feel: "Calm" } }), ago(10)), "a card with a feeling counts");
  assert(!M.feelCounts(mk(ID4, 5, { status: "paper_wait" }), ago(10)), "only taken practice trades");
});

Deno.test("F5 diary: Day N of 10, weeks of 5 trading days, trades in order with notes; feelDays skips weekends", async () => {
  reset();
  ROWS = [mk(ID2, 30, {}, { feel_in: { feel: "Calm", note: "felt fine" } }), mk(ID1, 60, { outcome: { state: "loss", at: 1, pnl_est: -12 } }, { feel_in: { feel: "Scared" }, feel_out: { feel: "Angry", note: "chased it" } })];
  const d = await (await post("diary", {})).json();
  assert(d.ok && d.days_total === 10 && d.day >= 1 && d.weeks.length >= 1, JSON.stringify({ day: d.day, weeks: d.weeks }));
  assert(d.trades.length === 2 && d.trades[0].id === ID1 && d.trades[1].id === ID2, "oldest first");
  assert(d.trades[0].feel_out.note === "chased it" && d.trades[1].open === true && d.trades[0].pnl === -12, JSON.stringify(d.trades[0]));
  // Wed 16 Dec 2026 -> Wed, Thu, Fri, Mon 21, Tue 22
  const days = M.feelDays("2026-12-16T15:00:00Z", "2026-12-22");
  assert(days.map((x: any) => x.date).join() === "2026-12-16,2026-12-17,2026-12-18,2026-12-21,2026-12-22", days.map((x: any) => x.date).join());
  const sat = M.feelDays("2026-12-19T15:00:00Z", "2026-12-19");                       // started on a Saturday
  assert(sat.length === 1 && sat[0].date === "2026-12-21", JSON.stringify(sat));
});

Deno.test("F6 Jason's link: same link every Copy, notes switch respected, a new link kills the old one, bad keys get a plain message", async () => {
  reset();
  ROWS = [mk(ID1, 60, { outcome: { state: "win", at: 1, pnl_est: 50 } }, { feel_in: { feel: "Calm", note: "private note" }, feel_out: { feel: "Proud" }, josh_exit_why: { text: "hit my target here" } })];
  const s1 = await (await post("diary_share", { make: true, notes: false })).json();
  assert(s1.ok && /^https:\/\/vinespaces\.github\.io\/otto-trader\/diary\.html#k=[0-9a-f]{48}$/.test(s1.link) && s1.notes === false, JSON.stringify(s1));
  const key = s1.link.split("#k=")[1];
  const cfg = SETTINGS.feel_diary[HOUSE];
  assert(cfg.share_h && !JSON.stringify(cfg).includes(key), "the key itself is never stored in the clear");
  const s2 = await (await post("diary_share", { make: true })).json();
  assert(s2.link === s1.link && s2.notes === false, "same link again, switch kept");
  const v1 = await view(key); const j1 = await v1.json();
  assert(v1.status === 200 && j1.trades.length === 1 && !j1.trades[0].feel_in.note && !JSON.stringify(j1).includes("hit my target") && j1.notes === false, "notes hidden: " + JSON.stringify(j1.trades[0]));
  await post("diary_share", { notes: true });
  const j2 = await (await view(key)).json();
  assert(j2.trades[0].feel_in.note === "private note" && !JSON.stringify(j2).includes("hit my target"), "notes shown when switched on; his why-out line is never sent to the link");
  const s3 = await (await post("diary_share", { new: true })).json();
  assert(s3.link && s3.link !== s1.link, "new link");
  const old = await view(key);
  assert(old.status === 401 && /no longer works/.test((await old.json()).error), "old link stops");
  const junk = await view("abc");
  assert(junk.status === 401 && /not right/.test((await junk.json()).error), "junk key");
  const none = await HANDLER(new Request("https://x.test/functions/v1/otto-proxy?fn=diary_view"));
  assert(none.status === 401, "no key");
  assert(rhCalls.length === 0, "no Robinhood call");
});

Deno.test("F7 the desk routes need a sign-in; a stranger is locked out", async () => {
  reset(); ROWS = [mk(ID1, 60)];
  const anon = await HANDLER(new Request("https://x.test/functions/v1/otto-proxy?fn=feel", { method: "POST", body: JSON.stringify({ id: ID1, side: "in", feel: "Calm" }) }));
  assert(anon.status === 401 && !ROWS[0].plan.feel_in, "no token: " + anon.status);
  const bad = await post("diary", {}, jwt({ role: "authenticated", sub: "u2", email: "stranger@x.com" }));
  assert(bad.status === 403, "stranger: " + bad.status);
});

Deno.test("F8 app files: one version everywhere; diary.js uses blue and orange, never red or green; the pop-up has no close button", async () => {
  const idx = await Deno.readTextFile(new URL("../../index.html", import.meta.url));
  const sw = await Deno.readTextFile(new URL("../../sw.js", import.meta.url));
  const dj = await Deno.readTextFile(new URL("../../diary.js", import.meta.url));
  const dh = await Deno.readTextFile(new URL("../../diary.html", import.meta.url));
  const build = /const BUILD="([\d.]+)"/.exec(idx)?.[1];
  assert(build === "5.9.24", "BUILD " + build);
  assert(sw.includes(`'otto-v${build}'`), "sw VERSION");
  assert(idx.includes(`diary.js?v=${build}`) && dh.includes(`diary.js?v=${build}`), "diary.js version in both pages");
  assert(/#8fc0ff/i.test(dj) && /#f5b041/i.test(dj), "blue and orange");
  assert(!/#(?:e74c3c|ff0000|f00|2ecc71|00ff00|0f0|27ae60|c0392b|22c55e|ef4444)\b/i.test(dj), "no red / green");
  const dlg = /<dialog id="dlgFeel"[\s\S]*?<\/dialog>/.exec(idx)?.[0] || "";
  assert(dlg && !/data-close|dlg-x|✕/.test(dlg), "no close button on the feelings pop-up: " + dlg.slice(0, 200));
  for (const f of M.FEEL_IN) assert(!/[<>"]/.test(f), "plain words");
});
