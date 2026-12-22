// ============================================================
// 달리기 시합 (3.5.0) — 개인 점수로 조금 빨라지는 순위 정하기 게임. 화면 전체 창 #race
//  - 모두 함께(auto): 저절로 달리는 응원전 · 직접(dash): 조마다 칠판 앞에서 ◀ ▶ 로 피하며 달리고 기록으로 전체 순위
//  - 학생 기기로(phone, 3.6.0): 학생이 QR 로 들어와 자기 화면에서 조종하고, 칠판에는 모두가 함께 달리는 모습이 보임 (통신 race-net.ts, 학생 화면 student/)
//  - 모두 아래에서 위로 곧게 달리는 종스크롤
//  - 규칙은 race-sim.ts, 그림은 race-art.ts. 점수는 점수판의 '개인', 이름은 명렬표
//  - 저장: "sb.race" { mode, per, power, c:{번호:캐릭터}, off:[쉬는 번호], room:열어 둔 방 }. 순위는 저장하지 않음
// ============================================================
import { esc, icons, nameOf, roster } from "./groups";
import { BANDS, bigText, CHARS, charOf, charURL, checker, CLAY, drawGourd, drawSky, garland, label, limeLine, putChar, putItem, star, tallLabel } from "./race-art";
import { qrSvg } from "./qr";
import { joinPage, netReady } from "./race-config";
import type { Room } from "./race-net";
import { AutoRace, boosts, COURSE, DashRace, type Item, HURDLES, makeCourse, STEP } from "./race-sim";
import { drawLane, feet, type Lane, paintLane, perUnit } from "./race-track";
import { personScore } from "./score";
import { storage } from "./storage";

const W = window as any, KEY = "sb.race";
interface Save { mode: "auto" | "dash" | "phone"; per: number; power: boolean; c: Record<string, string>; off: number[]; room: string }
interface Runner { n: number; name: string; char: string; band: string; score: number; boost: number; uid?: string }
interface Rank { r: Runner; time: number }
/** 여럿이 함께 달리는 화면에 그릴 한 사람 (x 는 0~1) */
interface Seen { x: number; stun: number; hop: number; time: number; dash?: boolean; side?: number; gone?: boolean }
type Phase = "setup" | "auto" | "ready" | "dash" | "heat" | "result" | "lobby" | "net";

let el: HTMLElement, cv: HTMLCanvasElement, c: CanvasRenderingContext2D, ui: HTMLElement;
let st: Save, phase: Phase = "setup", isOpen = false, sel = 0, raf = 0, last = 0, acc = 0, clock = 0;
let runners: Runner[] = [], heats: Runner[][] = [], heat = 0, records = new Map<number, number>(), ranks: Rank[] = [], back: HTMLElement | null = null;
let auto: AutoRace | null = null, dash: DashRace | null = null, count = 0, doneAt = 0, w = 0, h = 0, dpr = 1, fine = 1, lag = 0.016, bg: HTMLCanvasElement | null = null, fg: HTMLCanvasElement | null = null;

function load(): Save {
  let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  return { mode: s.mode === "dash" || (s.mode === "phone" && netReady()) ? s.mode : "auto", per: Math.min(4, Math.max(1, Number(s.per) || 4)), power: s.power !== false, c: s.c && typeof s.c === "object" ? s.c : {}, off: Array.isArray(s.off) ? s.off.filter(Number.isFinite) : [], room: typeof s.room === "string" ? s.room : "" };
}
const save = () => storage.setItem(KEY, JSON.stringify(st));
const play = (notes: Array<[number, number, number, string?]>) => W.playJingle?.(notes);
const secs = (t: number) => `${t.toFixed(2)}초`;
const charFor = (n: number) => charOf(st.c[n])?.id ?? CHARS[(n - 1 + CHARS.length * 9) % CHARS.length].id;

function everyone(): Runner[] { return roster().map((k) => ({ n: k.n, name: nameOf(k, k.n), char: charFor(k.n), band: BANDS[(k.n - 1 + 90) % BANDS.length], score: personScore(k.n), boost: 1 })); }
function running(): Runner[] { const a = everyone().filter((r) => !st.off.includes(r.n)), b = boosts(a.map((r) => r.score), st.power); a.forEach((r, i) => { r.boost = b[i]; }); return a; }
function split(a: Runner[]): Runner[][] { const k = Math.ceil(a.length / st.per), out: Runner[][] = []; let i = 0; for (let g = 0; g < k; g++) { const m = Math.ceil((a.length - i) / (k - g)); out.push(a.slice(i, i + m)); i += m; } return out; }

