// 30篇背诵（北外法）· 页面
// 每天：卡句本（到期的卡住句子）→ 复习第 N-1 / N-4 / N-10 篇（提示一次比一次少）→ 新背第 N 篇（精读 → 逐句背 → 通篇背 → 运用）→ 巩固抽查
import { ENV, DEFAULT_REPO, detectEnv, ghCfg, setGhCfg, canSync, testToken, clearContentCache, loadContent, audioUrl, prefetchAll,
  loadLocalState, writeLocalState, sync, syncNow } from "./store.js?v=bf9d7c173f";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dkey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const addDays = (n, from = Date.now()) => { const d = new Date(dkey(from) + "T12:00:00"); d.setDate(d.getDate() + n); return dkey(d); };
const pad = (n) => String(n).padStart(2, "0");
const toast = (t) => { const el = $("#toast"); el.textContent = t; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), 2600); };
const api = async (u, body) => {
  const r = await fetch(u, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
};

// ---------- 图标（线条 SVG，跟随文字颜色） ----------
const svg = (d, fill) => `<svg class="ic" viewBox="0 0 24 24" fill="${fill ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  play: svg('<path d="M7 4.5v15l12-7.5z"/>', true),
  pause: svg('<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>', true),
  loop: svg('<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>', true),
  note: svg('<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  next: svg('<path d="M9 6l6 6-6 6"/>'),
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'),
  auto: svg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>'),
  full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  exitFull: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
  cloud: svg('<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.6 4.5 4.5 0 0 0 7 18.5z"/>'),
  today: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>'),
  cards: svg('<rect x="3" y="7" width="14" height="13" rx="2"/><path d="M7 4h12a2 2 0 0 1 2 2v11"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  shuffle: svg('<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'),
  spark: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  download: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
};
const spin = '<span class="spin"></span>';

// ---------- 外观 / 全屏 ----------
const THEMES = [["auto", "跟随系统", I.auto], ["light", "白天", I.sun], ["dark", "夜间", I.moon]];
function setTheme(k) {
  const [, name, icon] = THEMES.find((x) => x[0] === k) || THEMES[0];
  if (k === "light" || k === "dark") { document.documentElement.dataset.theme = k; localStorage.setItem("theme", k); }
  else { delete document.documentElement.dataset.theme; localStorage.removeItem("theme"); }
  $("#theme").innerHTML = icon; $("#theme").title = `外观：${name}（点击切换）`;
  return name;
}
$("#theme").onclick = () => { const cur = localStorage.getItem("theme") || "auto"; toast("外观：" + setTheme(THEMES[(THEMES.findIndex((x) => x[0] === cur) + 1) % 3][0])); };
setTheme(localStorage.getItem("theme") || "auto");
const fsIcon = () => { const on = !!document.fullscreenElement; $("#fs").innerHTML = on ? I.exitFull : I.full; $("#fs").title = on ? "退出全屏（Esc）" : "全屏"; };
$("#fs").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.((e) => toast("没法全屏：" + e.message));
document.addEventListener("fullscreenchange", fsIcon); fsIcon();
if (!document.fullscreenEnabled) $("#fs").hidden = true; // iPhone Safari 不支持网页全屏

// ---------- 状态 ----------
let C = [];            // 内容（28 篇）
let S = null;          // 学习记录
const byNo = (no) => C.find((p) => p.no === Number(no));
const pg = (no) => (S.passages[no] ||= {});
const touch = (no) => { pg(no).t = Date.now(); };
let syncTimer = null;
function save() {
  S.days[dkey()] = (S.days[dkey()] || 0) + 1;
  writeLocalState(S);
  clearTimeout(syncTimer);
  if (canSync()) syncTimer = setTimeout(doSync, 2500);
  renderNav();
}
async function doSync() {
  const changed = await syncNow(() => S, (m) => { S = m; writeLocalState(S); });
  // 别的设备有新记录：只在「看」的页面上重画；正在背、正在考的时候不打断
  const r = (location.hash.match(/^#\/(\w+)/) || [, "today"])[1];
  if (changed && !R && ["today", "list", "stats", "cards"].includes(r)) route();
}
sync.onChange = () => renderNav();

// ---------- 北外排期 ----------
// 背下来的先后顺序 = 第几天。第 N 天：新背第 N 篇，复习第 N-1（提示：中文 + 首字）、N-4（只给中文）、N-10（只给上一句，接龙）篇
const LV = { 1: "中文 + 首字提示", 2: "只看中文", 3: "接龙：只看上一句" };
const learnedOrder = () => Object.entries(S.passages).filter(([no, x]) => x.learnedAt && byNo(no)).sort((a, b) => a[1].learnedAt - b[1].learnedAt).map(([no]) => Number(no));
function plan() {
  const order = learnedOrder();
  const learnedToday = order.filter((no) => dkey(pg(no).learnedAt) === dkey());
  let n, fresh = null;
  if (learnedToday.length) n = order.indexOf(learnedToday[learnedToday.length - 1]) + 1;
  else if (order.length < C.length) { n = order.length + 1; fresh = C.find((p) => !order.includes(p.no))?.no; }
  else n = order.length + Math.max(1, Math.round((new Date(dkey()) - new Date(dkey(pg(order[order.length - 1]).learnedAt))) / 864e5));
  const done = S.done[n] || [];
  const reviews = [[1, 1], [4, 2], [10, 3]].filter(([k]) => k < 10 || n >= 11).map(([k, lv]) => ({ no: order[n - 1 - k], lv, k })).filter((r) => r.no).map((r) => ({ ...r, done: done.includes(r.no) }));
  return { n, fresh, learnedToday, reviews, order };
}
const recitable = (p) => p.sents.map((s, i) => (s.narr ? -1 : i)).filter((i) => i >= 0);
// 掌握程度 0–5：精读 / 背下来 / 复习 1·2·3 次
const mastery = (no) => { const g = S.passages[no] || {}; return (g.read ? 1 : 0) + (g.learnedAt ? 1 : 0) + Math.min(3, (g.reviews || []).length); };
const stepFor = (no) => { const g = S.passages[no] || {}; const p = byNo(no); return !g.read ? "read" : !g.learnedAt ? (Object.keys(g.sentOk || {}).length >= recitable(p).length ? "full" : "sent") : Object.keys(g.uses || {}).length < 2 ? "use" : "read"; };

// ---------- 卡句本（间隔复习：1 / 2 / 4 / 7 / 15 / 30 天） ----------
const GAPS = [1, 2, 4, 7, 15, 30];
const cardKey = (no, i) => `${no}:${i}`;
function addStuck(no, i) {
  const k = cardKey(no, i), c = S.cards[k] || { box: 0, hist: [] };
  S.cards[k] = { ...c, box: 0, due: addDays(1), t: Date.now(), hist: [...(c.hist || []), [Date.now(), 0]].slice(-20) };
}
function gradeCard(k, ok) {
  const c = S.cards[k]; if (!c) return;
  const box = ok ? Math.min(c.box + 1, GAPS.length - 1) : 0;
  S.cards[k] = { ...c, box, due: addDays(ok ? GAPS[box] : 1), t: Date.now(), hist: [...(c.hist || []), [Date.now(), ok ? 1 : 0]].slice(-20) };
}
const dueCards = () => Object.entries(S.cards).filter(([k, c]) => c.due <= dkey() && byNo(k.split(":")[0])).map(([k]) => k);

// ---------- 音频：只播某一句 ----------
const au = new Audio(); au.preload = "auto";
let auNo = null, stopAt = null, loopSeg = null, rate = Number(localStorage.getItem("beisong.rate") || 1);
async function ensureAudio(p) {
  if (auNo === p.no) return true;
  try { const u = await audioUrl(p.bv); if (!u) throw new Error("没有音频"); au.src = u; auNo = p.no; return true; }
  catch (e) { toast("音频读不到：" + e.message); return false; }
}
async function playSeg(p, i, { loop = false, to, dur } = {}) {
  if (!(await ensureAudio(p))) return;
  const s = p.sents[i], e = dur ? s.s + dur : to != null ? p.sents[to].e : s.e;
  const go = () => { au.currentTime = s.s; stopAt = e; loopSeg = loop ? [s.s, e] : null; au.playbackRate = rate; au.play().catch(() => {}); };
  if (au.readyState < 1) au.addEventListener("loadedmetadata", go, { once: true }); else go();
}
async function playAll(p) { if (!(await ensureAudio(p))) return; stopAt = null; loopSeg = null; au.currentTime = 0; au.playbackRate = rate; au.play().catch(() => {}); }
const checkStop = () => { if (stopAt != null && au.currentTime >= stopAt) { if (loopSeg) au.currentTime = loopSeg[0]; else { au.pause(); stopAt = null; } } };
au.addEventListener("timeupdate", checkStop);
(function tick() { if (!au.paused) checkStop(); requestAnimationFrame(tick); })();
au.addEventListener("timeupdate", () => { if (!au.paused) document.dispatchEvent(new CustomEvent("au-time", { detail: au.currentTime })); });
const speedBar = () => `<span class="speed" id="speed">${[0.75, 0.9, 1].map((r) => `<button data-rate="${r}" class="${r === rate ? "on" : ""}">${r}×</button>`).join("")}</span>`;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-rate]"); if (!b) return;
  rate = Number(b.dataset.rate); au.playbackRate = rate; localStorage.setItem("beisong.rate", rate);
  $$("[data-rate]").forEach((x) => x.classList.toggle("on", Number(x.dataset.rate) === rate));
});

// 录音：只在浏览器里回放，不上传不保存
let mr = null;
function bindRec(btn, out) {
  if (!btn) return;
  const label = btn.innerHTML;
  btn.onclick = async () => {
    if (mr && mr.state === "recording") { mr.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = []; mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); out.innerHTML = `<audio controls src="${URL.createObjectURL(new Blob(chunks, { type: mr.mimeType }))}"></audio>`; btn.innerHTML = label; };
      mr.start(); btn.innerHTML = `${I.stop} 停止录音`;
    } catch (e) { toast("用不了麦克风：" + e.message); }
  };
}

const masked = (text, h = 0) => `<span class="mask"><span class="h">${esc(text.slice(0, h))}</span>${esc(text.slice(h))}</span>`;
const zhOf = (p, i) => p.study?.sents?.[i]?.zh || "";

// ---------- 顶栏 / 导航 ----------
const TABS = [["today", "今天", I.today], ["list", "篇目", I.list], ["cards", "卡句本", I.cards], ["stats", "记录", I.chart]];
function renderNav() {
  const r = (location.hash.match(/^#\/(\w+)/) || [, "today"])[1];
  const due = S ? dueCards().length : 0;
  $("#tabs").innerHTML = $("#btabs").innerHTML = TABS.map(([k, n, ic]) => `<a href="#/${k}" class="${r === k ? "on" : ""}">${ic}<span>${n}</span>${k === "cards" && due ? `<i class="badge">${due}</i>` : ""}</a>`).join("");
  const st = { off: "", syncing: "ing", ok: "ok", error: "err" }[sync.state];
  const b = $("#syncBtn");
  b.innerHTML = I.cloud + (st ? `<i class="sync-dot ${st}"></i>` : "");
  b.title = !canSync() ? "同步：还没设置（点这里）" : sync.state === "error" ? `同步失败：${sync.error}` : sync.state === "ok" ? `已同步 ${new Date(sync.at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}` : sync.state === "syncing" ? "同步中…" : "同步";
}
$("#syncBtn").onclick = () => { location.hash = "#/sync"; };

// ---------- 路由 ----------
function route() {
  if (!S) return;
  R = null;
  stopAt = null; loopSeg = null; au.pause();
  const h = location.hash.slice(2).split("?");
  const [r, a, b] = h[0].split("/");
  const q = new URLSearchParams(h[1] || "");
  renderNav();
  window.scrollTo(0, 0);
  const view = { today: viewToday, list: viewList, cards: viewCards, stats: viewStats, sync: viewSync, p: () => viewPassage(Number(a), b || stepFor(Number(a))), review: () => viewReview(Number(a), Number(q.get("lv") || 0)), drill: () => viewDrill(q.get("k") || "zh") }[r || "today"] || viewToday;
  view();
}
window.addEventListener("hashchange", route);
const main = () => $("#main");

// ---------- 今天 ----------
function viewToday() {
  const pl = plan(), due = dueCards();
  const streak = (() => { let n = 0, d = new Date(); if (!S.days[dkey(d)]) d.setDate(d.getDate() - 1); while (S.days[dkey(d)]) { n++; d.setDate(d.getDate() - 1); } return n; })();
  const drillsToday = S.drills.filter((e) => dkey(e[0]) === dkey()).length;
  const item = (state, kicker, title, sub, href, btn) => `<a class="todo ${state}" href="${href}"><span class="tick">${state === "done" ? I.check : ""}</span>
    <span class="tx"><span class="kicker">${kicker}</span><b>${title}</b>${sub ? `<span class="sub">${sub}</span>` : ""}</span><span class="go">${btn || I.next}</span></a>`;
  const fresh = pl.fresh ? byNo(pl.fresh) : null;
  const steps = (no) => { const g = S.passages[no] || {}; const p = byNo(no); const sent = Object.keys(g.sentOk || {}).length; return [["精读", g.read], ["逐句背", sent >= recitable(p).length], ["通篇背", g.learnedAt], ["运用", Object.keys(g.uses || {}).length >= 2]].map(([n, ok]) => `<span class="pill ${ok ? "ok" : ""}">${n}</span>`).join(""); };
  const items = [];
  if (due.length) items.push(item("", "卡句本", `${due.length} 句卡过的句子到期了`, "先把最容易忘的过一遍", "#/cards"));
  for (const r of pl.reviews) { const p = byNo(r.no); items.push(item(r.done ? "done" : "", `复习 · 第 ${pl.order.indexOf(r.no) + 1} 天背的`, `${pad(r.no)} ${esc(p.title)}`, `提示：${LV[r.lv]}`, `#/review/${r.no}?lv=${r.lv}`)); }
  if (fresh) items.push(item("", "新背 · 今天这一篇", `${pad(fresh.no)} ${esc(fresh.title)}`, `<span class="pills">${steps(fresh.no)}</span>`, `#/p/${fresh.no}/${stepFor(fresh.no)}`));
  for (const no of pl.learnedToday) items.push(item(Object.keys(pg(no).uses || {}).length >= 2 ? "done" : "", "新背 · 今天背下来了", `${pad(no)} ${esc(byNo(no).title)}`, `<span class="pills">${steps(no)}</span>`, `#/p/${no}/${stepFor(no)}`));
  const left = items.filter((x) => !x.includes('todo done')).length;
  const learned = pl.order.length;
  main().innerHTML = `<section class="hero">
      <div><div class="kicker">北外背诵法 · ${dkey().slice(5).replace("-", " 月 ")} 日</div><div class="dayn">第 ${pl.n} 天</div>
      <div class="muted">${left ? `今天还有 ${left} 项` : "今天的任务都做完了，可以再抽查几句巩固一下"}</div></div>
      <div class="hero-stats"><div><b class="num">${learned}</b><span>/ ${C.length} 篇背下来</span></div><div><b class="num">${streak}</b><span>天连续</span></div><div><b class="num">${Object.keys(S.cards).length}</b><span>句在卡句本</span></div></div>
    </section>
    <h2>今天要做的</h2>
    <div class="todos">${items.join("") || `<div class="empty">今天没有安排</div>`}</div>
    <h2>巩固 <span class="muted">· 从背过的篇目里随机抽，今天抽查了 ${drillsToday} 句</span></h2>
    ${learned ? `<div class="drills">
      <a class="drill" href="#/drill?k=zh">${I.shuffle}<b>中译日</b><span>看中文，说出原句</span></a>
      <a class="drill" href="#/drill?k=chain">${I.loop}<b>接龙</b><span>看上一句，接出下一句</span></a>
      <a class="drill" href="#/drill?k=ear">${I.play}<b>听前半句</b><span>听开头，说完整句</span></a></div>`
      : `<div class="u-card pad muted">背下第一篇之后，这里可以随机抽查背过的句子。</div>`}
    <details class="how"><summary>这套方法怎么用</summary><ol>
      <li><b>每天一篇新课</b>：精读弄懂 → 逐句背（听、跟读、遮住背、对答案，每 3 句从头连背一次）→ 通篇背 → 运用（用里面的说法造句、复述）。</li>
      <li><b>按北外排期复习</b>：第 N 天复习第 N-1、N-4 篇，从第 11 天起加第 N-10 篇。每复习一次，提示就少一层：中文 + 首字 → 只看中文 → 只看上一句接龙。</li>
      <li><b>卡句本</b>：复习、通篇背、抽查时卡住的句子自动收进来，隔 1、2、4、7、15、30 天再考，答对一次升一级，卡住就回到第二天。</li>
      <li><b>巩固抽查</b>：在所有背过的篇目里随机抽句子，换着方式考，不让记忆只靠篇章顺序。</li></ol></details>`;
}

// ---------- 篇目 ----------
function viewList() {
  const order = learnedOrder();
  main().innerHTML = `<h2>全部 ${C.length} 篇 <span class="muted">· 圆点：精读 / 背下 / 复习 3 次</span></h2>
    <div class="plist">${C.map((p) => {
      const g = S.passages[p.no] || {}, m = mastery(p.no), stuck = Object.keys(S.cards).filter((k) => k.startsWith(p.no + ":")).length;
      const day = order.indexOf(p.no);
      return `<div class="prow">
        <a class="pmain" href="#/p/${p.no}/${stepFor(p.no)}"><span class="no num">${pad(p.no)}</span>
          <span class="pt"><b>${esc(p.title)}</b><span class="muted">${esc(p.topic)} · ${p.sents.length} 句 · ${Math.round(p.dur)} 秒${day >= 0 ? ` · 第 ${day + 1} 天背下` : ""}${stuck ? ` · 卡句 ${stuck}` : ""}</span></span>
          <span class="lvl" title="掌握 ${m}/5">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < m ? "on" : ""}"></i>`).join("")}</span></a>
        ${g.learnedAt ? `<a class="u-btn ghost sm" href="#/review/${p.no}?lv=${Math.min(3, (g.reviews || []).length + 1)}">复习</a>` : ""}</div>`;
    }).join("")}</div>`;
}

