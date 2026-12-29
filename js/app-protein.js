/* 단짝 성장판 · 단백질 칸 (docs/gauge/protein.md) — 화면 상태 · 저장 · 구독. js/app-gauge.js 가 만들어 쓴다.
   지키는 것: 칸 수와 목표는 본인만 읽는다. 짝꿍에게는 다 채운 날짜와 덤 여부만 — 규칙도 막음. */
(function (root) {
  'use strict';
  var RT = root.RT, P = RT.protein;

  function create(host, opt) {
    var st, unsub = [], weekUnsub = null;
    function reset() { st = { uid: null, partner: null, off: false, set: undefined, monday: null, week: null, srv: null, theirs: null, more: false }; }
    reset();
    function S() { return host.store(); }
    function me() { return host.me(); }
    function fail() { st.off = true; host.render(); }
    function tick() {
      if (!S() || !me() || !S().watchProtein) return;
      if (st.uid !== me()) { stop(); st.uid = me(); unsub.push(S().watchProtein(st.uid, function (d) { st.set = d; host.render(); }, fail)); }
      var p = host.partner();
      if (p && !st.partner) { st.partner = p; unsub.push(S().watchProteinShare(p, function (d) { st.theirs = d; host.render(); }, function () { st.theirs = null; })); }
      var w = P.weekOf(host.todayKey()).monday;
      if (w === st.monday) return;
      if (weekUnsub) { try { weekUnsub(); } catch (e) {} }
      st.monday = w; st.week = st.srv = null;
      weekUnsub = S().watchProteinWeek(st.uid, w, function (d) { if (st.monday !== w) return; st.week = st.srv = P.week(d); host.render(); }, fail);
    }
    function stop() { unsub.concat(weekUnsub ? [weekUnsub] : []).forEach(function (f) { try { f(); } catch (e) {} }); unsub = []; weekUnsub = null; reset(); }
    function goal() { return P.goalOf(st.set, host.nameOf(me())); }
    function ready() { return !st.off && st.set !== undefined && !!st.week && st.monday === P.weekOf(host.todayKey()).monday; }

    /** who = 'me' 내 칸 · 그 밖에는 짝꿍 한 줄(다 채운 날에만). fixed = 식사 탭처럼 늘 펼쳐 둘 때 */
    function cardHtml(who, fixed) {
      if (who !== 'me') { var b = opt.board && opt.board(); if (b) return P.readCard(b); return tip(P.shareText(st.theirs, host.todayKey())); }
      return ready() ? P.card({ week: st.week, t: P.weekOf(host.todayKey()).t, goal: goal(), train: opt.trained(), more: st.more, fixed: !!fixed }) : '';
    }
    function tip(s) { return s ? '<p class="gg-tip pr-tip">' + s + '</p>' : ''; }
    /** 내 것이 짝꿍에게 어떻게 보이는지. full = 몇 칸인지까지 */
    function peekHtml(full) { var b = board(), key = host.todayKey(); return !b ? '' : full ? P.readCard(b) : tip(P.shareText(P.share(b.n, b.goal, key), key)); }
    /** 짝꿍에게 보내는 오늘 칸. 아직 못 받았으면 undefined */
    function board() { return ready() ? { n: st.week[P.weekOf(host.todayKey()).t], goal: goal() } : undefined; }
    function lost(e) { host.toast(e && e.code === 'permission-denied' ? '저장하지 못했어요 · 저장 규칙 배포 전이에요' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요'); }
    /** 오늘 칸 수 n, 목표 g 를 한 묶음으로 저장. 공개 값도 함께 (목표를 바꿔서 다 채운 날이 달라질 수 있어서) */
    function save(n, g) {
      var key = host.todayKey(), t = P.weekOf(key).t, w = st.monday, set = { goal: g }, list = st.week.slice();
      list[t] = n; st.week = list; st.set = set;
      S().saveProtein(st.uid, { goal: g, monday: w, t: t, n: n, share: P.share(n, g, key) }).then(null, function (e) {
        if (st.monday === w && st.week === list) st.week = st.srv; // 그 뒤에 새로 누른 것이 없을 때만 되돌린다
        lost(e); host.render(true);
      });
      host.render(true);
    }
    function act(a, v) {
      if (!ready()) return true;
      var n = st.week[P.weekOf(host.todayKey()).t], g = goal();
      host.focus(['[data-act="' + a + '"]' + (v === null ? '' : '[data-v="' + v + '"]') + ':not([disabled])', '.pr button']);
      if (a === 'gg-r-more') { st.more = !st.more; host.render(true); }
      else if (a === 'gg-r-tap') { var x = P.tap(n, Number(v), g); if (x !== n) save(x, g); }
      else if (a === 'gg-r-goal') { var to = Math.max(P.MIN, Math.min(P.MAX, g + Number(v))); if (to !== g) save(Math.min(n, to + 1), to); }
      return true;
    }
    return { tick: tick, stop: stop, act: act, board: board, peekHtml: peekHtml, cardHtml: cardHtml, _st: function () { return st; } };
  }
  RT.appProtein = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
