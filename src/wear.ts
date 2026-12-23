// ============================================================
// 꾸미개 (3.22.0) — 개인 점수가 쌓이면 하나씩 얻는 모자·목도리·망토… 의 목록과, 입은 모습을 수 하나로 적는 법. 그림은 wear-art.ts, 모으고 입히는 것은 grow.ts
//  - 입은 모습: 자리(머리·목·등·얼굴)마다 0(없음)~7 → 수 하나 (머리 + 목×8 + 등×64 + 얼굴×512)
//  - 캐릭터를 가리키는 글: "rabbit" 또는 "rabbit/67" (꾸민 토끼). race-art 의 그림 함수는 모두 이 글을 받음 → 놀이마다 따로 고칠 것이 없음
//  - 새 꾸미개는 WEARS 의 맨 뒤에, 자리 안의 번호(no)는 바꾸지 말고 더하기만 (저장된 것과 학생 기기가 이 번호로 읽음)
// ============================================================
export type Slot = 0 | 1 | 2 | 3;
export const SLOTS = ["모자", "목", "등", "얼굴"] as const;
export interface Wear { slot: Slot; no: number; name: string }
/** 얻는 차례 */
export const WEARS: Wear[] = [
  { slot: 0, no: 1, name: "야구 모자" }, { slot: 1, no: 1, name: "목도리" }, { slot: 2, no: 1, name: "망토" },
  { slot: 0, no: 2, name: "고깔모자" }, { slot: 3, no: 1, name: "동그란 안경" }, { slot: 2, no: 2, name: "책가방" },
  { slot: 0, no: 3, name: "꽃 화관" }, { slot: 1, no: 2, name: "나비넥타이" }, { slot: 2, no: 3, name: "나비 날개" },
  { slot: 0, no: 4, name: "마법사 모자" }, { slot: 1, no: 3, name: "금메달" }, { slot: 0, no: 5, name: "왕관" },
];
export type Outfit = [head: number, neck: number, back: number, face: number];
export const packWear = (o: Outfit) => o[0] + o[1] * 8 + o[2] * 64 + o[3] * 512;
export const wearIn = (v: number): Outfit => [v & 7, (v >> 3) & 7, (v >> 6) & 7, (v >> 9) & 7];
/** 캐릭터 + 입은 모습 → 그림 함수에 주는 글 */
export const lookOf = (id: string, wear: number) => (wear ? `${bare(id)}/${wear}` : bare(id));
/** 꾸미지 않은 캐릭터 */
export const bare = (look: string) => { const i = look.indexOf("/"); return i < 0 ? look : look.slice(0, i); };
export const wornIn = (look: string) => { const i = look.indexOf("/"); return i < 0 ? 0 : Number(look.slice(i + 1)) || 0; };
