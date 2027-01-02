const test = require('node:test');
const assert = require('node:assert');
const C = require('../app/assets/ui/core.js');

test('addresses without https:// open directly', () => {
  const cases = {
    'google.com': 'https://google.com/', 'www.youtube.com/watch?v=abc': 'https://www.youtube.com/watch?v=abc',
    'github.com/user/repo': 'https://github.com/user/repo', 'youtu.be/x1': 'https://youtu.be/x1',
    'flipkart.com': 'https://flipkart.com/', 'irctc.co.in': 'https://irctc.co.in/', 'WIKIPEDIA.ORG': 'https://wikipedia.org/',
    'webpilot.textit.workers.dev': 'https://webpilot.textit.workers.dev/', 'example.com.': 'https://example.com./',
    'localhost:3000': 'http://localhost:3000/', '192.168.1.1/admin': 'http://192.168.1.1/admin', '[::1]:8080': 'http://[::1]:8080/',
    'https://a.b/c d': 'https://a.b/c%20d', 'HTTP://Example.com': 'http://example.com/', 'münchen.de': 'https://xn--mnchen-3ya.de/',
    '  google.com  ': 'https://google.com/'
  };
  for (const [input, url] of Object.entries(cases)) {
    const r = C.resolve(input);
    assert.strictEqual(r.type, 'url', input);
    assert.strictEqual(r.url, url, input);
  }
});

test('everything else is a search', () => {
  for (const input of ['cats', 'how to tie a tie', 'what is node.js', 'node.js', 'notes.txt', 'index.html', '3.14', '1.2.3',
    'hello world.com', 'user@example.com', '999.999.999.999', 'foo..com', '-bad.com', 'example.com:99999', 'define:serendipity',
    'javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'C++', 'a&b=c #1']) {
    const r = C.resolve(input);
    assert.strictEqual(r.type, 'search', input);
    assert.ok(r.url.startsWith('https://www.google.com/search?q='), input);
    assert.strictEqual(decodeURIComponent(r.url.split('q=')[1]), input.trim(), input);
  }
});

test('engines, shortcuts, special schemes and empty input', () => {
  assert.ok(C.resolve('cats', 'duckduckgo').url.startsWith('https://duckduckgo.com/?q=cats'));
  assert.ok(C.resolve('cats', 'nonsense').url.startsWith('https://www.google.com/'));
  assert.strictEqual(C.resolve('!yt lo fi').url, 'https://m.youtube.com/results?search_query=lo%20fi');
  assert.strictEqual(C.resolve('!constructor x').url, 'https://www.google.com/search?q=!constructor%20x');
  assert.strictEqual(C.resolve('mailto:a@b.com').type, 'external');
  for (const key of Object.keys(C.ENGINES)) assert.strictEqual(C.display(C.resolve('red fox', key).url), 'red fox', key);
  assert.strictEqual(C.resolve('   '), null);
});

test('clean links keep what matters', () => {
  assert.strictEqual(C.cleanUrl('https://x.com/a?id=1&utm_source=n&fbclid=z#top'), 'https://x.com/a?id=1#top');
  assert.strictEqual(C.cleanUrl('https://youtu.be/abc?si=track&t=5'), 'https://youtu.be/abc?t=5');
  assert.strictEqual(C.cleanUrl('https://shop.in/p?si=42'), 'https://shop.in/p?si=42');
  assert.strictEqual(C.cleanUrl('https://a.com/?q=a%20b'), 'https://a.com/?q=a%20b');
});

test('address bar text and calculator', () => {
  assert.strictEqual(C.display('https://www.google.com/search?q=red+pandas'), 'red pandas');
  assert.strictEqual(C.display('https://www.github.com/x'), 'github.com');
  assert.strictEqual(C.calc('2+3*4'), 14);
  assert.strictEqual(C.calc('(10-4)/3'), 2);
  assert.strictEqual(C.calc('2^10'), 1024);
  assert.strictEqual(C.calc('0.1+0.2'), 0.3);
  for (const bad of ['42', 'abc', '1/0', '2+', '(1+2', '-5']) assert.strictEqual(C.calc(bad), null, bad);
});

test('fake-site warnings stay quiet on real sites', () => {
  for (const u of ['https://google.com/', 'https://accounts.google.co.in/login', 'https://www.google-analytics.com/', 'https://apple.stackexchange.com/',
    'https://s3.amazonaws.com/x', 'https://login.microsoftonline.com/', 'https://münchen.de/', 'https://en.wikipedia.org/wiki/PayPal', 'http://192.168.1.1/login']) {
    assert.strictEqual(C.risk(u), null, u);
  }
  for (const u of ['https://paypal-verify.com/', 'https://google.com.account-check.ru/', 'https://secure-sbi-kyc.xyz/', 'https://google.com@evil.example/', 'https://pаypal.com/']) {
    assert.ok(C.risk(u), u);
  }
});

test('privacy x-ray', () => {
  const clean = C.xray('https://a.com/', { 'a.com': 3, 'cdn.a.com': 2 }, {}, 0);
  assert.deepStrictEqual([clean.grade, clean.outside.length, clean.requests], ['A', 0, 5]);
  const hosts = {};
  for (let i = 0; i < 20; i++) hosts[`t${i}.net`] = 1;
  const busy = C.xray('http://news.co.in/', hosts, { 't1.net': 2, 't2.net': 1 }, 30);
  assert.strictEqual(busy.grade, 'F');
  assert.ok(busy.outside.find(o => o.domain === 't1.net').blocked);
});
