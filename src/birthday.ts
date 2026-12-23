// ============================================================
// 생일 알림 (3.20.0) — 생일인 학생을 아침 화면에서 축하하고, 이번 달 생일을 위젯으로 보여 줌
//  - 몇 월 며칠인지만 저장 (태어난 해는 저장하지 않음). 이 PC 에만 있고 인터넷으로 보내지 않음
//  - 주말·휴업일 생일은 바로 앞 수업일 아침에 미리 축하 (열흘 앞까지). 2월 29일은 평년에 2월 28일
//  - 이름으로 찾음: 명렬표에서 번호가 바뀌어도 따라감. 같은 번호에서 한두 글자만 고친 이름은 오타를 고친 것으로 봄 (다른 학생이 오면 물려받지 않음)
//  - 정하는 창: #modal-birthday, 위젯: '생일', 축하 화면: #birthday-party.  아침 화면에 띄우는 것은 morning.ts
//  - 저장: "sb.birthday" { on, list:[{ n, name, d:"0315" }] }  (반마다 따로)
// ============================================================
import { iso, isSchoolDay, showWidget } from "./duty";
import { everyone, type Kid } from "./game-room";
import { calm, play, Stage } from "./game-stage";
import { esc, icons, nameOf, roster } from "./groups";
import { storage } from "./storage";

const $ = (id: string) => document.getElementById(id);
const KEY = "sb.birthday", AHEAD = 10, LAST = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
interface Entry { n: number; name: string; d: string }
interface Birthdays { on: boolean; list: Entry[] }
export interface Party { n: number; name: string; d: string; days: number }
/** 네 자리 월일. 숫자 셋(315)이면 앞 하나가 달, 둘(31)이면 하나씩 */
export function monthDay(v: string): string {
  const s = v.replace(/\D/g, ""), [m, d] = s.length === 4 ? [s.slice(0, 2), s.slice(2)] : s.length === 3 ? [s[0], s.slice(1)] : s.length === 2 ? [s[0], s[1]] : ["", ""]; const a = Number(m), b = Number(d);
  return a >= 1 && a <= 12 && b >= 1 && b <= LAST[a - 1] ? String(a).padStart(2, "0") + String(b).padStart(2, "0") : "";
}
function load(): Birthdays {
  let s: Partial<Birthdays> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const list = (Array.isArray(s.list) ? s.list : []).filter((x) => x && Number.isInteger(x.n) && x.n > 0 && typeof x.d === "string" && x.d.length === 4 && monthDay(x.d)).map((x) => ({ n: x.n, name: String(x.name ?? ""), d: x.d }));
  return { on: s.on !== false, list };
}
let st: Birthdays;
/** 같은 학생의 이름을 고친 것인지: 한쪽이 다른 쪽을 품거나, 두 글자 넘게 같고 다른 글자는 하나뿐 */
function alike(a: string, b: string) { const x = a.replace(/\s/g, ""), y = b.replace(/\s/g, ""); if (Math.min(x.length, y.length) < 2) return false; return x.includes(y) || y.includes(x) || [...x].filter((c) => y.includes(c)).length >= Math.max(2, Math.max(x.length, y.length) - 1); }

