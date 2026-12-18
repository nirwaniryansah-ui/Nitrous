import React, { useState } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  Activity,
  Award,
  GitPullRequest,
  ShieldAlert,
  FileText,
  Bot,
  BarChart3,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  RefreshCw,
  Monitor,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { OfflineQueueItem } from '../lib/offlineSync';
import { PWAInstallButton } from './PWAInstallButton';
import {
  DEFAULT_BRAND_TITLE,
  DEFAULT_DASHBOARD_BG_URL,
  DEFAULT_LOGO_URL,
  type SystemSettings,
} from '../types/qmgp';

export type NavModuleId =
  | 'dashboard'
  | 'inspection'
  | 'operational'
  | 'ncr'
  | 'capa'
  | 'audit'
  | 'documents'
  | 'ai'
  | 'reports'
  | 'users'
  | 'settings';

export interface NavItem {
  id: NavModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const SIDEBAR_MENU: NavItem[] = [
  { id: 'dashboard', label: 'Profil Divisi QM-GP', icon: LayoutDashboard },
  { id: 'ncr', label: 'Prestasi & Pelanggaran', icon: Award },
  { id: 'capa', label: 'Evaluasi Tindak Lanjut', icon: GitPullRequest },
  { id: 'inspection', label: 'Quality Inspection', icon: ClipboardCheck },
  { id: 'operational', label: 'Operational Monitoring', icon: Activity },
  { id: 'audit', label: 'Audit Management', icon: ShieldAlert },
  { id: 'documents', label: 'Document Management', icon: FileText },
  { id: 'ai', label: 'AI Assistant', icon: Bot },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface LayoutProps {
  activeModule: NavModuleId;
  onSelectModule: (id: NavModuleId) => void;
  isOnline: boolean;
  offlineQueueItems?: OfflineQueueItem[];
  isSyncing: boolean;
  onSyncOffline: () => void;
  onRetryOfflineItem?: (localId: string) => void;
  onDiscardOfflineItem?: (localId: string) => void;
  dataLoadError?: string | null;
  onDismissDataError?: () => void;
  onReloadData?: () => void;
  settings?: SystemSettings | null;
  onOpenScreenSaver?: () => void;
  idleMinutes?: number;
  onChangeIdleMinutes?: (mins: number) => void;
  children: React.ReactNode;
}

export function Layout({
  activeModule,
  onSelectModule,
  isOnline,
  offlineQueueItems = [],
  isSyncing,
  onSyncOffline,
  onRetryOfflineItem,
  onDiscardOfflineItem,
  dataLoadError,
  onDismissDataError,
  onReloadData,
  settings,
  onOpenScreenSaver,
  idleMinutes = 0,
  onChangeIdleMinutes,
  children,
}: LayoutProps) {
  const { profile, privateInfo, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [queueModalOpen, setQueueModalOpen] = useState(false);

  const offlineQueueCount = offlineQueueItems.length;
  const conflictCount = offlineQueueItems.filter((item) => item.status !== 'pending').length;

  const brandTitle = settings?.brandTitle || DEFAULT_BRAND_TITLE;
  const logoSrc = settings?.logoUrl || DEFAULT_LOGO_URL;
  const bgImageUrl = settings?.dashboardBgUrl || DEFAULT_DASHBOARD_BG_URL;

  const activeNav = SIDEBAR_MENU.find((m) => m.id === activeModule) || SIDEBAR_MENU[0];

  const handleSelect = (id: NavModuleId) => {
    onSelectModule(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[264px] shrink-0 bg-[#102A43] text-slate-100 flex flex-col border-r border-[#1b3a5c] transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Identity Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={logoSrc}
              alt={brandTitle}
              className="w-10 h-10 rounded-lg object-contain p-1 bg-white border border-white/20 shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm tracking-tight text-white truncate">
                {brandTitle}
              </div>
              <div className="text-[11px] text-sky-200/80 truncate">
                PT. TTRI · Divisi QM-GP
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-slate-300 hover:bg-white/10"
            aria-label="Tutup menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {SIDEBAR_MENU.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap min-h-[42px] cursor-pointer ${
                  isActive
                    ? 'bg-[#2563A6] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Mading Digital & Screen Saver Control */}
        {onOpenScreenSaver && (
          <div className="px-3 py-3 border-t border-white/10 bg-[#0d243b] space-y-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenScreenSaver();
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e538e] text-xs font-semibold text-white transition-colors cursor-pointer min-h-[38px]"
            >
              <Monitor className="w-4 h-4 shrink-0" />
              <span>Buka Mading / Layar</span>
            </button>
            {onChangeIdleMinutes && (
              <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-slate-300">
                <label htmlFor="idle-saver-select" className="truncate">
                  Auto Screen Saver
                </label>
                <select
                  id="idle-saver-select"
                  value={idleMinutes}
                  onChange={(e) => onChangeIdleMinutes(Number(e.target.value))}
                  className="px-2 py-1 rounded bg-[#102A43] border border-white/15 text-[11px] font-medium text-white focus:outline-none cursor-pointer"
                >
                  <option value={0}>Manual</option>
                  <option value={2}>2 Menit</option>
                  <option value={5}>5 Menit</option>
                  <option value={10}>10 Menit</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* User Footer Profile */}
        <div className="p-4 border-t border-white/10 bg-[#0c2136]">
          <div className="mb-3">
            <div className="text-sm font-semibold text-white truncate">
              {profile?.displayName || 'Personel QM-GP'}
            </div>
            <div className="text-xs text-sky-300 truncate">
              {profile?.role || 'Quality Inspector'}
            </div>
            {privateInfo?.email && (
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {privateInfo.email}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100 transition-colors cursor-pointer min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#102A43] hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src={logoSrc}
              alt={brandTitle}
              className="w-9 h-9 rounded-lg object-contain p-1 bg-white border border-slate-200 shrink-0 hidden sm:block"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#2563A6] hidden sm:block truncate">
                {brandTitle} | PT. TTRI
              </div>
              <h1 className="font-display font-bold text-base sm:text-lg text-[#102A43] truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Real Connection & Offline Sync Indicator */}
            <div className="flex items-center gap-2 text-xs text-slate-600">
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium whitespace-nowrap">
                  <Wifi className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Terhubung</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium whitespace-nowrap">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Mode Offline</span>
                </span>
              )}

              {offlineQueueCount > 0 && (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onSyncOffline}
                    disabled={!isOnline || isSyncing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563A6] text-white text-xs font-medium hover:bg-[#1d4f88] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>Sinkronkan ({offlineQueueCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueModalOpen(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                      conflictCount > 0
                        ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'
                        : 'bg-slate-50 border-slate-300 text-[#102A43] hover:bg-slate-100'
                    }`}
                    title="Lihat detail antrean offline & konflik sinkronisasi"
                  >
                    {conflictCount > 0 && <AlertTriangle className="w-3.5 h-3.5" />}
                    <span>{conflictCount > 0 ? `${conflictCount} Konflik` : 'Detail'}</span>
                  </button>
                </div>
              )}
            </div>

            {onOpenScreenSaver && (
              <button
                type="button"
                onClick={onOpenScreenSaver}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102A43] hover:bg-[#1a3d5e] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
                title="Tampilkan Mading Digital & Screen Saver Refleksi Karyawan"
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Mode Layar</span>
              </button>
            )}

            <PWAInstallButton variant="header" />
          </div>
        </header>

        {/* Viewport Body with Customizable Atmospheric Plant Backdrop */}
        <main className="relative flex-1 overflow-hidden">
          <img
            src={bgImageUrl}
            alt="Latar Belakang Area Pemeriksaan Slab Baja PT IMIP"
            aria-hidden="true"
            className="pointer-events-none select-none fixed inset-0 w-full h-full object-cover opacity-20 z-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-[#F3F6FA]/80 z-0"
          />
          <div className="relative z-10 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-4">
            {dataLoadError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{dataLoadError}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {onReloadData && (
                    <button
                      type="button"
                      onClick={onReloadData}
                      className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer"
                    >
                      Muat Ulang Data
                    </button>
                  )}
                  {onDismissDataError && (
                    <button
                      type="button"
                      onClick={onDismissDataError}
                      className="p-1 rounded-lg text-red-700 hover:bg-red-100 cursor-pointer"
                      aria-label="Tutup peringatan"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
            {children}
          </div>
        </main>
      </div>

      {/* Offline Queue & Conflict Manager Modal */}
      {queueModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  Antrean Sinkronisasi Offline ({offlineQueueCount})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Item berstatus konflik tidak disinkronkan otomatis agar tidak gagal berulang. Coba lagi atau hapus item jika sudah tidak diperlukan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQueueModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup modal antrean"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {offlineQueueItems.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  Tidak ada data di antrean offline.
                </p>
              ) : (
                offlineQueueItems.map((item) => {
                  const code =
                    item.type === 'INSPECTION'
                      ? item.payload.inspectionNumber
                      : item.payload.conditionNumber;
                  const summary =
                    item.type === 'INSPECTION'
                      ? `${item.payload.category} · ${item.payload.groupUnit || ''}`
                      : `${item.payload.location} · ${item.payload.operationalImpact}`;
                  return (
                    <div
                      key={item.localId}
                      className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                        item.status === 'pending'
                          ? 'bg-slate-50 border-slate-200'
                          : 'bg-red-50/80 border-red-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-[#102A43]">{code}</span>
                          <span className="ml-2 text-slate-600">{summary}</span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                            item.status === 'pending'
                              ? 'bg-sky-100 text-[#2563A6]'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {item.status === 'pending' ? 'Menunggu Koneksi' : 'Konflik / Gagal'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Dicatat: {new Date(item.queuedAt).toLocaleString('id-ID')}
                      </div>
                      {item.errorMessage && (
                        <div className="text-red-700 font-medium">{item.errorMessage}</div>
                      )}
                      <div className="flex justify-end gap-2 pt-1">
                        {onRetryOfflineItem && (
                          <button
                            type="button"
                            disabled={!isOnline || isSyncing}
                            onClick={() => onRetryOfflineItem(item.localId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#2563A6] text-white text-xs font-medium hover:bg-[#1e5088] disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Coba Lagi</span>
                          </button>
                        )}
                        {onDiscardOfflineItem && (
                          <button
                            type="button"
                            onClick={() => onDiscardOfflineItem(item.localId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Buang</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
