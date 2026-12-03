import React from 'react';
import { Code2, Cookie, Copy, Terminal } from 'lucide-react';
import { copyToClipboard } from '../utils/clipboard';
import { extractHostname, getBookmarkletCode } from '../utils/cookieEngine';

interface BookmarkletPanelProps {
  targetUrl: string;
  onNotify: (msg: string) => void;
}

const DEVTOOLS_JSON_SNIPPET = `copy(JSON.stringify(document.cookie.split('; ').filter(Boolean).map(c => { const i = c.indexOf('='); return { name: c.slice(0, i), value: c.slice(i + 1), url: location.origin }; }), null, 2));`;

export function BookmarkletPanel({ targetUrl, onNotify }: BookmarkletPanelProps) {
  const hostname = extractHostname(targetUrl) || 'site cible';
  const bookmarkletHref = getBookmarkletCode();

  const handleCopyText = async (text: string, label: string) => {
    const ok = await copyToClipboard(text);
    onNotify(ok ? `${label} copié dans le presse-papier.` : 'Impossible de copier automatiquement.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Code2 className="w-4 h-4 text-indigo-400" />
            Bookmarklet d’extraction rapide
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Glissez ce bouton dans votre barre de favoris ou copiez son script. Sur <span className="font-mono text-slate-300">{hostname}</span>, cliquez sur le favori pour copier <code className="text-indigo-300">document.cookie</code> sans troncature, puis collez-le dans l’onglet Importer.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <a
            ref={(el) => {
              if (el) {
                el.setAttribute('href', bookmarkletHref);
              }
            }}
            onClick={(e) => {
              e.preventDefault();
              onNotify('Glissez ce bouton dans votre barre de favoris, ou utilisez le bouton Copier.');
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs rounded-lg font-medium cursor-grab inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <Cookie className="w-3.5 h-3.5" />
            Extraire ({hostname})
          </a>
          <button
            type="button"
            onClick={() => handleCopyText(bookmarkletHref, 'Code du bookmarklet')}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg font-medium border border-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Copier le script
          </button>
        </div>
      </div>

      <div className="bg-slate-950 p-5 rounded-xl border border-slate-800 flex flex-col gap-3">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Terminal className="w-4 h-4 text-emerald-400" />
            Console DevTools (F12)
          </h3>
          <p className="text-xs text-slate-400">
            Exécutez l’une des commandes ci-dessous dans la console du site cible (note : les cookies <code className="text-slate-300">HttpOnly</code> restent protégés par le navigateur et doivent être copiés depuis l’onglet Application / Réseau).
          </p>
        </div>

        <div className="bg-slate-900 p-3 rounded-lg border border-slate-800 font-mono text-xs text-emerald-300 flex items-center justify-between gap-3">
          <span className="truncate">copy(document.cookie);</span>
          <button
            type="button"
            onClick={() => handleCopyText('copy(document.cookie);', 'Commande DevTools')}
            className="text-slate-300 hover:text-white text-xs bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded border border-slate-700 whitespace-nowrap shrink-0 transition-colors"
          >
            Copier
          </button>
        </div>

        <div className="bg-slate-900 p-3 rounded-lg border border-slate-800 font-mono text-xs text-indigo-300 flex items-center justify-between gap-3">
          <span className="truncate">{DEVTOOLS_JSON_SNIPPET}</span>
          <button
            type="button"
            onClick={() => handleCopyText(DEVTOOLS_JSON_SNIPPET, 'Commande JSON DevTools')}
            className="text-slate-300 hover:text-white text-xs bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded border border-slate-700 whitespace-nowrap shrink-0 transition-colors"
          >
            Copier JSON
          </button>
        </div>
      </div>
    </div>
  );
}
