/* Reader view: keeps the article text and drops the clutter. Reload the page to leave it. */
(function () {
  var blocks = Array.prototype.slice.call(document.querySelectorAll('article,main,[role=main],section,div'));
  function score(n) { var s = 0; n.querySelectorAll(':scope > p').forEach(function (p) { s += p.textContent.trim().length; }); return s; }
  var best = null, top = 0;
  blocks.forEach(function (b) { var s = score(b); if (s > top) { top = s; best = b; } });
  var article = document.querySelector('article');
  if (article && article.textContent.trim().length > top) best = article;
  if (!best || best.textContent.trim().length < 400) { alert('No article found on this page.'); return; }
  var copy = best.cloneNode(true);
  copy.querySelectorAll('script,style,iframe,form,nav,aside,button,input,noscript,svg').forEach(function (n) { n.remove(); });
  copy.querySelectorAll('*').forEach(function (n) { n.removeAttribute('style'); n.removeAttribute('class'); n.removeAttribute('width'); n.removeAttribute('height'); });
  var h = document.createElement('h1'); h.textContent = document.title;
  var css = document.createElement('style');
  css.textContent = 'body{margin:0 auto;padding:24px 20px;max-width:680px;font:19px/1.65 Georgia,serif;background:#f7f3ea;color:#222}' +
    '@media(prefers-color-scheme:dark){body{background:#15161c;color:#ddd}a{color:#9fb4ff}}img,video{max-width:100%;height:auto}pre{overflow:auto}h1{line-height:1.25}';
  document.head.querySelectorAll('style,link[rel=stylesheet]').forEach(function (n) { n.remove(); });
  document.head.appendChild(css);
  var body = document.createElement('body'); body.appendChild(h); body.appendChild(copy);
  document.body.replaceWith(body);
  window.scrollTo(0, 0);
})();
