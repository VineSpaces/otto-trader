/* Otto Trader v5.9.24 (17 Dec 2026): Josh's practice diary, shared by the app (index.html) and Jason's page (diary.html).
   Ifoma's ask after the Dec 17 coach call: ask how Josh feels going into a practice trade and coming out of it, keep it in a diary,
   and give Jason a clean summary. Mockup approved ("Build it"). Jason is colour deficient: a win is blue (#8fc0ff) and a loss is
   orange (#f5b041), always with the word "Win" / "Loss" beside it, never red / green.
   Everything here only DRAWS what the server sent (fn=diary / fn=diary_view). The summary lines are plain counts, never a guess. */
(function () {
  "use strict";
  const BLUE = "#8fc0ff", ORANGE = "#f5b041", GOLD = "#F5C451", TXT = "#F2F5F8", MUTE = "#98A1AD", NOTE = "#C8CED6", CARD = "#1D2026", LINE = "#2A2F3A", BG = "#14161B";
  const TZ = "America/New_York";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (v) => (v >= 0 ? "+$" : "\u2212$") + Math.abs(Math.round(v));
  const short = (f) => String(f || "").split(",")[0];                       // "Rushed, didn't want to miss it" -> "Rushed"
  const tm = (iso) => { try { return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ }); } catch (e) { return ""; } };
  const wd = (iso) => { try { return new Date(iso).toLocaleDateString("en-US", { weekday: "short", timeZone: TZ }); } catch (e) { return ""; } };
  const dayLabel = (ymd) => { const d = new Date(ymd + "T12:00:00Z"); return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }); };
  const mins = (a, b) => { const m = Math.round((Date.parse(b) - Date.parse(a)) / 60000); return isFinite(m) && m >= 0 ? m : null; };
  const minsText = (m) => m == null ? "" : m < 60 ? `${m} minute${m === 1 ? "" : "s"}` : `${Math.floor(m / 60)} hour${Math.floor(m / 60) === 1 ? "" : "s"}${m % 60 ? " " + (m % 60) + " min" : ""}`;
  /* how it closed: "you" (Josh's Close Now), "target", "wrong_if", "end_of_day", "unscored" */
  const HOW = { you: "he closed it", target: "hit the target", wrong_if: "hit the stop", unscored: "Otto could not score it" };
  const howText = (t) => t.open ? "open now" : t.how === "end_of_day" ? `closed at ${tm(t.closed_at)}` : HOW[t.how] || "closed";
  const HOW_YOU = { you: "You closed it", target: "Hit your target", wrong_if: "Hit your stop", unscored: "Otto could not score it" };
  const howYou = (t) => (t.how === "end_of_day" ? "Closed at the end of the day" : HOW_YOU[t.how] || "Closed") + (t.closed_at ? " at " + tm(t.closed_at) : "");
  const won = (t) => t.pnl != null && t.pnl > 0, lost = (t) => t.pnl != null && t.pnl < 0;
  const resultTag = (t) => t.open ? "Open" : t.pnl == null ? "Not scored" : t.pnl > 0 ? "Win " + money(t.pnl) : t.pnl < 0 ? "Loss " + money(t.pnl) : "Even $0";
  const resultColor = (t) => t.pnl == null || t.open ? MUTE : t.pnl > 0 ? BLUE : t.pnl < 0 ? ORANGE : TXT;

  /* ---------- the numbers ---------- */
  function weekOf(data, n) {
    const ws = data.weeks || [];
    return ws.find((w) => w.n === n) || ws[ws.length - 1] || null;
  }
  function inWeek(data, w) { return (data.trades || []).filter((t) => w && t.day && t.day >= w.from && t.day <= w.to); }
  function stats(trades) {
    const closed = trades.filter((t) => !t.open), scored = closed.filter((t) => t.pnl != null);
    const want = closed.length * 2 + (trades.length - closed.length), have = trades.reduce((s, t) => s + (t.feel_in ? 1 : 0) + (!t.open && t.feel_out ? 1 : 0), 0);
    return { n: trades.length, closed: closed.length, won: scored.filter(won).length, lost: scored.filter(lost).length,
      result: scored.reduce((s, t) => s + t.pnl, 0), scored: scored.length, feel_have: have, feel_want: want };
  }
  function bars(trades, side) {
    const m = new Map();
    for (const t of trades) { const f = side === "in" ? t.feel_in : t.open ? null : t.feel_out; if (f && f.feel) m.set(short(f.feel), (m.get(short(f.feel)) || 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ label, n }));
  }
  function table(trades) {
    const m = new Map();
    for (const t of trades) {
      if (t.open || t.pnl == null || !t.feel_in) continue;
      const k = short(t.feel_in.feel), r = m.get(k) || { feel: k, n: 0, won: 0, result: 0 };
      r.n++; if (won(t)) r.won++; r.result += t.pnl; m.set(k, r);
    }
    return [...m.values()].sort((a, b) => b.n - a.n || b.result - a.result);
  }
  const joinOr = (xs) => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " or " + xs[xs.length - 1];
  /* "What stands out": counts only. A feeling where every trade won, a feeling where none did. */
  function standout(rows) {
    const total = rows.reduce((s, r) => s + r.n, 0);
    if (total < 3) return ["Not enough closed trades with a feeling yet to see a pattern. It fills in as Josh trades."];
    const all = rows.filter((r) => r.won === r.n), none = rows.filter((r) => r.won === 0), out = [];
    const sum = (xs, k) => xs.reduce((s, r) => s + r[k], 0);
    if (all.length) { const n = sum(all, "n"); out.push(`When Josh felt ${joinOr(all.map((r) => r.feel.toLowerCase()))} going in, ${n} of ${n} trade${n === 1 ? "" : "s"} won.`); }
    if (none.length) { const n = sum(none, "n"); out.push(`When he felt ${joinOr(none.map((r) => r.feel.toLowerCase()))}, 0 of ${n} won.`); }
    if (!out.length) {
      const s = rows.slice().sort((a, b) => b.won / b.n - a.won / a.n || b.n - a.n), hi = s[0], lo = s[s.length - 1];
      out.push(`When Josh felt ${hi.feel.toLowerCase()} going in, ${hi.won} of ${hi.n} won.`);
      if (lo !== hi) out.push(`When he felt ${lo.feel.toLowerCase()}, ${lo.won} of ${lo.n} won.`);
    }
    return out;
  }
  function summary(data, weekN) {
    const w = weekOf(data, weekN), trades = inWeek(data, w), rows = table(trades);
    return { week: w, trades, stats: stats(trades), inBars: bars(trades, "in"), outBars: bars(trades, "out"), table: rows, standout: standout(rows) };
  }
  const weekTitle = (w) => w ? `Week ${w.n} \u00b7 ${dayLabel(w.from)} to ${dayLabel(w.to)}` : "";

  /* ---------- styles (own class names, so the app and the page look the same) ---------- */
  const CSS = `
.od{color:${TXT};font:15px/1.45 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;display:flex;flex-direction:column;gap:14px;max-width:560px;margin:0 auto}
.od *{box-sizing:border-box}
.od .eb{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:${MUTE};font-weight:600}
.od h2{margin:2px 0 0;font-size:24px;font-weight:700;color:${TXT}}
.od .sub{font-size:14px;color:${MUTE}}
.od .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.od .stat{background:${CARD};border:1px solid ${LINE};border-radius:12px;padding:10px 12px}
.od .stat span{display:block;font-size:12px;color:${MUTE}}
.od .stat b{display:block;font-size:20px;font-weight:700;margin-top:2px}
.od .box{background:${CARD};border:1px solid ${LINE};border-radius:14px;padding:14px}
.od .box.gold{border-color:${GOLD}}
.od .box h3{margin:0 0 8px;font-size:14px;font-weight:700;color:${TXT}}
.od .box.gold h3{font-size:11.5px;letter-spacing:.08em;color:${GOLD}}
.od .so p{margin:0 0 6px;font-size:15px}.od .so p:last-child{margin:0}
.od .bar{display:grid;grid-template-columns:96px minmax(0,1fr) 22px;align-items:center;gap:8px;font-size:13.5px;margin:5px 0}
.od .bar i{display:block;height:14px;border-radius:4px;background:${MUTE}}
.od .bar b{text-align:right;font-weight:600}
.od table{width:100%;border-collapse:collapse;font-size:14px}
.od th{text-align:left;font-size:12px;color:${MUTE};font-weight:600;padding:4px 0}
.od td{padding:7px 0;border-top:1px solid ${LINE}}
.od th:last-child,.od td:last-child{text-align:right}
.od .row{display:flex;justify-content:space-between;align-items:center;gap:10px}
.od .tog{min-height:44px;border-radius:22px;padding:0 14px;font:600 13px inherit;font-family:inherit;cursor:pointer;background:${CARD};border:1px solid ${LINE};color:${MUTE}}
.od .tog.on{background:#2a2410;border-color:${GOLD};color:${GOLD}}
.od .tr{border-top:1px solid ${LINE};padding:10px 0;display:flex;flex-direction:column;gap:3px}
.od .tr:first-of-type{border-top:0}
.od .tr .nm{display:flex;justify-content:space-between;gap:8px;font-weight:700}
.od .tr .w{font-size:13px;color:${MUTE}}
.od .tr .f{font-size:14px}
.od .note{font-size:13px;color:${NOTE};line-height:1.45}
.od .btns{display:flex;gap:10px;flex-wrap:wrap}
.od .btn{min-height:46px;padding:0 18px;border-radius:12px;font:700 15px inherit;font-family:inherit;cursor:pointer;border:1px solid ${GOLD};background:transparent;color:${GOLD}}
.od .btn.pri{background:${GOLD};color:#1a1405;border-color:${GOLD}}
.od .btn:disabled{opacity:.6;cursor:default}
.od .foot{font-size:12.5px;color:${MUTE};line-height:1.5}
.od .wk{display:flex;gap:6px;flex-wrap:wrap}
.od .wk button{min-height:40px;padding:0 14px;border-radius:20px;border:1px solid ${LINE};background:${CARD};color:${MUTE};font:600 13px inherit;font-family:inherit;cursor:pointer}
.od .wk button.on{border-color:${GOLD};color:${GOLD};background:#2a2410}
.od .day{font-size:13px;font-weight:700;color:${MUTE};margin:6px 0 -4px}
.od .tc{background:${CARD};border:1px solid ${LINE};border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px}
.od .tc .nm{display:flex;justify-content:space-between;gap:8px;font-weight:700}
.od .tc .w{font-size:13px;color:${MUTE}}
.od .fx{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.od .fb{border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:2px;background:#262A31}
.od .fb.dash{background:transparent;border:1px dashed #4a5160}
.od .fb span{font-size:11px;letter-spacing:.06em;color:${MUTE};font-weight:600}
.od .fb b{font-size:14px}
.od .empty{color:${MUTE};text-align:center;padding:24px 8px}
`;
  function css(doc) {
    doc = doc || document;
    if (doc.getElementById("od-css")) return;
    const s = doc.createElement("style"); s.id = "od-css"; s.textContent = CSS; doc.head.appendChild(s);
  }

  /* ---------- Jason's summary (the app's "Summary for Jason" and diary.html draw the same thing) ---------- */
  function jasonHtml(data, o) {
    o = o || {};
    const S = summary(data, o.week), st = S.stats, notes = o.notes !== false;
    const max = Math.max(1, ...S.inBars.map((b) => b.n), ...S.outBars.map((b) => b.n));
    const barHtml = (xs) => xs.length ? xs.map((b) => `<div class="bar"><span>${esc(b.label)}</span><i style="width:${Math.round(b.n / max * 100)}%"></i><b>${b.n}</b></div>`).join("") : `<div class="sub">None saved yet.</div>`;
    const weeks = (data.weeks || []).length > 1 && o.weekTabs ? `<div class="wk">${data.weeks.map((w) => `<button data-odweek="${w.n}" class="${S.week && S.week.n === w.n ? "on" : ""}">Week ${w.n}</button>`).join("")}</div>` : "";
    const trades = S.trades.slice().sort((a, b) => String(a.opened_at).localeCompare(String(b.opened_at)));
    const tradeHtml = trades.length ? trades.map((t) => {
      const when = `${wd(t.opened_at)} ${tm(t.opened_at)}${t.open ? "" : " to " + tm(t.closed_at)}`;
      const note = notes ? [t.feel_in && t.feel_in.note, t.feel_out && t.feel_out.note].filter(Boolean).map((x) => `\u201c${esc(x)}\u201d`).join(" ") : "";
      return `<div class="tr"><div class="nm"><span>${esc(t.label)}</span><span style="color:${resultColor(t)}">${esc(resultTag(t))}</span></div>
        <div class="w">${esc(when)} \u00b7 ${esc(howText(t))}</div>
        <div class="f">In: ${esc(t.feel_in ? t.feel_in.feel : "not saved")} \u2192 Out: ${esc(t.open ? "still open" : t.feel_out ? t.feel_out.feel : "not saved")}</div>
        ${note ? `<div class="note">${note}</div>` : ""}</div>`;
    }).join("") : `<div class="empty">No practice trades this week yet.</div>`;
    return `<div class="od">
      <div><div class="eb">Practice trades only</div><h2>Josh's practice diary</h2><div class="sub">${esc(weekTitle(S.week))} \u00b7 for Jason Murray</div></div>
      ${weeks}
      <div class="stats"><div class="stat"><span>Trades</span><b>${st.n}</b></div><div class="stat"><span>Won \u00b7 Lost</span><b>${st.won} \u00b7 ${st.lost}</b></div><div class="stat"><span>Feelings saved</span><b>${st.feel_have}/${st.feel_want}</b></div></div>
      <div class="box gold so"><h3>WHAT STANDS OUT</h3>${S.standout.map((x) => `<p>${esc(x)}</p>`).join("")}</div>
      <div class="box"><h3>How he felt going in</h3>${barHtml(S.inBars)}</div>
      <div class="box"><h3>How he felt coming out</h3>${barHtml(S.outBars)}</div>
      <div class="box"><h3>Feeling going in vs result</h3>${S.table.length ? `<table><tr><th>Feeling</th><th>Trades</th><th>Won</th><th>Result</th></tr>${S.table.map((r) => `<tr><td>${esc(r.feel)}</td><td>${r.n}</td><td>${r.won} of ${r.n}</td><td style="color:${r.result >= 0 ? BLUE : ORANGE}">${r.result >= 0 ? "Up" : "Down"} ${money(r.result)}</td></tr>`).join("")}</table>` : `<div class="sub">Fills in once trades close.</div>`}</div>
      <div class="box"><div class="row" style="margin-bottom:4px"><h3 style="margin:0">Every trade</h3>${o.toggle ? `<button class="tog ${notes ? "on" : ""}" data-odnotes="1" aria-pressed="${notes}">Josh\u2019s notes: ${notes ? "on" : "off"}</button>` : ""}</div>${tradeHtml}</div>
      ${o.buttons ? `<div class="btns"><button class="btn pri" data-odpng="1">Save as picture</button>${o.copy ? `<button class="btn" data-odcopy="1">Copy link</button>` : ""}</div>` : ""}
      <div class="foot">Blue means a win and orange means a loss, always with the word too. Practice trades only, no real money. Result is Otto's practice estimate.</div>
    </div>`;
  }

  /* ---------- the in-app diary (every trade, by day) ---------- */
  function diaryHtml(data) {
    const all = (data.trades || []).slice().sort((a, b) => String(b.opened_at).localeCompare(String(a.opened_at)));
    const st = stats(all);
    const dayN = data.day || 1, total = data.days_total || 10;
    const byDay = new Map(); for (const t of all) { const k = t.day || "?"; if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(t); }
    const tc = (t) => {
      const times = t.open ? `${tm(t.opened_at)} in` : `${tm(t.opened_at)} \u2192 ${tm(t.closed_at)}`;
      const note = [t.feel_in && t.feel_in.note, t.feel_out && t.feel_out.note].filter(Boolean).map((x) => `\u201c${esc(x)}\u201d`).join(" ");
      const res = t.open ? "\u2014" : resultTag(t);
      return `<div class="tc"><div class="nm"><span>${esc(t.label)}</span><span style="color:${resultColor(t)}">${esc(res)}</span></div>
        <div class="w">${esc(times)} \u00b7 ${esc(howText(t))}</div>
        <div class="fx"><div class="fb"><span>GOING IN</span><b>${esc(t.feel_in ? t.feel_in.feel : "Not saved")}</b></div>
        <div class="fb ${t.open ? "dash" : ""}"><span>COMING OUT</span><b>${esc(t.open ? "Still open" : t.feel_out ? t.feel_out.feel : "Not saved")}</b></div></div>
        ${note ? `<div class="note">${note}</div>` : ""}</div>`;
    };
    return `<div class="od">
      <div><div class="eb">Jason's 2-week practice exercise \u00b7 Day ${dayN}${dayN <= total ? " of " + total : ""}</div><h2>Diary</h2><div class="sub">Every practice trade, with how Josh felt going in and coming out.</div></div>
      <div class="stats"><div class="stat"><span>Trades</span><b>${st.n}</b></div><div class="stat"><span>Feelings saved</span><b>${st.feel_have} of ${st.feel_want}</b></div><div class="stat"><span>Result</span><b style="color:${st.scored ? (st.result >= 0 ? BLUE : ORANGE) : TXT}">${st.scored ? (st.result >= 0 ? "Up " : "Down ") + money(st.result) : "\u2014"}</b></div></div>
      ${all.length ? [...byDay.entries()].map(([d, ts]) => `<div class="day">${esc(d === "?" ? "" : dayLabel(d))}</div>${ts.map(tc).join("")}`).join("") : `<div class="empty">No practice trades yet. Take one, and Otto asks how you feel right after the fill.</div>`}
      <div class="btns"><button class="btn pri" data-odjason="1">Summary for Jason</button></div>
    </div>`;
  }

  /* ---------- Save as picture: the summary drawn on a canvas (no library), then shared or downloaded ---------- */
  function png(data, o) {
    o = o || {};
    const S = summary(data, o.week), st = S.stats, notes = o.notes !== false;
    const W = 720, P = 32, scale = 2, F = 'Inter,-apple-system,"Segoe UI",Roboto,sans-serif';
    const big = document.createElement("canvas"); big.width = W * scale; big.height = 9000 * scale;
    const c = big.getContext("2d"); c.scale(scale, scale); c.fillStyle = BG; c.fillRect(0, 0, W, 9000); c.textBaseline = "top";
    let y = P;
    const font = (sz, wt) => { c.font = `${wt || 400} ${sz}px ${F}`; };
    const wrap = (txt, x, maxW, sz, wt, color, lh) => {
      font(sz, wt); c.fillStyle = color; const words = String(txt).split(/\s+/); let line = "", yy = y;
      for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > maxW && line) { c.fillText(line, x, yy); yy += lh; line = w; } else line = t; }
      if (line) { c.fillText(line, x, yy); yy += lh; }
      return yy;
    };
    const rr = (x, yy, w, h, r, fill, stroke) => { c.beginPath(); c.moveTo(x + r, yy); c.arcTo(x + w, yy, x + w, yy + h, r); c.arcTo(x + w, yy + h, x, yy + h, r); c.arcTo(x, yy + h, x, yy, r); c.arcTo(x, yy, x + w, yy, r); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); } };
    // a card: measure the content with nothing painted (alpha 0), draw the card, then draw the content on it
    const box = (draw, gold) => { const top = y; y += 16; const start = y; c.save(); c.globalAlpha = 0; draw(); c.restore(); const h = y - top + 12; rr(P, top, W - 2 * P, h, 14, CARD, gold ? GOLD : LINE); y = start; draw(); y = top + h + 14; };
    font(12, 600); c.fillStyle = MUTE; c.fillText("PRACTICE TRADES ONLY", P, y); y += 22;
    font(28, 700); c.fillStyle = TXT; c.fillText("Josh's practice diary", P, y); y += 38;
    y = wrap(`${weekTitle(S.week)} \u00b7 for Jason Murray`, P, W - 2 * P, 15, 400, MUTE, 21) + 12;
    const sw = (W - 2 * P - 16) / 3, stt = [["Trades", String(st.n)], ["Won \u00b7 Lost", `${st.won} \u00b7 ${st.lost}`], ["Feelings saved", `${st.feel_have}/${st.feel_want}`]];
    stt.forEach(([k, v], i) => { const x = P + i * (sw + 8); rr(x, y, sw, 64, 12, CARD, LINE); font(12, 400); c.fillStyle = MUTE; c.fillText(k, x + 12, y + 10); font(22, 700); c.fillStyle = TXT; c.fillText(v, x + 12, y + 28); });
    y += 78;
    box(() => { font(12, 700); c.fillStyle = GOLD; c.fillText("WHAT STANDS OUT", P + 16, y); y += 22; for (const l of S.standout) y = wrap(l, P + 16, W - 2 * P - 32, 16, 400, TXT, 23) + 4; }, true);
    const max = Math.max(1, ...S.inBars.map((b) => b.n), ...S.outBars.map((b) => b.n));
    const barBox = (title, xs) => box(() => {
      font(15, 700); c.fillStyle = TXT; c.fillText(title, P + 16, y); y += 26;
      if (!xs.length) { font(14, 400); c.fillStyle = MUTE; c.fillText("None saved yet.", P + 16, y); y += 22; return; }
      const bw = W - 2 * P - 32 - 110 - 36;
      for (const b of xs) { font(14, 400); c.fillStyle = TXT; c.fillText(b.label, P + 16, y); rr(P + 16 + 110, y + 2, Math.max(6, bw * b.n / max), 14, 4, MUTE, null); font(14, 600); c.fillStyle = TXT; c.textAlign = "right"; c.fillText(String(b.n), W - P - 16, y); c.textAlign = "left"; y += 24; }
    });
    barBox("How he felt going in", S.inBars);
    barBox("How he felt coming out", S.outBars);
    box(() => {
      font(15, 700); c.fillStyle = TXT; c.fillText("Feeling going in vs result", P + 16, y); y += 28;
      if (!S.table.length) { font(14, 400); c.fillStyle = MUTE; c.fillText("Fills in once trades close.", P + 16, y); y += 22; return; }
      const cols = [P + 16, P + 220, P + 320], right = W - P - 16;
      font(12, 600); c.fillStyle = MUTE; c.fillText("Feeling", cols[0], y); c.fillText("Trades", cols[1], y); c.fillText("Won", cols[2], y); c.textAlign = "right"; c.fillText("Result", right, y); c.textAlign = "left"; y += 22;
      for (const r of S.table) { c.fillStyle = LINE; c.fillRect(P + 16, y - 4, W - 2 * P - 32, 1); font(14, 400); c.fillStyle = TXT; c.fillText(r.feel, cols[0], y + 2); c.fillText(String(r.n), cols[1], y + 2); c.fillText(`${r.won} of ${r.n}`, cols[2], y + 2); c.fillStyle = r.result >= 0 ? BLUE : ORANGE; c.textAlign = "right"; c.fillText(`${r.result >= 0 ? "Up" : "Down"} ${money(r.result)}`, right, y + 2); c.textAlign = "left"; y += 28; }
    });
    box(() => {
      font(15, 700); c.fillStyle = TXT; c.fillText("Every trade", P + 16, y); y += 28;
      const trades = S.trades.slice().sort((a, b) => String(a.opened_at).localeCompare(String(b.opened_at)));
      if (!trades.length) { font(14, 400); c.fillStyle = MUTE; c.fillText("No practice trades this week yet.", P + 16, y); y += 22; return; }
      trades.forEach((t, i) => {
        if (i) { c.fillStyle = LINE; c.fillRect(P + 16, y - 6, W - 2 * P - 32, 1); }
        font(15, 700); c.fillStyle = TXT; c.fillText(t.label, P + 16, y); c.fillStyle = resultColor(t); c.textAlign = "right"; c.fillText(resultTag(t), W - P - 16, y); c.textAlign = "left"; y += 22;
        y = wrap(`${wd(t.opened_at)} ${tm(t.opened_at)}${t.open ? "" : " to " + tm(t.closed_at)} \u00b7 ${howText(t)}`, P + 16, W - 2 * P - 32, 13, 400, MUTE, 19);
        y = wrap(`In: ${t.feel_in ? t.feel_in.feel : "not saved"} \u2192 Out: ${t.open ? "still open" : t.feel_out ? t.feel_out.feel : "not saved"}`, P + 16, W - 2 * P - 32, 14, 400, TXT, 20);
        const n = notes ? [t.feel_in && t.feel_in.note, t.feel_out && t.feel_out.note].filter(Boolean).map((x) => `\u201c${x}\u201d`).join(" ") : "";
        if (n) y = wrap(n, P + 16, W - 2 * P - 32, 13, 400, NOTE, 19);
        y += 12;
      });
    });
    y = wrap("Blue means a win and orange means a loss, always with the word too. Practice trades only, no real money. Result is Otto's practice estimate.", P, W - 2 * P, 12.5, 400, MUTE, 18) + P;
    const out = document.createElement("canvas"); out.width = W * scale; out.height = Math.ceil(y * scale);
    out.getContext("2d").drawImage(big, 0, 0);
    return new Promise((res, rej) => out.toBlob((b) => b ? res(b) : rej(new Error("Could not make the picture")), "image/png"));
  }
  async function savePng(data, o) {
    const blob = await png(data, o), S = summary(data, o && o.week);
    const name = `josh-practice-diary-week-${S.week ? S.week.n : 1}.png`;
    const file = typeof File === "function" ? new File([blob], name, { type: "image/png" }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Josh's practice diary" }); return "shared"; }
      catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return "saved";
  }

  window.OttoDiary = { css, summary, stats, standout, table, bars, jasonHtml, diaryHtml, png, savePng, howText, howYou, resultTag, minsText, mins, money, tm, weekTitle, BLUE, ORANGE };
})();