// ---------- 一篇：精读 / 逐句背 / 通篇背 / 运用 ----------
const STEPS = [["read", "精读"], ["sent", "逐句背"], ["full", "通篇背"], ["use", "运用"]];
let phase = "listen", hint = 0, snow = false, curStep = null;
function viewPassage(no, step) {
  const p = byNo(no); if (!p) return viewList();
  if (curStep !== `${no}/${step}`) { phase = "listen"; hint = 0; snow = false; curStep = `${no}/${step}`; }
  const g = pg(no);
  const done = { read: g.read, sent: Object.keys(g.sentOk || {}).length >= recitable(p).length, full: g.learnedAt, use: Object.keys(g.uses || {}).length >= 2 };
  main().innerHTML = `<a class="back" href="#/list">${I.back} 篇目</a>
    <div class="ph"><span class="no num">${pad(p.no)}</span><div><h1>${esc(p.title)}</h1>
      <div class="muted">话题：${esc(p.topic)}（北外原题：${esc(p.beiwai)}）· ${p.sents.length} 句 · ${Math.round(p.dur)} 秒</div></div></div>
    <nav class="steps">${STEPS.map(([k, n], i) => `<a href="#/p/${no}/${k}" class="${step === k ? "on" : ""}"><span class="sn">${done[k] ? I.check : i + 1}</span>${n}</a>`).join("")}</nav>
    <div id="body"></div>`;
  ({ read: stepRead, sent: stepSent, full: stepFull, use: stepUse }[step] || stepRead)(p);
}

