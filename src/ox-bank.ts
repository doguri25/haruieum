// OX 퀴즈 문제 모음 (3.8.0) — 묶음 저장 모양, 붙여 넣은 글에서 문제 찾기, 연습 문제
export interface Q { t: string; a: 0 | 1 | null; w: string; /** 분야 (문제 은행에서 뽑은 것) */ c?: string }
export interface QSet { id: string; name: string; q: Q[] }
/** 낼 수 있는 문제: 글이 있고 답을 고른 것 */
export const ready = (s: QSet) => s.q.filter((q) => q.t.trim() && q.a !== null);
export const newId = () => Math.random().toString(36).slice(2, 9);

export const practice = (): QSet => ({ id: "practice", name: "연습 문제", q: ([
  ["고래는 물고기이다.", 1, "고래는 새끼에게 젖을 먹이는 포유류예요."],
  ["우리나라에서 가장 큰 섬은 제주도이다.", 0, ""],
  ["문어의 다리는 열 개이다.", 1, "문어의 다리는 여덟 개예요."],
  ["삼각형의 세 각의 크기를 모두 더하면 180도이다.", 0, ""],
  ["훈민정음을 만든 임금은 세종대왕이다.", 0, ""],
  ["거미는 곤충이다.", 1, "곤충은 다리가 여섯 개, 거미는 여덟 개예요."],
  ["낮이 가장 긴 날은 동지이다.", 1, "낮이 가장 긴 날은 하지이고, 동지는 밤이 가장 길어요."],
  ["얼음은 물에 뜬다.", 0, "같은 부피일 때 얼음이 물보다 가벼워요."],
  ["달은 스스로 빛을 낸다.", 1, "달은 햇빛을 받아 밝게 보여요."],
  ["태극기의 태극 무늬에서 위쪽은 빨간색이다.", 0, ""],
] as Array<[string, 0 | 1, string]>).map(([t, a, w]) => ({ t, a, w })) });

const YES = /^(?:o|ㅇ|○|◯|⭕️?|참|맞음|맞다|true)$/i, NO = /^(?:x|×|✕|✖️?|❌|거짓|틀림|틀리다|false)$/i;
const answer = (s: string): 0 | 1 | null => { const k = s.trim().replace(/^(?:정답|답)\s*[:：]?\s*/, "").replace(/^[(\[{<「]+|[)\]}>」.]+$/g, "").trim(); return YES.test(k) ? 0 : NO.test(k) ? 1 : null; };
// 번호만 뗌. '3.1 운동', '6.25 전쟁', '2:3' 은 번호가 아님 (3.11.0)
const tidy = (s: string) => s.trim().replace(/\*\*/g, "").replace(/^(?:[-*•·]\s+|(?:문제|Q)\s*\d*\s*(?:\)|[.:：](?!\d))\s*|\d+\s*(?:[)번]|[.:：](?!\d))\s*)+/i, "").trim();
/**
 * 붙여 넣은 글에서 문제를 찾음. 한 줄에 '문제 | O | 풀이'(표·엑셀 포함), '문제 (O)', 또는 문제 다음 줄에 '정답: O', '풀이: …'
 * 답이 하나도 없으면 모두 문제로 넣고 답은 비워 둠. 답을 찾지 못한 줄 수도 알려 줌
 */
export function parse(text: string): { q: Q[]; lost: number } {
  const q: Q[] = [], stray: string[] = []; let wait = "", lost = 0; const drop = () => { if (wait) { lost++; stray.push(wait); } wait = ""; };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^\|/, "").replace(/\|$/, "").trim(); if (!line || /^[\s|:\-–—=_*`]+$/.test(line)) continue;
    const why = line.replace(/\*\*/g, "").match(/^(?:풀이|해설|설명|이유)\s*[:：]\s*(.+)$/); if (why) { const l = q[q.length - 1]; if (l && !wait) l.w = why[1].trim(); continue; }
    if (/^\**(?:정답|답)\s*[:：]?/.test(line) || answer(line) !== null) { const m = line.replace(/\*\*/g, "").match(/^((?:정답|답)?\s*[:：]?\s*[(\[]?\S+?[)\]]?)(?:\s*[|,.(\-–:：]\s*(.+?)\)?)?$/), a = answer(m?.[1] ?? line); if (a !== null) { if (wait) { q.push({ t: wait, a, w: (m?.[2] ?? "").replace(/^(?:풀이|해설|설명|이유)\s*[:：]\s*/, "") }); wait = ""; } continue; } }
    const cell = line.split(/\s*\|\s*|\t+/).map((s) => s.trim()); let k = cell.findIndex((s, i) => i > 0 && answer(s) !== null);
    if (cell.length > 1) { if (k < 0 && cell.some((s) => /^(?:정답|답)$/.test(s))) continue; if (k > 0) { drop(); const at = k > 1 && /^\d+$/.test(cell[0]) ? 1 : 0; q.push({ t: tidy(cell[at]), a: answer(cell[k]), w: cell.slice(k + 1).filter(Boolean).join(" ") }); continue; } }
    const end = line.replace(/\*\*/g, "").match(/^(.+?)(?:\s*[(\[]\s*|\s+|\s*[:：→]\s*)((?:정답|답)?\s*[:：]?\s*(?:o|x|ㅇ|○|◯|⭕️?|×|✕|❌))\s*[)\]]?\s*$/i);
    if (end && answer(end[2]) !== null) { drop(); q.push({ t: tidy(end[1]), a: answer(end[2]), w: "" }); continue; }
    drop(); wait = tidy(cell.join(" "));
  }
  drop(); if (!q.length) return { q: stray.map((t) => ({ t, a: null, w: "" })), lost: 0 };
  return { q: q.filter((x) => x.t), lost };
}
export const ASK_AI = `초등학교 (  )학년 (  ) 단원 내용으로 OX 퀴즈 10문제를 만들어 줘.
- 답이 O인 문제와 X인 문제를 섞어 줘.
- 문제는 40자 안쪽의 한 문장으로, 틀린 문장도 자연스럽게 써 줘.
- 다른 말은 빼고 한 줄에 한 문제씩 아래 모양으로만 써 줘.
문제 | O | 짧은 풀이`;
