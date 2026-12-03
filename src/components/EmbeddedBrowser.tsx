import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  ArrowLeft,
  ArrowRight,
  Cookie,
  ExternalLink,
  Globe,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { CookieItem } from '../types/cookie';
import { normalizeTargetUrl, parseCookiesLocally } from '../utils/cookieEngine';

interface CookieBrowserPluginInterface {
  openBrowser(options: { url: string }): Promise<{
    cancelled: boolean;
    cookies: string;
    url: string;
  }>;
  getCookies(options: { url: string }): Promise<{
    cookies: string;
    url: string;
  }>;
  clearCookies(): Promise<{ cleared: boolean }>;
}

const CookieBrowser = registerPlugin<CookieBrowserPluginInterface>('CookieBrowser');

interface EmbeddedBrowserProps {
  sessionId: string;
  targetUrl: string;
  onTargetUrlChange: (url: string) => void;
  onSyncCapturedCookies: (cookies: CookieItem[]) => void;
  onNotify: (msg: string) => void;
}

const QUICK_SITES = [
  { label: 'Test Set-Cookie', url: 'https://httpbin.org/cookies/set/cookieflow_test/session_ok' },
  { label: 'Example.com', url: 'https://example.com' },
  { label: 'Wikipedia FR', url: 'https://fr.wikipedia.org/wiki/Cookie_(informatique)' },
  { label: 'GitHub', url: 'https://github.com' },
];

