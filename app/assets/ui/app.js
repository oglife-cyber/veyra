/* Veyra's chrome. Talks to the Android shell through window.VeyraNative (JSON in, JSON out). */
(function () {
  'use strict';
  var N = window.VeyraNative;
  var $ = function (id) { return document.getElementById(id); };

  var P = {
    back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    menu: 'M12 5h.01M12 12h.01M12 19h.01', reload: 'M20 11a8 8 0 10-2 6M20 5v6h-6', close: 'M6 6l12 12M18 6L6 18',
    mic: 'M12 4a3 3 0 00-3 3v5a3 3 0 006 0V7a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    star: 'M12 4l2.5 5 5.500.8-4 3.9 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z', clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2',
    down: 'M12 4v11M7 11l5 5 5-5M5 20h14', up: 'M12 20V9M7 13l5-5 5 5', find: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4M8 11h6',
    desktop: 'M3 5h18v11H3zM8 20h8M12 16v4', share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7', print: 'M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z',
    gear: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4', mask: 'M3 8c6-3 12-3 18 0-1 8-5 10-9 6-4 4-8 2-9-6zM8 11h.01M16 11h.01',
    book: 'M5 4h9a4 4 0 014 4v12H8a3 3 0 01-3-3zM9 9h5M9 13h5', note: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4',
    focus: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z', qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z',
    link: 'M9 15l6-6M10 6l2-2a4 4 0 016 6l-2 2M14 18l-2 2a4 4 0 01-6-6l2-2', speed: 'M5 18a9 9 0 1114 0M12 13l4-4',
    translate: 'M4 6h9M8.500 4v2c0 4-2 7-5 8M6 10c1 2 3 4 5 4M13 20l4-9 4 9M14.500 17h5', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01', video: 'M4 6h12v12H4zM16 10l4-2v8l-4-2', audio: 'M9 18V6l10-2v11M9 18a2.5 2 0 11-5 0 2.5 2 0 015 0zM19 15a2.5 2 0 11-5 0 2.5 2 0 015 0z',
    file: 'M6 3h8l5 5v13H6zM14 3v5h5', app: 'M7 3h10v18H7zM11 18h2', archive: 'M4 4h16v5H4zM6 9v11h12V9M10 13h4', sort: 'M7 5v14M4 16l3 3 3-3M14 7h6M14 12h4M14 17h2', undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 010 10', chevron: 'M9 6l6 6-6 6',
    spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 16v5M16.5 18.5h5', zap: 'M13 3L5 13h6l-1 8 8-10h-6z',
    code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16', speaker: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M19 6a8 8 0 010 12', save: 'M6 4h12v17l-6-4-6 4z', key: 'M14 4a6 6 0 11-5.5 8.5L4 17v3h3l1-2h2v-2h2l1.500-1.500A6 6 0 0114 4zM15.500 8.500h.01', split: 'M3 5h18v14H3zM12 5v14',
    moon: 'M20 14a8 8 0 01-10-10 8 8 0 1010 10z', plus: 'M12 5v14M5 12h14'
  };
  function icon(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + P[name] + '"/></svg>'; }

  /** Element builder. Page titles and URLs only ever go in as text, never as HTML. */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function item(ic, title, sub, onClick) {
    var b = el('button', 'item'); b.innerHTML = icon(ic);
    var t = el('div', 't'); t.appendChild(el('div', null, title)); if (sub) t.appendChild(el('small', null, sub));
    b.appendChild(t); if (onClick) b.onclick = onClick; return b;
  }

  var DEFAULTS = { engine: 'google', theme: 'dark', wallpaper: true, barBottom: false, shield: true, js: true, suggest: true, forceDark: false, textZoom: 100, restore: true, allowSites: [], layout: 'auto', inspectHold: true, translateTo: 'en' };
  var saved = {};
  try { saved = JSON.parse(N.load() || '{}') || {}; } catch (e) { saved = {}; }
  var isPrivate = N.isPrivate();
  var S = Object.assign({}, DEFAULTS, saved.settings);
  var data = {
    bookmarks: saved.bookmarks || [], history: saved.history || [], notes: saved.notes || {},
    trackers: saved.trackers || [], zaps: saved.zaps || {}, later: saved.later || [], shortcuts: saved.shortcuts || {}, limits: saved.limits || {}, snapshots: saved.snapshots || {}, usage: saved.usage || {}, blockedTotal: saved.blockedTotal || 0, focus: saved.focus || { until: 0, sites: ['instagram.com', 'facebook.com', 'x.com', 'reddit.com', 'youtube.com'] }
  };
  var closed = [];
  var feats, labs, tabs = [], cur = null, seq = Date.now() % 1000000, suggestions = [], suggestFor = '';

  function send(type, extra) { N.cmd(JSON.stringify(Object.assign({ type: type }, extra))); }
  var saveTimer;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
  }
  function flush() {
    if (isPrivate) return; // private windows never write anything
    clearTimeout(saveTimer);
    N.save(JSON.stringify(Object.assign({
      settings: S,
      tabs: S.restore ? tabs.map(function (t) { return { url: t.url, title: t.title }; }) : [],
      current: tabs.indexOf(cur)
    }, data)));
  }

  function toast(msg) { send('toast', { text: msg }); } // native toast never blocks touches on the page

  /* Wide screens get the desktop layout: tab strip, toolbar and side panels. */
  function isDesk() { return S.layout === 'desktop' || (S.layout === 'auto' && window.innerWidth >= 700); }
  function agent(t) { return t.desktop == null ? isDesk() : t.desktop; } // desktop pages by default on wide screens

  /* ---------- layout: tells the shell where the page goes and whether we cover it ---------- */
  var lastLayout = '';
  function sync() {
    var home = !cur.url, error = !!cur.error;
    $('home').hidden = !home || error;
    $('errorPage').hidden = !error;
    document.body.classList.toggle('home', home && !error && $('suggest').hidden && $('findbar').hidden);
    var overlay = !$('sheet').hidden || !$('tabs').hidden || !$('suggest').hidden || !$('downloads').hidden || feats.overlay();
    var desk = isDesk();
    document.body.classList.toggle('desk', desk);
    document.body.classList.toggle('barBottom', S.barBottom && !desk);
    var layout = {
      top: desk ? 96 : S.barBottom ? 0 : 60, bottom: desk ? 0 : S.barBottom ? 116 : 56,
      page: !home && !error, overlay: overlay
    };
    feats.layout(layout, desk);
    var key = JSON.stringify(layout);
    if (key !== lastLayout) { lastLayout = key; send('layout', layout); }
  }

  function applySettings() {
    var b = document.body.classList;
    b.toggle('light', S.theme === 'light'); b.toggle('private', isPrivate);
    b.toggle('plain', !S.wallpaper || isPrivate); b.toggle('barBottom', S.barBottom);
    send('settings', { inspectHold: S.inspectHold, allowSites: S.allowSites, js: S.js, shield: S.shield, forceDark: S.forceDark, textZoom: S.textZoom, light: S.theme === 'light' && !isPrivate });
    $('homeSearch').textContent = isPrivate ? 'Private search' : 'Search ' + Core.ENGINES[S.engine].name + ' or type a URL';
    $('homeEngine').textContent = Core.ENGINES[S.engine].name.charAt(0);
    lastLayout = ''; sync();
  }

  /* ---------- tabs ---------- */
  function makeTab(url, title) { return { id: ++seq, url: url || '', title: title || '', progress: 100, loading: false, canBack: false, canForward: false, blocked: 0, live: false, desktop: null, hits: {}, used: {} }; }
  function addTab(url, background) {
    var t = makeTab(); tabs.push(t);
    if (background) { t.url = url; t.title = Core.hostOf(url); render(); persist(); toast('Opened in a new tab'); }
    else { select(t); if (url) load(url); }
  }
  function select(t) {
    var previous = cur; feats.selected(previous, t);
    cur = t; $('tabs').hidden = true; $('url').blur(); closeFind(); closeSuggest(); closeDownloads();
    send('select', { id: t.id });
    if (t.url && !t.live && !t.error) { load(t.url); return; } // restored or slept tabs load on first view
    render(); persist();
  }
  function closeTab(t) {
    var i = tabs.indexOf(t); if (i < 0) return;
    tabs.splice(i, 1); send('close', { id: t.id }); feats.closed(t);
    if (t.url && !isPrivate) { closed.push({ url: t.url, title: t.title }); closed.splice(0, closed.length - 10); }
    if (!tabs.length) tabs.push(makeTab());
    if (cur === t) { var open = !$('tabs').hidden; select(tabs[Math.min(i, tabs.length - 1)]); if (open) showTabs(); }
    else { render(); persist(); if (!$('tabs').hidden) showTabs(); }
  }
  function goHome() {
    send('close', { id: cur.id });
    Object.assign(cur, makeTab(), { id: cur.id });
    closeFind(); send('select', { id: cur.id }); render(); persist();
  }

  function focusBlocked(url) {
    var h = Core.hostOf(url);
    return Date.now() < data.focus.until && data.focus.sites.some(function (s) { return h === s || h.endsWith('.' + s); });
  }
  function load(url, guessed) {
    cur.url = url; cur.error = null; cur.paused = false; cur.title = Core.hostOf(url); cur.guessed = !!guessed; cur.blocked = 0; cur.hits = {}; cur.used = {}; cur.reader = false; cur.speed = 0; cur.gate = null;
    feats.navigated(cur);
    if (labs.zapping()) labs.endZap();
    cur.gate = labs.gate(url);
    if (cur.gate) { cur.error = cur.gate.text; cur.live = false; cur.loading = false; send('close', { id: cur.id }); render(); persist(); return; }
    if (focusBlocked(url)) { cur.error = 'Focus mode is on, so this site is paused.'; cur.paused = true; cur.live = false; send('close', { id: cur.id }); render(); persist(); return; }
    cur.live = true; cur.loading = true; cur.progress = 8;
    send('load', { id: cur.id, url: url, desktop: agent(cur) });
    render(); persist();
  }
  function go(text) {
    var r = Core.resolve(text, S.engine, data.shortcuts); if (!r) return;
    closeSuggest(); closeSheet(); $('url').blur();
    if (r.type === 'external') send('external', { url: r.url }); else load(r.url, r.guessed);
  }

  /* ---------- rendering ---------- */
  function render() {
    var u = $('url');
    if (document.activeElement !== u) u.value = cur.url ? Core.display(cur.url) : '';
    $('back').disabled = !cur.url;
    $('fwd').disabled = !cur.canForward;
    $('reload').innerHTML = icon(cur.loading ? 'close' : 'reload');
    $('reload').hidden = !cur.url; $('mic').hidden = !!cur.url;
    $('progress').style.width = cur.loading ? cur.progress + '%' : '0';
    $('shield').innerHTML = icon(cur.url ? 'shield' : 'search');
    if (cur.blocked) $('shield').appendChild(el('b', null, String(cur.blocked)));
    $('tabCount').textContent = String(tabs.length);
    $('errorUrl').textContent = cur.url;
    $('errorText').textContent = cur.error || '';
    var gate = cur.gate;
    $('errorTitle').textContent = gate ? gate.title : cur.paused ? 'Paused for focus' : 'This page didn’t load';
    $('errorPage').classList.toggle('danger', !!(gate && gate.danger));
    ['gateMain', 'gateAlt'].forEach(function (id, i) {
      var b = $(id), act = gate && gate[i ? 'alt' : 'main']; b.hidden = !act;
      if (act) { b.textContent = act[0]; b.onclick = act[1]; }
    });
    $('retry').hidden = !!(cur.paused || gate);
    $('archive').hidden = !!(cur.paused || gate);
    $('tryHttp').hidden = !!(cur.paused || gate) || !(cur.guessed && /^https:/.test(cur.url));
    $('dBack').disabled = !cur.url; $('dFwd').disabled = !cur.canForward;
    $('dStar').disabled = !cur.url; $('dStar').classList.toggle('on', !!cur.url && isMarked());
    drawStrip();
    if (!cur.url) renderHome();
    sync();
  }

  var stripSeen = '';
  function drawStrip() {
    var key = JSON.stringify(tabs.map(function (t) { return [t.id, t.title, t.url, t === cur, !!(icons[Core.hostOf(t.url)])]; }));
    if (key === stripSeen) return; stripSeen = key;
    var strip = $('strip'); strip.textContent = '';
    tabs.forEach(function (t) {
      var pill = el('div', 'stab' + (t === cur ? ' cur' : '')), open = el('button', 'name'), x = el('button', 'x');
      var h = Core.hostOf(t.url);
      if (icons[h]) { var img = el('img'); img.alt = ''; img.src = icons[h]; open.appendChild(img); }
      open.appendChild(el('span', null, t.url ? t.title || h : 'New tab'));
      open.setAttribute('role', 'tab'); open.onclick = function () { select(t); };
      x.innerHTML = icon('close'); x.setAttribute('aria-label', 'Close tab'); x.onclick = function () { closeTab(t); };
      feats.decorate(pill, t); pill.appendChild(open); pill.appendChild(x); strip.appendChild(pill);
    });
    var add = el('button', 'add'); add.innerHTML = icon('plus'); add.setAttribute('aria-label', 'New tab'); add.onclick = function () { addTab(); }; strip.appendChild(add);
  }

  function shortcut(key) {
    var page = cur.url && !cur.error;
    if (key === 't') { addTab(); openSuggest(); $('url').focus(); }
    else if (key === 'T') { var c = closed.pop(); if (c) addTab(c.url); }
    else if (key === 'w') closeTab(cur);
    else if (key === 'l') { openSuggest(); $('url').focus(); }
    else if (key === 'r' && cur.url) { if (cur.error) load(cur.url); else send('reload'); }
    else if (key === 'f' && page) openFind();
    else if (key === 'd' && page) toggleMark();
    else if (key === 'j') showDownloads();
    else if (key === 'h') listPage('History', 'history');
    else if (key === 'next' || key === 'prev') select(tabs[(tabs.indexOf(cur) + (key === 'next' ? 1 : tabs.length - 1)) % tabs.length]);
    else if (key === 'I' && page) feats.inspect(null);
    else if (key === 'A') { showTabs(); var f = $('tabSearch'); if (f) f.focus(); }
    else if (key === 'back' && cur.url) goBack();
    else if (key === 'forward') send('forward');
  }

  var STARTERS = [['Google', 'https://www.google.com/'], ['YouTube', 'https://m.youtube.com/'], ['Wikipedia', 'https://en.m.wikipedia.org/'], ['GitHub', 'https://github.com/']];
  var icons = {};
  function siteIcon(box, url) {
    var host = Core.hostOf(url);
    if (icons[host]) {
      var img = el('img'); img.alt = ''; img.src = icons[host];
      img.onerror = function () { img.remove(); box.classList.remove('logo'); };
      box.classList.add('logo'); box.appendChild(img);
    } else if (!(host in icons)) { icons[host] = ''; send('icon', { url: url }); }
  }
  function renderHome() {
    var box = $('tiles'); box.textContent = '';
    var list = data.bookmarks.slice(0, 8).map(function (b) { return [b.title || Core.hostOf(b.url), b.url]; });
    var counts = {};
    data.history.forEach(function (h) { if (Core.display(h.url) !== Core.hostOf(h.url)) return; var o = new URL(h.url).origin + '/'; counts[o] = (counts[o] || 0) + 1; });
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).forEach(function (o) { list.push([Core.hostOf(o), o]); });
    list = list.concat(STARTERS);
    var seen = {};
    if (isPrivate) list = [];
    list.filter(function (x) { var k = Core.hostOf(x[1]); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 8).forEach(function (x) {
      var b = el('button', 'tile'), letter = el('i', null, (x[0] || '?').charAt(0).toUpperCase()); letter.style.color = 'hsl(' + hue(Core.hostOf(x[1])) + ' 85% var(--tint))'; b.appendChild(letter);
      siteIcon(letter, x[1]); b.appendChild(el('span', null, x[0]));
      b.onclick = function () { load(x[1]); }; box.appendChild(b);
    });
    var st = $('stats'); st.textContent = '';
    var mins = Math.ceil((data.focus.until - Date.now()) / 60000);
    var cells = isPrivate ? [['Private', 'no history or saved tabs']] : [[data.blockedTotal, 'trackers blocked ›', trackerPage], [data.bookmarks.length, 'bookmarks ›', function () { listPage('Bookmarks', 'bookmarks'); }]];
    if (mins > 0) cells.push([mins + 'm', 'focus left']);
    cells.forEach(function (c) { var d = el(c[2] ? 'button' : 'div'); if (c[2]) d.onclick = c[2]; d.appendChild(el('b', null, String(c[0]))); d.appendChild(el('small', null, c[1])); st.appendChild(d); });
  }
  function hue(text) { var h = 0; for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360; return h; }
  function tick() { $('time').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); var hr = new Date().getHours(); $('greet').textContent = hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'; $('clock').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }); }

  /* ---------- suggestions ---------- */
  function openSuggest() { closeSheet(); closeFind(); $('suggest').hidden = false; drawSuggest(); sync(); }
  function closeSuggest() { $('suggest').hidden = true; sync(); }
  function drawSuggest() {
    var box = $('suggest'), q = $('url').value.trim(), low = q.toLowerCase(); box.textContent = '';
    if (q && q !== cur.url) {
      var r = Core.resolve(q, S.engine, data.shortcuts);
      box.appendChild(item(r.type === 'search' ? 'search' : 'globe', q, r.type === 'search' ? 'Search' : r.url, function () { go(q); }));
      var v = Core.calc(q); if (v !== null) box.appendChild(item('plus', '= ' + v, 'Tap to copy', function () { send('copy', { text: String(v) }); toast('Copied'); }));
    } else if (cur.url) {
      box.appendChild(item('link', 'Copy page link', cur.url, function () { send('copy', { text: Core.cleanUrl(cur.url) }); closeSuggest(); $('url').blur(); toast('Link copied'); }));
    }
    var seen = {};
    data.bookmarks.map(function (b) { return ['star', b]; }).concat(data.history.map(function (h) { return ['clock', h]; })).filter(function (x) {
      var k = x[1].url; if (seen[k]) return false;
      if (low && q !== cur.url && (x[1].title + ' ' + k).toLowerCase().indexOf(low) < 0) return false;
      seen[k] = 1; return true;
    }).slice(0, 6).forEach(function (x) { box.appendChild(item(x[0], x[1].title || x[1].url, x[1].url, function () { $('url').blur(); closeSuggest(); load(x[1].url); })); });
    if (q && suggestFor === q) suggestions.slice(0, 6).forEach(function (s) { box.appendChild(item('search', s, null, function () { go(s); })); });
    if (!q) box.appendChild(el('p', 'hint', 'Tip: start with !yt, !w, !gh, !img or !maps to search that site directly.'));
  }

  /* ---------- sheets ---------- */
  function openSheet(title, fill) {
    closeSuggest(); $('url').blur(); dlDetail = null;
    $('sheetTitle').textContent = title; var b = $('sheetBody'); b.textContent = ''; fill(b);
    $('sheet').hidden = false; $('scrim').hidden = false; sync();
  }
  function closeSheet() { dlDetail = null; $('sheet').hidden = true; $('scrim').hidden = true; sync(); }
  var tapped = false;
  function act(grid, ic, label, fn, opts) {
    var b = el('button', 'act' + (opts && opts.on ? ' on' : '')), dot = el('i'); dot.innerHTML = icon(ic); b.appendChild(dot); b.appendChild(el('span', null, label));
    b.disabled = !!(opts && opts.off);
    b.onclick = function () {
      if (tapped) return; tapped = true; b.classList.add('on');
      setTimeout(function () { tapped = false; closeSheet(); fn(); }, 170); // long enough to see it turn blue
    };
    grid.appendChild(b);
  }
  function isMarked() { return data.bookmarks.some(function (b) { return b.url === cur.url; }); }
  function toggleMark() {
    if (isPrivate) return toast('Bookmarks can’t be changed in a private window');
    if (isMarked()) { data.bookmarks = data.bookmarks.filter(function (b) { return b.url !== cur.url; }); toast('Bookmark removed'); }
    else { data.bookmarks.unshift({ url: cur.url, title: cur.title }); toast('Bookmarked'); }
    persist(); render();
  }

  function menu() {
    openSheet(cur.url ? Core.hostOf(cur.url) : 'Veyra', function (body) {
      var g = el('div', 'grid'), none = !cur.url || !!cur.error;
      labs.menu(body, none);
      feats.menu(body, none);
      act(g, 'plus', 'New tab', function () { addTab(); });
      act(g, 'undo', 'Reopen tab', function () { var c = closed.pop(); if (c) addTab(c.url); }, { off: !closed.length });
      act(g, 'mask', 'Private window', function () { send('private'); }, { off: isPrivate });
      act(g, 'star', 'Bookmarks', function () { listPage('Bookmarks', 'bookmarks'); });
      act(g, 'clock', 'History', function () { listPage('History', 'history'); });
      act(g, 'star', isMarked() ? 'Unbookmark' : 'Bookmark', toggleMark, { off: none, on: isMarked() });
      act(g, 'down', 'Downloads', showDownloads);
      act(g, 'find', 'Find in page', openFind, { off: none });
      act(g, 'desktop', 'Desktop site', function () { cur.desktop = !agent(cur); load(cur.url); }, { off: none, on: !none && agent(cur) });
      act(g, 'share', 'Share', function () { send('share', { text: Core.cleanUrl(cur.url) }); }, { off: none });
      act(g, 'link', 'Copy clean link', function () { send('copy', { text: Core.cleanUrl(cur.url) }); toast('Copied without trackers'); }, { off: none });
      act(g, 'qr', 'QR code', function () { cur.used.qr = true; qrPage(); }, { off: none, on: cur.used.qr });
      act(g, 'print', 'Print / PDF', function () { send('print'); }, { off: none });
      act(g, 'book', 'Reader', function () { if (cur.reader) { cur.reader = false; send('reload'); } else { cur.reader = true; send('reader'); } }, { off: none, on: cur.reader });
      act(g, 'translate', 'Translate', feats.translate, { off: none, on: !none && !!cur.translated });
      act(g, 'note', 'Page notes', notePage, { off: none, on: !!data.notes[Core.hostOf(cur.url)] });
      act(g, 'speed', 'Video speed', speedPage, { off: none, on: cur.speed > 0 && cur.speed !== 1 });
      act(g, 'focus', 'Focus mode', focusPage, { on: Date.now() < data.focus.until });
      act(g, 'moon', 'Dark pages', function () { S.forceDark = !S.forceDark; applySettings(); persist(); if (cur.url) send('reload'); }, { on: S.forceDark });
      act(g, 'gear', 'Settings', settingsPage);
      act(g, 'close', 'Exit', function () { flush(); send('exit'); });
      body.appendChild(g);
    });
  }

  function listPage(title, key) {
    openSheet(title, function (body) {
      if (!data[key].length) body.appendChild(el('p', 'hint', key === 'history' ? 'Pages you visit appear here.' : 'Tap Bookmark in the menu to save a page.'));
      else {
        var find = el('input', 'filter'); find.type = 'search'; find.placeholder = 'Search ' + title.toLowerCase(); body.appendChild(find);
        find.oninput = function () { var q = find.value.toLowerCase(); body.querySelectorAll('.row-item').forEach(function (r) { r.hidden = r.textContent.toLowerCase().indexOf(q) < 0; }); };
      }
      data[key].slice(0, 500).forEach(function (e, i) {
        var row = el('div', 'row-item');
        var it = item(key === 'history' ? 'clock' : 'star', e.title || e.url, e.url, function () { closeSheet(); load(e.url); }); it.style.flex = '1'; it.style.minWidth = '0';
        var x = el('button', 'ib'); x.innerHTML = icon('close'); x.setAttribute('aria-label', 'Remove');
        x.onclick = function () { if (isPrivate) return; data[key].splice(i, 1); persist(); listPage(title, key); };
        row.appendChild(it); row.appendChild(x); body.appendChild(row);
      });
    });
  }

  function field(body, label, control) { var f = el('label', 'field'); f.appendChild(el('span', null, label)); f.appendChild(control); body.appendChild(f); }
  function settingsPage() {
    openSheet('Settings', function (body) {
      function select(key, opts) {
        var s = el('select'); opts.forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; s.appendChild(x); }); s.value = S[key];
        s.onchange = function () { S[key] = key === 'textZoom' ? +s.value : key === 'barBottom' ? s.value === 'true' : s.value; applySettings(); persist(); render(); }; return s;
      }
      function check(key) { var c = el('input'); c.type = 'checkbox'; c.checked = S[key]; c.onchange = function () { S[key] = c.checked; applySettings(); persist(); }; return c; }
      field(body, 'Search engine', select('engine', Object.keys(Core.ENGINES).map(function (k) { return [k, Core.ENGINES[k].name]; })));
      field(body, 'Theme', select('theme', [['dark', 'Nova (dark)'], ['light', 'Dawn (light)']]));
      field(body, 'Address bar', select('barBottom', [['false', 'Top'], ['true', 'Bottom']]));
      field(body, 'Page text size', select('textZoom', [[85, '85%'], [100, '100%'], [115, '115%'], [130, '130%'], [150, '150%']]));
      field(body, 'Home wallpaper', check('wallpaper'));
      field(body, 'Layout', select('layout', [['auto', 'Automatic'], ['desktop', 'Desktop'], ['phone', 'Phone']]));
      field(body, 'Block ads and trackers', check('shield'));
      field(body, 'Hold page to inspect', check('inspectHold'));
      field(body, 'Search suggestions', check('suggest'));
      field(body, 'JavaScript', check('js'));
      field(body, 'Reopen tabs on start', check('restore'));
      body.appendChild(item('globe', 'Make Veyra your default browser', 'Opens Android settings', function () { send('defaultBrowser'); }));
      body.appendChild(item('close', 'Clear browsing data', 'History, tabs, cookies, cache and site storage', function () {
        if (isPrivate) return;
        openSheet('Clear browsing data?', function (b) {
          b.appendChild(el('p', 'pad', 'This signs you out of websites. Bookmarks and notes stay.'));
          var row = el('div', 'row pad'), yes = el('button', 'btn', 'Clear data'), no = el('button', 'btn ghost', 'Cancel');
          yes.onclick = function () {
            data.history = []; data.blockedTotal = 0; data.trackers = []; data.snapshots = {}; data.usage = {}; closed = []; icons = {}; closeSheet();
            tabs.forEach(function (t) { send('close', { id: t.id }); }); tabs = [makeTab()]; send('clear'); select(tabs[0]); flush(); toast('Browsing data cleared');
          };
          no.onclick = closeSheet; row.appendChild(yes); row.appendChild(no); b.appendChild(row);
        });
      }));
      body.appendChild(el('p', 'hint', 'Veyra ' + N.version()));
    });
  }

  function qrPage() {
    openSheet('Scan to open', function (body) {
      var link = Core.cleanUrl(cur.url);
      try { var q = qrcode(0, 'M'); q.addData(link); q.make(); var box = el('div', 'qr'); box.innerHTML = q.createSvgTag({ scalable: true }); body.appendChild(box); body.appendChild(el('p', 'hint', Core.hostOf(link))); }
      catch (e) { body.appendChild(el('p', 'hint', 'This link is too long for a QR code.')); }
    });
  }
  function notePage() {
    var host = Core.hostOf(cur.url);
    openSheet('Notes for ' + host, function (body) {
      var t = el('textarea', 'note'); t.value = data.notes[host] || ''; t.placeholder = 'Write something to remember about this site';
      t.oninput = function () { if (t.value) data.notes[host] = t.value; else delete data.notes[host]; persist(); };
      body.appendChild(t); if (isPrivate) body.appendChild(el('p', 'hint', 'Notes aren’t saved in a private window.'));
    });
  }
  function speedPage() {
    openSheet('Video speed', function (body) {
      var g = el('div', 'grid');
      [0.5, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].forEach(function (r) { act(g, 'speed', r + '×', function () { cur.speed = r; send('speed', { rate: r }); }, { on: r === (cur.speed || 1) }); });
      body.appendChild(g);
    });
  }
  function focusPage() {
    openSheet('Focus mode', function (body) {
      var on = Date.now() < data.focus.until;
      body.appendChild(el('p', 'pad', on ? 'Paused until ' + new Date(data.focus.until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Pause distracting sites while you work. One site per line:'));
      var t = el('textarea', 'note'); t.value = data.focus.sites.join('\n'); t.disabled = on;
      t.oninput = function () { data.focus.sites = t.value.split(/\s+/).map(function (s) { return Core.hostOf(/^https?:/.test(s) ? s : 'https://' + s); }).filter(Boolean); persist(); };
      body.appendChild(t);
      var row = el('div', 'row pad');
      (on ? [['End focus', 0]] : [['25 minutes', 25], ['50 minutes', 50], ['2 hours', 120]]).forEach(function (o) {
        var b = el('button', 'btn', o[0]); b.onclick = function () { data.focus.until = o[1] ? Date.now() + o[1] * 60000 : 0; persist(); closeSheet(); render(); toast(o[1] ? 'Focus mode on' : 'Focus mode off'); if (cur.url) load(cur.url); };
        row.appendChild(b);
      });
      body.appendChild(row);
    });
  }
  function logTracker(host, site) {
    var hit = null;
    for (var i = 0; i < data.trackers.length; i++) if (data.trackers[i].host === host && data.trackers[i].site === site) { hit = data.trackers.splice(i, 1)[0]; break; }
    hit = hit || { host: host, site: site, count: 0 };
    hit.count++; hit.at = Date.now(); data.trackers.unshift(hit);
    if (data.trackers.length > 400) data.trackers.length = 400;
    persist();
  }
  function times(n) { return n + (n === 1 ? ' time' : ' times'); }
  var trackerView = 'site';
  function trackerPage() {
    openSheet('Blocked trackers', function (body) {
      var seg = el('div', 'seg');
      [['site', 'By website'], ['host', 'By tracker']].forEach(function (o) {
        var b = el('button', 'chip' + (trackerView === o[0] ? ' on' : ''), o[1]); b.onclick = function () { trackerView = o[0]; trackerPage(); }; seg.appendChild(b);
      });
      body.appendChild(seg);
      if (!data.trackers.length) { body.appendChild(el('p', 'hint', 'Nothing recorded yet. When Veyra blocks a tracker, you’ll see which website asked for it.')); return; }
      var other = trackerView === 'site' ? 'host' : 'site', groups = {};
      data.trackers.forEach(function (h) { var g = groups[h[trackerView]] = groups[h[trackerView]] || { total: 0, rows: [] }; g.total += h.count; g.rows.push(h); });
      Object.keys(groups).sort(function (a, b) { return groups[b].total - groups[a].total; }).forEach(function (name) {
        var g = groups[name], d = el('details', 'group'), s = el('summary'), t = el('div', 't');
        t.appendChild(el('div', null, name || 'Unknown site'));
        t.appendChild(el('small', null, trackerView === 'site' ? g.rows.length + (g.rows.length === 1 ? ' tracker' : ' trackers') : 'Asked for by ' + g.rows.length + (g.rows.length === 1 ? ' website' : ' websites')));
        s.appendChild(t); s.appendChild(el('b', null, String(g.total))); d.appendChild(s);
        g.rows.sort(function (a, b) { return b.count - a.count; }).forEach(function (h) {
          var line = el('p'); line.appendChild(el('span', null, (trackerView === 'site' ? '' : 'on ') + (h[other] || 'unknown site'))); line.appendChild(el('small', null, times(h.count))); d.appendChild(line);
        });
        body.appendChild(d);
      });
    });
  }
  function shieldPage() {
    if (!cur.url) { $('url').focus(); return; }
    var site = Core.hostOf(cur.url);
    openSheet(site, function (body) {
      var secure = /^https:/.test(cur.url), allowed = S.allowSites.indexOf(site) >= 0;
      body.appendChild(item(secure ? 'shield' : 'globe', secure ? 'Connection uses HTTPS' : 'Connection is not secure', secure ? 'Data to this site is encrypted' : 'Don’t enter passwords or card details'));
      body.appendChild(el('p', 'label', cur.blocked + ' blocked on this page'));
      Object.keys(cur.hits).sort(function (a, b) { return cur.hits[b] - cur.hits[a]; }).forEach(function (h) {
        body.appendChild(item('shield', h, 'Requested by ' + site + ' · ' + times(cur.hits[h])));
      });
      if (S.shield) field(body, 'Block trackers on this site', (function () {
        var c = el('input'); c.type = 'checkbox'; c.checked = !allowed;
        c.onchange = function () {
          S.allowSites = S.allowSites.filter(function (x) { return x !== site; });
          if (!c.checked) S.allowSites.push(site);
          applySettings(); persist(); send('reload'); closeSheet();
        };
        return c;
      })());
      else body.appendChild(el('p', 'pad muted', 'Blocking is turned off in Settings.'));
      var row = el('div', 'row pad'), all = el('button', 'btn ghost', 'All blocked trackers'); all.onclick = trackerPage; row.appendChild(all); body.appendChild(row);
    });
  }

  function engineSheet() {
    openSheet('Search with', function (body) {
      Object.keys(Core.ENGINES).forEach(function (k) {
        var b = item('search', Core.ENGINES[k].name, null, function () { S.engine = k; applySettings(); persist(); closeSheet(); });
        if (k === S.engine) b.classList.add('chosen');
        body.appendChild(b);
      });
    });
  }

  /* ---------- tab switcher and find ---------- */
  function showTabs() {
    closeSheet(); closeSuggest(); closeFind(); $('url').blur();
    var g = $('tabGrid'); g.textContent = '';
    var find = $('tabSearch'); find.value = ''; find.oninput = function () {
      var q = find.value.toLowerCase();
      Array.prototype.forEach.call(g.children, function (c, i) { c.hidden = (tabs[i].title + ' ' + tabs[i].url).toLowerCase().indexOf(q) < 0; });
    };
    tabs.forEach(function (t) {
      var c = el('div', 'tcard' + (t === cur ? ' cur' : '')), open = el('button', 'open');
      open.appendChild(el('div', 'title', t.url ? t.title || Core.hostOf(t.url) : 'New tab'));
      var shot = el('div', 'shot', t.thumb ? '' : (Core.hostOf(t.url) || 'V').charAt(0).toUpperCase());
      if (t.thumb) shot.style.backgroundImage = 'url(' + t.thumb + ')';
      open.appendChild(shot); open.onclick = function () { select(t); };
      var x = el('button', 'ib x'); x.innerHTML = icon('close'); x.setAttribute('aria-label', 'Close tab'); x.onclick = function () { closeTab(t); };
      c.appendChild(open); c.appendChild(x); g.appendChild(c);
    });
    $('tabs').hidden = false; sync();
  }
  function openFind() { $('findbar').hidden = false; $('findInput').value = ''; $('findCount').textContent = ''; sync(); $('findInput').focus(); }
  function closeFind() { if (!$('findbar').hidden) { $('findbar').hidden = true; $('findInput').blur(); send('find', { text: '' }); sync(); } }

  /* ---------- downloads ---------- */
  var files = [], thumbs = {}, dlFilter = 'All', dlTimer = null, dlSeen = '', dlDetail = null;
  var KINDS = {
    Images: /\.(jpe?g|png|gif|webp|bmp|heic|svg|avif)$/i, Videos: /\.(mp4|mkv|webm|mov|avi|3gp|m4v)$/i,
    Audio: /\.(mp3|m4a|aac|wav|ogg|flac|opus)$/i, Documents: /\.(pdf|docx?|xlsx?|pptx?|txt|csv|odt|ods|rtf|md|epub|html?|json)$/i,
    Apps: /\.(apk|apks|xapk)$/i, Archives: /\.(zip|rar|7z|tar|gz|tgz|bz2|xz|jar)$/i
  };
  function kindOf(f) {
    for (var k in KINDS) if (KINDS[k].test(f.name)) return k;
    return /^image\//.test(f.mime) ? 'Images' : /^video\//.test(f.mime) ? 'Videos' : /^audio\//.test(f.mime) ? 'Audio' : 'Other';
  }
  function bytes(n) { if (!(n >= 0)) return ''; var u = ['B', 'KB', 'MB', 'GB'], i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return (i ? n.toFixed(1) : n) + ' ' + u[i]; }
  function verdict(f) {
    if (f.status === 'failed') return ['bad', 'Failed'];
    if (f.status === 'paused') return ['warn', 'Waiting for network'];
    if (f.status !== 'done') return ['', 'Downloading'];
    if (!f.check) return ['', 'Not checked'];
    return [['good', 'No warnings'], ['warn', 'Caution'], ['bad', 'Dangerous']][f.check.level];
  }
  function showDownloads() {
    closeSheet(); closeSuggest(); closeFind(); $('url').blur(); $('tabs').hidden = true;
    $('downloads').hidden = false; dlSeen = ''; drawDownloads(); sync(); send('dlList');
    clearInterval(dlTimer); dlTimer = setInterval(function () { send('dlList'); }, 1500);
  }
  function closeDownloads() { if ($('downloads').hidden) return; $('downloads').hidden = true; clearInterval(dlTimer); dlDetail = null; sync(); }
  var KIND_ICON = { Images: 'image', Videos: 'video', Audio: 'audio', Documents: 'file', Apps: 'app', Archives: 'archive', Other: 'file', All: 'down' };
  var SORTS = ['Newest', 'Largest', 'Name'], dlSort = 0, dlQuery = '';
  function preview(f) {
    var kind = kindOf(f), p = el('div', 'thumb k-' + kind);
    if (thumbs[f.id]) p.style.backgroundImage = 'url(' + thumbs[f.id] + ')';
    else {
      p.innerHTML = icon(KIND_ICON[kind]); p.appendChild(el('small', null, (f.name.indexOf('.') > 0 ? f.name.split('.').pop() : '').slice(0, 4).toUpperCase()));
      if (f.status === 'done' && !(f.id in thumbs) && /^(Images|Videos)$/.test(kind)) { thumbs[f.id] = ''; send('dlThumb', { id: f.id }); }
    }
    return p;
  }
  function day(time) {
    var midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    return time >= midnight ? 'Today' : time >= midnight - 86400000 ? 'Yesterday' : 'Earlier';
  }
  function quick(f) {
    var apk = /\.apk$/i.test(f.name);
    var o = f.status === 'running' || f.status === 'paused' ? ['Cancel', 'dlDelete', { id: f.id }] : f.status === 'failed' ? ['Retry', 'dlRetry', { url: f.url }] : [apk ? 'Install' : 'Open', 'dlOpen', { id: f.id }];
    var b = el('button', 'quick', o[0]); b.onclick = function () { send(o[1], o[2]); }; return b;
  }
  function drawDownloads() {
    var chips = $('dlChips'), box = $('dlList'); chips.textContent = ''; box.textContent = '';
    var total = files.reduce(function (n, f) { return n + (f.status === 'done' && f.size > 0 ? f.size : 0); }, 0);
    var risky = files.filter(function (f) { return f.check && f.check.level === 2; }).length;
    $('dlSummary').textContent = files.length + (files.length === 1 ? ' file' : ' files') + ' · ' + bytes(total) + (risky ? ' · ' + risky + ' dangerous' : '') + ' · ' + SORTS[dlSort];
    ['All'].concat(Object.keys(KINDS), ['Other']).forEach(function (k) {
      var n = files.filter(function (f) { return k === 'All' || kindOf(f) === k; }).length;
      var c = el('button', 'chip' + (k === dlFilter ? ' on' : '')); c.innerHTML = icon(KIND_ICON[k]); c.appendChild(el('span', null, k + (n ? ' ' + n : '')));
      c.onclick = function () { dlFilter = k; drawDownloads(); }; chips.appendChild(c);
    });
    var shown = files.filter(function (f) {
      return (dlFilter === 'All' || kindOf(f) === dlFilter) && (f.name + ' ' + f.url).toLowerCase().indexOf(dlQuery) >= 0;
    }).sort(function (a, b) { return dlSort === 1 ? b.size - a.size : dlSort === 2 ? a.name.localeCompare(b.name) : b.time - a.time || b.id - a.id; });
    if (!shown.length) {
      var empty = el('div', 'empty'); empty.innerHTML = icon(KIND_ICON[dlFilter]);
      empty.appendChild(el('p', null, dlQuery ? 'No files match your search.' : 'Files you download in Veyra appear here.')); box.appendChild(empty);
    }
    var last = '';
    shown.forEach(function (f) {
      if (dlSort === 0 && day(f.time) !== last) { last = day(f.time); box.appendChild(el('h3', 'day', last)); }
      var row = el('div', 'dl'), main = el('button', 'main'), t = el('div', 't'), v = verdict(f);
      main.appendChild(preview(f));
      t.appendChild(el('div', 'name', f.name));
      var meta = el('small', null, f.status === 'running' ? bytes(f.done) + (f.size > 0 ? ' of ' + bytes(f.size) : '') : bytes(f.size) + ' · ' + new Date(f.time).toLocaleDateString([], { day: 'numeric', month: 'short' }));
      meta.appendChild(el('span', 'badge ' + v[0], v[1])); t.appendChild(meta);
      t.appendChild(el('small', 'from', f.url));
      if (f.status === 'running') { var bar = el('i', 'bar'), fill = el('b'); fill.style.width = (f.size > 0 ? 100 * f.done / f.size : 10) + '%'; bar.appendChild(fill); t.appendChild(bar); }
      main.appendChild(t); main.onclick = function () { detail(f.id); };
      row.appendChild(main); row.appendChild(quick(f)); box.appendChild(row);
    });
  }
  function detail(id) {
    var f = files.filter(function (x) { return x.id === id; })[0]; if (!f) return;
    openSheet(f.name, function (body) {
      var v = verdict(f), c = f.check;
      var head = el('div', 'pad'); head.appendChild(el('span', 'badge ' + v[0], v[1])); body.appendChild(head);
      ((c && c.findings) || []).forEach(function (x) { body.appendChild(el('p', 'pad finding', x)); });
      if (c && c.level === 0) body.appendChild(el('p', 'pad muted', 'Veyra found no warning signs. It is not a full antivirus; use VirusTotal for a second opinion.'));
      body.appendChild(el('p', 'label', 'Downloaded from'));
      body.appendChild(el('p', 'pad full', f.url));
      if (c && c.sha256) { body.appendChild(el('p', 'label', 'SHA-256')); body.appendChild(el('p', 'pad full', c.sha256)); }
      var row = el('div', 'row pad');
      function button(label, fn, ghost) { var b = el('button', 'btn' + (ghost ? ' ghost' : ''), label); b.onclick = fn; row.appendChild(b); }
      if (f.status === 'done') {
        button(/\.apk$/i.test(f.name) ? 'Install' : 'Open', function () { closeSheet(); send('dlOpen', { id: f.id }); });
        button('Check again', function () { f.check = null; send('dlScan', { id: f.id }); detail(f.id); }, true);
        button('Share', function () { closeSheet(); send('dlShare', { id: f.id }); }, true);
      }
      if (f.status === 'failed') button('Try again', function () { closeSheet(); send('dlRetry', { url: f.url }); });
      button('Copy link', function () { send('copy', { text: f.url }); toast('Link copied'); }, true);
      if (c && c.sha256) button('VirusTotal', function () { closeSheet(); closeDownloads(); addTab('https://www.virustotal.com/gui/file/' + c.sha256); }, true);
      button(f.status === 'running' || f.status === 'paused' ? 'Cancel download' : 'Delete', function () { closeSheet(); send('dlDelete', { id: f.id }); }, true);
      body.appendChild(row);
    });
    dlDetail = { id: id, state: JSON.stringify(f) };
    if (f.status === 'done' && !f.check) send('dlScan', { id: f.id });
  }

  /* ---------- events from the shell ---------- */
  function byId(id) { return tabs.filter(function (t) { return t.id === id; })[0]; }
  var on = {
    state: function (m) {
      var t = byId(m.id); if (!t || !t.url) return;
      if (m.url && /^(https?:|about:)/.test(m.url)) { if (m.url !== t.url) { t.used = {}; t.reader = false; t.speed = 0; } t.url = m.url; }
      if (m.loading === true && m.url) { t.reader = false; t.speed = 0; feats.navigated(t); }
      if (m.title) t.title = m.title;
      ['loading', 'progress', 'canBack', 'canForward'].forEach(function (k) { if (k in m) t[k] = m[k]; });
      if (t === cur) render();
      if (m.loading === false) { persist(); labs.finished(t); }
    },
    visit: function (m) {
      if (isPrivate || !/^https?:/.test(m.url)) return;
      data.history = data.history.filter(function (h) { return h.url !== m.url; });
      data.history.unshift({ url: m.url, title: m.title || Core.hostOf(m.url), at: Date.now() });
      data.history.length = Math.min(data.history.length, 500); persist();
    },
    blocked: function (m) {
      var t = byId(m.id); if (!t) return;
      if (!m.count) { t.blocked = 0; t.hits = {}; }
      else if (m.host) {
        t.blocked = m.count; t.hits[m.host] = (t.hits[m.host] || 0) + 1; data.blockedTotal++;
        logTracker(m.host, String(m.page || Core.hostOf(t.url)).replace(/^www\./, ''));
      }
      if (t === cur) render();
    },
    error: function (m) { var t = byId(m.id); if (!t) return; t.error = m.text; t.loading = false; if (t === cur) render(); },
    slept: function (m) { var t = byId(m.id); if (t) { t.live = false; t.canBack = t.canForward = false; } },
    open: function (m) {
      if (focusBlocked(m.url)) return toast('Paused by focus mode');
      if (!cur.url && !m.background) load(m.url); else addTab(m.url, m.background);
    },
    navigate: function (m) { // a link inside a page led to a site that focus mode pauses
      var t = byId(m.id); if (!t) return;
      if (focusBlocked(m.url)) { send('back'); toast('Paused by focus mode'); }
      else if (t === cur && labs.gate(m.url)) load(m.url);
    },
    thumb: function (m) { var t = byId(m.id); if (t) t.thumb = m.data; if (!$('tabs').hidden) showTabs(); },
    voice: function (m) { if (m.text) go(m.text); },
    suggestions: function (m) { suggestFor = m.q; suggestions = m.list; if (!$('suggest').hidden) drawSuggest(); },
    downloads: function (m) {
      files = m.list; var key = JSON.stringify(files); if ($('downloads').hidden || key === dlSeen) return;
      dlSeen = key; drawDownloads();
      if (dlDetail && !$('sheet').hidden) { var f = files.filter(function (x) { return x.id === dlDetail.id; })[0]; if (f && JSON.stringify(f) !== dlDetail.state) detail(f.id); }
    },
    xray: function (m) { labs.xray(m); },
    page: function (m) { labs.onPage(m); feats.onPage(m); },
    active: function (m) { labs.active(m.on); },
    icon: function (m) { icons[m.host] = m.data; drawStrip(); if (!cur.url) renderHome(); },
    key: function (m) { shortcut(m.key); },
    dlThumb: function (m) { thumbs[m.id] = m.data; if (!$('downloads').hidden) drawDownloads(); },
    find: function (m) { $('findCount').textContent = m.total ? m.index + '/' + m.total : '0/0'; },
        back: function () {
      if (!$('sheet').hidden) return closeSheet();
      if (labs.endZap()) return;
      if (feats.closeInspect()) return;
      if (feats.closeReader()) return;
      if (!$('downloads').hidden) return closeDownloads();
      if (!$('tabs').hidden) { $('tabs').hidden = true; return sync(); }
      if (!$('suggest').hidden) { $('url').blur(); closeSuggest(); return render(); }
      if (!$('findbar').hidden) return closeFind();
      if (cur.url) return goBack();
      if (tabs.length > 1) return closeTab(cur);
      flush(); send('exit');
    }
  };
  function goBack() { if (cur.canBack && !cur.error) send('back'); else if (cur.canBack) { cur.error = null; send('back'); render(); } else goHome(); }
  window.veyra = { on: function (m) { var fn = on[m.type] || feats.events[m.type]; if (fn) fn(m); }, flush: flush };

  /* ---------- wiring ---------- */
  labs = window.VeyraLabs({
    el: el, send: send, data: data, isPrivate: isPrivate, tab: function () { return cur; }, load: load, home: goHome,
    persist: persist, toast: toast, openSheet: openSheet, closeSheet: closeSheet, act: act, sync: sync
  });
  feats = window.VeyraFeatures({
    el: el, send: send, data: data, S: S, icon: icon, item: item, field: field, tab: function () { return cur; }, tabs: function () { return tabs; },
    byId: byId, load: load, persist: persist, toast: toast, openSheet: openSheet, closeSheet: closeSheet, act: act, sync: sync, render: render,
    desk: isDesk, applySettings: applySettings, closeOther: function () { closeSuggest(); closeFind(); labs.endZap(); },
    wake: function (t) { var back = cur; select(t); select(back); },
    addBackgroundTab: function (u) { var t = makeTab(u, Core.hostOf(u)); tabs.push(t); },
    move: function (t, to) { tabs.splice(tabs.indexOf(t), 1); tabs.splice(to, 0, t); render(); persist(); }
  });
  $('insClose').innerHTML = icon('close'); $('readerClose').innerHTML = icon('back'); $('readerSpeak').innerHTML = icon('speaker'); $('readerOpen').innerHTML = icon('globe');
  $('archive').onclick = function () { load('https://web.archive.org/web/2/' + cur.url); };
  $('back').innerHTML = icon('back'); $('fwd').innerHTML = icon('fwd'); $('homeBtn').innerHTML = icon('home'); $('menuBtn').innerHTML = icon('menu');
  $('mic').innerHTML = icon('mic'); $('sheetClose').innerHTML = icon('close');
  $('findPrev').innerHTML = icon('up'); $('findNext').innerHTML = icon('down'); $('findClose').innerHTML = icon('close');
  $('back').onclick = goBack;
  $('fwd').onclick = function () { cur.error = null; send('forward'); render(); };
  $('homeBtn').onclick = function () { closeSuggest(); goHome(); };
  $('tabsBtn').onclick = function () { send('thumb'); setTimeout(showTabs, 60); };
  $('menuBtn').onclick = menu;
  $('reload').onclick = function () { if (cur.loading) { send('stop'); cur.loading = false; render(); } else if (cur.error) load(cur.url); else send('reload'); };
  $('mic').onclick = function () { send('voice'); };
  $('shield').onclick = shieldPage;
  $('url').onfocus = function () { this.value = cur.url; this.select(); openSuggest(); };
  $('url').oninput = function () {
    drawSuggest(); clearTimeout(this._s); var q = this.value.trim();
    var r = q && Core.resolve(q, S.engine, data.shortcuts);
    // Only plain search words are sent for suggestions, never addresses or private typing.
    if (S.suggest && !isPrivate && r && r.type === 'search' && q.charAt(0) !== '!' && !/:\/\//.test(q)) this._s = setTimeout(function () { send('suggest', { q: q }); }, 180);
  };
  $('form').onsubmit = function (e) { e.preventDefault(); go($('url').value); };
  $('suggest').onpointerdown = function (e) { e.preventDefault(); }; // keep the keyboard up while choosing
  $('homeSearch').onclick = function () { openSuggest(); $('url').focus(); };
  $('retry').onclick = function () { load(cur.url); };
  $('tryHttp').onclick = function () { load(cur.url.replace(/^https:/, 'http:')); };
  $('scrim').onclick = closeSheet; $('sheetClose').onclick = closeSheet;
  $('newTab').onclick = function () { addTab(); };
  $('tabsDone').onclick = function () { $('tabs').hidden = true; sync(); };
  $('closeAll').onclick = function () { tabs.forEach(function (t) { send('close', { id: t.id }); }); tabs = [makeTab()]; select(tabs[0]); };
  $('findInput').oninput = function () { send('find', { text: this.value }); };
  $('findNext').onclick = function () { send('findNext', { forward: true }); };
  $('findPrev').onclick = function () { send('findNext', { forward: false }); };
  $('findClose').onclick = closeFind;
  $('dBack').innerHTML = icon('back'); $('dBack').onclick = goBack;
  $('dFwd').innerHTML = icon('fwd'); $('dFwd').onclick = $('fwd').onclick;
  $('dHome').innerHTML = icon('home'); $('dHome').onclick = $('homeBtn').onclick;
  $('dStar').innerHTML = icon('star'); $('dStar').onclick = toggleMark;
  $('dDown').innerHTML = icon('down'); $('dDown').onclick = showDownloads;
  $('dMenu').innerHTML = icon('menu'); $('dMenu').onclick = menu;
  $('dlClose').innerHTML = icon('back'); $('dlClose').onclick = closeDownloads;
  $('dlSort').innerHTML = icon('sort'); $('dlSort').onclick = function () { dlSort = (dlSort + 1) % SORTS.length; drawDownloads(); };
  $('dlSearch').oninput = function () { dlQuery = this.value.trim().toLowerCase(); drawDownloads(); };
  $('homeMic').innerHTML = icon('mic'); $('homeMic').onclick = function () { send('voice'); };
  $('homeEngine').onclick = engineSheet;

  (S.restore && !isPrivate ? saved.tabs || [] : []).forEach(function (t) { tabs.push(makeTab(t.url, t.title)); });
  if (!tabs.length) tabs.push(makeTab());
  cur = tabs[saved.current] || tabs[tabs.length - 1];
  applySettings(); tick(); setInterval(tick, 5000);
  window.addEventListener('resize', function () { lastLayout = ''; render(); });
  select(cur);
  send('ready');
})();
