// 정신없이 두드리다 게임 화면을 벗어나지 않게 (3.19.0) — 줄다리기·달리기
//  - 전체 화면: 아래의 홈·뒤로 단추와 주소창을 감춤. 풀리면 다음에 누를 때 다시. 안 되는 기기(아이폰)는 그냥 넘어감
//  - 뒤로 가기(화면 옆에서 쓸어넘김): 방문 기록을 한 칸 더 넣어 두어, 뒤로 가도 이 화면에 머묾
//  - 쓸어내려 새로 고침, 두 번 눌러 확대, 길게 눌러 나오는 차림표: 손가락 동작을 이 화면이 먼저 받아서 막음
//  - 아래 끝에서 쓸어 올려 홈으로, 네다섯 손가락을 오므려 홈으로: 기기가 하는 일이라 웹 화면은 막을 수 없음
//    → 아래 끝을 띠로 비워 두고(edge), 손가락이 너무 많으면 세지 않아서 그런 동작이 나오지 않게 함
const root = document.documentElement as any, doc = document as any;
let on = false, fingers = 0, asked = -1e9, lost = 0;
const isFull = () => !!(document.fullscreenElement ?? doc.webkitFullscreenElement);
/** 화면 가득. 손가락으로 누른 바로 그때만 됨 */
export function fill() { const f = root.requestFullscreen ?? root.webkitRequestFullscreen; if (!f || isFull()) return; asked = performance.now(); try { void Promise.resolve(f.call(root, { navigationUI: "hide" })).catch(() => undefined); } catch { /* 안 되는 기기 */ } }
/** 두드리는 게임을 하는 동안 true. 끝나면 전체 화면을 풀어 나갈 수 있게 */
export function stay(v: boolean) { if (on === v) return; on = v; lost = 0; if (!v && isFull()) try { void Promise.resolve((document.exitFullscreen ?? doc.webkitExitFullscreen).call(document)).catch(() => undefined); } catch { /* 이미 풀림 */ } }

const hold = () => history.pushState({ stay: 1 }, "");
addEventListener("popstate", () => { if (on) hold(); });
for (const k of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(k, () => { if (on && !isFull()) lost++; });
// 스스로 자꾸 푸는 기기에서 화면이 번쩍이지 않게 다섯 번까지만
document.addEventListener("pointerup", (e) => { if (!on || e.pointerType === "mouse") return; if (history.state?.stay !== 1) hold(); if (!isFull() && lost <= 5 && performance.now() - asked > 1500) fill(); }, true);
for (const k of ["touchstart", "touchend", "touchcancel"]) document.addEventListener(k, (e) => { fingers = (e as TouchEvent).touches.length; }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { fingers = 0; });

/** 아래 끝의 빈 띠. 누르면 세지 않고 알려 줌 */
export const EDGE = `<div class="edge" aria-hidden="true">여기는 누르지 않아요</div>`;
/**
 * 두드리는 칸을 지킴. most 는 한꺼번에 댈 수 있는 손가락 수
 * @returns 이번에 누른 것을 셀지. 띠를 눌렀거나 손가락이 너무 많으면 false
 */
export function guard(box: HTMLElement, most: number): (e: PointerEvent) => boolean {
  for (const k of ["touchstart", "touchmove"]) box.addEventListener(k, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  const edge = box.querySelector<HTMLElement>(".edge")!, calm = edge.textContent!; let wait = 0;
  const say = (t: string) => { edge.textContent = t; edge.classList.add("on"); clearTimeout(wait); wait = window.setTimeout(() => { edge.textContent = calm; edge.classList.remove("on"); }, 1300); };
  // pointerdown 은 touchstart 보다 먼저 오므로, fingers 는 이미 대고 있던 손가락 수
  return (e) => { if ((e.target as HTMLElement).closest(".edge")) { say("조금 더 위를 눌러요!"); return false; } if (fingers >= most) { say(`손가락 ${most}개까지만 대요!`); return false; } return true; };
}
