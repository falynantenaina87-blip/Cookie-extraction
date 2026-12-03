export interface StoredCookie {
  id: string;
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  expires: string;
  expiresAtMs: number | null;
  secure: boolean;
  httpOnly: boolean;
  sameSite: 'Strict' | 'Lax' | 'None' | '';
  sourceUrl: string;
  updatedAt: number;
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^169\.254\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
  /\.local$/i,
  /\.internal$/i,
];

export function validateBrowseUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Veuillez saisir une URL valide.');
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error('URL invalide. Exemple : https://example.com');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) {
    throw new Error("L'accès aux adresses locales ou privées est bloqué par sécurité.");
  }

  return parsed;
}

function normalizeSameSite(raw: string): 'Strict' | 'Lax' | 'None' | '' {
  const lower = raw.trim().toLowerCase();
  if (lower === 'strict') return 'Strict';
  if (lower === 'lax') return 'Lax';
  if (lower === 'none') return 'None';
  return '';
}

function domainMatches(cookieDomain: string, hostOnly: boolean, requestHostname: string): boolean {
  const reqHost = requestHostname.toLowerCase();
  const cDomain = cookieDomain.toLowerCase().replace(/^\./, '');
  if (!cDomain) return false;
  if (hostOnly) return reqHost === cDomain;
  return reqHost === cDomain || reqHost.endsWith(`.${cDomain}`);
}

export function parseSetCookieHeader(headerLine: string, requestUrl: URL): StoredCookie | null {
  const parts = headerLine.split(';').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const first = parts[0];
  const eqIdx = first.indexOf('=');
  if (eqIdx <= 0) return null;

  const name = first.slice(0, eqIdx).trim();
  const value = first.slice(eqIdx + 1).trim();
  if (!name) return null;

  let domain = requestUrl.hostname.toLowerCase();
  let hostOnly = true;
  let path = '/';
  let expires = 'Session';
  let expiresAtMs: number | null = null;
  let secure = false;
  let httpOnly = false;
  let sameSite: 'Strict' | 'Lax' | 'None' | '' = 'Lax';

  for (let i = 1; i < parts.length; i++) {
    const seg = parts[i];
    const sep = seg.indexOf('=');
    const attrKey = (sep > -1 ? seg.slice(0, sep) : seg).trim().toLowerCase();
    const attrVal = sep > -1 ? seg.slice(sep + 1).trim() : '';

    if (attrKey === 'domain' && attrVal) {
      const cleanDomain = attrVal.toLowerCase().replace(/^\./, '');
      // RFC 6265: ignore Domain attribute if it does not domain-match the request host
      if (domainMatches(cleanDomain, false, requestUrl.hostname)) {
        domain = `.${cleanDomain}`;
        hostOnly = false;
      } else {
        return null;
      }
    } else if (attrKey === 'path' && attrVal) {
      path = attrVal.startsWith('/') ? attrVal : '/';
    } else if (attrKey === 'max-age' && attrVal) {
      const secs = Number(attrVal);
      if (!Number.isNaN(secs)) {
        if (secs <= 0) {
          expiresAtMs = 0;
          expires = 'Expired';
        } else {
          expiresAtMs = Date.now() + secs * 1000;
          expires = new Date(expiresAtMs).toISOString().split('T')[0];
        }
      }
    } else if (attrKey === 'expires' && attrVal && expiresAtMs === null) {
      const parsedMs = Date.parse(attrVal);
      if (!Number.isNaN(parsedMs)) {
        expiresAtMs = parsedMs;
        expires = new Date(parsedMs).toISOString().split('T')[0];
      }
    } else if (attrKey === 'secure') {
      secure = true;
    } else if (attrKey === 'httponly') {
      httpOnly = true;
    } else if (attrKey === 'samesite') {
      sameSite = normalizeSameSite(attrVal);
    }
  }

  return {
    id: `${domain}|${path}|${name}`,
    name,
    value,
    domain,
    hostOnly,
    path,
    expires,
    expiresAtMs,
    secure,
    httpOnly,
    sameSite,
    sourceUrl: requestUrl.origin,
    updatedAt: Date.now(),
  };
}

