// 보안 규칙 깨 보기 (3.6.0). 먼저:  npx firebase-tools@14 emulators:start --project demo-race   →  node tests/rules.cjs
// 진짜 데이터베이스에 게시된 규칙은:  node tests/rules.cjs live   (시험용 방 하나를 만들고 끝나면 지움)
const LIVE = process.argv[2] === 'live', cfg = (k) => require('fs').readFileSync(require('path').join(__dirname, '../src/race-config.ts'), 'utf8').match(new RegExp(k + ': "([^"]+)"'))[1];
const DB = LIVE ? cfg('databaseURL') : 'http://127.0.0.1:9000', NS = LIVE ? '?print=pretty' : '?ns=demo-race-default-rtdb', AUTH = LIVE ? 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + cfg('apiKey') : 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x';
let fails = 0; const ok = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  ' + JSON.stringify(x)}`); };
const user = async () => { const j = await (await fetch(AUTH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) })).json(); return { uid: j.localId, t: j.idToken }; };
const req = async (m, p, u, b) => { const r = await fetch(`${DB}${p}.json${NS}${u ? '&auth=' + u.t : ''}`, { method: m, body: b === undefined ? undefined : JSON.stringify(b) }); return { s: r.status, b: await r.json().catch(() => null) }; };
(async () => {
  if (!LIVE) { const rules = require('fs').readFileSync(require('path').join(__dirname, '../firebase/database.rules.json'), 'utf8'); const up = await fetch(`${DB}/.settings/rules.json${NS}`, { method: 'PUT', headers: { authorization: 'Bearer owner' }, body: rules }); ok('규칙 문법', up.status === 200, await up.text()); }
  const [T, A, B, X] = await Promise.all([user(), user(), user(), user()]), code = 'T' + Math.random().toString(36).slice(2).toUpperCase().replace(/[^A-Z2-9]/g, '').padEnd(5, 'X').slice(0, 5), R = `/rooms/${code}`, room = { host: T.uid, at: Date.now() - 1000, nums: { 1: true, 2: true, 3: true }, s: { r: 1, p: 'wait' } };
  const yes = async (n, ...a) => { const r = await req(...a); ok(`됨: ${n}`, r.s === 200, r); return r.b; }, no = async (n, ...a) => { const r = await req(...a); ok(`막힘: ${n}`, r.s === 401 || r.s === 403, r); };
  const join = (u, n, c = 'cat', w = u) => ['PATCH', R, u, { [`seat/${n}`]: w.uid, [`p/${w.uid}`]: { n: String(n), c } }];
  await no('로그인 없이 방 만들기', 'PUT', R, null, room); await no('남의 이름으로 방 만들기', 'PUT', R, A, room); await no('이상한 방 번호', 'PUT', '/rooms/abc', T, room); await no('방 안에 엉뚱한 칸', 'PUT', R, T, { ...room, memo: 'x' });
  await yes('방 만들기', 'PUT', R, T, room); await no('남의 방 덮어쓰기', 'PUT', R, A, { ...room, host: A.uid }); await no('남의 방 지우기', 'DELETE', R, A); await no('방 목록 보기', 'GET', '/rooms', A); await no('방 통째로 읽기', 'GET', R, A); await no('로그인 없이 상태 보기', 'GET', `${R}/s`);
  await yes('학생이 상태 보기', 'GET', `${R}/s`, A); await yes('학생이 자리 보기', 'GET', `${R}/seat`, A);
  await yes('1번으로 들어가기', ...join(A, 1)); await no('남이 앉은 1번 빼앗기', ...join(B, 1)); await no('없는 번호 9번', ...join(B, 9)); await no('남의 이름으로 앉히기', ...join(B, 2, 'cat', X)); await no('자리 두 개 차지', ...join(A, 2)); await no('자리 없이 정보만 쓰기', 'PUT', `${R}/p/${B.uid}`, B, { n: '2', c: 'cat' });
  await yes('2번으로 들어가기', ...join(B, 2, 'dino')); await no('이름 같은 다른 칸 끼워 넣기', 'PUT', `${R}/p/${B.uid}`, B, { n: '2', c: 'cat', name: '홍길동' }); await no('캐릭터에 긴 글', 'PUT', `${R}/p/${B.uid}`, B, { n: '2', c: '가'.repeat(5000) }); await no('남의 캐릭터 바꾸기', 'PUT', `${R}/p/${A.uid}/c`, B, 'dog'); await yes('내 캐릭터 바꾸기', 'PUT', `${R}/p/${B.uid}/c`, B, 'dog'); await no('남의 정보 읽기', 'GET', `${R}/p/${A.uid}`, B);
  await no('학생이 출발시키기', 'PUT', `${R}/s/p`, A, 'go'); await no('학생이 빠르기 바꾸기', 'PUT', `${R}/s/b/1`, A, 1.2); await no('학생이 순위 쓰기', 'PUT', `${R}/rank/1`, A, 1); await no('너무 큰 빠르기', 'PUT', `${R}/s`, T, { r: 1, p: 'go', b: { 1: 5 } });
  await yes('칠판이 출발', 'PUT', `${R}/s`, T, { r: 1, p: 'go', seed: 5, go: Date.now(), b: { 1: 1.06, 2: 1 } });
  const run = (o = {}) => ({ r: 1, x: 3.2, w: 1, k: 0, t: 0, ...o }), P = (u) => `${R}/run/${u.uid}`;
  await yes('달린 거리 보내기', 'PUT', P(A), A, run()); await no('남의 거리 쓰기', 'PUT', P(A), B, run()); await no('안 들어온 사람이 거리 쓰기', 'PUT', P(X), X, run()); await no('다른 판의 기록', 'PUT', P(A), A, run({ r: 2 })); await no('1초 만에 도착', 'PUT', P(A), A, run({ t: 1 })); await no('거리에 글자', 'PUT', P(A), A, run({ x: 'a' })); await no('엉뚱한 칸', 'PUT', P(A), A, run({ z: 1 }));
  await yes('도착', 'PUT', P(A), A, run({ x: 30, t: 27.5 })); await no('도착한 뒤 기록 고치기', 'PUT', P(A), A, run({ x: 30, t: 20 })); await yes('연결 표시', 'PUT', `${R}/on/${A.uid}`, A, true); await no('남의 연결 표시', 'PUT', `${R}/on/${A.uid}`, B, false);
  await yes('번호 바꾸기 (먼저 자리 비움)', 'PATCH', R, A, { 'seat/1': null, 'seat/3': A.uid, [`p/${A.uid}`]: { n: '3', c: 'cat' } }); await no('자리는 두고 정보만 지우기', 'DELETE', `${R}/p/${A.uid}`, A);
  await no('학생이 기록 지우기', 'DELETE', P(A), A); await yes('학생이 자리 비우기', 'PATCH', R, A, { 'seat/3': null, [`p/${A.uid}`]: null, [`on/${A.uid}`]: null }); await yes('3번으로 다시', ...join(A, 3));
  await yes('칠판이 내보내기', 'PATCH', R, T, { 'seat/3': null, [`p/${A.uid}`]: null, [`run/${A.uid}`]: null, [`on/${A.uid}`]: null }); await yes('다시 1번으로', ...join(A, 1)); await yes('칠판이 전체 보기', 'GET', R, T); await yes('방 지우기', 'DELETE', R, T);
  console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과'); process.exit(fails ? 1 : 0);
})();
