import React, { useState } from 'react';
import { RefreshCw, Sparkles, Upload, Zap } from 'lucide-react';
import { CookieItem } from '../types/cookie';
import { createCookieId, extractHostname, parseCookiesLocally } from '../utils/cookieEngine';

interface ImportPanelProps {
  targetUrl: string;
  onImport: (cookies: CookieItem[], mode: 'replace' | 'merge') => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_SET_COOKIE = `Set-Cookie: session_id=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demo; Path=/; HttpOnly; Secure; SameSite=Lax
Set-Cookie: csrf_token=9f8e7d6c5b4a3210; Path=/; Secure; SameSite=Strict
Set-Cookie: locale=fr-FR; Path=/; Max-Age=2592000`;

export function ImportPanel({ targetUrl, onImport, onNotify }: ImportPanelProps) {
  const [pasteInput, setPasteInput] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLocalParse = () => {
    setError(null);
    if (!pasteInput.trim()) {
      setError('Collez d’abord des données brutes de cookies avant de lancer l’analyse.');
      return;
    }

    const parsed = parseCookiesLocally(pasteInput, targetUrl);
    if (parsed.length === 0) {
      setError(
        'Aucun cookie valide détecté. Formats pris en charge : document.cookie, en-têtes Cookie / Set-Cookie, JSON, Netscape .txt ou tableau DevTools.'
      );
      return;
    }

    onImport(parsed, importMode);
    setPasteInput('');
  };

  const handleAiParse = async () => {
    setError(null);
    if (!pasteInput.trim()) {
      setError('Collez d’abord des données brutes de cookies avant de lancer l’analyse.');
      return;
    }

    setIsAiLoading(true);
    try {
      const res = await fetch('/api/parse-cookies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: pasteInput, targetUrl }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Erreur serveur (${res.status})`);
      }

      if (!data.success || !Array.isArray(data.parsed) || data.parsed.length === 0) {
        throw new Error('Aucun cookie structuré n’a pu être extrait.');
      }

      const defaultDomain = extractHostname(targetUrl) || 'example.com';
      const formatted: CookieItem[] = data.parsed.map((c: Record<string, unknown>, idx: number) => ({
        id: createCookieId(),
        name: String(c.name || `cookie_${idx}`),
        value: String(c.value ?? ''),
        domain: String(c.domain || defaultDomain),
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

      onImport(formatted, importMode);
      setPasteInput('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erreur inconnue';
      setError(msg);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSimulatedCapture = () => {
    setError(null);
    const host = extractHostname(targetUrl) || 'example.com';
    const simulated: CookieItem[] = [
      {
        id: createCookieId(),
        name: 'sid_session',
        value: `sim_${Math.random().toString(36).slice(2, 14)}`,
        domain: `.${host}`,
        path: '/',
        expires: 'Session',
        secure: true,
        httpOnly: true,
        sameSite: 'Lax',
        enabled: true,
      },
      {
        id: createCookieId(),
        name: 'xsrf_token',
        value: `tok_${Date.now().toString(36)}`,
        domain: host,
        path: '/',
        expires: '2027-01-01',
        secure: true,
        httpOnly: false,
        sameSite: 'Strict',
        enabled: true,
      },
      {
        id: createCookieId(),
        name: 'user_lang',
        value: 'fr',
        domain: host,
        path: '/',
        expires: '2027-06-01',
        secure: false,
        httpOnly: false,
        sameSite: 'Lax',
        enabled: true,
      },
    ];
    onImport(simulated, importMode);
    onNotify(`Capture simulée effectuée pour ${host}.`);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label htmlFor="raw-cookie-input" className="text-xs font-medium text-slate-200">
            Collez vos cookies bruts (document.cookie, Cookie / Set-Cookie, JSON, Netscape ou copie DevTools) :
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPasteInput(SAMPLE_SET_COOKIE);
                setError(null);
              }}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-medium whitespace-nowrap shrink-0"
            >
              Charger un exemple Set-Cookie
            </button>
          </div>
        </div>

        <textarea
          id="raw-cookie-input"
          rows={6}
          value={pasteInput}
          onChange={(e) => {
            setPasteInput(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Ex: session_id=xyz123; theme=dark; ou plusieurs lignes Set-Cookie: ..."
          className="w-full bg-slate-900 border border-slate-800 rounded-lg p-3 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-indigo-500"
        />

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs" role="alert">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Mode :</span>
            <div className="inline-flex bg-slate-900 p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  importMode === 'replace' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Remplacer
              </button>
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  importMode === 'merge' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Fusionner
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSimulatedCapture}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg font-medium transition-colors border border-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Capture simulée
            </button>

            <button
              type="button"
              onClick={handleLocalParse}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs rounded-lg font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Extraire (Local)
            </button>

            <button
              type="button"
              onClick={handleAiParse}
              disabled={isAiLoading}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-indigo-300 text-xs rounded-lg font-medium transition-colors border border-indigo-500/30 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {isAiLoading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Analyse...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Analyser avec IA
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
