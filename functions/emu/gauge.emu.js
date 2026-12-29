// 단짝 성장판 보안 규칙 시험 G1~G5 (docs/gauge/spec.md — 에뮬레이터 필요, bash scripts/emu-rules.sh)
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const { readFileSync } = require('node:fs');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, writeBatch, serverTimestamp, collection, collectionGroup, getDocs, deleteDoc } = require('firebase/firestore');
const EMAIL = { 'u-junmin': 'a@test.dev', 'u-dajin': 'b@test.dev', 'u-stranger': 'z@test.dev' };
const HOST = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085').split(':');
const J = 'u-junmin', D = 'u-dajin', X = 'u-stranger', DAY = '2026-01-10';
let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: process.env.GCLOUD_PROJECT || 'demo-danjjakkung', firestore: { rules: readFileSync(process.env.RULES_FILE, 'utf8'), host: HOST[0], port: Number(HOST[1]) } });
});
after(() => env.cleanup());
beforeEach(() => env.clearFirestore());
const as = (uid) => env.authenticatedContext(uid, { email: EMAIL[uid], email_verified: true }).firestore();
const SET = { goal: '하체', groups: ['tape', 'inbody'], unit: 'in', modes: { waist: 'pct' } };
const log = (db, uid, day, v, extra) => setDoc(doc(db, 'gauge', uid, 'logs', day), Object.assign({ v, updatedAt: serverTimestamp() }, extra));
const share = (db, uid, items, extra) => setDoc(doc(db, 'gaugeShare', uid), Object.assign({ goal: '하체', items, updatedAt: serverTimestamp() }, extra));

test('G1 내 기록 · 설정은 나만 읽는다 — 짝꿍도 한 건 · 목록 · 설정 모두 거부', async () => {
  await assertSucceeds(log(as(D), D, DAY, { waist: 70, hip: 93 }));
  await assertSucceeds(setDoc(doc(as(D), 'gauge', D), Object.assign({ updatedAt: serverTimestamp() }, SET)));
  await assertSucceeds(getDocs(collection(as(D), 'gauge', D, 'logs')));
  for (const u of [J, X]) {
    await assertFails(getDoc(doc(as(u), 'gauge', D, 'logs', DAY)));
    await assertFails(getDocs(collection(as(u), 'gauge', D, 'logs')));
    await assertFails(getDocs(collectionGroup(as(u), 'logs')));
    await assertFails(getDoc(doc(as(u), 'gauge', D)));
    await assertFails(getDocs(collection(as(u), 'gauge')));
  }
});
test('G2 공개 값은 둘 다 읽고 본인만 쓴다', async () => {
  await assertSucceeds(share(as(D), D, { waist: { mode: 'pct', date: DAY, start: -3.5, last: 0 } }));
  await assertSucceeds(getDoc(doc(as(J), 'gaugeShare', D)));
  await assertFails(getDoc(doc(as(X), 'gaugeShare', D)));
  await assertFails(share(as(J), D, {}));
  await assertFails(share(as(D), D, { nope: 1 }));
  await assertFails(share(as(D), D, {}, { extra: 1 }));
});
test('G3 남의 기록은 못 쓰고 못 지운다', async () => {
  await log(as(D), D, DAY, { waist: 70 });
  await assertFails(log(as(J), D, DAY, { waist: 71 }));
  await assertFails(deleteDoc(doc(as(J), 'gauge', D, 'logs', DAY)));
  await assertSucceeds(deleteDoc(doc(as(D), 'gauge', D, 'logs', DAY)));
});
test('G4 이상한 값 거부: 범위 밖 · 모르는 칸 · 미래 · 넣은 개수 > 찬 개수 · 한쪽만', async () => {
  const d = as(J);
  await assertSucceeds(log(d, J, DAY, { made: 7, tries: 10 }));
  await assertSucceeds(log(d, J, DAY, { made: 0, tries: 10, waist: 71.12 }));
  for (const v of [{ waist: 5 }, { nope: 1 }, {}, { made: 11, tries: 10 }, { made: 7 }, { tries: 10 }, { made: 1.5, tries: 10 }, { wt: '54' }]) await assertFails(log(d, J, DAY, v));
  await assertFails(log(d, J, '2099-01-01', { made: 7, tries: 10 }));
  await assertFails(log(d, J, 'abc', { made: 7, tries: 10 }));
});
test('G5 앱이 쓰는 묶음(기록 + 공개 값 + 설정)이 통과한다', async () => {
  const db = as(D), b = writeBatch(db);
  b.set(doc(db, 'gauge', D, 'logs', DAY), { v: { waist: 70 }, updatedAt: serverTimestamp() });
  b.set(doc(db, 'gaugeShare', D), { goal: '', items: {}, updatedAt: serverTimestamp() });
  b.set(doc(db, 'gauge', D), Object.assign({}, SET, { updatedAt: serverTimestamp() }));
  await assertSucceeds(b.commit());
});
test('G6 서로 보기 (v97): 받아들임 표시와 가릴 것 · 한눈 문서는 둘이 읽고 본인만 · 이상한 값 거부', async () => {
  const set = (x) => setDoc(doc(as(D), 'gauge', D), Object.assign({}, SET, { updatedAt: serverTimestamp() }, x));
  await assertSucceeds(set({ open: true, modes: { waist: 'val', workout: 'val', protein: 'pct' } })); await assertFails(set({ open: 'x' })); await assertFails(set({ modes: { nope: 'val' } }));
  const b = (u, uid, x) => setDoc(doc(as(u), 'boardShare', uid), Object.assign({ day: DAY, w: ['A1', '', 'B', '', 'C', 'c', 'c1'], p: { n: 3, goal: 4 }, updatedAt: serverTimestamp() }, x));
  await assertSucceeds(b(D, D)); await assertSucceeds(b(D, D, { w: null, p: null })); await assertSucceeds(getDoc(doc(as(J), 'boardShare', D))); await assertFails(getDoc(doc(as(X), 'boardShare', D)));
  await assertFails(b(J, D)); await assertFails(b(X, D)); await assertFails(deleteDoc(doc(as(D), 'boardShare', D)));
  for (const x of [{ day: '2099-01-01' }, { day: 'x' }, { w: ['A'] }, { w: ['Z', '', '', '', '', '', ''] }, { p: { n: 11, goal: 4 } }, { p: { n: 1, goal: 2 } }, { p: { n: 1, goal: 4, kg: 1 } }, { extra: 1 }]) await assertFails(b(D, D, x));
});
