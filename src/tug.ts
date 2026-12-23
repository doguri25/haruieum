// ============================================================
// 줄다리기 (3.8.0) — 화면 전체 창 #tug. 청군과 백군이 좌우로 줄을 당김
//  - 학생 기기로(phone): QR 로 들어와 자기 화면을 눌러 당김. 한 사람이 당긴 힘의 평균으로 겨뤄 인원이 달라도 공평
//  - 칠판 앞에서(wall): 인터넷 없이. 칠판 왼쪽 절반은 청군, 오른쪽 절반은 백군이 누름. 앞에 나온 사람 수를 적으면 인원이 달라도 공평 (3.19.0)
//  - 개인 점수가 높을수록 조금 세게(power), 인원이 적은 편은 한 사람 힘이 세지고 많은 편은 약해짐 (3.19.0). 모두 칠판에서만 셈하므로 점수는 인터넷으로 가지 않음
//  - 규칙은 tug-sim.ts, 신호는 game-proto.ts, 저장: "sb.tug" { mode, best: 1 또는 3, power, n:[청군, 백군 나온 사람] }. 결과는 저장하지 않음
// ============================================================
import { packSide, pullOf, TUG } from "./game-proto";
import { everyone, GameRoom, type Kid, plain, quitButton } from "./game-room";
import { calm, held, play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { bigText, CHARS, charURL, CLAY, garland, label, limeLine } from "./race-art";
import { netReady } from "./race-config";
import { boosts, boostText } from "./race-sim";
import { addPerson, giftBar, giftPoint } from "./score";
import { storage } from "./storage";
import { drawRope, facing, paws, puller } from "./tug-art";
import { edgeText, golden, LIMIT, MAX, Rope, WIN, worth } from "./tug-sim";

const KEY = "sb.tug", MOST = 15, TEAM = ["청군", "백군"], BAND = ["#2560c9", "#f7f8fb"], TAG: Array<[string, string]> = [["#fff", "#2560c9"], ["#3d2b20", "#fff"]];
type Phase = "setup" | "lobby" | "teams" | "pull" | "round" | "result"; type Side = 0 | 1;
interface Save { mode: "phone" | "wall"; best: 1 | 3; power: boolean; n: [number, number] }
interface Man extends Kid { side: Side; boost: number; sum: number; all: number; heat: number }

let g: Stage, ui: HTMLElement, room: GameRoom, st: Save, phase: Phase = "setup";
let men: Man[] = [], rope = new Rope(WIN.phone), wins = [0, 0], serial = 0, goAt = 0, since = 0, beat = -1, scored = false, heat = [0, 0], lastY = 0, pops: Array<{ x: number; y: number; side: Side; t: number; two: boolean }> = [];

function load(): Save { let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ } return { mode: s.mode === "wall" || !netReady() ? "wall" : "phone", best: s.best === 1 ? 1 : 3, power: s.power !== false, n: [0, 1].map((i) => Math.min(MOST, Math.max(1, Math.round(Number(s.n?.[i])) || 1))) as [number, number] }; }
const wall = () => st.mode === "wall", go = (p: Phase) => { phase = p; g.phase = p; since = 0; };
const team = (s: Side) => men.filter((m) => m.side === s), need = () => (st.best === 3 ? 2 : 1);
/** 출발하고 지난 시간(초). 칠판 앞에서 할 때는 알람이 떠 있는 동안 멈춤 */
const time = () => (wall() ? g.clock - goAt : (room.net!.now() - goAt) / 1000);
/** 힘을 나눌 사람 수. 학생 기기로 할 때는 지금 이어진 학생만 */
const heads = (): [number, number] => (wall() ? st.n : ([0, 1].map((s) => team(s as Side).filter((m) => room.isOn(m)).length) as [number, number]));
/** 점수 힘을 다시 셈. 점수가 가장 높은 학생이 +6%, 나머지는 비례 */
const empower = () => { const b = boosts(men.map((m) => m.score), st.power); men.forEach((m, i) => { m.boost = b[i]; }); };
/** 이름 없는 응원단 (준비 화면과 칠판 앞에서) */
const crew = (): Man[] => CHARS.map((c, i) => ({ n: 0, name: "", char: c.id, band: "", score: 0, side: (i % 2) as Side, boost: 1, sum: 0, all: 0, heat: 0 }));