// 1. 精读
function stepRead(p) {
  const st = p.study;
  $("#body").innerHTML = `<div class="bar">${`<button class="u-btn sm" id="all">${I.play} 从头听全文</button>`}${speedBar()}
      ${ENV.local ? `<button class="u-btn ghost sm" id="vid">${I.eye} 看视频</button>` : ""}<label class="muted chk"><input type="checkbox" id="hidezh"> 先只看日文</label></div>
    <div id="vbox"></div>
    ${st ? `<div class="summary">${esc(st.summary)}</div>` : `<div class="u-card pad"><b>这一篇还没有精读讲解</b><div class="muted">${ENV.ai ? "让 AI 逐句翻成中文，标出生词读音和语法（生成一次存下来，约半分钟）。" : "讲解在电脑上用 AI 生成后会同步过来。"}</div>${ENV.ai ? `<button class="u-btn sm" id="gen" style="margin-top:10px">生成精读讲解</button>` : ""}</div>`}
    <div id="sents">${p.sents.map((s, i) => { const x = st?.sents?.[i]; return `<div class="sent" data-i="${i}">
      <div class="row"><button class="play" data-play="${i}" aria-label="播这一句">${I.play}</button><span class="n num">${i + 1}</span>
      <div class="jt ja" lang="ja">${s.narr ? '<span class="narr">旁白 · 不用背</span>' : ""}${esc(s.ja)}</div></div>
      ${x ? `<div class="zh">${esc(x.zh)}</div>${x.words?.length ? `<div class="words">${x.words.map((w) => `<span class="w"><b lang="ja">${esc(w.ja)}</b><span class="kana" lang="ja">${esc(w.kana)}</span>${esc(w.zh)}</span>`).join("")}</div>` : ""}${x.point ? `<div class="pt">${I.note}<span>${esc(x.point)}</span></div>` : ""}` : ""}
      ${ENV.ai ? `<div class="ai"><button class="linkbtn" data-ask="${i}">${I.spark} 拆解这一句</button><div class="ai-out" id="ai-${i}"></div></div>` : ""}</div>`; }).join("")}</div>
    ${p.notes.length ? `<details class="muted fixlog"><summary>字幕校对记录（${p.notes.length} 条）</summary><ul>${p.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
    <div class="foot"><button class="u-btn lg" id="readDone">${pg(p.no).read ? "精读过了 · 去逐句背" : "精读完了，开始逐句背"} ${I.next}</button></div>`;
  $("#all").onclick = () => playAll(p);
  $("#hidezh").onchange = (e) => $("#sents").classList.toggle("hide-zh", e.target.checked);
  $("#sents").onclick = (e) => {
    const b = e.target.closest("[data-play]"); if (b) { const i = Number(b.dataset.play); hl(i); playSeg(p, i); return; }
    const a = e.target.closest("[data-ask]"); if (a) askAI(p, Number(a.dataset.ask));
  };
  const onTime = (e) => { const i = p.sents.findIndex((s) => e.detail >= s.s && e.detail < s.e); if (i >= 0) hl(i); };
  document.addEventListener("au-time", onTime);
  const off = () => { document.removeEventListener("au-time", onTime); window.removeEventListener("hashchange", off); };
  window.addEventListener("hashchange", off);
  if ($("#vid")) $("#vid").onclick = () => {
    const box = $("#vbox");
    if (box.innerHTML) { box.innerHTML = ""; return; }
    box.innerHTML = `<video src="/media/${p.bv}.mp4" controls playsinline class="video"></video><div class="muted">视频里烧了字幕，背的时候别看。</div>`;
  };
  if ($("#gen")) $("#gen").onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.innerHTML = `${spin} AI 在讲解…`;
    try { p.study = await api(`/api/notes/${p.no}`, {}); route(); } catch (err) { toast(err.message); b.disabled = false; b.textContent = "再试一次"; }
  };
  $("#readDone").onclick = () => { if (!pg(p.no).read) { pg(p.no).read = Date.now(); touch(p.no); save(); } location.hash = `#/p/${p.no}/sent`; };
}
function hl(i) { $$(".sent").forEach((el) => el.classList.toggle("cur", Number(el.dataset.i) === i)); }
// 本地版：AI 拆解一句（语法、词、语气、怎么用），可以接着问
async function askAI(p, i) {
  const out = $(`#ai-${i}`);
  if (!out.innerHTML) out.innerHTML = `<div class="ai-a" id="ai-a-${i}"></div><form class="ai-q" data-i="${i}"><input class="u-input" placeholder="还想问什么？比如：这里为什么用「わけ」"><button class="u-btn sm">问</button></form>`;
  const form = out.querySelector("form"), box = out.querySelector(".ai-a");
  const run = async (q) => {
    box.insertAdjacentHTML("beforeend", `${q ? `<div class="ai-me">${esc(q)}</div>` : ""}<div class="ai-msg">${spin} 正在拆解…</div>`);
    const msg = box.lastElementChild;
    try { const r = await api("/api/explain", { no: p.no, i, q: q || "" }); msg.innerHTML = md(r.text); } catch (e) { msg.textContent = e.message; }
  };
  form.onsubmit = (e) => { e.preventDefault(); const v = form.querySelector("input").value.trim(); if (!v) return; form.querySelector("input").value = ""; run(v); };
  if (!box.innerHTML) run("");
}
const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/^#+\s*(.+)$/gm, "<b>$1</b>").replace(/^[-・]\s/gm, "· ").replace(/\n/g, "<br>");

// 2. 逐句背：听 + 跟读 → 遮住背 → 对答案；每 3 句从头连背一次
function stepSent(p) {
  const idx = recitable(p), g = pg(p.no); g.sentOk ||= {};
  let k = Number(new URLSearchParams(location.hash.split("?")[1] || "").get("s") || 0);
  if (k >= idx.length || k < 0) k = Math.max(0, idx.findIndex((j) => !g.sentOk[j]));
  const i = idx[k], s = p.sents[i];
  const go = (kk) => { phase = "listen"; hint = 0; snow = false; history.replaceState(null, "", `#/p/${p.no}/sent?s=${kk}`); stepSent(p); };
  const bar = `<div class="prog">${idx.map((j, kk) => `<i data-k="${kk}" class="${kk === k ? "cur" : g.sentOk[j] ? "ok" : ""}" title="第 ${j + 1} 句"></i>`).join("")}</div>`;
  let card;
  if (snow) {
    const upto = idx.slice(0, k + 1);
    card = `<div class="u-card card"><span class="phase">滚雪球 · 从第 1 句连背到第 ${i + 1} 句</span>
      <div class="lines">${upto.map((j) => `<div class="line" data-rev="${j}"><div class="ja" lang="ja">${masked(p.sents[j].ja)}</div>${zhOf(p, j) ? `<div class="muted">${esc(zhOf(p, j))}</div>` : ""}</div>`).join("")}</div>
      <div class="muted small">卡住了就点那一句看答案</div>
      <div class="ctrl"><button class="u-btn" id="snowOk">连背下来了，下一句 <kbd>↵</kbd></button><button class="u-btn ghost" id="snowPlay">${I.play} 听这几句</button></div></div>`;
  } else {
    const show = phase !== "hide";
    const PH = { listen: "第 1 步 · 听 + 跟读：看着原文，跟着声音读 3 遍", hide: "第 2 步 · 遮住背：不看原文，自己说出来", check: "第 3 步 · 对答案" };
    card = `<div class="u-card card"><span class="phase">${PH[phase]}</span>
      <div class="big ja" lang="ja">${show ? esc(s.ja) : masked(s.ja, hint)}</div>
      ${zhOf(p, i) ? `<div class="cue">${esc(zhOf(p, i))}</div>` : ""}
      <div class="ctrl">
        <button class="u-btn ghost" id="pl">${I.play} 听 <kbd>空格</kbd></button><button class="u-btn ghost" id="lp">${I.loop} 循环</button>
        ${phase === "listen" ? `<button class="u-btn" id="toHide">遮住，我来背 <kbd>↵</kbd></button>` : ""}
        ${phase === "hide" ? `<button class="u-btn ghost" id="hint">提示一个字 <kbd>H</kbd></button><button class="u-btn" id="toCheck">对答案 <kbd>↵</kbd></button>` : ""}
        ${phase === "check" ? `<button class="u-btn" id="ok">背对了，下一句 <kbd>↵</kbd></button><button class="u-btn ghost" id="again">没背对，再来 <kbd>R</kbd></button>` : ""}
      </div>
      <div class="ctrl rec"><button class="u-btn ghost sm" id="rec">${I.mic} 录一遍自己背</button><span id="recOut"></span>${speedBar()}</div></div>`;
  }
  $("#body").innerHTML = bar + card;
  $(".prog").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) go(Number(b.dataset.k)); };
  $$("[data-rev]").forEach((el) => el.onclick = () => { const j = Number(el.dataset.rev); el.querySelector(".ja").innerHTML = esc(p.sents[j].ja); playSeg(p, j); });
  if (snow) {
    $("#snowOk").onclick = () => (k + 1 >= idx.length ? (location.hash = `#/p/${p.no}/full`) : go(k + 1));
    $("#snowPlay").onclick = () => playSeg(p, idx[0], { to: i });
    return;
  }
  const re = () => stepSent(p);
  $("#pl").onclick = () => playSeg(p, i);
  $("#lp").onclick = () => playSeg(p, i, { loop: true });
  if ($("#toHide")) $("#toHide").onclick = () => { phase = "hide"; hint = 0; re(); };
  if ($("#hint")) $("#hint").onclick = () => { hint++; re(); };
  if ($("#toCheck")) $("#toCheck").onclick = () => { phase = "check"; re(); playSeg(p, i); };
  if ($("#again")) $("#again").onclick = () => { phase = "hide"; hint = 0; re(); };
  if ($("#ok")) $("#ok").onclick = () => {
    g.sentOk[i] = Date.now(); touch(p.no); save();
    const next = k + 1;
    if (next > 1 && (next % 3 === 0 || next === idx.length)) { phase = "listen"; snow = true; re(); }
    else if (next >= idx.length) location.hash = `#/p/${p.no}/full`;
    else go(next);
  };
  bindRec($("#rec"), $("#recOut"));
}

