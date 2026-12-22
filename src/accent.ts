// 강조색 (3.13.0): 준비된 색은 index.html 의 [data-theme="…"], 직접 고른 색은 "#rrggbb" 로 저장하고 여기서 여덟 단계를 계산
import { contrast, hex, lch, reach } from "./oklch";

const STEPS = [50, 100, 300, 400, 500, 600, 700, 800];
export const isCustom = (t: string) => /^#[0-9a-f]{6}$/i.test(t);

/** 고른 색 하나 → --brand-50 … 800. 600 부터는 흰 글씨가 얹혀도 읽히게 밝기를 맞춤 */
export function ramp(color: string): Record<number, string> {
  const [, c0, h] = lch(color), c = Math.min(c0, 0.2), w = "#ffffff";
  const deep = (l: number, k: number, want: number) => reach([l, c * k, h], w, want, -1);
  const r: Record<number, string> = {
    50: hex([0.975, Math.min(c * 0.12, 0.02), h]), 100: hex([0.942, Math.min(c * 0.28, 0.045), h]), 300: hex([0.82, c * 0.62, h]), 400: hex([0.73, c * 0.86, h]), 500: hex([0.65, c, h]),
    600: deep(0.56, 1, 4.7), 700: deep(0.48, 0.9, 6.8), 800: deep(0.4, 0.75, 9.2),
  };
  if (contrast(r[600], w) < 4.5) r[600] = "#4b5563";
  return r;
}

export function applyAccent(t: string) {
  const b = document.body, custom = isCustom(t);
  b.dataset.theme = custom ? "custom" : t;
  const r = custom ? ramp(t) : null;
  for (const s of STEPS) if (r) b.style.setProperty(`--brand-${s}`, r[s]); else b.style.removeProperty(`--brand-${s}`);
  const id = t === "ubuntu" ? "noeul" : t; // 3.0.0 의 옛 이름
  document.querySelectorAll<HTMLElement>("[data-accent]").forEach((x) => x.setAttribute("aria-pressed", String(custom ? x.dataset.accent === "custom" : x.dataset.accent === id)));
  const pick = document.getElementById("accent-pick") as HTMLInputElement | null;
  if (pick) { if (custom) pick.value = t; pick.parentElement!.style.setProperty("--pick", custom ? t : "transparent"); pick.parentElement!.classList.toggle("has-pick", custom); }
}