// ---------------------------------------------------------------- 준비 화면
function setup() {
  phase = "setup"; auto = dash = null; el.dataset.phase = phase;
  const all = everyone(), run = new Map(running().map((r) => [r.n, r])), me = all[sel] ?? all[0], isD = st.mode === "dash", isP = st.mode === "phone", least = st.mode === "auto" ? 2 : 1, k = Math.ceil(run.size / st.per);
  const keep = ui.querySelector(".rc-kids")?.scrollTop ?? 0;
  ui.innerHTML = `<div class="rc-sheet">
    <div class="rc-head"><h2>달리기 시합</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="달리기 시합 닫기"><i data-lucide="x"></i></button></div>
    <div class="rc-modes${netReady() ? " is-3" : ""}" role="group" aria-label="달리는 방법">
      <button type="button" data-mode="auto" aria-pressed="${st.mode === "auto"}"><b>모두 함께</b><span>저절로 위로 달려요. 다 같이 응원해요</span></button>
      <button type="button" data-mode="dash" aria-pressed="${isD}"><b>칠판 앞에서</b><span>1~4명씩 나와서 좌우 버튼을 눌러요</span></button>${netReady() ? `
      <button type="button" data-mode="phone" aria-pressed="${isP}"><b>학생 기기로</b><span>QR로 들어와 자기 화면에서 조종해요</span></button>` : ""}
      <div class="rc-opts">
        <div class="rc-opt${isD ? "" : " is-off"}"><span>한 번에</span><span class="rc-step"><button type="button" data-per="-1" aria-label="한 번에 달리는 사람 줄이기"${st.per <= 1 ? " disabled" : ""}><i data-lucide="minus"></i></button><b>${st.per}명</b><button type="button" data-per="1" aria-label="한 번에 달리는 사람 늘리기"${st.per >= 4 ? " disabled" : ""}><i data-lucide="plus"></i></button></span></div>
        <button type="button" class="rc-opt rc-power" data-do="power" role="switch" aria-checked="${st.power}"><span>점수만큼 조금 빠르게</span><i class="rc-sw" aria-hidden="true"></i></button>
      </div>
    </div>
    <div class="rc-kids" role="group" aria-label="달릴 학생">${all.map((r, i) => { const on = run.get(r.n); return `<button type="button" class="rc-kid${on ? "" : " is-rest"}" data-kid="${i}" aria-pressed="${i === sel}"><img src="${charURL(r.char, r.band)}" alt="" draggable="false"><span><b>${esc(r.name)}</b><small>${on ? `${r.score}점${on.boost > 1 ? ` <em>+${((on.boost - 1) * 100).toFixed(1)}%</em>` : ""}` : "쉬어요"}</small></span></button>`; }).join("")}</div>
    <div class="rc-foot">
      ${isP ? `<div class="rc-pick rc-tell"><p>학생이 QR로 들어와 번호와 캐릭터를 직접 골라요.</p><p>이름과 점수는 이 칠판에만 보이고, 인터넷으로 보내지 않아요.</p></div>` : `<div class="rc-pick"><p>${me ? `<b>${esc(me.name)}</b>의 캐릭터를 골라요` : "도구 설정의 학생 명렬표를 먼저 채워요"}</p><div class="rc-chars" role="group" aria-label="캐릭터">${CHARS.map((x) => `<button type="button" data-char="${x.id}" title="${x.name}" aria-label="${x.name}" aria-pressed="${me?.char === x.id}"><img src="${charURL(x.id, me?.band)}" alt="" draggable="false"></button>`).join("")}</div></div>`}
      <div class="rc-side"><button type="button" class="rc-btn" data-do="rest">${me && st.off.includes(me.n) ? "다시 달리기" : "이번엔 쉬기"}</button>${isP ? "" : `<button type="button" class="rc-btn" data-do="mix">캐릭터 섞기</button>`}</div>
      <button type="button" class="rc-go" data-do="go"${run.size < least ? " disabled" : ""}><b>${isP ? "QR 띄우기" : "시작"}</b><small>${run.size < least ? "달릴 사람이 모자라요" : isD ? `${run.size}명 · ${k}조` : `${run.size}명`}</small></button>
    </div></div>`;
  ui.querySelector(".rc-kids")!.scrollTop = keep; icons(); ui.querySelector('.rc-kid[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
}

// ---------------------------------------------------------------- 시작
function start() {
  if (st.mode === "phone") { void openLobby(); return; }
  runners = running(); records = new Map(); heat = 0;
  if (st.mode === "auto") { auto = new AutoRace(runners.map((r) => r.boost)); begin("auto"); ui.innerHTML = quitButton(); icons(); }
  else { heats = split(runners); ready(); }
}
const quitButton = () => `<button type="button" class="rc-quit" data-do="setup"><i data-lucide="undo-2"></i>그만하기</button>`;
function begin(p: Phase) { phase = p; el.dataset.phase = p; count = 3.2; acc = 0; doneAt = 0; bg = null; }

function pads(live: boolean) {
  const g = heats[heat];
  return `<div class="rc-pads" style="--k:${g.length}">${g.map((r, i) => `<div class="rc-pad" data-i="${i}" style="--band:${r.band}"><p><img src="${charURL(r.char, r.band)}" alt="" draggable="false"><b>${esc(r.name)}</b></p>${["왼쪽", "오른쪽"].map((d, k) => `<button type="button" class="rc-dir" data-row="${k}"${live ? "" : " tabindex=-1"} aria-label="${esc(r.name)} ${d}으로"><i data-lucide="${k ? "arrow-big-right" : "arrow-big-left"}"></i></button>`).join("")}</div>`).join("")}</div>`;
}
function ready() {
  const g = heats[heat]; dash = new DashRace(g.map((r) => r.boost), makeCourse(Math.floor(Math.random() * 2 ** 31))); begin("ready"); count = 0;
  ui.innerHTML = `${quitButton()}<div class="rc-card"><h2>${heats.length > 1 ? `${heat + 1}조` : "준비"}</h2><p class="rc-names">${g.map((r) => `<span>${esc(r.name)}</span>`).join("")}</p><p>자기 길 앞에 서요. 좌우 버튼으로 장애물은 피하고, 별을 먹으면 잠깐 빨라져요.</p><div class="rc-row"><button type="button" class="rc-btn is-main" data-do="dash">출발!</button></div></div>${pads(false)}`;
  icons(); ui.querySelector<HTMLElement>('[data-do="dash"]')?.focus();
}
function runDash() { begin("dash"); ui.innerHTML = quitButton() + pads(true); icons(); }
function endHeat() {
  phase = "heat"; el.dataset.phase = phase;
  const g = heats[heat]; dash!.order.forEach((i) => records.set(g[i].n, dash!.players[i].time));
  if (heats.length === 1) { finish(); return; }
  const all = [...records.values()].sort((a, b) => a - b), more = heat < heats.length - 1;
  ui.innerHTML = `<div class="rc-card"><h2>${heat + 1}조 기록</h2><ol class="rc-times">${dash!.order.map((i) => { const r = g[i], t = dash!.players[i].time; return `<li><img src="${charURL(r.char, r.band, "happy")}" alt=""><b>${esc(r.name)}</b><span>${secs(t)}</span><small>지금까지 ${all.indexOf(t) + 1}등</small></li>`; }).join("")}</ol>
    <div class="rc-row"><button type="button" class="rc-btn" data-do="again">${heat + 1}조 다시</button>${more ? `<button type="button" class="rc-btn" data-do="finish">여기까지 순위 보기</button>` : ""}<button type="button" class="rc-btn is-main" data-do="${more ? "next" : "finish"}">${more ? `${heat + 2}조 준비` : "순위 발표"}</button></div></div>${pads(false)}`; icons();
  ui.querySelector<HTMLElement>(".is-main")?.focus();
}

// ---------------------------------------------------------------- 순위 발표
function finish() {
  announce(auto ? auto.order.map((i) => ({ r: runners[i], time: auto!.runners[i].time })) : runners.filter((r) => records.has(r.n)).map((r) => ({ r, time: records.get(r.n)! })).sort((a, b) => a.time - b.time));
}
const took = (x: Rank) => (x.time ? secs(x.time) : "도착 못 함");
function announce(list: Rank[]) {
  ranks = list; auto = dash = null; phase = "result"; el.dataset.phase = phase; clock = 0; bg = null;
  play([[523, 0, 0.18], [659, 0.16, 0.18], [784, 0.32, 0.18], [1047, 0.48, 0.5], [784, 0.48, 0.5]]);
  ui.innerHTML = `<div class="rc-result"><h2 class="sr-only">순위</h2><ol class="rc-list">${ranks.map((x, i) => `<li class="${i < 3 ? `is-top is-${i + 1}` : ""}"><i>${i + 1}</i><img src="${charURL(x.r.char, x.r.band)}" alt=""><b>${esc(x.r.name)}</b><small>${took(x)}</small></li>`).join("")}</ol>
    <div class="rc-row"><button type="button" class="rc-btn" data-do="board">판서에 넣기</button><button type="button" class="rc-btn" data-do="setup">준비 화면으로</button><button type="button" class="rc-btn" data-do="close">닫기</button><button type="button" class="rc-btn is-main" data-do="retry">다시 달리기</button></div></div>`;
  ui.querySelector<HTMLElement>(".is-main")?.focus();
}
function toBoard() {
  const cols = ranks.length > 12 ? 3 : ranks.length > 6 ? 2 : 1, rows = Math.ceil(ranks.length / cols), p = (t: string) => `<p>${t}</p>`;
  const body = Array.from({ length: rows }, (_, y) => `<tr>${Array.from({ length: cols }, (_, x) => { const k = ranks[x * rows + y]; return `<td>${p(k ? `<strong>${x * rows + y + 1}등</strong>` : "")}</td><td>${p(k ? esc(k.r.name) : "")}</td>`; }).join("")}</tr>`).join("");
  const html = `<p><strong>달리기 시합 순위</strong></p><table><tbody>${body}</tbody></table>`; close(); W.boardEditor.appendHTML(html);
}

// ---------------------------------------------------------------- 학생 기기로 (3.6.0)
let net: typeof import("./race-net") | null = null, code = "", room: Room | null = null, unwatch: (() => void) | null = null, ticket = 0, kicking = "", goAt = 0, course: Item[] = [];
let doneCount = 0, seen: Seen[] = [], got: Array<{ x: number; k: number; w: number; at: number; lost: number }> = [];
const plain = (title: string, text: string, row = "") => { ui.innerHTML = `${backButton()}<div class="rc-card"><h2>${title}</h2><p>${text}</p>${row ? `<div class="rc-row">${row}</div>` : ""}</div>`; icons(); };
const backButton = () => quitButton().replace("그만하기", "돌아가기");

async function openLobby() {
  const mine = ++ticket; phase = "lobby"; el.dataset.phase = phase; bg = null; room = null; kicking = ""; resize(); plain("방을 만들고 있어요", "잠깐만 기다려요.");
  try {
    net = await import("./race-net"); await net.within(net.connect()); if (st.room) void net.closeRoom(st.room).catch(() => undefined); // 지난번에 앱이 갑자기 꺼져 남은 방
    const k = await net.openRoom(everyone().filter((r) => !st.off.includes(r.n)).map((r) => r.n)); if (mine !== ticket) { void net.closeRoom(k); return; }
    code = k; st.room = k; save(); unwatch = net.watchRoom(k, (r) => { room = r; if (!r) lost(); else if (phase === "lobby") lobby(); else if (phase === "net") absorb(); });
  } catch (e) { console.warn("달리기 방", e); if (mine === ticket) plain("연결하지 못했어요", "칠판 PC의 인터넷을 확인하고 다시 눌러요. 다른 사이트는 열리는데 계속 안 되면 학교 인터넷에서 Firebase 가 막혀 있을 수 있어요.", `<button type="button" class="rc-btn is-main" data-do="go">다시 연결</button>`); }
}
function lost() { if (phase !== "lobby" && phase !== "net") return; dropRoom(); phase = "lobby"; el.dataset.phase = phase; plain("방이 닫혔어요", "QR을 다시 띄우면 학생들이 새로 들어올 수 있어요.", `<button type="button" class="rc-btn is-main" data-do="go">QR 다시 띄우기</button>`); }
function dropRoom() { ticket++; unwatch?.(); unwatch = null; if (code) { void net?.closeRoom(code).catch(() => undefined); code = ""; st.room = ""; save(); } room = null; }
/** 방에 들어온 학생들 (번호 차례) */
function joined(): Runner[] {
  const seat = room?.seat ?? {}, who = new Map(everyone().map((r) => [r.n, r]));
  const a = Object.keys(seat).flatMap((n) => { const uid = seat[n], p = room?.p?.[uid], r = who.get(Number(n)); return p && r ? [{ ...r, uid, char: charOf(p.c)?.id ?? r.char }] : []; }).sort((x, y) => x.n - y.n), b = boosts(a.map((r) => r.score), st.power);
  a.forEach((r, i) => { r.boost = b[i]; }); return a;
}
const isOn = (r: Runner) => room?.on?.[r.uid!] === true;
function lobby() {
  phase = "lobby"; el.dataset.phase = phase; const a = joined(), page = joinPage(), focus = (document.activeElement as HTMLElement)?.dataset?.do;
  // QR 은 한 번만 그리고, 들어온 학생만 새로 그림
  if (!ui.querySelector(".rc-lobby")) {
    ui.innerHTML = `<div class="rc-sheet rc-lobby"><div class="rc-head"><h2>QR을 찍고 들어와요</h2><button type="button" class="rc-x" data-do="setup" title="돌아가기" aria-label="준비 화면으로 돌아가기"><i data-lucide="x"></i></button></div>
      <div class="rc-join"><div class="rc-qr" role="img" aria-label="학생 화면으로 가는 QR">${qrSvg(`${page}#${code}`)}</div><p class="rc-code"><span>방 번호</span><b>${code.slice(0, 3)} ${code.slice(3)}</b></p><p class="rc-url">${esc(page.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</p></div>
      <div class="rc-in"><p class="rc-inhead" aria-live="polite"></p><div class="rc-kids" role="group" aria-label="들어온 학생"></div><button type="button" class="rc-go" data-do="netgo"><b>출발!</b><small></small></button></div></div>`; icons();
  }
  ui.querySelector(".rc-inhead")!.innerHTML = a.length ? `<b>${a.length}명</b> 들어왔어요` : "번호를 고른 학생이 여기에 보여요";
  const box = ui.querySelector(".rc-kids")!, card = (r: Runner) => `<button type="button" class="rc-kid${isOn(r) ? "" : " is-rest"}${kicking === String(r.n) ? " is-kick" : ""}" data-kick="${r.n}"><img src="${charURL(r.char, r.band)}" alt="" draggable="false"><span><b>${esc(r.name)}</b><small>${kicking === String(r.n) ? "한 번 더 누르면 내보내요" : !isOn(r) ? "연결이 끊겼어요" : `${r.score}점${r.boost > 1 ? ` <em>+${((r.boost - 1) * 100).toFixed(1)}%</em>` : ""}`}</small></span></button>`;
  // 누르던 손가락을 놓치지 않게 바뀐 학생만 새로 그림
  a.forEach((r, i) => { const html = card(r), was = box.children[i] as HTMLElement | undefined; if (was?.dataset.html === html) return; const t = document.createElement("template"); t.innerHTML = html; const b = t.content.firstElementChild as HTMLElement; b.dataset.html = html; if (was && was.dataset.kick === String(r.n)) was.replaceWith(b); else box.insertBefore(b, was ?? null); });
  const nums = new Set(a.map((r) => String(r.n))); [...box.children].forEach((b) => { if (!nums.has((b as HTMLElement).dataset.kick!)) b.remove(); });
  const go = ui.querySelector<HTMLButtonElement>('[data-do="netgo"]')!, on = a.filter(isOn).length; go.disabled = !on; go.querySelector("small")!.textContent = on ? `${on}명` : "기다리는 중"; if (focus === "netgo" && !go.disabled) go.focus();
}
async function startNet() {
  const a = joined().filter(isOn), b = boosts(a.map((r) => r.score), st.power), n = net!; if (!a.length || !room) return; a.forEach((r, i) => { r.boost = b[i]; });
  const seed = Math.floor(Math.random() * 2 ** 31), at = n.now() + 4000, go = ui.querySelector<HTMLButtonElement>('[data-do="netgo"]'), mine = ticket; if (go) go.disabled = true;
  try { await n.setState(code, { r: ((room.s.r || 0) + 1) % 1000, p: "go", seed, go: at, b: Object.fromEntries(a.map((r) => [r.n, Math.round(r.boost * 1e4) / 1e4])) }); } catch { if (mine === ticket) plain("출발 신호를 보내지 못했어요", "인터넷이 끊겼는지 확인해요.", `<button type="button" class="rc-btn is-main" data-do="lobby">대기실로</button>`); return; }
  if (mine !== ticket) return; runners = a; doneCount = 0; goAt = at; course = makeCourse(seed); seen = a.map(() => ({ x: 0, stun: 0, hop: 0, time: 0, side: 1 })); got = a.map(() => ({ x: 0, k: 0, w: 1, at: 0, lost: 0 }));
  begin("net"); ui.innerHTML = quitButton().replace('"setup"', '"lobby"') + `<button type="button" class="rc-quit rc-end" data-do="netend" hidden><i data-lucide="flag"></i>여기까지 순위 보기</button>`; icons(); absorb();
}
/** 학생들이 보낸 위치를 받아 둠. 그 사이는 drawNet 이 빠르기로 이어 그림 */
function absorb() {
  runners.forEach((r, i) => { const m = room?.run?.[r.uid!], g = got[i], s = seen[i]; if (!m || m.r !== room!.s.r) return; if (m.x !== g.x || m.k !== g.k) g.at = performance.now(); g.x = m.x; g.k = m.k; g.w = m.w; if (m.t && !s.time) { s.time = Math.max(FASTEST, m.t); s.x = 1; } });
  const end = ui.querySelector<HTMLElement>(".rc-end"); if (end && seen.some((s) => s.time)) end.hidden = false;
}
/** 다 피하고 별을 모두 먹어도 이보다 빠를 수 없음 (손본 기록 막기) */
const FASTEST = 25, LIMIT = 75;
const netOrder = () => seen.map((_, i) => i).filter((i) => seen[i].time).sort((a, b) => seen[a].time - seen[b].time);
function drawNet(dt: number) {
  const t = (net!.now() - goAt) / 1000, before = netOrder().length;
  if (!counting(Math.max(0, count - (0.2 - t)))) {
    seen.forEach((s, i) => {
      const g = got[i], on = isOn(runners[i]); g.lost = on || s.time ? 0 : g.lost + dt; s.gone = !on && !s.time; s.stun = g.k === 1 ? 1 : 0; s.dash = g.k === 2; s.side = s.side! + (g.w - s.side!) * Math.min(1, dt * 12); if (s.time) return;
      const guess = g.at && on ? g.x + runners[i].boost * [1, 0.3, 1.3][g.k] * Math.min(0.8, (performance.now() - g.at) / 1000) : g.x; s.x += Math.max(0, Math.min(COURSE - 0.1, guess) / COURSE - s.x) * Math.min(1, dt * 7);
    });
    if (before && before > doneCount) for (let p = doneCount; p < Math.min(3, before); p++) play([[784 - p * 98, 0, 0.12], [1047 - p * 131, 0.1, 0.25]]); doneCount = before;
    if (t > LIMIT || seen.every((s, i) => s.time || got[i].lost > 6)) { doneAt += dt; if (doneAt > 1.6) { endNet(); return; } }
  }
  drawLanes(seen, netOrder(), Math.max(0, t), course);
}

function endNet() {
  const list = seen.map((s, i) => ({ r: runners[i], time: s.time, x: s.x })).sort((a, b) => (a.time || 1e6 - a.x) - (b.time || 1e6 - b.x)); doneCount = 0;
  void net!.setState(code, { r: room?.s.r ?? 0, p: "end" }, Object.fromEntries(list.map((x, i) => [x.r.n, i + 1]))).catch(() => undefined); announce(list);
}
function toLobby() { doneCount = 0; if (!code || !room) { void openLobby(); return; } void net!.setState(code, { r: room.s.r, p: "wait" }).catch(() => undefined); ui.innerHTML = ""; phase = "lobby"; bg = null; resize(); lobby(); }

// ---------------------------------------------------------------- 그리기
function resize() {
  const b = el.getBoundingClientRect(); if (!b.width) return;
  w = b.width; h = b.height; dpr = Math.min(window.devicePixelRatio || 1, Math.max(1, 2400 / w)) * fine; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); bg = fg = null; if (phase !== "auto" && phase !== "dash" && phase !== "net") draw(0);
}
function backdrop(paint: (q: CanvasRenderingContext2D) => void) {
  if (!bg) { bg = document.createElement("canvas"); bg.width = cv.width; bg.height = cv.height; const q = bg.getContext("2d")!; q.scale(dpr, dpr); paint(q); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
}
const field = (q: CanvasRenderingContext2D, sky: number) => { drawSky(q, w, sky); q.fillStyle = CLAY[0]; q.fillRect(0, sky, w, h - sky); };
const pop = (t: number) => 1 + 0.5 * Math.max(0, 1 - t * 5);
function countdown() {
  if (count > 0.2) { const n = Math.ceil(count - 0.2); bigText(c, String(n), w / 2, h * 0.45, h * 0.26 * pop(n + 0.2 - count), "#ffd43b"); } else if (count > -0.8) bigText(c, "출발!", w / 2, h * 0.45, h * 0.24 * pop(0.2 - count), "#ff6b5e");
}
/** 세는 중이면 true. 0 이 되면 달리기 시작 */
function counting(dt: number): boolean {
  const was = count; count -= dt;
  for (const k of [3.2, 2.2, 1.2]) if (was >= k && count < k) play([[523, 0, 0.16]]);
  if (was > 0.2 && count <= 0.2) play([[1047, 0, 0.45]]);
  return count > 0.2;
}

const GRASS = ["#86cc80", "#7cc476"];
/** 화면 위에 늘 걸려 있는 만국기 */
function bunting() {
  if (!fg) { fg = document.createElement("canvas"); fg.width = cv.width; fg.height = Math.round(h * 0.1 * dpr); const q = fg.getContext("2d")!; q.scale(dpr, dpr); garland(q, w, h * 0.15); }
  c.drawImage(fg, 0, 0, w, h * 0.1);
}
/** 운동장이 흘러가는 느낌: 풀밭 줄무늬와 응원하는 동물들. y(k): k 번째 눈금의 화면 높이 */
function sidelines(left: number, right: number, y: (k: number) => number, gap: number, t: number) {
  const k0 = Math.floor((h - y(0)) / -gap) - 1, n = Math.ceil(h / gap) + 3;
  for (let k = k0; k < k0 + n; k++) {
    const yy = y(k); if (((k % 2) + 2) % 2) { c.fillStyle = GRASS[1]; c.fillRect(0, yy - gap, left, gap); c.fillRect(right, yy - gap, w - right, gap); }
    for (const [x0, x1, s] of [[0, left, 0], [right, w, 5]]) { const room = Math.floor((x1 - x0) / 92); for (let m = 0; m < Math.min(5, room); m++) { const z = (((k * 5 + m * 7 + s) % 12) + 12) % 12; if ((z + m) % 3 === 0) continue; putChar(c, CHARS[z].id, BANDS[z % 10], "happy", t * 1.3 + z * 0.17, x0 + ((x1 - x0) * (m + 0.5)) / Math.min(5, room), yy - gap * 0.2, 62, dpr); } }
  }
}

// 모두 함께
function drawAuto(dt: number) {
  const a = auto!;
  if (!counting(dt)) {
    acc += dt; while (acc >= STEP) { acc -= STEP; for (const i of a.step()) { const p = a.order.indexOf(i); if (p < 3) play([[784 - p * 98, 0, 0.12], [1047 - p * 131, 0.1, 0.25]]); } }
    if (a.done) { doneAt += dt; if (doneAt > 1.6) { finish(); return; } }
  }
  drawLanes(a.runners, a.order, a.t);
}
/** 세로 레인을 아래에서 위로. 화면은 맨 앞사람을 따라 올라감. items 가 있으면(학생 기기로) 레인마다 좌우 두 줄, 없으면 모두 같은 자리의 허들 */
function drawLanes(rs: Seen[], order: number[], t: number, items?: Item[]) {
  const n = runners.length, lane = Math.min(items ? 270 : 150, (w - 28) / n), left = (w - lane * n) / 2, ch = Math.min(items ? 170 : 128, Math.max(46, lane * (items && lane > 76 ? 0.8 : 1.42))), tall = lane < 92, fs = tall ? Math.min(28, lane * 0.47) : Math.min(28, lane * 0.23), L = h * 2.5, two = items && lane > 76;
  backdrop((q) => {
    q.fillStyle = GRASS[0]; q.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { q.fillStyle = CLAY[i % 2]; q.fillRect(left + i * lane, 0, lane, h); } for (let i = 0; i <= n; i++) limeLine(q, left + i * lane, 0, left + i * lane, h, i % n ? 2 : 5);
  });
  let b = 0; rs.forEach((r, i) => { if (r.x > rs[b].x) b = i; });
  const lead = Math.max(h * 0.28, h * 0.13 + ch * 1.32), cam = Math.max(0, Math.min(1, rs[b].x) - (h * 0.68 - lead) / L), Y = (x: number) => h * 0.68 - (x - cam) * L, mid = (i: number) => left + (i + 0.5) * lane, X = (i: number) => mid(i) + (two ? (rs[i].side! - 0.5) * lane * 0.42 : 0), right = left + lane * n;
  sidelines(left, right, (k) => Y(k * 0.06), 0.06 * L, t);
  for (let k = 1; k < 20; k++) { const y = Y(k / 20); if (y > -4 && y < h + 4) limeLine(c, left, y, right, y, 1.4, [6, 10]); }
  if (Y(0) < h + 8) limeLine(c, left, Y(0) + 4, right, Y(0) + 4, 7);
  const goal = Y(1); if (goal > -40) { checker(c, left, goal - 12, lane * n, 24, Math.max(8, Math.round((lane * n) / 12))); }
  if (two) items!.forEach((it) => { const y = Y(it.x / COURSE); if (y > -10 && y < h + 70) runners.forEach((_, i) => { const x = mid(i) + (it.row - 0.5) * lane * 0.42; if (it.star) { if (rs[i].x < it.x / COURSE) star(c, x, y - 8, lane * 0.1, "#ffd43b"); } else putItem(c, it.art, x, y, lane * 0.36, dpr); }); });
  else if (!items) HURDLES.forEach((f, k) => { const y = Y(f); if (y > -10 && y < h + 70) runners.forEach((_, i) => putItem(c, (i * 2 + k * 3) % 5, X(i), y, Math.min(74, lane * 0.92), dpr)); });
  const foot = (i: number) => { const r = rs[i]; return Y(Math.min(1, r.x)) - (r.time ? Math.min(1, Math.max(0, t - r.time) / 0.4) * 16 : 0); };
  rs.forEach((r, i) => {
    const me = runners[i], y = foot(i), hop = r.hop > 0 ? Math.sin(((0.5 - r.hop) / 0.5) * Math.PI) * ch * 0.5 : 0;
    if (r.dash && !r.time) for (let k = -1; k < 2; k++) limeLine(c, X(i) + k * ch * 0.18, y + 3, X(i) + k * ch * 0.18, y + ch * 0.26, 4);
    c.fillStyle = "rgba(80,50,30,.2)"; c.beginPath(); c.ellipse(X(i), y - 2, ch * 0.24, ch * 0.07, 0, 0, 7); c.fill(); c.globalAlpha = r.gone ? 0.45 : 1;
    putChar(c, me.char, me.band, r.time ? "happy" : r.stun > 0 ? "trip" : hop ? "hop" : count > 0.2 || r.gone ? "stand" : "run", r.time || r.stun ? t * 1.4 : r.x * 46 + i * 0.13, X(i), y - hop, ch, dpr); c.globalAlpha = 1;
    if (r.time) { const k = order.indexOf(i) + 1; label(c, String(k), X(i), y - ch * (me.char === "rabbit" ? 1.3 : 1.14), Math.min(34, lane * 0.44), "#fff", k <= 3 ? "#d6343f" : "#6b5444"); }
  });
  rs.forEach((r, i) => { const me = runners[i], y = foot(i), name = r.time ? "#ffe27a" : r.gone ? "rgba(214,205,190,.93)" : "rgba(255,255,255,.93)"; if (tall) tallLabel(c, me.name, mid(i), y + 5, fs, "#3d2b20", name); else label(c, me.name, mid(i), y + fs, fs, "#3d2b20", name); });
  bunting(); if (t > 1 && !order.length) label(c, `지금 1등  ${runners[b].name}`, w / 2, h * 0.075, Math.max(20, h * 0.04), "#fff", "#d6343f");
  countdown();
}

// 직접: 사람마다 세로 길 하나. 장애물이 위에서 내려오고, 길 바로 아래가 자기 ◀ ▶ 버튼
const PAD = 0.25;
function drawDash(dt: number) {
  const d = dash!, g = heats[heat], n = g.length, H = h * (1 - PAD), cw = w / n, tw = Math.min(cw - 34, 400), ch = Math.min(150, tw * 0.4, H * 0.24), lanes: Lane[] = g.map((_, i) => ({ left: cw * i, width: cw, H, tw, ch }));
  if (phase === "dash" && !counting(dt)) {
    acc += dt; while (acc >= STEP) { acc -= STEP; d.step((_, what) => play(what === "trip" ? [[196, 0, 0.1], [147, 0.08, 0.16]] : what === "star" ? [[1319, 0, 0.08], [1760, 0.07, 0.14]] : [[784, 0, 0.12], [1047, 0.1, 0.3]])); }
    if (d.done) { doneAt += dt; if (doneAt > 1.5) { endHeat(); return; } }
  }
  backdrop((q) => { q.fillStyle = GRASS[0]; q.fillRect(0, 0, w, h); lanes.forEach((v) => paintLane(q, v)); });
  if (n === 1) { const u = perUnit(lanes[0]); sidelines((w - tw) / 2 - 3, (w + tw) / 2 + 3, (k) => feet(lanes[0]) + d.players[0].x * u - k * u * 0.8, u * 0.8, d.t); }
  const live = phase === "dash" && count <= 0.2, place = d.players.map((p, i) => [p.time ? -1e6 + p.time : -p.x, i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  d.players.forEach((p, i) => {
    const mid = cw * (i + 0.5); drawLane(c, d, i, g[i], lanes[i], live, dpr);
    if (p.time) { if (phase === "dash") { bigText(c, `${d.order.indexOf(i) + 1}등`, mid, H * 0.36, Math.min(92, cw * 0.27), "#ffd43b"); bigText(c, secs(p.time), mid, H * 0.36 + Math.min(80, cw * 0.24), Math.min(50, cw * 0.16), "#fffaf0"); } }
    else if (live && d.t > 2 && n > 1) label(c, `${place.indexOf(i) + 1}등`, mid, H * 0.165, Math.min(32, cw * 0.1), "#fff", place[0] === i ? "#d6343f" : "#6b5444");
  });
  bunting(); if (phase === "dash") countdown();
}

function drawResult(dt: number) {
  clock += dt; const sky = h * 0.4, pw = w * 0.5, bw = Math.min(190, pw * 0.27), cx = pw * 0.5 + w * 0.01, floor = h * 0.86, ch = Math.min(170, h * 0.21);
  backdrop((q) => field(q, sky));
  drawGourd(c, cx, h * 0.15, h * 0.062, Math.min(1, Math.max(0, (clock - 1.7) * 2.2)), "축하해");
  ([[1, -1, 0.17, "#e3e8ee"], [0, 0, 0.27, "#ffd76a"], [2, 1, 0.11, "#f0b98a"]] as Array<[number, number, number, string]>).forEach(([k, side, hh, color]) => {
    const x = ranks[k]; if (!x) return; const t = Math.min(1, Math.max(0, (clock - [1.4, 0.8, 0.2][k]) * 2.6)), bh = h * hh * (1 - (1 - t) ** 3), bx = cx + side * (bw + 6), y = floor - bh;
    if (!t) return; c.fillStyle = color; c.strokeStyle = "#4a3529"; c.lineWidth = 3; c.beginPath(); c.roundRect(bx - bw / 2, y, bw, bh + 4, [10, 10, 0, 0]); c.fill(); c.stroke();
    if (bh > h * 0.07) { c.fillStyle = "#4a3529"; c.font = `${h * 0.066}px Jua, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(k + 1), bx, y + h * 0.054); }
    putChar(c, x.r.char, x.r.band, "happy", clock * 1.1 + k * 0.3, bx, y + 2, ch * (k ? 0.88 : 1), dpr); label(c, x.r.name, bx, y - ch * (k ? 0.88 : 1) - h * (x.r.char === "rabbit" ? 0.055 : 0.03), h * 0.036, "#fff", k ? "#6b5444" : "#d6343f");
  });
  c.fillStyle = "#c98f55"; c.fillRect(0, floor + 2, w * 0.51, 5);
  if (clock > 1.8 && !matchMedia("(prefers-reduced-motion: reduce)").matches) for (let i = 0; i < 70; i++) { const s = (i * 7919) % 100 / 100, t = clock - 1.8 - s * 1.4, y = h * 0.15 + t * h * (0.13 + s * 0.12); if (t < 0 || y > h) continue; c.save(); c.translate(cx + ((i * 137) % 100 - 50) / 50 * Math.min(1, t * 1.6) * pw * 0.46 + Math.sin(t * 3 + i) * 10, y); c.rotate(t * 3 + i); c.fillStyle = BANDS[i % 7]; c.fillRect(-5, -3, 10, 6); c.restore(); }
}