// 3. 通篇背：遮住全文，从头背到尾；卡住的句子点开看，自动收进卡句本
let fullStuck = new Set();
function stepFull(p) {
  const idx = recitable(p), g = pg(p.no);
  $("#body").innerHTML = `<div class="u-card card"><span class="phase">通篇背 · 不看原文，从第一句背到最后一句</span>
    <div class="bar"><label class="muted chk"><input type="checkbox" id="cue" checked> 显示中文提示</label><button class="u-btn ghost sm" id="all">${I.play} 听全文</button>${speedBar()}</div>
    <div class="lines" id="lines">${idx.map((j) => `<div class="line ${fullStuck.has(j) ? "stuck" : ""}" data-j="${j}"><span class="n num">${j + 1}</span><div class="tx"><div class="ja" lang="ja">${fullStuck.has(j) ? esc(p.sents[j].ja) : masked(p.sents[j].ja)}</div>${zhOf(p, j) ? `<div class="muted zhcue">${esc(zhOf(p, j))}</div>` : ""}</div>${fullStuck.has(j) ? '<span class="flag">卡住了</span>' : ""}</div>`).join("")}</div>
    <div class="muted small">卡住了就点那一句：显示原文、播放，并收进卡句本。</div>
    <div class="ctrl rec"><button class="u-btn ghost sm" id="rec">${I.mic} 录下整篇</button><span id="recOut"></span></div>
    <div class="ctrl"><button class="u-btn lg" id="learned">${g.learnedAt ? "已经背下来了 · 去运用" : `整篇背下来了${fullStuck.size ? `（卡了 ${fullStuck.size} 句）` : ""}`} ${I.next}</button><a class="u-btn ghost" href="#/p/${p.no}/sent?s=0">回逐句背</a></div></div>`;
  $("#cue").onchange = (e) => $("#lines").classList.toggle("nocue", !e.target.checked);
  $("#all").onclick = () => playAll(p);
  $$("#lines .line").forEach((el) => el.onclick = () => { const j = Number(el.dataset.j); if (fullStuck.has(j)) fullStuck.delete(j); else { fullStuck.add(j); playSeg(p, j); } stepFull(p); });
  bindRec($("#rec"), $("#recOut"));
  $("#learned").onclick = () => {
    if (!g.learnedAt) { g.learnedAt = Date.now(); for (const j of fullStuck) addStuck(p.no, j); touch(p.no); save(); toast(fullStuck.size ? `背下来了，卡住的 ${fullStuck.size} 句明天会出现在卡句本` : "背下来了！明天记得复习"); }
    fullStuck = new Set();
    location.hash = `#/p/${p.no}/use`;
  };
}

