// ============================================================
// 작품 사진 (3.17.0) — 학생 작품을 화면 가득 띄우는 게시판. 화면 전체 창 #works
//  - 사진은 선생님 휴대폰(리모컨의 '보내기', remote.ts)이나 이 컴퓨터의 파일에서 옴
//  - 한 장씩(누르면 커지고 끌면 움직임, 두 손가락으로도) · 나란히(번호표를 붙여 비교)
//  - 저장하지 않음: 메모리에만 두고 앱을 끄거나 반을 바꾸면 사라짐. 남기려면 '판서에 넣기'
//  - 발표·퀴즈 같은 큰 화면 위에 뜨고, 닫으면 하던 화면으로 돌아감
// ============================================================
import { hush, held, peel } from "./game-stage";
import { esc, icons } from "./groups";
import { letGo } from "./quiet";
import { openPhoto } from "./board-editor";

const W = window as any, MAX = 12, LONG = 1800, ZOOM = 2.4;
interface Pic { id: number; url: string; blob: Blob; w: number; h: number; turn: number }
let el: HTMLElement, wall: HTMLElement, bar: HTMLElement, file: HTMLInputElement, pics: Pic[] = [], cur = 0, many = false, open = false, busy = false, nth = 0, from: HTMLElement | null = null, told = 0, sure = 0;
/** 한 장 볼 때 키운 만큼과 옮긴 만큼 */
let view = { z: 1, x: 0, y: 0 };

const pic = () => pics[cur];
const frame = () => wall.querySelector<HTMLElement>(".wk-one");
const notice = () => W.getBoardMode?.() === "notice", into = () => (notice() ? "알림장에 넣기" : "판서에 넣기");
/** 나란히: 몇 칸씩 */
const cols = (n: number) => (n <= 3 ? n : n === 4 ? 2 : n <= 9 ? 3 : 4);
const button = (act: string, icon: string, text: string, cls = "", off = false) => `<button type="button" class="wk-btn ${cls}" data-do="${act}"${off ? " disabled" : ""}><i data-lucide="${icon}"></i><b>${text}</b></button>`;