/** 지금 명렬표의 번호 → 월일 */
function days(): Map<number, string> {
  const kids = roster(), out = new Map<number, string>(); if (!st?.list.length) return out;
  const here = new Set(kids.map((k) => k.name).filter(Boolean));
  const own = new Set(st.list.filter((x) => x.name && kids.some((k) => k.n === x.n && k.name === x.name))); // 제 번호에 있는 것은 이름이 같은 다른 학생에게 주지 않음 (3.20.1)
  for (const k of kids) {
    const same = k.name ? st.list.filter((x) => x.name === k.name && (x.n === k.n || !own.has(x))) : [], hit = same.find((x) => x.n === k.n) ?? same[0] ?? st.list.find((x) => x.n === k.n && (!x.name || (!here.has(x.name) && alike(x.name, k.name))));
    if (hit) out.set(k.n, hit.d);
  }
  return out;
}
function save() { storage.setItem(KEY, JSON.stringify(st)); renderBirthday(); document.dispatchEvent(new CustomEvent("sb:birthday")); }
/** 고친 뒤에는 지금 명렬표에 맞춰 다시 적음 (없어진 학생 것은 지움) */
function keep(map: Map<number, string>) {
  st.list = roster().filter((k) => map.has(k.n)).map((k) => ({ n: k.n, name: k.name, d: map.get(k.n)! })); save();
}
/** 그 해에 축하하는 날 */
const dateIn = (d: string, y: number) => { const m = Number(d.slice(0, 2)), x = Number(d.slice(2)); return new Date(y, m - 1, d === "0229" && new Date(y, 1, 29).getMonth() !== 1 ? 28 : x); };
const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), gap = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
/** 오늘부터 다음 생일까지 며칠 */
const until = (d: string, now: Date) => { const t = gap(now, dateIn(d, now.getFullYear())); return t >= 0 ? t : gap(now, dateIn(d, now.getFullYear() + 1)); };
function all(now: Date): Party[] {
  const map = days(); return roster().filter((k) => map.has(k.n)).map((k) => ({ n: k.n, name: nameOf(k, k.n), d: map.get(k.n)!, days: until(map.get(k.n)!, now) })).sort((a, b) => a.days - b.days || a.n - b.n);
}
/** 오늘 아침에 축하할 학생: 오늘 생일 + 다음 수업일 전까지 쉬는 날에 든 생일 */
export function partyKids(now = new Date()): Party[] {
  if (!st?.on || !st.list.length) return []; const d = day0(now); let reach = 0;
  if (isSchoolDay(d)) for (let i = 1; i <= AHEAD; i++) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i); if (isSchoolDay(x)) { reach = i - 1; break; } if (i === AHEAD) reach = AHEAD; }
  return all(d).filter((x) => x.days <= reach);
}
const md = (d: string) => `${Number(d.slice(0, 2))}월 ${Number(d.slice(2))}일`;
const names = (a: Party[]) => a.map((x) => `<b>${esc(x.name)}</b>`).join(", ");
/** 아침 화면의 축하 칸 */
export function cakeHTML(now = new Date()): string {
  const a = partyKids(now); if (!a.length) return ""; const group = new Map<number, Party[]>(); a.forEach((x) => group.set(x.days, [...(group.get(x.days) ?? []), x]));
  const line = [...group].map(([k, g]) => { const x = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k); return `<p>${k === 0 ? "오늘은" : k === 1 ? "내일은" : `${k < 7 ? `${"일월화수목금토"[x.getDay()]}요일` : `${x.getMonth() + 1}월 ${x.getDate()}일`}은`} ${names(g)} 생일이에요</p>`; }).join("");
  return `<img src="${cakeURL()}" alt=""><div>${line}</div><button type="button" data-act="party"><i data-lucide="party-popper"></i>축하하기</button>`;
}

