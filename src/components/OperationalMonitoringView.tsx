import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  CloudRain,
  Sun,
  Cloud,
  Truck,
  Clock,
  Camera,
  Sparkles,
  X,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  createOperationalCondition,
  deleteCollectionRecord,
  uploadEvidencePhoto,
} from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { createClientLocalId, enqueueOfflineItem } from '../lib/offlineSync';
import {
  ACTIVE_OPERATIONAL_IMPACTS,
  OPERATIONAL_AREA_LOCATIONS,
  ORG_OPERATIONAL_GROUPS,
  STOCKPILE_SHIFT_SCHEDULE,
  detectShiftFromDateTime,
  formatCodeNumber,
  generateDocId,
  getShiftMeta,
  normalizeOperationalImpact,
  sanitizeText,
  type DeliveryCongestion,
  type InspectionAreaAvailability,
  type InspectionGroupUnit,
  type OperationalCondition,
  type OperationalImpact,
  type QualityDocument,
  type WeatherCondition,
  type WorkShift,
} from '../types/qmgp';

interface OperationalMonitoringViewProps {
  conditions: OperationalCondition[];
  approvedDocs: QualityDocument[];
  locations?: string[];
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOfflineQueued: () => void;
}

function getLocalDateTimeValue(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function OperationalMonitoringView({
  conditions,
  approvedDocs,
  isOnline,
  onRefresh,
  onOfflineQueued,
}: OperationalMonitoringViewProps) {
  const { profile, permissions, getIdToken } = useAuth();
  const {
    tr,
    weatherLabel,
    congestionLabel,
    areaAvailabilityLabel,
    operationalImpactLabel,
    locationLabel,
  } = useLanguage();
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OperationalCondition | null>(null);
  const [deleting, setDeleting] = useState(false);

  const locationOptions = OPERATIONAL_AREA_LOCATIONS;

  // Filters for table view
  const [shiftFilter, setShiftFilter] = useState<'ALL' | WorkShift>('ALL');
  const [groupFilter, setGroupFilter] = useState<'ALL' | InspectionGroupUnit>('ALL');

  // Form fields
  const [conditionNumber, setConditionNumber] = useState(() => formatCodeNumber('OPS'));
  const [recordedAt, setRecordedAt] = useState(() => getLocalDateTimeValue());
  const [shift, setShift] = useState<WorkShift>(() => detectShiftFromDateTime(getLocalDateTimeValue()));
  const [groupUnit, setGroupUnit] = useState<InspectionGroupUnit>('GRUP A');
  const [location, setLocation] = useState<string>(OPERATIONAL_AREA_LOCATIONS[0]);
  const [weather, setWeather] = useState<WeatherCondition>('Cerah');
  const [deliveryCongestion, setDeliveryCongestion] = useState<DeliveryCongestion>('Normal');
  const [areaAvailability, setAreaAvailability] = useState<InspectionAreaAvailability>('Cukup');
  const [operationalImpact, setOperationalImpact] = useState<OperationalImpact>('Tidak Ada Hambatan');
  const [remarks, setRemarks] = useState('');
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);

  useEffect(() => {
    setShift(detectShiftFromDateTime(recordedAt));
  }, [recordedAt]);

  const activeShiftMeta = useMemo(() => getShiftMeta(shift), [shift]);

  const filteredConditions = useMemo(() => {
    return conditions.filter((c) => {
      const cShift = c.shift || detectShiftFromDateTime(c.recordedAt);
      if (shiftFilter !== 'ALL' && cShift !== shiftFilter) return false;
      if (groupFilter !== 'ALL' && c.groupUnit !== groupFilter) return false;
      return true;
    });
  }, [conditions, shiftFilter, groupFilter]);

  const stats = useMemo(() => {
    const totalReports = filteredConditions.length;
    const affected = filteredConditions.filter(
      (c) => normalizeOperationalImpact(c.operationalImpact) !== 'Tidak Ada Hambatan'
    ).length;
    const rainCount = filteredConditions.filter((c) => c.weather === 'Hujan').length;
    const congestionCount = filteredConditions.filter((c) => c.deliveryCongestion !== 'Normal').length;
    return { totalReports, affected, rainCount, congestionCount };
  }, [filteredConditions]);

  const impactChartData = useMemo(() => {
    const map: Record<string, number> = {
      'Tidak Ada Hambatan': 0,
      'Pemeriksaan Terhambat': 0,
      'Inspeksi Terhenti': 0,
    };
    filteredConditions.forEach((c) => {
      const normalized = normalizeOperationalImpact(c.operationalImpact);
      map[normalized] = (map[normalized] || 0) + 1;
    });
    return Object.entries(map).map(([dampak, jumlah]) => ({
      dampak: operationalImpactLabel(dampak),
      jumlah,
    }));
  }, [filteredConditions, operationalImpactLabel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const tempId = generateDocId('ops');
      const uploadedPhotoIds: string[] = [];

      if (isOnline && photoFiles.length > 0) {
        for (const file of photoFiles.slice(0, 4)) {
          const uploaded = await uploadEvidencePhoto({
            file,
            entityType: 'OPERATIONAL',
            entityId: tempId,
            caption: `Kondisi Operasional ${conditionNumber}`,
            userId: profile.uid,
            userName: profile.displayName,
          });
          if (uploaded.id) uploadedPhotoIds.push(uploaded.id);
        }
      }

      const clientLocalId = createClientLocalId('ops');
      const payload: Omit<OperationalCondition, 'id' | 'createdAt' | 'updatedAt'> = {
        organizationId: 'PT_TTRI_QMGP',
        conditionNumber: sanitizeText(conditionNumber, 60),
        recordedAt: sanitizeText(recordedAt, 40),
        shift,
        groupUnit,
        location: sanitizeText(location, 120),
        weather,
        deliveryCongestion,
        inspectionAreaAvailability: areaAvailability,
        operationalImpact,
        delayMinutes: 0,
        remarks: sanitizeText(remarks, 1000),
        photoIds: uploadedPhotoIds,
        clientLocalId,
        recordedBy: profile.uid,
        recordedByName: profile.displayName,
      };

      if (!isOnline) {
        enqueueOfflineItem({
          localId: clientLocalId,
          type: 'OPERATIONAL',
          payload,
          queuedAt: new Date().toISOString(),
          status: 'pending',
        });
        onOfflineQueued();
        setSuccessMsg(
          photoFiles.length > 0
            ? tr(
                'Catatan kondisi operasional disimpan di antrean offline. Foto pendukung tidak ikut tersimpan saat offline.',
                '现场运行记录已存入离线队列。离线状态下暂不上传附件照片。'
              )
            : tr(
                'Catatan kondisi operasional disimpan di antrean offline.',
                '现场运行记录已存入离线队列。'
              )
        );
        setConditionNumber(formatCodeNumber('OPS'));
        setRemarks('');
        setPhotoFiles([]);
        setShowForm(false);
        return;
      }

      await createOperationalCondition(payload, {
        uid: profile.uid,
        name: profile.displayName,
        role: profile.role,
      });

      setSuccessMsg(
        tr(
          `Kondisi operasional ${payload.conditionNumber} (${activeShiftMeta.labelId} · ${groupUnit}) berhasil dicatat.`,
          `现场运行状况 ${payload.conditionNumber}（${activeShiftMeta.labelZh} · ${groupUnit}）已成功记录。`
        )
      );
      setConditionNumber(formatCodeNumber('OPS'));
      setRemarks('');
      setPhotoFiles([]);
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message || tr('Gagal mencatat kondisi operasional.', '记录现场运行状况失败。')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunDelayAi = async () => {
    setAnalyzingAi(true);
    setErrorMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          taskType: 'delay_analysis',
          userRole: profile?.role,
          documents: approvedDocs.slice(0, 6),
          payload: {
            totalRecords: filteredConditions.length,
            affectedRecords: stats.affected,
            records: filteredConditions.slice(0, 40).map((c) => ({
              conditionNumber: c.conditionNumber,
              recordedAt: c.recordedAt,
              shift: c.shift || detectShiftFromDateTime(c.recordedAt),
              groupUnit: c.groupUnit || '-',
              location: c.location,
              weather: c.weather,
              deliveryCongestion: c.deliveryCongestion,
              inspectionAreaAvailability: c.inspectionAreaAvailability,
              operationalImpact: normalizeOperationalImpact(c.operationalImpact),
              remarks: c.remarks,
            })),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || tr('Gagal menjalankan analisis AI', '执行 AI 分析失败'));
      setAiAnalysis(json.analysis);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal menghubungi asisten AI.', '连接智能助手失败。'));
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleConfirmDelete = async (reason: string) => {
    if (!deleteTarget?.id || !profile || !permissions.canDeleteRecords) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteCollectionRecord(
        'operational_conditions',
        deleteTarget.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module: 'Operational Monitoring',
          details: `Hapus ${deleteTarget.conditionNumber} (${deleteTarget.location}) — ${reason}`,
          photoIds: deleteTarget.photoIds,
        }
      );
      setSuccessMsg(
        tr(
          `Catatan kondisi ${deleteTarget.conditionNumber} berhasil dihapus.`,
          `现场运行记录 ${deleteTarget.conditionNumber} 已删除。`
        )
      );
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(
        err?.message || tr('Gagal menghapus catatan kondisi operasional.', '删除现场运行记录失败。')
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            {tr('Laporan Operasi Harian Lapangan', '现场每日运行报告')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Pencatatan hambatan cuaca, kepadatan area pengiriman, dan ketersediaan area inspeksi terpisah dari mutu produk',
              '记录天气影响、发货区拥堵状况及检验区可用性（与产品质量分开记录）'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunDelayAi}
            disabled={analyzingAi || conditions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#2563A6] text-[#2563A6] hover:bg-sky-50 text-sm font-medium disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {analyzingAi
                ? tr('Menganalisis...', '分析中...')
                : tr('Analisis AI Keterlambatan', 'AI 延误分析')}
            </span>
          </button>
          {permissions.canRecordOperational ? (
            <button
              type="button"
              onClick={() => setShowForm(!showForm)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-sm font-medium min-h-[44px] cursor-pointer"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {showForm
                  ? tr('Tutup Formulir', '关闭表单')
                  : tr('Catat Kondisi', '记录现场状况')}
              </span>
            </button>
          ) : (
            <div className="px-3 py-2 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-600 font-medium flex items-center">
              {tr(
                'Input hanya untuk Admin, Penanggung Jawab & Wakil PJ',
                '仅管理员、负责人及副负责人可填报'
              )}
            </div>
          )}
        </div>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {aiAnalysis && (
        <div className="bg-white border border-[#2563A6]/40 rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#102A43]">
              <Sparkles className="w-4 h-4 text-[#2563A6]" />
              <span>
                {tr(
                  'Analisis Faktor Keterlambatan Operasional (QM-GP AI)',
                  '运行延误因素智能分析 (QM-GP AI)'
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAiAnalysis(null)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
            {aiAnalysis}
          </div>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{tr('Total Laporan Operasi', '运行报告总数')}</div>
          <div className="font-display text-2xl font-bold text-[#102A43] tabular-nums mt-1">
            {stats.totalReports}{' '}
            <span className="text-sm font-normal">{tr('laporan', '条')}</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{tr('Inspeksi Terdampak', '受影响检验数')}</div>
          <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {stats.affected}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{tr('Faktor Cuaca Hujan', '降雨天气次数')}</div>
          <div className="font-display text-2xl font-bold text-[#2563A6] tabular-nums mt-1">
            {stats.rainCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">{tr('Area Pengiriman Padat', '发货区拥堵次数')}</div>
          <div className="font-display text-2xl font-bold text-red-700 tabular-nums mt-1">
            {stats.congestionCount}
          </div>
        </div>
      </div>

      {/* Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h3 className="font-display font-bold text-base text-[#102A43]">
            {tr('Formulir Kondisi Operasional Lapangan', '现场运行状况登记表')}
          </h3>
          {/* Shift & Group Banner */}
          <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-[#102A43]">
              <Clock className="w-4 h-4 text-[#2563A6] shrink-0" />
              <div>
                <div className="font-semibold">
                  {tr(
                    `Shift Aktif: ${activeShiftMeta.labelId} (${activeShiftMeta.hours}) · ${groupUnit}`,
                    `当前班次：${activeShiftMeta.labelZh} (${activeShiftMeta.hours}) · ${groupUnit}`
                  )}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  {tr(
                    'Shift terdeteksi otomatis dari Tanggal & Waktu. Pilih grup yang masuk pada shift tersebut.',
                    '班次根据日期与时间自动识别，请选择对应当班班组。'
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {STOCKPILE_SHIFT_SCHEDULE.map((s) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => setShift(s.code)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    shift === s.code
                      ? 'bg-[#102A43] text-white border-[#102A43]'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {tr(s.labelId.replace('Shift ', ''), s.labelZh)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Nomor Catatan', '记录编号')}
              </span>
              <input
                type="text"
                minLength={3}
                value={conditionNumber}
                onChange={(e) => setConditionNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Tanggal & Waktu', '日期与时间')}
              </span>
              <input
                type="datetime-local"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Grup Masuk (Sesuai Shift)', '当班班组（按班次）')}
              </span>
              <select
                value={groupUnit}
                onChange={(e) => setGroupUnit(e.target.value as InspectionGroupUnit)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px] font-medium"
              >
                {ORG_OPERATIONAL_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g} — {tr(activeShiftMeta.labelId, activeShiftMeta.labelZh)} ({activeShiftMeta.hours})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Lokasi Area', '作业区域')}
              </span>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('A. Kondisi Cuaca', 'A. 天气状况')}
              </span>
              <select
                value={weather}
                onChange={(e) => setWeather(e.target.value as WeatherCondition)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Cerah">{weatherLabel('Cerah')}</option>
                <option value="Mendung">{weatherLabel('Mendung')}</option>
                <option value="Hujan">{weatherLabel('Hujan')}</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('B. Kepadatan Area Pengiriman', 'B. 发货区拥堵度')}
              </span>
              <select
                value={deliveryCongestion}
                onChange={(e) => setDeliveryCongestion(e.target.value as DeliveryCongestion)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Normal">{congestionLabel('Normal')}</option>
                <option value="Padat">{congestionLabel('Padat')}</option>
                <option value="Sangat Padat">{congestionLabel('Sangat Padat')}</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('C. Ketersediaan Area Inspeksi', 'C. 检验区可用性')}
              </span>
              <select
                value={areaAvailability}
                onChange={(e) => setAreaAvailability(e.target.value as InspectionAreaAvailability)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Cukup">{areaAvailabilityLabel('Cukup')}</option>
                <option value="Terbatas">{areaAvailabilityLabel('Terbatas')}</option>
                <option value="Tidak Tersedia">{areaAvailabilityLabel('Tidak Tersedia')}</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('D. Dampak Operasional', 'D. 运行影响')}
              </span>
              <select
                value={operationalImpact}
                onChange={(e) => setOperationalImpact(e.target.value as OperationalImpact)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                {ACTIVE_OPERATIONAL_IMPACTS.map((imp) => (
                  <option key={imp} value={imp}>
                    {operationalImpactLabel(imp)}
                  </option>
                ))}
              </select>
            </label>

            <div className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                {tr('Foto Pendukung (Opsional)', '辅助照片（可选）')}
              </span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 cursor-pointer min-h-[42px]">
                <Camera className="w-4 h-4 text-slate-500" />
                <span className="truncate">
                  {photoFiles.length > 0
                    ? tr(`${photoFiles.length} foto dipilih`, `已选择 ${photoFiles.length} 张照片`)
                    : tr('Pilih foto kondisi', '选择现场照片')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setPhotoFiles(Array.from(e.target.files || []))}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              {tr('Catatan Inspektor', '检验员备注')}
            </span>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={tr(
                'Jelaskan kendala akses crane, antrean truk pengiriman, atau kondisi cuaca...',
                '请说明天车受限、发货车辆排队或天气影响等情况...'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer"
            >
              {tr('Batal', '取消')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-sm font-semibold hover:bg-[#1e5088] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? tr('Menyimpan...', '保存中...') : tr('Simpan Kondisi', '保存记录')}
            </button>
          </div>
        </form>
      )}

      {/* Chart + Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display font-bold text-sm text-[#102A43] mb-3">
            {tr('Distribusi Dampak Operasional', '运行影响分布')}
          </h3>
          {conditions.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              {tr('Belum ada data operasional', '暂无运行数据')}
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={impactChartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="dampak" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar
                    dataKey="jumlah"
                    name={tr('Laporan', '报告数')}
                    fill="#2563A6"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Quick shift & group filters */}
          <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#102A43]">
              <Users className="w-3.5 h-3.5 text-[#2563A6]" />
              <span>{tr('Riwayat Per Shift & Grup', '按班次与班组查看记录')}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value as 'ALL' | WorkShift)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">{tr('Semua Shift', '全部班次')}</option>
                {STOCKPILE_SHIFT_SCHEDULE.map((s) => (
                  <option key={s.code} value={s.code}>
                    {tr(s.labelId, s.labelZh)} ({s.hours})
                  </option>
                ))}
              </select>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value as 'ALL' | InspectionGroupUnit)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">{tr('Semua Grup', '全部班组')}</option>
                {ORG_OPERATIONAL_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{tr('Kode, Shift & Grup', '编号、班次与班组')}</th>
                  <th className="py-3 px-4">{tr('Lokasi', '区域')}</th>
                  <th className="py-3 px-4">{tr('Cuaca / Area', '天气 / 场地')}</th>
                  <th className="py-3 px-4">{tr('Dampak', '影响')}</th>
                  {permissions.canDeleteRecords && (
                    <th className="py-3 px-4 text-right">{tr('Aksi', '操作')}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredConditions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={permissions.canDeleteRecords ? 5 : 4}
                      className="py-12 text-center text-slate-500 text-sm"
                    >
                      {tr(
                        'Belum ada catatan kondisi operasional lapangan.',
                        '暂无现场运行状况记录。'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredConditions.map((c) => {
                    const rowShift = c.shift || detectShiftFromDateTime(c.recordedAt);
                    const rowShiftMeta = getShiftMeta(rowShift);
                    const normalizedImpact = normalizeOperationalImpact(c.operationalImpact);
                    const impactBadgeClass =
                      normalizedImpact === 'Inspeksi Terhenti'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : normalizedImpact === 'Pemeriksaan Terhambat'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs font-semibold text-[#102A43]">
                            {c.conditionNumber}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {(c.recordedAt || '').replace('T', ' ').slice(0, 16)}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] font-semibold text-[#102A43]">
                              {tr(rowShiftMeta.labelId, rowShiftMeta.labelZh)}
                            </span>
                            {c.groupUnit && (
                              <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700">
                                {c.groupUnit}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                          {locationLabel(c.location)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">
                          <div className="flex items-center gap-1.5 font-medium">
                            {c.weather === 'Cerah' ? (
                              <Sun className="w-3.5 h-3.5 text-amber-500" />
                            ) : c.weather === 'Mendung' ? (
                              <Cloud className="w-3.5 h-3.5 text-slate-500" />
                            ) : (
                              <CloudRain className="w-3.5 h-3.5 text-blue-600" />
                            )}
                            <span>{weatherLabel(c.weather)}</span>
                            <span>·</span>
                            <Truck className="w-3.5 h-3.5 text-slate-500" />
                            <span>{congestionLabel(c.deliveryCongestion)}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {tr('Area Inspeksi', '检验区')}: {areaAvailabilityLabel(c.inspectionAreaAvailability)}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`inline-block px-2 py-1 rounded-md border font-semibold ${impactBadgeClass}`}
                          >
                            {operationalImpactLabel(normalizedImpact)}
                          </span>
                          {c.remarks && (
                            <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                              {c.remarks}
                            </div>
                          )}
                        </td>
                        {permissions.canDeleteRecords && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {c.id && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{tr('Hapus', '删除')}</span>
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={tr('Hapus Catatan Kondisi Operasional', '删除现场运行记录')}
        itemLabel={
          deleteTarget ? `${deleteTarget.conditionNumber} · ${locationLabel(deleteTarget.location)}` : ''
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