export class SessionCookieJar {
  private sessions = new Map<string, Map<string, StoredCookie>>();

  getOrCreateSession(sid: string): Map<string, StoredCookie> {
    const cleanSid = sid.trim() || 'default';
    let jar = this.sessions.get(cleanSid);
    if (!jar) {
      jar = new Map<string, StoredCookie>();
      this.sessions.set(cleanSid, jar);
    }
    return jar;
  }

  setCookie(sid: string, cookie: StoredCookie): void {
    const jar = this.getOrCreateSession(sid);
    if (cookie.expiresAtMs !== null && cookie.expiresAtMs <= Date.now()) {
      jar.delete(cookie.id);
      return;
    }
    jar.set(cookie.id, cookie);
  }

  captureFromHeaders(sid: string, setCookieHeaders: string[], requestUrl: URL): number {
    let count = 0;
    for (const line of setCookieHeaders) {
      const parsed = parseSetCookieHeader(line, requestUrl);
      if (parsed) {
        this.setCookie(sid, parsed);
        count++;
      }
    }
    return count;
  }

  getMatchingCookies(sid: string, targetUrl: URL): StoredCookie[] {
    const jar = this.getOrCreateSession(sid);
    const now = Date.now();
    const matched: StoredCookie[] = [];

    for (const [id, cookie] of jar.entries()) {
      if (cookie.expiresAtMs !== null && cookie.expiresAtMs <= now) {
        jar.delete(id);
        continue;
      }
      if (cookie.secure && targetUrl.protocol !== 'https:') continue;
      if (!domainMatches(cookie.domain, cookie.hostOnly, targetUrl.hostname)) continue;
      if (!targetUrl.pathname.startsWith(cookie.path)) continue;
      matched.push(cookie);
    }

    return matched;
  }