// 4. 运用：用这篇里的说法造自己的句子；再用自己的话复述
function stepUse(p) {
  const g = pg(p.no); g.uses ||= {};
  const exprs = [...(p.study?.use || []), { ja: "（自由）", zh: "用这篇里任何一个说法都行", ex: "" }];
  $("#body").innerHTML = `<p class="muted">背下来的句子要用出来才是自己的。每个说法写一句和你自己生活有关的话${ENV.ai ? "，写完让 AI 批改" : "（线上版没有 AI 批改，回到电脑上可以批改）"}。写满 2 句这一步就算完成。</p>
    ${exprs.map((x) => { const u = g.uses[x.ja]; return `<div class="u-card use"><div><b class="ja" lang="ja">${esc(x.ja)}</b> <span class="muted">${esc(x.zh || "")}</span></div>
      ${x.ex ? `<div class="ex">例：<span lang="ja">${esc(x.ex)}</span></div>` : ""}
      <textarea class="u-input ja" lang="ja" data-expr="${esc(x.ja)}" placeholder="用这个说法，说一句你自己的话">${esc(u?.text || "")}</textarea>
      ${u?.fix ? `<div class="fb ${u.ok ? "" : "no"}">${u.ok ? "自然：" : "改成："}<span class="fix" lang="ja">${esc(u.fix)}</span><div>${esc(u.why || "")}</div></div>` : ""}</div>`; }).join("")}
    <div class="ctrl">${ENV.ai ? `<button class="u-btn lg" id="check">保存并让 AI 批改</button>` : ""}<button class="u-btn ${ENV.ai ? "ghost" : "lg"}" id="saveOnly">保存</button></div>
    <h2>用自己的话复述</h2>
    <p class="muted">不看原文，用自己的日语把这篇的意思讲一遍（1 分钟左右），录下来听听哪里卡。</p>
    <div class="ctrl rec"><button class="u-btn ghost" id="rec">${I.mic} 开始复述</button><span id="recOut"></span></div>`;
  const collect = () => $$("textarea[data-expr]").map((t) => ({ expr: t.dataset.expr, text: t.value.trim() })).filter((x) => x.text);
  const store = (items, fb) => { items.forEach((x, i) => { g.uses[x.expr] = { text: x.text, at: Date.now(), ...(fb?.[i] || {}) }; }); touch(p.no); save(); };
  $("#saveOnly").onclick = () => { const it = collect(); if (!it.length) return toast("还没写句子"); store(it); toast("存好了"); stepUse(p); };
  if ($("#check")) $("#check").onclick = async (e) => {
    const it = collect(); if (!it.length) return toast("还没写句子");
    const b = e.currentTarget; b.disabled = true; b.innerHTML = `${spin} AI 在批改…`;
    try { const r = await api("/api/check", { no: p.no, items: it }); store(it, r.items); stepUse(p); }
    catch (err) { toast(err.message); store(it); b.disabled = false; b.textContent = "保存并让 AI 批改"; }
  };
  bindRec($("#rec"), $("#recOut"));
}

