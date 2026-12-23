// ============================================================
// 제출물 확인 (3.10.0) — 떠 있는 창 #floating-handin 과 '제출물' 위젯
//  - '수학 숙제', '가정통신문' 처럼 이름을 정해 두고, 낸 학생이 칠판에서 자기 번호를 누름. 잘못 누르면 한 번 더 눌러 취소
//  - '안 낸 학생만' 보기 · 복사, 결석처럼 낼 필요가 없는 학생은 '결석·제외' 로 빼 둠
//  - '점수 주기' 는 낸 학생에게 한꺼번에 개인 점수를 줌 (score.ts). 이미 준 학생은 건너뛰고, 점수판에서 되돌리면 여기서도 안 준 것으로
//  - 다 걷으면 '다 걷었어요' → 지난 제출물. 지난 것은 엑셀에 붙여 넣는 표로 복사
//  - 저장: "sb.handin" { list:[{ id, name, day, done:[번호], off:[번호], gave:{번호:점수를 준 때}, end, kids:[다 걷을 때 있던 번호] }], cur, less }
// ============================================================
import { copyText } from "./copy";
import { iso, showWidget, uid } from "./duty";
import { play } from "./game-stage";
import { esc, icons, nameOf, roster, wide, type Student } from "./groups";
import { addPerson, type ScoreChange } from "./score";
import { points } from "./score-log";
import { storage } from "./storage";

const $ = (id: string) => document.getElementById(id);
const KEY = "sb.handin", ICON = "book-open-check", KEEP = 100, QUICK = ["숙제", "가정통신문", "일기장", "독서록", "준비물", "회신서"];
export interface Item { id: string; name: string; day: string; done: number[]; off: number[]; gave: Record<string, number>; end: boolean; kids?: number[] }
interface State { list: Item[]; cur: string; less: boolean }

const nums = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((n) => n > 0))] : []);
function load(): State {
  let s: Partial<State> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const list = (Array.isArray(s.list) ? s.list : []).filter((x) => x && typeof x.name === "string" && x.id).map((x) => ({ id: String(x.id), name: x.name, day: String(x.day || ""), done: nums(x.done), off: nums(x.off), gave: x.gave && typeof x.gave === "object" ? x.gave : {}, end: x.end === true, ...(Array.isArray(x.kids) ? { kids: nums(x.kids) } : {}) }));
  return { list, cur: String(s.cur ?? ""), less: s.less === true };
}
let st: State, mode: "tap" | "off" | "new" | "old" | "give" | "del" | "name" = "tap", last: { n: number; id: string } | null = null, giving = "", note = "", sweep = 0, drawn = "";
/** 방금 누른 번호와 때. 톡톡 두 번 누르면 냈다가 바로 취소되므로 잠깐은 같은 번호를 받지 않음 (3.11.0) */
const just = new Map<string, number>();
/** '안 낸 학생만' 에서 방금 낸 칸. 바로 빼면 다른 칸이 밀려 옆 번호를 누르게 되므로 잠깐 두었다가 치움 */
const stay = new Set<number>();
function save() {
  const old = st.list.filter((x) => x.end); if (old.length > KEEP) { const drop = new Set(old.slice(0, old.length - KEEP)); st.list = st.list.filter((x) => !drop.has(x)); }
  storage.setItem(KEY, JSON.stringify(st)); renderHandin();
}
const open = () => st.list.filter((x) => !x.end), shown = () => { const w = $("floating-handin"); return !!w && !w.classList.contains("hidden"); };
const day = (s: string) => { const [, m, d] = s.split("-").map(Number); return m ? `${m}월 ${d}일` : ""; };
const reason = (x: Item) => `${x.name} 제출`;
/** 명렬표에 있는 학생 기준으로 셈 (전학 간 번호는 세지 않음) */
function count(x: Item) {
  const off = new Set(x.off), done = new Set(x.done), kids = roster().filter((k) => !off.has(k.n) && (!x.kids || x.kids.includes(k.n))); // 다 걷은 뒤에 전학 온 학생은 빼고
  return { all: kids.length, done: kids.filter((k) => done.has(k.n)), left: kids.filter((k) => !done.has(k.n)) };
}
/** 같은 이름으로 걷는 것이 또 있는지 (어제 숙제와 오늘 숙제) → 날짜를 함께 보여 줌 */
const twin = (x: Item) => open().some((y) => y !== x && y.name === x.name);
/** 오늘 걷는 것 (아침 활동 화면에서 씀) */
export const openItems = () => (st ? open().map((x) => { const c = count(x); return { id: x.id, name: twin(x) ? `${x.name} (${day(x.day)})` : x.name, done: c.done.length, all: c.all }; }) : []);
/** 한 학생이 낸 것·안 낸 것·지금 걷는 중이라 아직 안 낸 것 (학생별 모아 보기에서 씀, 3.12.0). 제외했거나 그때 없던 학생은 빼고 */
export function handinOf(n: number, from: string) {
  const l = (st ? st.list : []).filter((x) => x.day >= from && !x.off.includes(n) && (!x.kids || x.kids.includes(n))), done = l.filter((x) => x.done.includes(n)), rest = l.filter((x) => !x.done.includes(n)); return { done, left: rest.filter((x) => x.end), wait: rest.filter((x) => !x.end) };
}

