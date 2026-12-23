// ============================================================
// 캐릭터 키우기 화면 (3.22.0) — 화면 전체 창 #grow. 왼쪽은 우리 반 모두, 오른쪽은 고른 학생의 옷장. 모으고 얻는 것은 grow.ts, 그림은 wear-art.ts
//  - 칠판 앞에서 학생이 직접 자기 캐릭터를 고르고 꾸미개를 입고 벗음. 고른 캐릭터는 달리기와 같은 곳(sb.race 의 c)에
//  - 새로 얻으면 칠판 아래쪽에 잠깐 알림 #grow-note (소리와 안내 멘트는 없음)
// ============================================================
import { everyone, type Kid, setChar } from "./game-room";
import { calm, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { countOwned, type Gain, gathered, initGrow as start, owned, per, putOn, setPer, setTell, startOver, tells, toNext, wearOf } from "./grow";
import { bare, CHARS, charURL, lookOf } from "./race-art";
import { wearIn, WEARS } from "./wear";
import { wearURL } from "./wear-art";

const PERS = [5, 10, 20, 30, 50];
let g: Stage, sel = 0, sure = false, glad = 0;
const eul = (t: string) => ((t.charCodeAt(t.length - 1) - 0xac00) % 28 ? "을" : "를");

// ---------------------------------------------------------------- 그리기
const bar = (n: number) => { const left = toNext(n), at = left ? 1 - left / per() : 1; return `<span class="gr-bar${left ? "" : " is-full"}" aria-hidden="true"><i style="width:${Math.round(at * 100)}%"></i></span>`; };
const card = (k: Kid) => { const c = countOwned(k.n), left = toNext(k.n); return `<button type="button" class="gr-kid" data-kid="${k.n}" aria-pressed="${k.n === sel}" aria-label="${esc(k.name)}, 꾸미개 ${c}개"><img src="${charURL(k.char, k.band)}" alt="" draggable="false"><b>${esc(k.name)}</b>${bar(k.n)}<small>${left ? `${left}점 남음` : "다 모았어요"}</small></button>`; };
function item(k: Kid, i: number) {
  const w = WEARS[i], got = i < countOwned(k.n), on = got && wearIn(wearOf(k.n))[w.slot] === w.no, need = (i + 1) * per();
  return `<button type="button" data-wear="${i}" class="${got ? "" : "is-shut"}" ${got ? `aria-pressed="${on}" aria-label="${w.name}"` : `disabled aria-label="${w.name}, ${need}점을 모으면 얻어요"`}><img src="${wearURL(w.slot, w.no, k.band)}" alt="" draggable="false"><span>${got ? w.name : `${need}점`}</span></button>`;
}
function room(k: Kid) {
  const c = countOwned(k.n), left = toNext(k.n), next = WEARS[c];
  return `<section class="gr-room" aria-label="${esc(k.name)}의 옷장"><div class="gr-show"><div class="gr-me"><img src="${charURL(k.char, k.band, glad ? "happy" : "stand", 2)}" alt="" draggable="false"></div>
      <div class="gr-who"><h3>${esc(k.name)}</h3><p>지금까지 모은 점수 <b>${gathered(k.n)}점</b></p>${left ? `<p class="gr-next"><img src="${wearURL(next.slot, next.no, k.band)}" alt=""><span><b>${left}점</b> 더 모으면<br>${next.name}${eul(next.name)} 얻어요</span></p>` : `<p class="gr-next"><span>꾸미개를 모두 모았어요!</span></p>`}</div></div>
    <div class="gr-items" role="group" aria-label="꾸미개. 얻은 것을 누르면 입고, 한 번 더 누르면 벗어요">${WEARS.map((_, i) => item(k, i)).join("")}</div>
    <div class="gr-chars" role="group" aria-label="캐릭터">${CHARS.map((x) => `<button type="button" data-char="${x.id}" aria-label="${x.name}" aria-pressed="${bare(k.char) === x.id}"><img src="${charURL(lookOf(x.id, wearOf(k.n)), k.band)}" alt="" draggable="false"></button>`).join("")}</div></section>`;
}
function foot() {
  const p = per(); return `<div class="gr-foot"><div class="gr-per"><span>개인 점수</span><span class="gr-seg" role="group" aria-label="몇 점마다 하나씩 얻을까요">${PERS.map((v) => `<button type="button" data-per="${v}" aria-pressed="${v === p}">${v}점</button>`).join("")}<label class="${PERS.includes(p) ? "" : "is-on"}"><input inputmode="none" data-numpad maxlength="3" autocomplete="off" placeholder="직접" value="${PERS.includes(p) ? "" : p}" aria-label="몇 점마다 얻을지 직접 적기">점</label></span><span>마다 하나씩 얻어요</span></div>
    <button type="button" class="rc-opt" data-do="tell" role="switch" aria-checked="${tells()}">새로 얻으면 알리기<i class="rc-sw"></i></button><button type="button" class="rc-btn${sure ? " is-main" : ""}" data-do="over">${sure ? "모은 점수를 모두 지울까요?" : "처음부터 모으기"}</button></div>`;
}
function render() {
  if (!g.isOpen) return; const ui = g.ui, a = everyone(), k = a.find((x) => x.n === sel) ?? a[0], f = document.activeElement as HTMLElement | null, had = f && ui.contains(f) ? (["do", "kid", "wear", "char", "per"] as const).map((x) => (f.dataset[x] ? `[data-${x}="${f.dataset[x]}"]` : "")).find(Boolean) : "", top = ui.querySelector(".gr-kids")?.scrollTop ?? 0;
  if (k) sel = k.n;
  ui.innerHTML = `<div class="rc-sheet gr-sheet"><div class="rc-head"><h2>캐릭터 키우기</h2><p>점수를 빼거나 초기화해도 모은 것은 그대로예요</p><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="캐릭터 키우기 닫기"><i data-lucide="x"></i></button></div>
    ${k ? `<div class="gr-main"><div class="gr-kids" role="group" aria-label="학생">${a.map(card).join("")}</div>${room(k)}</div>` : `<p class="gr-none">도구 설정의 학생 명렬표를 먼저 채워요</p>`}${foot()}</div>`;
  icons(); ui.querySelector(".gr-kids")?.scrollTo(0, top); if (had) ui.querySelector<HTMLElement>(had)?.focus({ preventScroll: true });
}
/** 입거나 바꾸면 한 번 만세 */
function cheer() { window.clearTimeout(glad); glad = calm() ? 0 : window.setTimeout(() => { glad = 0; const k = everyone().find((x) => x.n === sel), i = g.ui.querySelector<HTMLImageElement>(".gr-me img"); if (k && i) i.src = charURL(k.char, k.band, "stand", 2); }, 700); }

// ---------------------------------------------------------------- 단추
function act(b: HTMLElement) {
  const d = b.dataset, was = sure; sure = false;
  if (d.kid) { sel = Number(d.kid); window.clearTimeout(glad); glad = 0; }
  else if (d.wear) { const w = WEARS[Number(d.wear)], on = wearIn(wearOf(sel))[w.slot] === w.no; if (!on) cheer(); putOn(sel, w.slot, on ? 0 : w.no); return; }
  else if (d.char) { cheer(); setChar(sel, d.char); return; }
  else if (d.per) { setPer(Number(d.per)); return; }
  else if (d.do === "tell") setTell(!tells());
  else if (d.do === "over") { if (was) { startOver(); return; } sure = true; }
  else if (d.do === "close") { g.close(); return; } else return;
  render();
}
export function openGrow(n = 0) { if (n) sel = n; sure = false; if (g.isOpen) render(); else g.open(); }

// ---------------------------------------------------------------- 새로 얻었다는 알림
let note: HTMLElement, fresh: Gain[] = [], timer = 0;
function announce(got: Gain[]) {
  // 방금 준 점수를 되돌려 도로 잃은 것은 알림에서도 뺌
  if (!got.length && fresh.length) { const still = fresh.filter((x) => owned(x.n).includes(x.wear)); if (still.length === fresh.length) return; fresh = []; note.hidden = true; got = still; }
  if (!got.length || !tells() || g.isOpen) return; fresh = [...fresh.filter((x) => !got.some((y) => y.n === x.n)), ...got];
  const all = everyone(), who = fresh.flatMap((x) => { const k = all.find((y) => y.n === x.n); return k ? [{ k, w: x.wear, more: x.k - 1 }] : []; }); if (!who.length) return;
  const one = who[0], draw = (most: number) => { note.innerHTML = `<p>${who.length === 1 ? `${esc(one.k.name)}, ${one.w.name}${one.more ? ` 외 ${one.more}개를` : eul(one.w.name)} 얻었어요!` : `${who.length}명이 새 꾸미개를 얻었어요!`}</p><div>${who.slice(-most).map(({ k, w }) => `<figure><img src="${charURL(k.char, k.band, "happy")}" alt=""><figcaption><b>${esc(k.name)}</b><small>${w.name}</small></figcaption></figure>`).join("")}${who.length > most ? `<span>외 ${who.length - most}명</span>` : ""}</div>`; };
  note.classList.toggle("is-many", who.length > 1); note.hidden = false; for (let k = 6; k; k--) { draw(k); if (note.scrollWidth <= note.clientWidth + 1 && [...note.children].every((x) => x.scrollWidth <= x.clientWidth + 1)) break; } // 자리가 모자라면 덜 보임
  window.clearTimeout(timer); timer = window.setTimeout(() => { note.hidden = true; fresh = []; }, 6000);
}

export function initGrow() {
  start(); g = new Stage("grow", "캐릭터 키우기", { draw: () => undefined, still: () => true, plain: true, open: () => { note.hidden = true; fresh = []; render(); g.ui.querySelector<HTMLElement>(`[data-kid="${sel}"]`)?.focus({ preventScroll: true }); void document.fonts?.load("40px Jua", "캐릭터 키우기" + everyone().map((k) => k.name).join("")).catch(() => undefined); }, close: () => { window.clearTimeout(glad); glad = 0; }, act, esc: () => { if (sure) { sure = false; render(); } else g.close(); } });
  note = document.createElement("div"); note.id = "grow-note"; note.hidden = true; note.setAttribute("role", "status"); document.body.append(note);
  g.ui.addEventListener("change", (e) => { const f = e.target as HTMLInputElement; if (f.matches("[data-numpad]")) { const v = Number(f.value.replace(/\D/g, "")); if (v) setPer(v); else render(); } });
  g.ui.addEventListener("focusin", (e) => { const f = e.target as HTMLInputElement; if (f.matches("[data-numpad]")) f.select(); });
  g.ui.addEventListener("keydown", (e) => { const f = e.target as HTMLElement; if (e.key === "Enter" && f.matches("[data-numpad]")) { e.preventDefault(); f.blur(); } });
  document.addEventListener("sb:grow", (e) => { render(); announce((e as CustomEvent<Gain[]>).detail ?? []); }); document.addEventListener("sb:roster", render); document.addEventListener("sb:char", render);
}
declare global { interface Window { grow: { open: typeof openGrow; close: () => void; peek: (n: number) => unknown } } }
window.grow = { open: openGrow, close: () => g?.close(), peek: (n) => ({ sum: gathered(n), per: per(), owned: owned(n).map((w) => w.name), worn: wearIn(wearOf(n)).flatMap((no, s) => (no ? [WEARS.find((w) => w.slot === s && w.no === no)!.name] : [])), left: toNext(n) }) };
