// ============================================================
// 학생 기기 화면 (3.6.0) — 칠판의 QR 로 들어와 번호·캐릭터를 고르고, 자기 화면에서 크게 보며 직접 달림
//  - 3.15.0: 선생님 휴대폰 리모컨(remote.ts)도 같은 주소로 들어옴
//  - 3.8.0: 같은 방 번호로 OX 퀴즈(ox.ts)와 줄다리기(tug.ts)도 함. 3.10.0: 투표(poll.ts)도. 무슨 놀이인지는 칠판이 보낸 신호로 앎(game-proto.ts)
//  - 달리기 계산은 이 기기에서 함(race-sim). 칠판에는 위치만 보냄 → 인터넷이 느려도 조종이 밀리지 않음
//  - 출발 시각은 서버 시계로 맞춤. 화면을 껐다 켜거나 새로 고쳐도 지금 시각에 맞춰 이어 달림
//  - 이름은 묻지도 보내지도 않음. 이 기기에는 고른 캐릭터만 기억함
// ============================================================
import "@fontsource/jua";
import "./student.css";
import { BANDS, bigText, CHARS, charOf, charURL, lookOf, putChar } from "../src/race-art";
import { DashRace, makeCourse, runSpeed, STEP } from "../src/race-sim";
import * as net from "../src/race-net";
import { askOf, baseOf, countOf, gameOf, idOf, lookIn, packAsk, sideOf, type Game } from "../src/game-proto";
import { SLOTS, wearIn, WEARS } from "../src/wear";
import { wearURL } from "../src/wear-art";
import { showOX, stopOX } from "./ox";
import { missed, showMath, stopMath } from "./math";
import { showPoll, stopPoll } from "./poll";
import { isRemote, showRemote, stopRemote } from "./remote";
import { showSignal, stopSignal } from "./signal";
import { bandOf, pulled, showTug, stopTug } from "./tug";
import { EDGE, fill, guard, stay } from "./stay";
import { drawLane, feet, type Lane, paintLane, perUnit } from "../src/race-track";

const app = document.getElementById("app")!, cv = document.getElementById("track") as HTMLCanvasElement, c = cv.getContext("2d")!;
let code = "", n = "", char = "", view = "", note = "", nums: string[] = [], seats: Record<string, string> = {}, seated = false, state: net.RoomState | null = null, rank: Record<string, number> | null = null;
let side: 0 | 1 = 0, race: DashRace | null = null, round = -1, sent = 0, sentAs = "", time = 0, w = 0, h = 0, dpr = 1, lane: Lane = { left: 0, width: 0, H: 0, tw: 0, ch: 0 }, bg: HTMLCanvasElement | null = null, stops: Array<() => void> = [], raf = 0;

const band = () => BANDS[(Number(n) - 1 + 90) % BANDS.length];
const saved = () => { try { return charOf(localStorage.getItem("hr.char") ?? "")?.id; } catch { return undefined; } };
const keepChar = () => { try { localStorage.setItem("hr.char", char); } catch { /* 저장이 막힌 기기 */ } };
/** 꾸민 모습 (3.22.0). 칠판이 신호에 얹어 보냄. 놀이 중에 끼지 못한 때는 기다리며 보던 모습 그대로 */
let worn = 0, slots = 0, tick = 0, busy = 0;
const look = () => lookOf(char, worn);
function dress() { const b = state!.b?.[n], k = b === undefined ? null : lookIn(b), was = worn; if (k) worn = k.wear; else if (state!.p === "wait") worn = 0; slots = state!.p === "wait" ? k?.slots ?? 0 : 0; if (worn !== was) busy = 0; }
const secs = (t: number) => `${t.toFixed(2)}초`;
function page(name: string, html: string, cls = "") { view = name; app.innerHTML = `<div class="page ${cls}">${html}</div>`; }
const on = (sel: string, fn: (b: HTMLElement) => void) => app.querySelectorAll<HTMLElement>(sel).forEach((b) => b.addEventListener("click", () => fn(b)));