function draw(dt: number) {
  if (!w) return;
  if (phase === "auto") drawAuto(dt); else if (phase === "net") drawNet(dt); else if (dash && ["ready", "dash", "heat"].includes(phase)) drawDash(dt); else if (phase === "result") drawResult(dt); else backdrop((q) => field(q, h * 0.4));
}
/** 알람 창이 뜨면 멈춰 기다림 */
const held = () => !!document.getElementById("modal-alarm")?.classList.contains("active");
function loop(now: number) {
  raf = requestAnimationFrame(loop); const dt = Math.min(0.25, Math.max(0, (now - last) / 1000)); last = now; if (phase === "setup") return;
  // 느린 PC: 1초에 22장을 못 그리면 화질을 한 단계씩 낮춤 (경주는 늘 실제 시간대로)
  lag += (dt - lag) * 0.08; if (lag > 0.045 && fine > 0.45) { fine *= 0.75; lag = 0.016; resize(); }
  draw(held() && phase !== "net" ? 0 : dt); // 학생 기기는 알람과 상관없이 계속 달리므로 함께 감
}

// ---------------------------------------------------------------- 여닫기
export function openRace() {
  if (isOpen) return; isOpen = true; st = load(); sel = 0; back = document.activeElement as HTMLElement;
  el.hidden = false; setup(); resize(); last = performance.now(); raf = requestAnimationFrame(loop);
  const text = CHARS.map((x) => x.name).join("") + everyone().map((r) => r.name).join("") + "출발!지금1234567890등초축하해번"; void document.fonts?.load('40px Jua', text).catch(() => undefined);
  ui.querySelector<HTMLElement>('[data-do="go"]')?.focus();
}
function close() { if (!isOpen) return; dropRoom(); isOpen = false; cancelAnimationFrame(raf); el.hidden = true; ui.innerHTML = ""; auto = dash = null; bg = null; phase = "setup"; back?.focus?.(); }