  getAllCookies(sid: string): StoredCookie[] {
    const jar = this.getOrCreateSession(sid);
    const now = Date.now();
    const list: StoredCookie[] = [];
    for (const [id, cookie] of jar.entries()) {
      if (cookie.expiresAtMs !== null && cookie.expiresAtMs <= now) {
        jar.delete(id);
        continue;
      }
      list.push(cookie);
    }
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  deleteCookie(sid: string, id: string): void {
    const jar = this.getOrCreateSession(sid);
    jar.delete(id);
  }

  clearSession(sid: string): void {
    this.sessions.delete(sid.trim() || 'default');
  }
}

export function formatOutgoingCookieHeader(cookies: StoredCookie[]): string {
  return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
}

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function rewriteHtmlForEmbeddedBrowser(
  html: string,
  finalUrl: string,
  sid: string,
  initialClientCookies: StoredCookie[]
): string {
  // Remove frame-blocking meta CSP / X-Frame-Options if present in HTML
  let sanitized = html
    .replace(/<meta[^>]+http-equiv=["']?(Content-Security-Policy|X-Frame-Options)["']?[^>]*>/gi, '')
    .replace(/\sintegrity=["'][^"']*["']/gi, '');

  const safeUrlJson = JSON.stringify(finalUrl).replace(/</g, '\\u003c');
  const safeSidJson = JSON.stringify(sid).replace(/</g, '\\u003c');
  const safeClientCookiesJson = JSON.stringify(
    initialClientCookies.filter((c) => !c.httpOnly).map((c) => `${c.name}=${c.value}`)
  ).replace(/</g, '\\u003c');

  const injection = `<base href="${escapeHtmlAttr(finalUrl)}">
<script data-cookieflow-bridge="1">
(function() {
  var CURRENT_URL = ${safeUrlJson};
  var SID = ${safeSidJson};
  var PROXY_BASE = window.location.origin + '/api/browse';
  var SYNC_URL = window.location.origin + '/api/session/sync-cookie';
  var clientPairs = ${safeClientCookiesJson};

  function toProxyUrl(target) {
    try {
      var abs = new URL(target, CURRENT_URL).href;
      if (!/^https?:\\/\\//i.test(abs)) return target;
      return PROXY_BASE + '?sid=' + encodeURIComponent(SID) + '&url=' + encodeURIComponent(abs);
    } catch (e) {
      return target;
    }
  }

  function notifyParent(type, extra) {
    try {
      if (window.parent && window.parent !== window) {
        var payload = { type: type, url: CURRENT_URL, title: document.title || '' };
        if (extra) {
          for (var k in extra) payload[k] = extra[k];
        }
        window.parent.postMessage(payload, '*');
      }
    } catch (e) {}
  }

  try {
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: function() {
        return clientPairs.join('; ');
      },
      set: function(rawCookie) {
        if (typeof rawCookie !== 'string') return;
        var first = rawCookie.split(';')[0] || '';
        var eq = first.indexOf('=');
        if (eq > 0) {
          var name = first.slice(0, eq).trim();
          var val = first.slice(eq + 1).trim();
          var replaced = false;
          for (var i = 0; i < clientPairs.length; i++) {
            if (clientPairs[i].indexOf(name + '=') === 0) {
              clientPairs[i] = name + '=' + val;
              replaced = true;
              break;
            }
          }
          if (!replaced) clientPairs.push(name + '=' + val);
        }
        try {
          fetch(SYNC_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sid: SID, url: CURRENT_URL, rawCookie: rawCookie })
          }).then(function() {
            notifyParent('cookieflow:cookies-updated');
          }).catch(function() {});
        } catch (e) {}
      }
    });
  } catch (e) {}

  document.addEventListener('click', function(ev) {
    var el = ev.target;
    while (el && el.tagName !== 'A') el = el.parentElement;
    if (!el) return;
    var href = el.getAttribute('href');
    if (!href || href.startsWith('#') || /^javascript:/i.test(href) || /^mailto:/i.test(href)) return;
    ev.preventDefault();
    window.location.href = toProxyUrl(href);
  }, true);

  document.addEventListener('submit', function(ev) {
    var form = ev.target;
    if (!form || form.tagName !== 'FORM') return;
    var action = form.getAttribute('action') || CURRENT_URL;
    var method = (form.getAttribute('method') || 'GET').toUpperCase();
    try {
      var targetAbs = new URL(action, CURRENT_URL);
      if (method === 'GET') {
        ev.preventDefault();
        var fd = new FormData(form);
        fd.forEach(function(v, k) {
          if (typeof v === 'string') targetAbs.searchParams.set(k, v);
        });
        window.location.href = toProxyUrl(targetAbs.href);
      } else {
        form.setAttribute('action', toProxyUrl(targetAbs.href));
      }
    } catch (e) {}
  }, true);

  var origOpen = window.open;
  window.open = function(url) {
    if (url && typeof url === 'string') {
      window.location.href = toProxyUrl(url);
      return window;
    }
    return origOpen ? origOpen.apply(window, arguments) : null;
  };

  if (window.fetch) {
    var origFetch = window.fetch;
    window.fetch = function(input, init) {
      try {
        if (typeof input === 'string' && !input.startsWith(PROXY_BASE) && !input.startsWith(SYNC_URL)) {
          input = toProxyUrl(input);
        }
      } catch (e) {}
      return origFetch.call(window, input, init).then(function(res) {
        notifyParent('cookieflow:cookies-updated');
        return res;
      });
    };
  }

  window.addEventListener('DOMContentLoaded', function() {
    notifyParent('cookieflow:navigated');
  });
  window.addEventListener('load', function() {
    notifyParent('cookieflow:navigated');
  });
  notifyParent('cookieflow:navigated');
})();
</script>`;

  if (/<head[^>]*>/i.test(sanitized)) {
    return sanitized.replace(/<head[^>]*>/i, (match) => `${match}\n${injection}`);
  }
  if (/<html[^>]*>/i.test(sanitized)) {
    return sanitized.replace(/<html[^>]*>/i, (match) => `${match}\n<head>${injection}</head>`);
  }
  return `${injection}\n${sanitized}`;
}
