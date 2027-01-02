/* Pure logic: address bar, search, bangs, link cleaning. No DOM, so Node can test it. */
(function (root) {
  'use strict';
  var ENGINES = {
    google: { name: 'Google', url: 'https://www.google.com/search?q=' },
    duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
    bing: { name: 'Bing', url: 'https://www.bing.com/search?q=' },
    brave: { name: 'Brave', url: 'https://search.brave.com/search?q=' },
    yahoo: { name: 'Yahoo', url: 'https://search.yahoo.com/search?p=' },
    yandex: { name: 'Yandex', url: 'https://yandex.com/search/?text=' },
    ecosia: { name: 'Ecosia', url: 'https://www.ecosia.org/search?q=' },
    startpage: { name: 'Startpage', url: 'https://www.startpage.com/sp/search?query=' },
    qwant: { name: 'Qwant', url: 'https://www.qwant.com/?q=' }
  };
  var BANGS = {
    g: ENGINES.google.url, d: ENGINES.duckduckgo.url, y: ENGINES.yahoo.url, ya: ENGINES.yandex.url,
    yt: 'https://m.youtube.com/results?search_query=',
    w: 'https://en.m.wikipedia.org/w/index.php?search=',
    gh: 'https://github.com/search?q=',
    img: 'https://www.google.com/search?tbm=isch&q=',
    maps: 'https://www.google.com/maps/search/',
    r: 'https://www.reddit.com/search/?q=',
    a: 'https://www.amazon.in/s?k=',
    so: 'https://stackoverflow.com/search?q=',
    npm: 'https://www.npmjs.com/search?q='
  };
  // Country codes plus common generic endings. Anything else without a scheme is a search,
  // so "node.js" and "notes.txt" are searched while "youtu.be" opens.
  var TLDS = new Set(('ac ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bm bn bo br bs bt bw by bz ' +
    'ca cc cd cf cg ch ci ck cl cm cn co cr cu cv cw cx cy cz de dj dk dm do dz ec ee eg er es et eu fi fj fk fm fo fr ga gd ge gf ' +
    'gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr ' +
    'kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni ' +
    'nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sk sl sm sn so sr ss ' +
    'st su sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk us uy uz va vc ve vg vi vn vu wf ws ye yt za zm zw ' +
    'com net org edu gov mil int info biz name pro app dev xyz online site store shop blog cloud tech art live news page wiki ' +
    'club space website fun game games design studio agency digital world today life media video chat email link click top icu ' +
    'vip work zone tools software systems solutions network academy school college bank finance money health care law team group ' +
    'company inc ltd llc travel tours hotel food cafe bar pizza photo photos pics music film tv radio social community ngo one ' +
    'ooo run codes build sbs cfd lol wtf rocks ninja guru expert center city plus mobi asia tel jobs museum post coop aero cat ' +
    'google youtube android chrome bharat भारत').split(' '));
  var IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;

  function valid(u) { try { return new URL(u).href; } catch (e) { return null; } }
  function search(q, engine) {
    var e = ENGINES[engine] || ENGINES.google;
    return { type: 'search', url: e.url + encodeURIComponent(q), query: q };
  }

  /** Decides what the address bar text means: {type:'url'|'search'|'external', url}. */
  function resolve(input, engine, custom) {
    var s = String(input == null ? '' : input).trim();
    if (!s) return null;
    var bang = s.match(/^!(\w+)\s+([\s\S]+)$/);
    if (bang && custom && Object.prototype.hasOwnProperty.call(custom, bang[1].toLowerCase())) {
      return { type: 'search', url: custom[bang[1].toLowerCase()].split('%s').join(encodeURIComponent(bang[2].trim())), query: s };
    }
    if (bang && Object.prototype.hasOwnProperty.call(BANGS, bang[1].toLowerCase())) {
      return { type: 'search', url: BANGS[bang[1].toLowerCase()] + encodeURIComponent(bang[2].trim()), query: s };
    }
    if (/^https?:\/\//i.test(s)) {
      var u = valid(s);
      return u ? { type: 'url', url: u } : search(s, engine);
    }
    if (/^about:blank$/i.test(s)) return { type: 'url', url: 'about:blank' };
    if (/^(mailto|tel):[^\s]+$/i.test(s)) return { type: 'external', url: s };
    // javascript:, data:, file: and friends are never executed from the address bar.
    if (/\s/.test(s)) return search(s, engine);
    var authority = s.split(/[\/?#]/)[0];
    if (authority.indexOf('@') >= 0) return search(s, engine);
    var m = authority.match(/^(\[[0-9a-fA-F:.]+\]|[^:]+)(?::(\d{1,5}))?$/);
    if (!m || (m[2] && +m[2] > 65535)) return search(s, engine);
    var host = m[1].toLowerCase().replace(/\.$/, '');
    var local = host === 'localhost' || IPV4.test(host) || host.charAt(0) === '[';
    if (!local) {
      var labels = host.split('.');
      var okLabels = labels.length > 1 && labels.every(function (l) {
        return /^[\p{L}\p{N}]([\p{L}\p{M}\p{N}_-]{0,61}[\p{L}\p{M}\p{N}])?$/u.test(l);
      });
      var tld = labels[labels.length - 1];
      if (!okLabels || !(TLDS.has(tld) || /^xn--/.test(tld))) return search(s, engine);
    }
    var url = valid((local ? 'http://' : 'https://') + s);
    return url ? { type: 'url', url: url, guessed: !local } : search(s, engine);
  }

  var TRACKING = /^(utm_\w+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|igshid|igsh|mc_cid|mc_eid|yclid|_hsenc|_hsmi|si)$/i;
  /** Removes tracking parameters before a link is copied or shared. */
  function cleanUrl(url) {
    try {
      var u = new URL(url);
      var drop = [];
      u.searchParams.forEach(function (_, k) {
        // "si" is a tracker on YouTube and Spotify but meaningful elsewhere.
        if (k.toLowerCase() === 'si' && !/(^|\.)(youtu\.be|youtube\.com|spotify\.com)$/.test(u.hostname)) return;
        if (TRACKING.test(k)) drop.push(k);
      });
      if (!drop.length) return url;
      drop.forEach(function (k) { u.searchParams.delete(k); });
      return u.href;
    } catch (e) { return url; }
  }

  function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }

  /** What the address bar shows when you are not typing. */
  function display(url) {
    try {
      var u = new URL(url);
      for (var k in ENGINES) {
        var e = new URL(ENGINES[k].url), param = e.search.slice(1, -1);
        if (hostOf(url) === hostOf(e.href) && u.pathname === e.pathname && u.searchParams.get(param)) return u.searchParams.get(param);
      }
      return hostOf(url) || url;
    } catch (e) { return url || ''; }
  }

  /** Small calculator for the suggestion list. Parses; never evals. */
  function calc(text) {
    var s = String(text).replace(/\s/g, '').replace(/×/g, '*').replace(/÷/g, '/');
    if (!/^[\d.+\-*/()%^]+$/.test(s) || !/\d[+\-*/%^]/.test(s.replace(/\)/g, ''))) return null;
    var i = 0;
    function peek() { return s[i]; }
    function expr() { var v = term(); while (peek() === '+' || peek() === '-') { v = s[i++] === '+' ? v + term() : v - term(); } return v; }
    function term() {
      var v = unary();
      while (peek() === '*' || peek() === '/' || peek() === '%') { var o = s[i++], r = unary(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; }
      return v;
    }
    function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return power(); }
    function power() { var v = atom(); if (peek() === '^') { i++; v = Math.pow(v, unary()); } return v; }
    function atom() {
      if (peek() === '(') { i++; var v = expr(); if (s[i++] !== ')') throw 0; return v; }
      var m = s.slice(i).match(/^(\d+(\.\d*)?|\.\d+)/);
      if (!m) throw 0;
      i += m[0].length;
      return +m[0];
    }
    try { var out = expr(); return i === s.length && isFinite(out) ? +out.toPrecision(12) : null; } catch (e) { return null; }
  }

  var BRANDS = ['google', 'youtube', 'paypal', 'amazon', 'paytm', 'phonepe', 'flipkart', 'instagram', 'facebook', 'whatsapp', 'apple', 'microsoft', 'netflix', 'sbi', 'hdfc', 'icici', 'roblox', 'discord', 'steam'];
  var BAIT = /(login|signin|verify|verification|secure|account|kyc|update|reward|free|gift|bonus|claim|support|wallet)/;
  /** The part of a host that someone actually registered, e.g. "google.co.in". */
  function registrable(host) {
    var l = host.split('.');
    var n = l.length > 2 && l[l.length - 1].length === 2 && /^(co|com|net|org|gov|ac|edu)$/.test(l[l.length - 2]) ? 3 : 2;
    return l.slice(-n).join('.');
  }
  function nearly(part, brand) { // the brand with one or two letters swapped out for look-alikes
    if (part.length < 3 || brand.length - part.length < 1 || brand.length - part.length > 2) return false;
    var j = 0;
    for (var i = 0; i < brand.length && j < part.length; i++) if (brand[i] === part[j]) j++;
    return j === part.length;
  }
  /** A few strong signs of phishing. Returns a sentence, or null. */
  function risk(url) {
    var u;
    try { u = new URL(url); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    if (u.username) return 'The address puts a name before “@” to hide where it really goes (' + u.hostname + ').';
    var host = u.hostname.toLowerCase(), real = registrable(host), own = real.split('.')[0];
    var labels = host.split('.');
    for (var i = 0; i < labels.length; i++) {
      var m = labels[i].match(/^xn--(.+)-[a-z0-9]+$/);
      if (m && BRANDS.some(function (b) { return nearly(m[1], b); })) return 'It uses look-alike letters to imitate a well-known name.';
    }
    var tokens = host.split(/[.-]/);
    for (var k = 0; k < BRANDS.length; k++) {
      var b = BRANDS[k];
      if (own === b || tokens.indexOf(b) < 0) continue;
      var sub = host.slice(0, host.length - real.length);
      if (BAIT.test(host) || new RegExp('(^|\\.)' + b + '\\.(com|co|in|org|net)[.-]').test(sub)) return 'It mentions “' + b + '” but really belongs to ' + real + '.';
    }
    return null;
  }
  /** Scores a page from what it contacted. */
  function xray(url, hosts, blocked, cookies) {
    var mine = registrable(hostOf(url)), seen = {}, requests = 0;
    Object.keys(hosts || {}).forEach(function (h) {
      requests += hosts[h];
      var d = registrable(h);
      if (d === mine) return;
      seen[d] = seen[d] || { domain: d, count: 0, blocked: false };
      seen[d].count += hosts[h];
    });
    Object.keys(blocked || {}).forEach(function (h) { var d = registrable(h); if (seen[d]) seen[d].blocked = true; });
    var outside = Object.keys(seen).map(function (k) { return seen[k]; }).sort(function (a, b) { return b.count - a.count; });
    var secure = /^https:/.test(url), trackers = Object.keys(blocked || {}).length;
    var score = 100 - Math.min(45, outside.length * 3) - Math.min(30, trackers * 5) - (secure ? 0 : 35) - Math.min(15, cookies || 0);
    var grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F';
    var summary = !secure ? 'Not encrypted: others on your network can read it.' : grade === 'A' ? 'Keeps mostly to itself.' : grade < 'D' ? 'Talks to several other companies or servers.' : 'Shares your visit with many other servers.';
    return { grade: grade, score: score, outside: outside, requests: requests, summary: summary };
  }

  function web(u) { return typeof u === 'string' && /^https?:\/\//i.test(u) && !!valid(u); }
  function validShortcut(name, url) { return /^[a-z0-9]{1,12}$/.test(name) && web(url) && url.indexOf('%s') >= 0; }
  function makeBackup(data, settings, tabs) {
    return JSON.stringify({ veyra: 1, bookmarks: data.bookmarks, notes: data.notes, shortcuts: data.shortcuts, limits: data.limits,
      settings: settings, tabs: tabs.filter(function (t) { return t.url; }).map(function (t) { return t.url; }) }, null, 1);
  }
  /** A backup file is untrusted input: only expected shapes and web addresses come through. */
  function readBackup(text, current) {
    var b; try { b = JSON.parse(text); } catch (e) { return null; }
    if (!b || b.veyra !== 1) return null;
    var out = { bookmarks: [], notes: {}, shortcuts: {}, limits: {}, settings: {}, tabs: [] };
    (Array.isArray(b.bookmarks) ? b.bookmarks : []).forEach(function (m) { if (m && web(m.url)) out.bookmarks.push({ url: m.url, title: String(m.title || '') }); });
    (Array.isArray(b.tabs) ? b.tabs : []).forEach(function (u) { if (web(u) && out.tabs.length < 50) out.tabs.push(u); });
    var own = function (o) { return o && typeof o === 'object' ? Object.keys(o).filter(function (k) { return k !== '__proto__'; }) : []; };
    own(b.notes).forEach(function (k) { if (typeof b.notes[k] === 'string') out.notes[k] = b.notes[k]; });
    own(b.shortcuts).forEach(function (k) { if (validShortcut(k, b.shortcuts[k])) out.shortcuts[k] = b.shortcuts[k]; });
    own(b.limits).forEach(function (k) { if (b.limits[k] > 0) out.limits[k] = +b.limits[k]; });
    own(b.settings).forEach(function (k) {
      var v = b.settings[k];
      if (!Object.prototype.hasOwnProperty.call(current, k)) return;
      if (k === 'engine' && !ENGINES[v]) return;
      if (typeof v !== typeof current[k] || Array.isArray(v) !== Array.isArray(current[k])) return;
      out.settings[k] = v;
    });
    return out;
  }

  var api = { validShortcut: validShortcut, makeBackup: makeBackup, readBackup: readBackup, risk: risk, xray: xray, registrable: registrable, ENGINES: ENGINES, BANGS: BANGS, resolve: resolve, cleanUrl: cleanUrl, hostOf: hostOf, display: display, calc: calc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(this);
