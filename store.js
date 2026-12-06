// 数据层：内容（原文 / 精读讲解 / 音频）和学习记录。
// - 电脑上（本地服务 ./start.sh）：内容走本地 /api；学习记录存本机文件，并通过本机 gh 登录同步到 GitHub；AI 可用。
// - 手机 / 其他设备（GitHub Pages 线上版）：内容用令牌从私有仓库读取（缓存在本机，离线也能背），
//   学习记录同步到私有仓库 progress 分支的 progress.json；没有 AI。
export const ENV = { local: false, ai: false };
export const DEFAULT_REPO = "logitlong/beisong-study";
const CONTENT_REF = "main", PROGRESS_REF = "progress", PROGRESS_FILE = "progress.json";
const K = { cfg: "beisong.gh", state: "beisong.state", sha: "beisong.contentSha" };
const CACHE = "beisong-content-v1";

export async function detectEnv() {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
    try { const h = await fetch("/api/health").then((r) => r.json()); ENV.local = true; ENV.ai = !!h.ai; } catch {}
  }
  return ENV;
}

// ---------- 令牌（只在线上版用；本地版走本机 gh 登录） ----------
export function ghCfg() { try { const c = JSON.parse(localStorage.getItem(K.cfg)); return c?.token ? c : null; } catch { return null; } }
export function setGhCfg(c) { try { c ? localStorage.setItem(K.cfg, JSON.stringify(c)) : localStorage.removeItem(K.cfg); } catch {} remoteSha = null; }
export const canSync = () => ENV.local || !!ghCfg();

async function gh(path, opts = {}) {
  const c = ghCfg();
  if (!c) throw new Error("没有设置令牌");
  const r = await fetch(`https://api.github.com/repos/${c.repo || DEFAULT_REPO}${path ? `/${path}` : ""}`, {
    ...opts, cache: "no-store",
    headers: { Authorization: `Bearer ${c.token}`, "X-GitHub-Api-Version": "2022-11-28", Accept: opts.accept || "application/vnd.github+json", ...(opts.body ? { "Content-Type": "application/json" } : {}) },
  });
  if (r.status === 401) throw new Error("令牌无效或已过期（401）");
  if (r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0") throw new Error("GitHub 请求太频繁，稍后再试");
  return r;
}
export async function testToken() {
  const r = await gh("");
  if (r.status === 404) throw new Error("找不到仓库（仓库名写错，或令牌没有这个仓库的权限）");
  if (!r.ok) throw new Error(`GitHub 返回 ${r.status}`);
  const j = await r.json();
  if (!j.permissions?.push) throw new Error("令牌只有读取权限，需要 Contents: Read and write");
  return j.full_name;
}
const b64enc = (s) => { const b = new TextEncoder().encode(s); let o = ""; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o); };
const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

// 私有仓库里的内容文件，缓存在本机（Cache Storage）。每次打开先看 main 的最新提交：变了就清掉文字缓存（音频不变就留着）
let freshP = null;
async function syncContentCache() {
  const r = await gh(`commits/${CONTENT_REF}`, { accept: "application/vnd.github.sha" });
  if (!r.ok) return;
  const sha = (await r.text()).trim();
  if (!/^[0-9a-f]{40}$/.test(sha) || localStorage.getItem(K.sha) === sha) return;
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys()) if (!/\.m4a$/.test(req.url)) await cache.delete(req);
  localStorage.setItem(K.sha, sha);
}
async function repoFile(file, as) {
  await (freshP ||= syncContentCache().catch(() => {}));
  const key = `https://beisong.cache/${file}`;
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(key); if (hit) return as === "blob" ? hit.blob() : hit.text(); } catch {}
  const r = await gh(`contents/${file.split("/").map(encodeURIComponent).join("/")}?ref=${CONTENT_REF}`, { accept: "application/vnd.github.raw+json" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`读取 ${file} 失败（${r.status}）`);
  const blob = await r.blob();
  try { await cache?.put(key, new Response(blob)); } catch {}
  return as === "blob" ? blob : blob.text();
}
export async function clearContentCache() { try { await caches.delete(CACHE); localStorage.removeItem(K.sha); } catch {} }

// ---------- 内容 ----------
// content = [{ no, bv, topic, beiwai, title, dur, sents:[{ja, s, e, narr}], notes:[…校对记录], study: {summary, sents:[{zh, words, point}], use:[…]} }]
export async function loadContent() {
  if (ENV.local) return fetch("/api/content").then((r) => r.json());
  const t = await repoFile("data/content.json", "text");
  if (!t) throw new Error("私有仓库里没有 data/content.json");
  return JSON.parse(t);
}
const audioUrls = {};
export async function audioUrl(bv) {
  if (ENV.local) return `/audio/${bv}.m4a`;
  if (audioUrls[bv]) return audioUrls[bv];
  const blob = await repoFile(`data/audio/${bv}.m4a`, "blob");
  return blob ? (audioUrls[bv] = URL.createObjectURL(new Blob([blob], { type: "audio/mp4" }))) : null;
}
// 把全部音频先下载到本机（路上没网也能背）
export async function prefetchAll(content, onStep) {
  let i = 0;
  for (const p of content) { await audioUrl(p.bv).catch(() => {}); onStep?.(++i, content.length); }
}