// ---------------------------------------------------------------- 들어오기
function askCode(msg = "") {
  leave(); page("code", `<h1>방 번호를 적어요</h1><p class="${msg ? "warn" : ""}" role="status">${msg || "칠판에 보이는 여섯 글자예요"}</p><form><input class="code" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="방 번호"><p><br><button class="main">들어가기</button></p></form>`, "mid");
  const f = app.querySelector("form")!, i = f.querySelector("input")!; f.addEventListener("submit", (e) => { e.preventDefault(); const k = net.cleanCode(i.value); if (k.length < 6) { askCode("여섯 글자를 모두 적어요"); return; } if (location.hash === `#${k}`) void enter(k); else location.hash = k; }); i.focus();
}
function trouble() { page("error", `<h1>연결하지 못했어요</h1><p>와이파이가 켜져 있는지 보고 다시 눌러요.</p><button class="main">다시 연결</button>`, "mid"); on(".main", () => void enter(code)); }
function leave() { stay(false); stops.forEach((f) => f()); stops = []; n = ""; state = rank = null; seats = {}; seated = false; stopRun(); stopOX(true); stopTug(true); stopMath(true); stopPoll(true); stopSignal(); stopRemote(); }

async function enter(k: string) {
  leave(); code = k; page("load", `<h1>들어가는 중이에요</h1>`, "mid");
  try {
    await net.within(net.connect()); if (!(await net.roomExists(k))) { askCode("그런 방이 없어요. 칠판의 방 번호를 다시 봐요"); return; }
    const mine = await net.myInfo(k); if (code !== k) return; if (mine) { n = mine.n; mark(mine.c); }
  } catch { if (code === k) trouble(); return; }
  stops.push(
    net.watch<number>(k, "at", (v) => { if (v === null) bye(); }),
    net.watch<Record<string, true>>(k, "nums", (v) => { nums = Object.keys(v ?? {}); if (view === "nums" || view === "load") route(); }),
    net.watch<Record<string, string>>(k, "seat", (v) => { seats = v ?? {}; seated = true; if (gameOf(state?.seed) === "remote") route(); else if (n && seats[n] !== net.me() && view !== "sit") { n = ""; stopRun(); note = "선생님이 자리를 비웠어요. 번호를 다시 골라요"; route(); } else if (view === "nums") route(); }),
    net.watch<Record<string, number>>(k, "rank", (v) => { rank = v; if (state?.p === "end") route(); }),
    net.watch<net.RoomState>(k, "s", (v) => { state = v; if (v && view !== "sit") { alive(); route(); } }),
    net.online((ok) => { line = ok; if (ok) { alive(); window.setTimeout(regain, 1200); } }),
  );
  const beat = window.setInterval(() => { if (!document.hidden) { alive(); regain(); } }, 15000); stops.push(() => window.clearInterval(beat));
}
/** 이미 앉아 있던 자리의 캐릭터 */
function mark(c: string) { char = charOf(idOf(c))?.id ?? CHARS[0].id; tick = (askOf(c)?.tick ?? 0) + 1; }
let line = false;
/** 이어져 있다고 다시 알림 (3.16.0). QR을 두 번 찍어 탭이 둘이면, 옛 탭을 닫을 때 서버가 '끊김' 으로 적어 놀이에서 빠졌음 */
function alive() { if (n && line) void net.here(code).catch(() => undefined); }
/** 번호를 누른 때 인터넷이 끊겼다가 나중에 자리에 앉은 경우: 그 번호로 이어서 (예전엔 새로 고칠 때까지 어떤 번호도 고를 수 없었음) */
function regain() {
  if (n || !line || view === "sit" || gameOf(state?.seed) === "remote") return; const k = Object.keys(seats).find((x) => seats[x] === net.me()); if (!k) return;
  void net.myInfo(code).then((m) => { if (n || view === "sit" || !m || m.n !== k) return; n = k; mark(m.c); note = ""; alive(); view = ""; route(); }).catch(() => undefined);
}
function bye() { const far = isRemote(); leave(); page("bye", far ? `<h1>연결을 끊었어요</h1><p>다시 쓰려면 칠판의 ‘휴대폰 리모컨’에서 새 QR을 찍어요.</p>` : `<h1>다 끝났어요</h1><p>또 하려면 칠판의 새 QR을 찍어요.</p>`, "mid"); }

