/* 단짝 성장판 (docs/gauge/spec.md) — 화면 상태 · 저장 · 구독. app.js 가 host 를 넘겨 만든다 (RT.appGauge.create(host)).
   계산은 js/gauge.js, 그리기는 js/view-gauge.js.
   지키는 것: 내 기록(gauge/<나>)은 나만 구독한다. 짝꿍 것은 공개 문서(gaugeShare/<짝꿍>)만 읽는다 — 규칙도 기록 읽기를 막음.
   서로 보기(v97)가 기본이다. 다만 본인이 안내를 받아들이기 전에는 전에 고른 대로 두고, 가린 것은 공개 문서에 넣지 않는다. */
(function (root) {
  'use strict';
  var RT = root.RT, G = RT.gauge, V = RT.viewGauge;
  var PAGE = 8;

  function create(host) {
    var st, unsub = [], later = null;
    function reset() {
      st = { started: false, partner: null, open: false, view: 'home', who: 'me', logs: null, set: undefined, share: undefined, theirs: undefined, off: false,
        form: null, setup: null, modes: null, shown: PAGE, fromPlan: false, board: undefined, theirBoard: null, sent: '' };
    }
    reset();
    // 운동 계획 (js/app-workout.js): 홈 위 카드와 그 화면. 규칙 배포 전이면 카드가 안 나온다
    var wk = RT.appWorkout ? RT.appWorkout.create(host, { groupsFor: G.groupsFor, hasTape: function () { return conf().groups.indexOf('tape') >= 0; }, inbody: inbodyModel, protein: function () { return pr ? pr.cardHtml('me', true) : ''; }, board: function () { return (theirBoard() || {}).w || null; } }) : null;
    // 단백질 칸 (js/app-protein.js): 둘 다 쓴다
    var pr = RT.appProtein && RT.protein ? RT.appProtein.create(host, { trained: function () { return !!wk && wk.trained(); }, board: function () { return (theirBoard() || {}).p || null; } }) : null;
    function S() { return host.store(); }
    function me() { return host.me(); }
    function render(f) { host.render(f); }
    function top() { try { root.scrollTo(0, 0); } catch (e) {} }
    function logs() { return st.logs || []; }
    function items() { return (st.share && st.share.items) || {}; }
    function myGroups() { return G.groupsFor(host.nameOf(me()), host.nameOf(host.partner())); }
    /** 내 설정 — 나에게 맞지 않는 묶음은 전에 골랐어도 뺀다 (적어 둔 기록은 남음) */
    function conf() { var c = G.settings(st.set), g = myGroups(); c.groups = c.groups.filter(function (id) { return g.indexOf(id) >= 0; }); return c; }
    function logOf(date) { return logs().filter(function (l) { return l.date === date; })[0] || null; }
    function fail() { st.off = true; render(); }

    function tick() {
      if (wk) wk.tick();
      if (pr) pr.tick();
      if (!S() || !me() || !S().watchGaugeLogs) return;
      if (!st.started) {
        st.started = true;
        unsub.push(S().watchGaugeLogs(me(), function (l) { st.logs = l; render(); }, fail));
        unsub.push(S().watchGaugeSet(me(), function (d) { st.set = d; render(); }, fail));
        unsub.push(S().watchGaugeShare(me(), function (d) { st.share = d; render(); }, fail));
        if (S().watchBoard) unsub.push(S().watchBoard(me(), function (d) { st.board = d; syncBoard(); }, function () {}));
      }
      var p = host.partner();
      if (p && !st.partner) { st.partner = p; unsub.push(S().watchGaugeShare(p, function (d) { st.theirs = d; render(); }, function () { st.theirs = null; render(); })); if (S().watchBoard) unsub.push(S().watchBoard(p, function (d) { st.theirBoard = d; render(); }, function () { st.theirBoard = null; })); }
      syncBoard();
    }
    // ── 한눈 문서(boardShare): 이번 주 운동 칸과 오늘 단백질 칸. 「모두」일 때만 넣는다 ──
    /** 짝꿍 것. 지난주 운동 칸과 어제 단백질은 오늘 것처럼 보이지 않게 비운다 */
    function theirBoard() {
      var b = st.theirBoard, key = todayKey(); if (!b || !b.day) return null;
      return { w: Array.isArray(b.w) && RT.workout && RT.workout.weekOf(b.day).monday === RT.workout.weekOf(key).monday ? b.w : null, p: b.p && b.p.goal ? { goal: b.p.goal, n: b.day === key ? b.p.n || 0 : 0 } : null };
    }
    function wantBoard() {
      if (!ready() || st.board === undefined) return undefined;
      var m = conf().modes, w = m.workout === 'val' && wk ? wk.board() : null, p = m.protein === 'val' && pr ? pr.board() : null;
      return w === undefined || p === undefined ? undefined : { day: todayKey(), w: w, p: p };
    }
    function same(a, b) { return JSON.stringify([a.w || null, a.p ? [a.p.n, a.p.goal] : null, a.w || a.p ? a.day : '']) === JSON.stringify([b.w || null, b.p ? [b.p.n, b.p.goal] : null, b.w || b.p ? b.day : '']); }
    /** 달라졌으면 잠깐 모았다가 한 번 쓴다. 같은 것은 되풀이해 보내지 않는다 (날짜가 다른 두 기기가 서로 고쳐 쓰지 않게) */
    function syncBoard() {
      var x = wantBoard(); if (!x || later || same(x, st.board || {})) return;
      later = setTimeout(function () {
        later = null; var y = wantBoard(), sig = JSON.stringify(y), old = st.board || {};
        if (!y || same(y, old) || st.sent === sig || (old.day || '') > y.day) return;
        st.sent = sig; S().saveBoard(me(), y).then(null, function () {});
      }, 500);
    }
    function stop() { clearTimeout(later); later = null; unsub.forEach(function (f) { try { f(); } catch (e) {} }); unsub = []; if (wk) wk.stop(); if (pr) pr.stop(); reset(); }
    function ready() { return st.logs !== null && st.set !== undefined && st.share !== undefined; }

    /** 공개 문서 → 상대 화면에 나오는 지표. mine = 내 것을 짝꿍이 볼 때 (미리보기) */
    function theirItems(doc, mine) {
      if (!doc) doc = st.theirs;
      var its = (doc && doc.items) || {}, g = mine ? myGroups() : G.groupsFor(host.nameOf(host.partner()), host.nameOf(me())), out = {};
      Object.keys(its).forEach(function (k) { var m = G.metric(k); if (m && g.indexOf(m.group) >= 0) out[k] = its[k]; });
      return out;
    }
    function entryModel() {
      if (!me() || !host.partner()) return null;
      var ds = Object.keys(theirItems()).map(function (k) { return theirItems()[k].date; }).sort();
      var mine = logs().map(function (l) { return l.date; }).sort();
      return { workout: wk ? wk.entryText() : '', off: st.off, pname: host.nameOf(host.partner()), partnerDate: ds[ds.length - 1] || null, mineDate: mine[mine.length - 1] || null };
    }

    // ── 화면 값 ──
    function shown() { var g = conf().groups; return G.METRICS.filter(function (m) { return g.indexOf(m.group) >= 0; }); }
    function valText(k, p) { return k === 'shot' ? G.shotText(p.made, p.tries) : G.num(k, p.x, conf().unit); }
    function signed(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(1) + '%'; }
    /** pts = { 지표: [{ d, y }] } (G.history 모양) → 그림. 내 것과 짝꿍 것이 같은 그림을 쓴다 */
    function charts(pts) {
      var out = [], both = ['waist', 'hip'].filter(function (k) { return Array.isArray(pts[k]) && pts[k].length > 1; });
      if (both.length) {
        var dates = {}, max = 2;
        both.forEach(function (k) { pts[k].forEach(function (p) { dates[p.d] = 1; max = Math.max(max, Math.abs(p.y)); }); });
        dates = Object.keys(dates).sort();
        out.push({ title: '처음과 비교한 둘레', dates: dates, zero: 0.5, lines: both.map(function (k) {
          return { name: G.metric(k).name, cls: k === 'waist' ? 'is-a' : 'is-b', label: signed(pts[k][pts[k].length - 1].y), pts: pts[k].map(function (p) { return { i: dates.indexOf(p.d), y: 0.5 + p.y / max / 2 }; }) };
        }) });
      }
      var s = pts.shot;
      if (Array.isArray(s) && s.length > 1) out.push({ title: '슈팅 성공률', dates: s.map(function (p) { return p.d; }), zero: null, lines: [{ name: '이번', cls: 'is-b', label: Math.round(s[s.length - 1].y) + '%', pts: s.map(function (p, i) { return { i: i, y: p.y / 100 }; }) }] });
      return out;
    }
    function myPoints() { var o = {}; shown().forEach(function (m) { if (m.group !== 'inbody') { var l = G.series(logs(), m.k); if (l.length) o[m.k] = G.history(m.k, l); } }); return o; }
    function pointsOf(its) { var o = {}; Object.keys(its).forEach(function (k) { o[k] = its[k].h; }); return o; }
    function mineModel() {
      var c = conf(), its = items(), today = todayKey();
      var rows = shown().map(function (m) {
        var list = G.series(logs(), m.k), p = list[list.length - 1]; if (!p) return null;
        var ch = G.change(m, list, p.date), it = its[m.k], on = !!(it && it.date === p.date), lines = [G.startText(m.k, ch.start), G.lastText(m.k, ch.last)];
        var rc = m.k === 'shot' ? G.recentShot(list) : null;
        if (rc) lines.push('최근 ' + rc.n + '번 합치면 ' + G.shotText(rc.made, rc.tries) + ' (' + rc.pct + '%)');
        return { name: m.name, val: valText(m.k, p), lines: lines.filter(Boolean), on: on, chip: !on ? '가림' : it.mode === 'pct' ? '변화만 보임' : '같이 봐요' };
      }).filter(Boolean);
      var all = logs().slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      return { goal: c.goal, addInbody: c.groups.indexOf('inbody') < 0 && myGroups().indexOf('inbody') >= 0, charts: charts(myPoints()), hasToday: !!logOf(today), rows: rows, more: all.length > st.shown,
        days: all.slice(0, st.shown).map(function (l) { return { date: l.date, what: G.GROUPS.filter(function (g) { return G.METRICS.some(function (m) { return m.group === g.id && G.valueOf(l, m.k) !== null; }); }).map(function (g) { return g.name; }).join(' · ') }; }) };
    }
    /** 위에 얹는 카드들: 운동 계획 · 단백질 */
    function cards(who) { return (wk ? wk.cardHtml(who) : '') + (pr ? pr.cardHtml(who) : ''); }
    /** 운동 계획의 「운동」 탭 아래 인바디 칸. 인바디가 맞지 않는 사람은 null */
    function inbodyModel() {
      if (st.off || !ready() || myGroups().indexOf('inbody') < 0) return null;
      var date = '', rows = G.METRICS.filter(function (m) { return m.group === 'inbody'; }).map(function (m) {
        var list = G.series(logs(), m.k), p = list[list.length - 1]; if (p && p.date > date) date = p.date;
        return { name: m.name, val: p ? G.num(m.k, p.x) : '—', ds: p && list.length > 1 ? G.lastText(m.k, G.change(m, list, p.date).last) : '' };
      });
      return { date: date, rows: rows };
    }
    function theirsModel(doc) {
      var d = doc || st.theirs, its = theirItems(d, !!doc), unit = conf().unit;
      return { pname: host.nameOf(doc ? me() : host.partner()), goal: (d && d.goal) || '', charts: charts(pointsOf(its)), rows: G.METRICS.filter(function (m) { return its[m.k]; }).map(function (m) {
        var t = G.itemText(m.k, its[m.k], unit); return { name: m.name, date: its[m.k].date, main: t.main, more: t.more };
      }) };
    }
    function formModel() {
      var f = st.form, c = conf(), prev = logs().filter(function (l) { return l.date < f.date; });
      function last(k) { var s = G.series(prev, k), p = s[s.length - 1]; return p ? '지난번 ' + (k === 'shot' ? G.shotText(p.made, p.tries) : G.num(k, p.x, f.unit)) : ''; }
      function group(id) { return (f.only ? f.only !== id : c.groups.indexOf(id) < 0) ? null : G.METRICS.filter(function (m) { return m.group === id; }).map(function (m) { return { k: m.k, name: m.name, unit: m.unit, last: last(m.k), v: f.v[m.k] || '', err: f.errors[m.k] }; }); }
      return { open: c.open, pname: host.nameOf(host.partner()), date: f.date, today: todayKey(), edit: !f.only && !!logOf(f.date), unit: f.unit, tape: group('tape'), inbody: group('inbody'), confirm: f.confirm,
        shot: f.only || c.groups.indexOf('shot') < 0 ? null : { tries: f.v.tries, made: f.v.made, last: last('shot'), errTries: f.errors.tries, errMade: f.errors.made } };
    }
    function shareModel() {
      var pname = host.nameOf(host.partner()), unit = conf().unit;
      var rows = shown().map(function (m) {
        var list = G.series(logs(), m.k), p = list[list.length - 1], mode = st.modes[m.k], it = p ? G.shareItem(logs(), m.k, p.date, mode) : null;
        return { k: m.k, name: m.name, date: p ? p.date : '', val: p ? valText(m.k, p) : '아직 없음', mode: mode, preview: mode === 'no' ? pname + ' 님에게 보이지 않아요' : it ? pname + ' 님 화면: ' + G.itemText(m.k, it, unit).main : '적으면 ' + (mode === 'pct' ? '변화만' : '그대로') + ' 보여요' };
      });
      function plus(k, name, all, some) { rows.push({ k: k, name: name, date: '', val: '', plus: true, mode: st.modes[k], preview: st.modes[k] === 'val' ? all : some }); }
      if (wk && wk.mine()) plus('workout', '운동 체크', '이번 주에 한 날이 요일마다 보여요', '운동을 다 한 날에 「오늘 운동 완료」만 보여요');
      if (pr) plus('protein', '단백질 칸', '오늘 몇 칸인지 보여요', '다 채운 날에만 보여요');
      return { pname: pname, rows: rows };
    }
    /** 상대에게는 이렇게 보여요: 지금 고른 것(저장 전)으로 공개 문서를 만들어, 짝꿍 탭과 같은 그림으로 그린다 */
    function peekModel() {
      var c = conf(), m = st.modes, doc = { goal: c.goal, items: G.build(logs(), m, c.groups) };
      return { pname: host.nameOf(host.partner()), myName: host.nameOf(me()), theirs: theirsModel(doc),
        workout: wk ? wk.peekHtml(m.workout === 'val') : '', protein: pr ? pr.peekHtml(m.protein === 'val') : '', inch: ['waist', 'hip'].some(function (k) { return doc.items[k] && doc.items[k].mode === 'val'; }) };
    }
    function screenHtml() {
      if (wk && wk.isOpen()) return wk.screenHtml();
      if (st.view === 'form' && st.form) return V.form(formModel());
      if (st.view === 'peek' && st.modes) return V.peek(peekModel());
      if (st.view === 'share' && st.modes) return V.share(shareModel());
      if (st.view === 'setup' || (!st.off && ready() && st.who === 'me' && !conf().groups.length)) return V.setup(setupModel());
      return V.home({ notice: st.who === 'me' && ready() && !conf().open, plan: cards(st.who), who: st.who, meName: host.nameOf(me()), pname: host.nameOf(host.partner()), off: st.off, loading: st.who === 'me' ? !ready() : st.theirs === undefined, mine: ready() ? mineModel() : null, theirs: theirsModel() });
    }
    function setupModel() {
      if (!st.setup) { var c = conf(); st.setup = { goal: c.goal, groups: c.groups.slice() }; }
      return { plan: cards('me'), first: !conf().groups.length, meName: host.nameOf(me()), pname: host.nameOf(host.partner()), goal: st.setup.goal, groups: G.GROUPS.filter(function (g) { return myGroups().indexOf(g.id) >= 0; }).map(function (g) { return { id: g.id, name: g.name, ds: g.ds, on: st.setup.groups.indexOf(g.id) >= 0 }; }) };
    }

    // ── 움직임 ──
    function todayKey() { return host.todayKey(); }
    function go(view, sel) { if (wk) wk.close(); st.view = view; host.focus([sel || '.mbar__btn']); render(true); top(); }
    function home(sel) { st.form = null; st.modes = null; st.setup = null; var plan = st.fromPlan; st.fromPlan = false; go('home', sel); if (plan && wk) wk.act('gg-p-open', null); }
    function open() { st.open = true; st.fromPlan = false; st.who = 'me'; st.shown = PAGE; tick(); home('[data-act="gg-close"]'); }
    function close(quiet) {
      if (wk) wk.close();
      st.open = false; st.fromPlan = false; st.view = 'home'; st.form = null; st.modes = null; st.setup = null;
      if (quiet) return;
      host.focus(['[data-act="gg-open"]']); render(true); top();
    }
    function back() { if (wk && wk.isOpen()) { if (!wk.back()) home('[data-act="gg-p-open"]'); } else if (st.form && st.form.confirm) { st.form.confirm = false; host.focus(['[data-act="gg-del"]']); render(true); } else if (st.view === 'peek') go('share', '[data-act="gg-peek"]'); else if (st.view === 'home') close(); else home(); }

    function fill(date, unit) {
      var l = logOf(date), v = {};
      G.METRICS.forEach(function (m) { if (m.k !== 'shot') v[m.k] = G.toInput(m.k, l, unit); });
      v.made = G.toInput('made', l, unit); v.tries = G.toInput('tries', l, unit) || '10';
      return { date: date, unit: unit, v: v, errors: {}, confirm: false };
    }
    function saveSet(patch) {
      var c = conf(), d = { goal: c.goal, groups: c.groups, unit: c.unit, modes: c.modes, open: c.open };
      Object.keys(patch).forEach(function (k) { d[k] = patch[k]; });
      st.set = d;
      return d;
    }
    /** 공개 문서에 넣을 것: 지금 기록 · 설정 그대로 */
    function shareOf(list) { var c = conf(); return { goal: c.goal, items: G.build(list, c.modes, c.groups) }; }
    function lost(e) { host.toast(e && e.code === 'permission-denied' ? '저장하지 못했어요 · 저장 규칙 배포 전이에요' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요'); }

    function saveForm() {
      var f = st.form, prev = logOf(f.date), groups = conf().groups, r = G.read(f.v, f.unit, f.only ? [f.only] : groups, prev);
      f.errors = r.errors;
      var bad = Object.keys(r.errors)[0];
      if (bad) { host.focus(['#gg-' + bad]); render(true); return; }
      if (r.empty) { host.toast('하나 이상 적어 주세요'); return; }
      if (!f.date || f.date > todayKey()) { host.toast('잰 날을 다시 확인해 주세요'); return; }
      var log = { date: f.date, v: r.v }, next = logs().filter(function (l) { return l.date !== f.date; }).concat([log]);
      var was = { logs: st.logs, share: st.share, set: st.set };
      var add = f.only && groups.indexOf(f.only) < 0 ? groups.concat(f.only) : groups; // 운동 탭에서 처음 적으면 그 묶음을 켠다
      var set = f.unit !== conf().unit || add !== groups ? saveSet({ unit: f.unit, groups: add }) : null;
      st.logs = next; st.share = shareOf(next);
      S().saveGaugeLog(me(), log, st.share, set).catch(function (e) { st.logs = was.logs; st.share = was.share; st.set = was.set; lost(e); if (st.open) { if (wk) wk.close(); st.modes = null; st.form = f; st.view = 'form'; } render(true); });
      host.toast(conf().open ? '저장했어요' : '저장했어요 · 아직 나만 볼 수 있어요'); home('[data-act="gg-add"]');
    }
    function remove() {
      var date = st.form.date, next = logs().filter(function (l) { return l.date !== date; });
      var was = { logs: st.logs, share: st.share };
      st.logs = next; st.share = shareOf(next);
      S().deleteGaugeLog(me(), date, st.share).catch(function (e) { st.logs = was.logs; st.share = was.share; lost(e); render(true); });
      host.toast('지웠어요'); home();
    }
    function openShare() { var c = conf(); st.modes = c.open ? c.modes : G.openModes(c.modes); go('share'); }
    function saveShare(modes) {
      var was = { share: st.share, set: st.set }, set = saveSet({ modes: modes, open: true });
      st.share = shareOf(logs()); st.sent = '';
      S().saveGaugeShare(me(), st.share, set).catch(function (e) { st.share = was.share; st.set = was.set; lost(e); render(true); });
      host.toast('저장했어요'); home();
    }
    function saveSetup() {
      if (!st.setup) setupModel();
      var was = { share: st.share, set: st.set }, set = saveSet({ goal: st.setup.goal.trim().slice(0, G.GOAL_MAX), groups: st.setup.groups.slice() });
      st.share = shareOf(logs()); // 뺀 지표를 상대에게 계속 보여 주지 않는다
      S().saveGaugeShare(me(), st.share, set).catch(function (e) { st.share = was.share; st.set = was.set; lost(e); render(true); });
      home('[data-act="gg-add"]');
    }

    function input(id, value) {
      if (!st.open) return false;
      if (wk && wk.isOpen()) return wk.input(id, value);
      if (id === 'gg-goal' && st.setup) { st.setup.goal = value; return true; }
      if (!st.form) return false;
      if (id === 'gg-date') { if (/^\d{4}-\d\d-\d\d$/.test(value) && value !== st.form.date && value <= todayKey()) { var only = st.form.only; st.form = fill(value, st.form.unit); st.form.only = only; host.focus(['#gg-date']); render(true); } return true; }
      st.form.v[id.slice(3)] = value;
      return true;
    }
    function act(a, btn) {
      var v = btn && btn.getAttribute ? btn.getAttribute('data-v') : null;
      if (a === 'gg-open') { open(); return true; }
      if (!st.open) return false;
      if (pr && a.indexOf('gg-r-') === 0) return pr.act(a, v);
      if (a === 'gg-p-inbody' || a === 'gg-inbody') { if (inbodyModel() && (a === 'gg-inbody' || wk.mine())) { st.fromPlan = a === 'gg-p-inbody'; st.form = fill(todayKey(), conf().unit); st.form.only = 'inbody'; go('form'); } return true; }
      if (wk && a.indexOf('gg-p-') === 0) return wk.act(a, v);
      if (a === 'gg-close') close();
      else if (a === 'gg-back') { if (st.view === 'peek' || (wk && wk.isOpen())) back(); else home(); }
      else if (a === 'gg-who') { st.who = v; host.focus(['[data-act="gg-who"][data-v="' + v + '"]']); render(true); }
      else if (a === 'gg-setup') { st.setup = null; go('setup'); }
      else if (a === 'gg-group') { if (!st.setup) setupModel(); var g = st.setup.groups, i = g.indexOf(v); if (i >= 0) g.splice(i, 1); else g.push(v); host.focus(['[data-act="gg-group"][data-v="' + v + '"]']); render(true); }
      else if (a === 'gg-setup-save') saveSetup();
      else if (a === 'gg-add') { st.form = fill(todayKey(), conf().unit); go('form'); }
      else if (a === 'gg-edit') { st.form = fill(v, conf().unit); go('form'); }
      else if (a === 'gg-more') { st.shown += PAGE; render(true); }
      else if (a === 'gg-unit') { if (st.form.unit !== v) { ['waist', 'hip'].forEach(function (k) { st.form.v[k] = G.convert(st.form.v[k], v); }); st.form.unit = v; } host.focus(['[data-act="gg-unit"][data-v="' + v + '"]']); render(true); }
      else if (a === 'gg-save') saveForm();
      else if (a === 'gg-del') { st.form.confirm = true; host.focus(['[data-act="gg-del-no"]']); render(true); }
      else if (a === 'gg-del-no') back();
      else if (a === 'gg-del-yes') remove();
      else if (a === 'gg-share') { if (ready()) openShare(); }
      else if (a === 'gg-open-all') { if (ready() && !conf().open) saveShare(G.openModes(conf().modes)); }
      else if (a === 'gg-mode') { var p = v.split(':'), n = Object.assign({}, st.modes); n[p[0]] = p[1]; st.modes = n; host.focus(['[data-act="gg-mode"][data-v="' + v + '"]']); render(true); }
      else if (a === 'gg-private') { var o = {}; G.METRICS.forEach(function (m) { o[m.k] = 'no'; }); o.workout = o.protein = 'pct'; st.modes = o; host.focus(['[data-act="gg-private"]']); render(true); }
      else if (a === 'gg-peek') { if (st.modes && ready()) go('peek'); }
      else if (a === 'gg-share-save') { if (st.modes) saveShare(st.modes); }
      else return false;
      return true;
    }

    /** 앱 첫 화면의 한 줄에서 바로 계획으로 */
    function openPlan() { if (!st.open) open(); if (wk) wk.act('gg-p-open', null); }
    return { openPlan: openPlan, bandHtml: function () { return wk ? wk.bandHtml() : ''; }, tick: tick, stop: stop, open: open, close: close, back: back, isOpen: function () { return st.open; }, entryModel: entryModel, screenHtml: screenHtml, input: input, act: act, _st: function () { return st; } };
  }
  RT.appGauge = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
