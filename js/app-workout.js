/* 단짝 성장판 · 운동 계획 (docs/gauge/workout.md) — 화면 상태 · 저장 · 구독. js/app-gauge.js 가 만들어 쓴다.
   계산은 js/workout.js, 그리기는 js/view-workout.js.
   지키는 것: 체크 · 옮긴 것(weeks)은 본인만 구독한다. 짝꿍은 계획과 「오늘 운동 완료」만 읽는다 — 규칙도 막음. */
(function (root) {
  'use strict';
  var RT = root.RT, W = RT.workout, V = RT.viewWorkout;

  function create(host, opt) {
    var st, unsub = [], weekUnsub = null, later = null;
    function reset() {
      // srv = 서버에서 마지막으로 받은 한 주. 저장 중(pending)에는 화면이 먼저 바뀐 week 를 보여 준다
      st = { owner: null, off: false, plan: undefined, srvPlan: undefined, share: undefined, srvShare: undefined, today: null, sent: '', exists: false, monday: null, week: null, srv: undefined, pending: 0, view: null, tab: 'work', day: null, ask: false, form: null };
    }
    reset();
    function S() { return host.store(); }
    function me() { return host.me(); }
    function render(f) { host.render(f); }
    function top() { try { root.scrollTo(0, 0); } catch (e) {} }
    /** 누구의 계획인가: 지금은 줄자 · 인바디를 쓰는 사람 것만 */
    function ownerOf() {
      var a = me(), b = host.partner(); if (!a || !b) return null;
      function ok(u, o) { var g = opt.groupsFor(host.nameOf(u), host.nameOf(o)); return g.indexOf('tape') >= 0 && g.indexOf('shot') < 0; }
      return ok(a, b) ? a : ok(b, a) ? b : null;
    }
    function mine() { return !!st.owner && st.owner === me(); }
    function fail() { st.off = true; st.view = null; render(); }
    function tick() {
      if (!S() || !S().watchWorkout) return;
      var o = ownerOf();
      if (o && st.owner !== o) {
        stop(); st.owner = o;
        unsub.push(S().watchWorkout(o, function (d) { st.plan = st.srvPlan = W.clean(d); st.sent = ''; syncShare(); render(); }, fail));
        unsub.push(S().watchWorkoutShare(o, function (d) { st.srvShare = d; if (!st.pending) st.share = d; syncShare(); render(); }, fail));
      }
      if (!mine()) return;
      var key = host.todayKey(), w = W.weekOf(key).monday;
      if (st.today !== key) { st.today = key; st.day = null; st.ask = false; syncShare(); } // 켜 둔 채 자정이 지나면 오늘로
      if (w === st.monday) return;
      if (weekUnsub) { try { weekUnsub(); } catch (e) {} }
      st.monday = w; st.week = null; st.srv = undefined; st.exists = false; st.pending = 0;
      weekUnsub = S().watchWorkoutWeek(o, w, function (d) { if (st.monday !== w) return; st.srv = W.week(d); if (!st.pending) { st.week = st.srv; st.exists = !!d; } syncShare(); render(); }, fail);
    }
    function stop() {
      clearTimeout(later);
      unsub.concat(weekUnsub ? [weekUnsub] : []).forEach(function (f) { try { f(); } catch (e) {} });
      unsub = []; weekUnsub = null; reset();
    }
    function now() { return st.plan && st.week ? W.state(st.plan, st.week, host.todayKey()) : null; }
    function dayText(k) { return Number(k.slice(5, 7)) + '월 ' + Number(k.slice(8, 10)) + '일'; }
    function outText(m) { return m.plan.from && host.todayKey() < m.plan.from ? dayText(m.plan.from) + '부터 시작해요.' : m.plan.to && host.todayKey() > m.plan.to ? '계획 기간이 끝났어요.' : '계획 기간이 아니에요.'; }

    // ── 화면 값 ──
    function doneToday() { return !!st.share && st.share === host.todayKey(); }
    function entryText() { return !st.off && st.plan && st.owner && !mine() && doneToday() ? host.nameOf(st.owner) + ' 님 오늘 운동 완료' : ''; }
    /** 오늘 한 줄. 웨이트가 없는 날은 null */
    function today(m) {
      var l = m.phase === 'on' ? W.on(m, m.t) : null; if (!l) return null;
      var left = W.workItems(m.plan, l).filter(function (x) { return m.wk.done.indexOf(W.tag(l, x.id)) < 0; });
      return { l: l, done: m.closed[l], left: left };
    }
    /** 짝꿍이 보는 카드. read = 미리보기라 눌리지 않게 */
    function readCard(cells, read) { return V.card({ read: read, title: host.nameOf(st.owner) + ' 님 ' + V.NAME, ds: doneToday() ? '오늘 운동 완료' : theirText(cells), cells: cells, go: '운동 계획 보기' }); }
    /** 내 것이 짝꿍에게 어떻게 보이는지. full = 이번 주 칸까지 */
    function peekHtml(full) {
      if (st.off || !mine() || st.plan === undefined) return '';
      return st.plan ? readCard(full ? cellsOf(board()) : null, true) : V.card({ read: true, title: V.NAME, ds: '아직 계획이 없어요' });
    }
    function cardHtml(who) {
      if (st.off || !st.owner || st.plan === undefined || (who === 'me') !== mine()) return '';
      if (!st.plan) return V.card({ title: V.NAME, ds: '아직 계획이 없어요', go: '계획 넣기' });
      if (!mine()) return readCard(theirCells());
      var m = now(); if (!m) return '';
      var x = today(m), t = '오늘은 쉬는 날', ds = '';
      if (m.phase !== 'on') { t = V.NAME; ds = outText(m); }
      else if (x) { t = '오늘은 웨이트 ' + x.l; ds = x.done ? '오늘 운동을 다 했어요' : x.left[0].n + '부터 ' + x.left.length + '가지 남았어요'; }
      else if (m.t > 4 && W.items(m.plan, 'cardio').length) { t = m.wk.cardio ? '이번 주 유산소 끝!' : '주말 중 하루는 유산소'; }
      if (m.phase === 'on' && m.missed.length) ds = W.missText(m) + (ds ? ' · ' + ds : '. 언제 할까요?');
      else if (!ds && W.canUndo(m)) ds = W.moveText(m);
      return V.card({ title: t, ds: ds, cells: m.phase === 'on' ? W.cells(m) : null, go: '운동 계획 보기' });
    }
    /** 첫 화면: 운동하는 날과, 못 한 것을 아직 안 고른 날에만 */
    function bandHtml() {
      if (st.off || !mine()) return '';
      var m = now(); if (!m || m.phase !== 'on') return '';
      var x = today(m);
      if (x) return V.band(x.done ? '웨이트 ' + x.l + ' 완료 ✓' : '오늘은 웨이트 ' + x.l);
      return m.missed.length ? V.band(W.missText(m)) : '';
    }
    /** 짝꿍에게 보내는 한 주: 요일마다 '' · 'A' · 'A1'(함) · 'c' · 'c1'. 계획이 없으면 null, 아직 못 받았으면 undefined */
    function board() {
      if (!st.owner || !mine()) return null;
      if (st.off || st.plan === undefined) return undefined;
      if (!st.plan) return null;
      var m = now(); if (!m) return undefined;
      return m.phase === 'on' ? W.cells(m).map(function (c) { return (c.letter || (c.cardio ? 'c' : '')) + (c.done ? '1' : ''); }) : null;
    }
    function theirCells() { return cellsOf(!mine() && opt.board ? opt.board() : null); }
    function cellsOf(b) {
      if (!b) return null;
      var t = W.weekOf(host.todayKey()).t;
      return W.DAYS.map(function (n, i) { var x = String(b[i] || ''), l = x.charAt(0); return { name: n, letter: W.LETTERS.indexOf(l) >= 0 ? l : '', cardio: l === 'c', done: x.charAt(1) === '1', today: i === t }; });
    }
    function theirText(c) { if (!c) return ''; var n = c.filter(function (x) { return x.letter && x.done; }).length; return n ? '이번 주 웨이트 ' + n + '번 했어요' : ''; }
    function workModel(m) {
      var d = st.day === null ? m.t : st.day, c = W.cells(m)[d], l = c.letter, future = d > m.t, out = { cells: W.cells(m), day: d, hasCore: W.items(m.plan, 'core').length > 0, period: '계획 기간이 아니에요.' };
      if (d === m.t && m.phase === 'on' && m.missed.length && !st.ask) out.miss = { title: W.missText(m), auto: W.moveText(m), options: W.options(m, false), did: m.missed.map(function (x) { return { l: x, name: (m.missed.length > 1 ? x + '는 ' : '') + W.DAYS[m.base[x]] + '요일에 했어요' }; }) };
      else if (!m.missed.length && W.canUndo(m)) { out.tip = W.moveText(m); out.canUndo = true; }
      if (m.phase !== 'on') out.period = outText(m);
      var x = out.d = { name: c.name, out: c.out, letter: l, future: future };
      if (l) {
        var closed = m.closed[l], part = closed && !m.all[l], isToday = d === m.t;
        x.rows = W.workItems(m.plan, l).map(function (i) { return { id: i.id, n: i.n, s: i.s, c: i.c, on: m.wk.done.indexOf(W.tag(l, i.id)) >= 0 }; });
        x.note = future ? '그날이 되면 체크할 수 있어요' : part ? '한 만큼으로 마쳤어요' : closed ? '다 했어요. 수고했어요!' : '위에서부터 순서대로, 세트 × 횟수';
        x.stop = W.canStop(m, l); x.resume = isToday && part; x.pull = W.canPull(m, l);
        x.rest = isToday && !closed && !m.hold[l];
        if (x.rest && st.ask) x.ask = W.options(m, true);
        x.sunday = d === 6 && !closed && m.hi === 6 && m.letters.indexOf('A') >= 0;
      } else {
        x.missed = m.letters.filter(function (k) { return m.missed.indexOf(k) >= 0 && m.base[k] === d; })[0] || '';
        x.gone = !!x.missed && m.eff[x.missed] < 0;
      }
      var sun = W.on(m, 6);
      if (d === 5 && sun && !m.closed[sun]) x.left = { l: sun, text: m.t === 5 && W.canPull(m, sun) ? '일요일에 해도 되고, 오늘 해도 돼요.' : '일요일에 해요.', pull: W.canPull(m, sun) };
      var list = W.items(m.plan, 'cardio');
      if (d > 4 && !c.out && list.length) {
        var k = m.wk.cardio, other = !!k && k.d !== d;
        x.cardio = { off: future || other, title: c.name + '요일 · ' + (k ? '유산소 끝!' : '하루는 유산소'), ds: other ? W.DAYS[k.d] + '요일에 했어요 (' + k.n + '). ' + c.name + '요일은 안 해도 돼요.' : '토요일이나 일요일 중 하루만, 하나를 골라요.',
          rows: list.map(function (i) { return { id: i.id, n: i.n, s: i.s, c: i.c, on: !!k && k.n === i.n }; }) };
      }
      x.core = W.items(m.plan, 'core').map(function (i) { return { id: i.id, n: i.n, s: i.s, c: i.c, on: (m.wk.core[d] || []).indexOf(i.id) >= 0 }; });
      return out;
    }
    function readModel() {
      var p = st.plan, WHEN = { A: '월요일', B: '수요일', C: '금요일' };
      var lists = W.letters(p).map(function (l) { return { title: WHEN[l] + ' · 웨이트 ' + l, ds: '', items: W.workItems(p, l) }; });
      [['cardio', '주말 하루 · 유산소'], ['core', W.KINDS.core]].forEach(function (x) { if (W.items(p, x[0]).length) lists.push({ title: x[1], ds: '', items: W.items(p, x[0]) }); });
      return { doneToday: doneToday(), cells: theirCells(), lists: lists };
    }
    function secTitle(s) { return s.k === 'A' || s.k === 'B' || s.k === 'C' ? '웨이트 ' + s.k : W.KINDS[s.k] + (s.t ? ' · ' + s.t : ''); }
    function secOf(f) { return st.plan ? st.plan.secs.filter(function (s) { return s.k === f.k && s.t === f.t; })[0] || null : null; }
    function indexOf(s, id) { for (var i = 0; s && i < s.items.length; i++) if (s.items[i].id === id) return i; return -1; }
    function screenHtml() {
      var f = st.form, p = st.plan;
      if (st.view === 'text') return V.text({ isNew: !p, v: f.v, err: f.err });
      if (st.view === 'item' && f) {
        var s = secOf(f), i = indexOf(s, f.id), note = f.k === 'food' || f.k === 'care';
        return V.item({ isNew: !f.id, title: secTitle(f), note: note, sets: !note && f.k !== 'cardio', n: f.n, s: f.s, c: f.c, err: f.err, was: f.was, confirm: f.confirm, first: i <= 0, last: !s || i === s.items.length - 1 });
      }
      if (st.view === 'edit' && p) return V.edit({ period: p.from || p.to ? (p.from ? dayText(p.from) : '') + ' ~ ' + (p.to ? dayText(p.to) : '') : '', secs: p.secs.map(function (x) { return { title: secTitle(x), items: x.items, full: x.items.length >= W.MAX.items }; }) });
      var m = mine() ? now() : null;
      function pick(k) { return p.secs.filter(function (x) { return x.k === k && x.items.length; }); }
      return V.screen({ mine: mine(), owner: host.nameOf(st.owner), tab: st.tab, tape: mine() && opt.hasTape(), loading: mine() && !m, food: pick('food'), care: pick('care'), work: m ? workModel(m) : null, read: mine() ? null : readModel(), protein: mine() && st.tab === 'food' && opt.protein ? opt.protein() : '', inbody: mine() && st.tab === 'work' && opt.inbody ? opt.inbody() : null });
    }

    // ── 저장 ──
    function lost(e) { host.toast(e && e.code === 'permission-denied' ? '저장하지 못했어요 · 저장 규칙 배포 전이에요' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요'); }
    /** 짝꿍에게 가는 것은 「오늘 운동 완료」 하나. 오늘 것이 아니면 비운다 (지난 날짜도 남기지 않음) */
    function shareNow() { var key = host.todayKey(); return W.doneToday(W.state(st.plan, st.week, key)) ? key : ''; }
    /** 체크 말고 다른 까닭으로 달라졌을 때(날이 바뀜 · 계획에서 남은 운동이 빠짐)도 맞춘다.
        체크와 완료 날짜가 따로 도착하므로 잠깐 기다렸다 본다. 더 뒤 날짜는 건드리지 않는다.
        같은 것은 한 번만 보낸다 — 날짜가 다른 두 기기가 서로 고쳐 쓰기를 되풀이하지 않게 */
    function syncShare() { clearTimeout(later); later = setTimeout(syncNow, 300); }
    function syncNow() {
      if (!mine() || !st.plan || !st.week || st.pending || st.srvShare === undefined || st.monday !== W.weekOf(host.todayKey()).monday) return;
      var key = host.todayKey(), cur = st.share || '', want = shareNow(), sig = key + '|' + want;
      if (want === cur || cur > key || st.sent === sig) return;
      st.sent = sig; st.share = want; S().saveWorkoutShare(st.owner, want).then(null, function () {});
    }
    function saveWeek(w) {
      var monday = st.monday, old = st.week, had = st.exists, was = st.share || '';
      st.week = w; st.exists = true; st.sent = ''; st.pending++;
      var want = st.share = shareNow();
      function settle() { if (st.monday !== monday || !st.pending) return; st.pending--; if (!st.pending) { if (st.srv !== undefined) st.week = st.srv; st.share = st.srvShare; syncShare(); } render(); }
      S().saveWorkoutWeek(st.owner, monday, w, had ? old : null, want === was ? null : want).then(settle, function (e) { if (st.monday === monday && !had) st.exists = false; settle(); lost(e); render(true); });
      render(true);
    }
    function savePlan(p, okText) {
      var was = st.srvPlan; st.plan = W.clean(p);
      S().saveWorkout(st.owner, st.plan, me()).then(null, function (e) { st.plan = was; if (!was && st.view !== 'text') st.view = null; lost(e); render(true); });
      if (okText) host.toast(okText);
    }
    function go(view, sel) { st.view = view; st.form = view === 'text' || view === 'item' ? st.form : null; st.ask = false; host.focus([sel || '.mbar__btn']); render(true); top(); }
    function openText() { var v = st.plan ? W.toText(st.plan) : ''; st.form = { v: v, first: v, leave: false, base: JSON.stringify(st.plan), err: '' }; go('text'); }
    function openItem(v) {
      var i = v.indexOf(':'), s = st.plan.secs[Number(v.slice(0, i))], id = v.slice(i + 1); if (!s) return;
      var x = s.items[indexOf(s, id)]; if (id && !x) return;
      st.form = { k: s.k, t: s.t, id: id, n: x ? x.n : '', s: x ? x.s : '', c: x ? x.c : '', was: x ? x.n : '', err: '', confirm: false };
      go('item');
    }
    /** 지금 받은 계획에서 이 묶음만 바꾼다 (그사이 짝꿍이 고친 다른 것은 그대로) */
    function editSec(fn) {
      var f = st.form, p = JSON.parse(JSON.stringify(st.plan)), s = p.secs.filter(function (x) { return x.k === f.k && x.t === f.t; })[0], i = indexOf(s, f.id);
      if (!s || (f.id && i < 0)) { host.toast('그사이 계획이 바뀌었어요. 다시 골라 주세요'); go('edit'); return; }
      var msg = fn(s, i, p);
      if (msg) { f.err = msg; host.focus(['#gg-p-n']); render(true); }
    }
    function saveItem() {
      editSec(function (s, i, p) {
        var f = st.form, x = { id: f.id || W.newId({}), n: W.clip(f.n, W.MAX.n), s: W.clip(f.s, W.MAX.s), c: W.clip(f.c, W.MAX.c) };
        if (!x.n) return '이름을 적어 주세요';
        if (i < 0) { if (s.items.length >= W.MAX.items) return '한 묶음에는 ' + W.MAX.items + '개까지 넣을 수 있어요'; s.items.push(x); } else s.items[i] = x;
        savePlan(p, '저장했어요'); go('edit');
      });
    }
    function moveItem(by) { editSec(function (s, i, p) { var j = i + by; if (j < 0 || j >= s.items.length) return; var x = s.items[i]; s.items[i] = s.items[j]; s.items[j] = x; savePlan(p); host.focus(['[data-act="gg-p-' + (by < 0 ? 'up' : 'down') + '"]:not([disabled])', '[data-act="gg-p-save"]']); render(true); }); }
    function delItem() {
      editSec(function (s, i, p) {
        s.items.splice(i, 1);
        if (!W.letters(p).length) { st.form.confirm = false; host.toast('웨이트 운동은 하나 이상 있어야 해요'); render(true); return; }
        savePlan(p, '계획에서 뺐어요'); go('edit');
      });
    }
    function saveText() {
      var f = st.form, r = W.parseText(f.v, st.plan);
      if (r.error) f.err = r.error;
      else if (f.base !== JSON.stringify(st.plan)) { f.base = JSON.stringify(st.plan); f.err = '글을 고치는 사이에 계획이 바뀌었어요. 한 번 더 누르면 이 글로 덮어써요.'; }
      else { var isNew = !st.plan; savePlan(r.plan, '저장했어요'); go(isNew ? 'plan' : 'edit'); return; }
      host.focus(['#gg-p-text']); render(true);
    }

    // ── 움직임 ──
    function input(id, value) {
      if (!st.form) return false;
      if (id === 'gg-p-text') { st.form.v = value; st.form.leave = false; }
      else if (id === 'gg-p-n' || id === 'gg-p-s' || id === 'gg-p-c') st.form[id.slice(5)] = value;
      else return false;
      return true;
    }
    function change(w, sel) { if (w) { st.ask = false; if (sel) host.focus(sel); saveWeek(w); } else render(true); }
    function act(a, v) {
      if (st.off || !st.owner || st.plan === undefined) return true;
      a = a.slice(5);
      if (a === 'open') { st.tab = 'work'; st.day = null; if (st.plan) go('plan'); else openText(); return true; }
      if (!st.view) return true;
      if (a === 'text-save') { saveText(); return true; }
      if (!st.plan) return true;
      if (a === 'tab') { st.tab = v; host.focus(['[data-act="gg-p-tab"][data-v="' + v + '"]']); render(true); return true; }
      if (a === 'edit') { go('edit'); return true; }
      if (a === 'text') { openText(); return true; }
      if (a === 'item') { openItem(v); return true; }
      if (st.view === 'item' && st.form) {
        if (a === 'save') saveItem();
        else if (a === 'up') moveItem(-1);
        else if (a === 'down') moveItem(1);
        else if (a === 'del') { st.form.confirm = true; host.focus(['[data-act="gg-p-del-no"]']); render(true); }
        else if (a === 'del-no') back();
        else if (a === 'del-yes') delItem();
        return true;
      }
      var m = mine() ? now() : null; if (!m) return true;
      var d = st.day === null ? m.t : st.day, at = v ? v.indexOf(':') : -1, week = ['[data-act="gg-p-day"][data-v="' + d + '"]'];
      if (a === 'day') { st.day = Number(v); st.ask = false; host.focus(['[data-act="gg-p-day"][data-v="' + v + '"]']); render(true); }
      else if (a === 'ask') { st.ask = !st.ask; host.focus([st.ask ? '.pl-ask .gg-day' : '[data-act="gg-p-ask"]']); render(true); if (st.ask) try { root.document.querySelector('.pl-ask').scrollIntoView({ block: 'center' }); } catch (e) {} } // 고를 것이 아래 탭에 가리지 않게
      else if (a === 'check') { var l = v.slice(0, at); change(m.eff[l] === d ? W.toggle(m, l, v.slice(at + 1)) : null, ['[data-act="gg-p-check"][data-v="' + v + '"]']); }
      else if (a === 'core') change(W.toggleCore(m, d, v), ['[data-act="gg-p-core"][data-v="' + v + '"]']);
      else if (a === 'cardio') change(W.toggleCardio(m, d, v), ['[data-act="gg-p-cardio"][data-v="' + v + '"]']);
      else if (a === 'move') change(W.choose(m, st.ask, v), week);
      else if (a === 'did') change(W.did(m, v), week);
      else if (a === 'undo') change(W.undo(m), week);
      else if (a === 'pull') { st.day = null; change(W.pull(m, v), ['[data-act="gg-p-day"][data-v="' + m.t + '"]']); }
      else if (a === 'stop') change(W.stop(m, W.on(m, d)), ['[data-act="gg-p-resume"]']);
      else if (a === 'resume') change(W.resume(m, W.on(m, d)), ['[data-act="gg-p-stop"]', week[0]]);
      return true;
    }
    function close() { st.view = null; st.form = null; st.ask = false; st.day = null; }
    /** 한 단계 뒤로. 더 뒤로 갈 곳이 없으면 false (성장판 홈으로) */
    function back() {
      if (st.view === 'item' && st.form && st.form.confirm) { st.form.confirm = false; host.focus(['[data-act="gg-p-del"]']); render(true); return true; }
      if (st.view === 'text' && !st.form.leave && st.form.v !== st.form.first) { st.form.leave = true; host.toast('아직 저장하지 않았어요. 한 번 더 누르면 나가요'); return true; }
      if (st.view === 'item' || (st.view === 'text' && st.plan)) { go('edit'); return true; }
      if (st.view === 'edit') { go('plan', '[data-act="gg-p-edit"]'); return true; }
      if (st.view === 'plan' && st.ask) { st.ask = false; host.focus(['[data-act="gg-p-ask"]']); render(true); return true; }
      close(); return false;
    }

    return { mine: mine, board: board, peekHtml: peekHtml, tick: tick, stop: stop, isOpen: function () { return !!st.view && (st.view === 'text' || !!st.plan); }, close: close, back: back, act: act, input: input, screenHtml: screenHtml, trained: function () { return !st.off && mine() && doneToday(); }, cardHtml: cardHtml, bandHtml: bandHtml, entryText: entryText, _st: function () { return st; } };
  }
  RT.appWorkout = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
