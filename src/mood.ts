// ============================================================
// 기분 출석 (3.12.0) — 떠 있는 창 #floating-mood 와 '기분 출석' 위젯
//  - 아침에 자기 번호를 누르고 오늘 기분을 '마음 날씨' 여섯 가지에서 고름. '말하지 않을래요' 도 됨
//  - 칠판과 위젯에는 왔는지만 보임. 누가 어떤 기분인지는 '마음 보기' (선생님만, 한 번 더 물음) 에서만
//  - 결석은 선생님이 '결석 표시' 로. 늦게 온 학생은 그대로 자기 번호를 누르면 결석이 풀림
//  - 기록은 이 PC 에만. 저장: "sb.mood" { days:{ "YYYY-MM-DD": { m:{번호: 0 말 안 함, 1~6 기분}, a:[결석], t:[이야기하고 싶어요] } } } → 길어지므로 score-log 묶음에
// ============================================================
import { askConfirm } from "./confirm";
import { copyText } from "./copy";
import { iso } from "./duty";
import { play } from "./game-stage";
import { esc, icons, nameOf, roster, wide, type Student } from "./groups";
import { storage } from "./storage";

const $ = (id: string) => document.getElementById(id), W = window as any;
const KEY = "sb.mood", KEEP = 260, COLS = 8, IDLE = 30000, SEE = 180000;
interface Day { m: Record<string, number>; a: number[]; t: number[] }
/** 날씨에 표정을 그림. 색은 테마와 상관없이 늘 같음 */
const INK = "#3b3346", cloud = (fill: string, dy = 0) => `<path d="M27 ${72 + dy}a17 17 0 0 1-2-33 25 25 0 0 1 48-5 19 19 0 0 1 2 38z" fill="${fill}" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>`;
const eyes = (y = 54) => `<g fill="${INK}"><circle cx="41" cy="${y}" r="3.4"/><circle cx="60" cy="${y}" r="3.4"/></g>`, line = (d: string, w = 3.4, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rays = (cx: number, cy: number, r: number, k: number, n = 10) => line(Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return `M${(cx + c * r).toFixed(1)} ${(cy + s * r).toFixed(1)}L${(cx + c * k).toFixed(1)} ${(cy + s * k).toFixed(1)}`; }).join(""), 5, "#f0a020");
export const MOODS: Array<{ name: string; sky: string; svg: string }> = [
  { name: "말하지 않을래요", sky: "", svg: `<circle cx="50" cy="50" r="30" fill="#eceaf0" stroke="${INK}" stroke-width="3.6" stroke-dasharray="7 7"/>${line("M38 50h24", 5)}` },
  { name: "신나요", sky: "맑음", svg: `${rays(50, 50, 35, 45)}<circle cx="50" cy="50" r="28" fill="#ffd23f" stroke="${INK}" stroke-width="3.6"/>${line("M36 47q4-6 8 0M56 47q4-6 8 0")}<path d="M38 55h24a12 12 0 0 1-24 0z" fill="#e4573d" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>` },
  { name: "편안해요", sky: "해와 구름", svg: `${rays(68, 32, 22, 29)}<circle cx="68" cy="32" r="17" fill="#ffd23f" stroke="${INK}" stroke-width="3.6"/>${cloud("#fff", 8)}${eyes(61)}${line("M44 68q6.500 6 13 0")}` },
  { name: "피곤해요", sky: "안개", svg: `${cloud("#dfe4ea", -8)}${line("M36 47q4.500 4 9 0M56 47q4.500 4 9 0")}<ellipse cx="50.500" cy="56" rx="3.600" ry="4.200" fill="${INK}"/>${line("M22 76h38M70 76h10M30 88h12M52 88h26", 5, "#9aa6b2")}` },
  { name: "걱정돼요", sky: "바람", svg: `${cloud("#c9ece4", -8)}${eyes(46)}${line("M35 38l8-3M66 38l-8-3")}${line("M42 57q3-4 6 0t6 0 6 0")}${line("M16 78h46q9 0 9-7M30 90h42q9 0 9-7", 5, "#4aa596")}` },
  { name: "슬퍼요", sky: "비", svg: `${cloud("#a9c8ee", -8)}${eyes(46)}${line("M44 58q6.500-6 13 0")}<path d="M64 50q4.500 6 0 8.500-4.500-2.500 0-8.500z" fill="#fff" stroke="${INK}" stroke-width="2"/>${line("M32 75l-4 11M50 75l-4 11M68 75l-4 11", 5.4, "#3c7dd0")}` },
  { name: "화나요", sky: "번개", svg: `<path d="M52 60L38 80h11l-5 16 20-23H53l6-13z" fill="#ffd23f" stroke="${INK}" stroke-width="3.200" stroke-linejoin="round"/>${cloud("#b9a7d9", -10)}${eyes(46)}${line("M34 37l9 4M67 37l-9 4")}${line("M44 57h13")}` },
];
export const moodSvg = (i: number) => `<svg class="md-pic" viewBox="0 0 100 100" aria-hidden="true">${MOODS[i]?.svg ?? ""}</svg>`;
const CLOUDY = [4, 5, 6];

