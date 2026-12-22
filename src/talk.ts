// ============================================================
// 발표 순서·시간 (3.14.0) — 화면 전체 창 #talk 과 작은 창 #floating-talk
//  - 준비(누가·몇 분) → 순서 뽑기(카드가 차례로 열림) → 무대. 막이 열리면 모둠원 캐릭터가 서고, 시간이 갈수록 막이 닫힘
//  - 한 차례는 기다림(ready) → 발표(talk) → 질문(ask, 0 이면 건너뜀). 끝나기 전에 종 한 번, 끝나면 두 번. 저절로 넘어가지 않고 지난 시간을 셈
//  - 시계는 끝나는 시각 기준. 창이 다른 프로그램에 가려져도 Rust 의 1초 tick 으로 종이 울림
//  - '작은 창으로': 판서를 보여 주며 발표할 때. 같은 상태를 두 창이 나누어 보임
//  - 저장: "sb.talk" { who:"g"|"p", sec, ask, warn, run:{ who, ids:[순서], at, used:{ id:초 }, day } | null }. 순서와 어디까지 했는지는 다음 날에도 이어짐
// ============================================================
import { shuffle } from "./cho-bank";
import { iso } from "./duty";
import { everyone, type Kid, quitButton } from "./game-room";
import { calm, play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { onTick } from "./host";
import { hereToday } from "./mood";
import { charURL } from "./race-art";
import { addGroup, addPerson, setTeamCount, teamCount, teamList } from "./score";
import { lessonNow } from "./shell";
import { storage } from "./storage";

const W = window as any, $ = (id: string) => document.getElementById(id), KEY = "sb.talk", ICON = "presentation";
const SECS = [30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 360, 420, 480, 540, 600, 720, 900, 1200, 1500, 1800], ASKS = [0, 30, 60, 90, 120, 180, 240, 300, 600], WARNS = [0, 30, 60, 120, 180];
/** 자리를 바꾸는 시간 (초), 늘어질 때 멈추는 시간 (밀리초), 뽑은 순서를 간직하는 날 수 */
const GAP = 20, LATE = 30 * 60000, KEEP = 14;
type Who = "g" | "p"; type Phase = "setup" | "order" | "live" | "result"; type Part = "ready" | "talk" | "ask";
interface Run { who: Who; ids: string[]; at: number; used: Record<string, number>; day: string }
interface Save { who: Who; sec: number; ask: number; warn: number; run: Run | null }
interface One { id: string; name: string; kids: Kid[] }

let g: Stage, ui: HTMLElement, st: Save, phase: Phase = "setup", rest = new Set<string>(), all = new Map<string, One>();
let run: Run | null = null, back = new Set<number>(), flip = 0, pick = -1, given = false, mini = false, quiet = false, beat = 0, glide = 0;
let t = { part: "ready" as Part, on: false, end: 0, left: 0, total: 0, warned: true, rang: true };

function load(): Save {
  let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const one = (v: unknown, a: number[], d: number) => (a.includes(v as number) ? (v as number) : d), r = s.run, old = r && Date.now() - new Date(`${r.day}T00:00`).getTime();
  const ok = r && Array.isArray(r.ids) && r.ids.length && Number.isInteger(r.at) && r.at >= 0 && r.at < r.ids.length && old! >= 0 && old! < KEEP * 864e5;
  return { who: s.who === "p" ? "p" : "g", sec: one(s.sec, SECS, 180), ask: one(s.ask, ASKS, 0), warn: one(s.warn, WARNS, 30), run: ok ? { who: r.who === "p" ? "p" : "g", ids: r.ids.map(String), at: r.at, used: { ...r.used }, day: r.day } : null };
}
function save() { st.run = run && run.at < run.ids.length ? run : null; storage.setItem(KEY, JSON.stringify(st)); }
/** 발표할 모둠(학생). 모둠은 점수판과 같은 모둠 */
function people(who: Who): One[] { const kids = everyone(), by = new Map(kids.map((k) => [k.n, k])); return who === "p" ? kids.map((k) => ({ id: String(k.n), name: k.name, kids: [k] })) : teamList().map((x) => ({ id: x.id, name: x.name, kids: x.m.flatMap((n) => by.get(n) ?? []) })); }
const word = (who: Who) => (who === "g" ? "모둠" : "학생"), one = (i = run!.at): One => all.get(run!.ids[i]) ?? { id: "", name: "", kids: [] };
/** 90 → 1분 30초 */
const long = (s: number) => [s >= 60 ? `${Math.floor(s / 60)}분` : "", s % 60 || s < 60 ? `${Math.round(s % 60)}초` : ""].filter(Boolean).join(" ");
const go = (p: Phase) => { phase = p; g.phase = p; };
const focusMain = () => ui.querySelector<HTMLElement>(".is-main, .rc-go")?.focus({ preventScroll: true });

// ---------------------------------------------------------------- 시계
const left = () => (t.on ? t.end - Date.now() : t.left);
const DING = (at: number): Array<[number, number, number]> => [[1568, at, 0.8], [2349, at, 0.45]];
function runClock(on: boolean) { window.clearInterval(beat); beat = 0; if (on) beat = window.setInterval(tick, 200); }
function begin(part: Part, sec: number) { const warn = part === "talk" ? st.warn : 0; t = { part, on: true, end: Date.now() + sec * 1000, left: 0, total: sec * 1000, warned: !warn || sec <= warn, rang: false }; runClock(true); }
function wait() { t = { part: "ready", on: false, end: 0, left: st.sec * 1000, total: st.sec * 1000, warned: true, rang: true }; runClock(false); }
function hold(stop: boolean) { if (t.part === "ready" || t.on !== stop) return; if (stop) t.left = left(); else t.end = Date.now() + t.left; t.on = !stop; runClock(t.on); }
/** 30초 더. 이미 넘겼으면 지금부터 30초 */
function more() { if (t.part === "ready") return; const was = left(), add = 30000 - Math.min(0, was); if (t.on) t.end += add; else t.left += add; t.total += add; t.rang = false; if (t.part === "talk" && st.warn && was + add > st.warn * 1000) t.warned = false; paint(); }
function tick() {
  if (!t.on) return; const l = left();
  if (l <= 0 && !t.rang) { t.rang = t.warned = true; play([...DING(0), ...DING(0.55)]); } else if (!t.warned && l <= st.warn * 1000) { t.warned = true; play(DING(0)); }
  if (l < -LATE) hold(true); paint();
}
/** 큰 단추: 시작 → 발표 끝 → (질문) → 다음 */
function step() {
  if (!run) return; const id = run.ids[run.at];
  if (t.part === "ready") { begin("talk", st.sec); play([[523, 0, 0.12], [784, 0.1, 0.22]]); }
  else {
    if (t.part === "talk") run.used[id] = Math.max(1, Math.round((t.total - left()) / 1000));
    if (t.part === "talk" && st.ask) begin("ask", st.ask); else { next(); return; }
  }
  save(); show();
}
function next() { run!.at++; run!.day = iso(new Date()); wait(); save(); if (run!.at >= run!.ids.length) result(); else show(); }
/** 준비가 덜 된 모둠은 맨 뒤로. 마지막이면 발표하지 않고 마침 */
function later() { if (!run || t.part !== "ready") return; if (run.at >= run.ids.length - 1) { next(); return; } run.ids.push(...run.ids.splice(run.at, 1)); save(); show(); }

// ---------------------------------------------------------------- 준비
/** 모두 하면 몇 분, 이 수업 안에 끝나는지 */
function plan() {
  const n = people(st.who).filter((x) => !rest.has(x.id)).length, sum = n * (st.sec + st.ask) + Math.max(0, n - 1) * GAP, now = new Date(), les = lessonNow(now), have = les ? les.end * 60 - (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) : 0;
  const fit = les && n ? [...SECS].reverse().find((s) => n * (s + st.ask) + (n - 1) * GAP <= have) : undefined, min = Math.ceil(sum / 60), gap = Math.floor(have / 60) - min;
  const text = !n ? `발표할 ${word(st.who)}을 골라요` : `${st.who === "g" ? `모둠 ${n}개가` : `${n}명이`} 모두 하면 <b>${min}분쯤</b> 걸려요.${les ? (gap >= 0 ? ` ${esc(les.name)} 끝나기 ${gap ? `${gap}분 전에` : "바로 전에"} 마쳐요.` : ` ${esc(les.name)} 끝나고도 <b>${-gap}분</b> 더 걸려요.`) : ""}`;
  return { n, text, les: les?.name ?? "", fit: fit && fit !== st.sec ? fit : 0 };
}
/** 칸 수. 적을수록 크게 */
const cols = (n: number) => (n <= 4 ? 2 : n <= 9 ? 3 : 4);
const stepper = (key: string, name: string, now: string, v: number, a: number[]) => `<div class="rc-opt"><span>${name}</span><span class="rc-step"><button type="button" data-${key}="-1" aria-label="${name} 줄이기"${v <= a[0] ? " disabled" : ""}><i data-lucide="minus"></i></button><b>${now}</b><button type="button" data-${key}="1" aria-label="${name} 늘리기"${v >= a[a.length - 1] ? " disabled" : ""}><i data-lucide="plus"></i></button></span></div>`;
function setup() {
  go("setup"); stopFlip(); curtain(1); const list = people(st.who), p = plan(), n = teamCount(), top = ui.querySelector(".tk-who")?.scrollTop ?? 0, part = run && run.at < run.ids.length;
  ui.innerHTML = `<div class="rc-sheet">
    <div class="rc-head"><h2>발표 순서와 시간</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="발표 화면 닫기"><i data-lucide="x"></i></button></div>
    <div class="rc-modes tk-modes" role="group" aria-label="누가 발표하나요"><button type="button" data-who="g" aria-pressed="${st.who === "g"}"><b>모둠</b><span>모둠마다 한 번씩 발표해요</span></button><button type="button" data-who="p" aria-pressed="${st.who === "p"}"><b>학생</b><span>한 명씩 차례로 발표해요</span></button>
      <div class="rc-opts">${stepper("sec", "발표 시간", long(st.sec), st.sec, SECS)}${stepper("ask", "질문 시간", st.ask ? long(st.ask) : "없음", st.ask, ASKS)}${stepper("warn", "미리 종", st.warn ? `${long(st.warn)} 전` : "없음", st.warn, WARNS)}</div></div>
    <div class="rc-kids tk-who is-${st.who}" style="--cols:${cols(list.length)}" role="group" aria-label="발표할 ${word(st.who)}. 누르면 빠져요">${list.map((x) => { const off = rest.has(x.id); return `<button type="button" class="rc-kid${off ? " is-rest" : ""}" data-one="${x.id}" aria-pressed="${!off}">${st.who === "p" ? `<img src="${charURL(x.kids[0].char, x.kids[0].band)}" alt="">` : ""}<span><b>${esc(x.name)}</b>${st.who === "g" && x.kids.length ? `<small>${esc(x.kids.map((k) => k.name).join(", "))}</small>` : ""}${off ? "<small>이번에는 쉬어요</small>" : ""}</span></button>`; }).join("")}</div>
    <div class="rc-foot tk-foot"><div class="rc-pick rc-tell"><p class="tk-plan" role="status"><span>${p.text}</span>${p.fit ? `<button type="button" class="rc-btn" data-fit="${p.fit}"><i data-lucide="alarm-clock"></i>${esc(p.les)}에 맞추기 (${long(p.fit)}씩)</button>` : ""}</p>
        ${st.who === "g" && n ? `<div class="tk-count">${stepper("teams", "모둠 수", `${n}`, n, [2, 12])}<span>모둠 짜기에서 모둠을 만들면 모둠원도 함께 나와요</span></div>` : `<p>발표하지 않는 ${word(st.who)}은 눌러서 빼요</p>`}</div>
      <span class="tk-side">${part ? `<button type="button" class="rc-btn" data-do="order">하던 순서 이어서</button>` : ""}<button type="button" class="rc-btn" data-do="inrow"${p.n ? "" : " disabled"}><i data-lucide="list-ordered"></i>번호 순서대로</button></span><button type="button" class="rc-go" data-do="draw"${p.n ? "" : " disabled"}><b>순서 뽑기</b><small>${st.who === "g" ? `모둠 ${p.n}개` : `${p.n}명`}</small></button></div></div>`;
  icons(); ui.querySelector(".tk-who")!.scrollTop = top;
}

// ---------------------------------------------------------------- 순서
function make(mix: boolean, who = st.who, ids = people(who).map((x) => x.id).filter((x) => !rest.has(x))) {
  if (!ids.length) return; all = new Map(people(who).map((x) => [x.id, x]));
  run = { who, ids: mix ? shuffle(ids) : ids, at: 0, used: {}, day: iso(new Date()) }; wait(); save(); stopFlip(); if (mix && !calm()) back = new Set(ids.map((_, i) => i)); order(); if (back.size) flip = window.setInterval(() => open([...back][0]), Math.min(450, Math.max(110, 3200 / ids.length)));
}
function stopFlip() { window.clearInterval(flip); flip = 0; back.clear(); pick = -1; }
const fixed = (i: number) => i < run!.at || (i === run!.at && t.part !== "ready");
function card(i: number) {
  const x = one(i), hid = back.has(i), done = i < run!.at, used = run!.used[x.id], cls = [hid ? "is-back" : "", done ? "is-done" : "", i === run!.at && !hid && run!.at + Number(t.part !== "ready") > 0 ? "is-now" : "", i === pick ? "is-pick" : ""].filter(Boolean).join(" ");
  return `<button type="button" class="tk-card ${cls}" data-card="${i}"${fixed(i) ? " disabled" : ""} aria-label="${i + 1}번째${hid ? ", 아직 안 열림" : ` ${esc(x.name)}${done ? (used ? ", 발표함" : ", 발표하지 않음") : ""}`}"><i>${i + 1}</i>${hid ? `<b class="tk-q">?</b>` : `<span><b>${esc(x.name)}</b>${done ? `<small>${used ? long(used) : "발표하지 않음"}</small>` : run!.who === "g" && x.kids.length ? `<small>${esc(x.kids.map((k) => k.name).join(", "))}</small>` : ""}</span>${done && used ? `<i data-lucide="check"></i>` : ""}`}</button>`;
}
function order() {
  if (!run) { setup(); return; } go("order"); curtain(1); const top = ui.querySelector(".tk-cards")?.scrollTop ?? 0, more = run.at > 0 || t.part !== "ready", can = run.ids.length - run.at - Number(t.part !== "ready") > 1;
  const foot = back.size ? `<span></span><button type="button" class="rc-go" data-do="openall"><b>한꺼번에 열기</b></button>` : `<span class="tk-side">${more ? "" : `<button type="button" class="rc-btn" data-do="again"><i data-lucide="dices"></i>다시 뽑기</button>`}<button type="button" class="rc-btn" data-do="board">판서에 넣기</button><button type="button" class="rc-btn" data-do="setup">준비 화면으로</button></span><button type="button" class="rc-go" data-do="live"><b>${more ? "이어서 하기" : "발표 시작"}</b><small>${esc(one().name)}부터</small></button>`;
  ui.innerHTML = `<div class="rc-sheet"><div class="rc-head"><h2>발표 순서</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="발표 화면 닫기"><i data-lucide="x"></i></button></div>
    <div class="tk-cards is-${run.who}" style="--cols:${cols(run.ids.length)}" role="group" aria-label="발표 순서">${run.ids.map((_, i) => card(i)).join("")}</div>
    <div class="rc-foot tk-foot"><div class="rc-pick rc-tell"><p role="status">${back.size ? "누가 먼저일까요?" : pick >= 0 ? "서로 바꿀 곳을 하나 더 눌러요" : can ? "두 곳을 차례로 누르면 순서가 바뀌어요" : ""}</p></div>${foot}</div></div>`;
  icons(); ui.querySelector(".tk-cards")!.scrollTop = top; if (!back.size && pick < 0) focusMain();
}
function open(i: number | undefined) {
  if (i === undefined || !back.delete(i)) return; const el = ui.querySelector(`[data-card="${i}"]`); if (el) { el.outerHTML = card(i); ui.querySelector(`[data-card="${i}"]`)?.classList.add("is-turn"); }
  if (back.size) play([[523 * 2 ** ((run!.ids.length - back.size) / run!.ids.length), 0, 0.1]]); else opened();
}
function opened() { stopFlip(); play([[784, 0, 0.12], [988, 0.1, 0.12], [1319, 0.2, 0.35]]); order(); }
function tapCard(i: number) {
  if (back.has(i)) { open(i); return; } if (back.size || fixed(i)) return;
  if (pick < 0) pick = i; else { if (pick !== i) { const a = run!.ids; [a[pick], a[i]] = [a[i], a[pick]]; save(); play([[659, 0, 0.08], [880, 0.07, 0.12]]); } pick = -1; } order(); if (pick >= 0) ui.querySelector<HTMLElement>(`[data-card="${i}"]`)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- 무대
const last = () => run!.at >= run!.ids.length - 1;
/** 큰 단추와 곁 단추. 큰 화면과 작은 창이 함께 씀 */
function buttons(big: boolean) {
  const b = (d: string, text: string, icon = "", main = false) => `<button type="button" class="${big ? "rc-btn" : "sb-w-btn"}${main ? (big ? " is-main" : " sb-w-btn-primary is-main") : ""}" data-do="${d}">${icon ? `<i data-lucide="${icon}"></i>` : ""}${text}</button>`, done = last() ? "모두 마치기" : `다음 ${word(run!.who)}`;
  return t.part === "ready" ? `${b("later", last() ? "발표하지 않고 마치기" : "나중에 하기")}${b("step", "발표 시작", "play", true)}` : `${b(t.on ? "pause" : "play", t.on ? "멈춤" : "계속", t.on ? "pause" : "play")}${b("more", "30초 더", "plus")}${b("step", t.part === "ask" || !st.ask ? (t.part === "talk" ? "발표 끝" : done) : "질문 받기", "", true)}`;
}
/** 모둠원을 모르면 마이크만 */
const MIC = `<svg class="tk-mic" viewBox="0 0 60 130" fill="none" stroke="#3d2b20" stroke-width="4" stroke-linecap="round"><path d="M30 46v74M10 122h40" /><path d="M30 122l-14 5M30 122l14 5" /><rect x="19" y="5" width="22" height="38" rx="11" fill="#f2c14e" /><path d="M20 19h20M20 28h20" stroke-width="3" /></svg>`;
/** 무대 위(막 뒤)에 세움 */
const cast = (kids: Kid[], pose: "stand" | "happy" = "stand") => { g.el.querySelector(".tk-on")!.innerHTML = !kids.length ? MIC : `<div class="tk-cast" data-size="${kids.length <= 4 ? "a" : kids.length <= 6 ? "b" : kids.length <= 12 ? "c" : "d"}">${kids.map((k, i) => `<figure style="--i:${i}"><img src="${charURL(k.char, k.band, pose)}" alt=""><figcaption>${esc(k.name)}</figcaption></figure>`).join("")}</div>`; };
function live() {
  if (!run) { setup(); return; } go("live"); const x = one(), ready = t.part === "ready", n = last() ? null : one(run.at + 1), names = run.who === "g" ? x.kids.map((k) => k.name).join(", ") : "";
  ui.innerHTML = `<div class="tk-live">${quitButton("order", "순서 보기")}<span class="tk-top"><button type="button" class="rc-quit tk-min" data-do="mini"><i data-lucide="minimize-2"></i>작은 창으로</button></span>
    <div class="tk-sign${ready ? " is-ready" : ""}"><p class="tk-no">${run.at + 1}번째<small> / ${run.ids.length}</small></p><h2 class="tk-name">${esc(x.name)}</h2>${ready ? `<p class="tk-names">${esc(names)}</p><p class="tk-say">${long(st.sec)} 동안 발표해요</p>` : `<div class="tk-time" role="timer"></div><p class="tk-say" role="status"></p>`}</div>
    <div class="tk-acts"><div class="tk-btns">${buttons(true)}</div>${n ? `<p class="tk-next">다음은 <b>${esc(n.name)}</b></p>` : `<p class="tk-next">마지막 차례예요</p>`}</div></div>`;
  cast(x.kids); icons(); fitName(); focusMain(); paint();
}
/** 긴 모둠 이름은 간판 안에 들어가게 줄임 */
function fitName() { const e = ui.querySelector<HTMLElement>(".tk-name"); if (!e) return; e.style.fontSize = ""; for (let s = parseFloat(getComputedStyle(e).fontSize); s > 24 && e.scrollWidth > e.clientWidth + 1; s *= 0.92) e.style.fontSize = `${s}px`; }
function drawMini() {
  const box = $("talk-mini"); if (!box || !run || !mini) return; const n = last() ? null : one(run.at + 1), had = box.contains(document.activeElement);
  box.innerHTML = `<p class="tk-m-name"><b>${esc(one().name)}</b><span>${run.at + 1} / ${run.ids.length}</span></p><div class="sb-timer-display tabular-nums tk-time" role="timer"></div><div class="sb-timer-track"><i class="tk-bar"></i></div><p class="tk-say" role="status"></p><div class="tk-m-btns">${buttons(false)}</div><p class="tk-m-next">${n ? `다음은 <b>${esc(n.name)}</b>` : "마지막 차례예요"}</p>`;
  icons(); paint(); if (had) box.querySelector<HTMLElement>(".is-main")?.focus({ preventScroll: true });
}
/** 바뀐 글자와 막만 고침 */
function paint() {
  const root = mini ? $("talk-mini") : phase === "live" && g.isOpen ? ui : null; if (!run || !root) return; const l = left(), over = t.part !== "ready" && l <= 0, s = Math.abs(over ? Math.floor(-l / 1000) : Math.ceil(l / 1000)), time = `${over ? "+" : ""}${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const soon = t.part === "talk" && st.warn > 0 && !over && l <= st.warn * 1000 && t.total > st.warn * 1000, say = over ? (t.part === "ask" ? "질문 시간이 끝났어요" : "시간이 다 됐어요") : !t.on && t.part !== "ready" ? "잠깐 멈췄어요" : t.part === "ask" ? "궁금한 점을 물어봐요" : soon ? "곧 끝나요. 마무리해요" : t.part === "ready" ? `${long(st.sec)} 동안 발표해요` : `발표 시간 ${long(t.total / 1000)}`;
  const e = root.querySelector<HTMLElement>(".tk-time"), q = root.querySelector<HTMLElement>(".tk-say"), fresh = !e || e.textContent !== time; if (e && fresh) e.textContent = time; if (q && q.textContent !== say) q.textContent = say; root.querySelectorAll(".tk-time, .tk-say").forEach((x) => { x.classList.toggle("is-over", over); x.classList.toggle("is-soon", soon); });
  if (!fresh) return; // 막과 막대는 1초에 한 번만
  const p = Math.min(1, Math.max(0, 1 - l / t.total)); if (mini) { root.querySelector<HTMLElement>(".tk-bar")!.style.transform = `scaleX(${(1 - p).toFixed(4)})`; return; }
  curtain(t.part === "ready" || over ? 1 : Math.round((0.13 + 0.41 * p) * 1e4) / 1e4);
}
/** 막. 0.13 열림 ~ 1 닫힘. 크게 바뀔 때만 미끄러지고, 미끄러지는 동안에는 조금씩 닫지 않음 */
function curtain(k: number) {
  const now = Number(g.el.style.getPropertyValue("--shut") || 1), far = Math.abs(k - now) > 0.05; if (k === now || (!far && Date.now() < glide)) return;
  if (far) glide = Date.now() + 1000; g.el.classList.toggle("is-glide", far); g.el.style.setProperty("--shut", String(k));
}
const show = () => { if (mini) drawMini(); else live(); };
/** 순서 화면에서 무대로. 하던 발표면 이어서 셈 */
function toLive() { stopFlip(); hold(false); live(); }

// ---------------------------------------------------------------- 마침
function result() {
  if (mini) unmini(); go("result"); given = false; const r = run!, did = r.ids.filter((id) => r.used[id]), kids = did.flatMap((id) => all.get(id)?.kids ?? []); curtain(0.13); play([[523, 0, 0.18], [659, 0.16, 0.18], [784, 0.32, 0.18], [1047, 0.48, 0.5]]);
  cast(kids, "happy"); ui.innerHTML = `<div class="rc-result tk-end"><h2>${did.length ? "모두 발표했어요" : "발표를 마쳤어요"}</h2><ol class="rc-list tk-list${did.length <= 8 ? " is-few" : ""}">${did.map((id, i) => `<li><i>${i + 1}</i><b>${esc(all.get(id)?.name ?? "")}</b><small>${long(r.used[id])}</small></li>`).join("")}</ol>
    ${did.length ? `<div class="ox-gift"><span>${r.who === "g" ? "모둠" : "개인"} 점수에 더하기</span><button type="button" class="rc-btn" data-do="gift">발표한 ${word(r.who)} 모두 1점</button></div>` : ""}<div class="rc-row"><button type="button" class="rc-btn" data-do="setup">준비 화면으로</button><button type="button" class="rc-btn is-main" data-do="close">닫기</button></div></div>`;
  icons(); focusMain();
}
function gift() {
  if (given || !run) return; given = true; const d = Object.fromEntries(run.ids.filter((id) => run!.used[id]).map((id) => [id, 1])); let both = false; if (run.who === "g") both = addGroup(d, "발표", ICON); else addPerson(d, "발표", ICON);
  ui.querySelector(".ox-gift")!.innerHTML = `<span role="status">1점씩 더했어요${both ? ". 모둠원 개인 점수도 함께요" : ""}. 점수판에서 되돌릴 수 있어요</span>`;
}
function toBoard() {
  if (!run) return; const p = (x: string) => `<p>${x}</p>`, who = run.who === "g" && run.ids.some((id) => all.get(id)?.kids.length);
  const html = `<p><strong>발표 순서</strong></p><table><tbody><tr>${["순서", run.who === "g" ? "모둠" : "이름", ...(who ? ["모둠원"] : [])].map((x) => `<th>${p(x)}</th>`).join("")}</tr>${run.ids.map((id, i) => `<tr><td>${p(String(i + 1))}</td><td>${p(`<strong>${esc(all.get(id)?.name ?? "")}</strong>`)}</td>${who ? `<td>${p(esc((all.get(id)?.kids ?? []).map((k) => k.name).join(", ")))}</td>` : ""}</tr>`).join("")}</tbody></table>`; g.close(); W.boardEditor.appendHTML(html);
}

// ---------------------------------------------------------------- 여닫기 · 단추
function toggleMini(on: boolean) { const el = $("floating-talk"); if (!el) return; mini = on; el.classList.toggle("hidden", !on); el.classList.toggle("flex", on); if (on) { drawMini(); W.raiseFloating?.("floating-talk"); } else $("talk-mini")!.innerHTML = ""; }
/** 큰 화면을 치우고 작은 창으로. 시계는 그대로 */
function shrink() { mini = true; g.close(); toggleMini(true); $("talk-mini")?.querySelector<HTMLElement>(".is-main")?.focus({ preventScroll: true }); }
/** 작은 창을 치우고 큰 화면으로. 무엇을 그릴지는 부른 쪽에서 */
function unmini() { toggleMini(false); quiet = true; g.open(); }
function grow() { unmini(); live(); }
function opening() {
  g.el.classList.remove("is-glide"); g.el.style.setProperty("--shut", "1"); glide = 0; if (quiet) { quiet = false; return; } if (t.part === "ready") st = load();
  if (t.part === "ready") run = st.run; const who = run?.who ?? st.who; all = new Map(people(who).map((x) => [x.id, x]));
  prune();
  rest = new Set(hereToday().off.map((k) => String(k.n))); if (st.who === "g") rest.clear();
  if (run) order(); else setup(); void document.fonts?.load("40px Jua", "발표순서모둠").catch(() => undefined);
}
/** 모둠을 줄였거나 전학 간 학생은 순서에서 뺌 */
function prune() { if (!run) return; const now = run.ids[run.at], at = run.ids.slice(0, run.at).filter((id) => all.has(id)).length, ids = run.ids.filter((id) => all.has(id)); run = at < ids.length ? { ...run, ids, at } : null; if (t.part === "ready" || !run || !all.has(now)) wait(); }
/** 휴대폰 리모컨이 보는 지금 차례 (3.15.0). 무대나 작은 창이 떠 있을 때만 */
export const talkNow = () => (run && (mini || (g.isOpen && phase === "live")) ? { part: (["ready", "talk", "ask"] as const).indexOf(t.part) as 0 | 1 | 2, on: t.on, end: t.end, left: Math.ceil(left() / 1000), at: run.at, n: run.ids.length, ask: st.ask > 0 } : null);
export function talkDo(what: "step" | "pause" | "play" | "more"): boolean {
  if (!talkNow() || (what !== "step" && t.part === "ready")) return false; if (what === "step") step(); else if (what === "more") more(); else { hold(what === "pause"); show(); } return true;
}
export function openTalk() { if (mini) grow(); else g.open(); }
const near = (a: number[], v: number, d: string) => a[Math.min(a.length - 1, Math.max(0, a.indexOf(v) + Number(d)))];
function act(b: HTMLElement) {
  const d = b.dataset; if (d.card) { tapCard(Number(d.card)); return; }
  switch (d.do) {
    case "close": g.close(); return; case "setup": setup(); return; case "draw": make(true); return; case "again": make(true, run!.who, run!.ids); return; case "inrow": make(false); return; case "openall": opened(); return;
    case "order": hold(true); all = new Map(people(run?.who ?? st.who).map((x) => [x.id, x])); if (run?.ids.some((id) => !all.has(id))) prune(); if (run) order(); else setup(); return; case "live": toLive(); return; case "board": toBoard(); return; case "gift": gift(); return;
    case "step": step(); return; case "later": later(); return; case "pause": hold(true); show(); return; case "play": hold(false); show(); return; case "more": more(); return;
    case "mini": shrink(); return; case "talk-big": grow(); return; case "talk-shut": hold(true); toggleMini(false); return;
  }
  if (d.who) { st.who = d.who as Who; rest = new Set(st.who === "p" ? hereToday().off.map((k) => String(k.n)) : []); } else if (d.sec) st.sec = near(SECS, st.sec, d.sec); else if (d.ask) st.ask = near(ASKS, st.ask, d.ask); else if (d.warn) st.warn = near(WARNS, st.warn, d.warn);
  else if (d.fit) st.sec = Number(d.fit); else if (d.teams) setTeamCount(teamCount() + Number(d.teams)); else if (d.one) { if (!rest.delete(d.one)) rest.add(d.one); } else return;
  if (t.part === "ready") wait(); save(); setup(); const f = ["who", "sec", "ask", "warn", "teams", "one"].find((k) => d[k]); if (f) (ui.querySelector<HTMLElement>(`[data-${f}="${CSS.escape(d[f]!)}"]:not(:disabled)`) ?? ui.querySelector<HTMLElement>(`[data-${f}]:not(:disabled)`))?.focus({ preventScroll: true });
}
function key(e: KeyboardEvent): boolean {
  if ((phase !== "live" && phase !== "order") || !["Enter", " ", "ArrowRight", "PageDown"].includes(e.key)) return false; const m = ui.querySelector<HTMLButtonElement>(".is-main, .rc-go"), f = document.activeElement;
  if (f && f !== m && f.matches("button") && ui.contains(f) && (e.key === "Enter" || e.key === " ")) return false; if (!e.repeat && m) act(m); return true;
}
export function initTalk() {
  g = new Stage("talk", "발표 순서와 시간", {
    plain: true, draw: () => undefined, still: () => true, act, key, open: opening, close: () => { stopFlip(); if (!mini) hold(true); if (phase === "result") run = null; },
    esc: () => { if (phase === "live") { hold(true); order(); } else if (phase === "order" && pick >= 0) { pick = -1; order(); } else g.close(); },
  }); ui = g.ui; st = load(); wait();
  g.el.querySelector("canvas")!.outerHTML = `<div class="tk-stage" aria-hidden="true"><i class="tk-floor"></i><i class="tk-light"></i><div class="tk-on"></div><i class="tk-cur is-l"></i><i class="tk-cur is-r"></i><i class="tk-val"></i></div>`;
  $("floating-talk")?.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-do]"); if (b && !b.disabled) act(b); });
  onTick(tick); new ResizeObserver(() => { if (g.isOpen && phase === "live") fitName(); }).observe(g.el);
}
declare global { interface Window { talk: { open: typeof openTalk; close: () => void; peek: () => unknown } } }
window.talk = { open: openTalk, close: () => { if (mini) { hold(true); toggleMini(false); } g.close(); }, peek: () => ({ phase, mini, part: t.part, on: t.on, left: Math.ceil(left() / 1000), run: run && { ...run, ids: [...run.ids], used: { ...run.used } }, back: back.size, rest: [...rest], sec: st.sec, ask: st.ask, shut: g.el.style.getPropertyValue("--shut") }) };
