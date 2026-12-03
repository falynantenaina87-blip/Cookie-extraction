import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SessionCookieJar,
  formatOutgoingCookieHeader,
  parseSetCookieHeader,
  rewriteHtmlForEmbeddedBrowser,
  validateBrowseUrl,
} from './browserProxy.ts';

test('validateBrowseUrl accepts public http/https URLs and blocks private/local addresses', () => {
  const valid = validateBrowseUrl('example.com/login');
  assert.equal(valid.href, 'https://example.com/login');

  assert.throws(() => validateBrowseUrl('http://127.0.0.1:3000'));
  assert.throws(() => validateBrowseUrl('http://localhost/admin'));
  assert.throws(() => validateBrowseUrl('http://169.254.169.254/latest/meta-data'));
  assert.throws(() => validateBrowseUrl('http://192.168.1.1'));
  assert.throws(() => validateBrowseUrl('javascript:alert(1)'));
});

test('parseSetCookieHeader parses HttpOnly, Secure, SameSite, Domain, Path, and Max-Age', () => {
  const reqUrl = new URL('https://app.example.com/auth/callback');
  const parsed = parseSetCookieHeader(
    'session_id=tok123==; Domain=.example.com; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600',
    reqUrl
  );

  assert.ok(parsed);
  assert.equal(parsed.name, 'session_id');
  assert.equal(parsed.value, 'tok123==');
  assert.equal(parsed.domain, '.example.com');
  assert.equal(parsed.hostOnly, false);
  assert.equal(parsed.httpOnly, true);
  assert.equal(parsed.secure, true);
  assert.equal(parsed.sameSite, 'Lax');
  assert.ok(parsed.expiresAtMs && parsed.expiresAtMs > Date.now());

  // Rejects mismatched foreign domain cookie
  const foreign = parseSetCookieHeader('evil=1; Domain=other-site.com', reqUrl);
  assert.equal(foreign, null);
});

test('SessionCookieJar stores, matches, formats, and deletes cookies cleanly', () => {
  const jar = new SessionCookieJar();
  const reqUrl = new URL('https://sub.example.com/dashboard');

  const count = jar.captureFromHeaders(
    's1',
    [
      'sid=abc; Domain=.example.com; Path=/; HttpOnly; Secure',
      'local_pref=dark; Path=/dashboard',
      'http_only_other=x; Path=/other',
    ],
    reqUrl
  );
  assert.equal(count, 3);

  const matchedHttps = jar.getMatchingCookies('s1', new URL('https://sub.example.com/dashboard/settings'));
  assert.equal(matchedHttps.length, 2);
  assert.equal(formatOutgoingCookieHeader(matchedHttps), 'sid=abc; local_pref=dark');

  // Secure cookie excluded on plain HTTP
  const matchedHttp = jar.getMatchingCookies('s1', new URL('http://sub.example.com/dashboard'));
  assert.equal(matchedHttp.length, 1);
  assert.equal(matchedHttp[0].name, 'local_pref');

  jar.clearSession('s1');
  assert.equal(jar.getAllCookies('s1').length, 0);
});

test('rewriteHtmlForEmbeddedBrowser injects base tag, bridge script, and strips frame blockers', () => {
  const html =
    '<html><head><meta http-equiv="X-Frame-Options" content="DENY"><title>Test</title></head><body><a href="/next">Next</a></body></html>';
  const out = rewriteHtmlForEmbeddedBrowser(html, 'https://example.com/start', 'sess-1', []);
  assert.ok(out.includes('<base href="https://example.com/start">'));
  assert.ok(out.includes('data-cookieflow-bridge="1"'));
  assert.equal(out.includes('X-Frame-Options'), false);
});
