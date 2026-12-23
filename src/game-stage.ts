// ============================================================
// 게임 무대 (3.8.0) — OX 퀴즈·줄다리기의 화면 전체 창: 캔버스 + 단추, 크기 맞춤, 키보드, 느린 PC 에서 화질 낮추기, 축하 화면
//  (달리기 시합은 3.5.0 부터 race.ts 안에 같은 틀을 따로 가지고 있음)
// ============================================================
import type { Kid } from "./game-room";
import { letGo } from "./quiet";
import { BANDS, CLAY, drawGourd, drawSky, label, putChar } from "./race-art";

const W = window as any;
export const play = (notes: Array<[number, number, number, string?]>) => W.playJingle?.(notes);
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 알람 창이 떠 있음 */
export const held = () => !!document.getElementById("modal-alarm")?.classList.contains("active");

/** 휴대폰에서 띄운 창(뽑기·급식…)이 놀이 위에 있으면 Esc 는 그 창부터 닫음 (3.16.0) */
export const peel = (e: KeyboardEvent) => { const top = e.key === "Escape" ? document.querySelector(".modal.active.is-remote") : null; if (!top) return false; e.preventDefault(); e.stopPropagation(); W.closeModal(top.id); return true; };

export interface Hooks {
  draw(dt: number): void;
  /** 준비 화면처럼 그림이 가려져 있으면 true */
  still(): boolean;
  act(b: HTMLElement): void;
  esc(): void;
  /** 처리했으면 true */
  key?(e: KeyboardEvent): boolean;
  open(): void;
  close(): void;
  /** 캔버스에 그리지 않음 (발표). 되풀이도 돌지 않음 */
  plain?: boolean;
}

/** 종 알림이 덮은 동안에는 뒤에 있는 단추가 엔터·스페이스로 눌리지 않게 (3.16.0) */
export function hush(e: KeyboardEvent, el: HTMLElement) { if ((e.key === "Enter" || e.key === " ") && el.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); } }

export class Stage {
  el = document.createElement("div"); cv: HTMLCanvasElement; c: CanvasRenderingContext2D; ui: HTMLElement;
  w = 0; h = 0; dpr = 1; isOpen = false; fine = 1;
  /** 알람이 떠 있는 동안 멈추는 시계 (초). 인터넷 없이 할 때 씀 */
  clock = 0;
  private bg: HTMLCanvasElement | null = null; private raf = 0; private last = 0; private lag = 0.016; private from: HTMLElement | null = null;

