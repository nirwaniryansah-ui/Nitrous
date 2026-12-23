import React, { useState } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  Activity,
  Award,
  GitPullRequest,
  FolderOpen,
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
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  ChevronDown,
  ChevronUp,
  Layers,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LanguageSwitcher, useLanguage } from '../contexts/LanguageContext';
import type { OfflineQueueItem } from '../lib/offlineSync';
import { PWAInstallButton } from './PWAInstallButton';
import {
  DEFAULT_BRAND_TITLE,
  DEFAULT_LOGO_URL,
  type SystemSettings,
} from '../types/qmgp';
import bgSidebarK3 from '../assets/images/bg_sidebar_k3_1797903535889.jpg';
import bgWorkspaceK3 from '../assets/images/bg_workspace_k3_1797903536759.jpg';

export type NavModuleId =
  | 'dashboard'
  | 'inspection'
  | 'operational'
  | 'prestasi'
  | 'pelanggaran'
  | 'capa'
  | 'gmgp_docs'
  | 'score_dashboard'
  | 'score_jenis'
  | 'score_penghargaan'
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
  { id: 'prestasi', label: 'Laporan Prestasi', icon: Award },
  { id: 'pelanggaran', label: 'Laporan Pelanggaran', icon: AlertTriangle },
  { id: 'capa', label: 'Evaluasi Tindak Lanjut', icon: GitPullRequest },
  { id: 'inspection', label: 'Inspeksi Kualitas Harian', icon: ClipboardCheck },
  { id: 'operational', label: 'Laporan Operasi Harian', icon: Activity },
  { id: 'gmgp_docs', label: 'Pusat Dokumen Divisi', icon: FolderOpen },
  { id: 'score_dashboard', label: 'Dashboard SCORE', icon: Presentation },
  { id: 'score_jenis', label: 'Jenis SCORE', icon: Layers },
  { id: 'score_penghargaan', label: 'Penghargaan SCORE', icon: Trophy },
  { id: 'ai', label: 'AI Assistant', icon: Bot },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SCORE_SUB_ITEMS: NavItem[] = [
  { id: 'score_dashboard', label: 'Dashboard SCORE', icon: Presentation },
  { id: 'score_jenis', label: 'Jenis SCORE', icon: Layers },
  { id: 'score_penghargaan', label: 'Penghargaan SCORE', icon: Trophy },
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
  sidebarMinimized?: boolean;
  onToggleSidebarMinimized?: () => void;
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
  idleMinutes = 1,
  onChangeIdleMinutes,
  sidebarMinimized = false,
  onToggleSidebarMinimized,
  children,
}: LayoutProps) {
  const { profile, privateInfo, signOut } = useAuth();
  const { tr, navLabel, userRoleLabel, dateLocale, brandTitleLabel, productCategoryLabel, groupUnitLabel, locationLabel, operationalImpactLabel } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [queueModalOpen, setQueueModalOpen] = useState(false);
  const [scoreMenuOpen, setScoreMenuOpen] = useState(true);

  const offlineQueueCount = offlineQueueItems.length;
  const conflictCount = offlineQueueItems.filter((item) => item.status !== 'pending').length;

  const rawBrandTitle = settings?.brandTitle || DEFAULT_BRAND_TITLE;
  const brandTitle = brandTitleLabel(rawBrandTitle);
  const logoSrc = settings?.logoUrl || DEFAULT_LOGO_URL;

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

      {/* Dark Navy Sidebar with Subtle Modern Steel & K3 Safety Backdrop */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[264px] shrink-0 overflow-hidden bg-[#102A43] text-slate-100 flex flex-col border-r border-cyan-500/20 shadow-lg transition-[width,transform] duration-200 lg:translate-x-0 ${
          sidebarMinimized ? 'lg:w-[74px]' : 'lg:w-[264px]'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Background K3 safety image + deep navy gradient veil for sharp text contrast */}
        <img
          src={bgSidebarK3}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#091c30]/88 via-[#102A43]/78 to-[#091a2c]/92"
        />

        {/* Brand Identity Header */}
        <div
          className={`relative z-10 border-b border-cyan-400/20 flex items-center bg-[#091c30]/35 backdrop-blur-[2px] ${
            sidebarMinimized
              ? 'px-2 py-3.5 justify-center flex-col gap-2'
              : 'px-4 py-4 justify-between gap-2'
          }`}
        >
          <div className={`flex items-center min-w-0 ${sidebarMinimized ? 'justify-center' : 'gap-3'}`}>
            <img
              src={logoSrc}
              alt={brandTitle}
              className="w-10 h-10 rounded-lg object-contain p-1 bg-white border border-white/25 shrink-0 shadow-sm"
            />
            {!sidebarMinimized && (
              <div className="min-w-0">
                <div className="font-display font-bold text-sm tracking-tight text-white truncate">
                  {brandTitle}
                </div>
                <div className="text-[11px] text-cyan-200/90 truncate">
                  {tr('PT. TTRI · Divisi QM-GP', 'PT. TTRI · QM-GP 部门')}
                </div>
              </div>
            )}
          </div>
          {onToggleSidebarMinimized && (
            <button
              type="button"
              onClick={onToggleSidebarMinimized}
              className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-200 hover:text-white border border-white/15 transition-colors cursor-pointer shrink-0"
              title={
                sidebarMinimized
                  ? tr('Perbesar panel menu', '展开侧边栏')
                  : tr('Minimize panel menu', '收起侧边栏')
              }
              aria-label={
                sidebarMinimized
                  ? tr('Perbesar panel menu', '展开侧边栏')
                  : tr('Minimize panel menu', '收起侧边栏')
              }
            >
              {sidebarMinimized ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-slate-300 hover:bg-white/10"
            aria-label={tr('Tutup menu', '关闭菜单')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className={`relative z-10 flex-1 overflow-y-auto py-4 space-y-1 ${sidebarMinimized ? 'px-2' : 'px-3'}`}>
          {SIDEBAR_MENU.filter(
            (item) =>
              item.id !== 'score_dashboard' &&
              item.id !== 'score_jenis' &&
              item.id !== 'score_penghargaan'
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            const label = navLabel(item.id, item.label);
            return (
              <React.Fragment key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  title={sidebarMinimized ? label : undefined}
                  aria-label={label}
                  className={`w-full flex items-center rounded-lg text-sm font-medium transition-all whitespace-nowrap min-h-[42px] cursor-pointer ${
                    sidebarMinimized ? 'justify-center px-0' : 'gap-3 px-3.5 py-2.5'
                  } ${
                    isActive
                      ? 'bg-gradient-to-r from-[#2563A6] to-[#0ea5e9]/90 text-white shadow-md ring-1 ring-cyan-300/35'
                      : 'text-slate-100/90 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarMinimized && <span className="truncate">{label}</span>}
                </button>

                {/* Expandable SCORE Group Header (placed right after Pusat Dokumen Divisi) */}
                {item.id === 'gmgp_docs' && (() => {
                  const isScoreActive =
                    activeModule === 'score_dashboard' ||
                    activeModule === 'score_jenis' ||
                    activeModule === 'score_penghargaan';
                  if (sidebarMinimized) {
                    return (
                      <button
                        type="button"
                        onClick={() => handleSelect('score_dashboard')}
                        title="SCORE"
                        aria-label="SCORE"
                        className={`w-full flex items-center justify-center rounded-lg text-sm font-medium transition-all min-h-[42px] cursor-pointer ${
                          isScoreActive
                            ? 'bg-gradient-to-r from-[#2563A6] to-[#0ea5e9]/90 text-white shadow-md ring-1 ring-cyan-300/35'
                            : 'text-slate-100/90 hover:bg-white/12 hover:text-white'
                        }`}
                      >
                        <Presentation className="w-4 h-4 shrink-0" />
                      </button>
                    );
                  }
                  return (
                    <div className="pt-1 pb-0.5 space-y-1">
                      <button
                        type="button"
                        onClick={() => setScoreMenuOpen((v) => !v)}
                        className={`w-full flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-bold tracking-wide transition-colors cursor-pointer min-h-[42px] ${
                          isScoreActive
                            ? 'bg-white/12 text-white'
                            : 'text-slate-100/95 hover:bg-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Presentation className="w-4 h-4 shrink-0 text-cyan-300" />
                          <span className="truncate">SCORE</span>
                        </span>
                        {scoreMenuOpen ? (
                          <ChevronUp className="w-4 h-4 shrink-0 text-slate-300" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0 text-slate-300" />
                        )}
                      </button>
                      {scoreMenuOpen && (
                        <div className="pl-4 space-y-0.5 border-l border-cyan-400/25 ml-5">
                          {SCORE_SUB_ITEMS.map((sub) => {
                            const SubIcon = sub.icon;
                            const subActive = activeModule === sub.id;
                            const subLabel = navLabel(sub.id, sub.label);
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => handleSelect(sub.id)}
                                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-all cursor-pointer min-h-[36px] ${
                                  subActive
                                    ? 'bg-gradient-to-r from-[#2563A6] to-[#0ea5e9]/90 text-white shadow-sm ring-1 ring-cyan-300/35'
                                    : 'text-slate-200/90 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{subLabel}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Mading Digital & Screen Saver Control */}
        {onOpenScreenSaver && (
          <div
            className={`relative z-10 border-t border-white/10 bg-[#091c30]/75 backdrop-blur-sm space-y-2 ${
              sidebarMinimized ? 'px-2 py-3' : 'px-3 py-3'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenScreenSaver();
              }}
              title={tr('Buka Mading / Layar', '打开电子看板/屏保')}
              aria-label={tr('Buka Mading / Layar', '打开电子看板/屏保')}
              className={`w-full flex items-center justify-center rounded-lg bg-[#2563A6] hover:bg-[#1e538e] text-xs font-semibold text-white transition-colors cursor-pointer min-h-[38px] ${
                sidebarMinimized ? 'px-0' : 'gap-2 px-3 py-2'
              }`}
            >
              <Monitor className="w-4 h-4 shrink-0" />
              {!sidebarMinimized && <span>{tr('Buka Mading / Layar', '打开电子看板/屏保')}</span>}
            </button>
            {onChangeIdleMinutes && !sidebarMinimized && (
              <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-slate-300">
                <label htmlFor="idle-saver-select" className="truncate">
                  {tr('Auto Screen Saver', '自动屏保')}
                </label>
                <select
                  id="idle-saver-select"
                  value={idleMinutes}
                  onChange={(e) => onChangeIdleMinutes(Number(e.target.value))}
                  className="px-2 py-1 rounded bg-[#102A43] border border-white/20 text-[11px] font-medium text-white focus:outline-none cursor-pointer"
                >
                  <option value={0}>{tr('Manual', '手动')}</option>
                  <option value={1}>{tr('1 Menit', '1 分钟')}</option>
                  <option value={2}>{tr('2 Menit', '2 分钟')}</option>
                  <option value={5}>{tr('5 Menit', '5 分钟')}</option>
                  <option value={10}>{tr('10 Menit', '10 分钟')}</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* User Footer Profile */}
        <div
          className={`relative z-10 border-t border-white/10 bg-[#081728]/82 backdrop-blur-sm ${
            sidebarMinimized ? 'p-2.5' : 'p-4'
          }`}
        >
          {!sidebarMinimized && (
            <div className="mb-3">
              <div className="text-sm font-semibold text-white truncate">
                {profile?.displayName || tr('Personel QM-GP', 'QM-GP 人员')}
              </div>
              <div className="text-xs text-cyan-300 truncate">
                {userRoleLabel(profile?.role || 'Quality Inspector')}
              </div>
              {privateInfo?.email && (
                <div className="text-[11px] text-slate-300/80 truncate mt-0.5">
                  {privateInfo.email}
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={signOut}
            title={tr('Keluar Sesi', '退出登录')}
            aria-label={tr('Keluar Sesi', '退出登录')}
            className={`w-full flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-100 transition-colors cursor-pointer min-h-[38px] ${
              sidebarMinimized ? 'px-0' : 'gap-2 px-3 py-2'
            }`}
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!sidebarMinimized && <span>{tr('Keluar Sesi', '退出登录')}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean 3-Zone Top Header */}
        <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-slate-200/90 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#102A43] hover:bg-slate-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label={tr('Buka menu navigasi', '打开导航菜单')}
            >
              <Menu className="w-5 h-5" />
            </button>
            {onToggleSidebarMinimized && (
              <button
                type="button"
                onClick={onToggleSidebarMinimized}
                className="hidden lg:inline-flex p-2 -ml-2 rounded-lg text-[#102A43] hover:bg-slate-100 transition-colors cursor-pointer items-center justify-center"
                title={
                  sidebarMinimized
                    ? tr('Tampilkan panel menu penuh', '展开侧边栏')
                    : tr('Minimize panel menu', '收起侧边栏')
                }
                aria-label={
                  sidebarMinimized
                    ? tr('Tampilkan panel menu penuh', '展开侧边栏')
                    : tr('Minimize panel menu', '收起侧边栏')
                }
              >
                {sidebarMinimized ? (
                  <PanelLeftOpen className="w-5 h-5 text-[#2563A6]" />
                ) : (
                  <PanelLeftClose className="w-5 h-5 text-slate-600" />
                )}
              </button>
            )}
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
                {navLabel(activeNav.id, activeNav.label)}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Real Connection & Offline Sync Indicator */}
            <div className="flex items-center gap-2 text-xs text-slate-600">
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium whitespace-nowrap">
                  <Wifi className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{tr('Terhubung', '已连接')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium whitespace-nowrap">
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>{tr('Mode Offline', '离线模式')}</span>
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
                    <span>
                      {tr('Sinkronkan', '同步')} ({offlineQueueCount})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueModalOpen(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
                      conflictCount > 0
                        ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'
                        : 'bg-slate-50 border-slate-300 text-[#102A43] hover:bg-slate-100'
                    }`}
                    title={tr(
                      'Lihat detail antrean offline & konflik sinkronisasi',
                      '查看离线队列与同步冲突详情'
                    )}
                  >
                    {conflictCount > 0 && <AlertTriangle className="w-3.5 h-3.5" />}
                    <span>
                      {conflictCount > 0
                        ? `${conflictCount} ${tr('Konflik', '冲突')}`
                        : tr('Detail', '详情')}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <LanguageSwitcher variant="header" />

            {onOpenScreenSaver && (
              <button
                type="button"
                onClick={onOpenScreenSaver}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102A43] hover:bg-[#1a3d5e] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
                title={tr(
                  'Tampilkan Mading Digital & Screen Saver Refleksi Karyawan',
                  '打开电子看板与员工屏保展示'
                )}
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{tr('Mode Layar', '屏保模式')}</span>
              </button>
            )}

            <PWAInstallButton variant="header" />
          </div>
        </header>

        {/* Viewport Body with Modern Corporate & K3 Architectural Backdrop */}
        <main className="relative flex-1 overflow-hidden">
          <img
            src={bgWorkspaceK3}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none fixed inset-0 w-full h-full object-cover opacity-75 z-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#F3F6FA]/72 via-[#EEF4FA]/68 to-[#E6F1F8]/72 z-0"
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
                      {tr('Muat Ulang Data', '重新加载数据')}
                    </button>
                  )}
                  {onDismissDataError && (
                    <button
                      type="button"
                      onClick={onDismissDataError}
                      className="p-1 rounded-lg text-red-700 hover:bg-red-100 cursor-pointer"
                      aria-label={tr('Tutup peringatan', '关闭提示')}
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
                  {tr('Antrean Sinkronisasi Offline', '离线同步队列')} ({offlineQueueCount})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr(
                    'Item berstatus konflik tidak disinkronkan otomatis agar tidak gagal berulang. Coba lagi atau hapus item jika sudah tidak diperlukan.',
                    '存在冲突的记录不会自动重试，以免反复失败。请手动重试或删除不再需要的记录。'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQueueModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={tr('Tutup modal antrean', '关闭队列弹窗')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {offlineQueueItems.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  {tr('Tidak ada data di antrean offline.', '离线队列中暂无数据。')}
                </p>
              ) : (
                offlineQueueItems.map((item) => {
                  const code =
                    item.type === 'INSPECTION'
                      ? item.payload.inspectionNumber
                      : item.payload.conditionNumber;
                  const summary =
                    item.type === 'INSPECTION'
                      ? `${productCategoryLabel(item.payload.category)} · ${
                          item.payload.groupUnit ? groupUnitLabel(item.payload.groupUnit) : ''
                        }`
                      : `${locationLabel(item.payload.location)} · ${operationalImpactLabel(
                          item.payload.operationalImpact
                        )}`;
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
                          {item.status === 'pending'
                            ? tr('Menunggu Koneksi', '等待网络连接')
                            : tr('Konflik / Gagal', '冲突 / 失败')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {tr('Dicatat', '记录时间')}: {new Date(item.queuedAt).toLocaleString(dateLocale)}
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
                            <span>{tr('Coba Lagi', '重试')}</span>
                          </button>
                        )}
                        {onDiscardOfflineItem && (
                          <button
                            type="button"
                            onClick={() => onDiscardOfflineItem(item.localId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{tr('Buang', '丢弃')}</span>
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
