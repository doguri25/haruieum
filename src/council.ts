// ============================================================
// 학급 회의 진행판 (3.15.0) — 화면 전체 창 #council
//  - 여는 말 → 지난 약속 → 안건 → 의견 → 투표 → 결정 → 정리. 왼쪽 연단에 사회자가 읽을 말, 오른쪽에 그 차례에 할 일
//  - 투표: 손 든 수를 칠판에서 세거나, QR 투표(poll.ts)로 보내고 결과를 받아 옴
//  - 끝나면 회의록이 남고 판서에 넣을 수 있음. 정한 약속은 다음 회의의 '지난 약속' 에서 다시 확인
//  - 하던 회의는 창을 닫아도 그대로 이어짐
//  - 저장: "sb.council" (전담 모드에서는 반마다 따로) { n 다음 회차, box:[나중에 할 안건], now 하던 회의, log:[끝난 회의] }
// ============================================================
import { askConfirm } from "./confirm";
import { iso } from "./duty";
import { POLL_COLOR, POLL_INK, POLL_MAX } from "./game-proto";
import { everyone, type Kid } from "./game-room";
import { calm, play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { onTick } from "./host";
import { askPoll } from "./poll";
import { charURL } from "./race-art";
import { storage } from "./storage";

const W = window as any, KEY = "sb.council", KEEP = 40, IDEAS = 12, TALK = 60;
interface Idea { t: string; n: number }
interface Meet { n: number; at: number; chair: number; clerk: number; topic: string; ideas: Idea[]; multi: boolean; pick: number[]; what: string; until: string; kept: Record<string, number>; /** 결정을 채울 때의 표 (그대로면 고친 글을 두려고) */ sum?: string }
interface Past { n: number; date: string; topic: string; ideas: Idea[]; what: string; until: string; chair: string; clerk: string; kept?: number }
interface Save { n: number; box: string[]; now: Meet | null; log: Past[] }
const STEPS = ["여는 말", "지난 약속", "안건", "의견", "투표", "결정", "정리"], KEPT = ["잘 지켰어요", "조금 지켰어요", "더 노력해요"], UNTIL = ["이번 주까지", "다음 회의까지", "학기 끝까지"];
const HINTS = ["쉬는 시간을 안전하게 보내려면?", "청소를 공평하게 나누려면?", "자리는 어떻게 바꿀까요?", "학급 놀이로 무엇을 할까요?", "급식 순서는 어떻게 정할까요?", "우리 반 규칙을 하나 더한다면?"];
const YES = "찬성", NO = "반대";
let g: Stage, ui: HTMLElement, st: Save, role: "" | "chair" | "clerk" = "", over: Past | null = null, busy = false, left = 0, until = 0, sure = "";

const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d), text = (v: unknown, n = 120) => String(v ?? "").slice(0, n), arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? v : []);
const ideas = (v: unknown): Idea[] => arr<Idea>(v).filter(Boolean).map((x) => ({ t: text(x.t), n: Math.max(0, num(x.n)) })).slice(0, IDEAS);
function load(): Save {
  let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const m = s.now as Meet | null | undefined, log = arr<Past>(s.log).filter((x) => x && x.date).map((x) => ({ n: num(x.n, 1), date: text(x.date, 10), topic: text(x.topic), ideas: ideas(x.ideas), what: text(x.what, 200), until: text(x.until, 20), chair: text(x.chair, 20), clerk: text(x.clerk, 20), ...(x.kept === undefined ? {} : { kept: num(x.kept) }) })).slice(-KEEP);
  return { n: Math.max(1, num(s.n, 1)), box: arr(s.box).map((x) => text(x)).filter(Boolean).slice(0, 12), log, now: m && typeof m === "object" ? { n: num(m.n, 1), at: Math.min(6, Math.max(0, num(m.at))), chair: num(m.chair), clerk: num(m.clerk), topic: text(m.topic), ideas: ideas(m.ideas), multi: m.multi === true, pick: arr<number>(m.pick).map(Number), what: text(m.what, 200), until: text(m.until, 20) || UNTIL[1], kept: m.kept && typeof m.kept === "object" ? m.kept : {}, sum: typeof m.sum === "string" ? m.sum : "" } : null };
}
const save = () => storage.setItem(KEY, JSON.stringify(st)), m = () => st.now!, kid = (n: number): Kid | undefined => everyone().find((k) => k.n === n), name = (n: number) => kid(n)?.name ?? "";
const fresh = (): Meet => ({ n: st.n, at: 0, chair: 0, clerk: 0, topic: "", ideas: [], multi: false, pick: [], what: "", until: UNTIL[1], kept: {} });
const began = () => { const x = m(); return x.at > 0 || !!(x.chair || x.clerk || x.topic || x.ideas.length); };
/** 아직 지키는 중인 지난 약속 (가장 최근 셋) */
const oaths = () => st.log.filter((x) => x.what).slice(-3).reverse();
const day = (d: string) => { const [, a, b] = d.split("-"); return `${Number(a)}월 ${Number(b)}일`; };
/** 받침에 따라 (으)로. ㄹ 받침은 '로' */
const ro = (t: string) => { const c = t.trim().replace(/[^가-힣0-9a-zA-Z]+$/, "").slice(-1).charCodeAt(0); if (c < 0xac00 || c > 0xd7a3) return "(으)로"; const f = (c - 0xac00) % 28; return f && f !== 8 ? "으로" : "로"; };
/** 의견이 하나뿐이면 그 의견에 찬성·반대 */
const solo = () => m().ideas.length === 1;
const rows = (): Idea[] => (solo() ? [{ t: YES, n: m().ideas[0].n }, { t: NO, n: no() }] : m().ideas), no = () => Math.max(0, num(m().kept["-"])), total = () => rows().reduce((a, b) => a + b.n, 0);
const best = () => { const r = m().ideas, top = Math.max(0, ...r.map((x) => x.n)); return top ? r.flatMap((x, i) => (x.n === top ? [i] : [])) : []; };

