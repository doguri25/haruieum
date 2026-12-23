// ============================================================
// 연산 대결 (3.20.0) — 화면 전체 창 #math. 학생이 QR 로 들어와 자기 기기에서 문제를 풀고, 맞힌 만큼 칠판의 캐릭터가 풍선을 타고 위로 올라감
//  - 난이도는 반 전체에 하나를 정하고, 필요한 학생만 다르게. 누가 어떤 난이도인지는 놀이하는 동안 칠판에 나오지 않음
//  - 맞힌 개수가 같으면 개인 점수가 높은 학생이 앞섬. 난이도가 달라도 저마다 겨룰 수 있게 '자기 기록' 도 셈
//  - 문제는 학생 기기가 만듦. 인터넷으로는 난이도 번호와 개수만 오감 (math-sim.ts · game-proto.ts)
//  - 저장: "sb.math" (반마다 따로) { level, limit, lv: { 번호: 난이도 }, last: { 번호: [난이도, 시간, 개수] }, best: { 번호: { "난이도-시간": 개수 } } }
// ============================================================
import { hitsOf, MATH, packCount, packLimit } from "./game-proto";
import { everyone, GameRoom, type Kid, plain, quitButton } from "./game-room";
import { calm, play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { FASTEST, GROUPS, levelOf, LEVELS, LIMITS, ORDER, ranks } from "./math-sim";
import { BANDS, bigText, CHARS, CLAY, charURL, label, putChar, star } from "./race-art";
import { addPerson, giftBar, giftPoint } from "./score";
import { storage } from "./storage";

const KEY = "sb.math", TOPS = [10, 20, 30, 50, 80, 120, 200];
type Phase = "setup" | "levels" | "lobby" | "play" | "result";
interface Save { level: number; limit: number; lv: Record<string, number>; last: Record<string, [number, number, number]>; best: Record<string, Record<string, number>> }
/** base: 다른 기기로 바꿔 앉기 전까지 맞힌 개수. up: 그림에서의 높이. hot: 잇달아 맞히는 중 */
interface Man extends Kid { level: number; right: number; base: number; up: number; hot: boolean; rank: number; record: boolean }

let g: Stage, ui: HTMLElement, room: GameRoom, st: Save, phase: Phase = "setup", men: Man[] = [], serial = 0, goAt = 0, limit = 120, since = 0, beat = -1, scored = false, starting = false, brush = -1, whole = false, top = TOPS[0], kids: Kid[] = [];

const obj = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, any>) : {});
function load(): Save {
  let s: Record<string, any> = {}; try { s = obj(JSON.parse(storage.getItem(KEY) || "{}")); } catch { /* 처음부터 */ }
  return { level: levelOf(s.level), limit: LIMITS.includes(s.limit) ? s.limit : 120, lv: Object.fromEntries(Object.entries(obj(s.lv)).filter(([, v]) => levelOf(v, -1) >= 0)), last: Object.fromEntries(Object.entries(obj(s.last)).filter(([, v]) => Array.isArray(v) && v.length === 3)) as Save["last"], best: obj(s.best) };
}
const save = () => storage.setItem(KEY, JSON.stringify(st));
const go = (p: Phase) => { phase = p; g.phase = p; since = 0; if (g.isOpen && g.w && p !== "play" && p !== "result") draw(0); }, time = () => (room.net!.now() - goAt) / 1000;
const mine = (n: number) => st.lv[n] ?? st.level, odd = () => kids.filter((k) => st.lv[k.n] !== undefined && st.lv[k.n] !== st.level).length;

