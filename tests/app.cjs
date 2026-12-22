// 실제 앱 검사 (리눅스, tauri-driver). 먼저:  npx tauri build --debug --no-bundle
// 실행:  dbus-run-session -- bash tests/app.sh
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '../src-tauri/target/debug/smartboard-v2'), WD = 'http://127.0.0.1:4444';
const APPDIR = path.join(process.env.XDG_DATA_HOME, 'com.doguri.smartboard'), DATA = path.join(APPDIR, 'data');
let fails = 0; const ok = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${!c || process.env.V ? '  ' + JSON.stringify(x) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function wd(m, u, b) { const r = await fetch(WD + u, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); const j = await r.json(); if (j.value?.error) throw new Error(j.value.message); return j.value; }
function reset(files) { fs.rmSync(APPDIR, { recursive: true, force: true }); fs.mkdirSync(DATA, { recursive: true }); for (const [n, c] of Object.entries(files)) fs.writeFileSync(path.join(DATA, n), c); }
async function launch() { const { sessionId: sid } = await wd('POST', '/session', { capabilities: { alwaysMatch: { 'tauri:options': { application: APP } } } }); await sleep(4000); return { ex: (s) => wd('POST', `/session/${sid}/execute/sync`, { script: s, args: [] }), close: () => wd('DELETE', `/session/${sid}`).catch(() => {}) }; }
const json = (n) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, n), 'utf8')); } catch { return null; } };
const week = (f) => JSON.stringify(Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, [f, '나', '다', '라', '점심', '마', '바']])));
(async () => {
  try {
    // 3.2.0 을 쓰던 사람의 설정, 본 파일은 0바이트 (.bak 에서 되살아나야 함)
    reset({ 'settings.json': '', 'settings.json.bak': JSON.stringify({ 'sb.v3.aurora': '1', smartBoardSkin: 'aurora', smartBoardTheme: 'noeul', smartBoardSchedule: week('백업국어') }) });
    let a = await launch(), r = await a.ex(`return { skin: document.documentElement.dataset.skin, shape: document.documentElement.dataset.shape, dock: document.querySelectorAll('.sb-dock-item').length, ok: !!window.shell && !!window.boardEditor };`);
    await sleep(1500);
    ok('시작: 쓰던 오로라 테마 그대로, 화면 준비됨', r.skin === 'aurora' && r.shape === 'dock' && r.dock === 14 && r.ok, r);
    ok('0바이트 저장 파일은 .bak 에서 되살림', /백업국어/.test(json('settings.json')?.smartBoardSchedule || ''), json('settings.json'));
    r = await a.ex(`const f = document.fonts; return { n: f.check('900 40px Nunito', '09'), j: f.check('40px Jua', '월'), g: f.check('800 20px "Nanum Gothic"', '급') };`); ok('글꼴이 앱 안에서 로드됨', r.n && r.j && r.g, r);
    const shapes = {}; for (const id of ['magnet', 'colorpaper', 'rail', 'rail-night']) { await a.ex(`window.skins.apply('${id}');`); await sleep(700); shapes[id] = await a.ex(`const W = innerWidth, H = innerHeight; const out = [...document.querySelectorAll('.sb-dock-item')].filter(e => { const r = e.getBoundingClientRect(); return r.right > W + 1 || r.bottom > H + 1 || r.left < -1 || !r.width; }).length; return { out, col: getComputedStyle(document.getElementById('sb-dock-inner')).flexDirection, bd: Math.round(document.getElementById('sb-board').getBoundingClientRect().width / W * 100) };`); }
    ok('새 테마 4개: 도구가 모두 화면 안, 옆줄은 세로', Object.values(shapes).every((x) => !x.out && x.bd > 45) && shapes.rail.col === 'column' && shapes.magnet.col === 'row', shapes);
    await a.ex(`boardEditor.setHTML('<p>앞</p>'); boardEditor.focus(); boardEditor.insertTable(2, 2);`); await sleep(400);
    r = await a.ex(`const t = document.querySelector('.ProseMirror table').getBoundingClientRect(); const el = document.getElementById('notepad-editor'); const o = { bubbles: true, clientX: t.left, clientY: t.top + 20, pointerType: 'mouse', button: 0 }; const tgt = document.elementFromPoint(t.left + 1, t.top + 20); tgt.dispatchEvent(new PointerEvent('pointerdown', o)); tgt.dispatchEvent(new MouseEvent('click', o)); return { sel: document.querySelectorAll('.selectedCell').length, whole: document.getElementById('table-action-toolbar').dataset.whole };`);
    await a.ex(`document.querySelector('.sb-tb-del').click();`); await sleep(900);
    ok('표 테두리를 눌러 선택 → 표 삭제 → 파일에도 반영', r.sel === 4 && r.whole === 'true' && !/<table/.test(JSON.stringify(json('board.json')) || '<table'), { r, b: json('board.json') });
    await a.ex(`const m = document.getElementById('sb-memo-text'); m.value = '앱 메모'; m.dispatchEvent(new Event('input', { bubbles: true })); window.fontScale.set('xlarge'); window.skins.apply('magnet');`); await sleep(1600);
    ok('메모·글자 크기·테마가 파일에 저장', json('popup-note.json')?.['sb.widget.memo'] === '앱 메모' && json('settings.json')?.['sb.fontScale'] === 'xlarge' && json('settings.json')?.smartBoardSkin === 'magnet', json('settings.json'));
    await a.ex(`openToolSettings(); ['가온', '나래', '다솜', '라온', '마루'].forEach((n, i) => { document.getElementById('student-name-' + i).value = n; }); saveToolSettings(); window.classGroups.open('group'); document.querySelector('#modal-groups [data-act="shuffle"]').click(); closeModal('modal-groups'); window.score.toggle(true); document.querySelector('#floating-score [data-tab="p"]').click(); document.querySelector('#score-body [data-id="3"] .score-add').click(); window.score.toggle(false); window.duty.open(); document.querySelector('[data-preset^="칠판"]').click(); closeModal('modal-duty');`); await sleep(1600);
    r = json('settings.json') || {}; const gr = JSON.parse(r['sb.groups'] || '{"groups":[]}').groups.flatMap((g) => g.m).sort().join(); ok('모둠·개인 점수·당번이 파일에 저장', gr === '1,2,3,4,5' && JSON.parse(r['sb.scores'] || '{}').p?.[3] === 1 && /칠판 당번/.test(r['sb.duty'] || '') && /duty/.test(r['sb.widgets'] || ''), r);
    await a.close(); await sleep(1200); a = await launch();
    r = await a.ex(`window.score.toggle(true); const v = document.querySelector('#score-body [data-id="3"] .score-num').textContent; window.score.toggle(false); return { v, d: document.getElementById('sb-duty-body').innerText, on: !document.getElementById('sb-duty-widget').hidden };`); ok('다시 켜도 점수와 당번이 그대로', r.v === '1' && r.on && /가온/.test(r.d), r);
    await a.ex(`window.race.open(); document.querySelector('[data-char="dino"]').click(); document.querySelector('#race [data-do="go"]').click();`); await sleep(6000); const mid = await a.ex(`return window.race.peek();`); for (let i = 0; i < 30; i++) { r = await a.ex(`return window.race.peek();`); if (r.phase === 'result') break; await sleep(1000); }
    const save = JSON.parse(json('settings.json')?.['sb.race'] || '{}'); await a.ex(`window.race.close();`); ok('달리기 시합이 끝까지 달리고 캐릭터가 저장', mid.phase === 'auto' && mid.t > 1.5 && r.phase === 'result' && r.ranks.length === 5 && save.c?.[1] === 'dino', { mid: mid.t, fine: r.fine, lag: r.lag, r, save });
    r = await a.ex(`return { shape: document.documentElement.dataset.shape, fs: getComputedStyle(document.documentElement).getPropertyValue('--sb-fs').trim(), memo: document.getElementById('sb-memo-text').value, html: boardEditor.getHTML(), s: document.querySelector('.slot-subject')?.value };`);
    ok('다시 켜도 그대로', r.shape === 'magnet' && r.fs === '1.3' && r.memo === '앱 메모' && /앞/.test(r.html), r);
    await a.ex(`toggleTimerPopup(); addTimerTime(60); toggleTimer();`); await sleep(3200); r = await a.ex(`return { st: getTimerState(), w: document.getElementById('sb-wt-time').textContent };`); ok('타이머가 실제로 줄어듦', r.st.running && r.st.remaining <= 58 && r.st.remaining >= 55, r);
    await a.close();
  } catch (e) { ok('예외', false, String(e.stack || e)); }
  console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과'); process.exit(fails ? 1 : 0);
})();
