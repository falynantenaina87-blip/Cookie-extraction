import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import {
  SessionCookieJar,
  formatOutgoingCookieHeader,
  rewriteHtmlForEmbeddedBrowser,
  validateBrowseUrl,
} from './server/browserProxy.ts';

dotenv.config();

const cookieJar = new SessionCookieJar();

const CHROME_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

function renderProxyErrorHtml(message: string, targetUrl: string): string {
  const safeMsg = message.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeUrl = targetUrl.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0b1120; color: #e2e8f0; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; box-sizing: border-box; }
    .box { max-width: 520px; width: 100%; background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 24px; }
    h2 { margin: 0 0 8px; font-size: 16px; color: #f8fafc; }
    p { margin: 0 0 12px; font-size: 13px; line-height: 1.5; color: #94a3b8; }
    .url { font-family: ui-monospace, monospace; font-size: 12px; color: #818cf8; word-break: break-all; background: #090d16; padding: 8px 10px; border-radius: 8px; border: 1px solid #1e293b; }
  </style>
</head>
<body>
  <div class="box">
    <h2>Navigation impossible dans le navigateur intégré</h2>
    <p>${safeMsg}</p>
    ${safeUrl ? `<div class="url">${safeUrl}</div>` : ''}
  </div>
</body>
</html>`;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Embedded Browser Proxy endpoint: fetches page, captures all Set-Cookie (including HttpOnly), and rewrites HTML navigation
  app.all('/api/browse', async (req, res) => {
    const sid = typeof req.query.sid === 'string' && req.query.sid.trim() ? req.query.sid.trim() : 'default';
    const rawTarget = typeof req.query.url === 'string' ? req.query.url : '';

    let currentUrl: URL;
    try {
      currentUrl = validateBrowseUrl(rawTarget);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'URL invalide';
      res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(renderProxyErrorHtml(msg, rawTarget));
    }

    try {
      let method = req.method.toUpperCase();
      let requestBody: string | undefined;

      if (method !== 'GET' && method !== 'HEAD') {
        const contentType = String(req.headers['content-type'] || '');
        if (contentType.includes('application/x-www-form-urlencoded') && req.body && typeof req.body === 'object') {
          requestBody = new URLSearchParams(req.body as Record<string, string>).toString();
        } else if (contentType.includes('application/json') && req.body) {
          requestBody = JSON.stringify(req.body);
        }
      }

      let upstreamRes: Response | null = null;
      let hops = 0;

      while (hops < 8) {
        const matchingCookies = cookieJar.getMatchingCookies(sid, currentUrl);
        const headers: Record<string, string> = {
          'User-Agent': CHROME_USER_AGENT,
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
          'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
          'Cache-Control': 'no-cache',
          Referer: currentUrl.origin + '/',
        };

        if (matchingCookies.length > 0) {
          headers.Cookie = formatOutgoingCookieHeader(matchingCookies);
        }

        if (requestBody !== undefined && method !== 'GET' && method !== 'HEAD') {
          const reqContentType = String(req.headers['content-type'] || 'application/x-www-form-urlencoded');
          headers['Content-Type'] = reqContentType;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);

        try {
          upstreamRes = await fetch(currentUrl.href, {
            method,
            headers,
            body: method !== 'GET' && method !== 'HEAD' ? requestBody : undefined,
            redirect: 'manual',
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeout);
        }

        const setCookies =
          typeof upstreamRes.headers.getSetCookie === 'function'
            ? upstreamRes.headers.getSetCookie()
            : [];
        if (setCookies.length > 0) {
          cookieJar.captureFromHeaders(sid, setCookies, currentUrl);
        }

        const location = upstreamRes.headers.get('location');
        if (
          location &&
          [301, 302, 303, 307, 308].includes(upstreamRes.status)
        ) {
          const nextUrl = new URL(location, currentUrl);
          currentUrl = validateBrowseUrl(nextUrl.href);
          if (upstreamRes.status === 303 || ((upstreamRes.status === 301 || upstreamRes.status === 302) && method === 'POST')) {
            method = 'GET';
            requestBody = undefined;
          }
          hops++;
          continue;
        }
        break;
      }

      if (!upstreamRes) {
        return res
          .status(502)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .send(renderProxyErrorHtml('Aucune réponse du site cible.', currentUrl.href));
      }

      const contentType = upstreamRes.headers.get('content-type') || 'application/octet-stream';
      res.status(upstreamRes.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      // Never forward upstream Set-Cookie onto the CookieFlow host origin
      res.removeHeader('X-Frame-Options');
      res.removeHeader('Content-Security-Policy');

      if (contentType.toLowerCase().includes('text/html')) {
        const html = await upstreamRes.text();
        const matchingForPage = cookieJar.getMatchingCookies(sid, currentUrl);
        const rewritten = rewriteHtmlForEmbeddedBrowser(
          html,
          currentUrl.href,
          sid,
          matchingForPage
        );
        return res.send(rewritten);
      }

      const buf = Buffer.from(await upstreamRes.arrayBuffer());
      return res.send(buf);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Délai dépassé (15s) lors du chargement de la page.'
          : err instanceof Error
          ? err.message
          : 'Erreur réseau lors du chargement.';
      return res
        .status(502)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(renderProxyErrorHtml(msg, currentUrl.href));
    }
  });

  // Read all captured cookies for the integrated browser session
  app.get('/api/session/cookies', (req, res) => {
    const sid = typeof req.query.sid === 'string' && req.query.sid.trim() ? req.query.sid.trim() : 'default';
    const cookies = cookieJar.getAllCookies(sid);
    return res.json({ success: true, cookies });
  });

  // Sync client-side document.cookie writes from inside the embedded browser
  app.post('/api/session/sync-cookie', (req, res) => {
    const { sid, url, rawCookie } = req.body ?? {};
    const sessionId = typeof sid === 'string' && sid.trim() ? sid.trim() : 'default';
    if (typeof rawCookie !== 'string' || !rawCookie.trim()) {
      return res.status(400).json({ error: 'Cookie brut manquant.' });
    }

    try {
      const targetUrl = validateBrowseUrl(typeof url === 'string' ? url : 'https://example.com');
      const captured = cookieJar.captureFromHeaders(sessionId, [rawCookie], targetUrl);
      return res.json({ success: true, captured });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'URL invalide';
      return res.status(400).json({ error: msg });
    }
  });

  // Delete one cookie or clear entire session cookie jar
  app.delete('/api/session/cookies', (req, res) => {
    const sid = typeof req.query.sid === 'string' && req.query.sid.trim() ? req.query.sid.trim() : 'default';
    const id = typeof req.query.id === 'string' ? req.query.id : '';
    if (id) {
      cookieJar.deleteCookie(sid, id);
    } else {
      cookieJar.clearSession(sid);
    }
    return res.json({ success: true });
  });

  // Optional AI-assisted cookie parser endpoint
  app.post('/api/parse-cookies', async (req, res) => {
    try {
      const { rawText, targetUrl } = req.body ?? {};
      if (typeof rawText !== 'string' || !rawText.trim()) {
        return res.status(400).json({ error: 'Aucun texte de cookie fourni.' });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error:
            "Clé API Gemini non configurée côté serveur. Utilisez l'analyseur local instantané ou configurez GEMINI_API_KEY dans Settings > Secrets.",
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Analyse les données brutes de cookies suivantes (issues de document.cookie, en-têtes Cookie ou Set-Cookie, JSON, Netscape cookies.txt ou copie DevTools) pour le site cible "${typeof targetUrl === 'string' && targetUrl.trim() ? targetUrl.trim() : 'https://example.com'}".

Extrais chaque cookie réel (sans jamais confondre les attributs Path, Domain, Expires, Max-Age, HttpOnly, Secure ou SameSite avec des noms de cookies) et retourne un tableau JSON structuré.

Données brutes :
${rawText.slice(0, 20000)}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a precise browser cookie parser. Return only valid JSON matching the requested schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                value: { type: Type.STRING },
                domain: { type: Type.STRING },
                path: { type: Type.STRING },
                expires: { type: Type.STRING },
                httpOnly: { type: Type.BOOLEAN },
                secure: { type: Type.BOOLEAN },
                sameSite: { type: Type.STRING },
              },
              required: ['name', 'value'],
            },
          },
        },
      });

      const rawOutput = (response.text ?? '[]').trim();
      const cookies = JSON.parse(rawOutput);

      if (!Array.isArray(cookies)) {
        return res.status(502).json({ error: 'Réponse structurée invalide du modèle.' });
      }

      return res.json({
        success: true,
        parsed: cookies,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue';
      console.error('AI Cookie Parse Error:', message);
      return res.status(500).json({
        error: `Échec de l'analyse intelligente : ${message}`,
      });
    }
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