const nums = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((n) => n > 0))] : []);
function load(): Record<string, Day> {
  let s: any = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const out: Record<string, Day> = {}; if (s.days && typeof s.days === "object") for (const k of Object.keys(s.days).sort()) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && s.days[k]) { const d = s.days[k]; out[k] = { m: Object.fromEntries(Object.entries(d.m ?? {}).filter(([n, v]) => Number(n) > 0 && Number.isInteger(v) && (v as number) >= 0 && (v as number) < MOODS.length)) as Record<string, number>, a: nums(d.a), t: nums(d.t) }; } return out;
}
let days: Record<string, Day>, mode: "tap" | "off" | "see" = "tap", who = 0, talk = false, note = "", idle = 0, day = "";
const today = () => iso(new Date()), now = (): Day => days[today()] ?? { m: {}, a: [], t: [] };
function save() { const k = Object.keys(days).sort(); for (const x of k) if (!Object.keys(days[x].m).length && !days[x].a.length) delete days[x]; for (const x of k.slice(0, Math.max(0, k.length - KEEP))) delete days[x]; storage.setItem(KEY, JSON.stringify({ days })); renderMood(); }
const edit = () => (days[today()] ??= { m: {}, a: [], t: [] });
const shown = () => { const w = $("floating-mood"); return !!w && !w.classList.contains("hidden"); };
const label = (k: Student) => (k.name ? `${k.n}번 ${k.name}` : `${k.n}번`), short = (d: string) => { const [, m, x] = d.split("-").map(Number); return `${m}월 ${x}일`; };
/** 오늘 온 수. 결석은 세지 않음 (아침 활동 화면과 위젯에서 씀) */
export function hereToday() { const d = now(), kids = roster(), in_ = kids.filter((k) => k.n in d.m), off = kids.filter((k) => d.a.includes(k.n) && !(k.n in d.m)); return { all: kids.length - off.length, here: in_.length, left: kids.filter((k) => !(k.n in d.m) && !d.a.includes(k.n)), off }; }
/** 한 학생의 날마다 기록 (학생별 모아 보기에서 씀). m 이 없으면 결석 */
export const moodOf = (n: number, from: string) => Object.entries(days ?? {}).filter(([k, d]) => k >= from && (n in d.m || d.a.includes(n))).map(([k, d]) => ({ day: k, m: d.m[n] as number | undefined, talk: d.t.includes(n) }));
/** 요즘 다섯 번 가운데 세 번 넘게 바람·비·번개를 고른 학생 */
const cloudy = (n: number) => { const l = moodOf(n, "").filter((x) => x.m).slice(-5); return l.filter((x) => CLOUDY.includes(x.m!)).length >= 3; };

