// 단짝 성장판 (docs/gauge/spec.md): 계산 · 공개 값 · 화면 상태
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const G = require('../js/gauge.js');
const V = require('../js/view-gauge.js');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const body = (date, waist, hip, wt) => ({ date, v: { waist, hip, wt } });
const LOGS = [body('2026-12-13', 70, 93, 54), body('2026-11-29', 71, 92.5, 54), body('2026-11-15', 72, 92, 54)];
const ALLNO = { waist: 'no', hip: 'no', smm: 'no', fat: 'no', pbf: 'no', wt: 'no', shot: 'no' };

test('GG1 변화: 처음보다 · 지난번보다, 1cm 안쪽은 거의 그대로', () => {
  const w = G.series(LOGS, 'waist');
  assert.deepEqual(w.map((p) => p.date), ['2026-11-15', '2026-11-29', '2026-12-13']);
  assert.deepEqual(G.change(G.metric('waist'), w, '2026-12-13'), { start: -2.8, last: -1.4 });
  assert.equal(G.change(G.metric('hip'), G.series(LOGS, 'hip'), '2026-12-13').last, 0);
  assert.equal(G.lastText('hip', 0), '지난번과 거의 그대로예요');
  assert.deepEqual(G.change(G.metric('waist'), w, '2026-11-15'), { start: null, last: null });
  assert.equal(G.startText('waist', -2.8), '처음보다 2.8% 줄었어요');
});

test('GG2 변화율만 공개하면 공개 값 어디에도 원래 수치가 없다', () => {
  const it = G.shareItem(LOGS, 'waist', '2026-12-13', 'pct');
  assert.deepEqual(it, { mode: 'pct', date: '2026-12-13', start: -2.8, last: -1.4 });
  assert.equal(G.shareItem(LOGS, 'waist', '2026-12-13', 'val').val, 70);
  assert.equal(G.shareItem(LOGS, 'waist', '2026-12-13', 'no'), null);
});

test('GG3 나만으로 고르면 그 기록은 빠지고, 전에 보여 준 다른 날 기록은 남는다', () => {
  const old = { waist: { mode: 'pct', date: '2026-11-29', start: -1.4, last: -1.4 }, hip: { mode: 'val', date: '2026-12-13', start: 1.1, last: 0, val: 93 } };
  assert.deepEqual(G.applyModes(LOGS, old, ALLNO), { waist: old.waist });
  assert.deepEqual(Object.keys(G.applyModes(LOGS, old, Object.assign({}, ALLNO, { wt: 'pct' }))), ['waist', 'wt']);
});

test('GG4 보여 준 기록을 고치거나 지우면 다시 고를 때까지 거둔다 · 다른 날은 변화만 다시 계산', () => {
  const its = { waist: G.shareItem(LOGS, 'waist', '2026-12-13', 'val'), hip: G.shareItem(LOGS, 'hip', '2026-12-13', 'pct') };
  const edited = [body('2026-12-13', 69, 93, 54), LOGS[1], LOGS[2]];
  assert.deepEqual(Object.keys(G.reshare(edited, its, '2026-12-13', G.changedKeys(LOGS[0], edited[0]))), ['hip']);
  const first = [LOGS[0], LOGS[1], body('2026-11-15', 80, 92, 54)];
  assert.equal(G.reshare(first, its, '2026-11-15', ['waist']).waist.start, -12.5);
  assert.deepEqual(G.reshare(LOGS.slice(1), its, '2026-12-13', G.changedKeys(LOGS[0], null)), {});
});

test('GG5 슈팅 성공률: %p 변화 · 최근 5번 합치기 · 개수 공개', () => {
  const s = [['2026-12-20', 4, 10], ['2026-12-22', 6, 10], ['2026-12-24', 14, 20]].map(([date, made, tries]) => ({ date, v: { made, tries } }));
  const l = G.series(s, 'shot');
  assert.deepEqual(G.change(G.metric('shot'), l, '2026-12-24'), { start: 30, last: 10 });
  assert.equal(G.startText('shot', 30), '처음보다 30%p 올랐어요');
  assert.deepEqual(G.recentShot(l), { n: 3, made: 24, tries: 40, pct: 60 });
  assert.equal(G.itemText('shot', G.shareItem(s, 'shot', '2026-12-24', 'val')).main, '20개 중 14개');
  const pct = G.shareItem(s, 'shot', '2026-12-24', 'pct');
  assert.ok(!('val' in pct) && !('tries' in pct));
});