// ---------------------------------------------------------------- 준비 · 편 나누기
function setup() {
  men = crew(); rope = new Rope(1); wins = [0, 0]; go("setup");
  ui.innerHTML = `<div class="tg-setup"><div class="rc-head"><h2>줄다리기</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="줄다리기 닫기"><i data-lucide="x"></i></button></div>
    <div class="rc-modes" role="group" aria-label="하는 방법">${netReady() ? `<button type="button" data-mode="phone" aria-pressed="${!wall()}"><b>학생 기기로</b><span>QR로 들어와 자기 화면을 빠르게 눌러요</span></button>` : ""}
      <button type="button" data-mode="wall" aria-pressed="${wall()}"><b>칠판 앞에서</b><span>두 편 대표가 칠판의 자기 쪽을 눌러요</span></button></div>
    <div class="tg-foot"><div class="tg-opts"><button type="button" class="rc-opt" data-do="best" role="switch" aria-checked="${st.best === 3}"><span>세 판 가운데 두 판 먼저 이기기</span><i class="rc-sw" aria-hidden="true"></i></button>
      ${wall() ? `<div class="rc-opt tg-heads"><span>앞에 나온 사람</span>${[0, 1].map((s) => `<span class="rc-step is-${s}">${TEAM[s]}<button type="button" data-head="${s}-0" aria-label="${TEAM[s]} 한 명 빼기"${st.n[s] <= 1 ? " disabled" : ""}><i data-lucide="minus"></i></button><b>${st.n[s]}명</b><button type="button" data-head="${s}-1" aria-label="${TEAM[s]} 한 명 더하기"${st.n[s] >= MOST ? " disabled" : ""}><i data-lucide="plus"></i></button></span>`).join("")}</div>` : `<button type="button" class="rc-opt" data-do="power" role="switch" aria-checked="${st.power}"><span>개인 점수만큼 조금 세게</span><i class="rc-sw" aria-hidden="true"></i></button>`}</div><button type="button" class="rc-go" data-do="go"><b>${wall() ? "시작" : "QR 띄우기"}</b></button></div>
    <p class="tg-tip">줄이 노랗게 바뀌고 ‘영차!’가 나올 때 누르면 두 배로 세요. 인원이 다르면 적은 편은 한 사람 힘이 세지고, 많은 편은 약해져요.</p></div>`; icons();
}
function split(how: "mix" | "odd" | "half") {
  const v = [...men]; if (how === "mix") for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
  const first = Math.random() < 0.5 ? 0 : 1; v.forEach((m, i) => { m.side = (how === "odd" ? (m.n % 2 ? 0 : 1) : how === "half" ? (i < v.length / 2 ? 0 : 1) : (i + first) % 2) as Side; });
}
/** 새로 들어온 학생은 인원이 적은 편으로 */
function gather() { for (const j of room.joined()) { const m = men.find((x) => x.n === j.n); if (m) { m.uid = j.uid; m.char = j.char; m.score = j.score; } else if (room.isOn(j)) men.push({ ...j, side: team(0).length <= team(1).length ? 0 : 1, boost: 1, sum: 0, all: 0, heat: 0 }); } const seat = room.data?.seat ?? {}; men = men.filter((m) => seat[m.n] === m.uid).sort((a, b) => a.n - b.n); empower(); }
function teams() {
  go("teams"); const n = heads(), lean = (s: Side) => edgeText(n[s], n[1 - s]), col = (s: Side) => `<section class="tg-side is-${s}"><h3>${TEAM[s]} <small>${team(s).length}명</small>${lean(s) && `<em>${lean(s)}</em>`}</h3><div>${team(s).map((m) => `<button type="button" data-move="${m.n}" class="${room.isOn(m) ? "" : "is-gone"}" aria-label="${esc(m.name)}, ${TEAM[1 - s]}으로 옮기기"><img src="${charURL(m.char, BAND[s])}" alt="" draggable="false"><b>${esc(m.name)}</b>${boostText(m.boost) && `<small>${boostText(m.boost)}</small>`}</button>`).join("")}</div></section>`;
  const ok = team(0).length && team(1).length, keep = [...ui.querySelectorAll(".tg-side > div")].map((d) => d.scrollTop);
  ui.innerHTML = `<div class="rc-sheet"><div class="rc-head"><h2>편 나누기</h2><button type="button" class="rc-x" data-do="lobby" title="돌아가기" aria-label="QR 화면으로 돌아가기"><i data-lucide="x"></i></button></div>
    <div class="tg-teams">${col(0)}${col(1)}</div>
    <div class="tg-foot"><div class="tg-how"><button type="button" class="rc-btn" data-split="mix"><i data-lucide="shuffle"></i>골고루 섞기</button><button type="button" class="rc-btn" data-split="odd">홀수·짝수</button><button type="button" class="rc-btn" data-split="half">앞번호·뒷번호</button><span>학생을 누르면 다른 편으로 가요</span></div><button type="button" class="rc-go" data-do="start"${ok ? "" : " disabled"}><b>시작!</b>${ok ? "" : "<small>두 편에 한 명씩은 있어야 해요</small>"}</button></div></div>`; icons();
  [...ui.querySelectorAll(".tg-side > div")].forEach((d, i) => { d.scrollTop = keep[i] ?? 0; });
}