// ---------------------------------------------------------------- 사회자가 읽을 말
function lines(): string[] {
  const x = m(), n = `제${x.n}회 학급 회의`, last = oaths()[0];
  switch (x.at) {
    case 0: return [`지금부터 ${n}를 시작하겠습니다.`, "모두 바르게 앉아 주세요."];
    case 1: return last ? [`지난 회의에서 ‘${last.what}’${ro(last.what)} 정했습니다.`, "얼마나 잘 지켰는지 손가락으로 표시해 주세요."] : ["지난 회의에서 정한 약속은 없습니다.", "바로 안건으로 넘어가겠습니다."];
    case 2: return x.topic ? [`오늘의 안건은 ‘${x.topic}’입니다.`, "안건에 대해 잠깐 생각해 봅시다."] : ["오늘 함께 이야기할 안건을 정하겠습니다.", "이야기하고 싶은 것이 있으면 손을 들어 주세요."];
    case 3: return x.ideas.length ? ["다른 의견이 있으면 손을 들어 주세요.", "까닭도 함께 말해 주세요."] : ["의견이 있는 사람은 손을 들어 주세요.", "까닭도 함께 말해 주세요."];
    case 4: return solo() ? [`‘${x.ideas[0].t}’에 대해 투표하겠습니다.`, "찬성하는 사람은 손을 들어 주세요."] : ["나온 의견으로 투표하겠습니다.", x.multi ? "마음에 드는 의견마다 손을 들어 주세요." : "한 사람이 한 번만 손을 들어 주세요."];
    case 5: return x.what ? [`‘${x.what}’${ro(x.what)} 결정되었습니다.`, "모두 함께 지켜 주세요."] : ["투표 결과를 보고 우리 반이 할 일을 정하겠습니다."];
    default: return over ? [`이상으로 ${n}를 마치겠습니다.`, "모두 수고하셨습니다."] : ["기록자는 오늘 정한 내용을 읽어 주세요.", `${n}를 마쳐도 될까요?`];
  }
}
/** 두드리는 망치 (의사봉). 회의를 열고 닫을 때 세 번 */
const GAVEL = `<svg class="cn-gavel" viewBox="0 0 220 150" aria-hidden="true"><rect x="22" y="126" width="112" height="16" rx="6" fill="#7a4a22"/><rect x="34" y="114" width="88" height="14" rx="5" fill="#a86a34"/><g class="cn-ham"><rect x="96" y="66" width="112" height="14" rx="7" fill="#a86a34"/><rect x="42" y="42" width="70" height="60" rx="9" fill="#8a5527"/><rect x="50" y="42" width="9" height="60" fill="#e9b93a"/><rect x="95" y="42" width="9" height="60" fill="#e9b93a"/></g></svg>`;
function podium() {
  const x = m(), who = kid(x.chair), pen = name(x.clerk), t = lines();
  return `<aside class="cn-pod"><div class="cn-who">${who ? `<img src="${charURL(who.char, who.band)}" alt="">` : `<i data-lucide="mic"></i>`}<p><small>사회자</small><b>${who ? esc(who.name) : "정하지 않음"}</b></p>${pen ? `<p><small>기록자</small><b>${esc(pen)}</b></p>` : ""}</div><div class="cn-say" aria-live="polite" style="--len:${Math.max(26, t.join("").length)}">${t.map((y) => `<p>${esc(y)}</p>`).join("")}</div>${x.at === 0 || (x.at === 6 && !over) ? GAVEL : ""}</aside>`;
}

