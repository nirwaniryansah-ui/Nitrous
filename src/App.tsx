import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginGate } from './components/LoginGate';
import { Layout, type NavModuleId } from './components/Layout';
import {
  createInspection,
  createOperationalCondition,
  getSystemSettings,
  listAllPhotos,
  listCapas,
  listDocuments,
  listInspections,
  listNcrs,
  listOperationalConditions,
  listOrgMembers,
  listProducts,
  listStockpileTargets,
  seedDemonstrationRecords,
  subscribeSystemSettings,
} from './lib/dbService';
import { listCollagePhotos, subscribeCollagePhotos } from './lib/collageService';
import { listScoreRecords, subscribeScoreRecords } from './lib/scoreService';
import { CollageManagerModal } from './components/CollageGallery';
import { SafetyVideoManagerModal } from './components/SafetyVideoManagerModal';
import {
  getOfflineQueue,
  markOfflineItemStatus,
  removeOfflineItem,
  type OfflineQueueItem,
} from './lib/offlineSync';
import type {
  CapaRecord,
  CollagePhoto,
  InspectionPhoto,
  InspectionRecord,
  NcrRecord,
  OperationalCondition,
  OrgMember,
  ProductMaster,
  QualityDocument,
  ScoreRecord,
  StockpileTarget,
  SystemSettings,
} from './types/qmgp';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const QualityInspectionView = lazy(() =>
  import('./components/QualityInspectionView').then((m) => ({ default: m.QualityInspectionView }))
);
const OperationalMonitoringView = lazy(() =>
  import('./components/OperationalMonitoringView').then((m) => ({
    default: m.OperationalMonitoringView,
  }))
);
const NcrManagementView = lazy(() =>
  import('./components/NcrCapaView').then((m) => ({ default: m.NcrManagementView }))
);
const CapaManagementView = lazy(() =>
  import('./components/NcrCapaView').then((m) => ({ default: m.CapaManagementView }))
);
const GmgpDocumentCenterView = lazy(() =>
  import('./components/GmgpDocCenterView').then((m) => ({ default: m.GmgpDocumentCenterView }))
);
const ScoreDashboardView = lazy(() =>
  import('./components/ScoreDashboardView').then((m) => ({ default: m.ScoreDashboardView }))
);
const AiAssistantView = lazy(() =>
  import('./components/AiAssistantView').then((m) => ({ default: m.AiAssistantView }))
);
const ReportsAnalyticsView = lazy(() =>
  import('./components/ReportsAnalyticsView').then((m) => ({ default: m.ReportsAnalyticsView }))
);
const UserManagementView = lazy(() =>
  import('./components/UserSettingsView').then((m) => ({ default: m.UserManagementView }))
);
const SettingsView = lazy(() =>
  import('./components/UserSettingsView').then((m) => ({ default: m.SettingsView }))
);
const ScreenSaverMode = lazy(() =>
  import('./components/ScreenSaverMode').then((m) => ({ default: m.ScreenSaverMode }))
);

function ModuleFallback() {
  const { tr } = useLanguage();
  return (
    <div className="bg-white/95 border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
      {tr('Memuat modul aplikasi...', '正在加载应用模块...')}
    </div>
  );
}