// ---------------------------------------------------------------- 당기기
let starting = false;
const dots = (s: Side) => (st.best === 3 ? `<span class="tg-dots" role="img" aria-label="${wins[s]}판 이김">${[0, 1].map((i) => `<i class="${i < wins[s] ? "is-won" : ""}"></i>`).join("")}</span>` : "");
async function start() {
  if (starting) return; rope = new Rope(wall() ? WIN.wall : WIN.phone); beat = -1; heat = [0, 0]; pops = [];
  if (wall()) goAt = g.clock + 3.4;
  else {
    gather(); if (!team(0).length || !team(1).length) { teams(); return; } const mine = room.ticket, at = room.net!.now() + 4000, r = room.next(); starting = true;
    try { await room.send({ r, p: "go", seed: TUG.PULL, go: at, b: Object.fromEntries(men.map((m) => [m.n, packSide(m.side, !room.isOn(m))])) }); } catch { if (mine === room.ticket) { room.cancel(r); go("teams"); plain(ui, "시작 신호를 보내지 못했어요", "인터넷이 끊겼는지 확인해요.", `<button type="button" class="rc-btn is-main" data-do="again">다시 시작</button>`, quitButton("lobby", "대기실로")); } return; } finally { starting = false; }
    if (mine !== room.ticket) return; serial = r; goAt = at;
  }
  men.forEach((m) => { m.sum = m.heat = 0; }); go("pull");
  ui.innerHTML = `${quitButton("quit")}<div class="tg-hud"><p class="is-0">${dots(0)}<b>${TEAM[0]}</b><small></small></p><b class="tg-sec" aria-hidden="true">${LIMIT}</b><p class="is-1"><small></small><b>${TEAM[1]}</b>${dots(1)}</p></div>${wall() ? `<div class="tg-pads" aria-hidden="true">${[0, 1].map((s) => `<div class="tg-pad is-${s}"><b>${TEAM[s]}</b><span>여기를 빠르게 눌러요</span></div>`).join("")}</div>` : ""}`; icons(); lean();
}
/** 두 편의 인원이 다르면 한 사람 힘이 얼마나 달라졌는지 (끊긴 학생이 생기면 바로 바뀜) */
function lean() { const n = heads(); ui.querySelectorAll(".tg-hud p").forEach((p, s) => { const t = n[0] && n[1] && n[0] !== n[1] ? `${n[s]}명 ${edgeText(n[s], n[1 - s]).replace("한 사람 ", "")}` : "", e = p.querySelector("small")!; if (e.textContent !== t) e.textContent = t; }); }
/** 학생들이 보낸 힘. 손으로 낼 수 있는 빠르기를 넘으면 거기까지만 셈 */
function absorb() {
  if (phase === "teams") { const n = men.length, on = men.filter((m) => room.isOn(m)).length; gather(); if (men.length !== n || men.filter((m) => room.isOn(m)).length !== on || ui.querySelectorAll(".tg-side button.is-gone").length !== men.length - on) teams(); return; }
  if (phase !== "pull" || rope.winner !== null) return; const t = time(), live = heads(); lean();
  for (const m of men) { const r = room.data?.run?.[m.uid!]; if (!r || r.r !== serial) continue; const to = Math.min(pullOf(r.x), MAX * Math.max(0, t + 0.3)), d = to - m.sum; if (d <= 0) continue; m.sum = to; m.all += d; m.heat = Math.min(1, m.heat + d / 7); rope.add(m.side, d * m.boost, live[m.side]); }
}
/** 칠판 앞에서 한 번 누름 */
function tug(side: Side, x: number, y: number) { const t = time(); if (phase !== "pull" || !wall() || t < 0 || t >= LIMIT || rope.winner !== null || held()) return; const k = worth(t); rope.add(side, k, (2 * st.n[side]) / (st.n[0] + st.n[1])); heat[side] = Math.min(1, heat[side] + 0.16 * k); men.forEach((m) => { if (m.side === side) m.heat = heat[side]; }); if (pops.length < 40) pops.push({ x, y, side, t: 0, two: k > 1 }); ui.querySelectorAll(".tg-pad")[side]?.animate?.([{ filter: "brightness(1.25)" }, { filter: "none" }], 140); }
function finish() {
  const w = rope.winner!; if (w) wins[w < 0 ? 0 : 1]++; const s = w < 0 ? 0 : 1, over = !!w && wins[s] >= need(); go("round");
  if (!wall()) void room.send({ r: serial, p: "end", seed: TUG.PULL }, Object.fromEntries(men.map((m) => [m.n, !w ? 3 : m.side === s ? 1 : 2]))).catch(() => undefined);
  play(w ? [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.45]] : [[523, 0, 0.2], [523, 0.24, 0.3]]); ui.querySelector(".tg-pads")?.remove();
  ui.querySelector(".tg-hud")!.classList.add("is-over"); ui.querySelectorAll(".tg-dots").forEach((d, i) => { d.outerHTML = dots(i as Side); }); ui.insertAdjacentHTML("beforeend", `<div class="tg-end"><h2 role="status">${w ? `${TEAM[s]}이 이겼어요!` : "비겼어요!"}</h2>${st.best === 3 ? `<p>${TEAM[0]} ${wins[0]} 대 ${wins[1]} ${TEAM[1]}</p>` : ""}<div class="rc-row"><button type="button" class="rc-btn is-main" data-do="${over ? "result" : "again"}">${over ? "결과 보기" : w ? "다음 판" : "다시 겨루기"}</button>${over ? "" : `<button type="button" class="rc-btn" data-do="${wall() ? "setup" : "result"}">그만하기</button>`}</div></div>`);
  window.setTimeout(() => { if (phase === "round") ui.querySelector<HTMLElement>(".tg-end .is-main")?.focus({ preventScroll: true }); }, 700);
}
function result() {
  const w = wins[0] === wins[1] ? null : ((wins[0] > wins[1] ? 0 : 1) as Side), top = wall() ? [] : [...men].filter((m) => m.all).sort((a, b) => b.all - a.all).slice(0, 5); go("result"); play([[523, 0, 0.18], [659, 0.16, 0.18], [784, 0.32, 0.18], [1047, 0.48, 0.5]]);
  ui.innerHTML = `<div class="rc-result tg-result"><h2>${w === null ? "두 편이 비겼어요" : `${TEAM[w]} 승리!`}</h2><p class="tg-score"><span class="is-0">${TEAM[0]}<b>${wins[0]}</b></span><span class="is-1">${TEAM[1]}<b>${wins[1]}</b></span></p>
    ${top.length ? `<h3>가장 힘껏 당긴 친구</h3><ol class="rc-list">${top.map((m, i) => `<li><i>${i + 1}</i><img src="${charURL(m.char, BAND[m.side])}" alt=""><b>${esc(m.name)}</b><small>${TEAM[m.side]}, 힘 ${Math.round(m.all)}</small></li>`).join("")}</ol>` : ""}
    ${!wall() && w !== null ? giftBar("개인", [["gift", "이긴 편 모두 #점"]]) : ""}
    <div class="rc-row"><button type="button" class="rc-btn" data-do="setup">준비 화면으로</button><button type="button" class="rc-btn" data-do="close">닫기</button>${wall() ? "" : `<button type="button" class="rc-btn" data-do="reteam">편 다시 나누기</button>`}<button type="button" class="rc-btn is-main" data-do="rematch">한 번 더</button></div></div>`; icons(); ui.querySelector<HTMLElement>(".is-main")?.focus();
}
function gift() { if (scored) return; scored = true; const w = wins[0] > wins[1] ? 0 : 1; addPerson(Object.fromEntries(team(w).map((m) => [m.n, giftPoint()])), "줄다리기", "hand-grab"); ui.querySelector(".ox-gift")!.innerHTML = `<span role="status">${TEAM[w]} ${team(w).length}명에게 ${giftPoint()}점씩 더했어요. 점수판에서 되돌릴 수 있어요</span>`; }