function act(b: HTMLElement) {
  const all = everyone(), me = all[sel];
  switch (b.dataset.do) {
    case "close": close(); return; case "setup": dropRoom(); setup(); resize(); return; case "go": start(); return; case "retry": if (st.mode === "phone") toLobby(); else start(); return;
    case "netgo": void startNet(); return; case "netend": endNet(); return; case "lobby": toLobby(); return;
    case "dash": runDash(); return; case "again": g(heat); return; case "next": g(heat + 1); return; case "finish": finish(); return; case "board": toBoard(); return;
    case "power": st.power = !st.power; break;
    case "mix": all.forEach((r) => { st.c[r.n] = CHARS[Math.floor(Math.random() * CHARS.length)].id; }); break;
    case "rest": if (me) st.off = st.off.includes(me.n) ? st.off.filter((n) => n !== me.n) : [...st.off, me.n]; break;
    default:
      if (b.dataset.kick) { const n = b.dataset.kick, uid = room?.seat?.[n]; if (kicking === n && uid) { kicking = ""; void net!.kick(code, n, uid).catch(() => undefined); } else kicking = kicking === n ? "" : n; lobby(); return; }
      if (b.dataset.mode) st.mode = b.dataset.mode as Save["mode"]; else if (b.dataset.per) st.per = Math.min(4, Math.max(1, st.per + Number(b.dataset.per)));
      else if (b.dataset.kid) sel = Number(b.dataset.kid); else if (b.dataset.char && me) { st.c[me.n] = b.dataset.char; if (sel < all.length - 1) sel++; } else return;
  }
  const f = ["do", "mode", "per", "kid", "char"].find((k) => b.dataset[k]), v = f && b.dataset[f];
  save(); setup(); if (f) ui.querySelector<HTMLElement>(`[data-${f}="${v}"]`)?.focus({ preventScroll: true });
}
const g = (k: number) => { heat = k; ready(); };
function tap(i: number, row?: 0 | 1) {
  if (phase !== "dash" || count > 0.2 || !dash?.players[i] || held()) return; dash.tap(i, row);
  const p = ui.querySelector<HTMLElement>(`.rc-pad[data-i="${i}"] [data-row="${dash.players[i].row}"]`); if (p) { p.classList.add("is-down"); setTimeout(() => p.classList.remove("is-down"), 110); }
}
const tapDir = (b: HTMLElement) => tap(Number(b.closest<HTMLElement>(".rc-pad")!.dataset.i), Number(b.dataset.row) as 0 | 1);

