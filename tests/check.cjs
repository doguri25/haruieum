// 브라우저 회귀 검사 (3.4.0). 개발 서버를 켠 뒤:  npx vite --port 1420  →  node tests/check.cjs [묶음 이름]
// Playwright 와 Chromium 이 설치된 PC 에서 실행. 묶음마다 새 브라우저 문맥을 쓰고 함께 돌림 (1분 안쪽)
const { chromium } = require('playwright');
const URL = process.env.SB_URL || 'http://localhost:1420/';
const only = process.argv[2];
let fails = 0, passes = 0;
const groups = {};
const MON = '2026-11-23T'; // 월요일

async function open(browser, { at = MON + '08:00:00', seed = {}, w = 1280, h = 720, ctx = {} } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'Asia/Seoul', locale: 'ko-KR', ...ctx });
  const p = await c.newPage(); p.errs = []; p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => p.errs.push(String(e))); p.on('dialog', (d) => d.accept());
  await p.addInitScript((s) => { if (!sessionStorage.__seed) { sessionStorage.__seed = 1; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } }, seed);
  await p.clock.install({ time: new Date(at + '+09:00') });
  await p.goto(URL, { waitUntil: 'networkidle' }); await p.clock.runFor(2500);
  return p;
}
const alarm = (p) => p.evaluate(() => ({ on: document.getElementById('modal-alarm').classList.contains('active'), t: document.getElementById('alarm-title').innerText, m: document.getElementById('alarm-message').innerText }));