// ---------------------------------------------------------------- 그리기
export function renderMood() {
  const body = $("sb-mood-body"); if (!body || !days) return; const c = hereToday(), left = c.left.map((k) => k.n), list = (a: number[]) => (a.length > 12 ? `${a.slice(0, 12).join(", ")} …` : a.join(", "));
  body.innerHTML = `<button type="button" class="md-w" data-act="open" aria-label="기분 출석 열기"><span class="sb-num"><b>${c.here}</b><small>/${c.all}명 왔어요</small></span><i class="hi-bar" aria-hidden="true"><i style="width:${c.all ? (c.here / c.all) * 100 : 0}%"></i></i>${c.here && left.length ? `<em>아직: ${list(left)}번</em>` : c.here ? `<em>모두 왔어요!</em>` : `<em>자기 번호를 누르고 기분을 골라요</em>`}${c.off.length ? `<em>결석: ${list(c.off.map((k) => k.n))}번</em>` : ""}</button>`;
}
function tiles(box: HTMLElement) {
  const d = now(), kids = roster(), off = mode === "off", key = `${off}/${day}/${kids.map((k) => `${k.n}${k.name}`).join()}`; box.className = `hi-grid md-grid${off ? " is-off" : ""}`;
  if (box.dataset.key !== key) { box.dataset.key = key; box.innerHTML = kids.map((k) => `<button type="button" class="hi-kid" data-n="${k.n}"><b class="sb-num">${k.n}</b>${k.name ? `<span style="--len:${wide(k.name)}">${esc(k.name)}</span>` : ""}<i data-lucide="check"></i><small>결석</small></button>`).join(""); }
  kids.forEach((k, i) => { const b = box.children[i] as HTMLButtonElement, s = k.n in d.m ? "done" : d.a.includes(k.n) ? "off" : ""; b.disabled = off && s === "done"; if (b.dataset.s === s) return; b.className = `hi-kid${s ? ` is-${s}` : ""}${b.dataset.s === undefined ? "" : " is-now"}`; b.dataset.s = s; b.setAttribute("aria-label", `${label(k)}, ${s === "off" ? "결석" : s === "done" ? "왔어요" : "아직 안 왔어요"}`); });
}
/** 선생님만 보는 표: 오늘을 맨 왼쪽에, 기록이 있는 날 여덟 번까지 */
function seeHtml() {
  const kids = roster(), d = now(), cols = Object.keys(days).sort().reverse().slice(0, COLS), name = (n: number) => esc(nameOf(kids.find((k) => k.n === n), n)), sum = MOODS.map((_, i) => kids.filter((k) => d.m[k.n] === i).length), talks = kids.filter((k) => d.t.includes(k.n)), low = kids.filter((k) => cloudy(k.n));
  if (!cols.length) return `<p class="md-none">아직 기록이 없어요. 학생이 번호를 누르고 기분을 고르면 여기에 모여요.</p>`;
  return `<div class="md-sum"><ul>${[1, 2, 3, 4, 5, 6, 0].filter((i) => i || sum[0]).map((i) => `<li class="${sum[i] ? "" : "is-zero"}">${moodSvg(i)}<span>${MOODS[i].name}</span><b>${sum[i]}</b></li>`).join("")}</ul>
      ${talks.length ? `<p class="is-talk"><i data-lucide="message-circle-heart"></i><b>이야기하고 싶어 해요</b> ${talks.map((k) => name(k.n)).join(", ")}</p>` : ""}${low.length ? `<p><i data-lucide="cloud-rain"></i><b>요즘 흐린 날이 많아요</b> ${low.map((k) => name(k.n)).join(", ")}</p>` : ""}</div>
    <div class="md-table"><table><thead><tr><th scope="col">학생</th>${cols.map((c) => `<th scope="col">${c === today() ? "오늘" : short(c)}</th>`).join("")}</tr></thead><tbody>${kids.map((k) => `<tr><th scope="row"><button type="button" data-card="${k.n}" title="모아 보기"><b class="sb-num">${k.n}</b>${esc(k.name)}</button></th>${cols.map((c) => { const x = days[c], m = x.m[k.n]; return `<td class="${x.t.includes(k.n) ? "is-talk" : ""}">${m !== undefined ? `${moodSvg(m)}<span class="sr-only">${MOODS[m].name}${x.t.includes(k.n) ? ", 이야기하고 싶어요" : ""}</span>` : x.a.includes(k.n) ? "결석" : ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function render() {
  const el = $("floating-mood"), box = $("mood-body"); if (!el || !box || !shown()) return; const see = mode === "see", c = hereToday(), f = document.activeElement as HTMLElement | null, was = f && el.contains(f) ? (f.dataset.n ? `[data-n="${f.dataset.n}"]` : f.dataset.act ? `[data-act="${f.dataset.act}"]` : "") : "", top = box.querySelector(".md-table")?.scrollTop ?? 0;
  $("mood-see")!.setAttribute("aria-pressed", String(see)); $("mood-see")!.querySelector("span")!.textContent = see ? "번호판으로" : "마음 보기";
  $("mood-top")!.innerHTML = see ? "" : `<b>${new Date().toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" })}</b><span class="sb-num">${c.here}<small>/${c.all}명 왔어요</small></span>`; $("mood-top")!.hidden = see;
  if (see) { box.dataset.key = ""; box.className = "md-see"; box.innerHTML = seeHtml(); const t = box.querySelector(".md-table"); if (t) t.scrollTop = top; } else tiles(box);
  $("mood-foot")!.innerHTML = see ? `<span class="hi-say" role="status">${esc(note || "아이들이 볼 수 있으니 다 보면 닫아 주세요")}</span><button type="button" class="sb-w-btn" data-act="table"><i data-lucide="clipboard-copy"></i>엑셀용으로 복사</button><button type="button" class="sb-w-btn" data-act="wipe">기록 비우기</button>`
    : mode === "off" ? `<span class="hi-say" role="status">오늘 결석한 학생을 눌러요</span><button type="button" class="sb-w-btn sb-w-btn-primary" data-act="tap">다 골랐어요</button>`
    : `<span class="hi-say" role="status">${esc(note || (c.all && !c.left.length ? "모두 왔어요!" : "자기 번호를 누르고 오늘 기분을 골라요"))}</span><button type="button" class="sb-w-btn" data-act="copy"${c.left.length ? "" : " disabled"}><i data-lucide="clipboard-copy"></i>안 온 학생 복사</button><button type="button" class="sb-w-btn" data-act="off">결석 표시</button>`;
  pickHtml(); icons(); if (was && !who) el.querySelector<HTMLElement>(was)?.focus({ preventScroll: true });
}
/** 기분 고르는 판. 전에 고른 것은 보이지 않게 (다른 학생이 눌러 볼 수 있음) */
function pickHtml() {
  const p = $("mood-pick")!, k = roster().find((x) => x.n === who); for (const id of ["mood-body", "mood-foot", "mood-top"]) $(id)!.inert = !!k; if (!k) { if (!p.hidden) { p.hidden = true; p.innerHTML = ""; } return; } if (!p.hidden && p.dataset.n === String(who)) return;
  const again = who in now().m; p.hidden = false; p.dataset.n = String(who); p.innerHTML = `<div class="md-ask" role="dialog" aria-modal="true" aria-labelledby="mood-q"><h4 id="mood-q"><b class="sb-num">${k.n}</b>${k.name ? `<span>${esc(k.name)}</span>` : ""}<em>${again ? "기분이 바뀌었나요?" : "오늘 기분은 어때요?"}</em></h4>
    <div class="md-moods">${MOODS.slice(1).map((m, i) => `<button type="button" data-mood="${i + 1}">${moodSvg(i + 1)}<b>${m.name}</b><small>${m.sky}</small></button>`).join("")}</div>
    <div class="md-more"><button type="button" class="score-sw" data-act="talk" role="switch" aria-checked="false"><i aria-hidden="true"></i>선생님과 이야기하고 싶어요</button><span></span>${again ? `<button type="button" class="sb-w-btn" data-act="undo">이 번호 출석 지우기</button>` : ""}<button type="button" class="sb-w-btn" data-mood="0">말하지 않을래요</button><button type="button" class="sb-w-btn" data-act="back">닫기</button></div></div>`;
  icons(); p.querySelector<HTMLElement>("[data-mood]")?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- 하는 일
/** 고르다 말고 자리를 떠나거나, 마음 보기를 켜 둔 채 잊으면 번호판으로 */
function wait() { window.clearTimeout(idle); if (who || mode === "see") idle = window.setTimeout(() => { who = 0; if (mode === "see") mode = "tap"; note = ""; render(); }, who ? IDLE : SEE); }
function choose(n: number) { who = n; talk = false; note = ""; render(); wait(); }
function answer(m: number) {
  const k = roster().find((x) => x.n === who), d = edit(); if (!k) return; d.m[who] = m; d.a = d.a.filter((x) => x !== who); if (talk && !d.t.includes(who)) d.t.push(who); // 소리와 글은 기분과 상관없이 늘 같게
  const c = hereToday(), full = !c.left.length; note = full ? "모두 왔어요!" : `${label(k)}, 어서 와요!`; play(full ? [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.32]] : [[784, 0, 0.1], [1047, 0.09, 0.16]]); const at = who; who = 0; wait(); save(); render(); $("mood-body")!.querySelector<HTMLElement>(`[data-n="${at}"]`)?.focus({ preventScroll: true });
}
/** 학생마다 한 줄, 날마다 한 칸. 엑셀이 수식으로 읽지 않게 */
function table() { const cell = (t: string) => t.replace(/[\t\r\n]+/g, " ").replace(/^(?=[=+\-@])/, "'"), cols = Object.keys(days).sort(); return [["번호", "이름", ...cols], ...roster().map((k) => [String(k.n), cell(k.name), ...cols.map((c) => { const m = days[c].m[k.n]; return m !== undefined ? `${m ? MOODS[m].name : "왔어요"}${days[c].t.includes(k.n) ? " (이야기)" : ""}` : days[c].a.includes(k.n) ? "결석" : ""; })])].map((r) => r.join("\t")).join("\n"); }
const see = async () => { if (await askConfirm("학생마다 고른 기분이 칠판에 그대로 보여요. 아이들이 보고 있지 않을 때 열어 주세요.", { title: "선생님만 보는 화면이에요", ok: "마음 보기" })) { if (!shown()) return; mode = "see"; note = ""; render(); wait(); } };

function click(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return; const d = b.dataset;
  if (b.id === "mood-see") { who = 0; if (mode === "see") { mode = "tap"; note = ""; render(); } else void see(); return; }
  if (d.mood) { answer(Number(d.mood)); return; } if (d.card) { const n = Number(d.card); toggleMood(false); W.studentCard?.open?.(n); return; }
  if (d.n) { const n = Number(d.n); if (mode === "off") { const x = edit(); x.a = x.a.includes(n) ? x.a.filter((v) => v !== n) : [...x.a, n]; save(); render(); } else choose(n); return; }
  switch (d.act) {
    case "tap": case "off": mode = d.act; note = ""; break;
    case "talk": talk = !talk; b.setAttribute("aria-checked", String(talk)); return;
    case "undo": { const n = who; void askConfirm(`${n}번이 고른 기분과 ‘왔어요’ 표시가 지워져요. 번호를 잘못 눌렀다면 ‘닫기’를 누르면 돼요.`, { title: `${n}번 출석을 지울까요?`, ok: "지우기", danger: true }).then((yes) => { if (!yes || !shown()) return; const x = edit(); delete x.m[n]; x.t = x.t.filter((v) => v !== n); note = `${n}번 출석을 지웠어요`; who = 0; wait(); save(); render(); }); return; }
    case "back": who = 0; wait(); break;
    case "copy": void copyText(`아직 안 온 학생: ${hereToday().left.map((k) => nameOf(k, k.n)).join(", ")}`).then((ok) => { note = ok ? "복사했어요" : "복사하지 못했어요"; render(); }); return;
    case "table": void copyText(table()).then((ok) => { note = ok ? "복사했어요. 엑셀에 붙여 넣어요" : "복사하지 못했어요"; render(); }); return;
    case "wipe": void askConfirm("지금까지의 출석과 기분 기록을 모두 지워요. 되돌릴 수 없어요.", { title: "기록을 모두 지울까요?", ok: "모두 지우기", danger: true }).then((ok) => { if (ok) { days = {}; note = "모두 지웠어요"; save(); render(); } }); return;
    default: return;
  }
  render();
}
export function toggleMood(force?: boolean) {
  const el = $("floating-mood"); if (!el) return; const on = force ?? el.classList.contains("hidden"); if (!on || !shown()) { mode = "tap"; who = 0; note = ""; wait(); }
  if (!on) { $("mood-body")!.innerHTML = ""; $("mood-body")!.dataset.key = ""; pickHtml(); } el.classList.toggle("hidden", !on); el.classList.toggle("flex", on); if (on) { render(); window.raiseFloating?.("floating-mood"); }
}
export function initMood() {
  const el = $("floating-mood"); if (!el) return; days = load(); day = today(); el.addEventListener("click", click); for (const t of ["pointerdown", "wheel", "keydown"]) el.addEventListener(t, wait, { passive: true });
  el.addEventListener("keydown", (e) => { if (e.key !== "Escape" || (!who && mode === "tap")) return; e.preventDefault(); e.stopPropagation(); const n = who; who = 0; wait(); if (!n) mode = "tap"; note = ""; render(); if (n) $("mood-body")!.querySelector<HTMLElement>(`[data-n="${n}"]`)?.focus({ preventScroll: true }); });
  $("sb-mood-widget")?.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("[data-act]")) toggleMood(true); });
  document.addEventListener("sb:roster", () => { renderMood(); render(); });
  // 켜 둔 채 날이 바뀌면 새 번호판으로
  window.setInterval(() => { if (day === today()) return; day = today(); who = 0; note = ""; if (mode === "off") mode = "tap"; renderMood(); render(); }, 20000);
  renderMood();
}
declare global { interface Window { mood: { toggle: typeof toggleMood } } }
window.mood = { toggle: toggleMood };
