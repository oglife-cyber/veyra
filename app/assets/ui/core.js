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
  function resolve(input, engine) {
    var s = String(input == null ? '' : input).trim();
    if (!s) return null;
    var bang = s.match(/^!(\w+)\s+([\s\S]+)$/);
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

  var api = { ENGINES: ENGINES, BANGS: BANGS, resolve: resolve, cleanUrl: cleanUrl, hostOf: hostOf, display: display, calc: calc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(this);