groups.start = async (b, ok) => {
  const p = await open(b, { at: MON + '10:50:00' });
  const r = await p.evaluate(() => ({ dock: document.querySelectorAll('.sb-dock-item').length, slots: document.querySelectorAll('.timetable-slot').length, live: document.getElementById('sb-live-title').textContent, now: [...document.querySelector('.sb-now').children].length, w: [...document.querySelectorAll('#sb-widgets [data-widget]')].filter((e) => !e.hidden).map((e) => e.dataset.widget).join(), act: [...document.querySelectorAll('.timetable-slot.bg-brand-500 .slot-name')].map((e) => e.textContent).join(), fs: getComputedStyle(document.documentElement).getPropertyValue('--sb-fs').trim() }));
  ok('시작: 도구 14 · 시간표 7칸 · 지금 3교시 · 위젯 기본 3개 · 글자 크게', r.dock === 14 && r.slots === 7 && /3교시/.test(r.live) && r.now === 2 && r.w === 'lunch,memo,timer' && r.act === '3교시' && r.fs === '1.15', r);
  const bad = await p.evaluate(() => { const miss = new Set(); document.querySelectorAll('*').forEach((e) => { for (const a of ['onclick', 'onchange', 'oninput']) { const v = e.getAttribute(a); if (!v) continue; const m = v.match(/^\s*(?:window\.)?([A-Za-z_$][\w$]*(?:\.[\w$]+)*)\s*\(/); if (m && typeof m[1].split('.').reduce((o, k) => o?.[k], window) !== 'function' && !/^(document|if|event)/.test(m[1])) miss.add(m[1]); } }); const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return { miss: [...miss], dup: ids.filter((x, i) => ids.indexOf(x) !== i) }; });
  ok('모든 버튼의 기능이 있음, 겹친 id 없음', !bad.miss.length && !bad.dup.length, bad);
  const modals = await p.evaluate(() => [...document.querySelectorAll('.modal')].map((m) => m.id));
  const stuck = [];
  for (const id of modals.filter((x) => x !== 'modal-alarm')) { await p.evaluate((id) => document.getElementById(id).classList.add('active'), id); await p.clock.runFor(100); await p.evaluate((id) => closeModal(id), id); await p.clock.runFor(500); if (await p.evaluate((id) => document.getElementById(id).matches('.active,.closing'), id)) stuck.push(id); }
  ok(`창 ${modals.length}개 열고 닫힘`, !stuck.length, stuck);
  ok('시작 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.bells = async (b, ok) => {
  const seed = { smartBoardStartOffset: '0', smartBoardEndOffset: '0', smartBoardVolume: '0' };
  const p = await open(b, { at: MON + '08:59:50', seed });
  const seen = [];
  for (let i = 0; i < 6 * 60 + 5; i++) { await p.clock.fastForward(60000); const a = await alarm(p); const hm = await p.evaluate(() => new Date().toTimeString().slice(0, 5)); if (a.on) { seen.push(hm + ' ' + a.t); await p.evaluate(() => closeAlarm()); } }
  const want = ['09:00 1교시 시작!', '09:40 1교시 종료!', '09:50 2교시 시작!', '10:30 2교시 종료!', '10:40 3교시 시작!', '11:20 3교시 종료!', '11:30 4교시 시작!', '12:10 점심시간!', '13:00 5교시 시작!', '13:40 5교시 종료!', '13:50 6교시 시작!', '14:30 오늘 하루 끝!'];
  ok('월요일 하루 종이 제시간에 한 번씩', JSON.stringify(seen) === JSON.stringify(want), seen);
  ok('종 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.alarms = async (b, ok) => {
  let p = await open(b, { at: MON + '10:29:50', seed: { smartBoardEndOffset: '0', smartBoardVolume: '0', smartBoardCustomAlarmEnabled: 'true', smartBoardCustomAlarmTime: '10:30', smartBoardCustomAlarmMsg: '우유 마시기', smartBoardCustomAlarmFreq: 'once' } });
  await p.clock.runFor(15000); let a = await alarm(p);
  ok('수업 종과 같은 분의 지정 알람은 함께 나옴', a.on && /2교시 종료/.test(a.t) && /우유/.test(a.m), a);
  const mus = (p) => p.evaluate(() => ({ cd: document.getElementById('alarm-countdown').innerText, osc: window.__osc || 0 }));
  const osc = (p) => p.evaluate(() => { const o = AudioContext.prototype.createOscillator; window.__osc = 0; AudioContext.prototype.createOscillator = function () { window.__osc++; return o.call(this); }; });
  p = await open(b, { at: MON + '10:29:50', seed: { smartBoardEndOffset: '0', smartBoardCustomAlarmEnabled: 'true', smartBoardCustomAlarmTime: '10:30', smartBoardCustomAlarmMsg: '우유', smartBoardCustomAlarmFreq: 'daily' } }); await osc(p); await p.clock.runFor(15000); let m = await mus(p); ok('종과 겹친 지정 알람도 음악이 나옴', m.osc > 5, m);
  p = await open(b, { at: MON + '14:29:50', seed: { smartBoardEndOffset: '0', smartBoardVolume: '0', smartBoardLeaveWorkEnabled: 'true', smartBoardLeaveWorkTime: '14:30', smartBoardLeaveWorkPopupEnabled: 'true', smartBoardLeaveWorkPopupDuration: 'manual' } }); await p.clock.runFor(150000); a = await alarm(p); ok("종과 겹쳐도 '직접 닫기' 퇴근 안내는 열려 있음", a.on && /수고/.test(a.m), a);
  p = await open(b, { at: '2026-11-28T08:59:50', seed: { smartBoardVolume: '0' } }); await p.clock.runFor(120000); a = await alarm(p); ok('토요일에는 종이 울리지 않음', !a.on, a);
  p = await open(b, { at: MON + '09:10:00' });
  await p.evaluate(() => { toggleTimerPopup(); addTimerTime(60); toggleTimer(); }); await p.clock.runFor(20000);
  let s = await p.evaluate(() => ({ st: getTimerState(), w: document.getElementById('sb-wt-time').textContent, d: document.getElementById('timer-display').textContent }));
  ok('타이머 창과 위젯이 같은 시간', s.st.running && s.w === s.d && s.st.remaining <= 41 && s.st.remaining >= 39, s);
  await p.clock.runFor(45000); a = await alarm(p); ok('타이머가 끝나면 알림', a.on && /타이머/.test(a.t), a);
  ok('알람 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.board = async (b, ok) => {
  const p = await open(b, { seed: { smartBoardSavedData: JSON.stringify([{ id: 1, title: '[판서] x', date: 'd', content: '<p>안녕</p><noscript><!--</noscript><img src=x onerror="window.__xss=1">--></noscript>' }]) } });
  await p.evaluate(() => boardEditor.setHTML('')); await p.click('.ProseMirror'); await p.clock.runFor(100); await p.keyboard.type('첫 줄'); await p.keyboard.press('Enter'); await p.keyboard.type('둘째 줄'); await p.clock.runFor(800);
  await p.click('#seg-notice'); await p.clock.runFor(700); await p.click('.ProseMirror'); await p.keyboard.type('알림 내용'); await p.clock.runFor(800);
  await p.click('#seg-board'); await p.clock.runFor(700);
  let r = await p.evaluate(() => ({ h: boardEditor.getHTML(), n: localStorage.getItem('smartBoardCurrentNotice') }));
  ok('판서와 알림장이 따로 저장되고 돌아오면 그대로', /첫 줄/.test(r.h) && /둘째 줄/.test(r.h) && !/알림/.test(r.h) && /알림 내용/.test(r.n), r);
  await p.click('#seg-notice'); await p.click('#seg-board'); await p.clock.runFor(1500); ok('빠르게 두 번 누르면 마지막에 누른 쪽', await p.evaluate(() => getBoardMode()) === 'board');
  await p.evaluate(() => viewSavedBoard(1)); await p.waitForTimeout(200); r = await p.evaluate(() => ({ x: window.__xss, t: document.getElementById('viewer-content').textContent.trim() })); ok('기록 보기: 숨긴 코드 실행 안 됨', !r.x && /안녕/.test(r.t), r);
  await p.evaluate(() => closeModal('modal-board-viewer')); await p.clock.runFor(400);
  await p.click('.ProseMirror p'); await p.keyboard.press('Control+a'); await p.click('#board-colors button:nth-child(2)'); let h = await p.evaluate(() => boardEditor.getHTML()); const red = /color: ?(#ef4444|rgb\(239, 68, 68\))/.test(h);
  await p.click('#board-colors button:nth-child(1)'); h = await p.evaluate(() => boardEditor.getHTML()); ok("빨강을 칠하고 '기본 색'을 누르면 색이 지워짐", red && !/color:/.test(h), h.slice(0, 160));
  await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); ok('다시 켜도 판서가 그대로', /둘째 줄/.test(await p.evaluate(() => boardEditor.getHTML())));
  ok('판서 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.table = async (b, ok) => {
  const st = (p) => p.evaluate(() => ({ tables: document.querySelectorAll('.ProseMirror table').length, rows: document.querySelectorAll('.ProseMirror tr').length, cols: document.querySelector('.ProseMirror tr')?.children.length || 0, sel: document.querySelectorAll('.ProseMirror .selectedCell').length, bar: !document.getElementById('table-action-toolbar').classList.contains('hidden'), whole: document.getElementById('table-action-toolbar').dataset.whole }));
  const box = (p) => p.evaluate(() => { const r = document.querySelector('.ProseMirror table').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
  const make = (p) => p.evaluate(() => { boardEditor.setHTML('<p>앞 줄</p>'); boardEditor.focus(); boardEditor.insertTable(3, 3); });
  let p = await open(b); const tick = async () => { await p.clock.runFor(300); await p.waitForTimeout(60); };
  await make(p); await tick(); const miss = [];
  for (const [n, f] of [['왼쪽', (q) => [q.l, q.t + q.h / 2]], ['위', (q) => [q.l + q.w / 2, q.t]], ['아래', (q) => [q.l + q.w / 2, q.b]], ['오른쪽', (q) => [q.r, q.t + q.h / 3]]]) { await p.evaluate(() => boardEditor.table.close()); await tick(); const [x, y] = f(await box(p)); await p.mouse.move(x, y); await p.mouse.click(x, y); await tick(); const s = await st(p); if (s.sel !== 9 || s.whole !== 'true' || !s.bar) miss.push(n, s); }
  ok('표 테두리 네 쪽 모두 누르면 표 전체 선택', !miss.length, miss);
  await p.keyboard.press('Delete'); await tick(); let s = await st(p); ok('Delete 로 표 삭제, 앞 글씨는 남음', !s.tables && !s.bar && /앞 줄/.test(await p.evaluate(() => boardEditor.getHTML())), s);
  await p.keyboard.press('Control+z'); await tick(); let q = await box(p); await p.mouse.click(q.l, q.t + 20); await tick(); await p.click('.sb-tb-del'); await tick(); s = await st(p); ok('되돌린 뒤 표 삭제 버튼', !s.tables, s);
  await make(p); await tick(); q = await box(p); await p.mouse.click(q.l + q.w / 2, q.t + q.h / 2); await tick(); await p.click('text=줄 추가'); await p.click('text=칸 추가'); await tick(); const a = await st(p); await p.click('text=줄 지우기'); await tick(); await p.click('text=칸 지우기'); await tick(); s = await st(p); ok('칸 안: 줄·칸 추가와 지우기', a.rows === 4 && a.cols === 4 && s.rows === 3 && s.cols === 3 && s.sel === 0, [a, s]);
  await p.evaluate(() => { boardEditor.setHTML('<table><tbody><tr><td><p>a</p></td></tr></tbody></table><p></p>'); }); await tick(); await p.click('.ProseMirror > p'); await p.keyboard.press('Backspace'); await tick(); s = await st(p); await p.keyboard.press('Backspace'); await tick(); ok('표 바로 아래에서 Backspace 두 번이면 삭제', s.whole === 'true' && !(await st(p)).tables, s);
  await make(p); await tick(); await p.evaluate(() => openSettingsModal()); await tick(); ok('표 도구가 설정 창 위로 나오지 않음', await p.evaluate(() => { const r = document.getElementById('table-action-toolbar').getBoundingClientRect(); return !document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('#table-action-toolbar'); }));
  ok('표 묶음 오류 없음', !p.errs.length, p.errs);
  p = await open(b, { ctx: { hasTouch: true } }); await make(p); await p.evaluate(() => boardEditor.table.close()); await tick(); q = await box(p); await p.touchscreen.tap(q.l - 14, q.t + q.h / 2); await tick(); s = await st(p); ok('손가락: 테두리 근처를 눌러 선택', s.sel === 9 && s.whole === 'true', s);
};
// 테마가 많아 반씩 나눠 두 묶음이 함께 봄
const themeFit = async (p, ok, half) => {
  await p.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' });
  const bad = [];
  const ids = await p.evaluate(() => [...document.querySelectorAll('#skin-cards .skin-card')].map((e) => e.getAttribute('onclick').match(/'(.+)'/)[1])); ok(`테마 고르는 카드 21개 (${half + 1}/2)`, ids.length === 21, ids);
  for (const id of ids.filter((_, i) => i % 2 === half)) for (const [w, h] of [[960, 540], [1280, 720], [1920, 1080]]) for (const rev of [false, true]) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(([id, rev]) => { window.skins.apply(id); window.fontScale.set(rev ? 'xlarge' : 'large'); document.getElementById('main-layout-container').classList.toggle('flex-row-reverse', rev); document.getElementById('right-layout-container').classList.toggle('sb-dock-top', rev); }, [id, rev]); await p.clock.runFor(400);
    const r = await p.evaluate(() => { const o = []; const W = innerWidth, H = innerHeight; const inside = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= W + 1 && r.top >= -1 && r.bottom <= H + 1; };
      document.querySelectorAll('.sb-dock-item').forEach((e) => { if (!inside(e)) o.push('도구 밖 ' + e.textContent.trim()); });
      document.querySelectorAll('.timetable-slot').forEach((s) => { const a = s.getBoundingClientRect(), c = s.querySelector('.slot-subject').getBoundingClientRect(); if (c.right > a.right + 1) o.push('과목 칸 밖'); });
      const tb = document.getElementById('notepad-toolbar').getBoundingClientRect(), bd = document.getElementById('sb-board').getBoundingClientRect(); if (tb.left < bd.left - 1 || tb.right > bd.right + 1 || tb.bottom > bd.bottom + 1) o.push('판서 도구 밖'); if (bd.width < W * 0.4) o.push('판이 좁음'); if (document.documentElement.scrollWidth > W + 1) o.push('가로 스크롤');
      const side = document.documentElement.dataset.shape === 'line' ? 'top' : 'left'; const others = [...document.querySelectorAll('.timetable-slot:not(.bg-brand-500) .slot-subject')].map((e) => Math.round(e.getBoundingClientRect()[side])); if (Math.max(...others) - Math.min(...others) > 1) o.push('과목 칸이 삐뚤 ' + (Math.max(...others) - Math.min(...others))); return [...new Set(o)]; });
    if (r.length) bad.push(`${id} ${w} ${rev ? '아주 크게·반대' : '크게'}: ${r.join(', ')}`);
  }
  ok(`모든 테마 × 화면 3가지 × 배치 2가지: 넘침 없음 (${half + 1}/2)`, !bad.length, bad);
};
groups.themes2 = async (b, ok) => { const p = await open(b, { at: MON + '10:50:00' }); await themeFit(p, ok, 1);
  await p.setViewportSize({ width: 1280, height: 720 }); await p.evaluate(() => { window.fontScale.set('large'); document.getElementById('main-layout-container').classList.remove('flex-row-reverse'); document.getElementById('right-layout-container').classList.remove('sb-dock-top'); window.widgets.set(['lunch', 'memo', 'timer']); });
  const place = async (id) => { await p.evaluate((id) => window.skins.apply(id), id); await p.clock.runFor(400); return p.evaluate(() => { const q = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width }; }; return { shape: document.documentElement.dataset.shape, board: q('#sb-board'), tt: q('.sb-tt'), now: q('.sb-now'), wid: q('#sb-widgets'), dock: q('#sb-dock-inner'), font: getComputedStyle(document.querySelector('.sb-now-date')).fontFamily }; }); };
  let r = await place('metro'); ok('노선도: 시간표가 판서 위에 가로로, 판서가 가장 넓음', r.shape === 'line' && r.tt.b <= r.board.t && r.tt.w > 900 && r.board.w > 1000 && /Do Hyeon/.test(r.font), r);
  const blank = await p.evaluate(() => { const e = document.querySelector('.timetable-slot:last-child .slot-subject'), v = e.value; e.value = ''; updateSubjectFast(6, e); const typed = getComputedStyle(e).backgroundColor; renderTimetable(); const n = document.querySelector('.timetable-slot:last-child .slot-subject'), first = getComputedStyle(n).backgroundColor; n.value = v; updateSubjectFast(6, n); return [typed, first]; }); ok('노선도: 과목이 빈 교시도 칸이 보임', blank.every((c) => c !== 'rgb(255, 255, 255)' && !/, 0\)$/.test(c)), blank);
  r = await place('pixel'); ok('픽셀 모험: 시계는 위젯 위, 시간표는 반대쪽', r.shape === 'pixel' && r.now.l > r.board.r && r.now.b <= r.wid.t + 8 && r.tt.r < r.board.l && /Galmuri/.test(r.font), r);
  r = await place('tray'); ok('급식판: 위젯이 판서 아래 가로로', r.shape === 'tray' && r.wid.t >= r.board.b && r.wid.w > 800, r);
  r = await place('hanok'); const up = r.dock.b <= r.board.t; await p.evaluate(() => document.getElementById('right-layout-container').classList.add('sb-dock-top')); r = await place('hanok'); ok('한옥: 도구가 처마 밑, 위치를 바꾸면 마루로', r.shape === 'hanok' && up && r.dock.t >= r.board.b, r);
  await p.click('#btn-focus'); await p.clock.runFor(400); const f = []; for (const id of ['metro', 'pixel', 'tray', 'hanok']) { r = await place(id); if (r.tt.w || r.wid.w || r.board.w < 1200) f.push([id, r.board.w, r.tt.w]); } ok('새 테마 집중 모드: 판서만 가득', !f.length, f); await p.click('#btn-focus-exit');
  ok('테마 묶음 2 오류 없음', !p.errs.length, p.errs); };
groups.themes = async (b, ok) => {
  const p = await open(b, { at: MON + '10:50:00' }); await themeFit(p, ok, 0);
  await p.evaluate(() => window.shell.toggleQuick(true)); await p.click('#qs-shapes [data-skin-id="rail"]'); await p.clock.runFor(300);
  const r = await p.evaluate(() => ({ ...document.documentElement.dataset, brand: document.body.dataset.theme, col: getComputedStyle(document.getElementById('sb-dock-inner')).flexDirection }));
  ok('빠른 설정에서 옆줄 테마로 바꾸면 도구가 세로로', r.shape === 'rail' && r.skin === 'rail' && r.brand === 'lake' && r.col === 'column', r);
  await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); ok('다시 켜도 테마 유지', await p.evaluate(() => document.documentElement.dataset.shape) === 'rail');
  await p.evaluate(() => window.skins.apply('aurora')); ok('오로라로 되돌아옴', await p.evaluate(() => document.documentElement.dataset.shape) === 'dock');
  ok('테마 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.shell = async (b, ok) => {
  const p = await open(b, { at: MON + '10:50:00' });
  await p.fill('#sb-memo-text', '우산 챙기기'); await p.clock.runFor(900);
  await p.evaluate(() => window.widgets.set(['memo', 'events'])); await p.clock.runFor(300);
  await p.click('#btn-activities'); await p.clock.runFor(400); await p.fill('#sb-ov-input', '타이머'); await p.keyboard.press('Enter'); await p.clock.runFor(500);
  let r = await p.evaluate(() => ({ ov: document.getElementById('sb-overview').hidden, t: !document.getElementById('floating-timer').classList.contains('hidden') })); ok('모든 도구에서 검색 → Enter → 타이머', r.ov && r.t, r);
  await p.click('#btn-activities'); await p.clock.runFor(300); await p.fill('#sb-ov-input', '타이머'); await p.keyboard.press('Enter'); await p.clock.runFor(500); ok('이미 열린 타이머를 다시 골라도 닫히지 않음', await p.evaluate(() => !document.getElementById('floating-timer').classList.contains('hidden')));
  const w0 = await p.evaluate(() => document.getElementById('sb-board').offsetWidth); await p.click('#btn-focus'); await p.clock.runFor(400); r = await p.evaluate(() => ({ w: document.getElementById('sb-board').offsetWidth, d: getComputedStyle(document.getElementById('sb-dock')).display })); ok('집중 모드', r.w > w0 && r.d === 'none', r); await p.click('#btn-focus-exit'); await p.clock.runFor(300);
  await p.fill('.timetable-slot:nth-child(1) .slot-subject', '창체'); await p.keyboard.press('Tab'); await p.clock.runFor(600);
  await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000);
  r = await p.evaluate(() => ({ memo: document.getElementById('sb-memo-text').value, w: [...document.querySelectorAll('#sb-widgets [data-widget]')].filter((e) => !e.hidden).map((e) => e.dataset.widget).join(), s: document.querySelector('.slot-subject').value })); ok('다시 켜도 메모·위젯·오늘 과목 유지', r.memo === '우산 챙기기' && r.w === 'memo,events' && r.s === '창체', r);
  ok('화면 뼈대 묶음 오류 없음', !p.errs.length, p.errs);
};

groups.windows = async (b, ok) => {
  const p = await open(b); await p.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation-duration:.001s!important}' });
  const bad = []; const ids = await p.evaluate(() => [...document.querySelectorAll('.modal')].map((m) => m.id));
  for (const [w, h, fs] of [[1920, 1080, 'large'], [1920, 1080, 'xlarge'], [1097, 617, 'large'], [960, 540, 'xlarge']]) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((f) => window.fontScale.set(f), fs); await p.clock.runFor(200);
    for (const id of [...ids, 'sb-quick']) {
      await p.evaluate((id) => { ({ 'modal-lunch': () => openLunchModal(), 'modal-calendar': () => openCalendar(), 'modal-settings': () => openSettingsModal(), 'modal-alarm-settings': () => openAlarmSettingsModal(), 'modal-tool-settings': () => openToolSettings(), 'sb-quick': () => window.shell.toggleQuick(true) }[id] || (() => document.getElementById(id).classList.add('active')))(); }, id); await p.clock.runFor(250);
      const r = await p.evaluate((id) => { const m = document.getElementById(id), box = (id === 'sb-quick' ? m : m.firstElementChild).getBoundingClientRect(); const o = []; if (box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom > innerHeight + 1) o.push('창이 화면 밖'); m.querySelectorAll('button,select,input,label').forEach((e) => { const q = e.getBoundingClientRect(); if (q.width && (q.right > box.right + 1 || q.left < box.left - 1)) o.push((e.id || e.textContent.trim().slice(0, 12)) + ' ' + Math.round(q.right - box.right)); }); return o; }, id);
      if (r.length) bad.push(`${w} ${fs} ${id}: ${r.join(', ')}`); await p.evaluate((id) => { if (id === 'sb-quick') window.shell.toggleQuick(false); else document.getElementById(id).classList.remove('active', 'closing'); }, id);
    }
  }
  ok('모든 창 × 화면·글자 크기 4가지: 버튼이 창 밖으로 나가지 않음', !bad.length, bad);
  await p.setViewportSize({ width: 1920, height: 1080 }); await p.evaluate(() => { window.fontScale.set('large'); toggleTimerPopup(); }); await p.clock.runFor(600);
  for (let i = 0; i < 4; i++) { const g = await (await p.$('#floating-timer .sb-resize-grip')).boundingBox(); const x = g.x + g.width / 2, y = g.y + g.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 500, y + 300, { steps: 6 }); await p.mouse.up(); await p.clock.runFor(100); }
  const r = await p.evaluate(() => { const e = document.getElementById('floating-timer'), q = e.getBoundingClientRect(); return { s: +/scale\(([\d.]+)/.exec(e.style.transform)[1], in: q.left >= -1 && q.top >= -1 && q.right <= innerWidth + 1 && q.bottom <= innerHeight + 1 }; });
  ok('타이머를 거듭 끌면 화면 가득까지 커지고 화면 안에 있음', r.s > 2 && r.in, r);
  ok('창 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.teacher = async (b, ok) => {
  let p = await open(b, { w: 1920, h: 1080 });
  await p.evaluate(() => boardEditor.setHTML('')); await p.click('.ProseMirror'); await p.clock.runFor(100); await p.keyboard.type('이름        점수'); await p.keyboard.press('Enter'); await p.keyboard.press('Tab'); await p.keyboard.type('들여쓰기'); await p.clock.runFor(900);
  await p.click('#seg-notice'); await p.clock.runFor(700); await p.click('#seg-board'); await p.clock.runFor(700); let h = await p.evaluate(() => boardEditor.getHTML()); ok('여러 칸 띄운 글씨와 Tab 들여쓰기가 판서↔알림장을 오가도 그대로', /이름        점수/.test(h) && /<p>    들여쓰기/.test(h), h);
  await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); ok('다시 켜도 그대로', /이름        점수/.test(await p.evaluate(() => boardEditor.getHTML())));
  await p.evaluate(() => boardEditor.setHTML('\n  <p>옛 기록</p>\n  <p>둘째</p>\n')); ok('줄바꿈이 섞인 옛 기록도 빈 줄이 생기지 않음', await p.evaluate(() => boardEditor.getHTML()) === '<p>옛 기록</p><p>둘째</p>', await p.evaluate(() => boardEditor.getHTML()));
  await p.click('.ProseMirror'); await p.keyboard.press('Control+End'); for (let i = 0; i < 24; i++) await p.keyboard.press('Enter'); await p.keyboard.type('지금 쓰는 줄'); await p.clock.runFor(300);
  let r = await p.evaluate(() => ({ line: getSelection().getRangeAt(0).getBoundingClientRect().bottom, tool: document.getElementById('notepad-toolbar').getBoundingClientRect().top })); ok('길게 써도 지금 줄이 판서 도구 위에 보임', r.line > 0 && r.line <= r.tool, r);
  const dbl = []; for (const [sel, id] of [['#btn-tool-qr', 'modal-qr'], ['#btn-tool-picker', 'modal-picker-result'], ['#btn-tool-lunch', 'modal-lunch']]) { await p.dblclick(sel); await p.clock.runFor(500); if (!await p.evaluate((id) => document.getElementById(id).classList.contains('active'), id)) dbl.push(id); await p.evaluate((id) => closeModal(id), id); await p.clock.runFor(400); }
  await p.dblclick('#btn-tool-timer'); await p.clock.runFor(500); if (await p.evaluate(() => document.getElementById('floating-timer').classList.contains('hidden'))) dbl.push('timer'); await p.dblclick('#btn-dock-overview'); await p.clock.runFor(500); if (await p.evaluate(() => document.getElementById('sb-overview').hidden)) dbl.push('overview'); ok('도구를 두 번 눌러도 열린 채로 있음', !dbl.length, dbl);
  ok('선생님 묶음 1 오류 없음', !p.errs.length, p.errs);
  const names = Array(35).fill('').map((_, i) => (i < 28 && i !== 6 ? '학생' + (i + 1) : ''));
  p = await open(b, { seed: { smartBoardStudentNames: names, smartBoardMaxPicker: '25', smartBoardVolume: '0' } });
  r = await p.evaluate(() => { const s = new Set(); for (let i = 0; i < 900; i++) { pickRandomNumber(); s.add(document.getElementById('picker-result-text').innerText.replace(/\s+/g, ' ')); } return [...s]; }); ok('뽑기: 28번까지 모두 나오고 빈 7번은 안 나옴', r.length === 27 && r.some((x) => /학생28/.test(x)) && r.every((x) => /학생/.test(x)), r.length);
  const pk = () => p.evaluate(() => ({ name: document.getElementById('picker-result-text').innerText.replace(/\\s+/g, ' '), count: document.getElementById('picker-count').textContent, prog: !document.getElementById('picker-progress').hidden, note: !document.getElementById('picker-note').hidden }));
  await p.evaluate(() => { resetPicked(); closeModal('modal-picker-result'); }); await p.clock.runFor(400); await p.click('#btn-tool-picker'); await p.clock.runFor(700); const seq = [await pk()]; for (let i = 1; i < 27; i++) { await p.evaluate(() => document.getElementById('picker-next').click()); seq.push(await pk()); }
  ok('중복 없이: 27번 뽑으면 27명이 한 번씩, 끝나면 안내', new Set(seq.map((x) => x.name)).size === 27 && seq[0].count === '1 / 27명' && seq[26].count === '27 / 27명' && seq[26].note && !seq[25].note, seq.slice(-2));
  await p.click('#picker-next'); r = await pk(); ok('다음은 처음부터, 방금 뽑힌 사람이 연달아 나오지 않음', r.count === '1 / 27명' && !r.note && r.name !== seq[26].name, r);
  await p.click('#picker-next'); await p.clock.runFor(900); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); await p.click('#btn-tool-picker'); await p.clock.runFor(700); r = await pk(); ok('앱을 다시 켜도 이어서 뽑음', r.count === '3 / 27명', r);
  await p.click('#picker-reset'); r = await pk(); const nx = await p.evaluate(() => document.getElementById('picker-next').textContent); await p.click('#picker-next'); ok('처음부터 버튼', r.count === '0 / 27명' && nx === '뽑기' && (await pk()).count === '1 / 27명', r);
  await p.click('#picker-norepeat'); r = await pk(); const rep = await p.evaluate(() => { const s = []; for (let i = 0; i < 60; i++) { pickRandomNumber(); s.push(document.getElementById('picker-result-text').innerText); } return new Set(s).size; }); await p.click('#picker-norepeat'); const back = await pk(); ok('끄면 예전처럼 아무나, 다시 켜면 지금 보이는 사람부터 뺌', !r.prog && rep < 60 && back.prog && back.count === '2 / 27명' || back.count === '1 / 27명', [r, rep, back]);
  await p.evaluate(() => { closeModal('modal-picker-result'); openSettingsModal(); }); await p.clock.runFor(500);
  const grid = () => p.evaluate(() => Array.from({ length: 7 }, (_, i) => document.getElementById('sched-1-' + i).value + ' ' + document.getElementById('time-start-' + i).value + '-' + document.getElementById('time-end-' + i).value));
  const g0 = await grid(); await p.selectOption('#setting-lunch-pos', '3'); const g3 = await grid(); await p.selectOption('#setting-lunch-pos', '5'); await p.selectOption('#setting-lunch-pos', '4'); const g4 = await grid();
  ok('점심 순서를 바꾸면 과목과 시간 길이가 함께 옮겨지고, 되돌리면 원래대로', g3[3] === '점심 11:30-12:20' && g3[4] === '과학 12:20-13:00' && JSON.stringify(g0) === JSON.stringify(g4), [g3, g4]);
  await p.selectOption('#setting-lunch-pos', '3'); await p.click('#modal-settings .sb-win-foot button:last-child'); await p.clock.runFor(600); r = await p.evaluate(() => [...document.querySelectorAll('.timetable-slot')].slice(3, 5).map((e) => e.querySelector('.slot-name').textContent + e.querySelector('.slot-subject').value + e.querySelector('.slot-time').textContent)); ok('저장하면 시간표에도 반영', r[0] === '점심점심11:30 - 12:20' && r[1] === '4교시과학12:20 - 13:00', r);
  ok('선생님 묶음 2 오류 없음', !p.errs.length, p.errs);
  p = await open(b, { at: MON + '09:34:50', seed: { smartBoardStartOffset: '5', smartBoardEndOffset: '5', smartBoardVolume: '0' } }); await p.clock.runFor(15000); const a1 = await alarm(p); await p.evaluate(() => closeAlarm()); await p.clock.fastForward(10 * 60000 - 14000); await p.clock.runFor(15000); const a2 = await alarm(p);
  ok("미리 울리는 종은 '몇 분 전'이라고 알림", a1.t === '1교시 종료 5분 전' && a2.t === '2교시 시작 5분 전' && /곧/.test(a2.m), [a1, a2]);
  await p.evaluate(() => { closeAlarm(); openImageViewer('data:image/gif;base64,R0lGODlhAQABAAAAACw='); showAlarm('종', 'x', false, null, true); }); await p.clock.runFor(400); ok('크게 본 사진 위로 알림이 보임', await p.evaluate(() => { const q = document.getElementById('alarm-title').getBoundingClientRect(); return !!document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.closest('#modal-alarm'); }));
};
groups.net = async (b, ok) => {
  const p = await open(b, { at: MON + '07:50:00', seed: { smartBoardSchool: { officeCode: 'B10', code: '7010057', name: '하루초' }, 'sb.widgets': ['lunch', 'events'] } });
  let mode = 'ok'; const day = (s) => s.replace(/-/g, '');
  await p.route(/open\.neis\.go\.kr/, (rt) => { if (mode === 'down') return rt.abort(); const u = new globalThis.URL(rt.request().url()), svc = u.pathname.split('/').pop(); const row = svc === 'mealServiceDietInfo' ? [{ MMEAL_SC_CODE: '2', MLSV_YMD: u.searchParams.get('MLSV_YMD'), DDISH_NM: '흑미밥<br/>미역국 (5.6)', CAL_INFO: '700 Kcal' }] : [{ AA_YMD: day('2026-11-25'), EVENT_NM: '학예회', SBTR_DD_SC_NM: '해당없음' }]; return rt.fulfill({ json: { [svc]: [{ head: [{ list_total_count: 1 }, { RESULT: { CODE: 'INFO-000' } }] }, { row }] }, headers: { 'access-control-allow-origin': '*' } }); });
  const body = () => p.evaluate(() => [document.getElementById('sb-lunch-body').innerText, document.getElementById('sb-events-body').innerText]); const go = async (ms) => { await p.clock.fastForward(ms); await p.waitForTimeout(250); await p.clock.runFor(500); };
  mode = 'down'; await p.reload({ waitUntil: 'load' }); await p.clock.runFor(4000); await p.waitForTimeout(300); const t0 = await body(); mode = 'ok'; for (let i = 0; i < 6; i++) await go(60000); let t = await body();
  ok('인터넷 없이 켜면 오류로 알리고, 연결되면 몇 분 안에 학사일정이 나옴', !/없어요/.test(t0[1]) && /학예회/.test(t[1]), [t0, t]);
  for (let i = 0; i < 32 && !/흑미밥/.test((await body())[0]); i++) await go(60000); t = await body(); ok('급식도 나옴', /흑미밥/.test(t[0]), t);
  mode = 'down'; for (let i = 0; i < 14; i++) await go(30 * 60000 + 1000); t = await body(); ok('6시간 뒤 다시 받기에 실패해도 보이던 급식은 그대로', /흑미밥/.test(t[0]), t);
  ok('인터넷 묶음 오류 없음', !p.errs.length, p.errs);
};

