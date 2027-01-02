/* Runs inside a web page, only when you use Zap or What changed. It has no access to Veyra's data. */
(function (op, arg) {
  var w = window;
  function selector(n) {
    var parts = [];
    while (n && n.nodeType === 1 && n !== document.body && n !== document.documentElement && parts.length < 8) {
      if (/^[A-Za-z][\w-]*$/.test(n.id)) { parts.unshift('#' + n.id); return parts.join('>'); }
      var tag = n.tagName.toLowerCase(), i = 1, s = n;
      while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++;
      parts.unshift(tag + ':nth-of-type(' + i + ')'); n = n.parentElement;
    }
    if (n === document.body) parts.unshift('body');
    return parts.join('>');
  }
  function stop() { if (w.__vzTap) { document.removeEventListener('click', w.__vzTap, true); w.__vzTap = null; } }
  if (op === 'zapStart') {
    stop(); w.__vz = [];
    w.__vzTap = function (e) {
      e.preventDefault(); e.stopImmediatePropagation();
      var n = e.target;
      if (!n || n === document.body || n === document.documentElement) return;
      w.__vz.push({ s: selector(n), n: n, d: n.style.getPropertyValue('display'), p: n.style.getPropertyPriority('display') });
      n.style.setProperty('display', 'none', 'important');
    };
    document.addEventListener('click', w.__vzTap, true);
    return true;
  }
  if (op === 'zapStop') { stop(); return (w.__vz || []).map(function (z) { return z.s; }); }
  if (op === 'zapUndo') { (w.__vz || []).forEach(function (z) { z.n.style.setProperty('display', z.d, z.p); }); w.__vz = []; return true; }
  if (op === 'zapApply') {
    var style = document.getElementById('veyra-zap') || document.createElement('style');
    style.id = 'veyra-zap';
    style.textContent = arg.filter(function (s) { return !/[{}<@]/.test(s); }).map(function (s) { return s + '{display:none!important}'; }).join('');
    document.documentElement.appendChild(style);
    return true;
  }
  /* ----- Inspect ----- */
  function unbox() { var b = document.getElementById('veyra-box'); if (b) b.remove(); }
  function box(n) {
    unbox(); if (!n.getBoundingClientRect) return;
    var r = n.getBoundingClientRect(), b = document.createElement('div');
    b.id = 'veyra-box';
    b.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #00f0d0;background:rgba(0,240,208,.18);left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    document.documentElement.appendChild(b);
  }
  function label(n) { return n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : ''); }
  function describe(n) {
    unbox(); w.__vi = n;
    var path = [], p = n, c = getComputedStyle(n), css = {};
    while (p && p.nodeType === 1 && path.length < 6) { path.unshift(label(p)); p = p.parentElement; }
    ['display', 'position', 'width', 'height', 'margin', 'padding', 'color', 'background-color', 'font-size', 'font-family', 'font-weight', 'border', 'z-index'].forEach(function (k) { css[k] = c.getPropertyValue(k); });
    var html = n.outerHTML, result = { path: path, html: html.slice(0, 60000), cut: html.length > 60000, style: n.getAttribute('style') || '', css: css };
    box(n);
    return result;
  }
  if (op === 'inspect') {
    var x = arg ? arg.x * window.innerWidth : 0, y = arg ? arg.y * window.innerHeight : 0;
    return describe((arg && document.elementFromPoint(x, y)) || document.body || document.documentElement);
  }
  if (op === 'move') {
    var n = w.__vi; if (!n || !n.isConnected) return describe(document.body);
    var to = { parent: n.parentElement, child: n.firstElementChild, prev: n.previousElementSibling, next: n.nextElementSibling }[arg];
    return describe(to && to.id !== 'veyra-box' ? to : n);
  }
  if (op === 'setHtml') {
    var el = w.__vi; unbox();
    if (!el || !el.isConnected || !el.parentElement || el === document.body || el === document.head) {
      if (el === document.body) { var d = new DOMParser().parseFromString(arg, 'text/html'); el.innerHTML = d.body.innerHTML; return describe(el); }
      return null;
    }
    var before = el.previousSibling, parent = el.parentNode;
    el.outerHTML = arg;
    var made = before ? before.nextSibling : parent.firstChild;
    while (made && made.nodeType !== 1) made = made.nextSibling;
    return describe(made || parent);
  }
  if (op === 'setStyle') { if (!w.__vi) return null; w.__vi.setAttribute('style', arg); return describe(w.__vi); }
  if (op === 'remove') { var g = w.__vi; if (!g || g === document.body || g === document.documentElement) return null; var up = g.parentElement; g.remove(); return describe(up); }
  if (op === 'addCss') {
    var sheet = document.getElementById('veyra-css') || document.createElement('style');
    sheet.id = 'veyra-css'; sheet.textContent = arg; document.documentElement.appendChild(sheet); return true;
  }
  if (op === 'source') {
    unbox();
    var all = document.documentElement.outerHTML;
    return { html: all.slice(0, 250000), cut: all.length > 250000 };
  }
  if (op === 'setSource') {
    var doc = new DOMParser().parseFromString(arg, 'text/html');
    document.head.innerHTML = doc.head.innerHTML; document.body.innerHTML = doc.body.innerHTML; return true;
  }
  if (op === 'inspectEnd') { unbox(); w.__vi = null; return true; }

  /* ----- reading and translating ----- */
  if (op === 'article') {
    var root = document.querySelector('article') || document.querySelector('main') || document.body, blocks = [], size = 0;
    root.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre').forEach(function (e) {
      if (size > 60000 || e.closest('nav,aside,footer,form') || e.parentElement.closest('li,blockquote,p')) return;
      var t = e.textContent.replace(/\s+/g, ' ').trim();
      if (!t) return;
      size += t.length; blocks.push({ h: /^H/.test(e.tagName), x: t });
    });
    return { title: document.title, blocks: blocks };
  }
  if (op === 'texts') {
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), nodes = [], out = [], total = 0, t;
    while ((t = walk.nextNode()) && nodes.length < 400 && total < 12000) {
      var v = t.nodeValue.replace(/\s+/g, ' ').trim();
      if (v.length < 2 || !t.parentElement || t.parentElement.closest('script,style,noscript,textarea,code,pre')) continue;
      nodes.push(t); out.push(v); total += v.length;
    }
    w.__vt = nodes; return out;
  }
  if (op === 'setTexts') { (w.__vt || []).forEach(function (node, i) { if (arg[i]) node.nodeValue = ' ' + arg[i] + ' '; }); return (w.__vt || []).length; }

  if (op === 'changes') {
    var old = null, hashes = [], added = 0, first = null;
    if (arg) { old = {}; arg.forEach(function (h) { old[h] = 1; }); }
    Array.prototype.slice.call(document.querySelectorAll('h1,h2,h3,h4,p,li,td,th,dd,dt,blockquote,pre,figcaption'), 0, 1500).forEach(function (n) {
      var text = n.textContent.replace(/\s+/g, ' ').trim();
      if (text.length < 8) return;
      var h = 5381;
      for (var i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
      hashes.push(h.toString(36));
      if (old && !old[h.toString(36)]) {
        added++; first = first || n;
        n.style.setProperty('background', 'rgba(255,214,10,.45)', 'important');
        n.style.setProperty('outline', '2px solid #ffb300', 'important');
      }
    });
    if (first) first.scrollIntoView({ block: 'center' });
    return { hashes: hashes, added: added };
  }
})
