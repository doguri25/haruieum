// ============================================================
// 조용히 지키기 (3.21.0) — 떠 있는 창 #floating-nap
//  - 동물 친구가 자는 동안 조용히. 조용한 동안만 밤이 지나가고, 시끄러우면 깨서 시간이 멈춤 (처음으로 돌아가지는 않음)
//  - 다 채우면 아침이 오고, '우리 반 목표' 를 정해 두었으면 온도계가 정한 만큼 올라감
//  - 소리 크기는 소음 측정기와 같은 셈, 같은 민감도(smartBoardNoiseSensitivity). 지금 크기만 재고 버림: 녹음하거나 보내지 않음
//  - 앱이 내는 종·안내·효과음이 나는 동안은 멈춰 있음. 말로 안내하지 않음
//  - 저장: "sb.nap" { min 몇 분, give 온도계에 몇 점, who 자는 동물 }
// ============================================================
import { askConfirm } from "./confirm";
import { addGoal, goalName } from "./goal";
import { held, play } from "./game-stage";
import { esc, icons } from "./groups";
import { BANDS, charOf, CHARS, charURL, type Pose } from "./race-art";
import { storage } from "./storage";

const W = window as any, $ = (id: string) => document.getElementById(id), KEY = "sb.nap", SENS = "smartBoardNoiseSensitivity";
const MINS = [1, 3, 5, 10, 20], GIVE = [0, 1, 3, 5, 10];
/** 이만큼(%) 넘으면 시끄러움 · 몇 초 이어지면 깸 (의자 끄는 소리, 기침 한 번은 봐줌) · 다시 잠드는 데 걸리는 가장 긴 시간(초) */
const LOUD = 80, WAKE = 0.6, CALM = 1.5;
type Phase = "set" | "run" | "pause" | "done";
interface Save { min: number; give: number; who: string }
interface Mic { stream: MediaStream; ctx: AudioContext; an: AnalyserNode; data: Uint8Array<ArrayBuffer> }
let st: Save = { min: 3, give: 5, who: "bear" }, phase: Phase = "set", passed = 0, woke = 0, loud = 0, awake = false, level = 0, last = 0, clock = 0, mic: Mic | null = null, miss = "", ticket = 0, won = "";

function load(): Save { let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ } return { min: MINS.includes(s.min!) ? s.min! : 3, give: GIVE.includes(s.give!) ? s.give! : 5, who: charOf(s.who)?.id ?? "bear" }; }
const save = () => storage.setItem(KEY, JSON.stringify(st)), box = () => $("floating-nap"), shown = () => !!box() && !box()!.classList.contains("hidden");
const sens = () => Math.min(10, Math.max(1, parseInt(storage.getItem(SENS) || "") || 5)), goal = () => st.min * 60, busy = () => phase === "run" || phase === "pause";
/** 토끼가 · 곰이 */
const whoIs = () => { const n = charOf(st.who)!.name; return `${n}${(n.charCodeAt(n.length - 1) - 0xac00) % 28 ? "이" : "가"}`; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// ---------------------------------------------------------------- 마이크
async function listen() {
  const mine = ++ticket; miss = "";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false }); if (mine !== ticket) { stream.getTracks().forEach((t) => t.stop()); return; } // 허락을 기다리는 사이 닫음
    const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = 0.5; ctx.createMediaStreamSource(stream).connect(an); await Promise.race([ctx.resume().catch(() => undefined), new Promise((r) => window.setTimeout(r, 1500))]);
    if (mine !== ticket) { stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => undefined); return; }
    mic = { stream, ctx, an, data: new Uint8Array(an.frequencyBinCount) }; stream.getTracks().forEach((t) => t.addEventListener("ended", () => { if (mine === ticket) lost("마이크 연결이 끊겼어요. 꽂혀 있는지 보고 다시 눌러요."); }));
    render();
  } catch (e) { console.warn("조용히 지키기: 마이크", e); if (mine === ticket) lost("마이크를 쓸 수 없어요. 마이크가 꽂혀 있는지, 사용을 허용했는지 봐요."); }
}
function deaf() { ticket++; mic?.stream.getTracks().forEach((t) => t.stop()); void mic?.ctx.close().catch(() => undefined); mic = null; level = 0; }
/** 소리를 들을 수 없으면 늘 조용한 것으로 세게 되므로 멈춤 */
function lost(why: string) { deaf(); miss = why; if (phase === "run") phase = "pause"; render(); }

