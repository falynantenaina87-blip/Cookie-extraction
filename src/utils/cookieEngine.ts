import { CookieItem, ExportFormat, SameSitePolicy } from '../types/cookie';

const SET_COOKIE_ATTRIBUTES = new Set([
  'path',
  'domain',
  'expires',
  'max-age',
  'samesite',
  'secure',
  'httponly',
  'partitioned',
  'priority',
]);

export function createCookieId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Safely extracts hostname from any partial or full URL string without throwing.
 */
export function extractHostname(inputUrl: string): string {
  const trimmed = inputUrl.trim();
  if (!trimmed) return '';
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    return parsed.hostname || '';
  } catch {
    const cleaned = trimmed.replace(/^https?:\/\//i, '').split('/')[0]?.split(':')[0] || '';
    return cleaned.replace(/[^a-zA-Z0-9.-]/g, '');
  }
}

/**
 * Normalizes a user-entered target URL into a valid http(s) URL string when possible.
 */
export function normalizeTargetUrl(inputUrl: string): string {
  const trimmed = inputUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function isValidTargetUrl(inputUrl: string): boolean {
  const trimmed = inputUrl.trim();
  if (!trimmed) return false;
  try {
    const normalized = normalizeTargetUrl(trimmed);
    const parsed = new URL(normalized);
    return Boolean(parsed.hostname && parsed.hostname.includes('.')) || parsed.hostname === 'localhost';
  } catch {
    return false;
  }
}

function normalizeSameSite(raw: unknown): SameSitePolicy {
  if (typeof raw !== 'string') return 'Lax';
  const lower = raw.trim().toLowerCase();
  if (lower === 'strict') return 'Strict';
  if (lower === 'lax') return 'Lax';
  if (lower === 'none' || lower === 'no_restriction') return 'None';
  return '';
}

function makeCookie(
  partial: Partial<CookieItem> & { name: string; value: string },
  defaultDomain: string
): CookieItem {
  return {
    id: partial.id || createCookieId(),
    name: partial.name.trim(),
    value: partial.value,
    domain: (partial.domain ?? defaultDomain).trim() || defaultDomain,
    path: (partial.path || '/').trim() || '/',
    expires: partial.expires ? String(partial.expires).trim() : 'Session',
    secure: Boolean(partial.secure),
    httpOnly: Boolean(partial.httpOnly),
    sameSite: partial.sameSite !== undefined ? normalizeSameSite(partial.sameSite) : 'Lax',
    enabled: partial.enabled ?? true,
  };
}

function parseSetCookieLine(line: string, defaultDomain: string): CookieItem | null {
  const stripped = line.replace(/^set-cookie:\s*/i, '').trim();
  if (!stripped) return null;

  const segments = stripped.split(';').map((s) => s.trim()).filter(Boolean);
  if (segments.length === 0) return null;

  const first = segments[0];
  const eqIdx = first.indexOf('=');
  if (eqIdx <= 0) return null;

  const name = first.slice(0, eqIdx).trim();
  const value = first.slice(eqIdx + 1).trim();
  if (!name) return null;

  let domain = defaultDomain;
  let path = '/';
  let expires = 'Session';
  let secure = false;
  let httpOnly = false;
  let sameSite: SameSitePolicy = 'Lax';

  for (let i = 1; i < segments.length; i++) {
    const attr = segments[i];
    const attrEq = attr.indexOf('=');
    const attrKey = (attrEq > -1 ? attr.slice(0, attrEq) : attr).trim().toLowerCase();
    const attrVal = attrEq > -1 ? attr.slice(attrEq + 1).trim() : '';

    if (attrKey === 'domain' && attrVal) domain = attrVal;
    else if (attrKey === 'path' && attrVal) path = attrVal;
    else if (attrKey === 'expires' && attrVal) expires = attrVal;
    else if (attrKey === 'max-age' && attrVal) {
      const seconds = Number(attrVal);
      if (!Number.isNaN(seconds) && seconds > 0) {
        expires = new Date(Date.now() + seconds * 1000).toISOString().split('T')[0];
      }
    } else if (attrKey === 'secure') secure = true;
    else if (attrKey === 'httponly') httpOnly = true;
    else if (attrKey === 'samesite') sameSite = normalizeSameSite(attrVal);
  }

  return makeCookie(
    { name, value, domain, path, expires, secure, httpOnly, sameSite },
    defaultDomain
  );
}

/**
 * Deterministic multi-format parser supporting:
 * - JSON array of cookie objects (e.g. Cookie-Editor / Puppeteer / Chrome export)
 * - JSON key-value dictionary
 * - Netscape cookies.txt
 * - Chrome DevTools Application > Cookies TSV copy-paste
 * - HTTP Set-Cookie headers (single or multi-line, preserving attributes)
 * - Standard Cookie header / document.cookie string
 */
export function parseCookiesLocally(rawText: string, targetUrl: string): CookieItem[] {
  const input = rawText.trim();
  if (!input) return [];

  const defaultDomain = extractHostname(targetUrl) || 'example.com';

  // 1. Try JSON (array or key-value object)
  if (input.startsWith('[') || input.startsWith('{')) {
    try {
      const json = JSON.parse(input);
      if (Array.isArray(json)) {
        return json
          .filter((item) => item && typeof item === 'object' && (item.name || item.key))
          .map((item) =>
            makeCookie(
              {
                name: String(item.name || item.key),
                value: item.value !== undefined ? String(item.value) : '',
                domain: item.domain ? String(item.domain) : defaultDomain,
                path: item.path ? String(item.path) : '/',
                expires: item.expires ?? item.expirationDate ?? 'Session',
                secure: Boolean(item.secure),
                httpOnly: Boolean(item.httpOnly),
                sameSite: normalizeSameSite(item.sameSite),
              },
              defaultDomain
            )
          );
      }
      if (json && typeof json === 'object') {
        return Object.entries(json).map(([name, val]) =>
          makeCookie(
            {
              name,
              value: typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val ?? ''),
              secure: true,
            },
            defaultDomain
          )
        );
      }
    } catch {
      // Fall through to text parsers
    }
  }

  const lines = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // 2. Check Netscape cookies.txt or DevTools TSV format (tab-separated)
  const tabLines = lines.filter((l) => !l.startsWith('#') && l.includes('\t'));
  if (tabLines.length > 0 && tabLines.length >= lines.filter((l) => !l.startsWith('#')).length / 2) {
    const parsed: CookieItem[] = [];
    for (const line of tabLines) {
      const cols = line.split('\t');
      // Netscape format: domain, flag, path, secure, expiration, name, value (7 cols)
      if (cols.length >= 7 && (cols[1] === 'TRUE' || cols[1] === 'FALSE')) {
        const [domain, , path, secureStr, expStr, name, ...rest] = cols;
        if (name) {
          parsed.push(
            makeCookie(
              {
                name,
                value: rest.join('\t'),
                domain: domain || defaultDomain,
                path: path || '/',
                expires: expStr && expStr !== '0' ? expStr : 'Session',
                secure: secureStr === 'TRUE',
              },
              defaultDomain
            )
          );
        }
      } else if (cols.length >= 2) {
        // Chrome DevTools Application > Cookies copy-paste: Name \t Value \t Domain \t Path \t Expires ...
        const [name, value, domain, path, expires, , httpOnlyCol, secureCol, sameSiteCol] = cols;
        if (name && name.toLowerCase() !== 'name') {
          parsed.push(
            makeCookie(
              {
                name,
                value: value ?? '',
                domain: domain || defaultDomain,
                path: path || '/',
                expires: expires || 'Session',
                httpOnly: Boolean(httpOnlyCol && /true|✓/i.test(httpOnlyCol)),
                secure: Boolean(secureCol && /true|✓/i.test(secureCol)),
                sameSite: normalizeSameSite(sameSiteCol),
              },
              defaultDomain
            )
          );
        }
      }
    }
    if (parsed.length > 0) return parsed;
  }

  // 3. Multi-line Set-Cookie headers
  const hasSetCookie = lines.some((l) => /^set-cookie:/i.test(l));
  if (hasSetCookie) {
    const parsed: CookieItem[] = [];
    for (const line of lines) {
      const item = parseSetCookieLine(line, defaultDomain);
      if (item) parsed.push(item);
    }
    if (parsed.length > 0) return parsed;
  }

  // 4. Standard Cookie header / document.cookie (single or multi-line)
  const results: CookieItem[] = [];
  for (const line of lines) {
    const cleaned = line.replace(/^cookie:\s*/i, '').trim();
    const pairs = cleaned.split(';').map((s) => s.trim()).filter(Boolean);

    // If a single line contains known Set-Cookie attributes like Path=/; HttpOnly without "Set-Cookie:" prefix
    const hasSetCookieAttrs =
      pairs.length > 1 &&
      pairs.slice(1).some((p) => {
        const key = (p.indexOf('=') > -1 ? p.slice(0, p.indexOf('=')) : p).trim().toLowerCase();
        return SET_COOKIE_ATTRIBUTES.has(key);
      });

    if (hasSetCookieAttrs) {
      const item = parseSetCookieLine(cleaned, defaultDomain);
      if (item) results.push(item);
      continue;
    }

    for (const pair of pairs) {
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const value = pair.slice(eqIdx + 1).trim();
        if (name && !SET_COOKIE_ATTRIBUTES.has(name.toLowerCase())) {
          results.push(makeCookie({ name, value, secure: true }, defaultDomain));
        }
      }
    }
  }

  return results;
}