// ---------------------------------------------------------------- 그리기
const seg = (x: Item) => { const c = count(x), full = c.all > 0 && !c.left.length; return `<b>${esc(x.name)}${twin(x) ? `<small class="hi-day">${day(x.day)}</small>` : ""}</b><span class="sb-num">${full ? `<i data-lucide="check" aria-label="모두 냄"></i>` : ""}${c.done.length}<small>/${c.all}</small></span>`; };
/** 첫 화면 위젯. 누가 안 냈는지는 보이지 않게 수만 */
export function renderHandin() {
  const body = $("sb-handin-body"); if (!body || !st) return; const list = open();
  body.innerHTML = list.length ? `<ul class="hi-w">${list.slice(-5).reverse().map((x) => { const c = count(x); return `<li><button type="button" data-item="${x.id}" aria-label="${esc(x.name)} ${c.all}명 중 ${c.done.length}명 냄. 열기">${seg(x)}<i class="hi-bar" aria-hidden="true"><i style="width:${c.all ? (c.done.length / c.all) * 100 : 0}%"></i></i></button></li>`; }).join("")}</ul>`
    : `<p class="sb-w-empty">걷을 것을 정하면 누가 냈는지 바로 보여요.</p><button type="button" class="sb-w-cta" data-item="">걷을 것 정하기</button>`;
  icons();
}
/** 번호 칸. 여럿이 함께 눌러도 누르던 칸이 사라지지 않게, 있는 칸은 표시만 고침 */
function tiles(box: HTMLElement, x: Item, show: Student[], empty: string) {
  const pick = mode === "off", key = `${x.id}/${pick}/${show.map((k) => `${k.n}${k.name}`).join()}`; box.className = `hi-grid${pick ? " is-off" : ""}`;
  if (box.dataset.key !== key) { box.dataset.key = key; box.scrollTop = 0; box.innerHTML = show.map((k) => `<button type="button" class="hi-kid" data-n="${k.n}"><b class="sb-num">${k.n}</b>${k.name ? `<span style="--len:${wide(k.name)}">${esc(k.name)}</span>` : ""}<i data-lucide="check"></i><small>제외</small></button>`).join("") || empty; }
  show.forEach((k, i) => {
    const b = box.children[i] as HTMLButtonElement, s = x.off.includes(k.n) ? "off" : x.done.includes(k.n) ? "done" : ""; b.disabled = s === "off" && !pick; b.setAttribute("aria-pressed", String(pick ? s === "off" : s === "done")); if (b.dataset.s === s) return;
    b.className = `hi-kid${s ? ` is-${s}` : ""}${b.dataset.s === undefined ? "" : " is-now"}`; b.dataset.s = s; b.setAttribute("aria-label", `${k.n}번${k.name ? ` ${k.name}` : ""}, ${s === "off" ? "제외" : s === "done" ? "냈어요" : "안 냈어요"}`);
  });
}
function render() {
  const el = $("floating-handin"), box = $("handin-body"); if (!el || !box || !shown()) return;
  const f = document.activeElement as HTMLElement | null, was = f && el.contains(f) ? ["n", "act", "item", "give"].map((k) => (f.dataset[k] !== undefined ? `[data-${k}="${CSS.escape(f.dataset[k]!)}"]` : "")).find(Boolean) : undefined;
  const typed = ($("handin-name") ?? $("handin-pt")) as HTMLInputElement | null, keep = typed && el.contains(typed) ? { v: typed.value, on: typed === f, a: typed.selectionStart, b: typed.selectionEnd, of: drawn } : null;
  const list = open(); if (!list.some((x) => x.id === st.cur)) st.cur = list[list.length - 1]?.id ?? "";
  const x = list.find((y) => y.id === st.cur); if (!x && mode !== "old") mode = "new"; const past = st.list.filter((y) => y.end);
  $("handin-old")!.setAttribute("aria-pressed", String(mode === "old")); $("handin-old")!.hidden = !past.length; if (mode === "old" && !past.length) mode = x ? "tap" : "new";
  $("handin-tabs")!.innerHTML = mode === "old" ? "" : `${list.map((y) => `<button type="button" class="hi-tab" data-item="${y.id}" aria-pressed="${y.id === st.cur && mode !== "new"}">${seg(y)}</button>`).join("")}<button type="button" class="hi-tab is-new" data-act="new" aria-pressed="${mode === "new"}"><i data-lucide="plus"></i>${list.length ? "새로 걷기" : "걷을 것 정하기"}</button>`;
  const foot = $("handin-foot")!; if (mode === "new" || mode === "old") { box.dataset.key = ""; box.scrollTop = 0; }
  if (mode === "new") {
    const seen = [...new Set([...st.list].reverse().map((y) => y.name))].slice(0, 6), quick = [...seen, ...QUICK.filter((q) => !seen.includes(q))].slice(0, 10);
    box.className = "hi-new"; box.innerHTML = `<h4>무엇을 걷을까요?</h4><div class="hi-quick">${quick.map((q) => `<button type="button" class="cr-pick" data-make="${esc(q)}">${esc(q)}</button>`).join("")}</div><form class="hi-form" data-form="new"><input id="handin-name" maxlength="20" placeholder="직접 적기 (예: 수학 익힘 32쪽)" aria-label="걷을 것 이름" autocomplete="off"><button type="submit" class="sb-w-btn sb-w-btn-primary">만들기</button></form>`;
    foot.innerHTML = `<span class="hi-say" role="status">${esc(note)}</span>${list.length ? `<button type="button" class="sb-w-btn" data-act="tap">그만두기</button>` : ""}`;
  } else if (mode === "old") {
    box.className = "hi-old"; box.innerHTML = `<ul>${[...past].reverse().map((y) => { const c = count(y); return `<li><span><b>${esc(y.name)}</b><small>${day(y.day)}</small></span><em>${c.all}명 중 ${c.done.length}명</em><button type="button" class="sb-w-btn" data-again="${y.id}">다시 열기</button><button type="button" class="duty-del" data-drop="${y.id}" aria-label="${esc(y.name)} 지우기"><i data-lucide="trash-2"></i></button></li>`; }).join("")}</ul>`;
    foot.innerHTML = `<span class="hi-say" role="status">${esc(note)}</span><button type="button" class="sb-w-btn" data-act="table"><i data-lucide="clipboard-copy"></i>엑셀용으로 복사</button><button type="button" class="sb-w-btn" data-act="tap">돌아가기</button>`;
  } else {
    const c = count(x!), kids = roster(), show = mode === "off" || !st.less ? kids : kids.filter((k) => stay.has(k.n) || c.left.some((l) => l.n === k.n)), full = c.all > 0 && !c.left.length;
    tiles(box, x!, show, `<p class="hi-all"><i data-lucide="party-popper"></i><b>모두 냈어요!</b>${esc(x!.name)}, ${c.all}명 모두 확인했어요.</p>`);
    const fresh = c.done.filter((k) => !x!.gave[k.n]).length, sw = (act: string, on: boolean, t: string) => `<button type="button" class="score-sw" data-act="${act}" role="switch" aria-checked="${on}"><i aria-hidden="true"></i>${t}</button>`;
    foot.innerHTML = mode === "off" ? `<span class="hi-say" role="status">결석했거나 낼 필요가 없는 학생을 눌러요</span><button type="button" class="sb-w-btn sb-w-btn-primary" data-act="tap">다 골랐어요</button>`
      : mode === "give" ? `<span class="hi-say">낸 학생 ${fresh}명에게 몇 점씩 줄까요?</span>${[1, 2, 3, 5, 10].map((v) => `<button type="button" class="sb-w-btn hi-pt" data-give="${v}">+${v}</button>`).join("")}<form class="hi-own" data-form="give"><label><input id="handin-pt" inputmode="none" data-numpad maxlength="3" autocomplete="off" placeholder="직접" aria-label="줄 점수를 직접 적기">점</label><button type="submit" class="sb-w-btn">주기</button></form><button type="button" class="sb-w-btn" data-act="tap">그만두기</button>`
      : mode === "del" ? `<span class="hi-say">'${esc(x!.name)}' 확인 내용을 지울까요?</span><button type="button" class="sb-w-btn is-danger" data-act="drop">지우기</button><button type="button" class="sb-w-btn" data-act="tap">그만두기</button>`
      : mode === "name" ? `<form class="hi-form" data-form="name"><input id="handin-name" maxlength="20" value="${esc(x!.name)}" aria-label="새 이름" autocomplete="off"><button type="submit" class="sb-w-btn sb-w-btn-primary">바꾸기</button></form><button type="button" class="sb-w-btn hi-end" data-act="ask-del">지우기</button><button type="button" class="sb-w-btn" data-act="tap">그만두기</button>`
      : `${sw("less", st.less, "안 낸 학생만")}<span class="hi-say" role="status">${esc(note)}</span>${last && last.id === x!.id ? `<button type="button" class="sb-w-btn" data-act="undo">되돌리기</button>` : ""}
        <span class="hi-acts"><button type="button" class="sb-w-btn hi-ico" data-act="name" title="이름 바꾸기 · 지우기" aria-label="이름 바꾸기, 지우기"><i data-lucide="pencil"></i></button><button type="button" class="sb-w-btn" data-act="off">결석·제외</button><button type="button" class="sb-w-btn" data-act="copy"${c.left.length ? "" : " disabled"}><i data-lucide="clipboard-copy"></i>안 낸 학생 복사</button><button type="button" class="sb-w-btn" data-act="give"${fresh ? "" : " disabled"}><i data-lucide="star"></i>${c.done.length && !fresh ? "점수 줌" : "점수 주기"}</button><button type="button" class="sb-w-btn${full ? " sb-w-btn-primary" : ""}" data-act="end" data-of="${x!.id}"><i data-lucide="check-check"></i>다 걷었어요</button></span>`;
  }
  // 적는 중에 다시 그려도 적던 글과 커서는 그대로
  drawn = `${mode}/${mode === "name" ? st.cur : ""}`; const now = ($("handin-name") ?? $("handin-pt")) as HTMLInputElement | null; if (keep && now && keep.of === drawn && now !== typed) { now.value = keep.v; if (keep.on) { now.focus({ preventScroll: true }); now.setSelectionRange(keep.a, keep.b); } }
  icons(); if (was) (el.querySelector<HTMLElement>(was) ?? (mode === "tap" ? box.querySelector<HTMLElement>("[data-n]") : null))?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- 하는 일
function make(name: string) {
  const n = name.trim().slice(0, 20); if (!n) { $("handin-name")?.focus(); return; }
  const same = open().find((x) => x.name === n && x.day === iso(new Date())); if (same) { st.cur = same.id; mode = "tap"; note = "이미 걷고 있어요"; save(); render(); return; }
  const x: Item = { id: uid(), name: n, day: iso(new Date()), done: [], off: [], gave: {}, end: false }, first = !st.list.length; st.list.push(x); st.cur = x.id; st.less = false; mode = "tap"; last = null; note = "낸 학생은 자기 번호를 눌러요"; save(); if (first) showWidget("handin"); render();
}
function tap(x: Item, n: number) {
  if (mode === "off") { if (x.off.includes(n)) x.off = x.off.filter((v) => v !== n); else { x.off.push(n); x.done = x.done.filter((v) => v !== n); } last = null; return; }
  const k = roster().find((s) => s.n === n), who = k?.name ? `${n}번 ${k.name}` : `${n}번`, on = !x.done.includes(n);
  if (st.less) { stay.add(n); window.clearTimeout(sweep); sweep = window.setTimeout(() => { stay.clear(); render(); }, 1800); }
  if (on) x.done.push(n); else x.done = x.done.filter((v) => v !== n); last = { n, id: x.id }; note = on ? `${who} 냈어요` : `${who} 취소했어요`;
  if (on) { const full = !count(x).left.length; play(full ? [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.32]] : [[880, 0, 0.09], [1175, 0.07, 0.12]]); if (full) note = "모두 냈어요!"; }
}
const tabs = (rows: string[][]) => rows.map((r) => r.map((c) => c.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
/** 지난 제출물까지 학생마다 한 줄: 낸 것 O, 안 낸 것 X, 제외 - */
const table = () => { const L = st.list, kids = roster(); return tabs([["번호", "이름", ...L.map((x) => `${x.name} (${day(x.day)})`), "안 낸 횟수"], ...kids.map((k) => { const c = L.map((x) => (x.off.includes(k.n) || (x.kids && !x.kids.includes(k.n)) ? "-" : x.done.includes(k.n) ? "O" : "X")); return [String(k.n), k.name, ...c, String(c.filter((v) => v === "X").length)]; })]); };

/** 낸 학생 가운데 아직 받지 않은 학생에게 v점씩 */
function pay(x: Item, v: number) { const to = count(x).done.filter((k) => !x.gave[k.n]); giving = x.id; addPerson(Object.fromEntries(to.map((k) => [k.n, v])), reason(x), ICON); giving = ""; mode = "tap"; last = null; note = `${to.length}명에게 ${v}점씩 주었어요`; }
function click(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return; const d = b.dataset, x = open().find((y) => y.id === st.cur), keep = note; if (d.n && (e as MouseEvent).detail) return; note = ""; if (!d.n) { stay.clear(); window.clearTimeout(sweep); } // 번호 칸은 손을 뗄 때 (아래 press)
  if (d.item !== undefined) { st.cur = d.item; mode = "tap"; last = null; }
  else if (d.make) { make(d.make); return; }
  else if (d.n && x) tap(x, Number(d.n));
  else if (d.give && x) pay(x, Number(d.give));
  else if (d.again) { const y = st.list.find((z) => z.id === d.again); if (y) { y.end = false; st.cur = y.id; mode = "tap"; } }
  else if (d.drop) { if (b.classList.contains("is-sure")) st.list = st.list.filter((y) => y.id !== d.drop); else { b.classList.add("is-sure"); b.textContent = "정말 지우기"; return; } }
  else switch (d.act) {
    case "tap": case "new": case "off": case "give": case "name": mode = d.act; break;
    case "ask-del": mode = "del"; break;
    case "less": st.less = !st.less; break;
    case "undo": if (x && last) { const n = last.n; x.done = x.done.includes(n) ? x.done.filter((v) => v !== n) : [...x.done, n]; last = null; note = "되돌렸어요"; } break;
    case "copy": if (x) { const { left } = count(x); void copyText(`${x.name} 안 낸 학생: ${left.map((k) => nameOf(k, k.n)).join(", ")}`).then((ok) => { note = ok ? "복사했어요" : "복사하지 못했어요"; render(); }); } return;
    case "table": void copyText(table()).then((ok) => { note = ok ? "복사했어요. 엑셀에 붙여 넣어요" : "복사하지 못했어요"; render(); }); return;
    case "end": if (x) { x.end = true; x.kids ??= roster().map((k) => k.n); last = null; st.cur = ""; note = "지난 제출물로 옮겼어요"; } break;
    case "drop": st.list = st.list.filter((y) => y !== x); st.cur = ""; mode = "tap"; last = null; break;
    default: note = keep; if (b.id !== "handin-old") return; mode = mode === "old" ? "tap" : "old"; note = "";
  }
  save(); render(); if (mode === "new" || mode === "name") $("handin-name")?.focus();
}

/** 번호 칸은 손가락마다 따로 받음: 둘이 함께 누르면 click 은 오지 않음 */
function press(box: HTMLElement) {
  const down = new Map<number, { n: number; x: number; y: number }>();
  box.addEventListener("pointerdown", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>(".hi-kid"); if (b && e.button === 0) down.set(e.pointerId, { n: Number(b.dataset.n), x: e.clientX, y: e.clientY }); });
  box.addEventListener("pointercancel", (e) => down.delete(e.pointerId));
  window.addEventListener("pointerup", (e) => {
    const d = down.get(e.pointerId), x = open().find((y) => y.id === st.cur); down.delete(e.pointerId); if (!d || !x || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 32 || (mode !== "off" && x.off.includes(d.n))) return;
    const id = `${x.id}/${mode}/${d.n}`, at = performance.now(); if (at - (just.get(id) ?? -1e9) < 600) return; just.set(id, at);
    note = ""; tap(x, d.n); save(); render();
  });
}
export function toggleHandin(force?: boolean, id?: string) {
  const el = $("floating-handin"); if (!el) return; const on = force ?? el.classList.contains("hidden");
  if (id !== undefined || !shown()) { mode = "tap"; last = null; note = ""; if (id) st.cur = id; }
  el.classList.toggle("hidden", !on); el.classList.toggle("flex", on); if (on) { render(); window.raiseFloating?.("floating-handin"); }
}
/** 휴대폰 리모컨(3.16.0): 창이 열려 있을 때만. 지금 걷는 것이 몇 번째인지와 낸 번호·빼 둔 번호 (이름은 보내지 않음) */
export function handNow(): { at: number; of: number; done: number[]; off: number[] } | null {
  if (!st || !shown()) return null; const l = open(), at = l.findIndex((x) => x.id === st.cur), x = l[at]; return x ? { at: at + 1, of: l.length, done: x.done, off: x.off } : { at: 0, of: 0, done: [], off: [] };
}
/** 번호 하나를 냈음/취소. 빼 둔 번호면 하지 않음 */
export function handTap(n: number): boolean { const x = shown() ? open().find((y) => y.id === st.cur) : undefined; if (!x || x.off.includes(n) || !roster().some((k) => k.n === n)) return false; mode = "tap"; tap(x, n); save(); render(); return true; }
export function handTurn(by: number): boolean { const l = open(), at = l.findIndex((x) => x.id === st.cur); if (!shown() || l.length < 2) return false; st.cur = l[(at + by + l.length) % l.length].id; mode = "tap"; last = null; note = ""; save(); render(); return true; }
export function initHandin() {
  const el = $("floating-handin"); if (!el) return; st = load(); el.addEventListener("click", click); press($("handin-body")!);
  el.addEventListener("submit", (e) => { e.preventDefault(); const x = open().find((y) => y.id === st.cur), pt = $("handin-pt") as HTMLInputElement | null; if ((e.target as HTMLElement).dataset.form === "give") { if (!Number(pt!.value) || !x) { pt!.focus(); return; } pay(x, points(pt!.value)); save(); render(); return; }
    const v = ($("handin-name") as HTMLInputElement).value.trim(); if ((e.target as HTMLElement).dataset.form === "new") make(v); else if (v && x) { x.name = v.slice(0, 20); mode = "tap"; save(); render(); } });
  el.addEventListener("input", (e) => { const f = e.target as HTMLInputElement; if (f.id === "handin-pt") { const v = f.value.replace(/\D/g, "").replace(/^0+/, ""); if (f.value !== v) f.value = v; } });
  el.addEventListener("keydown", (e) => { if (e.key === "Escape" && mode !== "tap" && open().length) { e.preventDefault(); e.stopPropagation(); mode = "tap"; render(); } });
  $("sb-handin-widget")?.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-item]"); if (b) toggleHandin(true, b.dataset.item); });
  document.addEventListener("sb:roster", () => { renderHandin(); render(); });
  const from = new Map<string, string>(); // 뺀 점수가 어느 제출물의 것이었는지 (되돌릴 때 이름이 같은 다른 제출물에 붙지 않게, 3.16.0)
  document.addEventListener("sb:score", (ev) => {
    let hit = false; for (const { sign, e } of (ev as CustomEvent<ScoreChange[]>).detail) { if (e.i !== ICON || e.k !== "p") continue; for (const id of e.ids) {
      const key = `${e.t}/${id}`, own = sign > 0 ? st.list.find((y) => y.id === from.get(key) && !y.gave[id]) : undefined;
      const x = own ?? [...st.list].reverse().find((y) => (sign < 0 ? y.gave[id] === e.t : giving ? y.id === giving : reason(y) === e.r && !y.gave[id] && y.done.includes(Number(id)))); if (!x) continue; hit = true; if (sign > 0) x.gave[id] = e.t; else { from.set(key, x.id); delete x.gave[id]; } } }
    if (hit) { save(); if (!giving) render(); }
  });
  renderHandin();
}
declare global { interface Window { handin: { toggle: typeof toggleHandin } } }
window.handin = { toggle: toggleHandin };