// 3.4.0 모둠·자리 · 점수판 · 당번 · D-day
const KIDS = ['김하늘', '이서준', '박지우', '최민서', '정도윤', '강서연', '', '윤시우', '임지호', '한예은', '오주원', '서하린'];
const roster = { smartBoardStudentNames: [...KIDS, ...Array(23).fill('')] };
groups.groups = async (b, ok) => {
  const p = await open(b, { seed: roster }); const saved = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), k); const all = [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12].join();
  await p.click('#btn-tool-groups'); await p.clock.runFor(500); await p.click('[data-act="count+"]'); await p.click('[data-act="shuffle"]'); let g = await saved('sb.groups');
  ok('모둠: 이름 있는 11명이 4모둠에 고르게, 빠짐·겹침 없음', g.groups.length === 4 && g.groups.flatMap((x) => x.m).sort((x, y) => x - y).join() === all && g.groups.every((x) => x.m.length >= 2 && x.m.length <= 3), g);
  const [x, y] = [g.groups[0].m[0], g.groups[1].m[0]]; await p.click(`.cr-chip[data-n="${x}"]`); await p.click(`.cr-chip[data-n="${y}"]`); g = await saved('sb.groups'); const swapped = g.groups[0].m.includes(y) && g.groups[1].m.includes(x);
  await p.click(`.cr-chip[data-n="${x}"]`); await p.click('.cr-group[data-g="3"] .cr-here'); g = await saved('sb.groups'); ok('두 사람을 누르면 바뀌고, 다른 모둠으로 옮길 수 있음', swapped && g.groups[3].m.includes(x) && g.groups.flatMap((q) => q.m).length === 11, g);
  await p.fill('.cr-group[data-g="0"] .cr-gname', '무지개'); await p.keyboard.press('Tab'); await p.click('[data-act="shuffle"]'); g = await saved('sb.groups'); ok('모둠 이름은 다시 섞어도 그대로', g.groups[0].name === '무지개', g);
  await p.click('#cr-insert'); await p.clock.runFor(800); let h = await p.evaluate(() => boardEditor.getHTML()); const top = await p.evaluate(() => ({ first: document.querySelector('.ProseMirror').firstElementChild.textContent, last: document.querySelector('.ProseMirror').lastElementChild.tagName, bar: getComputedStyle(document.getElementById('table-action-toolbar')).display })); ok('모둠을 판서에 표로 넣음 (위에 빈 줄 없이, 커서는 표 아래)', top.first === '모둠' && top.last === 'P' && top.bar === 'none' && /<table/.test(h) && /무지개/.test(h) && KIDS.filter(Boolean).every((n) => h.includes(n)) && !(await p.evaluate(() => document.getElementById('modal-groups').classList.contains('active'))), h.slice(0, 300));
  await p.evaluate(() => window.classGroups.open('seat')); await p.clock.runFor(400); await p.click('[data-act="shuffle"]'); let s = await saved('sb.seats'); ok('자리: 6칸 2줄에 11명', s.cols === 6 && s.rows === 2 && s.cells.filter(Boolean).sort((q, w) => q - w).join() === all, s);
  await p.click('[data-mode="fix"]'); await p.click('.cr-seat[data-i="2"]'); const kid = s.cells[2]; let moved = 0, stay = true; for (let i = 0; i < 6; i++) { const was = (await saved('sb.seats')).cells; await p.click('[data-act="shuffle"]'); s = await saved('sb.seats'); stay &&= s.cells[2] === kid; moved += was.filter((c, k) => c && c === s.cells[k]).length - 1; }
  ok('고정한 자리는 그대로, 나머지는 매번 다른 자리로', stay && moved === 0, [stay, moved]);
  await p.click('[data-mode="off"]'); await p.click('.cr-seat[data-i="0"]'); s = await saved('sb.seats'); const off1 = s.cells[0] === -1 && s.cells.filter((c) => c > 0).length === 11; await p.click('.cr-seat[data-i="1"]'); const warn = await p.evaluate(() => document.getElementById('cr-note').textContent); s = await saved('sb.seats');
  ok('빈자리로 두면 앉은 학생은 다른 자리로, 자리가 모자라면 알려 줌', off1 && s.cells[1] > 0 && /모자라/.test(warn), [s, warn]);
  for (let i = 0; i < 4; i++) await p.click('[data-act="cols-"]'); s = await saved('sb.seats'); ok('칸을 줄여도 학생이 빠지지 않음', s.cols === 2 && s.cells.length === s.rows * 2 && s.cells.filter((c) => c > 0).sort((q, w) => q - w).join() === all, s);
  await p.evaluate(() => { closeModal('modal-groups'); openToolSettings(); }); await p.clock.runFor(500); await p.fill('#student-name-6', '새친구'); await p.fill('#student-name-0', ''); await p.evaluate(() => saveToolSettings()); await p.clock.runFor(700);
  await p.evaluate(() => window.classGroups.open('group')); await p.clock.runFor(400); const t = await p.evaluate(() => document.getElementById('cr-body').innerText); ok('명렬표가 바뀌면 전학 온 학생은 들어가고 간 학생은 빠짐', /새친구/.test(t) && !/김하늘/.test(t), t);
  ok('모둠 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.score = async (b, ok) => {
  const p = await open(b, { seed: { ...roster, 'sb.scores': { ask: false }, 'sb.groups': { count: 2, groups: [{ name: '해', m: [1, 2, 3] }, { name: '달', m: [4, 5, 6, 8] }] } } });
  const v = (id) => p.evaluate((id) => document.querySelector(`#score-body [data-id="${id}"] .score-num`)?.textContent, id); const top = () => p.evaluate(() => [...document.querySelectorAll('.score-card.is-top .score-name')].map((e) => e.textContent).join());
  await p.click('#btn-tool-score'); await p.clock.runFor(300); await p.click('[data-id="0"] .score-add'); await p.click('#floating-score [data-step="5"]'); await p.click('[data-id="1"] .score-add'); await p.click('[data-id="0"] .score-sub'); ok('모둠 점수: 1점·5점 더하기와 빼기, 1등 표시', (await v(0)) === '-4' && (await v(1)) === '5' && (await top()) === '달', [await v(0), await v(1), await top()]);
  await p.click('#floating-score [data-tab="p"]'); const n = await p.evaluate(() => document.querySelectorAll('.score-card').length); await p.click('[data-id="3"] .score-add'); await p.click('[data-id="8"] .score-add'); await p.click('[data-id="8"] .score-add'); await p.click('#score-sort'); const first = await p.evaluate(() => document.querySelector('.score-name').textContent);
  ok('개인 점수: 명렬표 11명, 점수순 정렬', n === 11 && (await v(3)) === '5' && (await v(8)) === '10' && first === '윤시우', [n, first]);
  await p.click('#floating-score [data-tab="g"]'); ok('모둠 칸에 모둠원의 개인 점수 합', /합 5/.test(await p.innerText('[data-id="0"]')) && /합 10/.test(await p.innerText('[data-id="1"]')) && (await v(1)) === '5');
  await p.click('#score-reset'); const z = await v(1); await p.click('#score-undo'); const u = await v(1); await p.click('#floating-score [data-tab="p"]'); ok('초기화는 보이는 칸만, 되돌리기로 복구', z === '0' && u === '5' && (await v(8)) === '10', [z, u]);
  await p.clock.runFor(900); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); await p.click('#btn-tool-score'); await p.clock.runFor(300); ok('다시 켜도 점수 그대로', (await v(8)) === '10' && (await v(3)) === '5');
  const fit = await p.evaluate(() => { const r = document.getElementById('floating-score').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }); ok('점수판이 화면 안에 다 들어옴', fit);
  ok('점수 묶음 오류 없음', !p.errs.length, p.errs);
};
// 3.9.0 여럿에게 한꺼번에 · 사유 · 기록
groups.reasons = async (b, ok) => {
  const p = await open(b, { at: MON + '10:00:00', seed: { ...roster, 'sb.groups': { count: 2, groups: [{ name: '해', m: [1, 2, 3] }, { name: '달', m: [4, 5, 6, 8] }] } } }), F = '#floating-score ';
  const v = (id) => p.evaluate((id) => document.querySelector(`#score-body [data-id="${id}"] .score-num`)?.textContent, id), st = () => p.evaluate(() => JSON.parse(localStorage.getItem('sb.scores'))), log = () => p.evaluate(() => JSON.parse(localStorage.getItem('sb.scoreLog') || '[]')), txt = (q) => p.evaluate((q) => document.querySelector(q)?.innerText.replace(/\s+/g, ' ').trim() ?? '', q), hid = (q) => p.evaluate((q) => document.querySelector(q).hidden, q);
  await p.click('#btn-tool-score'); await p.clock.runFor(300); await p.click('[data-id="0"] .score-add'); const h = await txt('.score-shead h4'), n = await p.locator('.score-why').count(), z = await v(0); await p.click('[data-why="1"]'); let l = await log();
  ok('사유 고르기: 카드를 누르면 사유가 뜨고, 고르면 그때 점수와 기록', h === '해' && n === 9 && z === '0' && (await v(0)) === '1' && l.length === 1 && l[0].r === '친구 돕기' && l[0].v === 1 && l[0].n[0] === '해' && !l[0].m && (await hid('#score-sheet')), [h, n, z, l]);
  await p.click('[data-id="1"] .score-sub'); const side = await p.getAttribute(F + '[data-side="minus"]', 'aria-pressed'); await p.click('[data-act="both"]'); await p.click('[data-why="2"]'); let s = await st(); l = await log(); ok('빼기 사유, 모둠원 개인 점수도 함께', side === 'true' && s.g[1] === -1 && [4, 5, 6, 8, 11].every((k) => s.p[k] === -1) && l[1].v === -1 && l[1].r === '수업 방해' && l[1].m.join() === '4,5,6,8,11', [side, s, l[1]]);
  await p.click('#score-undo'); s = await st(); ok('되돌리기는 점수와 기록을 함께', !s.g[1] && !Object.keys(s.p).length && (await log()).length === 1, s);
  await p.click(F + '[data-tab="p"]'); await p.click('#score-many'); await p.click('[data-id="3"] .score-add'); await p.click('[data-team="1"]'); const c = await txt('.score-count'), none = (await log()).length; await p.click('[data-act="give"]'); const who = await txt('.score-shead h4'); await p.click('[data-why="0"]'); await p.clock.runFor(100); s = await st(); l = await log();
  ok('여럿 고르기: 한 명 + 모둠 단추로 골라 한 번에', c === '6명 골랐어요' && none === 1 && /외 3명$/.test(who) && [3, 4, 5, 6, 8, 11].every((k) => s.p[k] === 1) && !s.p[1] && l[1].ids.join() === '3,4,5,6,8,11' && !(await p.locator('.score-tick').count()), [c, who, s.p, l[1]]);
  await p.click('#score-many'); await p.click('[data-act="all"]'); const all = await txt('.score-count'); await p.click('[data-act="take"]'); await p.click('[data-why="-1"]'); s = await st(); ok('모두 골라 사유 없이 빼기', all === '11명 골랐어요' && s.p[1] === -1 && !s.p[3] && (await log())[2].ids.length === 11, [all, s.p]);
  await p.click('#score-many'); await p.keyboard.press('Escape'); ok('Esc 로 고르기를 그만둠', (await hid('#score-foot2')) && !(await p.isHidden('#floating-score')));
  await p.click('[data-id="1"] .score-add'); await p.click('[data-act="editwhy"]'); await p.fill('[data-name="0"]', '<b>질문</b>'); await p.click('[data-pt="0/1"]'); await p.click('[data-pt="0/1"]'); await p.click('[data-icon="0"]'); await p.click('[data-seticon="mic"]'); await p.click('[data-delwhy="7"]'); await p.click('[data-act="addwhy"]'); await p.keyboard.type('새 사유'); await p.keyboard.press('Enter'); await p.click('[data-act="editdone"]');
  const w = await p.evaluate(() => JSON.parse(localStorage.getItem('sb.scoreWhy'))), first = await txt('.score-why'); await p.click('[data-why="0"]'); l = await log(); ok('사유 고치기: 이름·점수·그림·추가·지우기, 빈 줄은 버림', w.plus.length === 8 && w.plus[7].r === '새 사유' && w.plus[0].i === 'mic' && w.minus.length === 6 && /<b>질문<\/b>/.test(first) && (await v(1)) === '2' && l[3].v === 3 && l[3].r === '<b>질문</b>', [w.plus, first, l[3]]);
  await p.clock.fastForward(86400000 * 8); await p.clock.runFor(500); await p.click('[data-id="8"] .score-add'); await p.click('[data-why="1"]'); await p.click('#score-logbtn'); const week = await txt('.slog-main'); await p.click('[data-span="all"]'); await p.click('[data-who="8"]'); const mine = await txt('.slog-main'), rows = await p.locator('.slog-row').count();
  ok('기록: 이번 주만, 전체에서 한 학생만', /^\+1/.test(week) && !/질문/.test(week) && rows === 3 && /^\+2 −1/.test(mine) && /친구 돕기 1번/.test(mine) && /발표 1번/.test(mine), [week, mine, rows]);
  await p.click('[data-who=""]'); const dels = await p.locator('.slog-del').count(); await p.locator('.slog-del').nth(1).click(); const kept = (await log()).length; await p.locator('.slog-del.is-sure').click(); s = await st(); l = await log(); ok('기록 한 줄 지우기는 두 번 눌러야 하고 점수도 되돌림', dels === 4 && kept === 5 && l.length === 4 && s.p[1] === -1, [dels, kept, s.p[1]]);
  await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.__clip = t; } } }); }); await p.click('[data-act="copy"]'); const clip = (await p.evaluate(() => window.__clip)).split('\n'); ok('엑셀용으로 복사: 한 사람에 한 줄', clip[0] === '날짜\t시간\t번호\t이름\t사유\t점수' && clip.length === 1 + 6 + 11 + 1 && /^2026-11-23\t10:0\d\t3\t.+\t발표\t1$/.test(clip[1]), clip.slice(0, 3));
  await p.click('#score-logbtn'); await p.click('#score-reset'); await p.click('[data-id="2"] .score-add'); await p.click('[data-why="1"]'); await p.click('#score-logbtn'); await p.click('[data-span="all"]'); const re = await txt('.slog-row.is-reset'); await p.locator('.slog-del').last().click(); await p.locator('.slog-del.is-sure').click(); s = await st(); ok('초기화도 기록에 남고, 그 전 기록을 지워도 지금 점수는 그대로', /0점부터 다시/.test(re) && JSON.stringify(s.p) === '{"2":1}', [re, s.p]);
  await p.click('[data-act="clearlog"]'); await p.click('[data-act="clearlog"]'); const gone = (await log()).length; await p.click('[data-act="undo"]'); ok('기록 비우기도 되돌릴 수 있음, 점수는 그대로', gone === 0 && (await log()).length > 3 && (await st()).p[2] === 1, gone);
  await p.click('#score-logbtn'); await p.click('#score-ask'); await p.click('[data-id="2"] .score-add'); await p.click('[data-id="2"] .score-add'); l = await log(); const e = l[l.length - 1]; await p.click('#score-undo'); const u = (await log()).pop().v; ok('사유 고르기를 끄면 바로 점수, 잇달아 누른 것은 기록 한 줄로', e.v === 2 && e.r === '' && u === 1 && (await v(2)) === '2', [e, u]);
  await p.clock.runFor(900); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); await p.click('#btn-tool-score'); await p.click('#score-logbtn'); ok('다시 켜도 기록과 설정이 그대로', (await p.locator('.slog-row').count()) > 1 && (await st()).ask === false);
  ok('사유 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.duty = async (b, ok) => {
  const neis = (p) => p.route(/open\.neis\.go\.kr/, (rt) => { const svc = new globalThis.URL(rt.request().url()).pathname.split('/').pop(); return rt.fulfill({ json: svc === 'SchoolSchedule' ? { [svc]: [{ head: [{ list_total_count: 2 }, { RESULT: { CODE: 'INFO-000' } }] }, { row: [{ AA_YMD: '20261201', EVENT_NM: '개교기념일', SBTR_DD_SC_NM: '휴업일' }, { AA_YMD: '20261218', EVENT_NM: '학예회', SBTR_DD_SC_NM: '해당없음' }] }] } : { RESULT: { CODE: 'INFO-200' } }, headers: { 'access-control-allow-origin': '*' } }); });
  const start = async (at) => { const p = await open(b, { at, seed: { ...roster, smartBoardSchool: { officeCode: 'B10', code: '7010057', name: '하루초' } } }); await neis(p); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(3000); await p.waitForTimeout(200); return p; };
  const day = async (p) => { await p.clock.fastForward(86400000); await p.waitForTimeout(80); await p.clock.runFor(61000); }; const who = (p) => p.evaluate(() => [...document.querySelectorAll('#sb-duty-body li b')].map((e) => e.textContent));
  let p = await start('2026-11-27T09:10:00'); await p.evaluate(() => window.duty.open()); await p.clock.runFor(300); await p.click('[data-preset^="칠판"]'); await p.click('[data-preset^="우유"]'); await p.click('#modal-duty .sb-win-foot button'); await p.clock.runFor(500);
  const w = []; w.push(await who(p)); for (let i = 0; i < 5; i++) { await day(p); w.push(await who(p)); } const on = await p.evaluate(() => !document.getElementById('sb-duty-widget').hidden);
  ok('당번: 정하면 위젯이 켜지고 서로 다른 학생부터', on && w[0].join('/') === '김하늘/이서준, 박지우', w[0]);
  ok('주말·휴업일은 건너뛰고 수업일마다 다음 학생, 매주 당번은 월요일에', w.map((x) => x[0]).join() === '김하늘,김하늘,김하늘,이서준,이서준,박지우' && w[2][1] === '이서준, 박지우' && w[3][1] === '최민서, 정도윤' && w[5][1] === '최민서, 정도윤', w);
  await p.clock.runFor(900); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(12000); ok('같은 날 다시 켜도 넘어가지 않음', (await who(p)).join('/') === w[5].join('/'), await who(p));
  await p.click('#sb-duty-body li button'); ok('위젯의 화살표로 다음 학생', (await who(p))[0] === '최민서', await who(p));
  await p.evaluate(() => window.duty.open()); await p.clock.runFor(300); await p.click('.duty-roles summary'); await p.fill('#duty-roles', '창문 닫기\n\n불 끄기'); await p.click('#duty-roles-add'); const l = await p.evaluate(() => [...document.querySelectorAll('.duty-row')].map((e) => e.querySelector('.duty-name').value + ':' + e.querySelector('.duty-who b').textContent)); ok('1인 1역 여러 개를 한꺼번에, 맡은 일이 없는 학생부터', l.length === 4 && l[2] === '창문 닫기:김하늘' && l[3] === '불 끄기:이서준', l);
  ok('당번 묶음 1 오류 없음', !p.errs.length, p.errs);
  p = await start('2026-11-28T10:00:00'); await p.evaluate(() => window.duty.open()); await p.clock.runFor(300); await p.click('[data-preset^="칠판"]'); await p.evaluate(() => closeModal('modal-duty')); await day(p); await day(p); const m = await who(p); await day(p); await day(p); const t = await who(p); ok('주말에 정하면 월요일은 정한 학생부터', m[0] === '김하늘' && t[0] === '이서준', [m, t]);
  await p.evaluate(() => window.dday.open()); await p.waitForTimeout(400); await p.clock.runFor(400); await p.click('#dday-pick button:has-text("학예회")'); await p.fill('#dday-name', '현장학습'); await p.fill('#dday-date', '2026-12-04'); await p.click('#dday-form button'); await p.click('#modal-dday .sb-win-foot button'); await p.clock.runFor(500);
  const dd = () => p.evaluate(() => document.getElementById('sb-dday-body').innerText.replace(/\s+/g, ' ')); const d0 = await dd(); await day(p); const d1 = await dd(); await day(p); const d2 = await dd(); await day(p); const d3 = await dd(); ok('D-day: 가까운 날이 크게, 날마다 줄고 지나면 다음 일정', /^D-2 현장학습/.test(d0) && /D-16 학예회/.test(d0) && /^D-1 /.test(d1) && /^D-DAY 현장학습/.test(d2) && /^D-13 학예회/.test(d3), [d0, d1, d2, d3]);
  ok('당번 묶음 2 오류 없음', !p.errs.length, p.errs);
};