test('GG6 적기: 인치 → cm, 안 고친 칸은 그대로, 틀린 숫자 · 넣은 개수가 찬 개수보다 많으면 막기', () => {
  const g = ['tape', 'inbody', 'shot'];
  const e = { waist: '', hip: '', smm: '', fat: '', pbf: '', wt: '', made: '', tries: '10' };
  assert.equal(G.read(Object.assign({}, e, { waist: '28' }), 'in', g, null).v.waist, 71.12);
  assert.ok(G.read(e, 'in', g, null).empty);
  const prev = { date: 'x', v: { waist: 70.33, wt: 54 } };
  const same = G.read(Object.assign({}, e, { waist: G.toInput('waist', prev, 'in') }), 'in', ['tape'], prev).v;
  assert.deepEqual(same, { waist: 70.33, wt: 54 }, '안 보이는 묶음의 옛 값도 남음');
  assert.ok(G.read(Object.assign({}, e, { waist: 'abc' }), 'in', g, null).errors.waist);
  assert.ok(G.read(Object.assign({}, e, { waist: '28' }), 'cm', g, null).errors.waist);
  assert.ok(G.read(Object.assign({}, e, { made: '11' }), 'in', g, null).errors.made);
  assert.deepEqual(G.read(Object.assign({}, e, { made: '0' }), 'in', ['shot'], null).v, { made: 0, tries: 10 });
  assert.equal(G.convert('28.0', 'cm'), '71.1');
});

function harness(mine = '다진', other = '준민') {
  global.RT = global.RT || {}; global.RT.gauge = G; global.RT.viewGauge = V;
  require('../js/app-gauge.js');
  const calls = [], db = {}; let fail = null;
  const ok = (n, a) => { calls.push([n, a]); return fail ? Promise.reject(fail) : Promise.resolve(); };
  const store = {
    watchGaugeLogs: (u, next) => { calls.push(['watchLogs', u]); db.logs = next; next([]); return () => {}; },
    watchGaugeSet: (u, next) => { next(null); return () => {}; },
    watchGaugeShare: (u, next) => { calls.push(['watchShare', u]); db['s-' + u] = next; next(null); return () => {}; },
    saveGaugeLog: (u, log, share, set) => ok('log', JSON.parse(JSON.stringify({ u, log, share, set }))),
    deleteGaugeLog: (u, date, share) => ok('del', { date, share }),
    saveGaugeShare: (u, share, set) => ok('share', JSON.parse(JSON.stringify({ u, share, set })))
  };
  const toasts = [];
  const c = global.RT.appGauge.create({ store: () => store, render() {}, toast: (t) => toasts.push(t), me: () => 'a', partner: () => 'b', nameOf: (u) => ({ a: mine, b: other }[u]), focus() {}, todayKey: () => '2026-12-27' });
  const click = (act, v) => c.act(act, { getAttribute: () => v });
  return { c, click, calls, db, toasts, setFail: (e) => { fail = e; } };
}

test('GG7 흐름: 고르기 → 적기 → 저장 직후엔 비공개 → 변화율만 공개, 저장 묶음에 수치 없음', async () => {
  const h = harness(); h.c.tick(); h.click('gg-open');
  assert.match(h.c.screenHtml(), /기록할 것/);
  h.click('gg-group', 'tape'); h.c.input('gg-goal', '하체'); h.click('gg-setup-save');
  h.db.logs([{ date: '2026-12-13', v: { waist: 71.12, hip: 92 } }]);
  h.click('gg-add'); h.c.input('gg-waist', '27.3'); h.c.input('gg-hip', '37'); h.click('gg-save');
  const saved = h.calls.filter((x) => x[0] === 'log')[0][1];
  assert.deepEqual(saved.share.items, {}, '저장만으로는 아무것도 공개되지 않음');
  assert.match(h.c.screenHtml(), /공개 정하기/);
  h.click('gg-mode', 'waist:pct'); h.click('gg-share-save');
  const sh = h.calls.filter((x) => x[0] === 'share').pop()[1];
  assert.deepEqual(sh.share.items, { waist: { mode: 'pct', date: '2026-12-27', start: -2.5, last: -2.5 } });
  assert.equal(sh.set.modes.waist, 'pct');
  assert.ok(!JSON.stringify(sh.share).includes('27.3') && !JSON.stringify(sh.share).includes('69.3'));
  assert.match(h.c.screenHtml(), /변화율 공개/);
  // 짝꿍 기록은 구독하지 않는다
  assert.deepEqual(h.calls.filter((x) => x[0] === 'watchLogs').map((x) => x[1]), ['a']);
});

