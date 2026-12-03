import React, { useState } from 'react';
import { Copy, Plus, Search, Trash2, Check, Cookie } from 'lucide-react';
import { CookieItem } from '../types/cookie';
import { copyToClipboard } from '../utils/clipboard';

interface CookieTableProps {
  cookies: CookieItem[];
  onToggleCookie: (id: string) => void;
  onToggleAll: (enabled: boolean) => void;
  onUpdateValue: (id: string, value: string) => void;
  onDeleteCookie: (id: string) => void;
  onClearAll: () => void;
  onOpenAddModal: () => void;
  onSwitchToImport: () => void;
  onNotify: (msg: string) => void;
}

export function CookieTable({
  cookies,
  onToggleCookie,
  onToggleAll,
  onUpdateValue,
  onDeleteCookie,
  onClearAll,
  onOpenAddModal,
  onSwitchToImport,
  onNotify,
}: CookieTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredCookies = cookies.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.value.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.domain.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const allSelected = cookies.length > 0 && cookies.every((c) => c.enabled);

  const handleCopyRow = async (cookie: CookieItem) => {
    const ok = await copyToClipboard(`${cookie.name}=${cookie.value}`);
    if (ok) {
      setCopiedId(cookie.id);
      onNotify(`Cookie "${cookie.name}" copié.`);
      setTimeout(() => setCopiedId((prev) => (prev === cookie.id ? null : prev)), 1500);
    } else {
      onNotify('Impossible d’accéder au presse-papier.');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="cookie-search" className="sr-only">
            Filtrer les cookies
          </label>
          <input
            id="cookie-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer par nom, valeur ou domaine..."
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onOpenAddModal}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs rounded-lg font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter un cookie
          </button>

          {cookies.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="px-3.5 py-2 bg-slate-800 hover:bg-rose-500/15 text-slate-300 hover:text-rose-300 text-xs rounded-lg font-medium transition-colors flex items-center gap-1.5 border border-slate-700 hover:border-rose-500/30 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Tout effacer
            </button>
          )}

          {cookies.length > 0 && confirmClear && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Confirmer l’effacement
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Annuler
              </button>
            </div>
          )}
        </div>
      </div>

      {cookies.length === 0 ? (
        <div className="py-12 px-4 text-center border border-dashed border-slate-800 rounded-xl flex flex-col items-center justify-center gap-3 bg-slate-950/40">
          <Cookie className="w-8 h-8 text-slate-500" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-200">Aucun cookie chargé</p>
            <p className="text-xs text-slate-400">
              Collez vos cookies depuis un navigateur ou ajoutez-en un manuellement.
            </p>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onSwitchToImport}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Importer des cookies
            </button>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Ajout manuel
            </button>
          </div>
        </div>
      ) : filteredCookies.length === 0 ? (
        <div className="py-10 px-4 text-center border border-slate-800 rounded-xl bg-slate-950/40 flex flex-col items-center gap-2">
          <p className="text-sm text-slate-300">Aucun résultat pour « {searchQuery} »</p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-xs text-indigo-400 hover:underline font-medium"
          >
            Réinitialiser le filtre
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-800 rounded-xl bg-slate-950">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-medium bg-slate-900/60">
                <th className="p-3 w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => onToggleAll(e.target.checked)}
                    aria-label="Sélectionner ou désélectionner tous les cookies"
                    className="rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                </th>
                <th className="p-3">Nom</th>
                <th className="p-3">Valeur</th>
                <th className="p-3">Domaine</th>
                <th className="p-3">Attributs</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredCookies.map((c) => {
                const flags = [
                  c.secure ? 'Secure' : null,
                  c.httpOnly ? 'HttpOnly' : null,
                  c.sameSite ? `SameSite=${c.sameSite}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <tr
                    key={c.id}
                    className={`transition-colors ${c.enabled ? 'hover:bg-slate-900/50' : 'opacity-50 bg-slate-950'}`}
                  >
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={c.enabled}
                        onChange={() => onToggleCookie(c.id)}
                        aria-label={`Inclure le cookie ${c.name} dans l'export`}
                        className="rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </td>
                    <td className="p-3 font-mono font-medium text-indigo-300 max-w-[180px] truncate" title={c.name}>
                      {c.name}
                    </td>
                    <td className="p-3 min-w-[240px] max-w-[360px]">
                      <input
                        type="text"
                        value={c.value}
                        onChange={(e) => onUpdateValue(c.id, e.target.value)}
                        aria-label={`Valeur du cookie ${c.name}`}
                        className="w-full bg-transparent border border-transparent hover:border-slate-800 focus:border-indigo-500 focus:bg-slate-900 rounded px-2 py-1 font-mono text-slate-200 focus:outline-none transition-colors"
                      />
                    </td>
                    <td className="p-3 font-mono text-slate-400 max-w-[160px] truncate" title={c.domain}>
                      {c.domain}
                    </td>
                    <td className="p-3 text-slate-400 whitespace-nowrap">
                      {flags || 'Standard'}
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyRow(c)}
                          aria-label={`Copier le cookie ${c.name}`}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-colors"
                        >
                          {copiedId === c.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCookie(c.id)}
                          aria-label={`Supprimer le cookie ${c.name}`}
                          className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