async function openRace(b, sb = {}) {
  const names = Array.from({ length: 10 }, (_, i) => '가나다라마바사아자차'[i] + '학생'), seed = { smartBoardStudentNames: JSON.stringify([...names, ...Array(25).fill('')]), 'sb.scores': { g: {}, p: { 1: 20, 2: 10, 3: -5 }, tab: 'g' }, ...sb };
  const p = await open(b, { seed, ctx: { hasTouch: true } }), peek = () => p.evaluate(() => window.race.peek());
  return { p, peek, run: async (phase, max = 60) => { for (let i = 0; i < max && (await peek()).phase !== phase; i++) await p.clock.runFor(1000); return peek(); }, act: (d) => p.click(`#race [data-do="${d}"]`) };
}
groups.race = async (b, ok) => {
  const { p, peek, run, act } = await openRace(b);
  await p.click('#btn-tool-score'); await p.clock.runFor(300); const hid = await p.isHidden('#score-race'); await p.click('#floating-score [data-tab="p"]'); await p.click('#score-race'); await p.clock.runFor(200);
  ok('달리기: 점수판의 개인 칸에서만 열림, 명렬표 10명', hid && (await p.locator('.rc-kid').count()) === 10);
  await p.click('[data-kid="1"]'); await p.click('[data-char="dino"]'); const sel = await p.getAttribute('.rc-kid[aria-pressed="true"]', 'data-kid'); await p.click('[data-kid="9"]'); await act('rest');
  const s = JSON.parse(await p.evaluate(() => localStorage.getItem('sb.race'))); ok('달리기: 캐릭터를 고르면 저장하고 다음 학생으로, 쉬는 학생', s.c[2] === 'dino' && sel === '2' && s.off.join() === '10', [s, sel]);
  await act('go'); await p.clock.runFor(1000); const B = Object.fromEntries((await peek()).boost); ok('달리기: 점수 1등 +6%, 절반 +3%, 0점·마이너스는 그대로', B[1] === 1.06 && Math.abs(B[2] - 1.03) < 1e-9 && B[3] === 1 && B[4] === 1 && !B[10], B);
  const r = await run('result'), t = r.ranks.map((x) => x[1]); ok('모두 함께: 9명 모두 들어오고 빠른 차례로 순위', r.ranks.length === 9 && new Set(r.ranks.map((x) => x[0])).size === 9 && t.every((x, i) => !i || x >= t[i - 1]) && t[0] > 15 && t[8] < 32, t);
  const li = await p.locator('.rc-list b').allTextContents(); await act('board'); await p.clock.runFor(500); const html = await p.evaluate(() => window.boardEditor.getHTML()); ok('순위를 판서에 표로', (await p.isHidden('#race')) && li.every((n, i) => html.includes(n) && html.includes(`${i + 1}등`)), html.slice(0, 200));

  ok('달리기 묶음 오류 없음', !p.errs.length, p.errs);
};
groups.dash = async (b, ok) => {
  const { p, peek, run, act } = await openRace(b, { 'sb.race': { off: [10] } });
  await p.evaluate(() => window.race.open()); await p.click('[data-mode="dash"]'); await act('power'); await act('go'); await p.clock.runFor(200); let q = await peek(); const heats = q.heats.map((x) => x.length).join(), cnt = (z) => [z.course.filter((i) => !i.star).length, z.course.filter((i) => i.star).length].join(), c1 = cnt(q), k1 = JSON.stringify(q.course);
  ok('직접 달리기: 9명을 고르게 3조로, 점수 힘 끄면 모두 같은 빠르기', heats === '3,3,3' && q.boost.every((x) => x[1] === 1), [heats, q.boost]);
  await act('dash'); await p.clock.runFor(4200);
  const pads = await p.evaluate(() => [...document.querySelectorAll('.rc-pad [data-row="0"]')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })), cdp = await p.context().newCDPSession(p); const r0 = (await peek()).players.map((x) => x.row).join();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...pads[0], id: 1 }, { ...pads[2], id: 2 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); const r1 = (await peek()).players.map((x) => x.row).join(); await p.keyboard.press('2'); const r2 = (await peek()).players.map((x) => x.row).join();
  ok('두 명이 동시에 ◀ 를 눌러도 저마다 왼쪽으로, 숫자 키로도 됨', r0 === '1,1,1' && r1 === '0,1,0' && r2 === '0,0,0', [r0, r1, r2]);
  await p.evaluate(() => document.getElementById('modal-alarm').classList.add('active')); const a0 = (await peek()).t; await p.clock.runFor(3000); const a1 = (await peek()).t; await p.evaluate(() => document.getElementById('modal-alarm').classList.remove('active')); await p.clock.runFor(500); ok('알람 창이 뜨면 멈췄다가 이어서', a0 === a1 && (await peek()).t > a1, [a0, a1]);
  q = await run('heat'); const times = q.players.map((x) => x.time); await act('next'); q = await peek(); ok('다음 조: 길은 다르고 장애물·별 개수는 같음', q.heat === 1 && JSON.stringify(q.course) !== k1 && cnt(q) === c1 && c1 === '21,7', [c1, cnt(q)]);
  await act('dash'); await run('heat'); await act('finish'); await p.clock.runFor(300); q = await peek(); ok('여기까지 순위: 달린 6명만 기록 차례로', q.ranks.length === 6 && times.every((x) => q.ranks.some((y) => y[1] === x)) && q.ranks.every((x, i) => !i || x[1] >= q.ranks[i - 1][1]), q.ranks);
  await act('retry'); await act('dash'); await p.clock.runFor(1000); await p.keyboard.press('Escape'); const e1 = (await peek()).phase; await p.keyboard.press('Escape'); ok('Esc: 달리는 중이면 준비 화면으로, 한 번 더 누르면 닫힘', e1 === 'setup' && (await p.isHidden('#race')), e1);
  await p.clock.runFor(900); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); await p.click('#btn-overview, [onclick*="toggleOverview"]'); await p.clock.runFor(300); await p.click('.sb-ov-tool[data-tool="race"]'); await p.clock.runFor(300);
  ok('모든 도구에서도 열림, 설정은 그대로', (await p.getAttribute('[data-mode="dash"]', 'aria-pressed')) === 'true' && (await p.getAttribute('[data-do="power"]', 'aria-checked')) === 'false' && (await p.locator('.rc-kid.is-rest').count()) === 1);
  ok('직접 달리기 묶음 오류 없음', !p.errs.length, p.errs);
};