// ---------------------------------------------------------------- 준비 · 학생마다 난이도
const chips = (act: string, on: number) => `<div class="mt-levels">${GROUPS.map((name, i) => `<p>${name}</p><div role="group" aria-label="${name}">${ORDER.filter((k) => LEVELS[k].group === i).map((k) => `<button type="button" data-${act}="${k}" aria-pressed="${k === on}">${LEVELS[k].name}</button>`).join("")}</div>`).join("")}</div>`;
function setup() {
  kids = everyone(); go("setup"); const n = odd(), here = room.code ? room.joined().length : 0; // 들어온 학생은 준비 화면으로 와도 그대로 (3.20.1)
  ui.innerHTML = `<div class="tg-setup mt-setup"><div class="rc-head"><h2>연산 대결</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="연산 대결 닫기"><i data-lucide="x"></i></button></div>
    ${chips("level", st.level)}
    <div class="tg-foot"><div class="tg-opts"><div class="rc-opt"><span>푸는 시간</span><span class="mt-time" role="group" aria-label="푸는 시간">${LIMITS.map((s) => `<button type="button" data-limit="${s}" aria-pressed="${s === st.limit}">${s / 60}분</button>`).join("")}</span></div>
      <button type="button" class="rc-btn mt-each" data-do="levels"><i data-lucide="sliders-horizontal"></i>학생마다 다르게${n ? ` (${n}명)` : ""}</button></div><div class="mt-start">${here ? `<button type="button" class="rc-btn" data-do="quit"><i data-lucide="qr-code"></i>QR 다시 보기</button>` : ""}<button type="button" class="rc-go" data-do="${here ? "netgo" : "go"}"><b>${here ? "시작!" : "QR 띄우기"}</b>${here ? `<small>${here}명이 들어와 있어요</small>` : ""}</button></div></div>
    <p class="tg-tip">학생이 자기 기기에서 풀고, 맞힌 만큼 칠판에서 위로 올라가요. 맞힌 개수가 같으면 개인 점수가 높은 학생이 앞서요.</p></div>`; icons();
}
function levels() {
  go("levels"); const keep = ui.querySelector(".mt-kids")?.scrollTop ?? 0;
  const card = (k: Kid) => { const own = st.lv[k.n] !== undefined && st.lv[k.n] !== st.level, was = st.last[k.n]; return `<button type="button" data-kid="${k.n}" class="${own ? "is-own" : ""}"><b>${esc(k.name)}</b><span>${LEVELS[mine(k.n)].name}</span><small>${was && was[0] === mine(k.n) ? `지난번 ${was[1] / 60}분에 ${was[2]}문제` : ""}</small></button>`; };
  ui.innerHTML = `<div class="rc-sheet mt-sheet"><div class="rc-head"><h2>학생마다 난이도</h2><button type="button" class="rc-x" data-do="setup" title="돌아가기" aria-label="준비 화면으로 돌아가기"><i data-lucide="x"></i></button></div>
    <p class="mt-how">${brush < 0 ? "난이도를 고르고 학생을 눌러요. 정하지 않은 학생은 모두 " : `<b>${LEVELS[brush].name}</b>로 할 학생을 눌러요. 한 번 더 누르면 `}<b>${LEVELS[st.level].name}</b>${brush < 0 ? "이에요" : "로 돌아가요"}</p>
    ${chips("brush", brush)}
    <div class="mt-kids" role="group" aria-label="학생">${kids.map(card).join("") || "<p>학생 명렬표에 이름을 적으면 여기에 나와요</p>"}</div>
    <div class="tg-foot"><div class="tg-how"><button type="button" class="rc-btn" data-do="plain"${odd() ? "" : " disabled"}>모두 똑같이</button><span>놀이하는 동안에는 누가 어떤 난이도인지 칠판에 나오지 않아요</span></div><button type="button" class="rc-go" data-do="setup"><b>다 했어요</b></button></div></div>`; icons();
  ui.querySelector(".mt-kids")!.scrollTop = keep;
}

