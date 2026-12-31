// 단백질 칸 보안 규칙 시험 PR1~PR3 (docs/gauge/protein.md — 에뮬레이터 필요, bash scripts/emu-rules.sh)
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, serverTimestamp, deleteDoc, collection, getDocs } = require('firebase/firestore');
const EMAIL = { 'u-junmin': 'a@test.dev', 'u-dajin': 'b@test.dev', 'u-stranger': 'z@test.dev' };
const HOST = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085').split(':');
const J = 'u-junmin', D = 'u-dajin', X = 'u-stranger', MON = '2026-01-05';
let env;
before(async () => { env = await initializeTestEnvironment({ projectId: process.env.GCLOUD_PROJECT || 'demo-danjjakkung', firestore: { rules: readFileSync(process.env.RULES_FILE, 'utf8'), host: HOST[0], port: Number(HOST[1]) } }); });
after(() => env.cleanup());
beforeEach(async () => { await env.clearFirestore(); await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); for (const u of [J, D]) await setDoc(doc(db, 'members', u), { name: u }); }); });
const as = (uid) => env.authenticatedContext(uid, { email: EMAIL[uid], email_verified: true }).firestore();
const put = (who, p, d) => setDoc(doc(as(who), p), Object.assign({ updatedAt: serverTimestamp() }, d));

test('PR1 앱의 진짜 저장 함수: 요일마다 따로 남고 공개 값까지 한 묶음', async () => {
  const compat = require('firebase/compat/app').default || require('firebase/compat/app'); require('firebase/compat/firestore'); globalThis.firebase = compat;
  const S = require('../../js/store.js').createStore(as(D)), x = (t, n, share) => S.saveProtein(D, { goal: 4, monday: MON, t, n, share });
  await x(0, 4, { date: MON, plus: false }); await x(1, 2, { date: '', plus: false }); await x(1, 3, { date: '', plus: false });
  assert.deepEqual((await getDoc(doc(as(D), 'protein', D, 'weeks', MON))).data().n, { 0: 4, 1: 3 });
  assert.equal((await getDoc(doc(as(J), 'proteinShare', D))).data().date, '');
  // 지난 기록(v98): 지난 날만 고치고 다른 요일은 그대로 · 주 목록은 본인만
  await S.saveProteinDay(D, { monday: MON, t: 0, n: 1 }); await S.saveProteinDay(D, { monday: '2025-12-29', t: 6, n: 5 });
  assert.deepEqual((await getDoc(doc(as(D), 'protein', D, 'weeks', MON))).data().n, { 0: 1, 1: 3 });
  assert.equal((await getDocs(collection(as(D), 'protein', D, 'weeks'))).size, 2); await assertFails(getDocs(collection(as(J), 'protein', D, 'weeks')));
});
test('PR2 칸 수와 목표는 본인만, 공개 값은 둘이 읽고 본인만 쓴다', async () => {
  await assertSucceeds(put(D, 'protein/' + D, { goal: 4 })); await assertSucceeds(put(D, `protein/${D}/weeks/${MON}`, { n: { 0: 2 } })); await assertSucceeds(put(D, 'proteinShare/' + D, { date: MON, plus: true }));
  for (const u of [J, X]) { await assertFails(getDoc(doc(as(u), 'protein', D))); await assertFails(getDoc(doc(as(u), 'protein', D, 'weeks', MON))); await assertFails(put(u, 'protein/' + D, { goal: 4 })); await assertFails(put(u, `protein/${D}/weeks/${MON}`, { n: {} })); await assertFails(put(u, 'proteinShare/' + D, { date: '', plus: false })); }
  await assertSucceeds(getDoc(doc(as(J), 'proteinShare', D))); await assertFails(getDoc(doc(as(X), 'proteinShare', D))); await assertFails(deleteDoc(doc(as(D), 'protein', D)));
});
test('PR3 이상한 값 거부 · 알림 스위치', async () => {
  for (const d of [{ goal: 2 }, { goal: 10 }, { goal: '4' }, { goal: 4.5 }, { goal: 4, kg: 50 }]) await assertFails(put(D, 'protein/' + D, d));
  for (const d of [{ n: { 7: 1 } }, { n: { 0: 11 } }, { n: { 6: -1 } }, { n: { 3: 'x' } }, { n: 1 }, { n: {}, x: 1 }]) await assertFails(put(D, `protein/${D}/weeks/${MON}`, d));
  for (const m of ['2026-01-06', '2099-01-05', 'x']) await assertFails(put(D, `protein/${D}/weeks/${m}`, { n: { 0: 1 } }));
  for (const d of [{ date: '2099-01-05', plus: false }, { date: 'x', plus: false }, { date: MON, plus: 1 }, { date: MON, plus: true, n: 5 }]) await assertFails(put(D, 'proteinShare/' + D, d));
  await assertSucceeds(setDoc(doc(as(D), 'users', D), { proNotify: false }, { merge: true })); await assertFails(setDoc(doc(as(D), 'users', D), { proNotify: 'x' }, { merge: true }));
});