groups.quiz = async (b, ok) => {
  const names = Array.from({ length: 6 }, (_, i) => '가나다라마바'[i] + '학생'), p = await open(b, { seed: { smartBoardStudentNames: JSON.stringify([...names, ...Array(29).fill('')]) }, ctx: { hasTouch: true } }), peek = (g) => p.evaluate((g) => window[g].peek(), g), saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('sb.ox')));
  await p.click('#btn-overview, [onclick*="toggleOverview"]'); await p.clock.runFor(300); await p.click('.sb-ov-tool[data-tool="ox"]'); await p.clock.runFor(300); const first = await p.locator('.ox-item').count();
  await p.click('[data-do="newset"]'); await p.fill('.ox-name', '과학 <2단원>'); await p.click('[data-do="paste"]'); await p.fill('.ox-in', '문제 | 답 | 풀이\n---|---|---\n<b>고래</b>는 물고기이다. | X | 포유류예요\n2. 얼음은 물에 뜬다. (O)\n답 없는 줄'); const found = await p.innerText('.ox-found'); await p.click('[data-do="putin"]'); let s = await saved();
  ok('OX: 연습 문제 10개, 새 묶음에 붙여넣기', first === 10 && /2문제를 찾았어요.*1줄/.test(found) && JSON.stringify(s.sets[1].q) === '[{"t":"<b>고래</b>는 물고기이다.","a":1,"w":"포유류예요"},{"t":"얼음은 물에 뜬다.","a":0,"w":""}]', [first, found, s.sets[1]]);
  await p.focus('[data-q="1"]'); await p.keyboard.press('Enter'); await p.keyboard.type('마지막 문제'); const open3 = await p.innerText('.ox-note'); await p.click('[data-ans="2-0"]'); await p.click('[data-delq="1"]'); await p.click('[data-delq="1"]'); s = await saved(); ok('OX: Enter 로 문제 추가, 답을 안 고르면 알림, 두 번 눌러 지움', /1문제/.test(open3) && s.sets[1].q.map((q) => q.t).join() === '<b>고래</b>는 물고기이다.,마지막 문제' && s.sets[1].q[1].a === 0, [open3, s.sets[1]]);
  await p.click('[data-mode="wall"]'); await p.click('[data-sec="-1"]'); await p.click('[data-sec="-1"]'); await p.click('[data-do="go"]'); await p.clock.runFor(1500); const q1 = await p.innerText('.ox-text'), t1 = Number(await p.innerText('.ox-sec')); await p.evaluate(() => document.getElementById('modal-alarm').classList.add('active')); await p.clock.runFor(5000); const t2 = Number(await p.innerText('.ox-sec')); await p.evaluate(() => document.getElementById('modal-alarm').classList.remove('active'));
  ok('OX 칠판만으로: 문제가 글자 그대로, 알람 동안 시간이 멈춤', q1 === '<b>고래</b>는 물고기이다.' && t1 >= 8 && t1 <= 10 && t1 - t2 <= 1, [q1, t1, t2]);
  await p.clock.runFor(12000); const shut = (await peek('ox')).phase, hid = await p.isHidden('.ox-why'); await p.keyboard.press('Enter'); await p.clock.runFor(500); ok('OX: 시간이 다 되면 마감, Enter 로 정답과 풀이', shut === 'shut' && hid && (await p.innerText('.ox-why')) === '포유류예요', [shut, hid]);
  await p.keyboard.press('PageDown'); await p.clock.runFor(300); await p.keyboard.press(' '); await p.clock.runFor(1000); await p.keyboard.press(' '); await p.clock.runFor(300); await p.keyboard.press(' '); await p.clock.runFor(300); ok('OX: 발표용 리모컨으로 끝까지', (await peek('ox')).phase === 'result', await peek('ox')); await p.click('[data-do="board"]'); await p.clock.runFor(500); const html = await p.evaluate(() => window.boardEditor.getHTML()); ok('OX: 문제와 답을 판서에 표로', (await p.isHidden('#ox')) && html.includes('&lt;b&gt;고래') && html.includes('마지막 문제') && html.includes('포유류예요'), html.slice(0, 300));
  await p.clock.runFor(900); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); await p.evaluate(() => window.ox.open()); await p.clock.runFor(200); ok('OX: 다시 켜도 묶음과 설정이 그대로', (await p.inputValue('.ox-name')) === '과학 <2단원>' && (await p.getAttribute('[data-mode="wall"]', 'aria-pressed')) === 'true' && /10초/.test(await p.innerText('.ox-opts'))); await p.keyboard.press('Escape'); ok('OX: Esc 로 닫힘', await p.isHidden('#ox'));
  await p.evaluate(() => window.tug.open()); await p.click('[data-mode="wall"]'); await p.click('[data-do="go"]'); await p.clock.runFor(500); await p.touchscreen.tap(300, 600); const early = (await peek('tug')).pull; await p.clock.runFor(3200); await p.touchscreen.tap(300, 600); const one = (await peek('tug')).pull; await p.touchscreen.tap(1000, 600); await p.touchscreen.tap(1000, 600); const two = (await peek('tug')).pull; ok('줄다리기 칠판 앞에서: 출발 뒤에만, 왼쪽은 청군 오른쪽은 백군', early === 0 && one < 0 && Math.abs(two + one) < 1e-9, [early, one, two]);
  await p.clock.runFor(2800); const t = (await peek('tug')).t, b0 = (await peek('tug')).pull; await p.keyboard.press('KeyA'); const gold = b0 - (await peek('tug')).pull; ok('줄다리기: 영차 때는 두 배', t % 4 > 2.6 && Math.abs(gold + one * 2) < 1e-9, [t, gold, one]);
  await p.clock.runFor(32000); let k = await peek('tug'); ok('줄다리기: 시간이 다 되면 더 끌어온 편이 이김', k.phase === 'round' && k.winner === -1 && k.wins.join() === '1,0', k); await p.clock.runFor(700); await p.click('[data-do="again"]'); await p.clock.runFor(3600); for (let i = 0; i < 32 && (await peek('tug')).phase === 'pull'; i++) { await p.keyboard.press('ArrowLeft'); await p.clock.runFor(20); } await p.clock.runFor(200); k = await peek('tug'); ok('줄다리기: 크게 앞서면 바로 끝, 두 판을 먼저 이기면 승리', k.wins.join() === '2,0' && (await p.locator('[data-do="result"]').count()) === 1, k);
  await p.click('#tug [data-do="result"]'); const hasty = (await peek('tug')).phase; await p.clock.runFor(800); await p.click('#tug [data-do="result"]'); await p.clock.runFor(1500); ok('줄다리기: 끝난 직후에 두드린 것은 단추로 안 세고, 그다음 결과', hasty === 'round' && /청군 승리/.test(await p.innerText('.tg-result h2'))); await p.keyboard.press('Escape'); ok('퀴즈·줄다리기 묶음 오류 없음', (await p.isHidden('#tug')) && !p.errs.length, p.errs);
};