  constructor(id: string, name: string, private on: Hooks) {
    const el = this.el; el.id = id; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", name);
    el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="rc-ui"></div>`; document.body.append(el);
    this.cv = el.querySelector("canvas")!; this.c = this.cv.getContext("2d")!; this.ui = el.querySelector(".rc-ui")!;
    this.ui.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (b && !(b as HTMLButtonElement).disabled) on.act(b); });
    el.addEventListener("contextmenu", (e) => { if (!(e.target as HTMLElement).closest("input, textarea")) e.preventDefault(); });
    document.addEventListener("keydown", (e) => {
      if (!this.isOpen) return; if (held()) { hush(e, el); return; } if (peel(e)) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); on.esc(); return; }
      if (on.key?.(e)) { e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === "Tab") { const f = [...this.ui.querySelectorAll<HTMLElement>("button:not([disabled]):not([tabindex]), input, textarea")].filter((x) => x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement as HTMLElement), j = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : i === f.length - 1 ? 0 : i + 1; e.preventDefault(); f[j].focus(); }
    }, true);
    if (!on.plain) new ResizeObserver(() => { if (this.isOpen) this.resize(); }).observe(el);
  }
  set phase(p: string) { this.el.dataset.phase = p; this.bg = null; }
  open() { if (this.isOpen) return; this.isOpen = true; this.from = document.activeElement as HTMLElement; letGo(); this.el.hidden = false; this.on.open(); if (this.on.plain) return; this.resize(); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  close() { if (!this.isOpen) return; this.isOpen = false; cancelAnimationFrame(this.raf); this.on.close(); this.el.hidden = true; this.ui.innerHTML = ""; this.bg = null; this.from?.focus?.(); }
  resize() {
    const b = this.el.getBoundingClientRect(); if (!b.width) return;
    this.w = b.width; this.h = b.height; this.dpr = Math.min(window.devicePixelRatio || 1, Math.max(1, 2400 / this.w)) * this.fine; this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr); this.bg = null; this.on.draw(0);
  }
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000)); this.last = now; if (!held()) this.clock += dt; if (this.on.still()) return;
    this.lag += (dt - this.lag) * 0.08; if (this.lag > 0.045 && this.fine > 0.45) { this.fine *= 0.75; this.lag = 0.016; this.resize(); }
    this.on.draw(dt);
  };
  /** 움직이지 않는 바탕은 한 번만 그려 두고 붙임 */
  backdrop(paint: (q: CanvasRenderingContext2D) => void) {
    if (!this.bg) { this.bg = document.createElement("canvas"); this.bg.width = this.cv.width; this.bg.height = this.cv.height; const q = this.bg.getContext("2d")!; q.scale(this.dpr, this.dpr); paint(q); }
    this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.drawImage(this.bg, 0, 0); this.c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
  field(q: CanvasRenderingContext2D, sky: number) { drawSky(q, this.w, sky); q.fillStyle = CLAY[0]; q.fillRect(0, sky, this.w, this.h - sky); }

  /** 이긴 학생들이 왼쪽 절반에서 만세. t: 시작하고 지난 시간(초) */
  cheer(who: Kid[], t: number, band?: string) {
    const { w, h, c } = this, pw = w * 0.5, sky = h * 0.36; this.backdrop((q) => this.field(q, sky));
    const cx = pw * 0.5 + w * 0.01, n = who.length; drawGourd(c, cx, h * 0.14, h * 0.062, Math.min(1, Math.max(0, (t - 0.9) * 2.2)), "축하해"); if (!n) return;
    const top = h * 0.4, area = h * 0.56, rows = n <= 3 ? 1 : n <= 8 ? 2 : n <= 18 ? 3 : 4, cols = Math.ceil(n / rows), cell = Math.min((pw - 30) / cols, h * 0.24), rh = area / rows, ch = Math.min(h * 0.24, cell * 0.95, rh * 0.62), fs = Math.max(15, Math.min(h * 0.036, cell * 0.24, rh * 0.2));
    // 이름은 마지막에 (뒷줄 이름을 앞줄 토끼 귀가 가리지 않게)
    const names: Array<() => void> = []; who.forEach((k, i) => {
      const r = Math.floor(i / cols), m = Math.min(cols, n - r * cols), x = cx + (i % cols - (m - 1) / 2) * cell, y = top + (rows === 1 ? area * 0.62 : (r + 0.8) * rh), up = Math.min(1, Math.max(0, (t - i * 0.05) * 3)); if (!up) return;
      c.fillStyle = "rgba(80,50,30,.2)"; c.beginPath(); c.ellipse(x, y - 2, ch * 0.24, ch * 0.07, 0, 0, 7); c.fill();
      putChar(c, k.char, band ?? k.band, "happy", calm() ? 0.25 : t * 1.1 + i * 0.17, x, y + (1 - up) * h * 0.1, ch, this.dpr); if (k.name) names.push(() => label(c, k.name, x, y + fs * 0.9, fs, "#3d2b20", "rgba(255,250,240,.95)"));
    }); names.forEach((f) => f());
    if (t > 1 && !calm()) for (let i = 0; i < 70; i++) { const s = ((i * 7919) % 100) / 100, u = t - 1 - s * 1.4, y = h * 0.14 + u * h * (0.13 + s * 0.12); if (u < 0 || y > h) continue; c.save(); c.translate(cx + (((i * 137) % 100) - 50) / 50 * Math.min(1, u * 1.6) * pw * 0.46 + Math.sin(u * 3 + i) * 10, y); c.rotate(u * 3 + i); c.fillStyle = BANDS[i % 7]; c.fillRect(-5, -3, 10, 6); c.restore(); }
  }
}