test('GG8 짝꿍 화면: 보여 준 것만 나오고 숨긴 것은 표시도 없음 · 비었을 때', () => {
  const h = harness(); h.c.tick(); h.click('gg-open'); h.click('gg-who', 'partner');
  assert.match(h.c.screenHtml(), /준민 님이 보여 준 기록이 여기에 나와요/);
  h.db['s-b']({ goal: '축구', items: { shot: { mode: 'val', date: '2026-12-27', start: 20, last: 20, val: 7, tries: 10 } } });
  const html = h.c.screenHtml();
  assert.match(html, /10개 중 7개/); assert.doesNotMatch(html, /허리|비공개|나만/);
  assert.match(V.entry(h.c.entryModel()), /준민 님이 12월 27일 기록을 보여 줬어요/);
  assert.doesNotMatch(V.entry(h.c.entryModel()), /7개/);
});

test('GG9 저장 실패: 적던 화면으로 돌아오고 적은 값이 남는다', async () => {
  const h = harness('준민', '다진'); h.c.tick(); h.click('gg-open'); h.click('gg-group', 'shot'); h.click('gg-setup-save');
  h.setFail({ code: 'permission-denied' });
  h.click('gg-add'); h.c.input('gg-made', '7'); h.click('gg-save');
  await new Promise((r) => setTimeout(r, 0));
  assert.match(h.toasts.pop(), /저장 규칙 배포 전/);
  assert.match(h.c.screenHtml(), /id="gg-made"[^>]*value="7"/);
  assert.equal(h.c._st().logs.length, 0);
});

test('GG10 색은 토큰만 · 파일이 index · 서비스워커에 · 규칙에 본인만 읽기 · 글은 이스케이프', () => {
  assert.doesNotMatch(read('styles/gauge.css').replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgb/);
  for (const f of ['js/gauge.js', 'js/view-gauge.js', 'js/app-gauge.js', 'styles/gauge.css']) { assert.ok(read('index.html').includes(f), f); assert.ok(read('sw.js').includes(f), f); }
  assert.match(read('firestore.rules'), /match \/logs\/\{date\} \{\s*allow read, delete: if isMember\(\) && request\.auth\.uid == uid;/);
  assert.doesNotMatch(V.home({ who: 'partner', meName: 'a', pname: 'b', theirs: { goal: '<img>', rows: [] } }), /<img>/);
});

test('GG11 사람마다 맞는 지표만: 준민은 슈팅 · 인바디, 다진은 줄자 · 인바디 · 전에 고른 다른 묶음도 안 보임', () => {
  assert.deepEqual(G.groupsFor('준민', '다진'), ['shot', 'inbody']);
  assert.deepEqual(G.groupsFor('다진', '준민'), ['tape', 'inbody']);
  assert.deepEqual(G.groupsFor('곰', '준민'), ['tape', 'inbody']);
  assert.equal(G.groupsFor('곰', '토끼').length, 3);
  const d = harness(); d.c.tick(); d.click('gg-open');
  assert.match(d.c.screenHtml(), /줄자/); assert.doesNotMatch(d.c.screenHtml(), /슈팅/);
  const j = harness('준민', '다진'); j.c.tick(); j.click('gg-open');
  assert.match(j.c.screenHtml(), /슈팅/); assert.doesNotMatch(j.c.screenHtml(), /줄자/);
  j.c._st().set = { goal: '', groups: ['tape', 'shot'], unit: 'in', modes: {} };
  assert.match(j.c.screenHtml(), /gg-inbody/); assert.doesNotMatch(d.c.screenHtml(), /data-act="gg-inbody"/);
  j.click('gg-add'); assert.doesNotMatch(j.c.screenHtml(), /허리/); assert.match(j.c.screenHtml(), /찬 개수/);
});
