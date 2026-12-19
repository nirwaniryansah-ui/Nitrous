import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan tidak terduga pada aplikasi.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let isZh = false;
      try {
        isZh = localStorage.getItem('qmgp_app_lang_v1') === 'zh';
      } catch {
        // ignore storage access issues
      }
      const tr = (idText: string, zhText: string) => (isZh ? zhText : idText);

      let friendlyMsg =
        this.state.message ||
        tr('Terjadi kesalahan tidak terduga pada aplikasi.', '应用发生意外错误。');
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendlyMsg = isZh
            ? `数据库访问被拒绝或失败（${parsed.operationType || '操作'} / ${parsed.path || '文档'}）：${parsed.error}`
            : `Akses basis data ditolak atau gagal (${parsed.operationType || 'operasi'} pada ${parsed.path || 'dokumen'}): ${parsed.error}`;
        }
      } catch {
        // plain string message
      }

      return (
        <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
            <div className="flex items-center gap-3 text-red-700 mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-bold">
                {tr('Gangguan Aplikasi Terdeteksi', '检测到应用异常')}
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-6 break-words">
              {friendlyMsg}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#102A43] text-white text-sm font-medium rounded-lg hover:bg-[#1a3a5c] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              {tr('Muat Ulang Halaman', '重新加载页面')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