groups.handin = async (b, ok) => {
  const N = NAMES26, p = await open(b, { seed: { smartBoardStudentNames: N }, ctx: { hasTouch: true } }), T = '#floating-handin ', it = () => p.evaluate(() => JSON.parse(localStorage.getItem('sb.handin'))), tile = (n) => p.click(`${T}[data-n="${n}"]`), P = () => p.evaluate(() => JSON.parse(localStorage.getItem('sb.scores') || '{}').p ?? {});
  await p.click('#btn-activities'); await p.clock.runFor(400); await p.fill('#sb-ov-input', '숙제'); await p.keyboard.press('Enter'); await p.clock.runFor(400); ok('제출물: 모든 도구에서 "숙제" 로 찾아 열림', await p.isVisible(T)); await p.fill('#handin-name', '수학 <익힘> & 숙제'); await p.keyboard.press('Enter'); await p.clock.runFor(200);
  ok('제출물: 이름을 적으면 번호판과 위젯이 나옴', (await p.locator(`${T}.hi-kid`).count()) === 26 && await p.isVisible('#sb-handin-widget') && /수학 <익힘> & 숙제/.test(await p.innerText('#handin-tabs')), await p.innerText('#handin-tabs')); const before = await p.$(`${T}[data-n="9"]`); for (const n of [1, 2, 3, 3, 4]) await tile(n); let l = (await it()).list[0]; ok('제출물: 누르면 냄, 다시 누르면 취소', l.done.join() === '1,2,4', l.done); ok('제출물: 누를 때 다른 칸이 새로 만들어지지 않음 (함께 눌러도 됨)', await before.evaluate((e) => e.isConnected));
  await p.evaluate(() => { const at = (n) => { const e = document.querySelector(`#floating-handin [data-n="${n}"]`), r = e.getBoundingClientRect(); return [e, { bubbles: true, clientX: r.left + 9, clientY: r.top + 9, pointerType: 'touch' }]; }, [a, x] = at(10), [c, y] = at(11); a.dispatchEvent(new PointerEvent('pointerdown', { ...x, pointerId: 5 })); c.dispatchEvent(new PointerEvent('pointerdown', { ...y, pointerId: 6 })); a.dispatchEvent(new PointerEvent('pointerup', { ...x, pointerId: 5 })); c.dispatchEvent(new PointerEvent('pointerup', { ...y, pointerId: 6 })); }); l = (await it()).list[0]; ok('제출물: 두 학생이 함께 눌러도 둘 다', l.done.join() === '1,2,4,10,11', l.done);
  await p.touchscreen.tap(...Object.values(await p.evaluate(() => { const r = document.querySelector('#floating-handin [data-n="12"]').getBoundingClientRect(); return { x: r.left + 20, y: r.top + 20 }; }))); await p.focus(`${T}[data-n="13"]`); await p.keyboard.press('Enter'); l = (await it()).list[0]; ok('제출물: 손가락과 키보드로 한 번씩만', l.done.join() === '1,2,4,10,11,12,13', l.done);
  await p.click(`${T}[data-act="off"]`); await tile(5); await p.click('#handin-foot [data-act="tap"]'); ok('제출물: 결석·제외는 셈에서 빠짐', /7\s*\/25/.test(await p.innerText('.hi-tab')) && await p.isDisabled(`${T}[data-n="5"]`), await p.innerText('.hi-tab')); await p.click('[data-act="less"]'); const some = await p.locator(`${T}.hi-kid`).count(); await tile(6); const stay = await p.locator(`${T}[data-n="6"]`).count(); await p.clock.runFor(2000); ok('제출물: 안 낸 학생만 보이고, 낸 칸은 잠깐 뒤에 사라짐', some === 18 && stay === 1 && (await p.locator(`${T}.hi-kid`).count()) === 17, [some, stay]);
  await p.click('[data-act="give"]'); await p.click('[data-give="2"]'); let s = await P(); ok('제출물: 낸 학생에게만 점수, 두 번 주지 않음', Object.keys(s).join() === '1,2,4,6,10,11,12,13' && Object.values(s).every((v) => v === 2) && await p.isDisabled('[data-act="give"]'), s); ok('제출물: 점수판 기록에 사유가 남음', (await p.evaluate(() => localStorage.getItem('sb.scoreLog'))).includes('수학 <익힘> & 숙제 제출')); await p.evaluate(() => { window.scoreboard?.toggle?.(true); }); await p.clock.runFor(200); if (await p.isVisible('#score-undo')) { await p.click('#score-undo'); await p.clock.runFor(200); ok('제출물: 점수판에서 되돌리면 다시 줄 수 있음', await p.isEnabled('[data-act="give"]') && !Object.values(await P()).some(Boolean), await P()); }
  for (const n of (await it()).list[0] && [3, 7, 8, 9, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26]) await p.evaluate((n) => document.querySelector(`#floating-handin [data-n="${n}"]`).click(), n); await p.clock.runFor(2000); ok('제출물: 모두 내면 알려 줌', /모두 냈어요/.test(await p.innerText('#handin-body')), await p.innerText('#handin-body')); await p.click('[data-act="end"]'); await p.click('#handin-old'); ok('제출물: 지난 제출물로 옮기고 다시 열 수 있음', /25명 중 25명/.test(await p.innerText('#handin-body'))); await p.click('[data-again]'); ok('제출물: 다시 열림', (await p.locator('.hi-tab[data-item]').count()) === 1);
  await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); ok('제출물: 다시 켜도 그대로', /25\s*\/25/.test(await p.innerText('#sb-handin-widget')), await p.innerText('#sb-handin-widget')); ok('제출물 묶음 오류 없음', !p.errs.length, p.errs);
};

