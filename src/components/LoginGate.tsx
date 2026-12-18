import React from 'react';
import { ShieldCheck, Lock, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginGate() {
  const { signInWithGoogle, authError } = useAuth();
  const [signingIn, setSigningIn] = React.useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex flex-col lg:flex-row">
      {/* Left Industrial Showcase */}
      <div className="relative lg:w-7/12 min-h-[300px] lg:min-h-screen bg-[#102A43] overflow-hidden flex flex-col justify-between p-8 lg:p-14">
        <img
          src="/bg-imip-slab-1.jpg"
          alt="Kawasan PT IMIP Bagian Pemeriksaan Slab Baja"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#102A43] via-[#102A43]/70 to-[#102A43]/40"
        />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src="/assets/aistudio/25_9d63ce08.png"
            alt="Logo Profil Divisi QM-GP"
            className="w-11 h-11 rounded-lg object-contain p-1 bg-white border border-white/25 shrink-0"
          />
          <div>
            <div className="text-white font-display font-bold tracking-tight text-lg">
              PROFIL DIVISI QM-GP
            </div>
            <div className="text-slate-300 text-xs">
              PT. TTRI · Quality Management Department
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-xl mt-12 lg:mt-0">
          <p className="text-sky-300 text-xs font-semibold tracking-wider mb-3">
            SISTEM PROFIL DIVISI & MANAJEMEN MUTU TERPADU
          </p>
          <h1 className="text-white font-display text-3xl lg:text-4xl font-bold leading-tight mb-4 [text-wrap:balance]">
            Profil Divisi QM-GP, Kompetensi Personel & Pengendalian Mutu Slab Baja
          </h1>
          <p className="text-slate-200 text-sm lg:text-base leading-relaxed mb-8">
            Platform internal Divisi QM-GP PT. TTRI untuk struktur organisasi karyawan, tingkat skill 1–5, laporan prestasi & pelanggaran, evaluasi tindak lanjut lapangan, serta inspeksi baja.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/15 pt-6 text-white">
            <div>
              <div className="text-xs text-slate-300">Kategori Produk</div>
              <div className="font-semibold text-sm mt-1">Baja Lebar, Balok & Bulat</div>
            </div>
            <div>
              <div className="text-xs text-slate-300">Kontrol Akses</div>
              <div className="font-semibold text-sm mt-1">6 Tingkat Otoritas Peran</div>
            </div>
            <div>
              <div className="text-xs text-slate-300">Ketertelusuran</div>
              <div className="font-semibold text-sm mt-1">Lot, Heat & Riwayat Approval</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:w-5/12 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-white">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2563A6] mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>Akses Internal Terverifikasi</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#102A43]">
              Masuk ke Platform QM-GP
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Gunakan akun Google resmi perusahaan Anda untuk mengakses data inspeksi, NCR, CAPA, dan dokumen mutu PT. TTRI.
            </p>
          </div>

          {authError && (
            <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={signingIn}
            className="w-full flex items-center justify-between px-5 py-3.5 bg-[#102A43] hover:bg-[#193b5c] text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-60 cursor-pointer min-h-[48px]"
          >
            <span className="flex items-center gap-3">
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#ffffff"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{signingIn ? 'Memverifikasi Akun...' : 'Masuk dengan Akun Google'}</span>
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <div className="mt-3">
            <PWAInstallButton variant="card" />
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 space-y-3 text-xs text-slate-500">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#2563A6] shrink-0 mt-0.5" />
              <p>
                Seluruh aktivitas inspeksi, evaluasi OK/NG/HOLD, dan revisi dokumen dicatat secara permanen dalam log audit sistem sesuai otoritas peran.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
