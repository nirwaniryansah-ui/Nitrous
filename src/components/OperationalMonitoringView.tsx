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
import {
  createOperationalCondition,
  deleteCollectionRecord,
  uploadEvidencePhoto,
} from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { createClientLocalId, enqueueOfflineItem } from '../lib/offlineSync';
import {
  DEFAULT_LOCATIONS,
  formatCodeNumber,
  generateDocId,
  sanitizeText,
  type DeliveryCongestion,
  type InspectionAreaAvailability,
  type OperationalCondition,
  type OperationalImpact,
  type QualityDocument,
  type WeatherCondition,
} from '../types/qmgp';

interface OperationalMonitoringViewProps {
  conditions: OperationalCondition[];
  approvedDocs: QualityDocument[];
  locations?: string[];
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onOfflineQueued: () => void;
}

const OPERATIONAL_AREA_LOCATIONS: string[] = [
  'PEMERIKSAAN K1',
  'PEMERIKSAAN K2',
  'PEMERIKSAAN K3',
  'PEMERIKSAAN G7',
  'PEMERIKSAAN G6',
  'PEMERIKSAAN G9',
  'PEMERIKSAAN K5',
  'PEMERIKSAAN K6',
  'PEMERIKSAAN 3F',
];

export function OperationalMonitoringView({
  conditions,
  approvedDocs,
  locations = DEFAULT_LOCATIONS,
  isOnline,
  onRefresh,
  onOfflineQueued,
}: OperationalMonitoringViewProps) {
  const { profile, permissions, getIdToken } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OperationalCondition | null>(null);
  const [deleting, setDeleting] = useState(false);

  const locationOptions = useMemo(
    () => (locations && locations.length > 0 ? locations : OPERATIONAL_AREA_LOCATIONS),
    [locations]
  );

  // Form fields
  const [conditionNumber, setConditionNumber] = useState(() => formatCodeNumber('OPS'));
  const [recordedAt, setRecordedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [location, setLocation] = useState(() => locationOptions[0] || OPERATIONAL_AREA_LOCATIONS[0]);
  const [weather, setWeather] = useState<WeatherCondition>('Cerah');
  const [deliveryCongestion, setDeliveryCongestion] = useState<DeliveryCongestion>('Normal');
  const [areaAvailability, setAreaAvailability] = useState<InspectionAreaAvailability>('Cukup');
  const [operationalImpact, setOperationalImpact] = useState<OperationalImpact>('No impact');
  const [delayMinutes, setDelayMinutes] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);

  useEffect(() => {
    if (locationOptions.length > 0 && !locationOptions.includes(location)) {
      setLocation(locationOptions[0]);
    }
  }, [locationOptions, location]);

  const stats = useMemo(() => {
    const totalDelay = conditions.reduce((acc, c) => acc + (c.delayMinutes || 0), 0);
    const affected = conditions.filter((c) => c.operationalImpact !== 'No impact').length;
    const rainCount = conditions.filter((c) => c.weather === 'Hujan').length;
    const congestionCount = conditions.filter((c) => c.deliveryCongestion !== 'Normal').length;
    return { totalDelay, affected, rainCount, congestionCount };
  }, [conditions]);

  const impactChartData = useMemo(() => {
    const map: Record<string, number> = {
      'Inspection delayed': 0,
      'Inspection postponed': 0,
      'Inspection interrupted': 0,
      'No impact': 0,
    };
    conditions.forEach((c) => {
      map[c.operationalImpact] = (map[c.operationalImpact] || 0) + 1;
    });
    return Object.entries(map).map(([dampak, jumlah]) => ({ dampak, jumlah }));
  }, [conditions]);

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
        location: sanitizeText(location, 120),
        weather,
        deliveryCongestion,
        inspectionAreaAvailability: areaAvailability,
        operationalImpact,
        delayMinutes: Math.max(0, Number(delayMinutes) || 0),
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
            ? 'Catatan kondisi operasional disimpan di antrean offline. Foto pendukung tidak ikut tersimpan saat offline.'
            : 'Catatan kondisi operasional disimpan di antrean offline.'
        );
        setConditionNumber(formatCodeNumber('OPS'));
        setDelayMinutes('0');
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

      setSuccessMsg(`Kondisi operasional ${payload.conditionNumber} berhasil dicatat.`);
      setConditionNumber(formatCodeNumber('OPS'));
      setDelayMinutes('0');
      setRemarks('');
      setPhotoFiles([]);
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mencatat kondisi operasional.');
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
            totalRecords: conditions.length,
            totalDelayMinutes: stats.totalDelay,
            records: conditions.slice(0, 40).map((c) => ({
              conditionNumber: c.conditionNumber,
              recordedAt: c.recordedAt,
              location: c.location,
              weather: c.weather,
              deliveryCongestion: c.deliveryCongestion,
              inspectionAreaAvailability: c.inspectionAreaAvailability,
              operationalImpact: c.operationalImpact,
              delayMinutes: c.delayMinutes,
              remarks: c.remarks,
            })),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menjalankan analisis AI');
      setAiAnalysis(json.analysis);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghubungi asisten AI.');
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
      setSuccessMsg(`Catatan kondisi ${deleteTarget.conditionNumber} berhasil dihapus.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus catatan kondisi operasional.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            Pemantauan Kondisi Operasional Lapangan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pencatatan hambatan cuaca, kepadatan area pengiriman, dan ketersediaan area inspeksi terpisah dari mutu produk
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
            <span>{analyzingAi ? 'Menganalisis...' : 'Analisis AI Keterlambatan'}</span>
          </button>
          {permissions.canRecordOperational && (
            <button
              type="button"
              onClick={() => setShowForm(!showForm)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] hover:bg-[#1a3a5c] text-white text-sm font-medium min-h-[44px] cursor-pointer"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showForm ? 'Tutup Formulir' : 'Catat Kondisi'}</span>
            </button>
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
              <span>Analisis Faktor Keterlambatan Operasional (QM-GP AI)</span>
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
          <div className="text-xs text-slate-500">Total Durasi Delay</div>
          <div className="font-display text-2xl font-bold text-[#102A43] tabular-nums mt-1">
            {stats.totalDelay} <span className="text-sm font-normal">menit</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Inspeksi Terdampak</div>
          <div className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {stats.affected}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Faktor Cuaca Hujan</div>
          <div className="font-display text-2xl font-bold text-[#2563A6] tabular-nums mt-1">
            {stats.rainCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Area Pengiriman Padat</div>
          <div className="font-display text-2xl font-bold text-red-700 tabular-nums mt-1">
            {stats.congestionCount}
          </div>
        </div>
      </div>

      {/* Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h3 className="font-display font-bold text-base text-[#102A43]">
            Formulir Kondisi Operasional Lapangan
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Nomor Catatan</span>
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
              <span className="block text-xs font-medium text-slate-600 mb-1">Tanggal & Waktu</span>
              <input
                type="datetime-local"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Lokasi Area</span>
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
              <span className="block text-xs font-medium text-slate-600 mb-1">A. Kondisi Cuaca</span>
              <select
                value={weather}
                onChange={(e) => setWeather(e.target.value as WeatherCondition)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Cerah">Cerah</option>
                <option value="Mendung">Mendung</option>
                <option value="Hujan">Hujan</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">B. Kepadatan Area Pengiriman</span>
              <select
                value={deliveryCongestion}
                onChange={(e) => setDeliveryCongestion(e.target.value as DeliveryCongestion)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Normal">Normal</option>
                <option value="Padat">Padat</option>
                <option value="Sangat Padat">Sangat Padat</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">C. Ketersediaan Area Inspeksi</span>
              <select
                value={areaAvailability}
                onChange={(e) => setAreaAvailability(e.target.value as InspectionAreaAvailability)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Cukup">Cukup</option>
                <option value="Terbatas">Terbatas</option>
                <option value="Tidak Tersedia">Tidak Tersedia</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">D. Dampak Operasional</span>
              <select
                value={operationalImpact}
                onChange={(e) => setOperationalImpact(e.target.value as OperationalImpact)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="No impact">No impact</option>
                <option value="Inspection delayed">Inspection delayed</option>
                <option value="Inspection postponed">Inspection postponed</option>
                <option value="Inspection interrupted">Inspection interrupted</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Durasi Keterlambatan (Menit)</span>
              <input
                type="number"
                min="0"
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
              />
            </label>

            <div className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Foto Pendukung (Opsional)</span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 cursor-pointer min-h-[42px]">
                <Camera className="w-4 h-4 text-slate-500" />
                <span className="truncate">
                  {photoFiles.length > 0 ? `${photoFiles.length} foto dipilih` : 'Pilih foto kondisi'}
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
            <span className="block text-xs font-medium text-slate-600 mb-1">Catatan Inspektor</span>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Jelaskan kendala akses crane, antrean truk pengiriman, atau kondisi cuaca..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-sm font-semibold hover:bg-[#1e5088] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Kondisi'}
            </button>
          </div>
        </form>
      )}

      {/* Chart + Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="font-display font-bold text-sm text-[#102A43] mb-3">
            Distribusi Dampak Operasional
          </h3>
          {conditions.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              Belum ada data operasional
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={impactChartData} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="dampak" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="jumlah" name="Laporan" fill="#2563A6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Kode & Waktu</th>
                  <th className="py-3 px-4">Lokasi</th>
                  <th className="py-3 px-4">Cuaca / Area</th>
                  <th className="py-3 px-4">Dampak</th>
                  <th className="py-3 px-4 text-right">Delay</th>
                  {permissions.canDeleteRecords && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {conditions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={permissions.canDeleteRecords ? 6 : 5}
                      className="py-12 text-center text-slate-500 text-sm"
                    >
                      Belum ada catatan kondisi operasional lapangan.
                    </td>
                  </tr>
                ) : (
                  conditions.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-semibold text-[#102A43]">
                          {c.conditionNumber}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {(c.recordedAt || '').replace('T', ' ').slice(0, 16)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{c.location}</td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        <div className="flex items-center gap-1.5 font-medium">
                          {c.weather === 'Cerah' ? (
                            <Sun className="w-3.5 h-3.5 text-amber-500" />
                          ) : c.weather === 'Mendung' ? (
                            <Cloud className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <CloudRain className="w-3.5 h-3.5 text-blue-600" />
                          )}
                          <span>{c.weather}</span>
                          <span>·</span>
                          <Truck className="w-3.5 h-3.5 text-slate-500" />
                          <span>{c.deliveryCongestion}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Area Inspeksi: {c.inspectionAreaAvailability}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-800">
                        {c.operationalImpact}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {c.delayMinutes} mnt
                        </span>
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
                              <span>Hapus</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Kondisi Operasional"
        itemLabel={
          deleteTarget ? `${deleteTarget.conditionNumber} · ${deleteTarget.location}` : ''
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
