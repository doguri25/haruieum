// 브라우저 회귀 검사 (3.3.0). 개발 서버를 켠 뒤:  npx vite --port 1420  →  node tests/check.cjs [묶음 이름]
// Playwright 와 Chromium 이 설치된 PC 에서 실행. 묶음마다 새 브라우저 문맥을 쓰고 함께 돌림 (1분 안쪽)
const { chromium } = require('playwright');
const URL = process.env.SB_URL || 'http://localhost:1420/';
const only = process.argv[2];
let fails = 0, passes = 0;
const groups = {};
const MON = '2026-11-23T'; // 월요일

async function open(browser, { at = MON + '08:00:00', seed = {}, w = 1280, h = 720, ctx = {} } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'Asia/Seoul', locale: 'ko-KR', ...ctx });
  const p = await c.newPage(); p.errs = [];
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
  ok('시작: 도구 12 · 시간표 7칸 · 지금 3교시 · 위젯 기본 3개 · 글자 크게', r.dock === 12 && r.slots === 7 && /3교시/.test(r.live) && r.now === 2 && r.w === 'lunch,memo,timer' && r.act === '3교시' && r.fs === '1.15', r);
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
groups.themes = async (b, ok) => {
  const p = await open(b, { at: MON + '10:50:00' });
  await p.addStyleTag({ content: '*,*::before,*::after{transition:none!important}' });
  const bad = [];
  for (const id of await p.evaluate(() => [...document.querySelectorAll('#skin-cards .skin-card')].map((e) => e.getAttribute('onclick').match(/'(.+)'/)[1]))) for (const [w, h] of [[960, 540], [1280, 720], [1920, 1080]]) for (const rev of [false, true]) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(([id, rev]) => { window.skins.apply(id); window.fontScale.set(rev ? 'xlarge' : 'large'); document.getElementById('main-layout-container').classList.toggle('flex-row-reverse', rev); document.getElementById('right-layout-container').classList.toggle('sb-dock-top', rev); }, [id, rev]); await p.clock.runFor(400);
    const r = await p.evaluate(() => { const o = []; const W = innerWidth, H = innerHeight; const inside = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= W + 1 && r.top >= -1 && r.bottom <= H + 1; };
      document.querySelectorAll('.sb-dock-item').forEach((e) => { if (!inside(e)) o.push('도구 밖 ' + e.textContent.trim()); });
      document.querySelectorAll('.timetable-slot').forEach((s) => { const a = s.getBoundingClientRect(), c = s.querySelector('.slot-subject').getBoundingClientRect(); if (c.right > a.right + 1) o.push('과목 칸 밖'); });
      const tb = document.getElementById('notepad-toolbar').getBoundingClientRect(), bd = document.getElementById('sb-board').getBoundingClientRect(); if (tb.left < bd.left - 1 || tb.right > bd.right + 1 || tb.bottom > bd.bottom + 1) o.push('판서 도구 밖'); if (bd.width < W * 0.4) o.push('판이 좁음'); if (document.documentElement.scrollWidth > W + 1) o.push('가로 스크롤');
      const xs = [...document.querySelectorAll('.slot-subject')].map((e) => Math.round(e.getBoundingClientRect().left)); const act = document.querySelector('.timetable-slot.bg-brand-500 .slot-subject'); const others = [...document.querySelectorAll('.timetable-slot:not(.bg-brand-500) .slot-subject')].map((e) => Math.round(e.getBoundingClientRect().left)); if (Math.max(...others) - Math.min(...others) > 1) o.push('과목 칸이 삐뚤 ' + (Math.max(...others) - Math.min(...others))); return [...new Set(o)]; });
    if (r.length) bad.push(`${id} ${w} ${rev ? '아주 크게·반대' : '크게'}: ${r.join(', ')}`);
  }
  ok('모든 테마 × 화면 3가지 × 배치 2가지: 넘침 없음', !bad.length, bad);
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

(async () => {
  const b = await chromium.launch(); const t0 = Date.now();
  await Promise.all(Object.entries(groups).filter(([k]) => !only || k === only).map(async ([k, f]) => {
    const log = []; const ok = (n, c, d) => { c ? passes++ : fails++; log.push(`${c ? 'PASS' : 'FAIL'}  ${n}${!c && d !== undefined ? '  ' + JSON.stringify(d) : ''}`); };
    try { await f(b, ok); } catch (e) { ok(`${k} 묶음 예외`, false, String(e.stack || e).slice(0, 600)); }
    console.log(`── ${k}\n${log.join('\n')}`);
  }));
  await b.close(); console.log(`\n${fails ? `실패 ${fails}개` : '모두 통과'} (${passes + fails}개, ${Math.round((Date.now() - t0) / 1000)}초)`); process.exit(fails ? 1 : 0);
})();