// ---------------------------------------------------------------- 풀기
/** 새로 앉은 기기를 짝지음. 놀이가 시작된 뒤에 들어온 학생은 다음 판부터 */
function gather(all: boolean) {
  for (const j of room.joined()) { const m = men.find((x) => x.n === j.n); if (m) { if (m.uid !== j.uid) { m.uid = j.uid; m.base = m.right; } m.char = j.char; } else if (all) men.push({ ...j, level: mine(j.n), right: 0, base: 0, up: 0, hot: false, rank: 0, record: false }); }
  men.sort((a, b) => a.n - b.n);
}
async function start() {
  if (starting) return; men = []; gather(true); if (!men.length) { room.back(); return; } beat = -1; scored = whole = false; top = TOPS[0]; limit = st.limit;
  const ticket = room.ticket, at = room.net!.now() + 4000, r = room.next(); starting = true;
  try { await room.send({ r, p: "go", seed: packLimit(limit), go: at, b: Object.fromEntries(men.map((m) => [m.n, packCount(m.level)])) }); }
  catch { if (ticket === room.ticket) { room.cancel(r); go("play"); goAt = Infinity; plain(ui, "시작 신호를 보내지 못했어요", "인터넷이 끊겼는지 확인해요.", `<button type="button" class="rc-btn is-main" data-do="again">다시 시작</button>`, quitButton("quit", "대기실로")); } return; } finally { starting = false; }
  if (ticket !== room.ticket) return; serial = r; goAt = at; go("play");
  ui.innerHTML = `${quitButton("quit")}<div class="mt-hud"><b class="tg-sec" aria-hidden="true">${limit}</b></div><p class="mt-sum" role="status">모두 <b>0</b>문제</p>`; icons();
}
/** 학생들이 보낸 개수. 손으로 풀 수 있는 빠르기를 넘으면 거기까지만 셈 */
function absorb() {
  if (phase !== "play" || goAt === Infinity) return; gather(false); const most = Math.floor(FASTEST * Math.max(0, Math.min(limit, time()) + 0.5)) + 1;
  for (const m of men) { const r = room.data?.run?.[m.uid!]; if (!r || r.r !== serial) continue; const k = Math.min(199, most, m.base + hitsOf(r.x)); if (k > m.right) m.right = k; m.hot = r.k === 2; }
}
const total = () => men.reduce((a, m) => a + m.right, 0);
function finish() {
  absorb(); const v = ranks(men); men.forEach((m, i) => {
    m.rank = v[i]; const k = `${m.level}-${limit}`, b = (st.best[m.n] = obj(st.best[m.n])), old = Number(b[k]) || 0; m.record = old > 0 && m.right > old; if (m.right > old) b[k] = m.right; if (m.right) st.last[m.n] = [m.level, limit, m.right];
  }); save();
  void room.send({ r: serial, p: "end", seed: packLimit(limit), b: Object.fromEntries(men.map((m) => [m.n, packCount(m.right)])) }, Object.fromEntries(men.map((m) => [m.n, Math.min(99, m.rank)]))).catch(() => undefined);
  go("result"); play([[523, 0, 0.18], [659, 0.16, 0.18], [784, 0.32, 0.18], [1047, 0.48, 0.5]]); result();
}
function result() {
  const best = men.filter((m) => m.right && m.rank <= 5).sort((a, b) => a.rank - b.rank || a.n - b.n), v = whole ? men : best, broke = men.filter((m) => m.record);
  ui.innerHTML = `<div class="rc-result mt-result"><h2>모두 ${total()}문제를 맞혔어요</h2>
    <h3>${whole ? "번호 순서대로" : best.length ? "많이 맞힌 친구" : "다음에는 더 많이 풀어 봐요"}</h3><ol class="rc-list">${v.map((m) => `<li class="${!whole && m.rank === 1 ? "is-top" : ""}"><i>${whole ? m.n : m.rank}</i><img src="${charURL(m.char, m.band)}" alt=""><b>${esc(m.name)}</b><small>${m.right}문제${m.record ? ", 새 기록" : ""}</small></li>`).join("")}</ol>
    ${broke.length ? `<p class="mt-broke"><b>자기 기록을 깬 친구</b> ${broke.map((m) => esc(m.name)).join(", ")}</p>` : ""}
    ${total() ? giftBar("개인", [["gift", "1등만 #점"], ...(broke.length ? [["gift-new", "기록 깬 친구 #점"] as [string, string]] : []), ["gift-all", "모두 #점"]]) : ""}
    <div class="rc-row"><button type="button" class="rc-btn" data-do="whole">${whole ? "많이 맞힌 순서로" : "모두의 기록 보기"}</button><button type="button" class="rc-btn" data-do="setup">준비 화면으로</button><button type="button" class="rc-btn" data-do="close">닫기</button><button type="button" class="rc-btn is-main" data-do="rematch">한 번 더</button></div></div>`; icons();
  if (scored) ui.querySelector(".ox-gift")?.remove(); ui.querySelector<HTMLElement>(whole ? '[data-do="whole"]' : ".is-main")?.focus();
}
function gift(kind: string) {
  if (scored) return; scored = true; const who = men.filter((m) => (kind === "gift" ? m.right && m.rank === 1 : kind === "gift-new" ? m.record : m.right)), v = giftPoint(); addPerson(Object.fromEntries(who.map((m) => [m.n, v])), "연산 대결", "calculator");
  ui.querySelector(".ox-gift")!.innerHTML = `<span role="status">${kind === "gift" ? "1등" : kind === "gift-new" ? "기록을 깬 친구" : "문제를 맞힌 친구"} ${who.length}명에게 ${v}점씩 더했어요. 점수판에서 되돌릴 수 있어요</span>`;
}