// ---------- 回忆卡：复习 / 卡句本 / 抽查共用 ----------
// items: [{no, i, cue: "zh1"|"zh"|"chain"|"ear"}]
let R = null;
function runRecall(items, { title, back, onDone }) {
  R = { items, k: 0, shown: false, res: [], title, back, onDone };
  drawRecall();
}
function cueHtml(p, i, cue) {
  const zh = zhOf(p, i), s = p.sents[i];
  if (cue === "chain") { const idx = recitable(p), pos = idx.indexOf(i); return pos > 0 ? `<div class="cue-l">上一句</div><div class="ja prev" lang="ja">${esc(p.sents[idx[pos - 1]].ja)}</div>` : `<div class="cue-l">这一篇的第一句</div><div class="prev">${esc(p.title)}</div>`; }
  if (cue === "ear") return `<div class="cue-l">听开头，接着说完</div><div class="ja prev" lang="ja">${esc(s.ja.slice(0, Math.max(4, Math.round(s.ja.length * 0.3))))}……</div>`;
  if (cue === "zh1") return `${zh ? `<div class="zh-cue">${esc(zh)}</div>` : ""}<div class="ja prev" lang="ja">${esc(s.ja.slice(0, 2))}……</div>`;
  return zh ? `<div class="zh-cue">${esc(zh)}</div>` : `<div class="ja prev" lang="ja">${esc(s.ja.slice(0, 3))}……</div>`;
}
function drawRecall() {
  const { items, k, shown, title } = R;
  if (k >= items.length) { const r = R; R = null; return r.onDone(r.res); }
  const it = items[k], p = byNo(it.no), s = p.sents[it.i];
  const stuckN = R.res.filter((x) => !x.ok).length;
  main().innerHTML = `<a class="back" href="${R.back}">${I.back} 返回</a>
    <div class="rhead"><h1>${title}</h1><span class="muted num">${k + 1} / ${items.length}${stuckN ? ` · 卡了 ${stuckN}` : ""}</span></div>
    <div class="u-bar"><i style="width:${(k / items.length) * 100}%"></i></div>
    <div class="u-card card recall">
      <div class="src muted">${pad(p.no)} ${esc(p.title)} · 第 ${it.i + 1} 句</div>
      <div class="cue">${cueHtml(p, it.i, it.cue)}</div>
      <div class="ans ja" lang="ja">${shown ? esc(s.ja) : masked(s.ja)}</div>
      ${shown && it.cue === "chain" && zhOf(p, it.i) ? `<div class="muted">${esc(zhOf(p, it.i))}</div>` : ""}
      <div class="ctrl">
        ${it.cue === "ear" ? `<button class="u-btn ghost" id="rpl">${I.play} 听开头 <kbd>空格</kbd></button>` : `<button class="u-btn ghost" id="rpl">${I.play} 听 <kbd>空格</kbd></button>`}
        ${shown ? `<button class="u-btn" id="rok">记得 <kbd>↵</kbd></button><button class="u-btn ghost" id="rng">卡了 <kbd>X</kbd></button>`
          : `<button class="u-btn" id="rshow">说完了，看答案 <kbd>↵</kbd></button>`}
      </div></div>`;
  $("#rpl").onclick = () => (it.cue === "ear" && !shown ? playSeg(p, it.i, { dur: Math.max(1.2, (s.e - s.s) * 0.35) }) : playSeg(p, it.i));
  if (it.cue === "ear" && !shown && k === 0) setTimeout(() => $("#rpl")?.click(), 200);
  if ($("#rshow")) $("#rshow").onclick = () => { R.shown = true; drawRecall(); playSeg(p, it.i); };
  const grade = (ok) => { R.res.push({ ...it, ok }); R.k++; R.shown = false; drawRecall(); const nx = R.items[R.k]; if (nx?.cue === "ear") setTimeout(() => $("#rpl")?.click(), 250); };
  if ($("#rok")) $("#rok").onclick = () => grade(true);
  if ($("#rng")) $("#rng").onclick = () => grade(false);
}
function recallDone(title, res, extra = "") {
  const ok = res.filter((x) => x.ok).length;
  main().innerHTML = `<div class="u-card pad done-card"><div class="kicker">${title}</div><div class="dayn num">${ok} / ${res.length}</div>
    <div class="muted">${res.length - ok ? `卡了 ${res.length - ok} 句，已经收进卡句本，按 1 → 2 → 4 → 7 → 15 → 30 天再考` : "全部记得"}</div>${extra}
    ${res.some((x) => !x.ok) ? `<div class="lines">${res.filter((x) => !x.ok).map((x) => `<div class="line" data-no="${x.no}" data-i="${x.i}"><div class="ja" lang="ja">${esc(byNo(x.no).sents[x.i].ja)}</div><div class="muted">${esc(zhOf(byNo(x.no), x.i))}</div></div>`).join("")}</div>` : ""}
    <div class="ctrl"><a class="u-btn" href="#/today">回到今天</a></div></div>`;
  $$(".done-card .line").forEach((el) => el.onclick = () => playSeg(byNo(el.dataset.no), Number(el.dataset.i)));
}