export function EmbeddedBrowser({
  sessionId,
  targetUrl,
  onTargetUrlChange,
  onSyncCapturedCookies,
  onNotify,
}: EmbeddedBrowserProps) {
  const isNativeAndroid = Capacitor.isNativePlatform();

  const [addressInput, setAddressInput] = useState(targetUrl || 'https://example.com');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [pageTitle, setPageTitle] = useState(
    isNativeAndroid ? 'Navigateur natif Android prêt' : 'Prêt à naviguer'
  );
  const [capturedCount, setCapturedCount] = useState(0);
  const [autoSync, setAutoSync] = useState(true);

  const autoSyncRef = useRef(autoSync);
  autoSyncRef.current = autoSync;

  const activeUrl = historyIndex >= 0 ? history[historyIndex] : '';

  const applyNativeCookieString = useCallback(
    (rawCookieStr: string, sourceUrl: string) => {
      if (!rawCookieStr.trim()) {
        onNotify('Aucun cookie trouvé pour ce site.');
        return;
      }
      const parsed = parseCookiesLocally(rawCookieStr, sourceUrl);
      if (parsed.length === 0) {
        onNotify('Aucun cookie valide trouvé.');
        return;
      }
      setCapturedCount(parsed.length);
      onSyncCapturedCookies(parsed);
      onNotify(`${parsed.length} cookie(s) capturé(s) depuis le navigateur Android.`);
    },
    [onSyncCapturedCookies, onNotify]
  );

  const fetchSessionCookies = useCallback(
    async (notifyIfFound = false) => {
      if (isNativeAndroid) {
        try {
          const urlToCheck = normalizeTargetUrl(addressInput) || 'https://example.com';
          const result = await CookieBrowser.getCookies({ url: urlToCheck });
          if (result.cookies) {
            applyNativeCookieString(result.cookies, result.url || urlToCheck);
          } else if (notifyIfFound) {
            onNotify('Aucun cookie stocké pour cette URL dans Android WebView.');
          }
        } catch (err: unknown) {
          if (notifyIfFound) {
            const msg = err instanceof Error ? err.message : 'Erreur WebView native';
            onNotify(msg);
          }
        }
        return;
      }

      try {
        const res = await fetch(`/api/session/cookies?sid=${encodeURIComponent(sessionId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!data.success || !Array.isArray(data.cookies)) return;

        const mapped: CookieItem[] = data.cookies.map((c: Record<string, unknown>) => ({
          id: String(c.id || `${c.domain}|${c.path}|${c.name}`),
          name: String(c.name || ''),
          value: String(c.value ?? ''),
          domain: String(c.domain || ''),
          path: String(c.path || '/'),
          expires: String(c.expires || 'Session'),
          secure: Boolean(c.secure),
          httpOnly: Boolean(c.httpOnly),
          sameSite:
            c.sameSite === 'Strict' || c.sameSite === 'Lax' || c.sameSite === 'None'
              ? c.sameSite
              : 'Lax',
          enabled: true,
        }));

        setCapturedCount(mapped.length);
        if (autoSyncRef.current && mapped.length > 0) {
          onSyncCapturedCookies(mapped);
        }
        if (notifyIfFound) {
          onNotify(
            mapped.length > 0
              ? `${mapped.length} cookie(s) capturé(s) et synchronisé(s).`
              : 'Aucun cookie reçu sur cette page pour le moment.'
          );
        }
      } catch {
        // Ignore transient fetch errors during navigation
      }
    },
    [isNativeAndroid, addressInput, sessionId, applyNativeCookieString, onSyncCapturedCookies, onNotify]
  );

  useEffect(() => {
    if (!isNativeAndroid) {
      fetchSessionCookies(false);
    }
  }, [isNativeAndroid, fetchSessionCookies]);

  useEffect(() => {
    if (isNativeAndroid) return;
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'cookieflow:navigated') {
        setIsLoading(false);
        if (typeof data.url === 'string' && data.url) {
          setAddressInput(data.url);
          onTargetUrlChange(data.url);
        }
        if (typeof data.title === 'string' && data.title.trim()) {
          setPageTitle(data.title.trim());
        }
        fetchSessionCookies(false);
      } else if (data.type === 'cookieflow:cookies-updated') {
        fetchSessionCookies(false);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isNativeAndroid, fetchSessionCookies, onTargetUrlChange]);

  const navigateTo = async (rawUrl: string) => {
    const normalized = normalizeTargetUrl(rawUrl);
    if (!normalized) {
      onNotify('Veuillez saisir une URL valide.');
      return;
    }

    setAddressInput(normalized);
    onTargetUrlChange(normalized);

    if (isNativeAndroid) {
      try {
        setIsLoading(true);
        const result = await CookieBrowser.openBrowser({ url: normalized });
        setIsLoading(false);
        if (!result.cancelled) {
          const finalUrl = result.url || normalized;
          setAddressInput(finalUrl);
          onTargetUrlChange(finalUrl);
          setPageTitle('Navigation terminée');
          applyNativeCookieString(result.cookies || '', finalUrl);
        }
      } catch (err: unknown) {
        setIsLoading(false);
        const msg = err instanceof Error ? err.message : 'Erreur ouverture navigateur Android';
        onNotify(msg);
      }
      return;
    }

    setIsLoading(true);
    setPageTitle('Chargement...');

    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      if (sliced[sliced.length - 1] === normalized) {
        setReloadNonce((n) => n + 1);
        return sliced;
      }
      const next = [...sliced, normalized];
      setHistoryIndex(next.length - 1);
      return next;
    });
  };

  const handleSubmitAddress = (e: React.FormEvent) => {
    e.preventDefault();
    navigateTo(addressInput);
  };

  const handleBack = () => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setAddressInput(history[nextIdx]);
    setIsLoading(true);
  };

  const handleForward = () => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setAddressInput(history[nextIdx]);
    setIsLoading(true);
  };

  const handleReload = () => {
    if (isNativeAndroid || !activeUrl) {
      navigateTo(addressInput);
      return;
    }
    setIsLoading(true);
    setReloadNonce((n) => n + 1);
  };

  const handleClearBrowserSession = async () => {
    if (isNativeAndroid) {
      try {
        await CookieBrowser.clearCookies();
        setCapturedCount(0);
        onNotify('Cookies du navigateur Android effacés.');
      } catch {
        onNotify('Impossible d’effacer les cookies Android.');
      }
      return;
    }

    try {
      await fetch(`/api/session/cookies?sid=${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      setCapturedCount(0);
      onNotify('Session du navigateur réinitialisée.');
    } catch {
      onNotify('Impossible de réinitialiser la session.');
    }
  };

  const iframeSrc =
    !isNativeAndroid && activeUrl
      ? `/api/browse?sid=${encodeURIComponent(sessionId)}&url=${encodeURIComponent(activeUrl)}&_r=${reloadNonce}`
      : '';

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-slate-800 bg-slate-900/70 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {!isNativeAndroid && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleBack}
                  disabled={historyIndex <= 0}
                  aria-label="Page précédente"
                  className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none text-slate-300 border border-slate-800 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleForward}
                  disabled={historyIndex >= history.length - 1}
                  aria-label="Page suivante"
                  className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-35 disabled:pointer-events-none text-slate-300 border border-slate-800 transition-colors"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleReload}
                  aria-label="Recharger la page"
                  className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-indigo-400' : ''}`} />
                </button>
              </div>
            )}

            <form onSubmit={handleSubmitAddress} className="flex-1 min-w-[200px] flex items-center gap-2">
              <label htmlFor="embedded-browser-url" className="sr-only">
                Barre d’adresse du navigateur intégré
              </label>
              <div className="relative flex-1">
                <Globe className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="embedded-browser-url"
                  type="text"
                  value={addressInput}
                  onChange={(e) => setAddressInput(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isNativeAndroid ? 'Ouvrir WebView' : 'Ouvrir'}
              </button>
            </form>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fetchSessionCookies(true)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-emerald-300 text-xs font-medium rounded-lg border border-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 tabular-nums transition-colors"
              >
                <Cookie className="w-3.5 h-3.5" />
                Extraire ({capturedCount})
              </button>
              {(capturedCount > 0 || isNativeAndroid) && (
                <button
                  type="button"
                  onClick={handleClearBrowserSession}
                  aria-label="Réinitialiser les cookies de la session navigateur"
                  className="p-1.5 bg-slate-900 hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 rounded-lg border border-slate-800 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-500">Accès rapide :</span>
              {QUICK_SITES.map((site) => (
                <button
                  key={site.url}
                  type="button"
                  onClick={() => navigateTo(site.url)}
                  className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-md border border-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  {site.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-slate-400">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSync}
                  onChange={(e) => setAutoSync(e.target.checked)}
                  className="rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Sauvegarde auto</span>
              </label>
              <span className="hidden sm:inline text-slate-600">·</span>
              <span className="hidden sm:inline max-w-[200px] truncate text-slate-400" title={pageTitle}>
                {pageTitle}
              </span>
            </div>
          </div>
        </div>

        {isNativeAndroid ? (
          <div className="py-12 px-6 flex flex-col items-center justify-center text-center gap-4 bg-[#0b101b]">
            <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-indigo-400">
              <Globe className="w-6 h-6" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-sm font-semibold text-white">Navigateur natif Android Chrome WebView</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Ouvrez le site dans le navigateur natif Android (moteur Chrome complet), connectez-vous normalement puis appuyez sur <strong>Extraire</strong> dans la barre du haut pour récupérer tous vos cookies (y compris <code className="text-indigo-300">HttpOnly</code>).
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo(addressInput || 'https://example.com')}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Ouvrir le navigateur Android
            </button>
          </div>
        ) : !activeUrl ? (
          <div className="h-[460px] flex flex-col items-center justify-center p-6 text-center gap-4 bg-[#0b101b]">
            <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-indigo-400">
              <Globe className="w-6 h-6" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-sm font-semibold text-white">Navigateur intégré CookieFlow</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Entrez une adresse ci-dessus et naviguez normalement. Tous les cookies envoyés par le site (y compris <code className="text-indigo-300">HttpOnly</code> et redirections) sont capturés et sauvegardés automatiquement dans votre session.
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap justify-center">
              <button
                type="button"
                onClick={() => navigateTo(addressInput || 'https://example.com')}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Lancer la navigation
              </button>
              <button
                type="button"
                onClick={() => navigateTo('https://httpbin.org/cookies/set/cookieflow_test/session_ok')}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                Tester une capture Set-Cookie
              </button>
            </div>
          </div>
        ) : (
          <div className="relative h-[500px] bg-white">
            <iframe
              key={`${activeUrl}-${reloadNonce}`}
              src={iframeSrc}
              title="Navigateur intégré CookieFlow"
              onLoad={() => {
                setIsLoading(false);
                setPageTitle((prev) => {
                  if (prev !== 'Chargement...') return prev;
                  try {
                    return new URL(activeUrl).hostname;
                  } catch {
                    return 'Page chargée';
                  }
                });
                fetchSessionCookies(false);
              }}
              className="w-full h-full border-0 bg-white"
              sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
            />
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400 px-1">
        <p>
          Les cookies capturés restent isolés dans votre session locale et s’ajoutent directement au tableau ci-dessous.
        </p>
        {activeUrl && (
          <a
            href={activeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 whitespace-nowrap shrink-0"
          >
            Ouvrir dans un onglet externe
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
}