// ---------- 学习记录 ----------
// S = { passages: {no: {read, sentOk:{i:t}, learnedAt, reviews:[{at, day, lv, stuck:[i]}], uses:{expr:{text,fix,why,ok,at}}, t}},
//       done: {天数: [no]}, cards: {"no:i": {box, due, t, hist:[[at, 1|0]]}}, drills: [[at, kind, "no:i", 1|0]], days: {日期: 次数}, resetAt }
export function norm(s) {
  s ||= {};
  s.passages ||= {}; s.done ||= {}; s.cards ||= {}; s.drills ||= []; s.days ||= {};
  return s;
}
export async function loadLocalState() {
  let s = null;
  if (ENV.local) { try { s = await fetch("/api/progress").then((r) => r.json()); } catch {} }
  else { try { s = JSON.parse(localStorage.getItem(K.state)); } catch {} }
  return norm(s);
}
export function writeLocalState(S) {
  if (ENV.local) { const body = JSON.stringify(S); return fetch("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: body.length < 60000 }).catch(() => {}); }
  try { localStorage.setItem(K.state, JSON.stringify(S)); } catch {}
}

// 合并两台设备的记录：每篇、每张卡片各取较新的那份；复习记录、抽查记录取并集
export function merge(a, b) {
  a = norm(structuredClone(a)); b = norm(structuredClone(b));
  const R = Math.max(a.resetAt || 0, b.resetAt || 0);
  const keep = (t) => !R || (t || 0) > R;
  const out = { passages: {}, done: {}, cards: {}, drills: [], days: {}, resetAt: R || undefined };
  for (const no of new Set([...Object.keys(a.passages), ...Object.keys(b.passages)])) {
    const x = a.passages[no], y = b.passages[no];
    const newer = !x ? y : !y ? x : (y.t || 0) > (x.t || 0) ? y : x;
    if (!keep(newer.t)) continue;
    const seen = new Set();
    const reviews = [...(x?.reviews || []), ...(y?.reviews || [])].filter((r) => keep(r.at) && !seen.has(r.at) && seen.add(r.at)).sort((p, q) => p.at - q.at);
    out.passages[no] = { ...newer, reviews };
  }
  for (const src of [a.done, b.done]) for (const [d, nos] of Object.entries(src)) out.done[d] = [...new Set([...(out.done[d] || []), ...nos])];
  for (const k of new Set([...Object.keys(a.cards), ...Object.keys(b.cards)])) {
    const x = a.cards[k], y = b.cards[k];
    const c = !x ? y : !y ? x : (y.t || 0) > (x.t || 0) ? y : x;
    if (keep(c.t)) out.cards[k] = c;
  }
  const seen = new Set();
  out.drills = [...a.drills, ...b.drills].filter((e) => keep(e[0]) && !seen.has(e[0] + e[2]) && seen.add(e[0] + e[2])).sort((p, q) => p[0] - q[0]).slice(-3000);
  for (const src of [a.days, b.days]) for (const [d, n] of Object.entries(src)) out.days[d] = Math.max(out.days[d] || 0, n);
  if (R) for (const d of Object.keys(out.days)) if (Date.parse(d + "T23:59:59") < R) delete out.days[d];
  return out;
}

// ---------- 同步到 GitHub（progress 分支的 progress.json） ----------
let remoteSha = null;
export const sync = { state: "off", at: 0, error: "", onChange: () => {} };
function setSync(state, error = "") { sync.state = state; sync.error = error; if (state === "ok") sync.at = Date.now(); sync.onChange(); }

async function pullRemote() {
  if (ENV.local) { // 本地版：本机服务用 gh 登录去读
    const r = await fetch("/api/remote");
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || "读取线上记录失败");
    remoteSha = j.sha || null;
    return j.state || null;
  }
  const r = await gh(`contents/${PROGRESS_FILE}?ref=${PROGRESS_REF}`);
  if (r.status === 404) { remoteSha = null; return null; }
  if (!r.ok) throw new Error(`读取学习记录失败（${r.status}）`);
  const j = await r.json();
  remoteSha = j.sha;
  let text = j.content ? b64dec(j.content) : "";
  if (!text && j.size) text = b64dec((await gh(`git/blobs/${j.sha}`).then((x) => x.json())).content);
  return text ? JSON.parse(text) : null;
}
async function pushRemote(S) {
  if (ENV.local) {
    const r = await fetch("/api/remote", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sha: remoteSha, state: S }) });
    const j = await r.json();
    if (r.status === 409) return "conflict";
    if (!r.ok) throw new Error(j.error || "上传失败");
    remoteSha = j.sha; return "ok";
  }
  const body = { message: `学习记录 ${new Date().toLocaleString("zh-CN")}`, content: b64enc(JSON.stringify(S)), branch: PROGRESS_REF };
  if (remoteSha) body.sha = remoteSha;
  const r = await gh(`contents/${PROGRESS_FILE}`, { method: "PUT", body: JSON.stringify(body) });
  if (r.status === 409 || r.status === 422) return "conflict";
  if (r.status === 404) throw new Error("仓库里没有 progress 分支");
  if (!r.ok) throw new Error(`上传学习记录失败（${r.status}）`);
  remoteSha = (await r.json()).content.sha;
  return "ok";
}
// 比较用：键排好序再序列化，免得只是顺序不同也上传一次
const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
let busy = null;
export function syncNow(getS, setS) {
  if (!canSync()) { setSync("off"); return Promise.resolve(false); }
  if (busy) return busy.then(() => syncNow(getS, setS));
  busy = (async () => {
    setSync("syncing");
    try {
      for (let i = 0; i < 3; i++) {
        const remote = await pullRemote();
        const local = getS();
        const merged = remote ? merge(local, remote) : norm(local);
        const changedLocal = canon(merged) !== canon(local);
        if (changedLocal) setS(merged);
        if (remote && canon(merged) === canon(norm(remote))) { setSync("ok"); return changedLocal; }
        if ((await pushRemote(merged)) === "ok") { setSync("ok"); return changedLocal; }
      }
      throw new Error("同步冲突，稍后会再试");
    } catch (e) { setSync("error", e.message); return false; }
    finally { busy = null; }
  })();
  return busy;
}