// ---------------------------------------------------------------- 차례마다 할 일
const person = (k: "chair" | "clerk", t: string, note: string) => { const p = kid(m()[k]); return `<div class="cn-role"><p><b>${t}</b><small>${note}</small></p><button type="button" class="cn-face" data-role="${k}" aria-label="${t} ${p ? esc(p.name) + ", 바꾸기" : "고르기"}">${p ? `<img src="${charURL(p.char, p.band)}" alt=""><b>${esc(p.name)}</b>` : `<i data-lucide="user-plus"></i><b>눌러서 고르기</b>`}</button><button type="button" class="rc-btn" data-draw="${k}"><i data-lucide="dices"></i>${p ? "다시 뽑기" : "뽑기"}</button></div>`; };
const badge = (i: number) => `<i class="cn-no" style="background:${POLL_COLOR[i % POLL_COLOR.length]};color:${POLL_INK[i % POLL_INK.length]}" aria-hidden="true">${i + 1}</i>`;
const field = (cls: string, v: string, hold: string, label: string, max = 60) => `<input class="cn-in ${cls}" maxlength="${max}" value="${esc(v)}" placeholder="${hold}" aria-label="${label}" autocomplete="off">`;
const empty = (icon: string, t: string, s = "") => `<div class="cn-none"><i data-lucide="${icon}"></i><b>${t}</b>${s ? `<span>${s}</span>` : ""}</div>`;
function work(): string {
  const x = m();
  if (role) return `<div class="cn-top"><h3>${role === "chair" ? "사회자" : "기록자"}를 골라요</h3><button type="button" class="rc-btn" data-do="norole">돌아가기</button></div><div class="rc-kids">${everyone().map((k) => `<button type="button" class="rc-kid" data-kid="${k.n}" aria-pressed="${x[role as "chair"] === k.n}"><img src="${charURL(k.char, k.band)}" alt=""><span><b>${esc(k.name)}</b></span></button>`).join("")}</div>`;
  switch (x.at) {
    case 0: return `<div class="cn-roles">${person("chair", "사회자", "회의를 이끌어요")}${person("clerk", "기록자", "정한 것을 읽어요")}</div><div class="cn-top"><h3>지난 회의</h3><span class="rc-step cn-nth"><button type="button" data-nth="-1" aria-label="회차 줄이기"${x.n <= 1 ? " disabled" : ""}><i data-lucide="minus"></i></button><b>제${x.n}회</b><button type="button" data-nth="1" aria-label="회차 늘리기"><i data-lucide="plus"></i></button></span></div>${st.log.length ? `<ol class="cn-log">${[...st.log].reverse().map((p) => { const i = st.log.indexOf(p); return `<li><p><b>제${p.n}회 ${esc(p.topic || "안건 없음")}</b><small>${day(p.date)}${p.what ? `, ${esc(p.what)}` : ""}</small></p><button type="button" class="rc-btn" data-note="${i}">판서에 넣기</button><button type="button" class="ox-del${sure === `log${i}` ? " is-sure" : ""}" data-dellog="${i}" aria-label="제${p.n}회 회의록 지우기">${sure === `log${i}` ? "지우기" : `<i data-lucide="trash-2"></i>`}</button></li>`; }).join("")}</ol>` : empty("scroll-text", "아직 회의록이 없어요", "회의를 마치면 여기에 모여요")}`;
    case 1: { const a = oaths(); return a.length ? `<h3>약속을 얼마나 지켰나요?</h3><ul class="cn-oaths">${a.map((p) => `<li><p><b>${esc(p.what)}</b><small>제${p.n}회, ${day(p.date)}${p.until ? `, ${esc(p.until)}` : ""}</small></p><div class="cn-kept" role="group" aria-label="${esc(p.what)}">${KEPT.map((t, i) => `<button type="button" data-kept="${p.n}:${i}" aria-pressed="${x.kept[p.n] === i}"><i data-lucide="${["smile", "meh", "sprout"][i]}"></i>${t}</button>`).join("")}</div></li>`).join("")}</ul>` : empty("scroll-text", "지난 회의에서 정한 약속이 없어요", "오늘 정하면 다음 회의에서 함께 확인해요"); }
    case 2: return `<h3>오늘의 안건</h3><textarea class="cn-in cn-topic" rows="2" maxlength="80" placeholder="무엇에 대해 이야기할까요?" aria-label="오늘의 안건">${esc(x.topic)}</textarea><div class="cn-top"><h3>${st.box.length ? "담아 둔 안건" : "이런 안건은 어때요?"}</h3><button type="button" class="rc-btn" data-do="keep"${x.topic.trim() ? "" : " disabled"}><i data-lucide="bookmark"></i>다음에 하게 담아 두기</button></div><div class="cn-chips">${st.box.map((t, i) => `<span class="cn-chip is-mine"><button type="button" data-topic="${esc(t)}">${esc(t)}</button><button type="button" class="cn-x" data-unbox="${i}" aria-label="${esc(t)} 빼기"><i data-lucide="x"></i></button></span>`).join("")}${st.box.length ? `</div><h3>이런 안건은 어때요?</h3><div class="cn-chips">` : ""}${HINTS.map((t) => `<span class="cn-chip"><button type="button" data-topic="${esc(t)}">${esc(t)}</button></span>`).join("")}</div>`;
    case 3: return `<div class="cn-top"><h3>${esc(x.topic || "나온 의견")}</h3><button type="button" class="rc-btn cn-talk${left ? " is-on" : ""}" data-do="talk"><i data-lucide="messages-square"></i><span>${left ? `짝과 이야기 ${left}초` : "짝과 1분 이야기하기"}</span></button></div>
      <ol class="cn-ideas${x.ideas.length > 6 ? " is-many" : ""}">${x.ideas.map((v, i) => `<li>${badge(i)}<input class="cn-in" data-idea="${i}" maxlength="60" value="${esc(v.t)}" aria-label="의견 ${i + 1}" autocomplete="off"><button type="button" class="ox-del" data-delidea="${i}" aria-label="의견 ${i + 1} 지우기"><i data-lucide="x"></i></button></li>`).join("")}${x.ideas.length < IDEAS ? `<li class="is-new">${`<i class="cn-no" aria-hidden="true">${x.ideas.length + 1}</i>`}${field("cn-new", "", x.ideas.length ? "다음 의견" : "첫 번째 의견을 적어요", "새 의견")}<button type="button" class="rc-btn" data-do="addidea"><i data-lucide="plus"></i>넣기</button></li>` : ""}</ol>`;
    case 4: return x.ideas.length ? `<div class="cn-top"><h3>${esc(solo() ? x.ideas[0].t : x.topic || "어느 의견이 좋을까요?")}</h3><span class="cn-sum" role="status"></span></div><ol class="cn-votes" style="--k:${rows().length}">${rows().map((v, i) => `<li data-v="${i}"><p>${badge(solo() ? [2, 0][i] ?? i : i)}<b>${esc(v.t)}</b></p><button type="button" class="cn-pm" data-vote="-${i}" aria-label="${esc(v.t)} 한 명 빼기"><i data-lucide="minus"></i></button><div class="cn-track"><i style="background:${POLL_COLOR[(solo() ? [2, 0][i] ?? i : i) % POLL_COLOR.length]}"></i><b></b></div><button type="button" class="cn-pm" data-vote="+${i}" aria-label="${esc(v.t)} 한 명 더하기"><i data-lucide="plus"></i></button></li>`).join("")}</ol>
      <div class="cn-tools">${solo() ? "" : `<button type="button" class="rc-opt" data-do="multi" role="switch" aria-checked="${x.multi}">여러 번 손들기<i class="rc-sw" aria-hidden="true"></i></button>`}<button type="button" class="rc-btn" data-do="zero"><i data-lucide="rotate-ccw"></i>다시 세기</button><button type="button" class="rc-btn" data-do="qr"${x.ideas.length > POLL_MAX ? " disabled" : ""}><i data-lucide="qr-code"></i>${x.ideas.length > POLL_MAX ? `QR 투표는 의견 ${POLL_MAX}개까지` : "QR로 각자 투표"}</button></div>` : empty("vote", "투표할 의견이 없어요", "의견 차례에서 하나 넘게 적어요");
    case 5: { const top = best(), tie = top.length > 1 && !x.multi; return `<h3>${x.ideas.length > 1 ? (tie ? "표가 같아요. 하나를 고르거나 다시 투표해요" : "정한 의견 (여러 개 골라도 돼요)") : "우리 반은 이렇게 하기로 해요"}</h3>${x.ideas.length > 1 ? `<div class="cn-picks">${x.ideas.map((v, i) => `<button type="button" data-pick="${i}" aria-pressed="${x.pick.includes(i)}">${badge(i)}<b>${esc(v.t)}</b><small>${v.n}표</small></button>`).join("")}</div>` : ""}<label class="cn-lab">우리 반의 약속<textarea class="cn-in cn-what" rows="2" maxlength="120" placeholder="정한 내용을 한 문장으로 적어요" aria-label="우리 반의 약속">${esc(x.what)}</textarea></label><div class="cn-until" role="group" aria-label="언제까지">${UNTIL.map((t) => `<button type="button" data-until="${t}" aria-pressed="${x.until === t}">${t}</button>`).join("")}</div>`; }
    default: return paper(over ?? past());
  }
}
/** 회의록 한 장 */
const past = (): Past => { const x = m(); return { n: x.n, date: iso(new Date()), topic: x.topic.trim(), ideas: x.ideas.filter((v) => v.t.trim()).map((v) => ({ t: v.t.trim(), n: v.n })), what: x.what.trim(), until: x.until, chair: name(x.chair), clerk: name(x.clerk) }; };
const paper = (p: Past) => `<article class="cn-paper"><div class="cn-head"><h3>제${p.n}회 학급 회의록</h3><p>${day(p.date)}${p.chair ? `, 사회자 ${esc(p.chair)}` : ""}${p.clerk ? `, 기록자 ${esc(p.clerk)}` : ""}</p></div><dl><dt>안건</dt><dd>${esc(p.topic || "적지 않음")}</dd><dt>나온 의견</dt><dd>${p.ideas.length ? `<ul${p.ideas.length > 6 ? ' class="is-many"' : ""}>${p.ideas.map((v) => `<li>${esc(v.t)}${v.n ? ` <small>${v.n}표</small>` : ""}</li>`).join("")}</ul>` : "적지 않음"}</dd><dt>정한 것</dt><dd class="is-key">${esc(p.what || "정하지 않음")}${p.what && p.until ? ` <small>${esc(p.until)}</small>` : ""}</dd></dl></article>`;
function toBoard(p: Past) {
  const c = (t: string) => `<p>${t}</p>`, row = (a: string, b: string) => `<tr><th>${c(a)}</th><td>${b}</td></tr>`;
  const html = `<p><strong>제${p.n}회 학급 회의</strong> ${day(p.date)}${p.chair ? `, 사회자 ${esc(p.chair)}` : ""}${p.clerk ? `, 기록자 ${esc(p.clerk)}` : ""}</p><table><tbody>${row("안건", c(esc(p.topic || "적지 않음")))}${p.ideas.length ? row("나온 의견", p.ideas.map((v, i) => c(`${i + 1}. ${esc(v.t)}${v.n ? ` (${v.n}표)` : ""}`)).join("")) : ""}${row("정한 것", c(`<strong>${esc(p.what || "정하지 않음")}</strong>${p.what && p.until ? ` (${esc(p.until)})` : ""}`))}</tbody></table>`;
  g.close(); W.boardEditor.appendHTML(html);
}