// 复习一篇（按排期给的提示层级）
function viewReview(no, lv) {
  const p = byNo(no); if (!p) return viewList();
  const g = pg(no);
  if (!g.learnedAt) { main().innerHTML = `<div class="u-card pad">这一篇还没背下来，先去背。<div class="ctrl"><a class="u-btn" href="#/p/${no}/${stepFor(no)}">去背第 ${pad(no)} 篇</a></div></div>`; return; }
  const pl = plan(), due = pl.reviews.find((r) => r.no === no);
  lv ||= due?.lv || Math.min(3, (g.reviews || []).length + 1);
  const cue = { 1: "zh1", 2: "zh", 3: "chain" }[lv];
  main().innerHTML = `<a class="back" href="#/today">${I.back} 今天</a>
    <div class="ph"><span class="no num">${pad(p.no)}</span><div><h1>复习：${esc(p.title)}</h1><div class="muted">${due ? `今天（第 ${pl.n} 天）的复习` : "加练"} · 复习过 ${(g.reviews || []).length} 次</div></div></div>
    <div class="u-card pad"><b>先整篇默背一遍</b><div class="muted">不看任何东西，试着从头背到尾。背完再一句一句检查。</div>
      <div class="ctrl"><button class="u-btn ghost" id="all">${I.play} 听一遍原文</button>${speedBar()}</div></div>
    <h2>一句一句检查 <span class="muted">· 提示方式</span></h2>
    <div class="lvsel">${[1, 2, 3].map((l) => `<a class="${l === lv ? "on" : ""}" href="#/review/${no}?lv=${l}">${LV[l]}</a>`).join("")}</div>
    <div class="ctrl"><button class="u-btn lg" id="go">开始检查（${recitable(p).length} 句）${I.next}</button></div>`;
  $("#all").onclick = () => playAll(p);
  $("#go").onclick = () => runRecall(recitable(p).map((i) => ({ no, i, cue })), {
    title: `复习 ${pad(no)}`, back: `#/review/${no}?lv=${lv}`,
    onDone: (res) => {
      const stuck = res.filter((x) => !x.ok).map((x) => x.i);
      (g.reviews ||= []).push({ at: Date.now(), day: pl.n, lv, stuck });
      for (const i of stuck) addStuck(no, i);
      if (due) S.done[pl.n] = [...new Set([...(S.done[pl.n] || []), no])];
      touch(no); save();
      recallDone(`复习完了 · ${pad(no)} ${esc(p.title)}`, res);
    },
  });
}

// 卡句本
function viewCards() {
  const all = Object.entries(S.cards).filter(([k]) => byNo(k.split(":")[0]));
  const due = dueCards();
  const rows = all.sort((a, b) => a[1].due.localeCompare(b[1].due)).map(([k, c]) => { const [no, i] = k.split(":").map(Number); const p = byNo(no); return `<div class="line card-row" data-no="${no}" data-i="${i}">
    <div class="tx"><div class="ja" lang="ja">${esc(p.sents[i].ja)}</div><div class="muted small">${pad(no)} ${esc(p.title)} · 第 ${i + 1} 句 · 第 ${c.box + 1} 级 · ${c.due <= dkey() ? "今天到期" : `${c.due.slice(5)} 再考`}</div></div></div>`; }).join("");
  main().innerHTML = `<div class="rhead"><h1>卡句本</h1><span class="muted">${all.length} 句 · 今天到期 ${due.length} 句</span></div>
    <p class="muted">复习、通篇背、抽查时卡住的句子都在这里。隔 1、2、4、7、15、30 天再考：记得就升一级，卡了就回到明天。</p>
    ${due.length ? `<div class="ctrl"><button class="u-btn lg" id="go">考到期的 ${due.length} 句 ${I.next}</button></div>` : all.length ? `<div class="u-card pad muted">今天没有到期的句子。</div>` : ""}
    ${all.length ? `<details ${due.length ? "" : "open"}><summary class="muted">全部 ${all.length} 句（点一下听）</summary><div class="lines">${rows}</div></details>` : `<div class="empty">还没有卡住的句子。</div>`}`;
  $$(".card-row").forEach((el) => el.onclick = () => playSeg(byNo(el.dataset.no), Number(el.dataset.i)));
  if ($("#go")) $("#go").onclick = () => runRecall(shuffle(due).map((k) => { const [no, i] = k.split(":").map(Number); return { no, i, cue: "zh", key: k }; }), {
    title: "卡句本", back: "#/cards",
    onDone: (res) => { for (const x of res) gradeCard(x.key, x.ok); save(); recallDone("卡句本", res); },
  });
}
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// 巩固抽查：从背过的篇目里随机抽 10 句（越久没复习、越常卡的越容易被抽到）
function viewDrill(kind) {
  const order = learnedOrder();
  if (!order.length) { location.hash = "#/today"; return; }
  const pool = [];
  for (const no of order) {
    const g = pg(no), lastR = Math.max(g.learnedAt, ...(g.reviews || []).map((r) => r.at));
    const age = Math.min(30, (Date.now() - lastR) / 864e5);
    for (const i of recitable(byNo(no))) { const c = S.cards[cardKey(no, i)]; pool.push({ no, i, w: 1 + age / 5 + (c ? 2 - Math.min(2, c.box / 2) : 0) }); }
  }
  const pick = [];
  while (pick.length < Math.min(10, pool.length)) {
    const tot = pool.reduce((a, x) => a + x.w, 0); let r = Math.random() * tot;
    const j = pool.findIndex((x) => (r -= x.w) <= 0); pick.push(pool.splice(j < 0 ? 0 : j, 1)[0]);
  }
  const NAME = { zh: "中译日", chain: "接龙", ear: "听前半句" };
  runRecall(pick.map((x) => ({ no: x.no, i: x.i, cue: kind })), {
    title: `抽查 · ${NAME[kind]}`, back: "#/today",
    onDone: (res) => {
      for (const x of res) { S.drills.push([Date.now() + Math.random(), kind, cardKey(x.no, x.i), x.ok ? 1 : 0]); if (!x.ok) addStuck(x.no, x.i); else if (S.cards[cardKey(x.no, x.i)]) gradeCard(cardKey(x.no, x.i), true); }
      save(); recallDone(`抽查 · ${NAME[kind]}`, res, `<div class="ctrl"><a class="u-btn ghost" href="#/drill?k=${kind}&r=${Date.now()}">再抽 10 句</a></div>`);
    },
  });
}