function MainWorkspace() {
  const { authReady, user, profile, permissions } = useAuth();
  const { tr } = useLanguage();
  const [activeModule, setActiveModule] = useState<NavModuleId>('dashboard');

  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [operationalConditions, setOperationalConditions] = useState<OperationalCondition[]>([]);
  const [ncrs, setNcrs] = useState<NcrRecord[]>([]);
  const [capas, setCapas] = useState<CapaRecord[]>([]);
  const [documents, setDocuments] = useState<QualityDocument[]>([]);
  const [products, setProducts] = useState<ProductMaster[]>([]);
  const [photos, setPhotos] = useState<InspectionPhoto[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [stockpileTargets, setStockpileTargets] = useState<StockpileTarget[]>([]);
  const [collagePhotos, setCollagePhotos] = useState<CollagePhoto[]>([]);
  const [scoreRecords, setScoreRecords] = useState<ScoreRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  const [loadingData, setLoadingData] = useState(true);
  const [dataLoadError, setDataLoadError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueueItems, setOfflineQueueItems] = useState<OfflineQueueItem[]>(() =>
    getOfflineQueue()
  );
  const [isSyncing, setIsSyncing] = useState(false);

  const [prefillNcrInspection, setPrefillNcrInspection] = useState<InspectionRecord | null>(null);
  const [prefillCapaNcr, setPrefillCapaNcr] = useState<NcrRecord | null>(null);
  const [screenSaverOpen, setScreenSaverOpen] = useState(false);
  const [collageManagerOpen, setCollageManagerOpen] = useState(false);
  const [safetyVideoManagerOpen, setSafetyVideoManagerOpen] = useState(false);
  const [idleScreenSaverMinutes, setIdleScreenSaverMinutes] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('qmgp_idle_screensaver_min_v2');
      if (raw === null) return 1;
      const val = Number(raw);
      return [0, 1, 2, 5, 10].includes(val) ? val : 1;
    } catch {
      return 1;
    }
  });
  const [sidebarMinimized, setSidebarMinimized] = useState<boolean>(() => {
    try {
      return localStorage.getItem('qmgp_sidebar_minimized_v1') === 'true';
    } catch {
      return false;
    }
  });

  const refreshOfflineQueue = useCallback(() => {
    setOfflineQueueItems(getOfflineQueue());
  }, []);

  const handleChangeIdleMinutes = useCallback((mins: number) => {
    setIdleScreenSaverMinutes(mins);
    try {
      localStorage.setItem('qmgp_idle_screensaver_min_v2', String(mins));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const handleToggleSidebarMinimized = useCallback((next?: boolean) => {
    setSidebarMinimized((prev) => {
      const value = typeof next === 'boolean' ? next : !prev;
      try {
        localStorage.setItem('qmgp_sidebar_minimized_v1', String(value));
      } catch {
        // ignore storage quota errors
      }
      return value;
    });
  }, []);

  const loadAllData = useCallback(async () => {
    if (!authReady || !user || !profile || profile.status !== 'Active') return;
    setLoadingData(true);
    setDataLoadError(null);
    try {
      const loaders: Array<{ label: string; run: Promise<unknown> }> = [
        { label: 'Inspeksi', run: listInspections() },
        { label: 'Kondisi Operasional', run: listOperationalConditions() },
        { label: 'Prestasi & Pelanggaran', run: listNcrs() },
        { label: 'Evaluasi Tindak Lanjut', run: listCapas() },
        { label: 'Dokumen Mutu', run: listDocuments() },
        { label: 'Master Produk', run: listProducts() },
        { label: 'Foto Dokumentasi', run: listAllPhotos() },
        { label: 'Struktur Organisasi', run: listOrgMembers() },
        { label: 'Target Stockpile', run: listStockpileTargets() },
        { label: 'Pengaturan Sistem', run: getSystemSettings() },
        { label: 'Kolase Foto', run: listCollagePhotos() },
        { label: 'SCORE', run: listScoreRecords() },
      ];

      const results = await Promise.allSettled(loaders.map((l) => l.run));
      const failedLabels: string[] = [];

      const pick = <T,>(idx: number, setter: (v: T) => void) => {
        const res = results[idx];
        if (res.status === 'fulfilled') {
          setter(res.value as T);
        } else {
          failedLabels.push(loaders[idx].label);
        }
      };

      pick<InspectionRecord[]>(0, setInspections);
      pick<OperationalCondition[]>(1, setOperationalConditions);
      pick<NcrRecord[]>(2, setNcrs);
      pick<CapaRecord[]>(3, setCapas);
      pick<QualityDocument[]>(4, setDocuments);
      pick<ProductMaster[]>(5, setProducts);
      pick<InspectionPhoto[]>(6, setPhotos);
      pick<OrgMember[]>(7, setOrgMembers);
      pick<StockpileTarget[]>(8, setStockpileTargets);
      pick<SystemSettings | null>(9, setSettings);
      pick<CollagePhoto[]>(10, setCollagePhotos);
      pick<ScoreRecord[]>(11, setScoreRecords);

      if (failedLabels.length > 0) {
        setDataLoadError(
          tr(
            `Sebagian data gagal dimuat (${failedLabels.join(', ')}). Periksa koneksi atau indeks Firestore lalu coba muat ulang.`,
            `部分数据加载失败（${failedLabels.join('、')}）。请检查网络连接或 Firestore 索引后重试。`
          )
        );
      }
    } catch (err: any) {
      setDataLoadError(
        err?.message ||
          tr(
            'Gagal memuat data workspace dari Firestore.',
            '无法从 Firestore 加载工作区数据。'
          )
      );
    } finally {
      setLoadingData(false);
    }
  }, [authReady, user, profile, tr]);

  useEffect(() => {
    if (authReady && user && profile?.status === 'Active') {
      loadAllData();
      const unsubSettings = subscribeSystemSettings((liveSettings) => {
        setSettings(liveSettings);
      });
      const unsubCollage = subscribeCollagePhotos((livePhotos) => {
        setCollagePhotos(livePhotos);
      });
      const unsubScores = subscribeScoreRecords((liveScores) => {
        setScoreRecords(liveScores);
      });
      return () => {
        unsubSettings();
        unsubCollage();
        unsubScores();
      };
    }
  }, [authReady, user, profile, loadAllData]);

  const syncOfflineQueue = useCallback(
    async (includeConflicts = true) => {
      if (!navigator.onLine || !profile || isSyncing) return;
      const queue = getOfflineQueue();
      const targets = includeConflicts
        ? queue
        : queue.filter((item) => item.status === 'pending');
      if (targets.length === 0) return;

      setIsSyncing(true);
      try {
        for (const item of targets) {
          try {
            if (item.type === 'INSPECTION') {
              await createInspection(item.payload, {
                uid: profile.uid,
                name: profile.displayName,
                role: profile.role,
              });
            } else {
              await createOperationalCondition(item.payload, {
                uid: profile.uid,
                name: profile.displayName,
                role: profile.role,
              });
            }
            removeOfflineItem(item.localId);
          } catch (err: any) {
            markOfflineItemStatus(
              item.localId,
              'conflict',
              err?.message || tr('Gagal sinkronisasi', '同步失败')
            );
          }
        }
        refreshOfflineQueue();
        await loadAllData();
      } finally {
        setIsSyncing(false);
      }
    },
    [profile, isSyncing, loadAllData, refreshOfflineQueue, tr]
  );

  const handleRetryOfflineItem = useCallback(
    async (localId: string) => {
      if (!navigator.onLine || !profile || isSyncing) return;
      const item = getOfflineQueue().find((x) => x.localId === localId);
      if (!item) return;

      setIsSyncing(true);
      try {
        if (item.type === 'INSPECTION') {
          await createInspection(item.payload, {
            uid: profile.uid,
            name: profile.displayName,
            role: profile.role,
          });
        } else {
          await createOperationalCondition(item.payload, {
            uid: profile.uid,
            name: profile.displayName,
            role: profile.role,
          });
        }
        removeOfflineItem(item.localId);
        refreshOfflineQueue();
        await loadAllData();
      } catch (err: any) {
        markOfflineItemStatus(
          item.localId,
          'conflict',
          err?.message || tr('Gagal sinkronisasi', '同步失败')
        );
        refreshOfflineQueue();
      } finally {
        setIsSyncing(false);
      }
    },
    [profile, isSyncing, loadAllData, refreshOfflineQueue, tr]
  );

  const handleDiscardOfflineItem = useCallback(
    (localId: string) => {
      removeOfflineItem(localId);
      refreshOfflineQueue();
    },
    [refreshOfflineQueue]
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      syncOfflineQueue(false);
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncOfflineQueue]);

  // Automatic idle screen saver trigger when configured by user/admin
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      profile?.status !== 'Active' ||
      idleScreenSaverMinutes <= 0 ||
      screenSaverOpen
    ) {
      return;
    }

    let timeoutId: number | undefined;
    const resetTimer = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        handleToggleSidebarMinimized(true);
        setScreenSaverOpen(true);
      }, idleScreenSaverMinutes * 60 * 1000);
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [authReady, user, profile, idleScreenSaverMinutes, screenSaverOpen, handleToggleSidebarMinimized]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="font-display font-bold text-lg text-[#102A43]">
            {tr('PROFIL DIVISI QM-GP', 'QM-GP 部门概览')}
          </div>
          <div className="text-xs text-slate-500">
            {tr('Memverifikasi sesi keamanan PT. TTRI...', '正在验证 PT. TTRI 安全登录状态...')}
          </div>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <LoginGate />;
  }

  if (profile.status === 'Suspended') {
    return (
      <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center p-6">
        <div className="max-w-md bg-white border border-red-200 rounded-xl p-6 text-center space-y-3">
          <h2 className="font-display font-bold text-lg text-red-700">
            {tr('Akun Dinonaktifkan', '账户已停用')}
          </h2>
          <p className="text-sm text-slate-600">
            {tr(
              'Status akun Anda saat ini ditangguhkan oleh Administrator Divisi QM-GP PT. TTRI.',
              '您的账户当前已被 PT. TTRI QM-GP 部门管理员暂停使用。'
            )}
          </p>
        </div>
      </div>
    );
  }

  const handleSeedDemo = async () => {
    setDataLoadError(null);
    try {
      await seedDemonstrationRecords({
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });
      await loadAllData();
    } catch (err: any) {
      setDataLoadError(
        err?.message || tr('Gagal memuat data demonstrasi.', '加载演示数据失败。')
      );
      throw err;
    }
  };

  const approvedDocs = documents.filter((d) => d.approvalStatus === 'Approved');

  return (
    <>
      <Layout
        activeModule={activeModule}
        onSelectModule={setActiveModule}
      isOnline={isOnline}
      offlineQueueItems={offlineQueueItems}
      isSyncing={isSyncing}
      onSyncOffline={() => syncOfflineQueue(true)}
      onRetryOfflineItem={handleRetryOfflineItem}
      onDiscardOfflineItem={handleDiscardOfflineItem}
      dataLoadError={dataLoadError}
      onDismissDataError={() => setDataLoadError(null)}
      onReloadData={loadAllData}
      settings={settings}
      onOpenScreenSaver={() => setScreenSaverOpen(true)}
      idleMinutes={idleScreenSaverMinutes}
      onChangeIdleMinutes={handleChangeIdleMinutes}
      sidebarMinimized={sidebarMinimized}
      onToggleSidebarMinimized={() => handleToggleSidebarMinimized()}
    >
      <Suspense fallback={<ModuleFallback />}>
        {activeModule === 'dashboard' && (
          <DashboardView
            ncrs={ncrs}
            capas={capas}
            orgMembers={orgMembers}
            inspections={inspections}
            operationalConditions={operationalConditions}
            stockpileTargets={stockpileTargets}
            documents={documents}
            products={products}
            collagePhotos={collagePhotos}
            settings={settings}
            loading={loadingData}
            isAdmin={permissions.canManageSettings}
            onNavigate={setActiveModule}
            onOpenScreenSaver={() => setScreenSaverOpen(true)}
            onOpenCollageManager={() => setCollageManagerOpen(true)}
            onOpenSafetyVideoManager={() => setSafetyVideoManagerOpen(true)}
            onRefresh={loadAllData}
          />
        )}

        {activeModule === 'inspection' && (
          <QualityInspectionView
            inspections={inspections}
            photos={photos}
            stockpileTargets={stockpileTargets}
            orgMembers={orgMembers}
            isOnline={isOnline}
            onRefresh={loadAllData}
            onOfflineQueued={refreshOfflineQueue}
            onCreateNcrFromInspection={(ins) => {
              setPrefillNcrInspection(ins);
              setActiveModule('pelanggaran');
            }}
          />
        )}

        {activeModule === 'operational' && (
          <OperationalMonitoringView
            conditions={operationalConditions}
            approvedDocs={approvedDocs}
            locations={settings?.locations}
            isOnline={isOnline}
            onRefresh={loadAllData}
            onOfflineQueued={refreshOfflineQueue}
          />
        )}

        {activeModule === 'prestasi' && (
          <NcrManagementView
            mode="prestasi"
            ncrs={ncrs}
            capas={capas}
            photos={photos}
            orgMembers={orgMembers}
            approvedDocs={approvedDocs}
            prefillInspection={null}
            onClearPrefill={() => setPrefillNcrInspection(null)}
            onRefresh={loadAllData}
            onCreateCapaFromNcr={(ncr) => {
              setPrefillCapaNcr(ncr);
              setActiveModule('capa');
            }}
          />
        )}

        {activeModule === 'pelanggaran' && (
          <NcrManagementView
            mode="pelanggaran"
            ncrs={ncrs}
            capas={capas}
            photos={photos}
            orgMembers={orgMembers}
            approvedDocs={approvedDocs}
            prefillInspection={prefillNcrInspection}
            onClearPrefill={() => setPrefillNcrInspection(null)}
            onRefresh={loadAllData}
            onCreateCapaFromNcr={(ncr) => {
              setPrefillCapaNcr(ncr);
              setActiveModule('capa');
            }}
          />
        )}

        {activeModule === 'capa' && (
          <CapaManagementView
            capas={capas}
            ncrs={ncrs}
            orgMembers={orgMembers}
            photos={photos}
            approvedDocs={approvedDocs}
            prefillNcr={prefillCapaNcr}
            onClearPrefill={() => setPrefillCapaNcr(null)}
            onRefresh={loadAllData}
          />
        )}

        {activeModule === 'gmgp_docs' && <GmgpDocumentCenterView />}

        {(activeModule === 'score_dashboard' ||
          activeModule === 'score_jenis' ||
          activeModule === 'score_penghargaan') && (
          <ScoreDashboardView
            initialTab={
              activeModule === 'score_jenis'
                ? 'jenis'
                : activeModule === 'score_penghargaan'
                ? 'penghargaan'
                : 'dashboard'
            }
            records={scoreRecords}
            orgMembers={orgMembers}
            onRefresh={loadAllData}
            onOpenScreenSaver={() => setScreenSaverOpen(true)}
            onChangeTab={(tab) => {
              if (tab === 'jenis') setActiveModule('score_jenis');
              else if (tab === 'penghargaan') setActiveModule('score_penghargaan');
              else setActiveModule('score_dashboard');
            }}
          />
        )}

        {activeModule === 'ai' && (
          <AiAssistantView
            inspections={inspections}
            operationalConditions={operationalConditions}
            ncrs={ncrs}
            capas={capas}
            documents={documents}
            orgMembers={orgMembers}
            stockpileTargets={stockpileTargets}
            scoreRecords={scoreRecords}
            products={products}
          />
        )}

        {activeModule === 'reports' && (
          <ReportsAnalyticsView
            inspections={inspections}
            operationalConditions={operationalConditions}
            ncrs={ncrs}
            capas={capas}
            documents={documents}
          />
        )}

        {activeModule === 'users' && <UserManagementView />}

        {activeModule === 'settings' && (
          <SettingsView
            products={products}
            settings={settings}
            backupPayload={{
              exportedAt: new Date().toISOString(),
              organization: 'PT. TTRI - QM-GP',
              products,
              inspections,
              operationalConditions,
              ncrs,
              capas,
              documents,
              orgMembers,
            }}
            onRefresh={loadAllData}
            onSeedDemo={handleSeedDemo}
          />
        )}

      </Suspense>
    </Layout>

    <Suspense fallback={null}>
      {screenSaverOpen && (
        <ScreenSaverMode
          open={screenSaverOpen}
          onClose={() => setScreenSaverOpen(false)}
          settings={settings}
          orgMembers={orgMembers}
          inspections={inspections}
          stockpileTargets={stockpileTargets}
          ncrs={ncrs}
          capas={capas}
          documents={documents}
          photos={photos}
          collagePhotos={collagePhotos}
          scoreRecords={scoreRecords}
          isAdmin={permissions.canManageSettings}
          canEditMading={
            permissions.canManageSettings ||
            permissions.canEvaluateInspection ||
            permissions.canPublishDocuments
          }
          onOpenCollageManager={() => setCollageManagerOpen(true)}
          onOpenSafetyVideoManager={() => setSafetyVideoManagerOpen(true)}
          onRefresh={loadAllData}
        />
      )}
    </Suspense>

    {permissions.canManageSettings && (
      <CollageManagerModal
        open={collageManagerOpen}
        photos={collagePhotos}
        onClose={() => setCollageManagerOpen(false)}
        onRefresh={async () => {
          const refreshed = await listCollagePhotos();
          setCollagePhotos(refreshed);
        }}
      />
    )}

    {permissions.canManageSettings && (
      <SafetyVideoManagerModal
        open={safetyVideoManagerOpen}
        settings={settings}
        onClose={() => setSafetyVideoManagerOpen(false)}
        onRefresh={async () => {
          const refreshed = await getSystemSettings();
          setSettings(refreshed);
        }}
      />
    )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <MainWorkspace />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