// ---------------------------------------------------------------- 그리기
/** 깃발이 이만큼(화면 너비) 움직이면 이김 */
const REACH = 0.075;
function draw(dt: number) {
  if (!g?.w) return; const { w, h, c } = g; since += dt; const still = calm(), T = g.clock; // 준비 화면과 숫자를 셀 때는 멈춘 그림이고, 줄과 캐릭터는 누군가 당길 때만 움직임 (3.18.0)
  if (phase === "result") { const s = wins[0] === wins[1] ? null : wins[0] > wins[1] ? 0 : 1; g.cheer(s === null ? men.slice(0, 24) : team(s).slice(0, 24), since, s === null ? undefined : BAND[s]); return; }
  const pads = wall() && phase === "pull", demo = phase === "setup", foot = h * (pads ? 0.5 : demo ? 0.46 : wall() ? 0.8 : 0.68), sky = foot * 0.56;
  g.backdrop((q) => { g.field(q, sky); q.fillStyle = CLAY[1]; q.fillRect(0, foot + h * 0.07, w, h); garland(q, w, h * 0.13); for (const s of [-1, 0, 1]) limeLine(q, w / 2 + s * REACH * w, foot - h * 0.1, w / 2 + s * REACH * w, foot + h * 0.075, s ? 5 : 8, s ? [14, 10] : []); });
  if (phase !== "setup" && phase !== "pull" && phase !== "round") return;
  const t = phase === "pull" ? time() : phase === "round" ? LIMIT : 0, gold = phase === "pull" && rope.winner === null && golden(t); if (phase === "pull") step(t); if (!demo) rope.step(dt);
  const mid = w / 2 + rope.y * REACH * w, win = phase === "round" ? rope.winner : null, size = Math.max(team(0).length, team(1).length, 3), rows = size <= 3 ? 1 : size <= 8 ? 2 : 3, gap = w * 0.06, step1 = (w * (0.5 - REACH) - gap - w * 0.02) / size, ch = Math.min(foot * 0.42, step1 * rows * 1.45), deep = 0.09, ry = foot + ch * ((deep * (rows - 1)) / 2 - 0.31);
  const moved = dt ? (rope.y - lastY) / dt : 0; lastY = rope.y;
  const lineUp = men.map((m) => ({ m, i: men.filter((x) => x.side === m.side).indexOf(m) })).map((x) => ({ ...x, r: rows - 1 - (x.i % rows) })).sort((a, b) => a.r - b.r || b.i - a.i), grip: Array<() => void> = [];
  const a = Math.max(-20, mid - gap - step1 * (team(0).length + 0.3) - ch * 0.2), b = Math.min(w + 20, mid + gap + step1 * (team(1).length + 0.3) + ch * 0.2), string = (y: number) => drawRope(c, a, b, y, ch * 0.085, mid, gold, still || win !== null ? 0 : Math.sin(T * 9) * h * 0.003 * Math.min(1, 2 * Math.max(0, ...men.map((m) => m.heat))));
  // 승부가 나면 줄을 땅에 내려놓음
  if (win !== null) string(ry + (foot - ch * 0.12 - ry) * Math.min(1, since * 3));
  for (const { m, i, r } of lineUp) {
    m.heat = Math.max(0, m.heat - dt * 1.6); const dir = m.side ? 1 : -1, x = mid + dir * (gap + (i + 0.6) * step1), y = foot + (r - (rows - 1) / 2) * ch * deep, won = win && win === dir, lost = win && win !== dir, on = wall() || demo || room.isOn(m);
    c.fillStyle = "rgba(80,50,30,.2)"; c.beginPath(); c.ellipse(x - dir * ch * 0.08, y, ch * 0.3, ch * 0.06, 0, 0, 7); c.fill(); c.globalAlpha = on ? 1 : 0.35;
    if (win === null) { const f = t < 0 ? 0.08 : Math.min(1, (demo ? 0.45 : 0.3) + m.heat * (0.6 + (still ? 0 : Math.sin(T * (gold ? 9 : 5) + i * 0.7) * 0.12))); puller(c, m.char, BAND[m.side], m.side, f, x, y, ch, ry, g.dpr); if (on && (rows < 3 || r)) grip.push(() => paws(c, m.char, m.side, x, ry, ch)); }
    else facing(c, m.char, BAND[m.side], won ? "happy" : lost && since < 1.6 ? "trip" : "stand", m.side, still ? 0.25 : T * 1.2 + i * 0.13, x, y, ch, g.dpr);
    c.globalAlpha = 1;
    // 끌려가는 쪽은 발밑에 흙먼지
    if (!still && moved * dir < -0.12) for (let q = 0; q < 3; q++) { const k = (T * 2.2 + q * 0.33 + i * 0.17) % 1; c.fillStyle = `rgba(255,244,220,${0.75 * (1 - k)})`; c.beginPath(); c.arc(x - dir * ch * (0.3 - k * 0.24), y - k * ch * 0.1, ch * (0.03 + k * 0.05), 0, 7); c.fill(); }
  }
  if (win === null) { string(ry); grip.forEach((f) => f()); }
  // 이름표: 당기고 있으면 또렷하게
  if (!wall() && !demo) for (const s of [0, 1] as const) { const v = team(s), per = Math.min(6, Math.max(3, Math.ceil(v.length / Math.ceil(v.length / 6)))), nr = Math.ceil(v.length / per), cw = (w * 0.47) / per, rh = Math.min(h * 0.068, (h * 0.21) / nr), fs = Math.min(h * 0.036, rh * 0.62, cw * 0.24), y0 = foot + h * 0.105 + rh / 2; v.forEach((m, i) => { const k = Math.min(per, v.length - Math.floor(i / per) * per), x = w * (s ? 0.75 : 0.25) + (s ? 1 : -1) * (i % per - (k - 1) / 2) * cw; label(c, m.name, x, y0 + Math.floor(i / per) * rh, fs * (1 + m.heat * 0.18), room.isOn(m) ? TAG[s][0] : "#6b5444", room.isOn(m) ? TAG[s][1] : "rgba(226,214,196,.95)"); }); }
  pops = pops.filter((p) => (p.t += dt) < 0.45); for (const p of pops) { const k = p.t / 0.45; c.globalAlpha = 1 - k; c.strokeStyle = p.two ? "#ffd43b" : "#fff"; c.lineWidth = 10 * (1 - k) + 2; c.beginPath(); c.arc(p.x, p.y, 24 + k * 80, 0, 7); c.stroke(); c.globalAlpha = 1; }
  const big = h * (pads ? 0.12 : 0.17), by = sky * 0.74; if (phase === "pull") { if (t < 0) bigText(c, String(Math.min(3, Math.max(1, Math.ceil(-t)))), w / 2, by, big * 1.3, "#ffd43b"); else if (t < 0.9) bigText(c, "당겨!", w / 2, by, big, "#ff6b5e"); else if (gold) bigText(c, "영차!", w / 2, by, big, "#ffd43b"); }
}
function step(t: number) {
  const s = ui.querySelector(".tg-sec"), left = String(Math.max(0, Math.min(LIMIT, Math.ceil(LIMIT - t)))); if (s && s.textContent !== left) { s.textContent = left; s.classList.toggle("is-low", t > LIMIT - 5); }
  const b = Math.floor(t < 0 ? t : t / 4 + (golden(t) ? 0.5 : 0) + 100) + (golden(t) ? 1000 : 0); if (b !== beat) { const was = beat; beat = b; if (t < 0 && t > -3) play([[523, 0, 0.12]]); else if (t >= 0 && was < 0) play([[1047, 0, 0.35]]); else if (golden(t)) play([[392, 0, 0.12], [587, 0.15, 0.28]]); }
  ui.querySelector(".tg-pads")?.classList.toggle("is-gold", golden(t) && rope.winner === null); heat = heat.map((x) => Math.max(0, x - 0.02)) as [number, number]; if (rope.winner === null && t >= LIMIT + (wall() ? 0 : 0.6)) rope.timeUp(); if (rope.winner !== null) finish();
}