function draw() {
  const n = pics.length, p = pic(), had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.do : ""; el.dataset.view = !n ? "none" : many ? "many" : "one";
  wall.innerHTML = !n ? `<div class="wk-none"><h2>아직 띄운 작품이 없어요</h2><p>휴대폰 리모컨의 ‘보내기’로 학생 작품을 찍으면 여기에 크게 나와요.</p><p>사진은 이 컴퓨터에 저장하지 않아서, 앱을 끄면 사라져요.</p><div>${button("phone", "smartphone", "휴대폰 연결하기", "is-main")}${button("pc", "folder-open", "컴퓨터 사진 열기")}</div></div>`
    : many ? `<ol class="wk-many" style="--c:${cols(n)};--r:${Math.ceil(n / cols(n))}">${pics.map((x, i) => `<li><button type="button" data-pic="${i}" aria-label="${i + 1}번 작품 크게 보기"><img src="${x.url}" alt="" draggable="false"></button><span>${i + 1}</span></li>`).join("")}</ol>`
    : `<div class="wk-one"><img src="${p.url}" alt="작품 ${cur + 1}" draggable="false"></div>`;
  bar.innerHTML = `<p role="status"></p>${!n ? "" : many ? button("one", "image", "한 장씩 보기", "is-main") : `${n > 1 ? button("prev", "chevron-left", "앞 사진") + button("next", "chevron-right", "다음 사진", "is-main") + button("many", "layout-grid", "나란히 보기") : ""}${button("turn", "rotate-cw", "돌리기")}${button("board", "image-plus", into(), "", busy)}${button("drop", "trash-2", "이 사진 지우기", "is-drop")}`}${n ? button("pc", "folder-open", "사진 더하기") : ""}<button type="button" class="wk-btn is-close" data-do="close"><i data-lucide="x"></i><b>닫기</b></button>`;
  window.clearTimeout(sure); sure = 0; say(); view = { z: 1, x: 0, y: 0 }; icons(); fit(); if (open && document.activeElement === document.body) ((had && bar.querySelector<HTMLElement>(`[data-do="${had}"]`)) || el).focus({ preventScroll: true });
}
/** 아래 줄의 글. text 를 주면 잠깐 */
function say(text = "") {
  const p = bar.querySelector("p"); if (!p) return; window.clearTimeout(told); const base = !pics.length ? "작품 사진" : many ? `작품 ${pics.length}장` : `${cur + 1} / ${pics.length}`; p.textContent = text || base; p.classList.toggle("is-told", !!text); if (text) told = window.setTimeout(() => say(), 2600);
}
/** 돌린 모습까지 생각해 자리에 꼭 맞게 */
function fit() {
  if (!open || !pics.length) return;
  const one = (img: HTMLImageElement, x: Pic, w: number, h: number) => { const side = x.turn % 2 === 1, s = Math.min(w / (side ? x.h : x.w), h / (side ? x.w : x.h)); img.style.width = `${x.w * s}px`; img.style.height = `${x.h * s}px`; img.style.rotate = `${x.turn * 90}deg`; img.style.translate = "-50% -50%"; };
  if (!many) { const f = frame()!, b = f.getBoundingClientRect(); one(f.querySelector("img")!, pic(), b.width, b.height); place(); return; }
  wall.querySelectorAll<HTMLElement>("[data-pic]").forEach((b, i) => { const r = b.getBoundingClientRect(); one(b.querySelector("img")!, pics[i], r.width, r.height); });
}
/** 키운 사진이 화면 밖으로 달아나지 않게 */
function place() {
  const f = frame(); if (!f) return; const b = f.getBoundingClientRect(), i = f.querySelector("img")!, side = pic().turn % 2 === 1, w = (side ? i.offsetHeight : i.offsetWidth) * view.z, h = (side ? i.offsetWidth : i.offsetHeight) * view.z, mx = Math.max(0, (w - b.width) / 2), my = Math.max(0, (h - b.height) / 2);
  view.x = Math.min(mx, Math.max(-mx, view.x)); view.y = Math.min(my, Math.max(-my, view.y)); i.style.translate = `calc(-50% + ${view.x}px) calc(-50% + ${view.y}px)`; i.style.scale = String(view.z); f.classList.toggle("is-big", view.z > 1.01);
}
/** (x, y) 에 있던 곳이 그 자리에 남게 키우고 줄임 */
function zoom(z: number, x: number, y: number) { const b = frame()!.getBoundingClientRect(), cx = x - b.left - b.width / 2, cy = y - b.top - b.height / 2, to = Math.min(6, Math.max(1, z)), k = to / view.z; view = { z: to, x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k }; place(); }

