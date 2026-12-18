import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginGate } from './components/LoginGate';
import { Layout, type NavModuleId } from './components/Layout';
import {
  createInspection,
  createOperationalCondition,
  getSystemSettings,
  listAllPhotos,
  listAudits,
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
import {
  getOfflineQueue,
  markOfflineItemStatus,
  removeOfflineItem,
  type OfflineQueueItem,
} from './lib/offlineSync';
import type {
  AuditRecord,
  CapaRecord,
  InspectionPhoto,
  InspectionRecord,
  NcrRecord,
  OperationalCondition,
  OrgMember,
  ProductMaster,
  QualityDocument,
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
const AuditManagementView = lazy(() =>
  import('./components/AuditManagementView').then((m) => ({ default: m.AuditManagementView }))
);
const DocumentManagementView = lazy(() =>
  import('./components/DocumentManagementView').then((m) => ({
    default: m.DocumentManagementView,
  }))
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
  return (
    <div className="bg-white/95 border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
      Memuat modul aplikasi...
    </div>
  );
}

function MainWorkspace() {
  const { authReady, user, profile, permissions } = useAuth();
  const [activeModule, setActiveModule] = useState<NavModuleId>('dashboard');

  const [inspections, setInspections] = useState<InspectionRecord[]>([]);
  const [operationalConditions, setOperationalConditions] = useState<OperationalCondition[]>([]);
  const [ncrs, setNcrs] = useState<NcrRecord[]>([]);
  const [capas, setCapas] = useState<CapaRecord[]>([]);
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [documents, setDocuments] = useState<QualityDocument[]>([]);
  const [products, setProducts] = useState<ProductMaster[]>([]);
  const [photos, setPhotos] = useState<InspectionPhoto[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [stockpileTargets, setStockpileTargets] = useState<StockpileTarget[]>([]);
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
  const [idleScreenSaverMinutes, setIdleScreenSaverMinutes] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('qmgp_idle_screensaver_min_v1');
      const val = Number(raw);
      return [0, 2, 5, 10].includes(val) ? val : 0;
    } catch {
      return 0;
    }
  });

  const refreshOfflineQueue = useCallback(() => {
    setOfflineQueueItems(getOfflineQueue());
  }, []);

  const handleChangeIdleMinutes = useCallback((mins: number) => {
    setIdleScreenSaverMinutes(mins);
    try {
      localStorage.setItem('qmgp_idle_screensaver_min_v1', String(mins));
    } catch {
      // ignore storage quota errors
    }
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
        { label: 'Audit Mutu', run: listAudits() },
        { label: 'Dokumen Mutu', run: listDocuments() },
        { label: 'Master Produk', run: listProducts() },
        { label: 'Foto Dokumentasi', run: listAllPhotos() },
        { label: 'Struktur Organisasi', run: listOrgMembers() },
        { label: 'Target Stockpile', run: listStockpileTargets() },
        { label: 'Pengaturan Sistem', run: getSystemSettings() },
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
      pick<AuditRecord[]>(4, setAudits);
      pick<QualityDocument[]>(5, setDocuments);
      pick<ProductMaster[]>(6, setProducts);
      pick<InspectionPhoto[]>(7, setPhotos);
      pick<OrgMember[]>(8, setOrgMembers);
      pick<StockpileTarget[]>(9, setStockpileTargets);
      pick<SystemSettings | null>(10, setSettings);

      if (failedLabels.length > 0) {
        setDataLoadError(
          `Sebagian data gagal dimuat (${failedLabels.join(', ')}). Periksa koneksi atau indeks Firestore lalu coba muat ulang.`
        );
      }
    } catch (err: any) {
      setDataLoadError(err?.message || 'Gagal memuat data workspace dari Firestore.');
    } finally {
      setLoadingData(false);
    }
  }, [authReady, user, profile]);

  useEffect(() => {
    if (authReady && user && profile?.status === 'Active') {
      loadAllData();
      const unsubSettings = subscribeSystemSettings((liveSettings) => {
        setSettings(liveSettings);
      });
      return () => {
        unsubSettings();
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
            markOfflineItemStatus(item.localId, 'conflict', err?.message || 'Gagal sinkronisasi');
          }
        }
        refreshOfflineQueue();
        await loadAllData();
      } finally {
        setIsSyncing(false);
      }
    },
    [profile, isSyncing, loadAllData, refreshOfflineQueue]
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
        markOfflineItemStatus(item.localId, 'conflict', err?.message || 'Gagal sinkronisasi');
        refreshOfflineQueue();
      } finally {
        setIsSyncing(false);
      }
    },
    [profile, isSyncing, loadAllData, refreshOfflineQueue]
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
  }, [authReady, user, profile, idleScreenSaverMinutes, screenSaverOpen]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="font-display font-bold text-lg text-[#102A43]">
            PROFIL DIVISI QM-GP
          </div>
          <div className="text-xs text-slate-500">Memverifikasi sesi keamanan PT. TTRI...</div>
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
          <h2 className="font-display font-bold text-lg text-red-700">Akun Dinonaktifkan</h2>
          <p className="text-sm text-slate-600">
            Status akun Anda saat ini ditangguhkan oleh Administrator Divisi QM-GP PT. TTRI.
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
      setDataLoadError(err?.message || 'Gagal memuat data demonstrasi.');
      throw err;
    }
  };

  const approvedDocs = documents.filter((d) => d.approvalStatus === 'Approved');

  return (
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
    >
      <Suspense fallback={<ModuleFallback />}>
        {activeModule === 'dashboard' && (
          <DashboardView
            ncrs={ncrs}
            capas={capas}
            orgMembers={orgMembers}
            settings={settings}
            loading={loadingData}
            isAdmin={permissions.canManageSettings}
            onNavigate={setActiveModule}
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
              setActiveModule('ncr');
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

        {activeModule === 'ncr' && (
          <NcrManagementView
            ncrs={ncrs}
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
            approvedDocs={approvedDocs}
            prefillNcr={prefillCapaNcr}
            onClearPrefill={() => setPrefillCapaNcr(null)}
            onRefresh={loadAllData}
          />
        )}

        {activeModule === 'audit' && (
          <AuditManagementView audits={audits} onRefresh={loadAllData} />
        )}

        {activeModule === 'documents' && (
          <DocumentManagementView documents={documents} onRefresh={loadAllData} />
        )}

        {activeModule === 'ai' && (
          <AiAssistantView
            inspections={inspections}
            operationalConditions={operationalConditions}
            ncrs={ncrs}
            capas={capas}
            documents={documents}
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
              audits,
              documents,
              orgMembers,
            }}
            onRefresh={loadAllData}
            onSeedDemo={handleSeedDemo}
          />
        )}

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
            canEditMading={permissions.canManageSettings || permissions.canEvaluateInspection}
            onRefresh={loadAllData}
          />
        )}
      </Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MainWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
