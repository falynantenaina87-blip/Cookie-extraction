import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { CookieItem, SameSitePolicy } from '../types/cookie';
import { createCookieId, extractHostname } from '../utils/cookieEngine';

interface AddCookieModalProps {
  isOpen: boolean;
  targetUrl: string;
  onClose: () => void;
  onAdd: (cookie: CookieItem) => void;
}

export function AddCookieModal({ isOpen, targetUrl, onClose, onAdd }: AddCookieModalProps) {
  const defaultDomain = extractHostname(targetUrl) || 'example.com';

  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [domain, setDomain] = useState('');
  const [path, setPath] = useState('/');
  const [expires, setExpires] = useState('Session');
  const [sameSite, setSameSite] = useState<SameSitePolicy>('Lax');
  const [secure, setSecure] = useState(true);
  const [httpOnly, setHttpOnly] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Le nom du cookie est obligatoire.');
      return;
    }
    if (/[;\s=]/.test(trimmedName)) {
      setError('Le nom du cookie ne peut pas contenir d’espaces, de "=" ou de ";".');
      return;
    }

    onAdd({
      id: createCookieId(),
      name: trimmedName,
      value: value.trim(),
      domain: domain.trim() || defaultDomain,
      path: path.trim() || '/',
      expires: expires.trim() || 'Session',
      secure,
      httpOnly,
      sameSite,
      enabled: true,
    });

    setName('');
    setValue('');
    setDomain('');
    setPath('/');
    setExpires('Session');
    setSameSite('Lax');
    setSecure(true);
    setHttpOnly(false);
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-cookie-title"
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-2xl flex flex-col gap-5 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 id="add-cookie-title" className="text-sm font-semibold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-400" />
            Ajouter un cookie
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'ajout"
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 text-xs" noValidate>
          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300" role="alert">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cookie-name" className="text-slate-300 font-medium">
                Nom du cookie *
              </label>
              <input
                id="cookie-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="ex: session_token"
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cookie-domain" className="text-slate-300 font-medium">
                Domaine
              </label>
              <input
                id="cookie-domain"
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder={defaultDomain}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="cookie-value" className="text-slate-300 font-medium">
              Valeur
            </label>
            <textarea
              id="cookie-value"
              rows={3}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="ex: eyJhbGciOi..."
              className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-white font-mono focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cookie-path" className="text-slate-300 font-medium">
                Chemin (Path)
              </label>
              <input
                id="cookie-path"
                type="text"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cookie-expires" className="text-slate-300 font-medium">
                Expiration
              </label>
              <input
                id="cookie-expires"
                type="text"
                value={expires}
                onChange={(e) => setExpires(e.target.value)}
                placeholder="Session ou YYYY-MM-DD"
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="cookie-samesite" className="text-slate-300 font-medium">
                SameSite
              </label>
              <select
                id="cookie-samesite"
                value={sameSite}
                onChange={(e) => setSameSite(e.target.value as SameSitePolicy)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-indigo-500"
              >
                <option value="Lax">Lax</option>
                <option value="Strict">Strict</option>
                <option value="None">None</option>
                <option value="">Non défini</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-6 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={secure}
                onChange={(e) => setSecure(e.target.checked)}
                className="rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Secure</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={httpOnly}
                onChange={(e) => setHttpOnly(e.target.checked)}
                className="rounded bg-slate-950 border-slate-700 text-indigo-600 focus:ring-indigo-500"
              />
              <span>HttpOnly</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