// ---------------------------------------------------------------- 단추 · 여닫기
const quit = () => { if (wall()) setup(); else room.back(); };
function match() { wins = [0, 0]; scored = false; men.forEach((m) => { m.all = 0; }); void start(); }
function act(b: HTMLElement) {
  // 정신없이 두드리던 손이 막 뜬 단추를 누르지 않게
  const d = b.dataset; if (wall() && phase === "round" && since < 0.6) return;
  switch (d.do) {
    case "close": g.close(); return; case "setup": room.drop(); setup(); return; case "best": st.best = st.best === 3 ? 1 : 3; storage.setItem(KEY, JSON.stringify(st)); setup(); ui.querySelector<HTMLElement>('[data-do="best"]')?.focus(); return;
    case "go": if (wall()) { men = crew(); match(); } else void room.open(); return; case "netgo": men = []; gather(); split("mix"); teams(); return; case "lobby": room.back(); return; case "quit": quit(); return;
    case "power": st.power = !st.power; storage.setItem(KEY, JSON.stringify(st)); setup(); ui.querySelector<HTMLElement>('[data-do="power"]')?.focus(); return;
    case "start": case "rematch": match(); return; case "again": void start(); return; case "result": if (wins[0] + wins[1]) result(); else quit(); return; case "reteam": gather(); teams(); return; case "gift": gift(); return;
  }
  if (d.head) { const [s, up] = d.head.split("-").map(Number); st.n[s] = Math.min(MOST, Math.max(1, st.n[s] + (up ? 1 : -1))); storage.setItem(KEY, JSON.stringify(st)); setup(); ui.querySelector<HTMLElement>(`[data-head="${d.head}"]`)?.focus(); return; }
  if (d.kick) room.tapKid(d.kick); else if (d.split) { split(d.split as "mix"); teams(); ui.querySelector<HTMLElement>(`[data-split="${d.split}"]`)?.focus(); } else if (d.move) { const m = men.find((x) => x.n === Number(d.move)); if (m) { m.side = m.side ? 0 : 1; teams(); ui.querySelector<HTMLElement>(`[data-move="${m.n}"]`)?.focus({ preventScroll: true }); } }
  else if (d.mode) { st.mode = d.mode as Save["mode"]; storage.setItem(KEY, JSON.stringify(st)); setup(); ui.querySelector<HTMLElement>(`[data-mode="${d.mode}"]`)?.focus(); }
}