// ---------------------------------------------------------------- 그리기
/** 다음 단추: 글, 작은 글, 못 누르는 까닭 */
function next(): [string, string] {
  const x = m(); switch (x.at) {
    case 0: return ["땅! 땅! 땅!", "회의 시작"]; case 1: return ["안건 정하기", ""]; case 2: return ["의견 모으기", x.topic.trim() ? "" : "안건을 먼저 적어요"]; case 3: return ["투표하기", x.ideas.length ? `의견 ${x.ideas.length}개` : "의견이 있어야 해요"];
    case 4: return ["결정하기", total() ? `${total()}표` : "투표 없이 정하기"]; case 5: return ["회의록 보기", x.what.trim() ? "" : "정한 것을 적어요"]; default: return over ? ["판서에 넣기", "회의록"] : ["땅! 땅! 땅!", "회의 마치기"];
  }
}
const stuck = () => { const x = m(); return !!role || (x.at === 2 && !x.topic.trim()) || (x.at === 3 && !x.ideas.length) || (x.at === 5 && !x.what.trim()); };
/** 이 차례로 바로 갈 수 있는지 */
const open = (i: number) => { const x = m(); return !over && (i <= 2 || (i === 3 && !!x.topic.trim()) || (i <= 5 && i > 3 && !!x.topic.trim() && x.ideas.length > 0) || (i === 6 && !!x.what.trim())); };
function draw() {
  const x = m(); g.phase = over ? "over" : String(x.at); sync();
  ui.innerHTML = `<div class="rc-sheet cn-sheet"><div class="rc-head"><h2>제${x.n}회 학급 회의</h2><ol class="cn-steps" aria-label="회의 차례">${STEPS.map((t, i) => `<li><button type="button" data-step="${i}"${i === x.at ? ' aria-current="step"' : ""}${i < x.at ? ' class="is-done"' : ""}${open(i) || i === x.at ? "" : " disabled"}><i aria-hidden="true">${i + 1}</i>${t}</button></li>`).join("")}</ol><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="회의 화면 닫기"><i data-lucide="x"></i></button></div>
    ${podium()}<section class="cn-work" aria-label="${STEPS[x.at]}">${work()}</section>
    <div class="cn-foot">${over ? `<button type="button" class="rc-btn" data-do="close">닫기</button>` : x.at ? `<button type="button" class="rc-btn" data-do="prev"><i data-lucide="undo-2"></i>이전 차례</button>` : `<span class="cn-hint">사회자가 왼쪽의 말을 읽으며 이끌어요</span>`}<span></span>${!over && began() ? `<button type="button" class="rc-btn" data-do="wipe">${x.at ? "회의 그만두기" : "비우고 새로"}</button>` : ""}<button type="button" class="rc-go" data-do="next"${stuck() ? " disabled" : ""}><b>${next()[0]}</b><small>${next()[1]}</small></button></div></div>`;
  icons(); if (x.at === 4 && !role) tally(); const cur = ui.querySelector<HTMLElement>("[aria-current]"), box = cur?.closest("ol"); if (cur && box) box.scrollLeft = cur.offsetLeft - box.clientWidth / 2;
}
/** 글을 쓰는 동안에는 다시 그리지 않고, 대본과 다음 단추만 */
function light() {
  const say = ui.querySelector(".cn-say"), b = ui.querySelector<HTMLButtonElement>('[data-do="next"]'), t = lines(); if (say) { say.innerHTML = t.map((y) => `<p>${esc(y)}</p>`).join(""); (say as HTMLElement).style.setProperty("--len", String(Math.max(26, t.join("").length))); }
  if (b) { b.disabled = stuck(); b.querySelector("b")!.textContent = next()[0]; b.querySelector("small")!.textContent = next()[1]; } ui.querySelectorAll<HTMLButtonElement>("[data-step]").forEach((s, i) => (s.disabled = !(open(i) || i === m().at))); const keep = ui.querySelector<HTMLButtonElement>('[data-do="keep"]'); if (keep) keep.disabled = !m().topic.trim();
}
/** 표가 바뀌면 막대만 */
function tally() {
  const r = rows(), all = everyone().length, full = Math.max(5, all, ...r.map((v) => v.n)), most = Math.max(...r.map((v) => v.n)), sum = ui.querySelector(".cn-sum");
  r.forEach((v, i) => { const li = ui.querySelector<HTMLElement>(`[data-v="${i}"]`); if (!li) return; li.querySelector<HTMLElement>(".cn-track > i")!.style.width = `${(v.n / full) * 100}%`; li.querySelector(".cn-track > b")!.textContent = `${v.n}명`; li.classList.toggle("is-top", v.n > 0 && v.n === most); li.querySelector<HTMLButtonElement>('[data-vote^="-"]')!.disabled = !v.n; });
  if (sum) sum.textContent = m().multi ? "여러 번 손들어도 돼요" : `${all}명 중 ${total()}명`; light();
}
/** 투표 결과로 정한 의견과 문장을 채움 (직접 고친 뒤에는 건드리지 않음) */
function settle() {
  const x = m(), sum = JSON.stringify([x.ideas, no(), x.multi]); if (x.sum === sum && (x.what.trim() || x.pick.length)) return; x.sum = sum; if (solo()) { const yes = x.ideas[0].n >= no() || !total(); x.pick = [0]; x.what = yes ? x.ideas[0].t.trim() : `${x.ideas[0].t.trim()} (하지 않기로 함)`; return; }
  x.pick = best(); if (x.pick.length > 1 && !x.multi) x.pick = []; phrase();
}
const phrase = () => { const x = m(); x.what = x.pick.map((i) => x.ideas[i]?.t.trim()).filter(Boolean).join(", ").slice(0, 120); };
/** 지우거나 비운 의견 정리 */
function sync() { const x = m(); if (x.at !== 3) x.ideas = x.ideas.filter((v) => v.t.trim()); x.pick = x.pick.filter((i) => i < x.ideas.length); }

