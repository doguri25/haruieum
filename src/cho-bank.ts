// 초성·낱말 퀴즈의 낱말 (3.12.0) — 적은 글에서 낱말과 힌트 찾기, 초성·글자 섞기·빈칸 문제 만들기, 연습 낱말
export interface Word { w: string; h: string }
export interface WSet { id: string; name: string; text: string }
export type Mode = "cho" | "mix" | "gap";
/** 글자 한 칸. c 진짜 글자, s 지금 보이는 글자(빈칸이면 ""), open 맞는 글자가 드러났는지 */
export interface Cell { c: string; s: string; open: boolean }

const CHO = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
export const isHan = (c: string) => c >= "가" && c <= "힣";
/** 한글 글자의 첫소리. 한글이 아니면 그대로 */
export const choOf = (c: string) => (isHan(c) ? CHO[Math.floor((c.charCodeAt(0) - 0xac00) / 588)] : c);
export const choText = (w: string) => [...w].map(choOf).join("");
export const MAX = 100, MAX_W = 40, MAX_H = 90;

// 번호만 뗌. '3.1 운동', '6.25 전쟁' 은 번호가 아님
const bare = (s: string) => s.trim().replace(/\*\*/g, "").replace(/^(?:[-*•·]\s+|\d+\s*(?:\)|\.(?!\d))\s*)+/, "").trim();
/**
 * 한 줄에 낱말 하나. 힌트는 '낱말 | 힌트'(표·엑셀 포함), '낱말: 힌트', '낱말 - 힌트', '낱말 (힌트)'
 * 쉼표로 이어 적은 짧은 말들은 낱말 여러 개로 봄. 한글이 없는 낱말은 빼고 그 수를 알려 줌
 */
export function parseWords(text: string): { list: Word[]; lost: number } {
  const list: Word[] = []; let lost = 0;
  const add = (w: string, h = "") => { const x = bare(w).replace(/\s+/g, " ").slice(0, MAX_W).trim(); if (!x) return; if (![...x].some(isHan)) { lost++; return; } if (list.length < MAX) list.push({ w: x, h: h.replace(/\s+/g, " ").trim().slice(0, MAX_H) }); };
  for (const raw of text.normalize("NFC").split(/\r?\n/)) {
    const line = raw.trim().replace(/^\|/, "").replace(/\|$/, "").trim(); if (!line || /^[\s|:\-–—=_*`]+$/.test(line)) continue;
    const cell = line.split(/\s*\|\s*|\t+/).map((s) => s.trim()).filter(Boolean);
    if (cell.length > 1) { if (/^\d+\.?$/.test(cell[0])) cell.shift(); if (/^(?:낱말|단어|문제|번호)$/.test(cell[0])) continue; add(cell[0], cell.slice(1).join(" ")); continue; }
    const s = bare(line), m = s.match(/^(.+?)(?:\s*[:：=]\s*|\s+[-–—]\s+)(.+)$/) ?? s.match(/^(.+?)\s*[(（]([^()（）]+)[)）]$/); if (m) { add(m[1], m[2]); continue; }
    const bit = s.split(/\s*[,，、]\s*/).filter(Boolean); if (bit.length < 2) { add(s); continue; }
    if (bit.every((b) => [...b].length <= 8)) bit.forEach((b) => add(b)); else if (!/\s/.test(bit[0])) add(bit[0], bit.slice(1).join(", ")); else add(s);
  }
  return { list, lost };
}

function shuffle<T>(a: T[]): T[] { const v = [...a]; for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } return v; }
export { shuffle };
/** 낱말 하나를 문제로. 한 글자뿐이거나 섞어도 같은 말은 초성 문제로 냄 */
export function makeCells(w: string, mode: Mode): Cell[] {
  const cells = [...w].map((c): Cell => ({ c, s: choOf(c), open: !isHan(c) })), at = cells.flatMap((x, i) => (x.open ? [] : [i])), real = at.map((i) => cells[i].c);
  if (mode === "cho" || at.length < 2 || (mode === "mix" && new Set(real).size < 2)) return cells;
  if (mode === "gap") { const hide = new Set(shuffle(at).slice(0, Math.max(1, Math.floor(at.length / 2)))); for (const i of at) { cells[i].open = !hide.has(i); cells[i].s = hide.has(i) ? "" : cells[i].c; } return cells; }
  // 제자리에 있는 글자가 가장 적은 순서로
  const same = (v: string[]) => v.filter((c, k) => c === real[k]).length; let best = [...real.slice(1), real[0]]; for (let k = 0; k < 30 && same(best); k++) { const v = shuffle(real); if (same(v) < same(best)) best = v; }
  at.forEach((i, k) => { cells[i].s = best[k]; }); return cells;
}
/** i 번째 칸을 엶. 섞인 글자면 맞는 글자와 자리를 바꿈 */
export function openCell(cells: Cell[], i: number) {
  const x = cells[i]; if (!x || x.open) return;
  if (isHan(x.s) && x.s !== x.c) { const from = cells.find((y) => !y.open && y !== x && y.s === x.c); if (from) from.s = x.s; } x.s = x.c; x.open = true;
}

export const practice = (): WSet => ({ id: "practice", name: "연습 낱말", text: `급식실 | 점심시간에 줄을 서서 가는 곳
색연필 | 그림을 칠할 때 써요
운동장
줄넘기 | 두 손으로 돌리면서 뛰어요
도서관 | 조용히 책을 읽는 곳
받아쓰기
현장 체험학습 | 도시락을 싸서 버스를 타고 가요
무지개 | 비가 그친 뒤 하늘에 떠요
세종대왕 | 훈민정음을 만든 임금
가는 말이 고와야 오는 말이 곱다 | 속담이에요` });
export const ASK_AI = `초등학교 (  )학년 (  ) 단원에 나오는 중요한 낱말 10개를 골라 줘.
- 낱말은 한글로 두 글자에서 여섯 글자 사이로 골라 줘.
- 힌트는 낱말이 그대로 드러나지 않게 25자 안쪽의 쉬운 말로 써 줘.
- 다른 말은 빼고 한 줄에 하나씩 아래 모양으로만 써 줘.
낱말 | 힌트`;