export function openTug() { g.open(); }
export function initTug() {
  g = new Stage("tug", "줄다리기", {
    draw, act, still: () => phase === "lobby" || phase === "teams", open: () => { st = load(); setup(); void document.fonts?.load("40px Jua", "영차당겨!청백군0123456789" + everyone().map((k) => k.name).join("")).catch(() => undefined); }, close: () => { room.drop(); men = []; phase = "setup"; },
    esc: () => { if (phase === "setup" || phase === "result") g.close(); else if (phase === "lobby") { room.drop(); setup(); } else quit(); },
    key: (e) => { const s = e.code === "ArrowLeft" || e.code === "KeyA" ? 0 : e.code === "ArrowRight" || e.code === "KeyL" ? 1 : -1; if (s < 0 || phase !== "pull" || !wall()) return false; if (!e.repeat) tug(s as Side, g.w * (s ? 0.75 : 0.25), g.h * 0.78); return true; },
  }); ui = g.ui; st = load();
  g.el.addEventListener("pointerdown", (e) => { if (phase !== "pull" || !wall() || (e.target as HTMLElement).closest("button")) return; e.preventDefault(); const r = g.el.getBoundingClientRect(), x = e.clientX - r.left; tug(x < r.width / 2 ? 0 : 1, x, e.clientY - r.top); });
  room = new GameRoom(ui, { kids: () => everyone(), wait: TUG.LOBBY, go: "편 나누기", stuck: (on) => (on.length < 2 ? "두 명부터 할 수 있어요" : ""), phase: () => (phase === "lobby" ? "lobby" : phase === "teams" || phase === "pull" || phase === "round" || phase === "result" ? "play" : ""), lobby: () => { men = []; go("lobby"); }, changed: absorb, small: (k) => { const a = room.joined(), b = boosts(a.map((x) => x.score), st.power)[a.findIndex((x) => x.n === k.n)] ?? 1; return st.power ? `${k.score}점${boostText(b)}` : `${k.n}번`; } });
}
declare global { interface Window { tug: { open: typeof openTug; close: () => void; peek: () => unknown } } }
window.tug = { open: openTug, close: () => g.close(), peek: () => ({ phase, t: phase === "pull" ? time() : null, pull: rope.pull, y: rope.y, winner: rope.winner, wins, code: room.code, joined: room.joined().map((k) => [k.n, k.char, room.isOn(k)]), men: men.map((m) => ({ n: m.n, side: m.side, boost: m.boost, sum: m.sum, all: m.all })), fine: g.fine }) };
