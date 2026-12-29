import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  ArrowRight,
  IdCard,
  Eye,
  EyeOff,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LanguageSwitcher, useLanguage } from '../contexts/LanguageContext';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginGate() {
  const { signInWithEmployeeId, signInWithGoogle, authError, clearAuthError } = useAuth();
  const { tr } = useLanguage();
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const handleEmployeeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signingIn || signingInGoogle) return;
    setSigningIn(true);
    try {
      await signInWithEmployeeId(employeeId, password);
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (signingIn || signingInGoogle) return;
    setSigningInGoogle(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningInGoogle(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex flex-col lg:flex-row">
      {/* Left Industrial Showcase */}
      <div className="relative lg:w-7/12 min-h-[260px] lg:min-h-screen bg-[#102A43] overflow-hidden flex flex-col justify-between p-7 lg:p-14">
        <img
          src="/bg-imip-slab-1.jpg"
          alt="Kawasan PT IMIP Bagian Pemeriksaan Slab Baja"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#102A43] via-[#102A43]/70 to-[#102A43]/40"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/25_9d63ce08.png"
              alt="Logo Profil Divisi QM-GP"
              className="w-11 h-11 rounded-lg object-contain p-1 bg-white border border-white/25 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-white font-display font-bold tracking-tight text-lg truncate">
                {tr('PROFIL DIVISI QM-GP', 'QM-GP 部门概览')}
              </div>
              <div className="text-slate-300 text-xs truncate">
                {tr('PT. TTRI · Quality Management Department', 'PT. TTRI · 质量管理部')}
              </div>
            </div>
          </div>
          <LanguageSwitcher variant="dark" />
        </div>

        <div className="relative z-10 max-w-xl mt-10 lg:mt-0">
          <p className="text-sky-300 text-xs font-semibold tracking-wider mb-3">
            {tr(
              'SISTEM PROFIL DIVISI & MANAJEMEN MUTU TERPADU',
              '部门概况与综合质量管理系统'
            )}
          </p>
          <h1 className="text-white font-display text-2xl sm:text-3xl lg:text-4xl font-bold leading-tight mb-4 [text-wrap:balance]">
            {tr(
              'Profil Divisi QM-GP, Pusat Dokumen & Pengendalian Mutu Slab Baja',
              'QM-GP 部门概况、文档中心与钢坯质量管控平台'
            )}
          </h1>
          <p className="text-slate-200 text-sm lg:text-base leading-relaxed mb-6 lg:mb-8">
            {tr(
              'Platform internal Divisi QM-GP PT. TTRI untuk struktur organisasi karyawan, asal divisi & absensi bulanan, pusat pelatihan, laporan prestasi & pelanggaran, tindak lanjut lapangan, serta inspeksi baja.',
              'PT. TTRI QM-GP 部门内部管理平台，涵盖组织架构、员工所属部门与月度考勤、培训中心、表彰与违规记录、现场整改评估及每日钢材质量检验。'
            )}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/15 pt-5 text-white">
            <div>
              <div className="text-xs text-slate-300">{tr('Kategori Produk', '产品类别')}</div>
              <div className="font-semibold text-sm mt-1">
                {tr('Baja Lebar, Balok & Bulat', '宽幅钢、型钢与圆钢')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-300">{tr('Kontrol Akses', '权限控制')}</div>
              <div className="font-semibold text-sm mt-1">
                {tr('7 Tingkat Otoritas Peran', '7 级角色权限体系')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-300">{tr('Ketertelusuran', '可追溯性')}</div>
              <div className="font-semibold text-sm mt-1">
                {tr('Lot, Heat & Riwayat Approval', '炉号、批次与审批记录')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:w-5/12 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-white">
        <div className="w-full max-w-md">
          <div className="mb-6">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#2563A6] mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>{tr('Akses Internal Terverifikasi', '经验证的内部访问')}</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#102A43]">
              {tr('Masuk ke Platform QM-GP', '登录 QM-GP 管理平台')}
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              {tr(
                'Masukkan ID Karyawan yang terdaftar pada database Divisi QM-GP beserta sandi Anda untuk masuk tanpa akun Google.',
                '请输入已在 QM-GP 部门数据库登记的员工工号与密码直接登录，无需 Google 账号。'
              )}
            </p>
          </div>

          {authError && (
            <div className="mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm space-y-2 break-words">
              <p>{authError}</p>
              {authError.includes('Authorized domains') && typeof window !== 'undefined' && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(window.location.hostname)
                      .then(() => {
                        setCopiedDomain(true);
                        window.setTimeout(() => setCopiedDomain(false), 2000);
                      })
                      .catch(() => {});
                  }}
                  className="inline-flex items-center px-3 py-1.5 rounded-md bg-white border border-red-300 text-xs font-semibold text-red-800 hover:bg-red-100 cursor-pointer"
                >
                  {copiedDomain
                    ? tr('Domain Tersalin!', '域名已复制！')
                    : `${tr('Salin Domain', '复制域名')}: ${window.location.hostname}`}
                </button>
              )}
            </div>
          )}

          {/* Primary Login: Employee ID + Password */}
          <form onSubmit={handleEmployeeLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-employee-id"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {tr('ID Karyawan', '员工工号')}
              </label>
              <div className="relative">
                <IdCard className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-employee-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={employeeId}
                  onChange={(e) => {
                    setEmployeeId(e.target.value);
                    if (authError) clearAuthError();
                  }}
                  placeholder={tr('Contoh: 8812345', '例如：8812345')}
                  className="w-full pl-10 pr-4 py-3 rounded-lg border border-slate-300 bg-white text-sm text-[#102A43] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563A6] focus:border-[#2563A6] min-h-[46px]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-employee-password"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {tr('Sandi / Password', '登录密码')}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-employee-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) clearAuthError();
                  }}
                  placeholder={tr('Masukkan sandi (minimal 6 karakter)', '请输入密码（至少 6 位）')}
                  className="w-full pl-10 pr-11 py-3 rounded-lg border border-slate-300 bg-white text-sm text-[#102A43] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563A6] focus:border-[#2563A6] min-h-[46px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? tr('Sembunyikan sandi', '隐藏密码') : tr('Lihat sandi', '显示密码')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-[#102A43] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn || signingInGoogle || !employeeId.trim() || password.length < 6}
              className="w-full flex items-center justify-between px-5 py-3.5 bg-[#102A43] hover:bg-[#193b5c] text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-60 cursor-pointer min-h-[48px]"
            >
              <span className="flex items-center gap-2.5">
                <IdCard className="w-4 h-4 shrink-0" />
                <span>
                  {signingIn
                    ? tr('Memverifikasi ID Karyawan...', '正在验证员工工号...')
                    : tr('Masuk dengan ID Karyawan', '使用员工工号登录')}
                </span>
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </form>

          {/* Secondary Fallback for Administrator (Google Sign-In) */}
          <div className="my-5 flex items-center gap-3 text-[11px] text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>{tr('atau khusus Administrator', '或管理员专用')}</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={signingIn || signingInGoogle}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-[#102A43] rounded-lg font-medium text-xs transition-colors disabled:opacity-60 cursor-pointer min-h-[42px]"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>
              {signingInGoogle
                ? tr('Memverifikasi Akun Google...', '正在验证 Google 账号...')
                : tr('Masuk Admin dengan Akun Google', '管理员使用 Google 账号登录')}
            </span>
          </button>

          <div className="mt-3">
            <PWAInstallButton variant="card" />
          </div>

          <div className="mt-7 pt-5 border-t border-slate-200 space-y-3 text-xs text-slate-500">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#2563A6] shrink-0 mt-0.5" />
              <p>
                {tr(
                  'Seluruh aktivitas inspeksi, evaluasi OK/NG/HOLD, dan revisi dokumen dicatat secara permanen dalam log audit sistem sesuai otoritas peran.',
                  '所有检验活动、OK/NG/HOLD 判定及文件修订均按角色权限永久记录在系统审计日志中。'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
