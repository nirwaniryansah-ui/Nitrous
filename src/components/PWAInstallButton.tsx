import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'card'
            ? 'w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#2563A6]/40 bg-sky-50 hover:bg-sky-100 text-[#102A43] text-xs font-semibold transition-colors cursor-pointer min-h-[42px]'
            : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2563A6] bg-sky-50 hover:bg-sky-100 text-[#102A43] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[36px]'
        }
      >
        <Download className="w-3.5 h-3.5 text-[#2563A6]" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#102A43] text-xs font-semibold transition-colors cursor-pointer min-h-[42px]'
              : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#102A43] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[36px]'
          }
        >
          <Smartphone className="w-3.5 h-3.5 text-[#2563A6]" />
          <span>Pasang di iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white border border-slate-200 p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  Pasang Aplikasi di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Tutup panduan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-slate-600 space-y-2 list-decimal list-inside">
                <li>
                  Buka aplikasi ini melalui browser <strong>Safari</strong>.
                </li>
                <li>
                  Ketuk tombol <strong>Bagikan (Share)</strong> pada bilah menu Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                </li>
                <li>
                  Ketuk <strong>Tambah</strong> untuk menampilkan ikon <strong>QM-GP TTRI</strong> di layar utama.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