/** 지금 상태에 맞는 화면으로 */
function route() {
  if (!state) return; if (gameOf(state.seed) === "remote") { view = "remote"; showRemote(state, seated ? seats : null, { app, code }); return; }
  if (!n) { stopOX(); stopTug(); stopMath(); stopPoll(); stopSignal(); pickNumber(); return; } dress(); const game = gameOf(state.seed), playing = state.p === "go" && !!state.b?.[n]; stay(game === "race" || game === "tug" || game === "math");
  if (!playing || game !== "race") stopRun(); if (!playing || game !== "ox") stopOX(); if (!playing || game !== "tug") stopTug(); if (!playing || game !== "math") stopMath(); if (!playing || game !== "poll") stopPoll(); if (!playing || game !== "signal") stopSignal();
  if (playing) { if (game === "race") { if (round !== state.r) void startRun(state); return; } if (!lock) awake(); if (game === "tug") side = sideOf(state.b![n]); view = game; if (game === "signal") { showSignal(state, { app, code, n, char: look(), band: band(), change }); return; } (game === "ox" ? showOX : game === "poll" ? showPoll : game === "math" ? showMath : showTug)(state, { app, code, n, char: look(), band: band() }); return; }
  if (state.p === "end" && rank?.[n]) result(game); else wait(game);
}

// ---------------------------------------------------------------- 번호 고르기
function pickNumber() {
  // 여럿이 한꺼번에 들어올 때 다시 그리면 누르던 손가락을 놓치므로, 이미 떠 있으면 바뀐 번호만 고침
  const have = [...app.querySelectorAll<HTMLButtonElement>(".nums [data-n]")];
  if (view !== "nums" || have.map((b) => b.dataset.n).join() !== nums.join()) {
    page("nums", `<h1>내 번호를 눌러요</h1>${note ? `<p class="warn" role="status">${note}</p>` : ""}<div class="nums">${nums.map((k) => `<button data-n="${k}"><b>${k}</b></button>`).join("")}</div>`); on("[data-n]", (b) => void sit(b.dataset.n!));
  }
  app.querySelectorAll<HTMLButtonElement>(".nums [data-n]").forEach((b) => { const k = b.dataset.n!, taken = !!seats[k]; if (b.disabled !== taken) { b.disabled = taken; b.innerHTML = `<b>${k}</b>${taken ? "<small>들어왔어요</small>" : ""}`; } });
}
async function sit(k: string) {
  // 누른 김에 화면 가득 (안 되는 기기는 그냥 넘어감)
  fill(); page("sit", `<h1>${k}번으로 들어가는 중이에요</h1>`, "mid"); note = "";
  worn = slots = 0; const b = state?.b?.[k], as = (b && CHARS[lookIn(b).char - 1]?.id) || saved() || CHARS[(Number(k) - 1) % CHARS.length].id; // 칠판에 정해 둔 내 캐릭터가 먼저 (여럿이 돌려 쓰는 태블릿)
  try { await net.sit(code, k, as); if (view !== "sit") return; n = k; char = as; void net.here(code).catch(() => undefined); }
  catch (e) { if (view !== "sit") return; note = (e as Error).message === "timeout" ? "인터넷이 느려요. 다시 눌러 봐요" : "그 번호는 방금 다른 친구가 골랐어요"; }
  view = ""; route();
}