// ---------------------------------------------------------------- 시간
function tick() {
  const now = performance.now(), dt = Math.min(1, (now - last) / 1000); last = now; if (!mic) return; // PC 가 잠들었다 깨어도 1초만
  if (mic.ctx.state !== "running") { lost("소리를 듣지 못하고 있어요. 한 번 더 눌러 주세요."); return; } // 듣지 못하면 늘 조용한 것으로 세게 됨
  mic.an.getByteFrequencyData(mic.data); let sum = 0; for (const v of mic.data) sum += v; level = Math.min(100, (sum / mic.data.length / (130 - sens() * 10)) * 100); meter();
  if (phase !== "run" || held() || W.appSound?.()) return;
  loud = Math.min(CALM, Math.max(0, loud + (level >= LOUD ? dt : -dt)));
  if (!awake && loud >= WAKE) { awake = true; woke++; scene(); } else if (awake && !loud) { awake = false; scene(); }
  if (awake) return; passed += dt; if (passed >= goal()) finish(); else scene();
}
function start() { if (!mic) return false; phase = "run"; passed = woke = loud = 0; awake = false; won = ""; last = performance.now(); render(); return true; }
function finish() {
  phase = "done"; passed = goal(); awake = false; const name = goalName(); if (st.give && name && addGoal(st.give)) won = `‘${name}’ 온도계가 ${st.give}점 올라갔어요`;
  play([[523, 0, 0.16], [659, 0.14, 0.16], [784, 0.28, 0.16], [1047, 0.42, 0.45]]); render();
}
function reset() { phase = "set"; passed = woke = loud = 0; awake = false; won = ""; render(); }

