import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../contexts/LanguageContext';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { tr } = useLanguage();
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
        <span>{tr('Pasang Aplikasi', '安装应用')}</span>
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
          <span>{tr('Pasang di iOS', '在 iOS 安装')}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white border border-slate-200 p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {tr('Pasang Aplikasi di iPhone / iPad', '在 iPhone / iPad 上安装应用')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={tr('Tutup panduan', '关闭指南')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-slate-600 space-y-2 list-decimal list-inside">
                <li>
                  {tr(
                    'Buka aplikasi ini melalui browser Safari.',
                    '请在 Safari 浏览器中打开本应用。'
                  )}
                </li>
                <li>
                  {tr(
                    'Ketuk tombol Bagikan (Share) pada bilah menu Safari.',
                    '点击 Safari 菜单栏中的“分享 (Share)”按钮。'
                  )}
                </li>
                <li>
                  {tr(
                    'Gulir ke bawah lalu pilih Tambahkan ke Layar Utama (Add to Home Screen).',
                    '向下滚动并选择“添加到主屏幕 (Add to Home Screen)”。'
                  )}
                </li>
                <li>
                  {tr(
                    'Ketuk Tambah untuk menampilkan ikon QM-GP TTRI di layar utama.',
                    '点击“添加”，即可在主屏幕显示 QM-GP TTRI 图标。'
                  )}
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                {tr('Mengerti', '我知道了')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
