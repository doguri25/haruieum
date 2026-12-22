// ============================================================
// 두 번 누르기 막기 (3.11.0). 전자칠판에서는 톡톡 두 번 누르기 쉬운데, 첫 번째에 화면이 바뀌면 두 번째가 그 자리에 새로 온
// 다른 단추를 눌러 버림 ('마감하기' 자리에 온 '다시 투표' → 모은 표가 사라짐)
//  - 같은 자리를 아주 빨리 또 눌렀는데 단추가 바뀌어 있거나 '정말 지우기'로 변해 있으면 무시
//  - 같은 단추를 거듭 누르는 것(+1, 빼기)과, 원래 옆에 있던 단추를 누르는 것은 그대로
//  - 적는 칸 · 켜고 끄기(label) · 자판으로 누른 것은 건드리지 않음
// ============================================================
const MS = 450, PX = 32;
const buttonOf = (t: Element | null) => t?.closest?.<HTMLElement>("button, [role='button'], a[href]") ?? null;
/** 한 번 더 누르면 지우는 상태인지 */
const armed = (b: HTMLElement) => b.classList.contains("is-sure") || b.classList.contains("is-danger");
/** 다시 그려도 같은 일을 하는 단추인지: 이름표(id · data-*)와 어느 줄(data-id)의 것인지로 봄. 글자는 점수처럼 바뀌므로 보지 않음 */
const sign = (b: HTMLElement) => [b.tagName, b.id, JSON.stringify(b.dataset), b.getAttribute("onclick"), b.closest<HTMLElement>("[data-id]")?.dataset.id, b.id || Object.keys(b.dataset).length ? "" : b.className].join("|");
/** 줄을 지우는 단추 (data-del…). 지우면 다음 줄이 같은 번호로 올라오므로 이어서 지우지 않게 */
const drops = (b: HTMLElement) => Object.keys(b.dataset).some((k) => k.startsWith("del"));
export function initTapGuard() {
  let last: { at: number; x: number; y: number; el: HTMLElement; key: string; armed: boolean } | null = null;
  window.addEventListener("click", (e) => {
    if (!e.isTrusted || e.detail === 0) return; const b = buttonOf(e.target as Element), at = performance.now();
    if (b && last && at - last.at < MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < PX) {
      const turned = armed(b) && !last.armed, other = last.el !== b && (sign(b) !== last.key || drops(b)) && buttonOf(document.elementFromPoint(last.x, last.y)) !== last.el;
      if (turned || other) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    }
    last = b ? { at, x: e.clientX, y: e.clientY, el: b, key: sign(b), armed: armed(b) } : null;
  }, true);
}