groups.goal = async (b, ok) => {
  const seed = { smartBoardStudentNames: NAMES26, 'sb.groups': { groups: [[1, 2, 3], [4, 5, 6]] } }, p = await open(b, { seed, w: 1920, h: 1080 }), g = () => p.evaluate(() => JSON.parse(localStorage.getItem('sb.goal'))), W = '#sb-goal-widget ', tell = (...a) => p.evaluate((a) => document.dispatchEvent(new CustomEvent('sb:score', { detail: a })), a), e = (k, ids, v, m) => ({ k, ids, v, r: '', i: '', t: 1, ...(m ? { m } : {}) });
  await p.evaluate(() => window.goal.open()); await p.clock.runFor(300); await p.fill('#goal-name', '적다가'); await p.click('[data-prize="운동장 놀이"]'); await p.fill('#goal-target', '30'); await p.click('#modal-goal .sb-win-foot button'); await p.clock.runFor(500); ok('목표: 보상을 정하면 위젯이 나옴', await p.isVisible(W) && /운동장 놀이/.test(await p.innerText(W)) && /30점 남았어요/.test((await p.innerText(W)).replace(/\n/g, ' ')), await p.innerText(W));
  await tell({ sign: 1, e: e('g', [1, 2], 3) }); const a = (await g()).got; await tell({ sign: 1, e: e('g', [1], 2, [1, 2, 3]) }); const c = (await g()).got; await tell({ sign: 1, e: e('p', [4, 5], 1) }); const d = (await g()).got; await tell({ sign: 1, e: e('p', [4], -5) }); const f = (await g()).got; await tell({ sign: -1, e: e('p', [4, 5], 1) }); ok('목표: 모둠·개인 점수가 쌓이고, 함께 준 것은 한 번, 뺀 점수는 안 셈, 되돌리면 내려감', [a, c, d, f, (await g()).got].join() === '6,8,10,10,8', [a, c, d, f, (await g()).got]);
  await p.evaluate(() => window.goal.open()); await p.clock.runFor(300); await p.click('[data-src="p"]'); await p.evaluate(() => closeModal('modal-goal')); await p.clock.runFor(500); await tell({ sign: 1, e: e('g', [1], 1, [1, 2, 3]) }, { sign: 1, e: e('g', [2], 1) }); ok('목표: 개인 점수만으로 바꾸면 모둠원이 받은 것만', (await g()).got === 11, await g());
  for (let i = 0; i < 2; i++) await p.click(`${W}[data-add="10"]`); ok('목표: 다 차면 축하 단추', (await g()).got === 31 && /다 모았어요/.test(await p.innerText(W)), await p.innerText(W)); await p.click(`${W}[data-act="party"]`); await p.clock.runFor(1500); ok('목표: 축하 화면에 보상', /30점을 다 모았어요[\s\S]*운동장 놀이/.test(await p.innerText('#goal-party'))); await p.click('[data-do="close"]'); ok('목표: 닫기만 하면 그대로', (await g()).got === 31); await p.click(`${W}[data-act="party"]`); await p.clock.runFor(300); await p.click('[data-do="new"]'); await p.clock.runFor(400); let s = await g(); ok('목표: 새 목표를 정하면 이룬 목표로 남고 0부터', s.got === 0 && s.past.length === 1 && s.past[0].name === '운동장 놀이' && await p.isVisible('#goal-name') && /이룬 목표/.test(await p.innerText('#goal-main')), s);
  await p.fill('#goal-name', '<b>간식</b> 파티'); await p.click('#modal-goal .sb-win-foot button'); await p.clock.runFor(500); ok('목표: 적은 글자 그대로', /<b>간식<\/b> 파티/.test(await p.innerText(W)), await p.innerText(W)); await p.evaluate(() => { window.widgets.set(['goal', 'handin']); }); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2000); ok('목표: 다시 켜도 그대로', /간식/.test(await p.innerText(W)) && (await g()).src === 'p'); ok('목표 묶음 오류 없음', !p.errs.length, p.errs);
};