// ---------------------------------------------------------------- 그리기
const mood = () => (phase === "done" ? "done" : phase === "run" && awake ? "wake" : "sleep");
const line = () => (phase === "done" ? "아침이에요! 잘 지켰어요" : phase === "pause" ? "잠깐 멈췄어요" : phase === "set" ? `조용한 동안만 밤이 지나가요` : awake ? `앗, ${whoIs()} 깼어요!` : `쉿, ${whoIs()} 자고 있어요`);
/** 바뀐 것만 고침 (1초에 열 번 불림) */
function scene() {
  const b = $("nap-body"), s = b?.querySelector<HTMLElement>(".np-scene"); if (!b || !s) return; const m = mood(), p = phase === "set" ? 0 : Math.min(1, passed / goal()), put = (sel: string, t: string) => { const e = b.querySelector(sel); if (e && e.textContent !== t) e.textContent = t; };
  if (s.dataset.s !== m || s.dataset.pal !== st.who) { s.dataset.s = m; s.dataset.pal = st.who; const pose: Pose = m === "done" ? "happy" : m === "wake" ? "stand" : "sleep"; s.querySelector("img")!.src = charURL(st.who, BANDS[1], pose, 2); }
  s.style.setProperty("--p", p.toFixed(3)); put(".np-say", line()); put(".np-time", phase === "done" ? `${st.min}분 성공` : mmss(Math.ceil(goal() - (phase === "set" ? 0 : passed) - 1e-6)));
  put(".np-sub", phase === "done" ? (woke ? `${woke}번 깼지만 다시 재웠어요` : "끝까지 한 번도 깨지 않았어요") : phase === "run" && awake ? "조용해지면 다시 잠들고 시간이 가요" : phase !== "set" && woke ? `지금까지 ${woke}번 깼어요` : "");
}
function meter() { const i = $("nap-body")?.querySelector<HTMLElement>(".np-bar"); if (i) { i.style.transform = `translateX(${(level - 100).toFixed(1)}%)`; i.dataset.l = level >= LOUD ? "3" : level >= 40 ? "2" : "1"; } }
const chips = (k: string, list: number[], on: number, word: (v: number) => string) => list.map((v) => `<button type="button" class="cr-pick" data-${k}="${v}" aria-pressed="${v === on}">${word(v)}</button>`).join("");
function render() {
  const b = $("nap-body"); if (!b || !shown()) return; const f = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("#nap-body button")?.dataset, set = phase === "set", name = goalName();
  const ear = miss ? `<div class="np-miss" role="alert"><p>${miss}</p><button type="button" class="sb-w-btn" data-do="again">다시 연결</button></div>` : `<div class="np-ear"${phase === "done" ? " hidden" : ""}><i data-lucide="mic" aria-hidden="true"></i><div class="sb-noise-meter" title="지금 소리 크기"><div class="np-bar"></div><div class="sb-noise-limit"></div></div></div>`;
  b.innerHTML = `<div class="np-scene" role="img" aria-label="${charOf(st.who)!.name}의 밤"><i class="np-sky"></i><i class="np-orb"></i><i class="np-hill"></i><span class="np-z" aria-hidden="true"><b>z</b><b>z</b><b>Z</b></span><span class="np-ah" aria-hidden="true">!</span><span class="np-bed"><i class="np-pillow"></i><img alt="" draggable="false"><i class="np-quilt"></i></span><b class="np-time sb-num"></b></div>
    <div class="np-text"><p class="np-say" role="status"></p><p class="np-sub"></p>${won ? `<p class="np-won"><i data-lucide="thermometer"></i>${esc(won)}</p>` : ""}</div>${ear}
    ${set ? `<div class="np-row"><span>자는 친구</span><div class="np-who" role="group" aria-label="자는 친구">${CHARS.map((c) => `<button type="button" data-who="${c.id}" aria-label="${c.name}" aria-pressed="${c.id === st.who}"><img src="${charURL(c.id, BANDS[1], "stand")}" alt="" draggable="false"></button>`).join("")}</div></div>
      <div class="np-row"><span>지킬 시간</span><div class="duty-add" role="group" aria-label="지킬 시간">${chips("min", MINS, st.min, (v) => `${v}분`)}</div></div>
      <div class="np-row"><span>온도계에</span>${name ? `<div class="duty-add" role="group" aria-label="해내면 온도계에">${chips("give", GIVE, st.give, (v) => (v ? `+${v}` : "안 올림"))}</div>` : `<button type="button" class="sb-w-btn" data-do="goal"><i data-lucide="thermometer"></i>우리 반 목표 정하기</button>`}</div>
      <label class="np-row"><span>민감도</span><input type="range" min="1" max="10" value="${sens()}" aria-label="민감도"><b class="np-sens">${sens()}</b></label>
      <p class="np-tip">말해 보고 막대가 빨간 선을 넘는지 봐요. 선을 넘으면 깨요.</p>` : ""}
    <div class="np-act">${set ? `<button type="button" class="sb-w-btn sb-w-btn-primary" data-do="start"${mic ? "" : " disabled"}>시작</button>` : phase === "done" ? `<button type="button" class="sb-w-btn" data-do="shut">닫기</button><button type="button" class="sb-w-btn sb-w-btn-primary" data-do="set">한 번 더</button>` : `<button type="button" class="sb-w-btn" data-do="quit">그만하기</button><button type="button" class="sb-w-btn sb-w-btn-primary" data-do="hold"${mic ? "" : " disabled"}>${phase === "pause" ? "계속" : "잠깐 멈춤"}</button>`}</div>`;
  b.dataset.phase = phase; scene(); meter(); icons(); W.refitFloating?.("floating-nap");
  const k = f && ["do", "min", "give", "who"].find((x) => f[x] !== undefined); if (f) ((k && b.querySelector<HTMLElement>(`[data-${k}="${f[k]}"]:not(:disabled)`)) || b.querySelector<HTMLElement>(".sb-w-btn-primary"))?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- 하는 일
/** 하던 것이 있으면 물어봄 */
const sure = async (ok: string) => !busy() || passed < 5 || askConfirm(`지금까지 ${mmss(Math.floor(passed))} 동안 조용히 지켰어요. 그만하면 처음부터 다시 해야 해요.`, { title: "그만할까요?", ok });
async function quit(close: boolean) { if (!(await sure("그만하기")) || !shown()) return; if (close) toggleNap(false); else reset(); }
const hold = () => { if (phase === "run") phase = "pause"; else if (mic) { phase = "run"; last = performance.now(); } else return false; render(); return true; };
function click(e: Event) {
  const d = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset; if (!d) return;
  if (d.min) st.min = Number(d.min); else if (d.give) st.give = Number(d.give); else if (d.who) st.who = d.who;
  else { switch (d.do) { case "start": start(); break; case "hold": hold(); break; case "quit": void quit(false); break; case "set": reset(); break; case "shut": toggleNap(false); break; case "again": miss = ""; render(); void listen(); break; case "goal": W.goal?.open?.(); break; } return; }
  save(); render();
}
/** on 을 주지 않으면 사람이 누른 것: 하던 것이 있으면 물어보고 닫음 */
export function toggleNap(on?: boolean) {
  const el = box(); if (!el) return; if (on === undefined && shown()) { void quit(true); return; } const want = on ?? true; if (want === shown()) { if (want) W.raiseFloating?.("floating-nap"); return; }
  window.clearInterval(clock); if (!want) { deaf(); phase = "set"; miss = ""; el.classList.add("hidden"); el.classList.remove("flex"); $("nap-body")!.innerHTML = ""; return; }
  if (!$("floating-noise-meter")?.classList.contains("hidden")) W.toggleNoiseMeter?.(); // 마이크는 한쪽에서만
  st = load(); phase = "set"; passed = woke = loud = 0; awake = false; won = ""; el.classList.remove("hidden"); el.classList.add("flex"); last = performance.now(); clock = window.setInterval(tick, 100); render(); W.raiseFloating?.("floating-nap"); void listen();
}
/** 휴대폰 리모컨 (game-proto 의 nap). at 1 준비 2 자는 중 3 깸 4 멈춤 5 해냄. 남은 시간은 분까지만 (1초마다 보내지 않게) */
export const napNow = () => (!shown() ? null : { at: phase === "set" ? 1 : phase === "run" ? (awake ? 3 : 2) : phase === "pause" ? 4 : 5, min: phase === "done" ? 0 : Math.ceil((goal() - (phase === "set" ? 0 : passed)) / 60 - 1e-6) });
/** 지금 할 만한 일 하나: 시작 → 멈춤 → 계속 → 한 번 더 */
export function napDo() { if (!shown()) return false; if (busy()) return hold(); if (phase === "done") reset(); return start(); }

export function initNap() {
  const el = box(); if (!el) return; st = load(); el.addEventListener("click", click);
  el.addEventListener("input", (e) => { const t = e.target as HTMLInputElement; if (t.type !== "range") return; W.updateNoiseSens?.(t.value); const o = $("noise-sens-input") as HTMLInputElement | null; if (o) o.value = t.value; el.querySelector(".np-sens")!.textContent = t.value; });
  // 준비하는 동안 목표를 정하고 돌아오면 온도계 칸도 바뀌게
  const g = $("modal-goal"); if (g) new MutationObserver(() => { if (phase === "set" && !g.classList.contains("active")) render(); }).observe(g, { attributes: true, attributeFilter: ["class"] });
}
declare global { interface Window { nap: { toggle: typeof toggleNap; on: () => boolean; peek: () => unknown } } }
window.nap = { toggle: toggleNap, on: shown, peek: () => ({ phase, passed, awake, woke, level, mic: !!mic, miss }) };
