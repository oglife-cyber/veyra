/* Inspect, reading tools, site controls, split view, backup and tab extras. */
(function () {
  'use strict';
  window.VeyraFeatures = function (app) {
    var el = app.el, send = app.send, data = app.data, S = app.S, $ = function (id) { return document.getElementById(id); };
    var ins = { open: false, tab: 'element', node: null, source: null, css: '', log: [], code: '', id: 0 };
    var want = null, splitId = 0, filterState = { rules: 0 }, permSites = {};

    function page(op, arg) { send('page', { op: op, arg: arg === undefined ? null : arg }); }
    function button(label, fn, ghost) { var b = el('button', 'btn' + (ghost ? ' ghost' : ''), label); b.onclick = fn; return b; }
    function row(body) { var r = el('div', 'row pad'); body.appendChild(r); return r; }
    function area(value, cls) { var t = el('textarea', 'code ' + (cls || '')); t.value = value; t.spellcheck = false; t.setAttribute('autocapitalize', 'off'); return t; }

    /* ---------- Inspect ---------- */
    function inspect(at) {
      var t = app.tab(); if (!t.url || t.error) return;
      app.closeSheet(); app.closeOther();
      ins = { open: true, tab: 'element', node: null, source: null, css: '', log: [], code: '', id: t.id };
      $('inspector').hidden = false; draw(); app.sync(); page('inspect', at || null);
    }
    function closeInspect() { if (!ins.open) return false; ins.open = false; $('inspector').hidden = true; page('inspectEnd'); app.sync(); return true; }
    function draw() {
      if (!ins.open) return;
      var tabs = $('insTabs'), body = $('insBody'); tabs.textContent = ''; body.textContent = '';
      [['element', 'Element'], ['css', 'CSS'], ['source', 'Source'], ['console', 'Console']].forEach(function (o) {
        var b = el('button', 'chip' + (ins.tab === o[0] ? ' on' : ''), o[1]);
        b.onclick = function () { ins.tab = o[0]; if (o[0] === 'source') { ins.source = null; page('source'); } draw(); };
        tabs.appendChild(b);
      });
      var n = ins.node;
      if (ins.tab === 'element') {
        if (!n) return body.appendChild(el('p', 'hint', 'Reading the page…'));
        body.appendChild(el('p', 'crumbs', n.path.join(' › ')));
        var nav = row(body);
        [['Parent', 'parent'], ['Child', 'child'], ['Previous', 'prev'], ['Next', 'next']].forEach(function (o) { nav.appendChild(button(o[0], function () { page('move', o[1]); }, true)); });
        body.appendChild(el('p', 'label', 'HTML'));
        var html = area(n.html, 'tall'); body.appendChild(html);
        var act = row(body);
        if (n.cut) act.appendChild(el('small', 'muted', 'Too long to edit here. Pick a child element.'));
        else act.appendChild(button('Apply HTML', function () { page('setHtml', html.value); }));
        act.appendChild(button('Delete element', function () { page('remove'); }, true));
        body.appendChild(el('p', 'label', 'Inline style'));
        var style = area(n.style); style.placeholder = 'color: red; font-size: 24px'; body.appendChild(style);
        row(body).appendChild(button('Apply style', function () { page('setStyle', style.value); }));
        body.appendChild(el('p', 'label', 'Computed'));
        Object.keys(n.css).forEach(function (k) { var line = el('p', 'contact'); line.appendChild(el('span', 'prop', k)); line.appendChild(el('small', null, n.css[k])); body.appendChild(line); });
      } else if (ins.tab === 'css') {
        body.appendChild(el('p', 'label', 'Extra CSS for this page'));
        var css = area(ins.css, 'tall'); css.placeholder = 'body { background: black; }';
        css.oninput = function () { ins.css = css.value; page('addCss', css.value); }; body.appendChild(css);
        body.appendChild(el('p', 'pad muted', 'Changes show as you type.'));
      } else if (ins.tab === 'source') {
        if (!ins.source) return body.appendChild(el('p', 'hint', 'Reading the source…'));
        var src = area(ins.source.html, 'full-height'); body.appendChild(src);
        var bar = row(body);
        if (ins.source.cut) bar.appendChild(el('small', 'muted', 'This page is very large, so it is shown cut off and can’t be applied.'));
        else bar.appendChild(button('Apply source', function () { page('setSource', src.value); app.toast('Applied. Scripts you add here don’t run.'); }));
        bar.appendChild(button('Copy', function () { send('copy', { text: src.value }); app.toast('Copied'); }, true));
      } else {
        body.appendChild(el('p', 'warnline', 'Code run here can read your accounts on this site. Never paste code someone sent you.'));
        var log = el('div', 'log'); ins.log.forEach(function (l) { log.appendChild(el('pre', l[0], l[1])); }); body.appendChild(log);
        var code = area(ins.code); code.placeholder = 'document.title'; code.oninput = function () { ins.code = code.value; }; body.appendChild(code);
        row(body).appendChild(button('Run', function () { if (!code.value.trim()) return; ins.log.push(['in', code.value]); send('run', { code: code.value }); ins.code = ''; draw(); }));
      }
      if (ins.tab !== 'console') body.appendChild(el('p', 'pad muted', 'Edits change only your copy of the page and vanish on reload.'));
    }
    $('insClose').onclick = closeInspect;
    $('insPick').onclick = function () { page('inspect', null); ins.tab = 'element'; draw(); };

    /* ---------- read later and read aloud ---------- */
    function article(purpose) { want = purpose; page('article'); }
    function openReader(item) {
      $('readerTitle').textContent = item.title || Core.hostOf(item.url);
      var body = $('readerBody'); body.textContent = '';
      item.blocks.forEach(function (b) { body.appendChild(el(b.h ? 'h3' : 'p', null, b.x)); });
      $('readerSpeak').onclick = function () { speak(item.blocks); };
      $('readerOpen').onclick = function () { closeReader(); app.load(item.url); };
      $('reader').hidden = false; app.closeSheet(); app.sync();
    }
    function closeReader() { if ($('reader').hidden) return false; $('reader').hidden = true; app.sync(); return true; }
    $('readerClose').onclick = closeReader;
    function speak(blocks) { send('speak', { texts: blocks.map(function (b) { return b.x; }) }); }
    function laterPage() {
      app.openSheet('Read later', function (body) {
        if (!data.later.length) body.appendChild(el('p', 'hint', 'Save a page and read its text here, even offline.'));
        data.later.forEach(function (a, i) {
          var line = el('div', 'row-item'), open = app.item('book', a.title || a.url, Core.hostOf(a.url), function () { openReader(a); });
          var x = el('button', 'ib'); x.innerHTML = app.icon('close'); x.setAttribute('aria-label', 'Remove');
          x.onclick = function () { data.later.splice(i, 1); app.persist(); laterPage(); };
          line.appendChild(open); line.appendChild(x); body.appendChild(line);
        });
      });
    }

    /* ---------- translate ---------- */
    var LANGS = [['en', 'English'], ['hi', 'हिन्दी'], ['ur', 'اردو'], ['bn', 'বাংলা'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'], ['mr', 'मराठी'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['ar', 'العربية'], ['zh-CN', '中文'], ['ja', '日本語'], ['ru', 'Русский']];
    function translatePage() {
      var t = app.tab();
      if (t.translated) { t.translated = false; send('reload'); return; }
      app.openSheet('Translate to', function (body) {
        body.appendChild(el('p', 'pad muted', 'The page’s text is sent to Google Translate.'));
        LANGS.forEach(function (l) { body.appendChild(app.item('translate', l[1], null, function () { S.translateTo = l[0]; app.persist(); app.closeSheet(); app.toast('Translating…'); page('texts'); })); });
      });
    }

    /* ---------- site settings and data ---------- */
    var KINDS = [['camera', 'Camera'], ['mic', 'Microphone'], ['location', 'Location'], ['popups', 'Pop-ups'], ['js', 'JavaScript']];
    var siteHost = '', siteInfo = null;
    function sitePage(host) {
      siteHost = host;
      var t = app.tab(), here = t.url && Core.hostOf(t.url) === host;
      app.openSheet('Settings for ' + host, function (body) {
        var now = permSites[host] || {};
        KINDS.forEach(function (k) {
          var s = el('select');
          [['', k[0] === 'js' ? 'Default' : k[0] === 'popups' ? 'When you tap' : 'Ask'], ['allow', 'Allow'], ['block', 'Block']].forEach(function (o) {
            if (k[0] === 'js' && o[0] === 'allow') return;
            var x = el('option', null, o[1]); x.value = o[0]; s.appendChild(x);
          });
          s.value = now[k[0]] || '';
          s.onchange = function () { send('setPerm', { host: host, kind: k[0], value: s.value }); };
          app.field(body, k[1], s);
        });
        if (here) {
          body.appendChild(el('p', 'label', siteInfo ? siteInfo.cookies.length + ' cookies' : 'Cookies'));
          if (siteInfo) siteInfo.cookies.slice(0, 60).forEach(function (c) { body.appendChild(el('p', 'contact', c)); });
          row(body).appendChild(button('Clear cookies and site data', function () { send('clearSite', { url: t.url }); }));
        }
      });
    }
    function sitesPage() {
      app.openSheet('Site settings', function (body) {
        var t = app.tab(), hosts = Object.keys(permSites).sort();
        if (t.url && hosts.indexOf(Core.hostOf(t.url)) < 0) hosts.unshift(Core.hostOf(t.url));
        if (!hosts.length) body.appendChild(el('p', 'hint', 'Open a website to change what it may do.'));
        hosts.forEach(function (h) {
          var p = permSites[h] || {};
          body.appendChild(app.item('globe', h, Object.keys(p).map(function (k) { return k + ': ' + p[k]; }).join(', ') || 'Default settings', function () { openSite(h); }));
        });
      });
    }
    function openSite(host) { siteInfo = null; var t = app.tab(); sitePage(host); send('perms'); if (t.url && Core.hostOf(t.url) === host) send('siteData', { url: t.url }); }

    /* ---------- privacy tools ---------- */
    function filtersPage() {
      app.openSheet('Full filter list', function (body) {
        body.dataset.page = 'filters';
        body.appendChild(el('p', 'pad', filterState.rules ? filterState.rules.toLocaleString() + ' domain rules active, updated ' + new Date(filterState.updated).toLocaleDateString() : 'Only the small built-in list is active.'));
        body.appendChild(el('p', 'pad muted', 'Downloads EasyList and EasyPrivacy from easylist.to. Veyra uses their domain rules, not the page-hiding rules.'));
        var r = row(body);
        r.appendChild(button(filterState.rules ? 'Update' : 'Download', function () { send('filterUpdate'); app.toast('Downloading…'); }));
        if (filterState.rules) r.appendChild(button('Remove', function () { send('filterRemove'); }, true));
      });
    }
    function passwordPage() {
      app.openSheet('Password check', function (body) {
        body.appendChild(el('p', 'pad muted', 'Checks whether a password appears in known data leaks. Only the first 5 characters of its fingerprint are sent to haveibeenpwned.com. Nothing is saved.'));
        var input = el('input', 'filter'); input.type = 'password'; input.placeholder = 'Password to check'; input.autocomplete = 'off'; body.appendChild(input);
        var out = el('p', 'pad'); out.id = 'pwOut';
        row(body).appendChild(button('Check', function () { if (!input.value) return; out.textContent = 'Checking…'; out.className = 'pad'; send('password', { value: input.value }); }));
        body.appendChild(out);
      });
    }

    /* ---------- split view ---------- */
    function splitPage() {
      app.openSheet('Split view', function (body) {
        var others = app.tabs().filter(function (t) { return t !== app.tab() && t.url; });
        if (splitId) body.appendChild(app.item('close', 'Close split view', null, function () { splitId = 0; app.closeSheet(); app.sync(); }));
        if (!others.length) body.appendChild(el('p', 'hint', 'Open a second website in another tab first.'));
        others.forEach(function (t) { body.appendChild(app.item('globe', t.title || Core.hostOf(t.url), t.url, function () { splitId = t.id; app.closeSheet(); if (!t.live) { splitId = 0; app.wake(t); splitId = t.id; } app.sync(); })); });
      });
    }

    /* ---------- backup and shortcuts ---------- */
    function backupPage() {
      app.openSheet('Backup and restore', function (body) {
        body.appendChild(el('p', 'pad muted', 'Saves bookmarks, open tabs, notes, search shortcuts, limits and settings to one file. History and cookies are not included.'));
        var r = row(body);
        r.appendChild(button('Save backup', function () { send('export', { json: Core.makeBackup(data, S, app.tabs()) }); }));
        r.appendChild(button('Restore from file', function () { send('import'); }, true));
      });
    }
    function restore(text) {
      var b = Core.readBackup(text, S);
      if (!b) return app.toast('That isn’t a Veyra backup');
      var have = {}; data.bookmarks.forEach(function (m) { have[m.url] = 1; });
      data.bookmarks = data.bookmarks.concat(b.bookmarks.filter(function (m) { return !have[m.url]; }));
      ['notes', 'shortcuts', 'limits'].forEach(function (k) { Object.assign(data[k], b[k]); });
      Object.assign(S, b.settings);
      b.tabs.forEach(function (u) { app.addBackgroundTab(u); });
      app.persist(); app.applySettings(); app.render(); app.closeSheet(); app.toast('Backup restored');
    }
    function shortcutsPage() {
      app.openSheet('Search shortcuts', function (body) {
        body.appendChild(el('p', 'pad muted', 'Type !name and words in the address bar. Put %s where the words go.'));
        Object.keys(data.shortcuts).forEach(function (k) {
          var line = el('div', 'row-item'), it = app.item('search', '!' + k, data.shortcuts[k]), x = el('button', 'ib'); x.innerHTML = app.icon('close'); x.setAttribute('aria-label', 'Remove');
          x.onclick = function () { delete data.shortcuts[k]; app.persist(); shortcutsPage(); }; line.appendChild(it); line.appendChild(x); body.appendChild(line);
        });
        var name = el('input', 'filter'), url = el('input', 'filter'); name.placeholder = 'Name, e.g. imdb'; url.placeholder = 'https://example.com/search?q=%s'; body.appendChild(name); body.appendChild(url);
        row(body).appendChild(button('Add shortcut', function () {
          var k = name.value.trim().replace(/^!/, '').toLowerCase(), u = url.value.trim();
          if (!Core.validShortcut(k, u)) return app.toast('Use a short name and a web address containing %s');
          data.shortcuts[k] = u; app.persist(); shortcutsPage();
        }));
      });
    }

    /* ---------- tab strip: hover preview and drag to reorder ---------- */
    var hoverTimer;
    function hidePreview() { clearTimeout(hoverTimer); if (!$('preview').hidden) { $('preview').hidden = true; app.sync(); } }
    function decorate(pill, t) {
      pill.dataset.id = t.id;
      pill.onpointerenter = function (e) {
        if (e.pointerType !== 'mouse' || !t.url) return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(function () {
          var p = $('preview'); p.textContent = '';
          p.appendChild(el('strong', null, t.title || Core.hostOf(t.url))); p.appendChild(el('small', null, t.url));
          if (t.thumb) { var img = el('img'); img.src = t.thumb; img.alt = ''; p.appendChild(img); }
          p.style.left = Math.max(8, Math.min(pill.getBoundingClientRect().left, window.innerWidth - 300)) + 'px';
          p.hidden = false; app.sync();
        }, 450);
      };
      pill.onpointerleave = hidePreview;
      var startX = null;
      pill.onpointerdown = function (e) { startX = e.pointerType === 'mouse' ? e.clientX : null; hidePreview(); };
      pill.onpointerup = function (e) {
        if (startX === null || Math.abs(e.clientX - startX) < 30) return;
        startX = null;
        var others = Array.prototype.slice.call(document.querySelectorAll('.stab')).filter(function (x) { return x !== pill; });
        var to = others.filter(function (x) { var r = x.getBoundingClientRect(); return r.left + r.width / 2 < e.clientX; }).length;
        app.move(t, to);
      };
    }

    /* ---------- events ---------- */
    function onPage(m) {
      var r; try { r = JSON.parse(m.result); } catch (e) { return; }
      if (/^(inspect|move|setHtml|setStyle|remove)$/.test(m.op)) {
        if (r) { ins.node = r; draw(); } else if (m.op !== 'move') app.toast('Couldn’t change that element');
      } else if (m.op === 'source') { ins.source = r; draw(); }
      else if (m.op === 'article' && r) {
        var t = app.tab();
        if (!r.blocks.length) return app.toast('No readable text on this page');
        var a = { url: t.url, title: r.title || t.title, blocks: r.blocks, at: Date.now() };
        if (want === 'speak') speak(a.blocks);
        else { data.later = data.later.filter(function (x) { return x.url !== a.url; }); data.later.unshift(a); data.later.length = Math.min(data.later.length, 30); app.persist(); app.toast('Saved for later'); }
      } else if (m.op === 'texts' && r) { if (r.length) send('translate', { texts: r, to: S.translateTo || 'en' }); else app.toast('No text to translate'); }
    }

    var events = {
      inspect: function (m) { if (m.id === app.tab().id) inspect(m.at); },
      console: function (m) { ins.log.push(['out', m.result === 'null' ? 'null (or the code had an error)' : m.result]); ins.log = ins.log.slice(-40); draw(); },
      translated: function (m) { var t = app.tab(); if (m.id !== t.id) return; if (!m.texts) return app.toast('Couldn’t translate right now'); page('setTexts', m.texts); t.translated = true; },
      speaking: function (m) { $('hush').hidden = !m.on; },
      permissions: function (m) { permSites = m.sites; if (!$('sheet').hidden && $('sheetTitle').textContent === 'Settings for ' + siteHost) sitePage(siteHost); else if ($('sheetTitle').textContent === 'Site settings' && !$('sheet').hidden) sitesPage(); },
      siteData: function (m) { siteInfo = m; if (!$('sheet').hidden && $('sheetTitle').textContent === 'Settings for ' + siteHost) sitePage(siteHost); },
      filters: function (m) { filterState = m; if (!$('sheet').hidden && $('sheetTitle').textContent === 'Full filter list') filtersPage(); },
      password: function (m) {
        var out = $('pwOut'); if (!out) return;
        out.className = 'pad ' + (m.seen > 0 ? 'bad' : m.seen === 0 ? 'good' : '');
        out.textContent = m.seen > 0 ? 'Leaked: seen ' + m.seen.toLocaleString() + ' times. Change it everywhere you use it.' : m.seen === 0 ? 'Not found in known leaks. That does not make it strong.' : 'Couldn’t check. Are you online?';
      },
      imported: function (m) { restore(m.text); },
      crashed: function (m) { var t = app.byId(m.id); if (!t) return; t.live = false; t.loading = false; t.canBack = t.canForward = false; t.error = 'The page stopped working, often because it used too much memory.'; app.render(); }
    };
    $('hush').onclick = function () { send('hush'); };
    send('filterStatus'); send('perms');

    return {
      events: events, onPage: onPage, inspect: inspect, closeInspect: closeInspect, closeReader: closeReader, decorate: decorate,
      backup: backupPage, shortcuts: shortcutsPage, filters: filtersPage, password: passwordPage, sites: sitesPage,
      splitId: function () { return splitId; },
      selected: function (previous, next) { if (ins.open) closeInspect(); hidePreview(); if (splitId === next.id) { splitId = previous && previous !== next && previous.url ? previous.id : 0; } },
      closed: function (t) { if (splitId === t.id) splitId = 0; },
      navigated: function (t) { t.translated = false; if (ins.open && t.id === ins.id) closeInspect(); },
      layout: function (l, desk) {
        l.split = desk ? splitId : 0;
        if (!ins.open) return;
        if (desk) l.right = 440; else { l.bottom = Math.round(window.innerHeight * 0.5); }
      },
      overlay: function () { return !$('reader').hidden || !$('preview').hidden; },
      translate: translatePage,
      menu: function (body, none) {
        body.appendChild(el('p', 'label', 'Tools'));
        var g = el('div', 'grid'), t = app.tab();
        app.act(g, 'code', 'Inspect', function () { inspect(null); }, { off: none });
        app.act(g, 'speaker', 'Read aloud', function () { article('speak'); }, { off: none });
        app.act(g, 'save', 'Save for later', function () { article('save'); }, { off: none, on: !none && data.later.some(function (a) { return a.url === t.url; }) });
        app.act(g, 'book', 'Read later', laterPage);
        app.act(g, 'gear', 'Site settings', function () { if (t.url) openSite(Core.hostOf(t.url)); else { sitesPage(); send('perms'); } });
        app.act(g, 'shield', 'Filter list', function () { filtersPage(); send('filterStatus'); }, { on: filterState.rules > 0 });
        app.act(g, 'key', 'Password check', passwordPage);
        app.act(g, 'split', 'Split view', splitPage, { off: !app.desk(), on: !!splitId });
        app.act(g, 'search', 'Shortcuts', shortcutsPage);
        app.act(g, 'save', 'Backup', backupPage);
        body.appendChild(g);
      }
    };
  };
})();
