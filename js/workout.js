/* 단짝 성장판 · 운동 계획 (docs/gauge/workout.md) — 계산만. 화면 상태는 js/app-workout.js, 그리기는 js/view-workout.js.
   계획 내용(운동 이름 · 식사 · 주의)은 저장소에 적지 않는다. 앱에서 적어 Firestore(workout/{uid})에만 둔다 — 저장소가 공개라서.
   한 주 = 월요일부터. 요일 번호 0(월)~6(일). 체크는 요일이 아니라 운동(A · B · C)에 붙는다. */
(function (root) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var D = NODE ? require('./dates.js') : root.RT.dates;
  var DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  var LETTERS = ['A', 'B', 'C'];
  var SLOTS = [0, 2, 4, 6]; // 웨이트 자리: 월 · 수 · 금, 밀리면 일
  var HOME = { A: 0, B: 2, C: 4 }; // 글자마다 정해진 요일 — 다른 글자가 빠져도 안 옮긴다
  var KINDS = { A: 'A', B: 'B', C: 'C', end: '웨이트 뒤', core: '매일 코어', cardio: '유산소', food: '식사', care: '주의' };
  var MAX = { secs: 16, items: 14, t: 24, n: 80, s: 20, c: 160 };

  // ── 계획 글 ──
  function clip(v, n) { return String(v == null ? '' : v).replace(/[\s|]+/g, ' ').replace(/\[/g, '(').replace(/\]/g, ')').trim().slice(0, n).trim(); }
  function newId(used) {
    var id;
    do { id = 'x' + Math.random().toString(36).slice(2, 8); } while (id.length < 4 || used[id]);
    used[id] = 1; return id;
  }
  function single(k) { return k !== 'food' && k !== 'care'; }
  /** 저장 문서 → 쓸 수 있는 모양 (이상한 값은 버림). 계획이 비었으면 null */
  function clean(d) {
    if (!d || !Array.isArray(d.secs)) return null;
    var used = {}, seen = {}, secs = [];
    d.secs.slice(0, MAX.secs).forEach(function (s) {
      if (!s || !Object.prototype.hasOwnProperty.call(KINDS, s.k) || !Array.isArray(s.items)) return;
      var t = single(s.k) ? '' : clip(s.t, MAX.t);
      var items = s.items.slice(0, MAX.items).map(function (x) {
        if (!x || typeof x !== 'object') return null;
        var n = clip(x.n, MAX.n); if (!n) return null;
        var id = /^x[a-z0-9]{3,10}$/.test(x.id) && !used[x.id] ? x.id : newId(used); used[id] = 1;
        return { id: id, n: n, s: clip(x.s, MAX.s), c: clip(x.c, MAX.c) };
      }).filter(Boolean);
      var same = seen[s.k + '|' + t];
      if (same) same.items = same.items.concat(items).slice(0, MAX.items); else secs.push(seen[s.k + '|' + t] = { k: s.k, t: t, items: items });
    });
    if (!secs.some(function (s) { return s.items.length; })) return null;
    var from = isNaN(D.parse(d.from)) ? '' : d.from, to = isNaN(D.parse(d.to)) ? '' : d.to;
    if (from && to && from > to) to = '';
    return { from: from, to: to, secs: secs };
  }
  function sec(plan, k) { return plan.secs.filter(function (s) { return s.k === k; })[0] || null; }
  function items(plan, k) { var s = sec(plan, k); return s ? s.items : []; }
  function letters(plan) { return LETTERS.filter(function (l) { return items(plan, l).length; }); }
  function workItems(plan, l) { return items(plan, l).concat(items(plan, 'end')); }

  /** 계획 → 글. 고치기 화면에서 한꺼번에 고칠 때 */
  function toText(plan) {
    var out = [];
    if (plan.from || plan.to) out.push('[기간] ' + (plan.from || '') + ' ~ ' + (plan.to || ''));
    plan.secs.forEach(function (s) {
      out.push('', '[' + KINDS[s.k] + (s.t ? ': ' + s.t : '') + ']');
      s.items.forEach(function (x) { out.push(single(s.k) && s.k !== 'cardio' ? x.n + (x.s || x.c ? ' | ' + x.s : '') + (x.c ? ' | ' + x.c : '') : x.n + (x.c ? ' | ' + x.c : '')); });
    });
    return out.join('\n').trim();
  }
  /** 글 → { plan, error }. 같은 묶음에 같은 이름이 있으면 번호(id)를 이어받아 체크가 남는다 */
  function parseText(text, old) {
    var plan = { from: '', to: '', secs: [] }, cur = null, error = '', used = {}, byName = {};
    if (old) old.secs.forEach(function (s) { s.items.forEach(function (x) { used[x.id] = 1; var key = s.k + '|' + s.t + '|' + x.n; (byName[key] = byName[key] || []).push(x.id); }); });
    function fail(i, msg) { if (!error) error = (i + 1) + '번째 줄: ' + msg; }
    String(text || '').split(/\r?\n/).forEach(function (raw, i) {
      var line = raw.trim(); if (!line) return;
      var h = /^\[([^\]:：]+)(?:[:：]([^\]]*))?\]\s*(.*)$/.exec(line);
      if (h) {
        var name = h[1].trim(), t = clip(h[2], MAX.t);
        if (name === '기간') {
          var p = h[3].split('~').map(function (x) { return x.trim(); }), a = p[0] || '', b = p[1] || '';
          if ((a && isNaN(D.parse(a))) || (b && isNaN(D.parse(b))) || p.length > 2) return fail(i, '기간은 2026-01-05 ~ 2026-03-01 처럼 적어 주세요');
          if (a && b && a > b) return fail(i, '끝나는 날이 시작하는 날보다 빨라요');
          plan.from = a; plan.to = b; cur = null; return;
        }
        var k = Object.keys(KINDS).filter(function (x) { return KINDS[x] === name; })[0];
        if (!k) { cur = null; return fail(i, '모르는 묶음이에요 (' + name + ')'); }
        if (h[3].trim()) return fail(i, '묶음 이름 뒤에는 줄을 바꿔 주세요');
        if (single(k) && sec(plan, k)) return fail(i, '[' + name + '] 묶음이 두 번 나와요');
        if (plan.secs.some(function (x) { return x.k === k && x.t === t; })) return fail(i, '[' + name + (t ? ': ' + t : '') + '] 묶음이 두 번 나와요. 제목을 다르게 적어 주세요');
        if (plan.secs.length >= MAX.secs) return fail(i, '묶음이 너무 많아요');
        cur = { k: k, t: single(k) ? '' : t, items: [] }; plan.secs.push(cur); return;
      }
      if (!cur) return fail(i, '먼저 [A] 처럼 묶음 이름을 적어 주세요');
      if (cur.items.length >= MAX.items) return fail(i, '한 묶음에는 ' + MAX.items + '개까지 적을 수 있어요');
      var c = line.split('|').map(function (x) { return x.trim(); }), three = single(cur.k) && cur.k !== 'cardio';
      if (!c[0]) return fail(i, '이름이 비어 있어요');
      if (c.length > (three ? 3 : 2)) return fail(i, '| 가 너무 많아요');
      var s = three ? c[1] || '' : '', memo = three ? c[2] || '' : c[1] || '';
      if (c[0].length > MAX.n || s.length > MAX.s || memo.length > MAX.c) return fail(i, '글이 너무 길어요');
      var q = byName[cur.k + '|' + cur.t + '|' + clip(c[0], MAX.n)], id = q && q.length ? q.shift() : newId(used);
      cur.items.push({ id: id, n: clip(c[0], MAX.n), s: clip(s, MAX.s), c: clip(memo, MAX.c) });
    });
    if (!error && !letters(plan).length) error = '[A] 묶음에 운동을 하나 이상 적어 주세요';
    return { plan: error ? null : clean(plan), error: error };
  }

  // ── 한 주 ──
  /** 'YYYY-MM-DD' → { monday, t: 0(월)~6(일) } */
  function weekOf(key) { var n = D.parse(key), t = (D.parts(n).w + 6) % 7; return { monday: D.toKey(n - t), t: t }; }
  function isDay(n) { return typeof n === 'number' && n % 1 === 0 && n >= -1 && n <= 6; }
  /** 한 주 기록 → 빈칸을 채운 모양 */
  function week(d) {
    d = d || {};
    var place = {}, core = {};
    LETTERS.forEach(function (l) { if (d.place && isDay(d.place[l])) place[l] = d.place[l]; });
    DAYS.forEach(function (_, i) { var c = d.core && d.core[i]; if (Array.isArray(c) && c.length) core[i] = c.slice(); });
    var u = d.undo && typeof d.undo === 'object' && isDay(d.undo.at) ? { at: d.undo.at, place: week({ place: d.undo.place }).place } : null;
    return { done: Array.isArray(d.done) ? d.done.slice() : [], fin: Array.isArray(d.fin) ? d.fin.filter(function (l) { return LETTERS.indexOf(l) >= 0; }) : [],
      place: place, core: core, cardio: d.cardio && (d.cardio.d === 5 || d.cardio.d === 6) && d.cardio.n ? { d: d.cardio.d, n: String(d.cardio.n) } : null, undo: u };
  }

  /** 오늘의 한 주 모양. eff[글자] = 요일 번호(-1 = 이번 주에는 뺌), missed = 지났는데 못 한 것 */
  function state(plan, wk, todayKey) {
    var w = weekOf(todayKey), t = w.t, mon = D.parse(w.monday);
    var lo = plan.from ? Math.max(0, D.parse(plan.from) - mon) : 0, hi = plan.to ? Math.min(6, D.parse(plan.to) - mon) : 6;
    var m = { plan: plan, wk: wk, t: t, monday: w.monday, lo: lo, hi: hi, letters: letters(plan), base: {}, eff: {}, closed: {}, hold: {}, all: {}, missed: [] };
    m.phase = t < lo ? 'before' : t > hi ? 'after' : 'on';
    if (lo > 6 || hi < 0) { m.letters.forEach(function (l) { m.eff[l] = m.base[l] = -1; }); return m; }
    var slots = SLOTS.filter(function (d) { return d >= lo && d <= hi; }), used = {};
    m.letters.forEach(function (l) { if (l in wk.place) { var p = wk.place[l]; m.base[l] = p < 0 || used[p] ? -1 : p; if (m.base[l] >= 0) used[p] = 1; } });
    m.letters.forEach(function (l) {
      if (l in m.base) return;
      var p = slots.filter(function (d) { return d >= HOME[l] && !used[d]; })[0];
      m.base[l] = p === undefined ? -1 : p; if (p !== undefined) used[p] = 1;
    });
    m.letters.forEach(function (l) {
      var on = workItems(plan, l).filter(function (x) { return wk.done.indexOf(tag(l, x.id)) >= 0; }).length;
      // 그 뒤에 계획에서 빠진 운동의 체크도 센다 (한 것이 못 한 것으로 바뀌지 않게)
      var some = wk.done.some(function (k) { return k.indexOf(l + ':') === 0 && !items(plan, 'end').some(function (x) { return tag(l, x.id) === k; }); });
      m.all[l] = on === workItems(plan, l).length;
      // 지난 날에 하나라도 했으면 한 만큼으로 마친 것으로 본다 (다시 하라고 하지 않는다)
      m.closed[l] = m.base[l] >= 0 && (wk.fin.indexOf(l) >= 0 || m.all[l] || (some && m.base[l] < t));
      m.hold[l] = some && m.base[l] === t && !m.closed[l]; // 오늘 하는 중인 것은 다른 날로 옮기지 않는다
      m.eff[l] = m.base[l];
      if (m.base[l] >= 0 && m.base[l] < t && !m.closed[l]) m.missed.push(l);
    });
    m.missed.sort(function (a, b) { return m.base[a] - m.base[b]; });
    // 고르기 전에도 주말 칸에 저절로 나온다. 두 개 넘게 밀렸거나 일요일이 차 있으면 순서대로 다시 놓는다
    if (m.missed.length === 1 && hi === 6 && !m.letters.some(function (l) { return m.base[l] === 6; })) m.eff[m.missed[0]] = 6;
    else if (m.missed.length) m.eff = arrange(m, t);
    return m;
  }
  function tag(l, id) { return l + ':' + id; }
  /** 남은 것을 A → B → C 순서로 from 부터의 자리에 놓는다. 자리가 모자라면 뒤의 것을 뺀다. fixed 는 오늘로 못 박는다 */
  function arrange(m, from, fixed) {
    var out = {}, used = {};
    m.letters.forEach(function (l) { if (m.closed[l] || m.hold[l]) { out[l] = m.base[l]; used[m.base[l]] = 1; } else if (l === fixed) { out[l] = m.t; used[m.t] = 1; } });
    var slots = SLOTS.filter(function (d) { return d >= from && d >= m.lo && d <= m.hi && !used[d]; });
    m.letters.forEach(function (l) { if (!(l in out)) out[l] = m.base[l] < 0 || !slots.length ? -1 : slots.shift(); });
    return out;
  }
  function on(m, d) { return m.letters.filter(function (l) { return m.eff[l] === d; })[0] || null; }

  /** 못 한 운동을 언제 할지 고르는 것들. rest = 오늘 운동을 쉬겠다고 눌렀을 때 */
  function options(m, rest) {
    var today = on(m, m.t), X = m.missed.slice();
    if (today && m.hold[today]) rest = false; // 이미 시작했으면 쉬는 날이 아니다
    if (rest && today && !m.closed[today] && X.indexOf(today) < 0) X.push(today);
    if (!X.length) return [];
    var from = rest ? m.t + 1 : m.t, cands = [], push = arrange(m, from);
    var free6 = m.hi === 6 && from <= 6 && !m.letters.some(function (l) { return m.eff[l] === 6 && l !== X[0]; });
    function copy(p, l, d) { var o = {}; m.letters.forEach(function (x) { o[x] = x === l ? d : p[x]; }); return o; }
    cands.push(['push', push]);
    // 월요일 것만: 하루만 미루기 (나머지는 그대로)
    if (X.length === 1 && m.base[X[0]] === 0 && from <= 1 && m.hi >= 1 && !m.letters.some(function (l) { return m.eff[l] === 1; })) cands.push(['next', copy(m.eff, X[0], 1)]);
    var later = m.letters.filter(function (l) { return l !== X[0] && !m.closed[l] && m.eff[l] >= 0; });
    if (X.length === 1 && free6 && later.length <= 1) cands.push(['stay', copy(m.eff, X[0], 6)]);
    var skip = {}; m.letters.forEach(function (l) { skip[l] = !m.closed[l] && !m.hold[l] && push[l] === 6 ? -1 : push[l]; });
    cands.push(['skip', skip]);
    var seen = {};
    return cands.filter(function (c) { var k = m.letters.map(function (l) { return c[1][l]; }).join(); if (seen[k]) return false; seen[k] = 1; return true; }).map(function (c, i) { return label(m, X, c[0], c[1], i === 0); });
  }
  var NUM = ['', '한', '두', '세'];
  function dayName(m, d) { return d === m.t ? '오늘' : DAYS[d] + '요일'; }
  function dayAt(m, d) { return d === m.t ? '오늘' : DAYS[d] + '요일에'; }
  function label(m, X, id, p, first) {
    var open = m.letters.filter(function (l) { return !m.closed[l] && m.base[l] >= 0; });
    var placed = open.filter(function (l) { return p[l] >= 0; }).sort(function (a, b) { return p[a] - p[b]; }), gone = open.filter(function (l) { return p[l] < 0; });
    var total = placed.length + m.letters.filter(function (l) { return m.closed[l]; }).length, name, ds;
    if (!placed.length) { name = '이번 주는 여기까지 하기'; ds = gone.join(', ') + '는 이번 주에 빼요'; }
    else if (id === 'skip') { name = '이번 주는 ' + NUM[total] + ' 번만 하기'; ds = placed.map(function (l) { return dayAt(m, p[l]) + ' ' + l; }).join(', ') + '를 하고 ' + gone.join(', ') + '는 빼요'; }
    else {
      var x = p[X[0]] >= 0 ? X[0] : placed[0]; name = dayAt(m, p[x]) + ' ' + x + ' 하기';
      var rest = open.filter(function (l) { return l !== x; });
      ds = rest.length > 1 && rest.every(function (l) { return p[l] === m.base[l]; }) ? rest.join(', ') + '는 그대로 해요' : rest.map(function (l) {
        return p[l] < 0 ? l + '는 이번 주에 빼요' : p[l] === m.base[l] ? dayName(m, p[l]) + ' ' + l + '는 그대로 해요' : l + '는 ' + dayName(m, p[l]) + '로 옮겨요';
      }).join(', ');
    }
    return { id: id, name: name, ds: ds, rec: first && placed.length > 0, place: p };
  }
  /** 옮긴 뒤 안내 한 줄. 남은 것이 없으면 '' */
  function moveText(m) {
    var open = m.letters.filter(function (l) { return !m.closed[l] && m.eff[l] >= 0; }).sort(function (a, b) { return m.eff[a] - m.eff[b]; }), gone = m.letters.filter(function (l) { return m.eff[l] < 0; });
    var a = open.length ? open.map(function (l) { return dayAt(m, m.eff[l]) + ' ' + l; }).join(', ') + '를 해요' : '', b = gone.length ? gone.join(', ') + '는 이번 주에 쉬어요' : '';
    return [a, b].filter(Boolean).join('. ');
  }
  function missText(m) {
    if (m.missed.length === 1) { var d = m.base[m.missed[0]]; return (d === m.t - 1 ? '어제' : DAYS[d] + '요일') + ' ' + m.missed[0] + '를 못 했어요'; }
    return '이번 주 ' + m.missed.join(', ') + '를 못 했어요';
  }

  // ── 바꾸기: 새 한 주 기록을 돌려준다 (받은 것은 그대로) ──
  function without(list, x) { return list.filter(function (y) { return y !== x; }); }
  function basePlace(m) { var p = {}; m.letters.forEach(function (l) { p[l] = m.base[l]; }); return p; }
  function choose(m, rest, id) {
    var o = options(m, rest).filter(function (x) { return x.id === id; })[0]; if (!o) return null;
    var w = week(m.wk), old = w.place; w.place = {};
    m.letters.forEach(function (l) { w.place[l] = o.place[l]; });
    w.undo = { at: m.t, place: old };
    return w;
  }
  function undone(m) { var w = week(m.wk); w.place = w.undo.place; w.undo = null; return w; }
  /** 되돌리면 이미 손댄 운동이 다른 요일로 가 버릴 때는 되돌리지 않는다 */
  function canUndo(m) {
    if (!m.wk.undo) return false;
    var was = state(m.plan, undone(m), D.toKey(D.parse(m.monday) + m.t));
    return !m.letters.some(function (l) { return was.base[l] !== m.base[l] && (m.closed[l] || m.wk.done.some(function (k) { return k.indexOf(l + ':') === 0; })); });
  }
  function undo(m) { return canUndo(m) ? undone(m) : null; }
  /** 다른 날 것을 오늘 하기. 오늘 자리가 비었을 때만 */
  function canPull(m, l) { return m.phase === 'on' && m.letters.indexOf(l) >= 0 && !m.closed[l] && m.eff[l] > m.t && !on(m, m.t); }
  function pull(m, l) {
    if (!canPull(m, l)) return null;
    // 쉬기로 옮긴 것을 마음을 바꿔 오늘 하면 옮기기 전으로
    if (canUndo(m)) { var back = undo(m); if (state(m.plan, back, D.toKey(D.parse(m.monday) + m.t)).eff[l] === m.t) return back; }
    var w = week(m.wk); w.place = basePlace(m); w.place[l] = m.t; w.undo = null;
    // 못 한 것이 많아 오늘 자리에 안 남으면, 이것을 오늘로 두고 나머지를 순서대로 놓는다
    if (state(m.plan, w, D.toKey(D.parse(m.monday) + m.t)).eff[l] !== m.t) w.place = arrange(m, m.t, l);
    return w;
  }
  function toggle(m, l, id) {
    var d = m.eff[l]; if (d === undefined || d < 0 || d > m.t || !workItems(m.plan, l).some(function (x) { return x.id === id; })) return null;
    var w = week(m.wk), k = tag(l, id), was = w.done.indexOf(k) >= 0;
    w.done = was ? without(w.done, k) : w.done.concat([k]);
    // 저절로 다시 놓인 것을 시작하면 나머지도 지금 보이는 자리에 둔다 (체크 하나로 다른 요일이 바뀌지 않게)
    if (m.base[l] !== d) m.letters.forEach(function (x) { w.place[x] = m.eff[x]; });
    w.place[l] = d;
    var full = workItems(m.plan, l).every(function (x) { return w.done.indexOf(tag(l, x.id)) >= 0; });
    if (was) w.fin = without(w.fin, l); else if (full && w.fin.indexOf(l) < 0) w.fin.push(l);
    return w;
  }
  /** 오늘은 여기까지: 한 만큼으로 마치기 · 이어서 하기 */
  function canStop(m, l) { return m.eff[l] === m.t && m.wk.fin.indexOf(l) < 0 && !m.all[l] && items(m.plan, l).some(function (x) { return m.wk.done.indexOf(tag(l, x.id)) >= 0; }); }
  function stop(m, l) { if (!canStop(m, l)) return null; var w = week(m.wk); w.fin.push(l); w.place[l] = m.t; return w; }
  function resume(m, l) { if (m.eff[l] !== m.t || m.all[l] || m.wk.fin.indexOf(l) < 0) return null; var w = week(m.wk); w.fin = without(w.fin, l); return w; }
  /** 못 한 줄 알았는데 했어요: 그날 한 것으로 */
  function did(m, l) {
    if (m.missed.indexOf(l) < 0) return null;
    var w = week(m.wk);
    workItems(m.plan, l).forEach(function (x) { var k = tag(l, x.id); if (w.done.indexOf(k) < 0) w.done.push(k); });
    w.fin.push(l); w.place[l] = m.base[l];
    return w;
  }
  function toggleCore(m, d, id) {
    if (d < m.lo || d > m.t || d > m.hi || !items(m.plan, 'core').some(function (x) { return x.id === id; })) return null;
    var w = week(m.wk), c = w.core[d] || [];
    w.core[d] = c.indexOf(id) >= 0 ? without(c, id) : c.concat([id]);
    if (!w.core[d].length) delete w.core[d];
    return w;
  }
  /** 주말 유산소: 토 · 일 중 하루만 하면 둘 다 끝 */
  function toggleCardio(m, d, id) {
    var x = items(m.plan, 'cardio').filter(function (i) { return i.id === id; })[0], c = m.wk.cardio;
    if (!x || d < 5 || d > m.t || d < m.lo || d > m.hi || (c && c.d !== d)) return null;
    var w = week(m.wk); w.cardio = c && c.n === x.n ? null : { d: d, n: x.n };
    return w;
  }
  /** 오늘 운동 완료인가 (웨이트를 마쳤거나 유산소를 했거나) — 짝꿍에게는 이것만 간다 */
  function doneToday(m) { var l = on(m, m.t); return !!(l && (m.wk.fin.indexOf(l) >= 0 || m.all[l])) || !!(m.wk.cardio && m.wk.cardio.d === m.t); }

  /** 요일 칸 일곱 개 */
  function cells(m) {
    var cardio = items(m.plan, 'cardio').length;
    return DAYS.map(function (n, d) {
      var l = on(m, d), out = d < m.lo || d > m.hi, c = !l && !out && d > 4 && cardio > 0;
      return { d: d, name: n, letter: l, cardio: c, out: out, today: d === m.t, done: l ? !!m.closed[l] : c && !!m.wk.cardio };
    });
  }

  var api = { DAYS: DAYS, LETTERS: LETTERS, KINDS: KINDS, MAX: MAX, clip: clip, newId: newId, clean: clean, sec: sec, items: items, letters: letters, workItems: workItems, toText: toText, parseText: parseText,
    weekOf: weekOf, week: week, state: state, on: on, options: options, moveText: moveText, missText: missText, choose: choose, canUndo: canUndo, undo: undo, canPull: canPull, pull: pull,
    toggle: toggle, canStop: canStop, stop: stop, resume: resume, did: did, toggleCore: toggleCore, toggleCardio: toggleCardio, doneToday: doneToday, cells: cells, tag: tag };
  root.RT = root.RT || {};
  root.RT.workout = api;
  if (NODE) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
