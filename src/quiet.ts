// 저절로 뜨는 큰 화면(아침 활동, 쉬는 시간)이 쓰던 것을 덮지 않게 (3.20.1)
//  - 판서를 쓰거나 무언가 누르는 중이면 손을 멈추고 QUIET 이 지난 뒤에, 창(급식·일정·설정)을 펴 두었으면 닫은 뒤에 뜸
//  - 종 알림과 그 화면들, 그것을 정하는 창을 누른 것은 칠판을 쓰는 것으로 치지 않음
const QUIET = 15000, OWN = "#modal-alarm, #morning, #recess, #modal-morning, #modal-recess, #modal-birthday";
let touched = 0;
export const touch = () => { touched = Date.now(); };
/** since: 이때부터도 QUIET 이 지나야 함 (0 이면 켜자마자 떠도 됨) */
export const quiet = (since = 0) => Date.now() - Math.max(touched, since) > QUIET && !document.querySelector(".modal.active:not(#modal-alarm)");
// input: 화면 키보드나 필기 입력은 keydown 없이 글만 들어오기도 함
for (const k of ["pointerdown", "keydown", "wheel", "input"]) document.addEventListener(k, (e) => { if (e.isTrusted && !(e.target as HTMLElement)?.closest?.(OWN)) touch(); }, { capture: true, passive: true });
/** 큰 화면이 덮을 때 판서의 커서를 놓음. 포커스만 놓으면 글자 자리가 남아, 한글을 칠 때 가려진 판서에 들어감 */
export function letGo() { const f = document.activeElement as HTMLElement | null; if (f?.closest("#main-layout-container, .sb-board")) { f.blur(); getSelection()?.removeAllRanges(); } }