// ---------------------------------------------------------------- 넣고 빼기
const size = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
/** 사진 한 장을 맨 뒤에 붙이고 보여 줌. side: 여럿을 한꺼번에 보낸 것이면 나란히 */
export async function addWork(blob: Blob, side = false): Promise<boolean> {
  const url = URL.createObjectURL(blob), i = await size(url); if (!i?.naturalWidth) { URL.revokeObjectURL(url); return false; }
  pics.push({ id: ++nth, url, blob, w: i.naturalWidth, h: i.naturalHeight, turn: 0 }); while (pics.length > MAX) URL.revokeObjectURL(pics.shift()!.url);
  cur = pics.length - 1; many = pics.length > 1 && (side || (many && open)); if (open) draw(); else show(); return true;
}
function drop() { const p = pics.splice(cur, 1)[0]; if (!p) return; URL.revokeObjectURL(p.url); cur = Math.max(0, Math.min(cur, pics.length - 1)); if (pics.length < 2) many = false; draw(); }
/** 컴퓨터의 사진. 큰 것은 줄이고, 아이폰 사진은 바꿔서 */
async function read(list: File[]) {
  let bad = 0; const side = list.length > 1; say("사진을 여는 중이에요");
  for (const f of list.slice(0, MAX)) { const i = await openPhoto(f).catch(() => null); if (!i?.naturalWidth) { bad++; continue; } const b = await paint(i, i.naturalWidth, i.naturalHeight, 0); if (!b || !(await addWork(b, side))) bad++; }
  if (!open) return; say(bad ? `${bad}장은 열 수 없었어요` : list.length > MAX ? `${MAX}장까지만 띄워요` : "");
}
/** 돌린 모습대로 새 사진을 만듦 (긴 쪽 LONG 까지) */
function paint(i: CanvasImageSource, w: number, h: number, turn: number): Promise<Blob | null> {
  const s = Math.min(1, LONG / Math.max(w, h)), c = document.createElement("canvas"), W2 = Math.round(w * s), H2 = Math.round(h * s), side = turn % 2 === 1; c.width = side ? H2 : W2; c.height = side ? W2 : H2;
  const q = c.getContext("2d")!; q.fillStyle = "#fff"; q.fillRect(0, 0, c.width, c.height); q.translate(c.width / 2, c.height / 2); q.rotate((turn * Math.PI) / 2); q.drawImage(i, -W2 / 2, -H2 / 2, W2, H2); return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
}
async function toBoard() {
  const p = pic(), there = () => document.querySelectorAll("#notepad-editor img").length; if (!p || busy) return; busy = true; const b0 = () => bar.querySelector<HTMLButtonElement>('[data-do="board"]'); if (b0()) b0()!.disabled = true;
  try { for (let i = 0; !W.isBoardSettled() && i < 20; i++) await new Promise((r) => setTimeout(r, 60)); const i = await size(p.url), b = i && (await paint(i, p.w, p.h, p.turn)); if (!b) return; const n = there(), to = notice(); await W.boardEditor.insertImageFile(new File([b], "작품.jpg", { type: "image/jpeg" })); if (open && there() > n) say(to ? "알림장에 넣었어요" : "판서에 넣었어요"); }
  finally { busy = false; if (b0()) b0()!.disabled = false; if (open) (b0() ?? el).focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- 열고 닫기
export function show() { if (open) return; open = true; from = document.activeElement as HTMLElement; letGo(); el.hidden = false; many = many && pics.length > 1; draw(); el.focus({ preventScroll: true }); }
export function hide() { if (!open) return; open = false; window.clearTimeout(told); window.clearTimeout(sure); sure = 0; el.hidden = true; wall.innerHTML = bar.innerHTML = ""; if (from?.isConnected) from.focus({ preventScroll: true }); from = null; }
const go = (d: number) => { if (pics.length < 2) return; cur = (cur + d + pics.length) % pics.length; draw(); };
function act(b: HTMLElement) {
  if (b.dataset.pic) { cur = Number(b.dataset.pic); many = false; draw(); return; }
  switch (b.dataset.do) {
    case "prev": go(-1); break; case "next": go(1); break; case "many": many = true; draw(); break; case "one": many = false; draw(); break;
    case "turn": { const p = pic(); if (!p) break; p.turn = (p.turn + 1) % 4; view = { z: 1, x: 0, y: 0 }; fit(); break; }
    // 휴대폰으로 찍은 사진은 앨범에도 남지 않을 수 있어 지울 때 한 번 더 물음
    case "board": void toBoard(); break; case "drop": if (sure) drop(); else { b.classList.add("is-sure"); b.querySelector("b")!.textContent = "정말 지우기"; sure = window.setTimeout(() => { sure = 0; b.classList.remove("is-sure"); b.querySelector("b")!.textContent = "이 사진 지우기"; }, 4000); } break; case "pc": file.click(); break; case "phone": hide(); W.remote?.open?.(); break; case "close": hide(); break;
  }
}
/** 끌기 · 두 손가락 · 누르기(크게/원래대로) · 옆으로 밀기 */
function hands() {
  const on = new Map<number, { x: number; y: number }>(); let moved = 0, gap = 0, at = { x: 0, y: 0 }, two = false; const pts = () => [...on.values()], far = () => { const [a, b] = pts(); return Math.hypot(a.x - b.x, a.y - b.y); };
  wall.addEventListener("pointerdown", (e) => { if (!frame() || e.button || on.size > 1) return; on.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { wall.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ } if (on.size === 1) { moved = 0; two = false; at = { x: e.clientX, y: e.clientY }; } else { two = true; gap = far(); } });
  wall.addEventListener("pointermove", (e) => {
    const p = on.get(e.pointerId); if (!p || !frame()) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved = Math.max(moved, Math.hypot(e.clientX - at.x, e.clientY - at.y));
    if (on.size === 2) { const [a, b] = pts(), g = far(); if (gap > 10) zoom((view.z * g) / gap, (a.x + b.x) / 2, (a.y + b.y) / 2); gap = g; view.x += dx / 2; view.y += dy / 2; place(); } else if (view.z > 1.01) { view.x += dx; view.y += dy; place(); }
  });
  const up = (e: PointerEvent, gone: boolean) => {
    if (!on.delete(e.pointerId) || on.size || gone || two || !frame()) return; const dx = e.clientX - at.x, dy = e.clientY - at.y;
    if (moved < 14) { if (view.z > 1.01) { view = { z: 1, x: 0, y: 0 }; place(); } else zoom(ZOOM, e.clientX, e.clientY); } else if (view.z <= 1.01 && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) go(dx < 0 ? 1 : -1);
  };
  wall.addEventListener("pointerup", (e) => up(e, false)); wall.addEventListener("pointercancel", (e) => up(e, true));
  wall.addEventListener("wheel", (e) => { if (!frame()) return; e.preventDefault(); zoom(view.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY); }, { passive: false });
}
export function initWorks() {
  el = document.createElement("div"); el.id = "works"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.tabIndex = -1; el.setAttribute("aria-label", "작품 사진"); el.innerHTML = `<div class="wk-wall"></div><div class="wk-bar"></div><input type="file" accept="image/*,.heic,.heif" multiple hidden>`; document.body.append(el);
  wall = el.querySelector(".wk-wall")!; bar = el.querySelector(".wk-bar")!; file = el.querySelector("input")!; hands();
  el.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (b && !(b as HTMLButtonElement).disabled) act(b); });
  file.addEventListener("change", () => { const l = [...(file.files ?? [])]; file.value = ""; if (l.length) void read(l); });
  el.addEventListener("contextmenu", (e) => e.preventDefault()); // 길게 눌러도 메뉴가 뜨지 않게
  document.addEventListener("sb:mode", () => { const b = bar.querySelector('[data-do="board"] b'); if (b) b.textContent = into(); });
  new ResizeObserver(() => fit()).observe(wall);
  // 아래에 깔린 놀이·판서보다 먼저 받음
  window.addEventListener("keydown", (e) => {
    if (!open || document.getElementById("modal-ask")?.classList.contains("active")) return; if (held()) { hush(e, el); return; } if (peel(e) || (!el.contains(e.target as Node) && (e.target as HTMLElement).closest?.(".is-remote"))) return; const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === "Escape") { stop(); if (view.z > 1.01) { view = { z: 1, x: 0, y: 0 }; place(); } else hide(); } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { stop(); if (!many) go(e.key === "ArrowRight" ? 1 : -1); }
    else if (e.key === "Tab") { stop(); const f = [...el.querySelectorAll<HTMLElement>("button:not([disabled])")], i = f.indexOf(document.activeElement as HTMLElement); f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
    else if (e.key !== "Enter" && e.key !== " ") { if (/^F\d/.test(e.key)) return; if (!e.ctrlKey && !e.altKey && !e.metaKey) stop(); else e.stopImmediatePropagation(); } else if (!el.contains(e.target as Node)) stop();
  }, true);
}
declare global { interface Window { works: { open: () => void; close: () => void; add: typeof addWork; peek: () => unknown } } }
window.works = { open: show, close: hide, add: addWork, peek: () => ({ open, n: pics.length, cur, many, view, turn: pic()?.turn ?? 0, text: esc(bar?.querySelector("p")?.textContent ?? "") }) };
/** 휴대폰에 알릴 것: 몇 번째 / 모두 */
export const worksNow = () => ({ at: many || !pics.length ? 0 : cur + 1, of: pics.length });
