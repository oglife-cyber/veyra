/* Veyra Labs: privacy X-ray, What changed, Zap, time limits, fake-site warnings. */
(function () {
  'use strict';
  window.VeyraLabs = function (app) {
    var el = app.el, send = app.send, data = app.data, $ = function (id) { return document.getElementById(id); };
    var allowed = {}, active = true, zapping = false;

    function host(url) { return Core.hostOf(url); }
    function today() {
      var day = new Date().toDateString();
      if (data.usage.day !== day) data.usage = { day: day, sites: {}, extra: {} };
      return data.usage;
    }
    function page(op, arg) { send('page', { op: op, arg: arg === undefined ? null : arg }); }
    function minutes(seconds) { return seconds < 60 ? '<1 min' : Math.floor(seconds / 60) + ' min'; }

    /* A page that should not open yet. Returns null when it may load. */
    function gate(url) {
      var h = host(url), limit = data.limits[h], u = today();
      if (limit && (u.sites[h] || 0) >= (limit + (u.extra[h] || 0)) * 60) {
        return { title: 'Time’s up for today', text: 'You set ' + limit + ' minutes a day for ' + h + '.', main: ['Back to safety', app.home], alt: ['5 more minutes', function () { today().extra[h] = (today().extra[h] || 0) + 5; app.persist(); app.load(url); }] };
      }
      var risk = !allowed[h] && Core.risk(url);
      if (risk) {
        return { title: 'This might be a fake site', text: risk + ' Don’t type passwords or card details unless you are sure.', danger: true, main: ['Back to safety', app.home], alt: ['Open anyway', function () { allowed[h] = true; app.load(url); }] };
      }
      return null;
    }

    /* ---------- time on sites ---------- */
    setInterval(function () {
      var t = app.tab();
      if (!active || app.isPrivate || !t || !t.url || t.error || !$('downloads').hidden || !$('tabs').hidden) return;
      var h = host(t.url); if (!h) return;
      var u = today(); u.sites[h] = (u.sites[h] || 0) + 5; app.persist();
      if (gate(t.url)) app.load(t.url);
    }, 5000);

    function timePage() {
      app.openSheet('Time today', function (body) {
        var u = today(), t = app.tab(), names = Object.keys(u.sites);
        if (t.url && names.indexOf(host(t.url)) < 0) names.push(host(t.url));
        Object.keys(data.limits).forEach(function (h) { if (names.indexOf(h) < 0) names.push(h); });
        names.sort(function (a, b) { return (u.sites[b] || 0) - (u.sites[a] || 0); });
        if (!names.length) { body.appendChild(el('p', 'hint', 'Sites you spend time on appear here. Tap one to set a daily limit.')); return; }
        var most = Math.max(60, u.sites[names[0]] || 0);
        names.slice(0, 30).forEach(function (h) {
          var row = el('button', 'meter'), top = el('div'), bar = el('i'), fill = el('b');
          top.appendChild(el('span', null, h));
          top.appendChild(el('small', null, minutes(u.sites[h] || 0) + (data.limits[h] ? ' of ' + data.limits[h] + ' min' : '')));
          fill.style.width = Math.min(100, 100 * (u.sites[h] || 0) / (data.limits[h] ? data.limits[h] * 60 : most)) + '%';
          bar.appendChild(fill); row.appendChild(top); row.appendChild(bar);
          row.onclick = function () { limitPage(h); }; body.appendChild(row);
        });
      });
    }
    function limitPage(h) {
      app.openSheet('Daily limit for ' + h, function (body) {
        var row = el('div', 'row pad');
        [[0, 'No limit'], [15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours']].forEach(function (o) {
          var b = el('button', 'btn' + ((data.limits[h] || 0) === o[0] ? ' sel' : ' ghost'), o[1]);
          b.onclick = function () { if (o[0]) data.limits[h] = o[0]; else delete data.limits[h]; delete today().extra[h]; app.persist(); timePage(); };
          row.appendChild(b);
        });
        body.appendChild(row);
      });
    }

    /* ---------- privacy X-ray ---------- */
    function xray(m) {
      var t = app.tab(); if (m.id !== t.id) return;
      var report = Core.xray(t.url, m.hosts, t.hits, m.cookies);
      app.openSheet('Privacy X-ray', function (body) {
        var top = el('div', 'score g' + report.grade); top.appendChild(el('b', null, report.grade));
        var words = el('div'); words.appendChild(el('strong', null, host(t.url))); words.appendChild(el('small', null, report.summary)); top.appendChild(words); body.appendChild(top);
        var grid = el('div', 'facts');
        [[report.requests, 'requests'], [report.outside.length, 'outside domains'], [t.blocked, 'blocked'], [m.cookies, 'cookies']].forEach(function (f) {
          var d = el('div'); d.appendChild(el('b', null, String(f[0]))); d.appendChild(el('small', null, f[1])); grid.appendChild(d);
        });
        body.appendChild(grid);
        if (report.outside.length) body.appendChild(el('p', 'label', 'This page also contacted'));
        report.outside.slice(0, 40).forEach(function (o) {
          var line = el('p', 'contact'); line.appendChild(el('span', null, o.domain));
          line.appendChild(el('small', o.blocked ? 'stopped' : null, o.blocked ? 'blocked' : o.count + (o.count === 1 ? ' request' : ' requests'))); body.appendChild(line);
        });
      });
    }

    /* ---------- what changed ---------- */
    var changeUrl = '';
    function changes() {
      changeUrl = app.tab().url;
      var old = data.snapshots[changeUrl];
      page('changes', old ? old.hashes : null);
    }

    /* ---------- zap ---------- */
    function zapBar(on) { zapping = on; $('zapbar').hidden = !on; app.sync(); }
    function startZap() { page('zapStart'); zapBar(true); }
    function endZap() { if (!zapping) return false; page('zapStop'); zapBar(false); return true; }
    $('zapDone').onclick = endZap;
    $('zapUndo').onclick = function () { page('zapUndo'); };

    function onPage(m) {
      var result; try { result = JSON.parse(m.result); } catch (e) { return; }
      var h = host(app.tab().url);
      if (m.op === 'zapStop' && result && result.length) {
        data.zaps[h] = (data.zaps[h] || []).concat(result).slice(-60); app.persist();
        app.toast('Removed from ' + h + ' for good');
      }
      if (m.op === 'changes' && result) {
        var had = data.snapshots[changeUrl];
        if (!result.hashes.length) return app.toast('No readable text on this page');
        data.snapshots[changeUrl] = { hashes: result.hashes, at: Date.now() };
        var keys = Object.keys(data.snapshots).sort(function (a, b) { return data.snapshots[b].at - data.snapshots[a].at; });
        keys.slice(30).forEach(function (k) { delete data.snapshots[k]; }); app.persist();
        if (!had) app.toast('Page remembered. Tap What changed on a later visit.');
        else app.toast(result.added ? result.added + ' new or edited parts highlighted' : 'No new text since your last check');
      }
    }

    function forgetZaps() { var h = host(app.tab().url); delete data.zaps[h]; app.persist(); app.send('reload'); }

    return {
      gate: gate, xray: xray, onPage: onPage, endZap: endZap,
      zapping: function () { return zapping; },
      active: function (on) { active = on; },
      finished: function (t) { var list = data.zaps[host(t.url)]; if (list && t === app.tab()) page('zapApply', list); },
      menu: function (body, none) {
        body.appendChild(el('p', 'label', 'Veyra Labs'));
        var g = el('div', 'grid labs'), h = none ? '' : host(app.tab().url);
        app.act(g, 'shield', 'X-ray', function () { send('xray'); }, { off: none });
        app.act(g, 'spark', 'What changed', changes, { off: none, on: !none && !!data.snapshots[app.tab().url] });
        app.act(g, 'zap', 'Zap', startZap, { off: none, on: !!data.zaps[h] });
        app.act(g, 'clock', 'Time limits', timePage, { on: !!data.limits[h] });
        body.appendChild(g);
        if (data.zaps[h]) { var b = el('button', 'btn ghost restore', 'Bring back zapped items on ' + h); b.onclick = function () { app.closeSheet(); forgetZaps(); }; body.appendChild(b); }
      }
    };
  };
})();
