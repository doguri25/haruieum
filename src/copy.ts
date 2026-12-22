/** 글을 클립보드로. 클립보드가 막힌 곳에서는 예전 방식으로 한 번 더 (3.9.0) */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래로 */ }
  const a = document.createElement("textarea"), from = document.activeElement as HTMLElement | null; a.value = text; a.style.cssText = "position:fixed;opacity:0"; document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch { /* 못 함 */ } a.remove(); from?.focus?.(); return ok;
}