// ---------------------------------------------------------------- 기다리기
let lock: { release(): Promise<void> } | null = null;
/** 기다리는 동안 화면이 꺼지지 않게 */
function awake() { void (navigator as any).wakeLock?.request("screen").then((x: typeof lock) => { lock = x; }).catch(() => undefined); }
document.addEventListener("visibilitychange", () => { if (!document.hidden && n && lock) awake(); if (!document.hidden) { alive(); regain(); } });
const SOON: Record<Game, [string, string, string, string]> = {
  race: ["곧 출발해요", "가운데를 빠르게 눌러 달리고, 양옆을 눌러 장애물을 피해요", "친구들이 달리고 있어요", "다음 판에 함께 달려요"],
  ox: ["곧 퀴즈를 시작해요", "문제는 칠판에서 읽고 여기서는 O·X만 눌러요", "친구들이 문제를 풀고 있어요", "다음 문제부터 함께 풀어요"],
  tug: ["곧 줄을 당겨요", "빠르게 눌러요. ‘영차!’ 때는 두 배로 세요", "친구들이 당기고 있어요", "다음 판에 함께 당겨요"],
  math: ["곧 연산 대결을 시작해요", "문제를 풀고 ‘확인’을 눌러요. 맞힌 만큼 칠판의 내 캐릭터가 올라가요", "친구들이 문제를 풀고 있어요", "다음 판에 함께 풀어요"],
  signal: ["곧 신호등이 켜져요", "활동하는 동안 언제든 눌러 알려요", "칠판을 기다리고 있어요", "칠판이 다시 이어지면 저절로 돌아와요. 오래 걸리면 새 QR을 찍어요"],
  remote: ["", "", "", ""], // 리모컨은 remote.ts 가 그림
  poll: ["곧 투표를 시작해요", "질문은 칠판에서 읽고 여기서 골라요", "친구들이 고르고 있어요", "조금만 기다리면 함께 고를 수 있어요"],
};
function wait(game = gameOf(state?.seed)) {
  if (!lock) awake(); const late = state?.p === "go" || (game === "signal" && state?.p === "end") ? 2 : 0; // 신호등의 end 는 칠판이 꺼지거나 끊긴 것 (3.21.1)
  document.documentElement.style.setProperty("--band", band());
  page("wait", `<div class="me"><img src="${charURL(look(), band(), "happy", 2)}" alt="${charOf(char)!.name}"><div><span class="no">${n}번</span><h1>${SOON[game][late]}</h1><p>${SOON[game][late + 1]}</p></div></div>
    ${slots ? `<div class="wears" role="group" aria-label="꾸미개 바꾸기">${SLOTS.map((t, s) => { if (!(slots & (1 << s))) return ""; const no = wearIn(worn)[s], w = WEARS.find((x) => x.slot === s && x.no === no); return `<button data-w="${s}" aria-label="${t} 바꾸기. 지금은 ${w?.name ?? "없음"}">${w ? `<img src="${wearURL(w.slot, no, band())}" alt="" draggable="false">` : "<i></i>"}<b>${t}</b></button>`; }).join("")}</div>` : ""}<div class="chars" role="group" aria-label="캐릭터 고르기">${CHARS.map((x) => `<button data-c="${x.id}" aria-label="${x.name}" aria-pressed="${x.id === char}"><img src="${charURL(lookOf(x.id, worn), band())}" alt="" draggable="false"></button>`).join("")}</div><button class="sub">번호 바꾸기</button>`);
  on("[data-c]", (b) => { char = b.dataset.c!; keepChar(); void net.setChar(code, char).catch(() => undefined); wait(); });
  // 바꿔 달라고 부탁하고, 칠판이 갈아입혀 답할 때까지(길어도 1초) 다시 누른 것은 넘김
  on("[data-w]", (b) => { if (performance.now() < busy) return; busy = performance.now() + 1000; void net.setChar(code, packAsk(char, Number(b.dataset.w), tick++)).catch(() => undefined); });
  on(".sub", change);
}
/** 자리를 비우고 번호를 다시 고름 */
function change() { const old = n; n = ""; view = ""; void net.stand(code, old).catch(() => undefined); route(); }
function result(game: Game) {
  if (game === "math") { mathResult(); return; }
  const k = rank![n], tug = game === "tug", won = tug ? k === 1 : k <= 3; document.documentElement.style.setProperty("--band", band());
  const [big, line, foot] = tug ? [["이겼어요!", "잘 버텼어요", "비겼어요"][k - 1] ?? "", pulled() ? `내가 당긴 힘 ${pulled()}` : "모두 애썼어요", "칠판을 봐요"] : [`${k}등`, game === "ox" ? `${state!.go}문제 중 ${countOf(state!.b?.[n])}문제를 맞혔어요` : time ? secs(time) : "끝까지 달리느라 애썼어요", "칠판에서 모두의 순위를 봐요"];
  page("result", `<div class="me"><img src="${charURL(look(), tug ? bandOf(side) : band(), won ? "happy" : "stand", 2)}" alt=""><div><p class="rank${tug ? " word" : ""}">${big}</p><h1>${line}</h1></div></div><p>${foot}</p>`);
}

