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
