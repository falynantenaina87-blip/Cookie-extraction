/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Globe, Layers } from 'lucide-react';
import { CookieItem } from './types/cookie';
import { COOKIE_PRESETS } from './data/presets';
import { createCookieId, extractHostname, isValidTargetUrl, normalizeTargetUrl } from './utils/cookieEngine';
import { EmbeddedBrowser } from './components/EmbeddedBrowser';
import { CookieTable } from './components/CookieTable';
import { ImportPanel } from './components/ImportPanel';
import { BookmarkletPanel } from './components/BookmarkletPanel';
import { ExportPanel } from './components/ExportPanel';
import { AddCookieModal } from './components/AddCookieModal';

type ExtractionTab = 'manager' | 'paste' | 'bookmarklet';

const STORAGE_KEYS = {
  sid: 'cookieflow_sid_v1',
  url: 'cookieflow_url_v1',
  cookies: 'cookieflow_cookies_v1',
};

function getOrCreateSessionId(): string {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEYS.sid);
    if (existing) return existing;
    const created = `cf_${createCookieId()}_${Date.now().toString(36)}`;
    window.localStorage.setItem(STORAGE_KEYS.sid, created);
    return created;
  } catch {
    return 'default';
  }
}

function loadSavedUrl(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.url);
    if (saved) return saved;
  } catch {}
  return COOKIE_PRESETS[0].url;
}

function loadSavedCookies(): CookieItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.cookies);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return COOKIE_PRESETS[0].cookies;
}