// ---------------------------------------------------------------- 움직임
const knock = (i: number) => play([[196, i, 0.05, "square"], [131, i, 0.09, "triangle"], [98, i + 0.01, 0.12]]);
/** 의사봉을 세 번 두드리고 넘어감 */
function bang(then: () => void) {
  if (busy) return; busy = true; const at = g.el; ui.querySelector(".cn-pod")?.classList.add("is-bang"); if (calm()) { [0, 0.3, 0.6].forEach(knock); } else [0.16, 0.56, 0.96].forEach(knock);
  window.setTimeout(() => { busy = false; if (g.isOpen && at === g.el) then(); }, calm() ? 900 : 1450);
}
function to(i: number) {
  const x = m(), was = x.at; if (i > x.at && i === 1 && !oaths().length) i = 2; if (i < x.at && i === 1 && !oaths().length) i = 0; role = ""; sure = ""; left = 0; add(); x.at = Math.min(6, Math.max(0, i)); sync(); if (was < 5 && x.at === 5) settle(); save(); draw(); focus();
}
/** 그 차례에 바로 쓸 칸에 커서를. 화면 자판이 저절로 뜨지 않게 이미 적힌 칸은 건너뜀 */
function focus() { const e = ui.querySelector<HTMLElement>(m().at === 2 && !m().topic ? ".cn-topic" : m().at === 3 ? ".cn-new" : '[data-do="next"]:not(:disabled)'); (e ?? ui.querySelector<HTMLElement>(".rc-x"))?.focus({ preventScroll: true }); }
function finish() {
  const x = m(), p = past(); st.box = st.box.filter((t) => t !== x.topic.trim()); for (const o of st.log) if (x.kept[o.n] !== undefined) o.kept = x.kept[o.n]; st.log = [...st.log, p].slice(-KEEP); st.n = x.n + 1; over = p; const show = { ...x }; st.now = null; save(); st.now = show;
  play([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.4]]); draw(); focus();
}
/** 새 의견 칸에 적은 것을 목록으로 */
function add(): boolean { const e = ui.querySelector<HTMLInputElement>(".cn-new"), t = e?.value.trim(); if (!e || !t || m().ideas.length >= IDEAS) return false; m().ideas.push({ t, n: 0 }); e.value = ""; return true; }
function ask() {
  const x = m(), one = solo(), t = one ? x.ideas[0].t : x.topic; g.close();
  askPoll({ t, o: one ? [YES, NO] : x.ideas.map((v) => v.t), multi: x.multi && !one }, (votes) => { openCouncil(); if (!st.now) return; if (votes) { if (one) { m().ideas[0].n = votes[0]; m().kept["-"] = votes[1]; } else m().ideas.forEach((v, i) => (v.n = votes[i] ?? 0)); save(); } draw(); focus(); });
}
function act(b: HTMLElement) {
  if (busy) return; const d = b.dataset, x = m(), was = sure; sure = "";
  if (d.step) { to(Number(d.step)); return; } if (d.role) { role = d.role as "chair"; draw(); return; } if (d.kid) { x[role as "chair"] = Number(d.kid); if (x.chair === x.clerk) x[role === "chair" ? "clerk" : "chair"] = 0; role = ""; save(); draw(); return; }
  if (d.draw) { lots(d.draw as "chair"); return; } if (d.nth) { x.n = Math.max(1, x.n + Number(d.nth)); st.n = x.n; save(); draw(); ui.querySelector<HTMLElement>(`[data-nth="${d.nth}"]`)?.focus(); return; }
  if (d.note) { toBoard(st.log[Number(d.note)]); return; } if (d.dellog) { const k = `log${d.dellog}`; if (was === k) { st.log.splice(Number(d.dellog), 1); save(); } else sure = k; draw(); ui.querySelector<HTMLElement>(`[data-dellog="${d.dellog}"]`)?.focus(); return; }
  if (d.kept) { const [n, v] = d.kept.split(":"); if (x.kept[n] === Number(v)) delete x.kept[n]; else { x.kept[n] = Number(v); play([[[784, 659, 523][Number(v)], 0, 0.14]]); } save(); draw(); ui.querySelector<HTMLElement>(`[data-kept="${d.kept}"]`)?.focus(); return; }
  if (d.topic) { x.topic = d.topic; save(); draw(); ui.querySelector<HTMLElement>('[data-do="next"]')?.focus(); return; } if (d.unbox) { st.box.splice(Number(d.unbox), 1); save(); draw(); return; }
  if (d.delidea) { add(); x.ideas.splice(Number(d.delidea), 1); save(); draw(); ui.querySelector<HTMLElement>(".cn-new")?.focus(); return; }
  if (d.vote) { const i = Number(d.vote.slice(1)), up = d.vote[0] === "+" ? 1 : -1; if (solo()) { if (i) x.kept["-"] = Math.max(0, no() + up); else x.ideas[0].n = Math.max(0, x.ideas[0].n + up); } else x.ideas[i].n = Math.max(0, x.ideas[i].n + up); if (up > 0) play([[600 + i * 70, 0, 0.08]]); save(); tally(); return; }
  if (d.pick) { const i = Number(d.pick); x.pick = x.pick.includes(i) ? x.pick.filter((v) => v !== i) : [...x.pick, i].sort((p, q) => p - q); phrase(); save(); draw(); ui.querySelector<HTMLElement>(`[data-pick="${i}"]`)?.focus(); return; } if (d.until) { x.until = d.until; save(); draw(); ui.querySelector<HTMLElement>(`[data-until="${d.until}"]`)?.focus(); return; }
  switch (d.do) {
    case "close": g.close(); return; case "norole": role = ""; draw(); return; case "prev": to(x.at - 1); return; case "next": forward(); return;
    case "keep": st.box = [x.topic.trim(), ...st.box.filter((t) => t !== x.topic.trim())].slice(0, 12); x.topic = ""; save(); draw(); ui.querySelector<HTMLElement>(".cn-topic")?.focus(); return;
    case "addidea": { const ok = add(); save(); if (ok) { play([[784, 0, 0.09]]); draw(); } ui.querySelector<HTMLElement>(".cn-new")?.focus(); return; } case "talk": left = left ? 0 : TALK; until = Date.now() + TALK * 1000; talk(); return;
    case "multi": x.multi = !x.multi; save(); draw(); ui.querySelector<HTMLElement>('[data-do="multi"]')?.focus(); return; case "zero": x.ideas.forEach((v) => (v.n = 0)); delete x.kept["-"]; save(); tally(); return; case "qr": ask(); return;
    case "wipe": void askConfirm("지금까지 적은 안건과 의견이 지워져요. 지난 회의록은 그대로 남아요.", { title: "이 회의를 그만둘까요?", ok: "그만두기", danger: true }).then((yes) => { if (!yes || !g.isOpen || over) return; st.now = fresh(); role = ""; save(); draw(); }); return;
  }
}
/** 큰 단추. 휴대폰 리모컨의 '다음' 도 이것 */
function forward() { if (busy || stuck() && !(m().at === 3 && add())) return; const x = m(); if (over) { toBoard(over); return; } if (x.at === 0) bang(() => to(1)); else if (x.at === 6) bang(finish); else to(x.at + 1); }
/** 뽑기: 지난 세 번 안에 한 사람은 빼고 */
function lots(k: "chair" | "clerk") {
  const x = m(), other = k === "chair" ? x.clerk : x.chair, late = new Set(st.log.slice(-3).map((p) => p[k])), all = everyone().filter((p) => p.n !== other && p.n !== x[k]), a = all.filter((p) => !late.has(p.name)), from = a.length ? a : all; if (!from.length) return;
  const end = from[Math.floor(Math.random() * from.length)].n; if (calm()) { x[k] = end; save(); draw(); return; } busy = true; let i = 0;
  const spin = () => { if (!g.isOpen) { busy = false; return; } x[k] = i < 9 ? from[Math.floor(Math.random() * from.length)].n : end; play([[i < 9 ? 520 + i * 30 : 1047, 0, i < 9 ? 0.05 : 0.3]]); draw(); if (i++ < 9) window.setTimeout(spin, 60 + i * 14); else { busy = false; save(); ui.querySelector<HTMLElement>(`[data-draw="${k}"]`)?.focus(); } }; spin();
}
function talk() { const b = ui.querySelector(".cn-talk"); if (!b) return; b.classList.toggle("is-on", left > 0); b.querySelector("span")!.textContent = left ? `짝과 이야기 ${left}초` : "짝과 1분 이야기하기"; }
function typed(e: Event) {
  const t = e.target as HTMLInputElement, x = m(), v = t.value.replace(/\n/g, " "); if (t.classList.contains("cn-topic")) x.topic = v; else if (t.classList.contains("cn-what")) x.what = v; else if (t.dataset.idea) x.ideas[Number(t.dataset.idea)].t = v; else return; save(); light();
}
function key(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement; if (e.key !== "Enter" || e.isComposing || !t.matches("input, textarea")) return false;
  if (t.classList.contains("cn-new")) ui.querySelector<HTMLElement>('[data-do="addidea"]')?.click(); else if (t.dataset.idea) ui.querySelector<HTMLElement>(`[data-idea="${Number(t.dataset.idea) + 1}"], .cn-new`)?.focus(); else ui.querySelector<HTMLElement>('[data-do="next"]:not(:disabled)')?.focus(); return true;
}
export function openCouncil() { g.open(); }
/** 휴대폰 리모컨 (3.15.0): 지금 차례와, 앞뒤로 넘기기. 칠판에서 적을 것이 남아 넘어가지 못하면 false */
export const councilNow = () => (g?.isOpen && st.now ? { at: st.now.at, over: !!over } : null);
export function councilDo(on: boolean): boolean { if (!g.isOpen || busy) return false; const was = `${m().at}${!!over}`; if (on) forward(); else if (!over && m().at) to(m().at - 1); return busy || !g.isOpen || `${m().at}${!!over}` !== was; }
export function initCouncil() {
  g = new Stage("council", "학급 회의 진행판", {
    plain: true, still: () => true, draw: () => undefined, act, key, esc: () => { if (role) { role = ""; draw(); } else g.close(); },
    open: () => { st = load(); over = null; role = ""; sure = ""; left = 0; busy = false; if (!st.now) st.now = fresh(); draw(); focus(); },
    close: () => { if (!over && st.now) { add(); if (!began()) st.now = null; save(); } left = 0; },
  }); ui = g.ui; st = load(); ui.addEventListener("input", typed);
  onTick(() => { if (!g.isOpen || !left) return; left = Math.max(0, Math.ceil((until - Date.now()) / 1000)); talk(); if (!left) play([[1047, 0, 0.5], [1319, 0.3, 0.6]]); });
}
declare global { interface Window { council: { open: typeof openCouncil; close: () => void; next: () => void; prev: () => void; peek: () => unknown } } }
window.council = { open: openCouncil, close: () => g.close(), next: () => void councilDo(true), prev: () => void councilDo(false), peek: () => ({ open: g.isOpen, busy, at: st.now?.at ?? 0, over: !!over, now: st.now, log: st.log, box: st.box, n: st.n }) };