// ---------------------------------------------------------------- 케이크 그림 (아래 가운데가 0,0 · 너비 100)
const INK = "#4a3529";
function drawCake(c: CanvasRenderingContext2D, lit: boolean, t = 0) {
  c.save(); c.lineWidth = 2.4; c.strokeStyle = INK; c.lineJoin = "round"; c.lineCap = "round";
  const box = (x: number, y: number, w: number, h: number, r: number, f: string) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill(); c.stroke(); };
  c.beginPath(); c.ellipse(0, -4, 48, 6, 0, 0, 7); c.fillStyle = "#dfeef4"; c.fill(); c.stroke();
  box(-38, -34, 76, 29, 5, "#f7a8bd"); box(-27, -56, 54, 24, 5, "#fff3d6");
  for (const [x, y, w, n, f] of [[-38, -34, 76, 6, "#fffaf0"], [-27, -56, 54, 4, "#f0718f"]] as Array<[number, number, number, number, string]>) { // 흘러내린 크림
    const s = w / n; c.beginPath(); c.moveTo(x, y + 4); c.quadraticCurveTo(x, y - 2, x + 6, y - 2); c.lineTo(x + w - 6, y - 2); c.quadraticCurveTo(x + w, y - 2, x + w, y + 4); for (let i = n - 1; i >= 0; i--) { c.arc(x + s * (i + 0.5), y + 5 + (i % 2) * 2.4, s / 2, 0, Math.PI); } c.closePath(); c.fillStyle = f; c.fill(); c.stroke();
  }
  for (const [i, x] of [-16, 0, 16].entries()) {
    box(x - 2.6, -76, 5.2, 18, 1.6, ["#5aa9e6", "#ffd43b", "#6cc08b"][i]);
    if (lit) { const w = Math.sin(t * 7 + i * 2) * 1.3; c.beginPath(); c.moveTo(x + w, -92); c.quadraticCurveTo(x + 6, -83, x, -78); c.quadraticCurveTo(x - 6, -83, x + w, -92); c.fillStyle = "#ff9d2e"; c.fill(); c.lineWidth = 1.6; c.stroke(); c.lineWidth = 2.4; }
    else if (t < 2.2) { c.save(); c.globalAlpha = Math.max(0, 1 - t / 2.2) * 0.7; c.strokeStyle = "#8a8078"; c.beginPath(); c.moveTo(x, -79); c.bezierCurveTo(x + 5, -86 - t * 4, x - 5, -92 - t * 6, x + 2, -98 - t * 8); c.stroke(); c.restore(); }
  }
  c.restore();
}
let url = "";
function cakeURL() { if (!url) { const s = document.createElement("canvas"); s.width = s.height = 330; const c = s.getContext("2d")!; c.scale(3.2, 3.2); c.translate(51.5, 98); drawCake(c, true, 0.3); url = s.toDataURL("image/png"); } return url; }

// ---------------------------------------------------------------- 축하 화면
let party: Stage, since = 0, blown = -1, who: Party[] = [], kids: Kid[] = [], tunes: number[] = [];
/** 생일 축하 노래 가락 (한 도막씩 내서, 닫으면 곧 그침) */
const TUNE: Array<Array<[number, number, number]>> = [[[392, 0, 0.28], [392, 0.3, 0.14], [440, 0.45, 0.42], [392, 0.9, 0.42], [523, 1.35, 0.42], [494, 1.8, 0.8]], [[392, 0, 0.28], [392, 0.3, 0.14], [440, 0.45, 0.42], [392, 0.9, 0.42], [587, 1.35, 0.42], [523, 1.8, 0.8]], [[392, 0, 0.28], [392, 0.3, 0.14], [784, 0.45, 0.42], [659, 0.9, 0.42], [523, 1.35, 0.42], [494, 1.8, 0.42], [440, 2.25, 0.75]], [[698, 0, 0.28], [698, 0.3, 0.14], [659, 0.45, 0.42], [523, 0.9, 0.42], [587, 1.35, 0.42], [523, 1.8, 1.1]]], STEP = [0, 2700, 5400, 8550];
const hush = () => { tunes.forEach((x) => window.clearTimeout(x)); tunes = []; };
function sing() { hush(); tunes = TUNE.map((p, i) => window.setTimeout(() => { if (party.isOpen) play(p); }, STEP[i])); }
/** 오늘 생일인 학생, 없으면 가장 가까운 생일. ids 를 주면 그 학생 */
export function openParty(ids?: number[]) {
  const now = new Date(), a = all(day0(now)), first = partyKids(now); who = ids ? a.filter((x) => ids.includes(x.n)) : first.length ? first : a.filter((x) => x.days === a[0]?.days); if (!who.length) { openBirthday(); return; }
  const e = everyone(); kids = who.map((x) => e.find((k) => k.n === x.n)!).filter(Boolean); since = 0; blown = -1; party.open();
}
function drawParty(dt: number) {
  since += dt; if (!party.w) return; party.cheer(kids.length > 1 ? kids.slice(0, 12) : kids.map((x) => ({ ...x, name: "" })), since); if (kids.length > 3) return; // 여럿이면 자리가 없음
  const { c, w, h } = party, one = kids.length === 1, k = (h * (one ? 0.27 : 0.17)) / 100, x = w * 0.26 + (one ? h * 0.27 : 0), y = h * (one ? 0.785 : 0.985); c.save(); c.translate(x, y); c.scale(k, k); drawCake(c, blown < 0, calm() ? 0.3 : blown < 0 ? since : since - blown); c.restore();
}
function partyUI() {
  const today = who.every((x) => x.days === 0), long = Math.max(...who.map((x) => x.name.length));
  party.ui.innerHTML = `<div class="gl-party bd-party" style="--w:${Math.min(12, Math.max(4, who.length > 1 ? Math.min(12, who.map((x) => x.name).join(", ").length) : long + 1))}"><p>${[...new Set(who.map((x) => md(x.d)))].join(", ")}</p><h2>${who.map((x) => esc(x.name)).join(", ")}</h2><p class="bd-say">${today ? "생일을 축하해요!" : "생일을 미리 축하해요!"}</p><div class="rc-row"><button type="button" class="rc-btn is-main" data-do="sing"><i data-lucide="music"></i>축하 노래</button>${kids.length > 3 ? "" : `<button type="button" class="rc-btn" data-do="blow"><i data-lucide="wind"></i>촛불 끄기</button>`}<button type="button" class="rc-btn" data-do="close">닫기</button></div></div>`;
  icons(); party.ui.querySelector<HTMLElement>("button")?.focus();
}