export default function App() {
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
  const [targetUrl, setTargetUrl] = useState<string>(() => loadSavedUrl());
  const [cookies, setCookies] = useState<CookieItem[]>(() => loadSavedCookies());
  const [activeTab, setActiveTab] = useState<ExtractionTab>('manager');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.url, targetUrl);
    } catch {}
  }, [targetUrl]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.cookies, JSON.stringify(cookies));
    } catch {}
  }, [cookies]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  const loadPreset = (presetId: string) => {
    const found = COOKIE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setTargetUrl(found.url);
    setCookies(found.cookies.map((c) => ({ ...c })));
    showToast(`Modèle ${found.label} chargé (${found.cookies.length} cookies).`);
  };

  const handleUrlBlur = () => {
    const trimmed = targetUrl.trim();
    if (!trimmed) return;
    const normalized = normalizeTargetUrl(trimmed);
    if (normalized !== targetUrl) {
      setTargetUrl(normalized);
    }
  };

  const handleSyncCapturedCookies = useCallback((captured: CookieItem[]) => {
    if (captured.length === 0) return;
    setCookies((prev) => {
      const byKey = new Map<string, CookieItem>();
      for (const item of prev) {
        byKey.set(`${item.domain}|${item.path}|${item.name}`, item);
      }
      for (const item of captured) {
        const key = `${item.domain}|${item.path}|${item.name}`;
        const existing = byKey.get(key);
        byKey.set(key, {
          ...item,
          enabled: existing ? existing.enabled : true,
        });
      }
      return Array.from(byKey.values());
    });
  }, []);

  const handleAddCookie = (item: CookieItem) => {
    setCookies((prev) => [...prev, item]);
    showToast(`Cookie "${item.name}" ajouté.`);
  };

  const handleToggleCookie = (id: string) => {
    setCookies((prev) =>
      prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c))
    );
  };

  const handleToggleAll = (enabled: boolean) => {
    setCookies((prev) => prev.map((c) => ({ ...c, enabled })));
  };

  const handleUpdateValue = (id: string, value: string) => {
    setCookies((prev) => prev.map((c) => (c.id === id ? { ...c, value } : c)));
  };

  const handleDeleteCookie = (id: string) => {
    setCookies((prev) => prev.filter((c) => c.id !== id));
    showToast('Cookie supprimé.');
  };

  const handleClearAll = () => {
    setCookies([]);
    fetch(`/api/session/cookies?sid=${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    }).catch(() => {});
    showToast('Tous les cookies ont été effacés.');
  };

  const handleImportCookies = (imported: CookieItem[], mode: 'replace' | 'merge') => {
    if (mode === 'replace') {
      setCookies(imported);
    } else {
      setCookies((prev) => {
        const byName = new Map(prev.map((c) => [c.name, c]));
        for (const item of imported) {
          byName.set(item.name, item);
        }
        return Array.from(byName.values());
      });
    }
    setActiveTab('manager');
    showToast(`${imported.length} cookie(s) importé(s) avec succès.`);
  };

  const urlValid = isValidTargetUrl(targetUrl);
  const currentHost = extractHostname(targetUrl);

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col selection:bg-indigo-500 selection:text-white">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-indigo-600 text-white px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2.5 border border-indigo-400/50 animate-fade-in"
        >
          <CheckCircle2 className="w-4 h-4 text-indigo-100 shrink-0" />
          <span className="font-medium text-xs">{toastMessage}</span>
        </div>
      )}

      <header className="border-b border-slate-800/80 bg-slate-900/80 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#navigateur"
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            CookieFlow
          </a>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
            <a href="#navigateur" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Navigateur
            </a>
            <a href="#extraction" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Cookies
            </a>
            <a href="#exportation" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Exportation
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Ajouter un cookie
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-1">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Navigateur & Extracteur de Cookies
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Naviguez dans le navigateur intégré pour capturer automatiquement vos cookies et exportez-les en un clic.
            </p>
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums whitespace-nowrap">
            {cookies.length} cookie{cookies.length > 1 ? 's' : ''} · {currentHost || 'aucun hôte'}
          </div>
        </div>

        {/* Section 1: Embedded Browser */}
        <section id="navigateur" className="bg-slate-900 rounded-xl border border-slate-800 p-6 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-400" />
                1. Navigateur intégré & Capture automatique
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Ouvrez un site ci-dessous : chaque cookie reçu est sauvegardé automatiquement dans votre tableau.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-400 font-medium mr-1">Modèles :</span>
              {COOKIE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => loadPreset(preset.id)}
                  className={`px-3 py-1.5 text-xs rounded-lg font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    targetUrl === preset.url
                      ? 'bg-slate-800 text-white border-indigo-500/60'
                      : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border-slate-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <EmbeddedBrowser
            sessionId={sessionId}
            targetUrl={targetUrl}
            onTargetUrlChange={setTargetUrl}
            onSyncCapturedCookies={handleSyncCapturedCookies}
            onNotify={showToast}
          />

          <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center gap-3">
            <label htmlFor="target-url-input" className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
              URL d’export cible :
            </label>
            <input
              id="target-url-input"
              type="url"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              onBlur={handleUrlBlur}
              placeholder="https://example.com"
              className={`flex-1 bg-slate-950 border rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition-colors font-mono ${
                targetUrl.trim() && !urlValid
                  ? 'border-amber-500/60 focus:border-amber-400'
                  : 'border-slate-800 focus:border-indigo-500'
              }`}
            />
            {targetUrl.trim() && !urlValid && (
              <span className="text-xs text-amber-400">
                Domaine invalide (ex: https://github.com)
              </span>
            )}
          </div>
        </section>

        {/* Section 2: Saved Cookies & Extraction Tools */}
        <section id="extraction" className="bg-slate-900 rounded-xl border border-slate-800 p-6 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                2. Cookies sauvegardés & import
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Consultez les cookies capturés, modifiez-les ou importez-en depuis votre navigateur externe.
              </p>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap bg-slate-950 p-1 rounded-lg border border-slate-800 gap-1" role="tablist" aria-label="Méthode d'extraction">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'manager'}
                onClick={() => setActiveTab('manager')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  activeTab === 'manager'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Tableau ({cookies.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'paste'}
                onClick={() => setActiveTab('paste')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'paste'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Coller & Parser
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'bookmarklet'}
                onClick={() => setActiveTab('bookmarklet')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'bookmarklet'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Bookmarklet & DevTools
              </button>
            </div>
          </div>

          {activeTab === 'manager' && (
            <CookieTable
              cookies={cookies}
              onToggleCookie={handleToggleCookie}
              onToggleAll={handleToggleAll}
              onUpdateValue={handleUpdateValue}
              onDeleteCookie={handleDeleteCookie}
              onClearAll={handleClearAll}
              onOpenAddModal={() => setShowAddModal(true)}
              onSwitchToImport={() => setActiveTab('paste')}
              onNotify={showToast}
            />
          )}

          {activeTab === 'paste' && (
            <ImportPanel
              targetUrl={targetUrl}
              onImport={handleImportCookies}
              onNotify={showToast}
            />
          )}

          {activeTab === 'bookmarklet' && (
            <BookmarkletPanel targetUrl={targetUrl} onNotify={showToast} />
          )}
        </section>

        {/* Section 3: Export */}
        <div id="exportation">
          <ExportPanel cookies={cookies} targetUrl={targetUrl} onNotify={showToast} />
        </div>
      </main>

      <AddCookieModal
        isOpen={showAddModal}
        targetUrl={targetUrl}
        onClose={() => setShowAddModal(false)}
        onAdd={handleAddCookie}
      />

      <footer className="border-t border-slate-800/80 bg-[#090d16] py-5 text-center text-xs text-slate-500">
        <p>CookieFlow · Navigateur intégré, capture et exportation de cookies</p>
      </footer>
    </div>
  );
}