export function initRace() {
  el = document.createElement("div"); el.id = "race"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "달리기 시합");
  el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="rc-ui"></div>`; document.body.append(el);
  cv = el.querySelector("canvas")!; c = cv.getContext("2d")!; ui = el.querySelector(".rc-ui")!; st = load();
  // 여러 명이 한꺼번에 누르므로 click 이 아니라 pointerdown (손가락마다 따로 옴)
  ui.addEventListener("pointerdown", (e) => { const p = (e.target as HTMLElement).closest<HTMLElement>(".rc-dir"); if (p) { e.preventDefault(); tapDir(p); } });
  // 버튼 대신 자기 길의 왼쪽·오른쪽을 눌러도 됨
  cv.addEventListener("pointerdown", (e) => { if (phase !== "dash" || !dash) return; const r = cv.getBoundingClientRect(), u = ((e.clientX - r.left) / r.width) * dash.players.length, i = Math.floor(u); tap(i, u - i < 0.5 ? 0 : 1); });
  ui.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b || (b as HTMLButtonElement).disabled) return; if (b.classList.contains("rc-dir")) { if (e.detail === 0) tapDir(b); return; } act(b); });
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("keydown", (e) => {
    if (!isOpen || held()) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (phase === "setup" || phase === "result") close(); else if (phase === "net") toLobby(); else { dropRoom(); setup(); resize(); } return; }
    if (phase === "dash" && /^[1-4]$/.test(e.key) && !e.repeat) { e.preventDefault(); tap(Number(e.key) - 1); }
    if (phase === "dash" && dash?.players.length === 1 && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); tap(0, e.key === "ArrowLeft" ? 0 : 1); }
    if (e.key === "Tab") { const f = [...ui.querySelectorAll<HTMLElement>("button:not([disabled]):not([tabindex])")]; if (!f.length) return; const i = f.indexOf(document.activeElement as HTMLElement), j = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : i === f.length - 1 ? 0 : i + 1; e.preventDefault(); f[j].focus(); }
  }, true);
  new ResizeObserver(() => { if (isOpen) resize(); }).observe(el);
}
declare global { interface Window { race: { open: typeof openRace; close: typeof close; peek: () => unknown } } }
window.race = { open: openRace, close, peek: () => ({ phase, fine, lag, heat, heats: heats.map((x) => x.map((r) => r.n)), t: auto?.t ?? dash?.t ?? 0, boost: runners.map((r) => [r.n, r.boost]), course: dash?.course, players: dash?.players.map((p) => ({ x: p.x, row: p.row, trips: p.trips, stars: p.stars, time: p.time })), ranks: ranks.map((x) => [x.r.n, x.time]), code, joined: joined().map((r) => [r.n, r.char, isOn(r)]), seen: seen.map((s) => ({ x: s.x, time: s.time })) }) };
