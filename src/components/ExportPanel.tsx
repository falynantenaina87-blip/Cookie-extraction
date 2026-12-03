import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { CookieItem, ExportFormat } from '../types/cookie';
import { copyToClipboard } from '../utils/clipboard';
import { formatCookiesExport, getExportFilename } from '../utils/cookieEngine';

interface ExportPanelProps {
  cookies: CookieItem[];
  targetUrl: string;
  onNotify: (msg: string) => void;
}

const FORMAT_OPTIONS: { id: ExportFormat; label: string }[] = [
  { id: 'header', label: 'Header HTTP' },
  { id: 'json', label: 'JSON Array' },
  { id: 'prefixed', label: 'Préfixé (Cookie:)' },
  { id: 'curl', label: 'cURL' },
  { id: 'netscape', label: 'Netscape (.txt)' },
];

export function ExportPanel({ cookies, targetUrl, onNotify }: ExportPanelProps) {
  const [exportFormat, setExportFormat] = useState<ExportFormat>('header');
  const [copied, setCopied] = useState(false);

  const activeCount = cookies.filter((c) => c.enabled && c.name.trim() !== '').length;
  const exportOutput = formatCookiesExport(cookies, exportFormat, targetUrl);

  const handleCopy = async () => {
    if (!exportOutput) return;
    const ok = await copyToClipboard(exportOutput);
    if (ok) {
      setCopied(true);
      onNotify('Export copié dans le presse-papier.');
      setTimeout(() => setCopied(false), 2000);
    } else {
      onNotify('Impossible d’accéder au presse-papier.');
    }
  };

  const handleDownload = () => {
    if (!exportOutput) return;
    const filename = getExportFilename(exportFormat, targetUrl);
    const mime = exportFormat === 'json' ? 'application/json' : 'text/plain;charset=utf-8';
    const blob = new Blob([exportOutput], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`Fichier ${filename} téléchargé.`);
  };

  return (
    <section className="bg-slate-900 rounded-xl border border-slate-800 p-6 flex flex-col gap-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Download className="w-4 h-4 text-indigo-400" />
            3. Formats d’exportation
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Choisissez le format de sortie souhaité en un clic.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800" role="tablist" aria-label="Format d'exportation">
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={exportFormat === opt.id}
              onClick={() => setExportFormat(opt.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                exportFormat === opt.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">
            Aperçu — {FORMAT_OPTIONS.find((f) => f.id === exportFormat)?.label}
          </span>
          <span className="text-slate-400 font-mono tabular-nums">
            {activeCount} cookie{activeCount > 1 ? 's' : ''} actif{activeCount > 1 ? 's' : ''}
          </span>
        </div>

        <label htmlFor="export-preview" className="sr-only">
          Aperçu du résultat exporté
        </label>
        <textarea
          id="export-preview"
          readOnly
          rows={7}
          value={exportOutput || '# Aucun cookie actif à exporter'}
          className="w-full bg-slate-950 border border-slate-800 rounded-lg p-4 text-xs font-mono text-emerald-300 focus:outline-none focus:border-indigo-500 selection:bg-indigo-600 selection:text-white"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-400">
            Compatible cURL, Postman, Python requests, Playwright et scripts Node.js.
          </p>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCopy}
              disabled={activeCount === 0}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-45 disabled:pointer-events-none text-white text-xs rounded-lg font-medium transition-colors border border-slate-700 flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copié !' : 'Copier dans le presse-papier'}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={activeCount === 0}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 disabled:pointer-events-none text-white text-xs rounded-lg font-medium transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Télécharger
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