/** 연산 대결: 등수보다 맞힌 개수를 크게. 3등까지만 등수를 알려 줌. 틀린 문제는 이 기기에만 남아 있다가 다시 보여 줌 */
function mathResult() {
  const k = rank![n], got = countOf(state!.b?.[n]), again = missed().slice(0, 6); document.documentElement.style.setProperty("--band", band());
  page("result", `<div class="me"><img src="${charURL(look(), band(), got ? "happy" : "stand", 2)}" alt=""><div><p class="rank word">${got}문제</p><h1>${got && k <= 3 ? `${k}등이에요!` : got ? "끝까지 잘 풀었어요" : "다음 판에 더 풀어 봐요"}</h1></div></div>${again.length ? `<div class="again"><p>다시 볼 문제</p><ul>${again.map((q) => `<li>${q.text} = <b>${q.answer}</b></li>`).join("")}</ul></div>` : `<p>칠판에서 모두의 기록을 봐요</p>`}`);
}

// ---------------------------------------------------------------- 달리기
const ARROW = (r: number) => `<svg viewBox="4 4 16 16" aria-hidden="true"><path stroke-linejoin="round" d="${r ? "M6 9h6V5l7 7-7 7v-4H6z" : "M18 15h-6v4l-7-7 7-7v4h6z"}"/></svg>`;
async function startRun(s: net.RoomState) {
  const k = n; round = s.r; time = 0; sent = 0; sentAs = ""; const d = new DashRace([baseOf(s.b![n])], makeCourse(s.seed!), true); race = d; document.documentElement.style.setProperty("--band", band());
  view = "run"; app.innerHTML = `<div class="run"><button class="dir" data-row="0" aria-label="왼쪽으로">${ARROW(0)}</button><button class="dash" aria-label="달리기. 빠르게 잇달아 눌러요"><i aria-hidden="true"></i><b>달려!</b></button><button class="dir" data-row="1" aria-label="오른쪽으로">${ARROW(1)}</button>${EDGE}</div>`; resize();
  const pad = app.querySelector<HTMLElement>(".run")!, fine = guard(pad, 3);
  // 정신없이 눌러도 되게 버튼 위쪽의 길도 세 칸으로 나눠 같은 일을 함. 손가락마다 따로 옴
  pad.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!fine(e)) return; const side = pad.querySelector<HTMLElement>(".dir")!.offsetWidth || w * 0.3; if (e.clientX < side) steer(0); else if (e.clientX > w - side) steer(1); else sprint(); });
  // 화면 읽기 프로그램이 누른 것만 (손가락으로 누른 것은 위에서 이미 셈)
  pad.addEventListener("click", (e) => { if (e.detail) return; const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (b?.dataset.row) steer(Number(b.dataset.row) as 0 | 1); else if (b) sprint(); });
  // 달리던 중에 새로 고쳤으면 마지막으로 보낸 자리에서 이어 달림
  if (net.now() > s.go!) { const m = await net.myRun(code).catch(() => null); if (race !== d || n !== k) return; if (m && m.r === s.r) { if (m.t) { time = m.t; d.players[0].time = m.t; d.players[0].x = m.x; d.order.push(0); arrived(); } else { d.players[0].x = m.x; d.t = Math.max(0, (net.now() - s.go!) / 1000); d.course.forEach((it, i) => { if (it.x <= m.x + 0.1) d.players[0].used.set(i, 0); }); } } }
  cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
}
function stopRun() { race = null; round = -1; cancelAnimationFrame(raf); }
function steer(row: 0 | 1) {
  if (!race || time || net.now() < state!.go!) return; race.tap(0, row);
  const b = app.querySelector(`.dir[data-row="${row}"]`); b?.classList.add("on"); setTimeout(() => b?.classList.remove("on"), 120);
}
function sprint() {
  if (!race || time || net.now() < state!.go!) return; race.press(0);
  app.querySelector(".dash b")?.animate?.([{ transform: "scale(0.88)" }, { transform: "none" }], 110);
}
function arrived() { app.querySelectorAll(".dir, .dash").forEach((b) => ((b as HTMLElement).hidden = true)); const p = document.createElement("div"); p.className = "done"; p.setAttribute("role", "status"); p.innerHTML = `도착!<b>${secs(time)}</b><p>친구들이 다 올 때까지 응원해요</p>`; app.querySelector(".run")?.append(p); }
/** 1초에 4번, 그리고 넘어지거나 별을 먹거나 도착하면 바로 */
function report(force = false) {
  const p = race!.players[0], t = performance.now(); if (!force && t - sent < 250) return; const as = `${p.x.toFixed(2)}${p.row}${p.time}`; if (as === sentAs) return; sent = t; sentAs = as;
  void net.sendRun(code, { r: round, x: Math.min(40, Math.round(p.x * 100) / 100), w: p.row, k: p.stun > 0 ? 1 : p.dash > 0 ? 2 : 0, t: p.time ? Math.round(p.time * 1000) / 1000 : 0 }).catch(() => undefined);
}
function resize() {
  w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2, 2400 / Math.max(w, h)); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); bg = null;
  const wide = w > h, W = wide ? w * 0.58 : w, H = (h - (app.querySelector<HTMLElement>(".edge")?.offsetHeight ?? 0)) * 0.75, tw = Math.min(W - 40, 640); lane = { left: (w - W) / 2, width: W, H, tw, ch: Math.min(tw * 0.42, H * (wide ? 0.3 : 0.26), 260) };
}
function frame() {
  if (!race) return; raf = requestAnimationFrame(frame); const d = race, el = (net.now() - state!.go!) / 1000; let hit = false;
  // 화면을 껐다 켜도 실제 시각까지 한꺼번에 계산
  while (!d.done && d.t + STEP <= el) d.step((_, what) => { hit = true; if (what === "trip") try { navigator.vibrate?.(60); } catch { /* 진동 없음 */ } });
  const p = d.players[0]; if (p.time && !time) { time = p.time; report(true); arrived(); } else if (!time && el > 0) report(hit);
  const gauge = app.querySelector<HTMLElement>(".dash i"); if (gauge) gauge.style.transform = `scaleY(${Math.min(1, runSpeed(p.push) - 0.2).toFixed(3)})`;
  if (!bg) { bg = document.createElement("canvas"); bg.width = cv.width; bg.height = cv.height; const q = bg.getContext("2d")!; q.scale(dpr, dpr); q.fillStyle = "#86cc80"; q.fillRect(0, 0, w, h); paintLane(q, lane); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const u = perUnit(lane), l = lane.left + (lane.width - lane.tw) / 2 - 4, r = l + lane.tw + 8;
  for (let k = Math.floor(p.x - 2); k < p.x + 5; k++) { const y = feet(lane) - (k - p.x) * u; c.fillStyle = "#7cc476"; if (((k % 2) + 2) % 2) { c.fillRect(0, y - u, l, u); c.fillRect(r, y - u, w - r, u); } if (l > 60 && k % 2 === 0) for (const [x, s] of [[l / 2, 0], [w - l / 2, 5]]) { const z = (((k * 5 + s) % 12) + 12) % 12; putChar(c, CHARS[z].id, BANDS[z % 10], "happy", el * 1.3 + z * 0.17, x, y - u * 0.25, Math.min(90, l * 0.8), dpr); } }
  drawLane(c, d, 0, { char: look(), band: band() }, lane, el > 0, dpr);
  const mid = w / 2, big = Math.min(w * 0.42, h * 0.32); if (el < 0) bigText(c, String(Math.min(3, Math.ceil(-el))), mid, lane.H * 0.42, big, "#ffd43b"); else if (el < 1) bigText(c, "출발!", mid, lane.H * 0.42, big * 0.62, "#ff6b5e");
}

// ---------------------------------------------------------------- 시작
addEventListener("resize", () => { if (race) resize(); });
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (!race) return; if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); if (!e.repeat) steer(e.key === "ArrowLeft" ? 0 : 1); } else if (/^( |Enter|ArrowUp)$/.test(e.key)) { e.preventDefault(); if (!e.repeat) sprint(); } });
const hashCode = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ""; } };
const go = () => { const k = net.cleanCode(hashCode()); if (k.length === 6) void enter(k); else askCode(); };
addEventListener("hashchange", go); void document.fonts?.load("40px Jua", "출발!번초등0123456789").catch(() => undefined); go();