// ---------- 记录 ----------
function viewStats() {
  const order = learnedOrder();
  const reviews = Object.values(S.passages).reduce((a, x) => a + (x.reviews || []).length, 0);
  const last30 = S.drills.filter((e) => e[0] > Date.now() - 30 * 864e5), acc = last30.length ? Math.round(last30.filter((e) => e[3]).length / last30.length * 100) : null;
  const weeks = 12, start = new Date(); start.setDate(start.getDate() - (weeks * 7 - 1) - ((start.getDay() + 6) % 7 === 6 ? 0 : 0));
  const cells = []; for (let i = 0; i < weeks * 7; i++) { const d = new Date(start); d.setDate(start.getDate() + i); const n = S.days[dkey(d)] || 0; cells.push(`<i title="${dkey(d)} · ${n}" class="h${n ? Math.min(4, 1 + Math.floor(n / 15)) : 0}"></i>`); }
  const lv = [0, 0, 0, 0, 0, 0]; for (const p of C) lv[mastery(p.no)]++;
  main().innerHTML = `<div class="rhead"><h1>记录</h1></div>
    <div class="statgrid">
      <div class="u-card stat"><b class="num">${order.length}<small>/${C.length}</small></b><span>篇背下来</span></div>
      <div class="u-card stat"><b class="num">${reviews}</b><span>次复习</span></div>
      <div class="u-card stat"><b class="num">${Object.keys(S.cards).length}</b><span>句在卡句本（到期 ${dueCards().length}）</span></div>
      <div class="u-card stat"><b class="num">${acc == null ? "—" : acc + "%"}</b><span>近 30 天抽查记得</span></div></div>
    <h2>最近 12 周</h2><div class="heat">${cells.join("")}</div>
    <h2>掌握程度</h2>
    <div class="u-card pad mastery">${["没开始", "精读过", "背下来", "复习 1 次", "复习 2 次", "复习 3 次 · 牢固"].map((n, i) => `<div><span>${n}</span><div class="u-bar"><i style="width:${(lv[i] / C.length) * 100}%"></i></div><b class="num">${lv[i]}</b></div>`).join("")}</div>`;
}

// ---------- 同步设置 ----------
function viewSync() {
  const c = ghCfg();
  const st = !canSync() ? "还没设置" : sync.state === "error" ? `出错：${esc(sync.error)}` : sync.state === "ok" ? `已同步（${new Date(sync.at).toLocaleTimeString("zh-CN")}）` : sync.state === "syncing" ? "同步中…" : "等待同步";
  main().innerHTML = `<a class="back" href="#/today">${I.back} 今天</a><div class="rhead"><h1>同步与设备</h1></div>
    <div class="u-card pad"><b>学习记录同步</b><div class="muted">状态：${st}</div>
    ${ENV.local ? `<p class="muted">电脑上用本机的 GitHub 登录（gh）同步到私有仓库 <code>${DEFAULT_REPO}</code> 的 progress 分支，手机上填令牌后看到的是同一份记录。</p>`
      : `<p class="muted">内容（原文、讲解、音频）和学习记录都在你的私有仓库里，要一个只能访问这个仓库的令牌：GitHub → Settings → Developer settings → Fine-grained tokens → 新建，Repository access 只选 <code>${DEFAULT_REPO}</code>，权限 Contents 选 Read and write。令牌只存在这台设备的浏览器里。</p>
      <form id="tok" class="form"><input class="u-input" name="repo" value="${esc(c?.repo || DEFAULT_REPO)}" placeholder="仓库"><input class="u-input" name="token" type="password" value="${esc(c?.token || "")}" placeholder="github_pat_…" autocomplete="off"><button class="u-btn">测试并保存</button>${c ? `<button class="u-btn ghost" type="button" id="forget">删除令牌</button>` : ""}</form>`}
    ${canSync() ? `<div class="ctrl"><button class="u-btn ghost" id="now">${I.cloud} 立即同步</button></div>` : ""}</div>
    ${!ENV.local && c ? `<div class="u-card pad"><b>离线背</b><div class="muted">把 28 篇的音频（约 23 MB）先下到这台设备，路上没网也能听。</div><div class="ctrl"><button class="u-btn ghost" id="pre">${I.download} 下载全部音频</button><button class="u-btn ghost" id="clr">清除缓存</button></div></div>` : ""}
    <div class="u-card pad muted small">手机上建议用浏览器的分享菜单「添加到主屏幕」，打开就像一个 App。</div>`;
  if ($("#now")) $("#now").onclick = async () => { await doSync(); viewSync(); };
  if ($("#tok")) $("#tok").onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    setGhCfg({ repo: f.get("repo").trim() || DEFAULT_REPO, token: f.get("token").trim() });
    try { const name = await testToken(); toast("连上了：" + name); await boot(true); }
    catch (err) { toast(err.message); }
  };
  if ($("#forget")) $("#forget").onclick = () => { setGhCfg(null); clearContentCache(); toast("令牌已删除"); viewSync(); };
  if ($("#pre")) $("#pre").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; await prefetchAll(C, (i, n) => { b.innerHTML = `${spin} ${i}/${n}`; }); b.innerHTML = `${I.check} 都下好了`; };
  if ($("#clr")) $("#clr").onclick = async () => { await clearContentCache(); toast("缓存已清除，下次打开重新下载"); };
}

// ---------- 键盘 ----------
document.addEventListener("keydown", (e) => {
  if (/TEXTAREA|INPUT/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return;
  const click = (id) => { const b = $(id); if (!b) return false; e.preventDefault(); b.click(); return true; };
  if (e.key === " ") click("#rpl") || click("#pl");
  else if (e.key === "Enter") click("#rshow") || click("#rok") || click("#toHide") || click("#toCheck") || click("#ok") || click("#snowOk");
  else if (e.key.toLowerCase() === "x") click("#rng");
  else if (e.key.toLowerCase() === "h") click("#hint");
  else if (e.key.toLowerCase() === "r") click("#again");
});

// ---------- 启动 ----------
async function boot(fromSync) {
  await detectEnv();
  document.body.classList.toggle("is-local", ENV.local);
  if (ENV.local) { $("#aiSlot").innerHTML = `<span data-jp-ai data-desc="精读讲解、拆解句子、运用造句的批改，都用这里选的 AI。线上版没有 AI。"></span>`; $("#home").hidden = false; }
  if (!ENV.local && !ghCfg()) { S = S || { passages: {}, done: {}, cards: {}, drills: [], days: {} }; renderNav(); location.hash = "#/sync"; viewSync(); return; }
  try { C = await loadContent(); }
  catch (e) { main().innerHTML = `<div class="u-card pad">内容读不到：${esc(e.message)}<div class="ctrl"><a class="u-btn" href="#/sync">去检查同步设置</a></div></div>`; S ||= { passages: {}, done: {}, cards: {}, drills: [], days: {} }; renderNav(); return; }
  S = await loadLocalState();
  if (fromSync || !location.hash || location.hash === "#/sync") location.hash = "#/today";
  route();
  if (canSync()) doSync();
}
setInterval(() => { if (canSync() && document.visibilityState === "visible") doSync(); }, 5 * 60_000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && canSync() && S) doSync(); });
boot();