function parseExpirationToUnix(expires: string): number {
  const trimmed = expires.trim();
  if (!trimmed || trimmed.toLowerCase() === 'session') return 0;
  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    // Distinguish milliseconds vs seconds
    return num > 1e12 ? Math.floor(num / 1000) : num;
  }
  const ms = Date.parse(trimmed);
  if (!Number.isNaN(ms)) {
    return Math.floor(ms / 1000);
  }
  // Default 1 year ahead if unparseable
  return Math.floor(Date.now() / 1000) + 31536000;
}

export function formatCookiesExport(
  cookies: CookieItem[],
  format: ExportFormat,
  targetUrl: string
): string {
  const activeCookies = cookies.filter((c) => c.enabled && c.name.trim() !== '');
  if (activeCookies.length === 0) return '';

  const normalizedUrl = normalizeTargetUrl(targetUrl) || 'https://example.com';

  switch (format) {
    case 'header':
      return activeCookies.map((c) => `${c.name}=${c.value}`).join('; ');

    case 'prefixed':
      return `Cookie: ${activeCookies.map((c) => `${c.name}=${c.value}`).join('; ')}`;

    case 'json':
      return JSON.stringify(
        activeCookies.map((c) => ({
          name: c.name,
          value: c.value,
          url: normalizedUrl,
          domain: c.domain,
          path: c.path,
          expires: c.expires,
          secure: c.secure,
          httpOnly: c.httpOnly,
          sameSite: c.sameSite || 'Lax',
        })),
        null,
        2
      );

    case 'curl': {
      const rawHeader = `Cookie: ${activeCookies.map((c) => `${c.name}=${c.value}`).join('; ')}`;
      const escapedHeader = rawHeader.replace(/'/g, `'\\''`);
      const escapedUrl = normalizedUrl.replace(/'/g, `'\\''`);
      return `curl -H '${escapedHeader}' '${escapedUrl}'`;
    }

    case 'netscape': {
      const lines = [
        '# Netscape HTTP Cookie File',
        `# Generated for ${normalizedUrl}`,
        '',
      ];
      for (const c of activeCookies) {
        const domain = c.domain || extractHostname(normalizedUrl) || 'example.com';
        const includeSub = domain.startsWith('.') ? 'TRUE' : 'FALSE';
        const secureStr = c.secure ? 'TRUE' : 'FALSE';
        const expiresTs = parseExpirationToUnix(c.expires);
        lines.push(`${domain}\t${includeSub}\t${c.path || '/'}\t${secureStr}\t${expiresTs}\t${c.name}\t${c.value}`);
      }
      return lines.join('\n');
    }
  }
}

export function getBookmarkletCode(): string {
  return "javascript:(function(){var c=document.cookie;if(!c){alert('Aucun cookie accessible via document.cookie sur cette page (certains cookies peuvent être protégés par HttpOnly).');return;}if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(c).then(function(){alert('Cookies copiés dans le presse-papier ('+c.split(';').length+' trouvé(s)). Collez-les dans CookieFlow.');}).catch(function(){prompt('Copiez vos cookies CookieFlow :',c);});}else{prompt('Copiez vos cookies CookieFlow :',c);}})();";
}

export function getExportFilename(format: ExportFormat, targetUrl: string): string {
  const host = extractHostname(targetUrl).replace(/[^a-zA-Z0-9.-]/g, '-') || 'cookies';
  if (format === 'json') return `cookies-${host}.json`;
  if (format === 'curl') return `cookies-${host}.sh`;
  return `cookies-${host}.txt`;
}
