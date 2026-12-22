// ============================================================
// 아래 도구 모음(Dock)에 둘 도구와 순서 (3.11.0)
//  - '모든 도구' → '도구 모음 고치기' 에서 넣고 빼고 순서를 바꿈. 저장 sb.dock (도구 key 의 배열)
//  - 저장한 것이 없으면 예전 설정(smartBoardToolVisibility: 숨긴 도구)을 그대로 따름
//  - 처음부터 있던 도구 12개는 index.html 의 버튼을 쓰고, 나머지는 넣을 때 만듦
// ============================================================
import { storage } from "./storage";
import { toolOf, type Tool } from "./tools";

const KEY = "sb.dock";
export const DOCK_MAX = 16;
const DEFAULT = ["picker", "groups", "score", "timer", "noise", "attention", "youtube", "tinkerbell", "iscream", "lunch", "popupnote", "qr"];
const FIXED = ["tools"]; // 오른쪽 끝에 늘 있는 '도구 설정'
const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export const canDock = (key: string) => !!toolOf(key) && !FIXED.includes(key);
export const dockName = (t: Tool) => t.short || t.label;

export function dockKeys(): string[] {
  try {
    const v = JSON.parse(storage.getItem(KEY) || "null");
    if (Array.isArray(v)) return [...new Set(v.filter((k): k is string => typeof k === "string" && canDock(k)))].slice(0, DOCK_MAX);
  } catch { /* 깨진 값이면 기본으로 */ }
  let hidden: Record<string, boolean> = {};
  try { hidden = JSON.parse(storage.getItem("smartBoardToolVisibility") || "{}") || {}; } catch { /* 기본 */ }
  return DEFAULT.filter((k) => hidden[k] !== false);
}
export const isDefault = () => dockKeys().join() === DEFAULT.join();

const watchers: Record<string, (btn: HTMLElement) => void> = {};
/** 도구가 열려 있으면 점을 찍는 일: 버튼이 나중에 만들어져도 되게 맡겨 둠 (shell.ts) */
export function whenDocked(key: string, fn: (btn: HTMLElement) => void) { watchers[key] = fn; const b = document.getElementById(`btn-tool-${key}`); if (b) fn(b); }

function make(t: Tool): HTMLElement {
  const b = document.createElement("button");
  b.type = "button"; b.id = `btn-tool-${t.key}`; b.className = "sb-dock-item"; b.title = t.label;
  b.innerHTML = `<span class="sb-tile sb-tone-${t.tone}"><i data-lucide="${t.icon}"></i></span><span class="sb-dock-label">${esc(dockName(t))}</span><span class="sb-run" aria-hidden="true"></span>`;
  b.addEventListener("click", () => (t.dock || t.run)());
  return b;
}

export function applyDock() {
  const box = document.getElementById("toolbar-tools"); if (!box) return;
  const keys = dockKeys(); let made = false;
  const want = keys.map((k) => { let b = document.getElementById(`btn-tool-${k}`); if (!b) { b = make(toolOf(k)!); box.append(b); watchers[k]?.(b); made = true; } b.style.display = ""; return b; });
  for (const b of Array.from(box.children) as HTMLElement[]) if (!want.includes(b)) { if (DEFAULT.includes(b.id.slice(9))) b.style.display = "none"; else b.remove(); }
  // 순서가 다를 때만 옮김 (누르고 있는 버튼이 끊기지 않게)
  const shown = (Array.from(box.children) as HTMLElement[]).filter((b) => want.includes(b));
  if (shown.some((b, i) => b !== want[i])) want.forEach((b) => box.append(b));
  box.classList.toggle("is-empty", !want.length);
  if (made) (window as any).lucide?.createIcons();
}

function save(keys: string[]) { storage.setItem(KEY, JSON.stringify(keys)); applyDock(); }
/** 넣거나 뺌. 가득 찼으면 false */
export function toggleDock(key: string): boolean {
  const k = dockKeys();
  if (k.includes(key)) save(k.filter((x) => x !== key)); else { if (!canDock(key) || k.length >= DOCK_MAX) return false; save([...k, key]); }
  return true;
}
export function moveDock(key: string, by: number) {
  const k = dockKeys(), i = k.indexOf(key), j = i + by; if (i < 0 || j < 0 || j >= k.length) return;
  [k[i], k[j]] = [k[j], k[i]]; save(k);
}
export const resetDock = () => save([...DEFAULT]);
