// 단짝 성장판 · 단백질 칸 (docs/gauge/protein.md) 과 운동 탭의 인바디 칸
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const P = require('../js/protein.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 0));

test('PR1 누르기: 거기까지 채우고 마지막은 빼기 · 덤은 다 채운 뒤에만', () => {
  for (const [n, i, g, want] of [[0, 1, 4, 1], [1, 3, 4, 3], [3, 3, 4, 2], [3, 1, 4, 1], [1, 1, 4, 0], [3, 5, 4, 3], [4, 5, 4, 5], [5, 5, 4, 4], [5, 4, 4, 4], [4, 4, 4, 3], [2, 0, 4, 2], [2, 9, 4, 2], [2, NaN, 4, 2], [9, 10, 9, 10]]) assert.equal(P.tap(n, i, g), want, [n, i, g].join());
  for (let g = P.MIN; g <= P.MAX; g++) { let n = 0; for (let k = 0; k < 2000; k++) { n = P.tap(n, 1 + Math.floor(Math.random() * 11), g); assert.ok(n >= 0 && n <= g + 1); } }
});
test('PR2 목표 · 한 주 · 공개 값: 이상한 값은 버리고, 덜 채우면 아무것도 안 보낸다', () => {
  assert.deepEqual([P.goalOf(null, '준민'), P.goalOf(null, '다진'), P.goalOf({ goal: 5 }, '준민'), P.goalOf({ goal: 99 }, '다진'), P.goalOf({ goal: '7' }, '준민')], [6, 4, 5, 4, 6]);
  assert.deepEqual(P.week({ n: { 0: 3, 2: 99, 3: -1, 4: 'x', 6: 5 } }), [3, 0, 0, 0, 0, 0, 5]); assert.deepEqual(P.week(null), [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(P.weekOf('2027-01-03'), { monday: '2026-12-28', t: 6 });
  assert.deepEqual([3, 4, 5].map((n) => P.share(n, 4, 'd')), [{ date: '', plus: false }, { date: 'd', plus: false }, { date: 'd', plus: true }]);
  assert.deepEqual([P.shareText({ date: 'd', plus: true }, 'd'), P.shareText({ date: 'c' }, 'd'), P.shareText(null, 'd'), P.shareText({ date: '' }, 'd')], ['오늘 단백질 다 채웠어요 +1', '', '', '']);
});
test('PR3 그리기: 남은 칸 · 완료 · 덤 · 운동한 날', () => {
  const c = (n, o) => P.card(Object.assign({ week: [0, n, 0, 0, 0, 0, 0], t: 1, goal: 4 }, o));
  assert.match(c(0), /고기 손바닥만큼이 한 칸/); assert.match(c(3), /한 칸 남았어요/); assert.match(c(3), /is-plus[^>]*disabled/);
  assert.match(c(4), /다 채웠어요!</); assert.doesNotMatch(c(4), /남았어요|is-plus[^>]*disabled/); assert.match(c(4, { train: true }), /운동한 날은 한 칸 더/); assert.match(c(5), /덤까지/); assert.match(c(5), /100g<\/b>/);
  assert.match(c(2), /--n:5/); assert.match(c(2, { goal: 6 }), /--n:4/); assert.doesNotMatch(c(2), /달걀/); assert.match(c(2, { fixed: true }), /달걀/); assert.doesNotMatch(c(2, { fixed: true }), /gg-r-more/);
  assert.match(c(4, { fixed: true, week: [4, 4, 5, 4, 4, 0, 0] }), /5일 채웠어요. 성공/);
});

/** 두 문서를 흉내 낸 저장소로 화면 상태까지 */
function harness(me, partner) {
  const root = { RT: {}, scrollTo() {} }; const cb = {}, toasts = [], saved = [], boards = []; let fail = null, today = '2026-12-29';
  for (const f of ['dates', 'gauge', 'view-gauge', 'workout', 'view-workout', 'app-workout', 'protein', 'app-protein', 'app-gauge']) new Function('window', 'globalThis', 'module', read('js/' + f + '.js'))(root, root, undefined);
  const w = (k) => (uid, a, b) => { if (typeof a === 'function') cb[k + uid] = a; else cb[k + uid] = b; return () => { delete cb[k + uid]; }; };
  const store = { watchGaugeLogs: w('l'), watchGaugeSet: w('s'), watchGaugeShare: w('gs'), watchWorkout: w('w'), watchWorkoutWeek: w('ww'), watchWorkoutShare: w('ws'), watchProtein: w('p'), watchProteinWeek: w('pw'), watchProteinShare: w('ps'), watchBoard: w('b'), saveBoard: (u, x) => { boards.push(JSON.parse(JSON.stringify(x))); cb['b' + u](boards.at(-1)); return Promise.resolve(); },
    saveProtein: (u, x) => { saved.push(x); return fail ? Promise.reject(fail) : Promise.resolve(); }, saveGaugeLog: (u, log, share, set) => { saved.push({ log, share, set }); return fail ? Promise.reject(fail) : Promise.resolve(); }, saveGaugeShare: (u, share, set) => { saved.push({ share, set }); return Promise.resolve(); }, saveWorkoutShare: () => Promise.resolve() };
  const names = { a: me, b: partner };
  const c = root.RT.appGauge.create({ store: () => store, me: () => 'a', partner: () => 'b', nameOf: (u) => names[u], todayKey: () => today, render() {}, toast: (t) => toasts.push(t), focus() {} });
  const click = (a, v) => c.act(a, { getAttribute: () => (v === undefined ? null : v) });
  c.tick(); cb.la([]); cb.sa({ goal: '', groups: me === '준민' ? ['shot'] : ['tape'], unit: 'in', modes: {} }); cb.gsa(null); cb.gsb(null); cb.ba(null); cb.bb(null);
  return { c, cb, click, toasts, saved, boards, html: () => c.screenHtml(), setFail: (e) => { fail = e; }, day: (d) => { today = d; c.tick(); } };
}
test('PR4 화면 상태: 받기 전에는 카드 없음 · 누르면 오늘 것만 저장 · 목표 바꾸기 · 실패하면 되돌림', async () => {
  const h = harness('준민', '다진'); h.click('gg-open'); assert.doesNotMatch(h.html(), /오늘 단백질/);
  h.click('gg-r-tap', '1'); assert.equal(h.saved.length, 0);
  h.cb.pa(null); h.cb.pwa({ n: { 0: 6 } }); assert.match(h.html(), /\/ 120g/);
  h.click('gg-r-tap', '6'); assert.deepEqual(h.saved.pop(), { goal: 6, monday: '2026-12-28', t: 1, n: 6, share: { date: '2026-12-29', plus: false } });
  h.click('gg-r-more'); assert.match(h.html(), /이번 주 2일/);
  h.click('gg-r-goal', '1'); assert.deepEqual([h.saved[0].goal, h.saved.pop().share.date], [7, '']); h.click('gg-r-goal', '-1'); h.click('gg-r-goal', '-1');
  assert.deepEqual([h.saved.at(-1).goal, h.saved.at(-1).n, h.saved.at(-1).share.plus], [5, 6, true]);
  h.click('gg-r-goal', '-1'); assert.deepEqual([h.saved.at(-1).goal, h.saved.at(-1).n], [4, 5]);
  h.setFail({ code: 'permission-denied' }); h.click('gg-r-tap', '2'); await tick(); assert.match(h.toasts.pop(), /규칙 배포 전/); assert.match(h.html(), /0g<\/b>/);
});
test('PR5 자정 · 다음 주: 새 주를 받을 때까지 누를 수 없고, 앞 주 것이 섞이지 않는다', () => {
  const h = harness('준민', '다진'); h.click('gg-open'); h.cb.pa({ goal: 6 }); h.cb.pwa({ n: { 1: 4 } }); assert.match(h.html(), /80g<\/b>/);
  h.day('2026-12-30'); assert.match(h.html(), /<b>0g<\/b>/); const old = h.cb.pwa;
  h.day('2027-01-04'); assert.doesNotMatch(h.html(), /오늘 단백질/); old({ n: { 0: 6 } }); assert.doesNotMatch(h.html(), /오늘 단백질/); h.cb.pwa(null); assert.match(h.html(), /<b>0g<\/b>/);
});
test('PR6 짝꿍: 다 채운 오늘만 한 줄. 몇 칸인지는 없음', () => {
  const h = harness('준민', '다진'); h.cb.pa(null); h.cb.pwa(null); h.click('gg-open'); h.click('gg-who', 'partner');
  assert.doesNotMatch(h.html(), /단백질/); h.cb.psb({ date: '2026-12-28', plus: false }); assert.doesNotMatch(h.html(), /단백질/);
  h.cb.psb({ date: '2026-12-29', plus: true }); assert.match(h.html(), /오늘 단백질 다 채웠어요 \+1/); assert.doesNotMatch(h.html(), /gg-r-tap|80g/);
});
const PLAN = { from: '', to: '', secs: [{ k: 'A', t: '', items: [{ id: 'xaaa', n: '가', s: '', c: '' }] }] };
test('PR7 운동 탭 인바디: 마지막 값 · 적기 · 줄자는 그대로 · 저장 뒤 계획으로 · 식사 탭에는 단백질 칸', async () => {
  const h = harness('다진', '준민'); h.cb.pa(null); h.cb.pwa(null); h.cb.wa(PLAN); h.cb.wwa(null); h.cb.wsa(''); h.click('gg-open'); h.click('gg-p-open');
  assert.match(h.html(), /인바디/); assert.match(h.html(), /골격근량/); assert.match(h.html(), /—/); assert.doesNotMatch(h.html(), /오늘 단백질/);
  h.click('gg-p-tab', 'food'); assert.match(h.html(), /오늘 단백질/); assert.doesNotMatch(h.html(), /인바디 적기/); h.click('gg-r-tap', '2'); assert.equal(h.saved.pop().n, 2); assert.match(h.html(), /40g<\/b>/); h.click('gg-p-tab', 'work');
  h.cb.la([{ date: '2026-12-29', v: { waist: 70 } }]); h.click('gg-p-inbody'); assert.match(h.html(), /id="gg-smm"/); assert.doesNotMatch(h.html(), /id="gg-waist"|gg-del/);
  h.c.input('gg-wt', '50'); h.c.input('gg-smm', '20.5'); h.click('gg-save');
  const s = h.saved.pop(); assert.deepEqual(s.log.v, { waist: 70, smm: 20.5, wt: 50 }); assert.deepEqual(s.set.groups, ['tape', 'inbody']); assert.deepEqual(s.share.items, {});
  assert.match(h.html(), /운동 계획/); assert.match(h.html(), /12월 29일/); assert.match(h.html(), /20\.5 kg/);
  h.click('gg-p-inbody'); h.c.back(); assert.match(h.html(), /운동 계획/); h.c.back(); assert.match(h.html(), /단짝 성장판/);
  h.click('gg-p-open'); h.click('gg-p-inbody'); h.setFail({ code: 'x' }); h.c.input('gg-wt', '51'); h.click('gg-save'); await tick(); assert.match(h.html(), /id="gg-wt"[^>]*value="51"/);
});
test('PR8 준민이 보는 다진 계획에는 인바디 · 단백질 칸이 없다', () => {
  const h = harness('준민', '다진'); h.cb.pa(null); h.cb.pwa(null); h.cb.wb(PLAN); h.cb.wsb(''); h.click('gg-open'); h.click('gg-who', 'partner'); h.click('gg-p-open');
  assert.match(h.html(), /다진 님 운동 계획/); assert.doesNotMatch(h.html(), /인바디/); h.click('gg-p-inbody'); assert.doesNotMatch(h.html(), /gg-smm/); h.click('gg-p-tab', 'food'); assert.doesNotMatch(h.html(), /gg-r-tap/);
});
test('PR10 준민 인바디: 버튼으로 처음 적으면 켜지고 슈팅 기록은 그대로, 다진에게는 고르기 전까지 안 감', () => {
  const h = harness('준민', '다진'); h.click('gg-open'); h.cb.la([{ date: '2026-12-29', v: { made: 7, tries: 10 } }]);
  h.click('gg-inbody'); assert.match(h.html(), /id="gg-smm"/); assert.doesNotMatch(h.html(), /gg-made|gg-waist/);
  h.c.input('gg-smm', '33.3'); h.click('gg-save'); const s = h.saved.pop();
  assert.deepEqual(s.log.v, { smm: 33.3, made: 7, tries: 10 }); assert.deepEqual(s.set.groups, ['shot', 'inbody']); assert.deepEqual(s.share.items, {});
  assert.match(h.html(), /단짝 성장판/); assert.match(h.html(), /33\.3 kg/); assert.doesNotMatch(h.html(), /data-act="gg-inbody"/);
  h.click('gg-add'); assert.match(h.html(), /id="gg-made"/); assert.match(h.html(), /id="gg-smm"[^>]*value="33\.3"/); assert.doesNotMatch(h.html(), /gg-waist/);
});
test('PR9 파일이 index · 서비스워커에, 규칙은 본인만', () => {
  for (const f of ['js/protein.js', 'js/app-protein.js']) { assert.ok(read('index.html').includes(f)); assert.ok(read('sw.js').includes(f)); }
  assert.match(read('firestore.rules'), /match \/protein\/\{uid\} \{\s*allow read: if isMember\(\) && request\.auth\.uid == uid;/);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test('PR11 한눈 문서: 받아들인 뒤에만, 모두일 때만 보내고 되풀이하지 않는다', async () => {
  const h = harness('다진', '준민'); h.cb.pa(null); h.cb.pwa({ n: { 1: 3 } }); h.cb.wa({ from: '', to: '', secs: [{ k: 'A', t: '', items: [{ id: 'xaaa', n: '가', s: '', c: '' }] }, { k: 'B', t: '', items: [{ id: 'xbbb', n: '나', s: '', c: '' }] }] }); h.cb.wwa({ done: ['A:xaaa'] }); h.cb.wsa('');
  h.c.tick(); await wait(560); assert.equal(h.boards.length, 0, '안내 전'); h.click('gg-open'); h.click('gg-open-all'); h.c.tick(); await wait(560);
  assert.deepEqual(h.boards, [{ day: '2026-12-29', w: ['A1', '', 'B', '', '', '', ''], p: { n: 3, goal: 4 } }]);
  for (let i = 0; i < 3; i++) h.c.tick(); await wait(560); assert.equal(h.boards.length, 1);
  h.click('gg-r-tap', '4'); h.c.tick(); await wait(560); assert.equal(h.boards.at(-1).p.n, 4);
  h.click('gg-share'); h.click('gg-mode', 'workout:pct'); h.click('gg-mode', 'protein:pct'); h.click('gg-share-save'); h.c.tick(); await wait(560); assert.deepEqual([h.boards.at(-1).w, h.boards.at(-1).p], [null, null]);
  const n = h.boards.length; h.cb.ba({ day: '2026-12-30', w: ['A'], p: null }); h.c.tick(); await wait(560); assert.equal(h.boards.length, n, '더 뒤 날짜는 안 건드림'); h.c.stop();
});
test('PR12 짝꿍 성장판: 목표 · 이번 주 · 단백질 · 그림이 보기만으로 나오고, 지난 것은 오늘 것처럼 안 보인다', () => {
  const h = harness('준민', '다진'); h.cb.pa(null); h.cb.pwa(null); h.cb.wb(PLAN); h.cb.wsb(''); h.click('gg-open'); h.click('gg-who', 'partner');
  h.cb.gsb({ goal: '탄탄한 몸', items: { waist: { mode: 'pct', date: '2026-12-27', start: -2, last: -1, h: [{ d: '2026-12-13', y: 0 }, { d: '2026-12-27', y: -2 }] } } }); h.cb.bb({ day: '2026-12-29', w: ['A1', '', 'B', '', '', 'c', 'c'], p: { n: 3, goal: 4 } });
  let x = h.html(); assert.match(x, /gg-hero[\s\S]*다진 님의 목표[\s\S]*탄탄한 몸[\s\S]*운동 계획/); assert.match(x, /웨이트 1번 했어요/); assert.match(x, /60g<\/b>/); assert.match(x, /처음과 비교한 둘레/); assert.doesNotMatch(x, /gg-r-tap|gg-setup|gg-share|gg-open-all/);
  h.click('gg-p-open'); assert.match(h.html(), /이번 주/); assert.doesNotMatch(h.html(), /gg-p-check/); h.c.back();
  h.cb.bb({ day: '2026-12-28', w: ['A1', '', 'B', '', '', '', ''], p: { n: 3, goal: 4 } }); x = h.html(); assert.match(x, /<b>0g<\/b>/); assert.match(x, /웨이트 1번/);
  h.cb.bb({ day: '2026-12-27', w: ['A1', '', '', '', '', '', ''], p: null }); x = h.html(); assert.doesNotMatch(x, /웨이트 1번|오늘 단백질/);
  h.cb.bb({ day: '2026-12-29', w: ['<b>', 1, null], p: { n: 99, goal: '4' } }); assert.doesNotThrow(() => h.html()); assert.doesNotMatch(h.html(), /<b><b>/);
});
test('PR13 미리보기: 저장 전 고른 대로, 짝꿍이 실제로 보는 화면과 같다', async () => {
  const h = harness('다진', '준민'), P2 = { from: '', to: '', secs: [{ k: 'A', t: '', items: [{ id: 'xaaa', n: '가', s: '', c: '' }] }, { k: 'B', t: '', items: [{ id: 'xbbb', n: '나', s: '', c: '' }] }] };
  h.cb.pa(null); h.cb.pwa({ n: { 1: 4 } }); h.cb.wa(P2); h.cb.wwa({ done: ['A:xaaa'] }); h.cb.wsa(''); h.c.tick(); h.click('gg-open');
  h.cb.sa({ goal: '탄탄한 몸', groups: ['tape', 'inbody'], unit: 'in', modes: {}, open: false });
  h.cb.la([{ date: '2026-12-13', v: { waist: 71.12, smm: 20.5 } }, { date: '2026-12-27', v: { waist: 69.3, smm: 20.9 } }]);
  h.click('gg-share'); h.click('gg-mode', 'waist:pct'); h.click('gg-mode', 'smm:no'); const n = h.boards.length; h.click('gg-peek');
  let x = h.html(); assert.match(x, /다진 님의 목표[\s\S]*탄탄한 몸[\s\S]*웨이트 1번[\s\S]*80g<\/b>[\s\S]*처음과 비교한 둘레/); assert.doesNotMatch(x, /20\.9|골격근|69\.3|27\.3|가림|gg-p-open|gg-r-|gg-setup/);
  assert.equal(h.boards.length, n, '미리보기는 아무것도 보내지 않음'); assert.equal(h.c._st().set.open, false);
  // 같은 값을 짝꿍 화면에 넣으면 같은 조각이 나온다
  const j = harness('준민', '다진'), part = (s) => s.slice(s.indexOf('<section class="card gg-hero'), s.lastIndexOf('</div></div>')); h.click('gg-back'); assert.match(h.html(), /가릴 것 정하기/); assert.match(h.html(), /data-v="smm:no" aria-pressed="true"/);
  h.click('gg-peek'); const peek = h.html(); h.click('gg-share-save'); h.c.tick(); await wait(560);
  j.cb.pa(null); j.cb.pwa(null); j.cb.wb(P2); j.cb.wsb(''); j.click('gg-open'); j.click('gg-who', 'partner'); j.cb.gsb(h.c._st().share); j.cb.bb(h.boards.at(-1)); const real = j.html();
  for (const re of [/<section class="card gg-hero[\s\S]*?<\/section>/, /<span class="pl-mini" [\s\S]*?<\/span><\/span>/, /<section class="card pr"[\s\S]*?<\/section>/, /<section class="card gg-chart"[\s\S]*?<\/section>/, /<div class="card gg-list">[\s\S]*?<\/p><\/div><\/div>/]) assert.equal(peek.match(re)[0], real.match(re)[0]);
  h.click('gg-share'); h.click('gg-mode', 'workout:pct'); h.click('gg-mode', 'protein:pct'); h.click('gg-peek'); x = h.html(); assert.doesNotMatch(x, /pl-mini|80g/); assert.match(x, /오늘 단백질 다 채웠어요/);
  h.click('gg-back'); h.click('gg-private'); h.click('gg-peek'); assert.match(h.html(), /보여 준 기록이 여기에/); assert.doesNotMatch(h.html(), /gg-chart/); h.c.back(); h.c.back(); assert.match(h.html(), /내 지표/); h.c.stop();
});