// ---------------------------------------------------------------- 위젯
export function renderBirthday(now = new Date()) {
  const b = $("sb-birthday-body"), h = $("sb-birthday-title"); if (!b || !st) return; const a = all(day0(now)), m = now.getMonth() + 1, key = `${m}월 생일`; if (h && h.textContent !== key) h.textContent = key;
  const mine = a.filter((x) => Number(x.d.slice(0, 2)) === m).sort((x, y) => x.d.localeCompare(y.d) || x.n - y.n), next = a.find((x) => Number(x.d.slice(0, 2)) !== m), gone = (x: Party) => x.days > 31, soon = next ? `<p class="bd-next">다음은 ${md(next.d)} <b>${esc(a.filter((x) => x.d === next.d).map((x) => x.name).join(", "))}</b></p>` : "";
  const html = !a.length ? `<p class="sb-w-empty">생일을 적어 두면 그날 아침 화면에서 축하해요.</p><button type="button" class="sb-w-cta" data-act="open">생일 적기</button>`
    : (mine.length ? `<ul class="bd-list">${mine.map((x) => `<li class="${x.days === 0 ? "is-today" : gone(x) ? "is-past" : ""}"><b class="sb-num">${Number(x.d.slice(2))}일</b><span>${esc(x.name)}</span>${x.days === 0 ? `<button type="button" data-party="${x.n}"><i data-lucide="party-popper"></i>축하</button>` : ""}</li>`).join("")}</ul>` : `<p class="sb-w-empty">이번 달 생일은 없어요.</p>`) + (mine.some((x) => !gone(x)) ? "" : soon);
  if (b.dataset.html !== html) { b.dataset.html = html; b.innerHTML = html; icons(); }
}

