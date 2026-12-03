import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractHostname,
  formatCookiesExport,
  isValidTargetUrl,
  normalizeTargetUrl,
  parseCookiesLocally,
} from './cookieEngine';
import { CookieItem } from '../types/cookie';

test('URL helpers handle empty, partial, http, and https inputs without throwing', () => {
  assert.equal(extractHostname(''), '');
  assert.equal(extractHostname('https://'), '');
  assert.equal(extractHostname('http://localhost:3000/test'), 'localhost');
  assert.equal(extractHostname('github.com/user'), 'github.com');
  assert.equal(normalizeTargetUrl('example.com'), 'https://example.com');
  assert.equal(normalizeTargetUrl('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(isValidTargetUrl('https://'), false);
  assert.equal(isValidTargetUrl('https://github.com'), true);
});

test('parseCookiesLocally parses standard document.cookie / Cookie header strings', () => {
  const cookies = parseCookiesLocally(
    'Cookie: session_id=abc==123; theme=dark; empty_val=',
    'https://app.example.com'
  );
  assert.equal(cookies.length, 3);
  assert.equal(cookies[0].name, 'session_id');
  assert.equal(cookies[0].value, 'abc==123');
  assert.equal(cookies[0].domain, 'app.example.com');
  assert.equal(cookies[1].name, 'theme');
  assert.equal(cookies[1].value, 'dark');
  assert.equal(cookies[2].name, 'empty_val');
  assert.equal(cookies[2].value, '');
});

test('parseCookiesLocally parses Set-Cookie headers without treating attributes as cookies', () => {
  const raw = [
    'Set-Cookie: sid=xyz789; Path=/app; Domain=.example.com; HttpOnly; Secure; SameSite=Strict',
    'Set-Cookie: prefs=compact; Path=/; SameSite=None',
  ].join('\n');

  const cookies = parseCookiesLocally(raw, 'https://example.com');
  assert.equal(cookies.length, 2);
  assert.equal(cookies[0].name, 'sid');
  assert.equal(cookies[0].value, 'xyz789');
  assert.equal(cookies[0].path, '/app');
  assert.equal(cookies[0].domain, '.example.com');
  assert.equal(cookies[0].httpOnly, true);
  assert.equal(cookies[0].secure, true);
  assert.equal(cookies[0].sameSite, 'Strict');

  assert.equal(cookies[1].name, 'prefs');
  assert.equal(cookies[1].sameSite, 'None');
  assert.equal(cookies[1].httpOnly, false);
});

test('parseCookiesLocally parses JSON arrays, JSON key-value objects, and DevTools TSV', () => {
  const fromJsonObj = parseCookiesLocally('{"token":"t123","mode":"pro"}', 'https://site.io');
  assert.equal(fromJsonObj.length, 2);
  assert.equal(fromJsonObj[0].name, 'token');
  assert.equal(fromJsonObj[0].value, 't123');

  const fromTsv = parseCookiesLocally(
    'auth_id\t9988\t.site.io\t/\t2027-01-01\t12\t✓\t✓\tLax',
    'https://site.io'
  );
  assert.equal(fromTsv.length, 1);
  assert.equal(fromTsv[0].name, 'auth_id');
  assert.equal(fromTsv[0].httpOnly, true);
  assert.equal(fromTsv[0].secure, true);
});

test('formatCookiesExport formats header, prefixed, json (name, value, url), curl, and netscape', () => {
  const sample: CookieItem[] = [
    {
      id: '1',
      name: 'nom1',
      value: 'valeur1',
      domain: '.example.com',
      path: '/',
      expires: '1800000000',
      secure: true,
      httpOnly: true,
      sameSite: 'Lax',
      enabled: true,
    },
    {
      id: '2',
      name: 'nom2',
      value: 'valeur2',
      domain: 'example.com',
      path: '/',
      expires: 'Session',
      secure: false,
      httpOnly: false,
      sameSite: 'Strict',
      enabled: true,
    },
    {
      id: '3',
      name: 'disabled_cookie',
      value: 'skip',
      domain: 'example.com',
      path: '/',
      expires: 'Session',
      secure: false,
      httpOnly: false,
      sameSite: 'Lax',
      enabled: false,
    },
  ];

  assert.equal(
    formatCookiesExport(sample, 'header', 'https://example.com'),
    'nom1=valeur1; nom2=valeur2'
  );
  assert.equal(
    formatCookiesExport(sample, 'prefixed', 'https://example.com'),
    'Cookie: nom1=valeur1; nom2=valeur2'
  );

  const jsonParsed = JSON.parse(formatCookiesExport(sample, 'json', 'https://example.com'));
  assert.equal(jsonParsed.length, 2);
  assert.equal(jsonParsed[0].name, 'nom1');
  assert.equal(jsonParsed[0].value, 'valeur1');
  assert.equal(jsonParsed[0].url, 'https://example.com');

  const netscape = formatCookiesExport(sample, 'netscape', 'https://example.com');
  assert.ok(netscape.includes('.example.com\tTRUE\t/\tTRUE\t1800000000\tnom1\tvaleur1'));
  assert.ok(netscape.includes('example.com\tFALSE\t/\tFALSE\t0\tnom2\tvaleur2'));
});