groups.morning = async (b, ok) => {
  const M = (x = {}) => ({ smartBoardVolume: '0', 'sb.morning': { on: true, from: '08:40', to: '', hi: '좋은 아침이에요', each: false, list: { d: ['책 읽기', '우유 <한 팩>'] }, skip: '', ...x } }), vis = (p) => p.isVisible('#morning'), at = async (p, min) => { for (let i = 0; i < min; i++) { await p.clock.fastForward(60000); await p.clock.runFor(500); } };
  const one = async (day, x, w) => { const p = await open(b, { at: day, seed: M(x), ...w }); return p; };
  await Promise.all([
    (async () => { const p = await one(MON + '08:38:30'); const a = await vis(p); await at(p, 2); const c = await vis(p), left = await p.innerText('.mo-left'); ok('아침: 정한 시각에 저절로 뜸', !a && c && /우유 <한 팩>/.test(await p.innerText('.mo-list')), [a, c]); ok('아침: 1교시까지 남은 시간', /^(19|20)\s*분 뒤 1교시$/.test(left.replace(/\n/g, '')), left); await at(p, 21); await p.clock.runFor(1000); await p.evaluate(() => window.closeAlarm?.()); ok('아침: 1교시가 되면 저절로 평소 화면', !(await vis(p))); ok('아침 오류 없음', !p.errs.length, p.errs); await p.context().close(); })(),
    (async () => { const p = await one(MON + '08:50:00'); ok('아침: 늦게 켜도 그 시간이면 뜸', await vis(p)); await p.keyboard.press('Escape'); await p.clock.runFor(600); const a = await vis(p); await at(p, 1); await p.reload({ waitUntil: 'networkidle' }); await p.clock.runFor(2500); ok('아침: 닫으면 그날은 다시 뜨지 않음', !a && !(await vis(p))); await p.evaluate(() => window.morning.open()); await p.clock.runFor(300); await p.fill('#morning-from', '09:30'); await p.keyboard.press('Tab'); ok('아침: 1교시보다 늦은 시각이면 알려 줌', await p.isVisible('.mo-warn')); await p.fill('#morning-from', '08:30'); await p.fill('#morning-list', '하나\n\n둘\n셋\n넷\n다섯\n여섯\n일곱'); await p.click('[data-act="each"]'); const l = (await p.evaluate(() => JSON.parse(localStorage.getItem('sb.morning')))).list; ok('아침: 여섯 가지까지, 요일마다 다르게를 켜면 그대로 옮겨 옴', l.d.length === 6 && l['3'].join() === l.d.join(), l); await p.click('[data-day="1"]'); await p.fill('#morning-list', '월요일 할 일'); await p.click('#modal-morning [data-act="now"]'); await p.clock.runFor(600); ok('아침: 지금 띄워 보기', await vis(p) && (await p.innerText('.mo-list')).trim() === '월요일 할 일', await p.innerText('.mo-list')); await p.click('#morning [data-act="close"]'); await p.clock.runFor(600); ok('아침: 단추로 평소 화면', !(await vis(p))); await p.context().close(); })(),
    (async () => { const p = await one('2026-11-28T08:50:00'); const sat = await vis(p); await p.context().close(); const q = await one(MON + '08:50:00', { on: false }); const off = await vis(q); await q.context().close(); const r = await one(MON + '08:50:00', { each: true, list: { d: ['매일'], 2: ['화요일'] } }); ok('아침: 주말, 꺼 둔 때, 할 일이 없는 요일에는 안 뜸', !sat && !off && !(await vis(r)), [sat, off]); await r.context().close(); })(),
    (async () => { const p = await open(b, { at: MON + '08:50:00', w: 1920, h: 1080, seed: { ...M({ list: { d: ['책 읽기', '우유 마시기', '숙제와 가정통신문 내기', '가방 정리하기', '알림장 확인하기', '아침 글쓰기'] } }), smartBoardStudentNames: NAMES26, 'sb.handin': { list: [{ id: 'a', name: '수학 숙제', day: '2026-11-23', done: [1], off: [], gave: {}, end: false }], cur: 'a', less: false } } }); const bad = [];
      for (const [w, h] of [[1920, 1080], [1280, 720], [960, 540], [1024, 768]]) { await p.setViewportSize({ width: w, height: h }); await p.clock.runFor(1200); await p.waitForTimeout(80); const r = await p.evaluate(() => { const o = [], q = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; document.querySelectorAll('#morning li').forEach((li) => { const t = li.querySelector('b'), c = q(li), x = q(t); if (x.right > c.right || x.bottom > c.bottom + 1 || x.top < c.top - 1) o.push('넘침 ' + t.textContent); }); const L = [...document.querySelectorAll('.mo-list li, .mo-hand button, .mo-top button, .mo-time, .mo-date, .mo-left, .mo-hi')]; L.forEach((a, i) => { const r = q(a); if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) o.push('화면 밖 ' + a.className); L.slice(i + 1).forEach((b) => { if (hit(r, q(b))) o.push(`겹침 ${a.className || a.tagName} ${b.className || b.tagName}`); }); }); return [...new Set(o)]; }); if (r.length) bad.push([w, h, ...r]); }
      ok('아침: 여섯 가지와 제출물까지 화면 4가지에서 넘침·겹침 없음', !bad.length, bad); await p.setViewportSize({ width: 1920, height: 1080 }); await p.click('[data-hand="a"]'); await p.clock.runFor(300); await p.click('#floating-handin [data-n="7"]'); await p.clock.runFor(1200); ok('아침: 그 위에서 제출물을 누르면 바로 셈', /26명 중 2명/.test(await p.innerText('.mo-hand')), await p.innerText('.mo-hand')); await p.context().close(); })(),
  ]);
};

groups.vote = async (b, ok) => {
  const p = await open(b, { w: 1920, h: 1080 }), peek = () => p.evaluate(() => window.poll.peek()), sv = () => p.evaluate(() => JSON.parse(localStorage.getItem('sb.poll'))); await p.evaluate(() => window.poll.open()); await p.click('[data-mode="wall"]'); await p.fill('.pl-ask', '<b>급식</b> 줄을 바꿀까요?'); await p.click('[data-set="1"]'); await p.click('[data-do="addo"]'); await p.keyboard.type('기권'); ok('투표: 자주 쓰는 보기에 하나 더', (await sv()).list[0].o.join() === '찬성,반대,기권', (await sv()).list); await p.click('[data-do="go"]'); for (const h of ['+0', '+0', '+0', '+1', '+1', '-1', '-2']) await p.evaluate((h) => document.querySelector(`[data-hand="${h}"]`).click(), h);
  let k = await peek(); ok('투표 손들기: 누른 만큼 세고 0 아래로는 안 내려감', k.votes.join() === '3,1,0' && k.cast === 4 && /3명 75%/.test(await p.innerText('[data-i="0"]')) && (await p.innerText('.pl-q')) === '<b>급식</b> 줄을 바꿀까요?', [k, await p.innerText('.pl-bars')]); await p.click('[data-do="shut"]'); ok('투표 손들기: 마감하면 가장 많은 보기', (await p.locator('.is-top').count()) === 1 && await p.isDisabled('[data-hand="+0"]')); await p.click('.pl-acts [data-do="setup"]'); await p.click('[data-do="newask"]'); await p.fill('.pl-ask', '긴 질문은 두 줄 안에서 글자가 알아서 작아져야 합니다. 이 질문은 아주 길어서 한 줄에는 도저히 다 들어가지 않을 만큼 길게 적었어요. 정말로 길어요.');
  for (let i = 0; i < 4; i++) await p.click('[data-do="addo"]'); for (let i = 0; i < 6; i++) await p.fill(`[data-o="${i}"]`, i === 2 ? '이 보기도 꽤 길게 적어서 잘려도 겹치지는 않아야 해요 정말' : `보기 ${i + 1}`); await p.click('[data-do="multi"]'); const bad = [];
  for (const [w, h, fs] of [[1920, 1080, 'large'], [1280, 720, 'xlarge'], [960, 540, 'large'], [1024, 768, 'large']]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate((f) => window.fontScale.set(f), fs); await p.clock.runFor(200); const a = await over(p, '#poll'); await p.click('[data-do="go"]'); for (let i = 0; i < 9; i++) await p.evaluate((i) => document.querySelector(`[data-hand="+${i % 6}"]`).click(), i); await p.clock.runFor(300); await p.waitForTimeout(550); const c = await over(p, '#poll'); await p.click('[data-do="shut"]'); await p.waitForTimeout(60); const d = await over(p, '#poll'); if (a.length || c.length || d.length) bad.push([w, fs, a, c, d]); await p.click('.pl-acts [data-do="setup"]'); }
  ok('투표: 보기 여섯에 긴 질문도 화면·글자 크기 4가지에서 넘침 없음', !bad.length, bad); await p.click(`[data-ask="${(await sv()).list[1].id}"]`); ok('투표: 지난 질문을 다시 골라 씀', /급식/.test(await p.inputValue('.pl-ask'))); await p.click('[data-do="delask"]'); await p.click('[data-do="delask"]'); ok('투표: 두 번 눌러 지움', (await sv()).list.length === 1); await p.keyboard.press('Escape'); ok('투표: 닫힘', await p.isHidden('#poll')); ok('투표 묶음 오류 없음', !p.errs.length, p.errs);
};
/** 상자 안의 단추·글 가운데 상자나 화면 밖으로 나간 것 */
const over = (p, sel) => p.evaluate((sel) => { const o = []; const s = document.querySelector(`${sel} .rc-sheet`).getBoundingClientRect(); if (s.top < -1 || s.bottom > innerHeight + 1) o.push('판이 화면 밖'); const q = [...document.querySelectorAll(`${sel} button, ${sel} .pl-q, ${sel} .pl-name, ${sel} .pl-val, ${sel} .pl-say`)].filter((e) => e.offsetWidth && !e.closest('.ox-sets, .pl-opts')); q.forEach((e) => { const r = e.getBoundingClientRect(); if (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1) o.push(`밖 ${e.className} ${e.textContent.trim().slice(0, 10)}`); }); const v = [...document.querySelectorAll(`${sel} .pl-q, ${sel} .pl-name, ${sel} .pl-row, ${sel} .pl-acts`)].map((e) => e.getBoundingClientRect()); for (let i = 1; i < v.length; i++) if (v[i].top < v[i - 1].bottom - 3) o.push(`겹침 ${i} ${Math.round(v[i - 1].bottom - v[i].top)}`); return o; }, sel);
const NAMES26 = Array.from({ length: 26 }, (_, i) => '가나다라마바사아자차카타파하거너더러머버서어저처커터'[i] + '학생');

(async () => {
  // 묶음마다 브라우저를 따로 띄워 4개씩 (한 브라우저에 모으면 그리기 프로세스 하나를 나눠 써서 몇 배 느려짐). 오래 걸리는 묶음부터
  const t0 = Date.now(), slow = ['dash', 'duty', 'teacher', 'morning', 'vote', 'quiz', 'race', 'reasons', 'alarms', 'bells', 'net', 'themes', 'themes2'];
  const todo = Object.keys(groups).filter((k) => !only || k === only).sort((a, b) => (slow.indexOf(a) + 1 || 99) - (slow.indexOf(b) + 1 || 99));
  await Promise.all(Array.from({ length: Math.min(4, todo.length) }, async () => {
    for (let k; (k = todo.shift());) {
      const log = [], t = Date.now(); const ok = (n, c, d) => { c ? passes++ : fails++; log.push(`${c ? 'PASS' : 'FAIL'}  ${n}${!c && d !== undefined ? '  ' + JSON.stringify(d) : ''}`); };
      const b = await chromium.launch();
      try { await groups[k](b, ok); } catch (e) { ok(`${k} 묶음 예외`, false, String(e.stack || e).replace(/\x1b\[\d+m/g, '').slice(0, 1600)); }
      await b.close(); console.log(`── ${k} (${Math.round((Date.now() - t) / 1000)}초)\n${log.join('\n')}`);
    }
  }));
  console.log(`\n${fails ? `실패 ${fails}개` : '모두 통과'} (${passes + fails}개, ${Math.round((Date.now() - t0) / 1000)}초)`); process.exit(fails ? 1 : 0);
})();