// ---------------------------------------------------------------- 적는 창
let pasting = false, note = "";
const shown = (d: string | undefined) => (d ? md(d) : "");
/** 붙여넣은 한 줄에서 날짜를 떼어 냄. 연-월-일, 월/일, 3월 15일, 20140315, 140315(-뒤는 버림), 0315. 월/일은 반 이름(5-2)과 헷갈려서 맨 나중에 찾음 */
export function readLine(line: string): { d: string; rest: string } | null {
  for (const r of [/(?:19|20)\d{2}\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[일.]?/, /(\d{1,2})\s*월\s*(\d{1,2})\s*일?/, /(?<!\d)\d{2}\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})(?!\d)\.?/, /(?<!\d)(?:19|20)\d{2}(\d{2})(\d{2})(?!\d)/, /(?<!\d)\d{2}(\d{2})(\d{2})(?:\s*-\s*[\d*]+)?(?!\d)/, /(?<!\d|\d-)(\d{2})(\d{2})(?!\d|-\d)/, /(?<!\d|\d[-/.])(\d{1,2})\s*[/.]\s*(\d{1,2})(?!\d|[-/.]\d)\.?/, /(?<!\d)(\d{1,2})\s*[-/.]\s*(\d{1,2})(?!\d)\.?/]) {
    const m = line.match(r); if (!m) continue; const d = monthDay(m[1].padStart(2, "0") + m[2].padStart(2, "0")); if (d) return { d, rest: `${line.slice(0, m.index)} ${line.slice(m.index! + m[0].length)}` };
  }
  return null;
}
function paste(text: string) {
  const kids = roster(), map = days(), lines = text.replace(/\r/g, "").replace(/\n+$/, "").split("\n"), miss: string[] = [], used = new Set<number>(); let done = 0;
  const rows = lines.map((l) => ({ l, r: readLine(l) })), find = (rest: string) => { const words = rest.split(/[\s,;]+/).filter(Boolean), flat = rest.replace(/[\s,;\d]/g, ""), by = (n: string) => kids.filter((k) => k.name && k.name.replace(/\s/g, "") === n), same = [...words, flat].map(by).find((x) => x.length) ?? []; const no = Number(words.find((w) => /^\d{1,2}번?$/.test(w))?.replace("번", "")); return same.find((k) => k.n === no) ?? same.find((k) => !used.has(k.n)) ?? same[0] ?? (flat && kids.some((k) => k.name) ? undefined : kids.find((k) => k.n === no)); };
  const plain = rows.every((x) => !x.r || !x.r.rest.trim()); // 날짜만 있는 한 줄 세로 복사 → 명렬표 차례로
  rows.forEach(({ l, r }, i) => { if (!l.trim()) return; const k = r && (plain ? kids[i] : find(r.rest)); if (k) { map.set(k.n, r.d); used.add(k.n); done++; } else if (i || r) miss.push(l.trim().replace(/\s+/g, " ")); });
  keep(map); note = `${done}명 넣었어요.${miss.length ? ` 누구 생일인지 알 수 없는 줄 ${miss.length}개: ${miss.slice(0, 3).join(" / ")}` : ""}`; pasting = !done; if (done) showWidget("birthday"); renderEditor();
}
const count = () => `${roster().length}명 중 ${days().size}명`;
function renderEditor() {
  const m = $("birthday-main"); if (!m || !$("modal-birthday")?.classList.contains("active")) return; const map = days(), f = (document.activeElement as HTMLElement)?.dataset?.act;
  m.innerHTML = `<div class="gl-row mo-on"><button type="button" class="score-sw" data-act="on" role="switch" aria-checked="${st.on}"><i aria-hidden="true"></i>${st.on ? "생일 아침에 화면으로 축하해요" : "생일 아침에 화면으로 축하하기"}</button></div>
    <div class="gl-row"><span>생일</span><small class="bd-count">${count()}</small><button type="button" class="sb-w-btn bd-paste" data-act="paste" aria-expanded="${pasting}"><i data-lucide="clipboard-paste"></i>엑셀에서 붙여넣기</button></div>
    ${pasting ? `<div class="bd-box"><textarea id="birthday-text" rows="5" aria-label="이름과 생일" placeholder="이름과 생일을 복사해 붙여넣어요.&#10;김하늘&#9;2014-03-15&#10;이바다&#9;7월 2일"></textarea><button type="button" class="sb-w-btn sb-w-btn-primary" data-act="put">넣기</button></div>` : ""}
    <p class="bd-note" role="status">${esc(note) || "숫자 네 자리로 적어요. 3월 15일이면 0315. 태어난 해는 저장하지 않아요."}</p>
    <ul class="bd-grid">${roster().map((k) => `<li><label for="bd-${k.n}"><i>${k.n}</i>${esc(k.name)}</label><input id="bd-${k.n}" data-n="${k.n}" data-numpad maxlength="4" inputmode="numeric" autocomplete="off" value="${shown(map.get(k.n))}" placeholder="월일"></li>`).join("")}</ul>`;
  icons(); if (f) m.querySelector<HTMLElement>(`[data-act="${f}"]`)?.focus();
}
export function openBirthday() { const m = $("modal-birthday"); if (!m) return; note = ""; pasting = false; m.classList.remove("closing"); m.classList.add("active"); renderEditor(); }
/** 한 칸을 저장. 못 읽으면 false */
function put(t: HTMLInputElement): boolean {
  const n = Number(t.dataset.n), v = t.value.trim(), map = days(), d = monthDay(v), bad = !!v && !d; t.toggleAttribute("aria-invalid", bad); if (bad) return false;
  if ((map.get(n) ?? "") !== d) { const first = !map.size; if (d) map.set(n, d); else map.delete(n); keep(map); if (first && d) showWidget("birthday"); const c = $("birthday-main")?.querySelector(".bd-count"); if (c) c.textContent = count(); } return true;
}
function next(t: HTMLInputElement) { const a = [...document.querySelectorAll<HTMLInputElement>("#birthday-main .bd-grid input")], x = a[a.indexOf(t) + 1]; if (x) { x.focus(); x.click(); x.scrollIntoView({ block: "nearest" }); } else t.blur(); }