// ---------------------------------------------------------------- 그리기: 번호 차례로 한 줄씩. 아래가 0문제, 위로 갈수록 많이 맞힘
const LAND = 0.85;
function field(q: CanvasRenderingContext2D) {
  const { w, h } = g, base = h * LAND, s = q.createLinearGradient(0, 0, 0, base); s.addColorStop(0, "#5fb0ea"); s.addColorStop(0.55, "#a9dcf6"); s.addColorStop(1, "#eaf8fb"); q.fillStyle = s; q.fillRect(0, 0, w, h);
  const cloud = (x: number, y: number, r: number) => { q.fillStyle = "rgba(255,255,255,.7)"; for (const [a, b, k] of [[0, 0, 1], [0.95, -0.35, 1.25], [1.95, -0.05, 0.95]]) { q.beginPath(); q.arc(x + a * r, y + b * r, k * r, 0, 7); q.fill(); } }; cloud(w * 0.1, h * 0.3, h * 0.045); cloud(w * 0.72, h * 0.24, h * 0.05); cloud(w * 0.4, h * 0.47, h * 0.036); cloud(w * 0.86, h * 0.55, h * 0.04);
  const hill = (col: string, a: number, b: number, f: number, o: number) => { q.fillStyle = col; q.beginPath(); q.moveTo(0, base + 2); for (let i = 0; i <= 40; i++) q.lineTo((w * i) / 40, base - h * (a + b * Math.sin(i * f + o))); q.lineTo(w, base + 2); q.fill(); }; hill("#b5e0b0", 0.075, 0.03, 0.42, 0); hill("#8fd08a", 0.035, 0.016, 0.62, 2);
  q.fillStyle = CLAY[0]; q.fillRect(0, base, w, h - base); q.fillStyle = "rgba(255,255,255,.88)"; q.fillRect(0, base, w, 5);
}
/** 풍선을 잡고 뜬 캐릭터 하나. (x, y) 는 발끝 */
function flyer(m: { char: string; band: string; hot?: boolean }, x: number, y: number, ch: number, br: number, up: boolean, text: string) {
  const c = g.c, by = y - ch * 1.1 - br * 1.3; c.strokeStyle = "#5b4636"; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x, y - ch * 0.62); c.lineTo(x, by + br); c.stroke();
  c.fillStyle = m.band; c.beginPath(); c.moveTo(x - br * 0.18, by + br * 1.18); c.lineTo(x + br * 0.18, by + br * 1.18); c.lineTo(x, by + br * 0.9); c.fill(); c.strokeStyle = "#3d2b20"; c.lineWidth = 2; c.beginPath(); c.arc(x, by, br, 0, 7); c.fill(); c.stroke();
  if (!text) { c.fillStyle = "rgba(255,255,255,.5)"; c.beginPath(); c.ellipse(x - br * 0.36, by - br * 0.38, br * 0.2, br * 0.3, 0.6, 0, 7); c.fill(); }
  putChar(c, m.char, m.band, up ? "happy" : "stand", 0.25, x, y, ch, g.dpr); if (m.hot) star(c, x + br * 0.82, by - br * 0.72, br * 0.58, "#ffd43b"); if (!text) return;
  c.font = `${br * 1.15}px Jua, "Nanum Gothic", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.lineWidth = br * 0.28; c.strokeStyle = "#3d2b20"; c.strokeText(text, x, by + br * 0.06); c.fillStyle = "#fff"; c.fillText(text, x, by + br * 0.06);
}
/** 준비 화면 뒤의 멈춘 그림 */
const DEMO = [0.33, 0.24, 0.41, 0.29, 0.22, 0.37, 0.27];
function draw(dt: number) {
  if (!g?.w) return; const { w, h, c } = g; since += dt; if (phase === "result") { g.cheer(men.filter((m) => m.right && m.rank <= 3).sort((a, b) => a.rank - b.rank).slice(0, 24), since); return; }
  g.backdrop(field); if (phase === "setup") { DEMO.forEach((y, i) => flyer({ char: CHARS[i].id, band: BANDS[i] }, w * (0.1 + i * 0.133), h * y, h * 0.13, h * 0.036, true, "")); return; } if (phase !== "play" || goAt === Infinity || !men.length) return;
  const t = time(), still = calm(), n = men.length; step(t); if (phase !== "play") return;
  const side = w * 0.055, cw = Math.min((w - side * 2) / n, h * 0.22), x0 = w / 2 - (cw * (n - 1)) / 2, base = h * LAND, ch = Math.min(cw * 1.2, h * 0.16), br = Math.min(cw * 0.42, h * 0.045), tall = ch * 1.1 + br * 2.5, high = base - h * 0.13 - tall;
  // 맨 앞이 꼭대기에 닿으면 눈금이 촘촘해지며 더 높은 하늘이 보임
  const lead = Math.max(...men.map((m) => m.right)), want = TOPS.find((k) => lead <= k * 0.94) ?? 200; top = still || !dt ? want : top + (want - top) * Math.min(1, dt * 3); const y = (k: number) => base - (k / top) * high;
  const gap = top <= 34 ? 5 : top <= 90 ? 10 : 20, fs = h * 0.03; for (let k = gap; k <= top + 0.01; k += gap) { const yy = y(k); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = k % (gap * 2) ? 2 : 4; c.setLineDash([12, 12]); c.beginPath(); c.moveTo(side, yy); c.lineTo(w - side, yy); c.stroke(); c.setLineDash([]); for (const x of [side * 0.52, w - side * 0.52]) label(c, String(k), x, yy, fs, "#2b4a63", "rgba(255,255,255,.85)"); }
  // 이름은 땅에. 좁으면 두 줄로 엇갈려 씀
  const wide = Math.max(3, ...men.map((m) => m.name.length)) + 0.9, two = cw / wide < h * 0.03 && n > 1, ns = Math.min(h * 0.04, (cw * (two ? 2 : 1) * 0.98) / wide), ny = (i: number) => base + h * (two ? (i % 2 ? 0.108 : 0.045) : 0.07);
  men.forEach((m, i) => { m.up = still || !dt ? m.right : Math.abs(m.right - m.up) < 0.01 ? m.right : m.up + (m.right - m.up) * Math.min(1, dt * 5); const x = x0 + i * cw, yy = y(m.up); c.strokeStyle = "rgba(61,43,32,.32)"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, yy); c.lineTo(x, ny(i)); c.stroke(); });
  men.forEach((m, i) => {
    c.globalAlpha = room.isOn(m) ? 1 : 0.4; flyer(m, x0 + i * cw, y(m.up), ch, br, m.right > 0, String(m.right)); c.globalAlpha = 1;
  });
  men.forEach((m, i) => label(c, m.name, x0 + i * cw, ny(i), ns, room.isOn(m) ? "#3d2b20" : "#6b5444", room.isOn(m) ? "rgba(255,250,240,.96)" : "rgba(226,214,196,.95)"));
  if (t < 0) bigText(c, String(Math.min(3, Math.max(1, Math.ceil(-t)))), w / 2, h * 0.42, h * 0.24, "#ffd43b"); else if (t < 0.9) bigText(c, "시작!", w / 2, h * 0.42, h * 0.18, "#ff6b5e"); else if (t >= limit) bigText(c, "그만!", w / 2, h * 0.42, h * 0.18, "#ff6b5e");
}
function step(t: number) {
  absorb(); const s = ui.querySelector(".tg-sec"), left = Math.max(0, Math.min(limit, Math.ceil(limit - t))), text = String(left); if (s && s.textContent !== text) { s.textContent = text; s.classList.toggle("is-low", left <= 10); } const b = ui.querySelector(".mt-sum b"), sum = String(total()); if (b && b.textContent !== sum) b.textContent = sum;
  const now = t < 0 ? Math.floor(t) : t >= limit ? 9999 : left <= 5 ? 1000 - left : 0; if (now !== beat) { const was = beat; beat = now; if (t < 0) { if (t > -3) play([[523, 0, 0.12]]); } else if (now === 9999) play([[784, 0, 0.18], [784, 0.24, 0.4]]); else if (now) play([[659, 0, 0.08]]); else if (was < 0) play([[1047, 0, 0.35]]); }
  // 마지막에 누른 답이 닿을 때까지 조금 기다림
  if (t >= limit + 1.2) finish();
}

// ---------------------------------------------------------------- 단추 · 여닫기
/** 준비 화면으로. 들어온 학생이 있으면 방을 그대로 두어, 난이도를 바꾼 뒤 QR 을 다시 찍지 않아도 됨 */
function toSetup() { if (phase === "result") room.wait(); if (phase === "lobby" && !room.joined().length) room.drop(); brush = -1; setup(); }
const focus = (q: string) => ui.querySelector<HTMLElement>(q)?.focus({ preventScroll: true });
function act(b: HTMLElement) {
  const d = b.dataset; switch (d.do) {
    case "close": g.close(); return; case "setup": toSetup(); return; case "go": void room.open(); return; case "netgo": case "again": case "rematch": void start(); return; case "quit": room.back(); return;
    case "levels": brush = -1; levels(); return; case "plain": st.lv = {}; save(); levels(); return; case "whole": whole = !whole; result(); return; case "gift": case "gift-new": case "gift-all": gift(d.do); return;
  }
  if (d.kick) room.tapKid(d.kick);
  else if (d.level) { st.level = levelOf(d.level); save(); setup(); focus(`[data-level="${d.level}"]`); }
  else if (d.limit) { st.limit = Number(d.limit); save(); setup(); focus(`[data-limit="${d.limit}"]`); }
  else if (d.brush) { brush = brush === Number(d.brush) ? -1 : Number(d.brush); levels(); focus(`[data-brush="${d.brush}"]`); }
  else if (d.kid) { if (brush >= 0) { if (mine(Number(d.kid)) === brush) delete st.lv[d.kid]; else st.lv[d.kid] = brush; save(); levels(); focus(`[data-kid="${d.kid}"]`); } else b.closest(".mt-sheet")?.querySelector<HTMLElement>(".mt-levels")?.animate?.([{ transform: "none" }, { transform: "translateX(6px)" }, { transform: "translateX(-6px)" }, { transform: "none" }], 240); }
}
export function openMath() { g.open(); }
export function initMath() {
  g = new Stage("math", "연산 대결", {
    draw, act, still: () => phase === "lobby" || phase === "levels" || phase === "setup", open: () => { st = load(); setup(); void document.fonts?.load("40px Jua", "시작그만!0123456789" + everyone().map((k) => k.name).join("")).catch(() => undefined); }, close: () => { room.drop(); men = []; phase = "setup"; },
    esc: () => { if (phase === "setup" || phase === "result") g.close(); else if (phase === "levels") setup(); else if (phase === "lobby") toSetup(); else room.back(); },
  }); ui = g.ui; st = load();
  room = new GameRoom(ui, { kids: () => everyone(), wait: MATH.LOBBY, go: "시작!", phase: () => (phase === "lobby" ? "lobby" : phase === "play" || phase === "result" ? "play" : ""), lobby: () => { men = []; go("lobby"); }, changed: absorb, small: (k) => `${k.score}점` });
}
declare global { interface Window { math: { open: typeof openMath; close: () => void; peek: () => unknown } } }
window.math = { open: openMath, close: () => g.close(), peek: () => ({ phase, t: phase === "play" && goAt !== Infinity ? time() : null, limit, top, code: room.code, joined: room.joined().map((k) => [k.n, k.char, room.isOn(k)]), men: men.map((m) => ({ n: m.n, level: m.level, right: m.right, up: m.up, rank: m.rank, record: m.record, hot: m.hot })), fine: g.fine }) };