export function initBirthday() {
  st = load(); const m = $("modal-birthday"); if (!m) return;
  // 명렬표에서 없어진 학생의 생일은 앱을 다시 켤 때 지움 (명렬표를 비웠다가 다시 붙여넣는 동안에는 남아 있게)
  const now = days(); if (roster().length && now.size < st.list.length) keep(now);
  party = new Stage("birthday-party", "생일 축하", { draw: drawParty, still: () => false, open: partyUI, close: hush, esc: () => party.close(), act: (b) => { const d = b.dataset.do; if (d === "close") party.close(); else if (d === "sing") sing(); else if (d === "blow") { const on = blown < 0; blown = on ? since : -1; if (on) play([[1047, 0, 0.1], [1319, 0.1, 0.1], [1568, 0.2, 0.3]]); b.innerHTML = on ? `<i data-lucide="flame"></i>촛불 켜기` : `<i data-lucide="wind"></i>촛불 끄기`; icons(); } } });
  $("sb-birthday-widget")?.addEventListener("click", (e) => { const d = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset; if (d?.party) openParty([Number(d.party)]); else if (d?.act === "open") openBirthday(); });
  m.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset.act; if (a === "on") { st.on = !st.on; save(); renderEditor(); } else if (a === "paste") { pasting = !pasting; note = ""; renderEditor(); if (pasting) $("birthday-text")?.focus(); }
    else if (a === "put") { const v = ($("birthday-text") as HTMLTextAreaElement).value; if (v.trim()) paste(v); } else if (a === "party") { (window as any).closeModal?.("modal-birthday"); openParty(); }
  });
  // 누르면 숫자로, 벗어나면 '3월 15일' 로
  m.addEventListener("focusin", (e) => { const t = e.target as HTMLInputElement; if (t.dataset.n && !t.hasAttribute("aria-invalid")) { t.value = days().get(Number(t.dataset.n)) ?? ""; t.select(); } });
  m.addEventListener("focusout", (e) => { const t = e.target as HTMLInputElement; if (!t.dataset.n) return; const ok = put(t), p = m.querySelector<HTMLElement>(".bd-note")!; if (ok) t.value = shown(days().get(Number(t.dataset.n))); else p.textContent = `${t.dataset.n}번: 몇 월 며칠인지 숫자 네 자리로 적어 주세요. 3월 15일이면 0315`; });
  m.addEventListener("input", (e) => { const t = e.target as HTMLInputElement; if (!t.dataset.n) return; t.removeAttribute("aria-invalid"); if (/^\d{4}$/.test(t.value) && monthDay(t.value)) window.setTimeout(() => { if (document.activeElement === t) next(t); }, 0); });
  m.addEventListener("keydown", (e) => { const t = e.target as HTMLInputElement; if (e.key === "Enter" && t.dataset?.n && !e.isComposing) { e.preventDefault(); if (!t.value.trim() || monthDay(t.value)) next(t); else t.blur(); } });
  document.addEventListener("sb:roster", () => { renderBirthday(); document.dispatchEvent(new CustomEvent("sb:birthday")); if (!m.contains(document.activeElement)) renderEditor(); });
  let today = iso(new Date()); window.setInterval(() => { const d = iso(new Date()); if (d !== today) { today = d; renderBirthday(); } }, 30000); renderBirthday();
}
declare global { interface Window { birthday: { open: typeof openBirthday; party: typeof openParty } } }
window.birthday = { open: openBirthday, party: openParty };
