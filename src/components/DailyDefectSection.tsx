import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  ImagePlus,
  ShieldCheck,
  CheckCircle2,
  Clock,
  X,
  Eye,
  Download,
  AlertTriangle,
  FileImage,
  Search,
  Lock,
  FileSpreadsheet,
  FileDown,
  ArrowUpDown,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { AutoText } from './AutoText';
import {
  createDailyDefect,
  deleteDailyDefect,
  listAllInspectionDefectPhotos,
  listDailyDefects,
  prepareEvidenceImageDataUrl,
  uploadEvidencePhoto,
  verifyDailyDefect,
} from '../lib/dbService';
import {
  exportDailyDefectsToExcel,
  exportDailyDefectsToPdf,
  sortDefectsByInputSequence,
  type DefectExportScope,
} from '../lib/exportDailyDefects';
import {
  DEFECT_KINDS,
  DEFAULT_LOCATIONS,
  MAX_DEFECTS_PER_LEVEL,
  ORG_OPERATIONAL_GROUPS,
  STOCKPILE_SHIFT_SCHEDULE,
  extractDefectIdFromDescription,
  generateDocId,
  resolveDisplayDefectId,
  sanitizeText,
  type DailyDefectEntry,
  type DefectKind,
  type DefectSeverityLevel,
  type InspectionGroupUnit,
  type InspectionPhoto,
  type WorkShift,
} from '../types/qmgp';

export interface PendingDefectRow {
  localId: string;
  level: DefectSeverityLevel;
  date: string;
  location: string;
  customLocation: string;
  inspectorName: string;
  steelCode: string;
  defectKind: DefectKind;
  description: string;
  file?: File;
  preview?: string;
  compressedDataUrl?: string;
  photoProcessing?: boolean;
  photoError?: string;
}

export function createEmptyDefectRow(
  level: DefectSeverityLevel,
  defaultDate: string,
  defaultInspector: string
): PendingDefectRow {
  return {
    localId: generateDocId('row'),
    level,
    date: defaultDate,
    location: DEFAULT_LOCATIONS[0] || 'PEMERIKSAAN K1',
    customLocation: '',
    inspectorName: defaultInspector,
    steelCode: '',
    defectKind: 'Cacat Permukaan',
    description: '',
  };
}

export function resolveRowLocation(row: PendingDefectRow): string {
  if (row.location === '__CUSTOM__') {
    return sanitizeText(row.customLocation, 120) || 'Lainnya';
  }
  return sanitizeText(row.location, 120);
}

export function revokeDefectRowPreviews(rows: PendingDefectRow[]) {
  rows.forEach((r) => {
    if (r.preview && r.preview.startsWith('blob:')) URL.revokeObjectURL(r.preview);
  });
}

export function getDefectLevelStyle(level: DefectSeverityLevel) {
  if (level === 'H') {
    return {
      border: 'border-red-200',
      bg: 'bg-red-50/40',
      headerText: 'text-red-900',
      subText: 'text-red-700',
      badge: 'bg-red-100 text-red-800 border-red-300',
      button: 'border-red-300 text-red-900 hover:bg-red-50',
      verifierBadge: 'bg-red-50 text-red-800 border-red-200',
      labelId: 'H - Tingkat Parah (Berat)',
      labelZh: 'H - 严重缺陷（重度）',
      shortId: 'H · Parah',
      shortZh: 'H · 严重',
      verifierId: 'Wajib Verifikasi Supervisor',
      verifierZh: '须由主管（Supervisor）核验',
    };
  }
  if (level === 'M') {
    return {
      border: 'border-amber-200',
      bg: 'bg-amber-50/40',
      headerText: 'text-amber-900',
      subText: 'text-amber-800',
      badge: 'bg-amber-100 text-amber-800 border-amber-300',
      button: 'border-amber-300 text-amber-900 hover:bg-amber-50',
      verifierBadge: 'bg-amber-50 text-amber-900 border-amber-200',
      labelId: 'M - Tingkat Sedang',
      labelZh: 'M - 中度缺陷',
      shortId: 'M · Sedang',
      shortZh: 'M · 中度',
      verifierId: 'Wajib Verifikasi PJ / Wakil PJ',
      verifierZh: '须由负责人 / 副负责人核验',
    };
  }
  return {
    border: 'border-sky-200',
    bg: 'bg-sky-50/40',
    headerText: 'text-[#102A43]',
    subText: 'text-slate-600',
    badge: 'bg-sky-100 text-[#102A43] border-sky-300',
    button: 'border-[#2563A6]/40 text-[#102A43] hover:bg-sky-50',
    verifierBadge: 'bg-sky-50 text-[#102A43] border-sky-200',
    labelId: 'L - Tingkat Menengah / Ringan',
    labelZh: 'L - 轻微 / 一般缺陷',
    shortId: 'L · Ringan',
    shortZh: 'L · 轻微',
    verifierId: 'Wajib Verifikasi PJ / Wakil PJ',
    verifierZh: '须由负责人 / 副负责人核验',
  };
}

export function defectKindLabel(kind: DefectKind, tr: (id: string, zh: string) => string): string {
  return kind === 'Cacat Bentuk'
    ? tr('Cacat Bentuk', '形状缺陷')
    : tr('Cacat Permukaan', '表面缺陷');
}

interface DefectLevelEditorProps {
  level: DefectSeverityLevel;
  rows: PendingDefectRow[];
  onChange: React.Dispatch<React.SetStateAction<PendingDefectRow[]>>;
  defaultDate: string;
  defaultInspector: string;
  sectionIndex?: number;
  countValue?: string;
  onCountChange?: (value: string) => void;
  notesValue?: string;
  onNotesChange?: (value: string) => void;
  compact?: boolean;
}

export function DefectLevelEditor({
  level,
  rows,
  onChange,
  defaultDate,
  defaultInspector,
  sectionIndex,
  countValue,
  onCountChange,
  notesValue,
  onNotesChange,
  compact = false,
}: DefectLevelEditorProps) {
  const { tr, locationLabel } = useLanguage();
  const style = getDefectLevelStyle(level);

  const handleAddRow = () => {
    onChange((prev) => {
      if (prev.length >= MAX_DEFECTS_PER_LEVEL) return prev;
      return [...prev, createEmptyDefectRow(level, defaultDate, defaultInspector)];
    });
  };

  const handleRemoveRow = (localId: string) => {
    onChange((prev) => {
      const target = prev.find((r) => r.localId === localId);
      if (target?.preview && target.preview.startsWith('blob:')) {
        URL.revokeObjectURL(target.preview);
      }
      return prev.filter((r) => r.localId !== localId);
    });
  };

  const updateRow = (localId: string, patch: Partial<PendingDefectRow>) => {
    onChange((prev) => prev.map((r) => (r.localId === localId ? { ...r, ...patch } : r)));
  };

  const compressRowPhoto = async (localId: string, file: File, tempBlobUrl: string) => {
    try {
      // Decode & compress immediately while Android Chrome content:// read permission is still fresh
      const compressedDataUrl = await prepareEvidenceImageDataUrl(file);
      onChange((prev) => {
        const exists = prev.some((r) => r.localId === localId && r.file === file);
        if (!exists) {
          if (tempBlobUrl.startsWith('blob:')) URL.revokeObjectURL(tempBlobUrl);
          return prev;
        }
        return prev.map((r) => {
          if (r.localId !== localId || r.file !== file) return r;
          if (r.preview && r.preview.startsWith('blob:')) URL.revokeObjectURL(r.preview);
          return {
            ...r,
            preview: compressedDataUrl,
            compressedDataUrl,
            photoProcessing: false,
            photoError: undefined,
          };
        });
      });
    } catch (err: any) {
      if (tempBlobUrl.startsWith('blob:')) URL.revokeObjectURL(tempBlobUrl);
      const errMsg =
        err?.message ||
        tr(
          'Gagal membaca file gambar. Pilih ulang foto JPG/PNG dari galeri.',
          '无法读取图片文件，请从相册重新选择 JPG/PNG 照片。'
        );
      onChange((prev) =>
        prev.map((r) =>
          r.localId === localId && r.file === file
            ? {
                ...r,
                file: undefined,
                preview: undefined,
                compressedDataUrl: undefined,
                photoProcessing: false,
                photoError: errMsg,
              }
            : r
        )
      );
    }
  };

  const handleSinglePhoto = (localId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const tempBlobUrl = URL.createObjectURL(file);
    onChange((prev) =>
      prev.map((r) => {
        if (r.localId !== localId) return r;
        if (r.preview && r.preview.startsWith('blob:')) URL.revokeObjectURL(r.preview);
        return {
          ...r,
          file,
          preview: tempBlobUrl,
          compressedDataUrl: undefined,
          photoProcessing: true,
          photoError: undefined,
        };
      })
    );
    void compressRowPhoto(localId, file, tempBlobUrl);
  };

  const handleBulkAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const remaining = MAX_DEFECTS_PER_LEVEL - rows.length;
    if (remaining <= 0) return;

    const batch = files.slice(0, remaining).map((file) => {
      const tempBlobUrl = URL.createObjectURL(file);
      const row: PendingDefectRow = {
        ...createEmptyDefectRow(level, defaultDate, defaultInspector),
        file,
        preview: tempBlobUrl,
        photoProcessing: true,
      };
      return { row, file, tempBlobUrl };
    });

    onChange((prev) => {
      const allowed = MAX_DEFECTS_PER_LEVEL - prev.length;
      if (allowed <= 0) {
        batch.forEach((b) => URL.revokeObjectURL(b.tempBlobUrl));
        return prev;
      }
      return [...prev, ...batch.slice(0, allowed).map((b) => b.row)];
    });

    // Compress sequentially to avoid memory spikes on Android devices
    for (const item of batch) {
      await compressRowPhoto(item.row.localId, item.file, item.tempBlobUrl);
    }
  };

  return (
    <div className={`p-4 rounded-xl border ${style.border} ${style.bg} space-y-4`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className={`text-sm font-bold ${style.headerText}`}>
              {sectionIndex ? `${sectionIndex}. ` : ''}
              {tr(`Cacat Tingkat ${style.labelId}`, `缺陷等级 ${style.labelZh}`)}
            </h4>
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${style.verifierBadge}`}>
              <ShieldCheck className="w-3 h-3" />
              <span>{tr(style.verifierId, style.verifierZh)}</span>
            </span>
          </div>
          <p className={`text-xs ${style.subText}`}>
            {tr(
              `Maksimal ${MAX_DEFECTS_PER_LEVEL} cacat pada bagian ini. Setiap cacat dilengkapi Tanggal, Lokasi, Inspektor, Kode Baja, Jenis (Cacat Bentuk / Cacat Permukaan), keterangan & foto dari galeri atau dokumen.`,
              `此等级最多可添加 ${MAX_DEFECTS_PER_LEVEL} 条缺陷记录。每条包含日期、地点、检验员、钢材编号、类型（形状缺陷/表面缺陷）、说明及相册/文件照片。`
            )}
          </p>
        </div>
        <div className="text-xs font-mono font-bold text-slate-700 whitespace-nowrap">
          {rows.length} / {MAX_DEFECTS_PER_LEVEL} {tr('cacat', '条')}
        </div>
      </div>

      {/* Summary numeric/note inputs (only in main daily inspection form) */}
      {!compact && onCountChange && onNotesChange && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              {tr(`Total Jumlah Cacat (${level})`, `缺陷总数 (${level})`)}
            </span>
            <input
              type="number"
              min="0"
              step="1"
              value={countValue}
              onChange={(e) => onCountChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums min-h-[42px]"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              {tr(`Ringkasan / Catatan Umum (${level})`, `一般说明/备注 (${level})`)}
            </span>
            <input
              type="text"
              value={notesValue}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder={tr(
                `Ringkasan temuan cacat tingkat ${level}...`,
                `概述发现的 ${level} 级缺陷情况...`
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
            />
          </label>
        </div>
      )}

      {/* Action Buttons: add blank row OR batch add photos from gallery / documents */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleAddRow}
          disabled={rows.length >= MAX_DEFECTS_PER_LEVEL}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border bg-white text-xs font-semibold min-h-[40px] disabled:opacity-50 cursor-pointer ${style.button}`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            {tr(
              `Tambah Form Cacat ${level} (${rows.length}/${MAX_DEFECTS_PER_LEVEL})`,
              `新增 ${level} 级缺陷表单 (${rows.length}/${MAX_DEFECTS_PER_LEVEL})`
            )}
          </span>
        </button>

        <label
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border bg-white text-xs font-semibold min-h-[40px] ${
            rows.length >= MAX_DEFECTS_PER_LEVEL
              ? 'opacity-50 pointer-events-none'
              : 'cursor-pointer'
          } ${style.button}`}
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>
            {tr(
              'Tambah Foto dari Galeri / Dokumen',
              '从相册 / 文件批量添加照片'
            )}
          </span>
          {/* NO capture attribute so mobile & desktop users can pick from Gallery, Files/Documents, or Camera */}
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleBulkAddPhotos}
            className="hidden"
          />
        </label>
      </div>

      {/* Individual structured defect cards */}
      {rows.length > 0 && (
        <div className="space-y-3">
          {rows.map((row, idx) => (
            <div
              key={row.localId}
              className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded border text-[11px] font-bold font-mono ${style.badge}`}>
                    {level} #{idx + 1}
                  </span>
                  <span className="text-xs font-semibold text-[#102A43]">
                    {defectKindLabel(row.defectKind, tr)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveRow(row.localId)}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800 px-2 py-1 rounded hover:bg-red-50 cursor-pointer"
                  aria-label={tr('Hapus cacat', '删除缺陷')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('Hapus', '删除')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* 1. Tanggal */}
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    1. {tr('Tanggal', '日期')} *
                  </span>
                  <input
                    type="date"
                    value={row.date}
                    onChange={(e) => updateRow(row.localId, { date: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
                  />
                </label>

                {/* 2. Lokasi */}
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    2. {tr('Lokasi', '地点')} *
                  </span>
                  <select
                    value={row.location}
                    onChange={(e) => updateRow(row.localId, { location: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
                  >
                    {DEFAULT_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {locationLabel(loc)}
                      </option>
                    ))}
                    <option value="__CUSTOM__">{tr('Lokasi Lainnya...', '其他地点...')}</option>
                  </select>
                  {row.location === '__CUSTOM__' && (
                    <input
                      type="text"
                      value={row.customLocation}
                      onChange={(e) => updateRow(row.localId, { customLocation: e.target.value })}
                      placeholder={tr('Ketik nama lokasi...', '输入地点名称...')}
                      className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  )}
                </label>

                {/* 3. Inspektor */}
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    3. {tr('Inspektor', '检验员')} *
                  </span>
                  <input
                    type="text"
                    value={row.inspectorName}
                    onChange={(e) => updateRow(row.localId, { inspectorName: e.target.value })}
                    placeholder={tr('Nama inspektor', '输入检验员姓名')}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
                  />
                </label>

                {/* 4. Kode Baja */}
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    4. {tr('Kode Baja', '钢材编号')}
                  </span>
                  <input
                    type="text"
                    maxLength={80}
                    value={row.steelCode}
                    onChange={(e) => updateRow(row.localId, { steelCode: e.target.value })}
                    placeholder={tr('Contoh: Q235B / SS400', '例如：Q235B / SS400')}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white font-mono min-h-[38px]"
                  />
                </label>

                {/* 5. Jenis Cacat */}
                <label className="block">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    5. {tr('Jenis Cacat', '缺陷类型')} *
                  </span>
                  <select
                    value={row.defectKind}
                    onChange={(e) =>
                      updateRow(row.localId, { defectKind: e.target.value as DefectKind })
                    }
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px] font-medium text-[#102A43]"
                  >
                    {DEFECT_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {defectKindLabel(kind, tr)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
                {/* 4b. Keterangan / Uraian Cacat */}
                <label className="block md:col-span-2">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {tr('Cacat / Uraian Keterangan Cacat', '缺陷说明 / 具体描述')} *
                  </span>
                  <input
                    type="text"
                    value={row.description}
                    onChange={(e) => updateRow(row.localId, { description: e.target.value })}
                    placeholder={
                      row.defectKind === 'Cacat Bentuk'
                        ? tr(
                            'Contoh: D19 H NW ABCGHI 4C TC (bengkok, tidak simetris...)',
                            '例如：D19 H NW ABCGHI 4C TC（弯曲、不对称...）'
                          )
                        : tr(
                            'Contoh: D19 H NW ABCGHI 4C TC (retak, goresan, karat...)',
                            '例如：D19 H NW ABCGHI 4C TC（裂纹、划痕、锈蚀...）'
                          )
                    }
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
                  />
                  {extractDefectIdFromDescription(row.description) && (
                    <div className="mt-1 text-[11px] text-[#2563A6] font-medium">
                      {tr('ID Cacat otomatis:', '自动识别缺陷编号：')}{' '}
                      <span className="font-mono font-bold text-[#102A43]">
                        {extractDefectIdFromDescription(row.description)}
                      </span>
                    </div>
                  )}
                </label>

                {/* Photo upload from gallery / documents */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    {tr('Foto Kecacatan (Galeri / Dokumen)', '缺陷照片（相册/文件）')}
                  </span>
                  {row.preview ? (
                    <div className="flex items-center gap-2.5 p-1.5 rounded-lg border border-slate-200 bg-slate-50">
                      <img
                        src={row.preview}
                        alt={row.file?.name || 'defect'}
                        className="w-14 h-14 object-cover rounded border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[11px] text-slate-700 truncate font-medium">
                          {row.file?.name}
                        </div>
                        {row.photoProcessing ? (
                          <div className="inline-flex items-center gap-1 text-[11px] text-[#2563A6] font-medium">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{tr('Memproses foto...', '正在处理照片...')}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] text-[#2563A6] font-semibold hover:underline cursor-pointer">
                              {tr('Ganti', '更换')}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleSinglePhoto(row.localId, e)}
                                className="hidden"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                if (row.preview && row.preview.startsWith('blob:')) {
                                  URL.revokeObjectURL(row.preview);
                                }
                                updateRow(row.localId, {
                                  file: undefined,
                                  preview: undefined,
                                  compressedDataUrl: undefined,
                                  photoProcessing: false,
                                  photoError: undefined,
                                });
                              }}
                              className="text-[11px] text-red-600 font-semibold hover:underline cursor-pointer"
                            >
                              {tr('Hapus', '移除')}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-[#2563A6] hover:bg-sky-50/40 text-xs text-slate-700 font-medium min-h-[38px] cursor-pointer">
                      <FileImage className="w-4 h-4 text-[#2563A6]" />
                      <span>{tr('Pilih Galeri / Dokumen', '选择相册 / 文件')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleSinglePhoto(row.localId, e)}
                        className="hidden"
                      />
                    </label>
                  )}
                  {row.photoError && (
                    <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                      {row.photoError}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface DailyDefectInputModalProps {
  open: boolean;
  isOnline: boolean;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

export function DailyDefectInputModal({
  open,
  isOnline,
  onClose,
  onSaved,
}: DailyDefectInputModalProps) {
  const { profile } = useAuth();
  const { tr, groupUnitLabel } = useLanguage();

  const today = useMemo(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }, []);

  const defaultShift = useMemo<WorkShift>(() => {
    const hour = new Date().getHours();
    if (hour >= 8 && hour < 16) return 'PAGI';
    if (hour >= 16 && hour < 24) return 'SORE';
    return 'MALAM';
  }, []);

  const [activeTab, setActiveTab] = useState<DefectSeverityLevel>('H');
  const [groupUnit, setGroupUnit] = useState<InspectionGroupUnit>('GRUP A');
  const [shift, setShift] = useState<WorkShift>(defaultShift);
  const [rowsH, setRowsH] = useState<PendingDefectRow[]>([]);
  const [rowsM, setRowsM] = useState<PendingDefectRow[]>([]);
  const [rowsL, setRowsL] = useState<PendingDefectRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const totalCount = rowsH.length + rowsM.length + rowsL.length;
  const hasProcessingPhotos = [...rowsH, ...rowsM, ...rowsL].some((r) => r.photoProcessing);
  const defaultInspector = profile?.displayName || '';

  const handleClose = () => {
    if (submitting) return;
    revokeDefectRowPreviews(rowsH);
    revokeDefectRowPreviews(rowsM);
    revokeDefectRowPreviews(rowsL);
    setRowsH([]);
    setRowsM([]);
    setRowsL([]);
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);

    if (!isOnline) {
      setError(
        tr(
          'Pengisian cacat harian dengan foto memerlukan koneksi internet aktif.',
          '填报每日缺陷及照片需要保持网络连接。'
        )
      );
      return;
    }

    const allRows = [...rowsH, ...rowsM, ...rowsL];
    if (allRows.length === 0) {
      setError(
        tr(
          'Tambahkan minimal 1 data cacat pada tingkat H, M, atau L sebelum menyimpan.',
          '保存前请至少在 H、M 或 L 等级中添加 1 条缺陷记录。'
        )
      );
      return;
    }

    if (allRows.some((r) => r.photoProcessing)) {
      setError(
        tr(
          'Tunggu sebentar, foto sedang diproses sebelum menyimpan.',
          '照片正在处理中，请稍候再保存。'
        )
      );
      return;
    }

    for (const row of allRows) {
      const loc = resolveRowLocation(row);
      if (!row.date || !loc || !row.inspectorName.trim() || !row.description.trim()) {
        setError(
          tr(
            'Pastikan setiap baris cacat memiliki Tanggal, Lokasi, Inspektor, dan Uraian Cacat yang lengkap.',
            '请确保每条缺陷记录均已填写日期、地点、检验员及缺陷说明。'
          )
        );
        setActiveTab(row.level);
        return;
      }
    }

    setSubmitting(true);
    try {
      const actor = { uid: profile.uid, name: profile.displayName, role: profile.role };
      for (const row of allRows) {
        let photoId: string | undefined;
        let photoFileName: string | undefined;
        if (row.file) {
          const uploaded = await uploadEvidencePhoto({
            file: row.file,
            preCompressedDataUrl: row.compressedDataUrl,
            entityType: 'INSPECTION',
            entityId: generateDocId('def'),
            caption: `[Cacat Tingkat ${row.level} - ${row.defectKind}] ${row.description.trim()}`,
            userId: profile.uid,
            userName: profile.displayName,
          });
          photoId = uploaded.id;
          photoFileName = uploaded.fileName;
        }
        await createDailyDefect(
          {
            level: row.level,
            date: row.date,
            location: resolveRowLocation(row),
            inspectorName: sanitizeText(row.inspectorName, 120),
            steelCode: row.steelCode.trim() ? sanitizeText(row.steelCode, 80) : undefined,
            defectKind: row.defectKind,
            description: sanitizeText(row.description, 1500),
            photoId,
            photoFileName,
            groupUnit,
            shift,
          },
          actor
        );
      }

      revokeDefectRowPreviews(rowsH);
      revokeDefectRowPreviews(rowsM);
      revokeDefectRowPreviews(rowsL);
      setRowsH([]);
      setRowsM([]);
      setRowsL([]);
      await onSaved(
        tr(
          `${allRows.length} data cacat harian berhasil disimpan (menunggu verifikasi Supervisor untuk H dan PJ/Wakil PJ untuk M & L).`,
          `已成功保存 ${allRows.length} 条每日缺陷记录（H 级待主管核验，M/L 级待负责人/副负责人核验）。`
        )
      );
      onClose();
    } catch (err: any) {
      setError(
        err?.message || tr('Gagal menyimpan data cacat harian.', '保存每日缺陷记录失败。')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
          <div>
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {tr('Formulir Input Cacat Harian (Semua Karyawan)', '每日缺陷填报（全体员工可用）')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tr(
                'Maksimal 10 cacat per tingkat (H, M, L). Foto dapat diambil dari galeri atau dokumen. H diverifikasi Supervisor; M & L diverifikasi PJ / Wakil PJ.',
                '每个等级（H、M、L）最多 10 条。可从相册或文件选择照片。H 级由主管核验；M/L 级由负责人或副负责人核验。'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label={tr('Tutup', '关闭')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Optional Group & Shift metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                {tr('Grup', '班组')}
              </span>
              <select
                value={groupUnit}
                onChange={(e) => setGroupUnit(e.target.value as InspectionGroupUnit)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
              >
                {ORG_OPERATIONAL_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {groupUnitLabel(g)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                {tr('Shift', '班次')}
              </span>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as WorkShift)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white min-h-[38px]"
              >
                {STOCKPILE_SHIFT_SCHEDULE.map((s) => (
                  <option key={s.code} value={s.code}>
                    {tr(`${s.labelId} (${s.hours})`, `${s.labelZh} (${s.hours})`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Severity tabs: H, M, L */}
          <div className="grid grid-cols-3 gap-2">
            {(['H', 'M', 'L'] as DefectSeverityLevel[]).map((lvl) => {
              const st = getDefectLevelStyle(lvl);
              const count = lvl === 'H' ? rowsH.length : lvl === 'M' ? rowsM.length : rowsL.length;
              const isActive = activeTab === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setActiveTab(lvl)}
                  className={`min-w-0 px-2 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex flex-col items-center justify-center gap-0.5 text-center leading-tight ${
                    isActive
                      ? `${st.badge} ring-2 ring-offset-1 ring-slate-300`
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="max-w-full truncate">{tr(st.shortId, st.shortZh)}</span>
                  <span className="font-mono text-[10px]">
                    {count}/{MAX_DEFECTS_PER_LEVEL}
                  </span>
                </button>
              );
            })}
          </div>

          {activeTab === 'H' && (
            <DefectLevelEditor
              level="H"
              rows={rowsH}
              onChange={setRowsH}
              defaultDate={today}
              defaultInspector={defaultInspector}
              compact
            />
          )}
          {activeTab === 'M' && (
            <DefectLevelEditor
              level="M"
              rows={rowsM}
              onChange={setRowsM}
              defaultDate={today}
              defaultInspector={defaultInspector}
              compact
            />
          )}
          {activeTab === 'L' && (
            <DefectLevelEditor
              level="L"
              rows={rowsL}
              onChange={setRowsL}
              defaultDate={today}
              defaultInspector={defaultInspector}
              compact
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
            <div className="text-xs text-slate-600">
              {tr('Total siap disimpan:', '待提交总数：')}{' '}
              <span className="font-mono font-bold text-[#102A43]">{totalCount}</span>{' '}
              {tr('cacat', '条')}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px] cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="submit"
                disabled={submitting || totalCount === 0 || hasProcessingPhotos}
                className="px-5 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-xs font-semibold disabled:opacity-50 min-h-[40px] cursor-pointer"
              >
                {submitting
                  ? tr('Menyimpan...', '保存中...')
                  : hasProcessingPhotos
                  ? tr('Memproses foto...', '正在处理照片...')
                  : tr(`Simpan ${totalCount} Cacat Harian`, `保存 ${totalCount} 条缺陷`)}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DailyDefectRegistryPanelProps {
  defects: DailyDefectEntry[];
  photos: InspectionPhoto[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onPreviewPhoto: (photo: InspectionPhoto) => void;
  onOpenInputModal: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function DailyDefectRegistryPanel({
  defects,
  photos,
  loading,
  onRefresh,
  onPreviewPhoto,
  onOpenInputModal,
  onNotice,
  onError,
}: DailyDefectRegistryPanelProps) {
  const { profile, permissions } = useAuth();
  const { lang, dateLocale, tr, locationLabel, groupUnitLabel } = useLanguage();

  const [groupFilter, setGroupFilter] = useState<'ALL' | InspectionGroupUnit>('ALL');
  const [levelFilter, setLevelFilter] = useState<'ALL' | DefectSeverityLevel>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'VERIFIED'>('ALL');
  const [kindFilter, setKindFilter] = useState<'ALL' | DefectKind>('ALL');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [search, setSearch] = useState('');

  const [exportScope, setExportScope] = useState<DefectExportScope>('ALL');
  const [exportingType, setExportingType] = useState<'excel' | 'pdf' | null>(null);

  const [verifyTarget, setVerifyTarget] = useState<DailyDefectEntry | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifying, setVerifying] = useState(false);

  const photoMap = useMemo(() => {
    const m = new Map<string, InspectionPhoto>();
    photos.forEach((p) => {
      if (p.id) m.set(p.id, p);
    });
    return m;
  }, [photos]);

  const canVerifyEntry = (entry: DailyDefectEntry): boolean => {
    if (entry.level === 'H') return permissions.canVerifyDefectH;
    return permissions.canVerifyDefectML;
  };

  const canDeleteEntry = (entry: DailyDefectEntry): boolean => {
    if (permissions.canDeleteRecords) return true;
    return Boolean(profile && entry.createdBy === profile.uid && !entry.verified);
  };

  const counts = useMemo(() => {
    const scopedBase =
      groupFilter === 'ALL' ? defects : defects.filter((d) => d.groupUnit === groupFilter);
    const total = scopedBase.length;
    const pendingH = scopedBase.filter((d) => d.level === 'H' && !d.verified).length;
    const pendingML = scopedBase.filter((d) => d.level !== 'H' && !d.verified).length;
    const verified = scopedBase.filter((d) => d.verified).length;
    return { total, pendingH, pendingML, verified };
  }, [defects, groupFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matched = defects.filter((d) => {
      if (groupFilter !== 'ALL' && d.groupUnit !== groupFilter) return false;
      if (levelFilter !== 'ALL' && d.level !== levelFilter) return false;
      if (statusFilter === 'PENDING' && d.verified) return false;
      if (statusFilter === 'VERIFIED' && !d.verified) return false;
      if (kindFilter !== 'ALL' && d.defectKind !== kindFilter) return false;
      if (!q) return true;
      return (
        d.defectNumber.toLowerCase().includes(q) ||
        resolveDisplayDefectId(d).toLowerCase().includes(q) ||
        d.location.toLowerCase().includes(q) ||
        d.inspectorName.toLowerCase().includes(q) ||
        (d.steelCode || '').toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.defectKind.toLowerCase().includes(q) ||
        (d.groupUnit || '').toLowerCase().includes(q)
      );
    });
    return sortDefectsByInputSequence(matched, sortOrder);
  }, [defects, groupFilter, levelFilter, statusFilter, kindFilter, search, sortOrder]);

  const handleExportAll = async (format: 'excel' | 'pdf') => {
    if (!profile) return;
    setExportingType(format);
    try {
      // Always fetch 100% fresh full history from Firestore (NO date range / NO row limit)
      const [allDefects, allDefectPhotos] = await Promise.all([
        listDailyDefects(),
        listAllInspectionDefectPhotos().catch(() => photos),
      ]);
      const mergedPhotosMap = new Map<string, InspectionPhoto>();
      photos.forEach((p) => {
        if (p.id) mergedPhotosMap.set(p.id, p);
      });
      allDefectPhotos.forEach((p) => {
        if (p.id) mergedPhotosMap.set(p.id, p);
      });
      const mergedPhotos = Array.from(mergedPhotosMap.values());

      const commonParams = {
        defects: allDefects,
        photos: mergedPhotos,
        scope: exportScope,
        lang,
        dateLocale,
        actorName: profile.displayName,
        actorRole: profile.role,
      };

      if (format === 'excel') {
        await exportDailyDefectsToExcel(commonParams);
      } else {
        await exportDailyDefectsToPdf(commonParams);
      }

      const scopeText =
        exportScope === 'ALL'
          ? tr('seluruh grup (keseluruhan)', '全部班组（全量记录）')
          : exportScope;
      onNotice(
        tr(
          `Berhasil mengunduh laporan ${format.toUpperCase()} cacat harian untuk ${scopeText} tanpa batas waktu (${exportScope === 'ALL' ? allDefects.length : allDefects.filter((d) => d.groupUnit === exportScope).length} data).`,
          `已成功导出 ${scopeText} 全部历史缺陷 ${format.toUpperCase()} 报告（共 ${exportScope === 'ALL' ? allDefects.length : allDefects.filter((d) => d.groupUnit === exportScope).length} 条）。`
        )
      );
    } catch (err: any) {
      onError(
        err?.message || tr('Gagal mengunduh laporan cacat harian.', '导出每日缺陷报告失败。')
      );
    } finally {
      setExportingType(null);
    }
  };

  const handleConfirmVerify = async () => {
    if (!verifyTarget?.id || !profile) return;
    const displayDefectId = resolveDisplayDefectId(verifyTarget);
    setVerifying(true);
    try {
      await verifyDailyDefect({
        defectId: verifyTarget.id,
        defectNumber: displayDefectId,
        level: verifyTarget.level,
        notes: verifyNotes,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      setVerifyTarget(null);
      setVerifyNotes('');
      onNotice(
        tr(
          `Cacat ${displayDefectId} (Tingkat ${verifyTarget.level}) berhasil diverifikasi oleh ${profile.displayName} (${profile.role}).`,
          `缺陷 ${displayDefectId}（${verifyTarget.level} 级）已由 ${profile.displayName}（${profile.role}）核验完成。`
        )
      );
      await onRefresh();
    } catch (err: any) {
      onError(err?.message || tr('Gagal memverifikasi cacat harian.', '核验每日缺陷失败。'));
    } finally {
      setVerifying(false);
    }
  };

  const handleDelete = async (entry: DailyDefectEntry) => {
    if (!entry.id || !profile) return;
    const displayDefectId = resolveDisplayDefectId(entry);
    try {
      await deleteDailyDefect({
        defectId: entry.id,
        defectNumber: displayDefectId,
        photoId: entry.photoId,
        actor: {
          uid: profile.uid,
          name: profile.displayName,
          role: profile.role,
        },
      });
      onNotice(
        tr(
          `Entri cacat ${displayDefectId} telah dihapus.`,
          `缺陷记录 ${displayDefectId} 已删除。`
        )
      );
      await onRefresh();
    } catch (err: any) {
      onError(err?.message || tr('Gagal menghapus entri cacat.', '删除缺陷记录失败。'));
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display font-bold text-base text-[#102A43]">
              {tr('Daftar & Verifikasi Cacat Harian (H / M / L)', '每日缺陷登记与分级核验 (H / M / L)')}
            </h3>
            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600">
              {tr('Seluruh Data · Tanpa Batas Waktu', '全部历史记录 · 无时间限制')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {tr(
              'Tingkat H wajib diverifikasi Supervisor · Tingkat M & L wajib diverifikasi Penanggung Jawab / Wakil Penanggung Jawab',
              'H 级须由主管核验 · M 与 L 级须由负责人 / 副负责人核验'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="px-2 py-1 rounded bg-slate-100 border border-slate-200 text-[#102A43] font-mono">
              {tr('Total', '总计')}: {counts.total}
            </span>
            <span className="px-2 py-1 rounded bg-red-50 border border-red-200 text-red-800 font-mono">
              H {tr('Menunggu', '待核')}: {counts.pendingH}
            </span>
            <span className="px-2 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono">
              M/L {tr('Menunggu', '待核')}: {counts.pendingML}
            </span>
            <span className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono">
              {tr('Terverifikasi', '已核验')}: {counts.verified}
            </span>
          </div>
          {permissions.canSubmitDailyDefect && (
            <button
              type="button"
              onClick={onOpenInputModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-xs font-semibold min-h-[38px] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{tr('Input Cacat Harian', '填报每日缺陷')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Download Bar (All / Per Group — No Time Range Restriction) */}
      {permissions.canExportReports && (
        <div className="px-4 py-3 bg-sky-50/50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#102A43]">
            <Download className="w-4 h-4 text-[#2563A6] shrink-0" />
            <span className="font-semibold">
              {tr('Unduh Keseluruhan Cacat (Tanpa Batas Waktu):', '导出全部缺陷记录（无时间限制）：')}
            </span>
            <select
              value={exportScope}
              onChange={(e) => setExportScope(e.target.value as DefectExportScope)}
              className="px-2.5 py-1.5 text-xs border border-sky-200 rounded-lg bg-white font-semibold text-[#102A43] min-h-[34px]"
              aria-label={tr('Pilih cakupan unduhan', '选择导出范围')}
            >
              <option value="ALL">{tr('Semua Grup (Keseluruhan)', '全部班组（全量记录）')}</option>
              {ORG_OPERATIONAL_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {groupUnitLabel(g)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => handleExportAll('excel')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[36px] disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>
                {exportingType === 'excel'
                  ? tr('Menyiapkan Excel...', '正在生成 Excel...')
                  : tr('Unduh Excel (.xlsx)', '导出 Excel (.xlsx)')}
              </span>
            </button>
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => handleExportAll('pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#102A43] hover:bg-[#1b3c5c] text-white text-xs font-semibold min-h-[36px] disabled:opacity-50 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>
                {exportingType === 'pdf'
                  ? tr('Menyiapkan PDF...', '正在生成 PDF...')
                  : tr('Unduh PDF (.pdf)', '导出 PDF (.pdf)')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Filters (No Date Range Cutoff) */}
      <div className="p-3 sm:p-4 bg-slate-50/70 border-b border-slate-200 flex flex-col xl:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr(
              'Cari ID cacat, lokasi, inspektor, kode baja, grup, atau uraian...',
              '搜索缺陷编号、地点、检验员、钢材编号、班组或说明...'
            )}
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white min-h-[36px]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={groupFilter}
            onChange={(e) => {
              const val = e.target.value as 'ALL' | InspectionGroupUnit;
              setGroupFilter(val);
              setExportScope(val);
            }}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white min-h-[36px]"
          >
            <option value="ALL">{tr('Semua Grup', '全部班组')}</option>
            {ORG_OPERATIONAL_GROUPS.map((g) => (
              <option key={g} value={g}>
                {groupUnitLabel(g)}
              </option>
            ))}
          </select>
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as 'ALL' | DefectSeverityLevel)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white min-h-[36px]"
          >
            <option value="ALL">{tr('Semua Tingkat', '全部等级')}</option>
            <option value="H">{tr('H - Parah (Supervisor)', 'H - 严重（主管核验）')}</option>
            <option value="M">{tr('M - Sedang (PJ/WPJ)', 'M - 中度（负责人核验）')}</option>
            <option value="L">{tr('L - Menengah/Ringan (PJ/WPJ)', 'L - 轻微（负责人核验）')}</option>
          </select>
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as 'ALL' | DefectKind)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white min-h-[36px]"
          >
            <option value="ALL">{tr('Semua Jenis Cacat', '全部缺陷类型')}</option>
            {DEFECT_KINDS.map((k) => (
              <option key={k} value={k}>
                {defectKindLabel(k, tr)}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'VERIFIED')}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white min-h-[36px]"
          >
            <option value="ALL">{tr('Semua Status', '全部状态')}</option>
            <option value="PENDING">{tr('Menunggu Verifikasi', '待核验')}</option>
            <option value="VERIFIED">{tr('Terverifikasi', '已核验')}</option>
          </select>
          <button
            type="button"
            onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white hover:bg-slate-50 font-medium text-[#102A43] min-h-[36px] cursor-pointer"
            title={tr('Ubah urutan sesuai pengisian', '切换录入排序')}
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#2563A6]" />
            <span>
              {sortOrder === 'asc'
                ? tr('Urut Input: Awal → Terbaru', '录入顺序：先填在前')
                : tr('Urut Input: Terbaru → Awal', '录入顺序：最新在前')}
            </span>
          </button>
        </div>
      </div>

      {/* Table — Column order matches exact input form sequence:
          No | 1. Tanggal | 2. Lokasi | 3. Inspektor | 4. Kode Baja | 5. Cacat (Jenis & Uraian) | Tingkat | Foto | Verifikasi | Aksi */}
      <div className="overflow-x-auto">
        <table className="w-full table-auto text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-2.5 text-center w-10">{tr('No', '序号')}</th>
              <th className="py-2.5 px-3 whitespace-nowrap">{tr('1. Tanggal', '1. 日期')}</th>
              <th className="py-2.5 px-3 whitespace-nowrap">{tr('2. Lokasi', '2. 地点')}</th>
              <th className="py-2.5 px-3 whitespace-nowrap">{tr('3. Inspektor', '3. 检验员')}</th>
              <th className="py-2.5 px-3 whitespace-nowrap">{tr('4. Kode Baja', '4. 钢材编号')}</th>
              <th className="py-2.5 px-3 min-w-[210px]">{tr('5. Cacat (Jenis & Uraian)', '5. 缺陷（类型与说明）')}</th>
              <th className="py-2.5 px-3 whitespace-nowrap">{tr('Tingkat', '等级')}</th>
              <th className="py-2.5 px-3 whitespace-nowrap">{tr('Foto', '照片')}</th>
              <th className="py-2.5 px-3 min-w-[150px]">{tr('Verifikasi', '核验状态')}</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">{tr('Aksi', '操作')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {loading ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-slate-500">
                  {tr('Memuat seluruh daftar cacat harian...', '正在加载全部每日缺陷记录...')}
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-10 text-center text-slate-500">
                  {tr(
                    'Belum ada catatan cacat harian yang sesuai filter.',
                    '当前筛选条件下暂无每日缺陷记录。'
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((entry, idx) => {
                const st = getDefectLevelStyle(entry.level);
                const photo = entry.photoId ? photoMap.get(entry.photoId) : undefined;
                const canVerify = canVerifyEntry(entry);
                return (
                  <tr key={entry.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-2.5 text-center font-mono text-[11px] font-semibold text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#102A43]">{entry.date}</div>
                      <div className="font-mono text-[10px] font-semibold text-[#2563A6]">
                        {resolveDisplayDefectId(entry)}
                      </div>
                      {(entry.groupUnit || entry.shift) && (
                        <div className="text-[10px] font-semibold text-[#2563A6] mt-0.5">
                          {entry.groupUnit ? groupUnitLabel(entry.groupUnit) : ''}
                          {entry.groupUnit && entry.shift ? ' · ' : ''}
                          {entry.shift || ''}
                        </div>
                      )}
                      {entry.inspectionNumber && (
                        <div className="text-[10px] font-mono text-slate-400">
                          {entry.inspectionNumber}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-700 break-words max-w-[160px]">
                      {locationLabel(entry.location)}
                    </td>
                    <td className="py-3 px-3 text-slate-700 break-words max-w-[160px]">
                      <div className="font-medium text-[#102A43]">{entry.inspectorName}</div>
                      <div className="text-[10px] text-slate-400">
                        {tr('Input:', '填报：')} {entry.createdByName}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 font-mono text-[11px] whitespace-nowrap">
                      {entry.steelCode || '-'}
                    </td>
                    <td className="py-3 px-3 min-w-[210px] max-w-[340px] break-words">
                      <div className="font-semibold text-[#102A43]">
                        {defectKindLabel(entry.defectKind, tr)}
                      </div>
                      <div className="text-slate-700 mt-0.5 leading-relaxed whitespace-pre-wrap break-words">
                        <AutoText text={entry.description} />
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${st.badge}`}>
                        {tr(st.shortId, st.shortZh)}
                      </span>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {entry.level === 'H'
                          ? tr('Verif: Supervisor', '核验：主管')
                          : tr('Verif: PJ / WPJ', '核验：负责人/副负责人')}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {photo ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPreviewPhoto(photo)}
                            className="w-11 h-11 rounded border border-slate-200 overflow-hidden hover:opacity-90 cursor-pointer shrink-0"
                            title={tr('Lihat foto', '查看照片')}
                          >
                            <img
                              src={photo.storageUrl}
                              alt={photo.fileName}
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <div className="flex flex-col gap-1">
                            <button
                              type="button"
                              onClick={() => onPreviewPhoto(photo)}
                              className="text-[10px] text-[#2563A6] hover:underline flex items-center gap-0.5 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{tr('Lihat', '查看')}</span>
                            </button>
                            <a
                              href={photo.storageUrl}
                              download={photo.fileName || 'foto-cacat.jpg'}
                              className="text-[10px] text-slate-600 hover:underline flex items-center gap-0.5"
                            >
                              <Download className="w-3 h-3" />
                              <span>{tr('Unduh', '下载')}</span>
                            </a>
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 min-w-[150px] break-words">
                      {entry.verified ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{tr('Terverifikasi', '已核验')}</span>
                          </span>
                          <div className="text-[10px] text-slate-600">
                            {entry.verifiedByName} ({entry.verifiedByRole})
                          </div>
                          {entry.verificationNotes && (
                            <div className="text-[10px] text-slate-500 italic">
                              <AutoText text={entry.verificationNotes} />
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>{tr('Menunggu Verifikasi', '待核验')}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!entry.verified && canVerify && (
                          <button
                            type="button"
                            onClick={() => {
                              setVerifyTarget(entry);
                              setVerifyNotes('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>{tr('Verifikasi', '核验')}</span>
                          </button>
                        )}
                        {!entry.verified && !canVerify && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-500 text-[10px]"
                            title={tr(st.verifierId, st.verifierZh)}
                          >
                            <Lock className="w-3 h-3" />
                            <span>
                              {entry.level === 'H' ? 'Supervisor' : 'PJ / WPJ'}
                            </span>
                          </span>
                        )}
                        {canDeleteEntry(entry) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(entry)}
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title={tr('Hapus', '删除')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Verification Modal */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display font-bold text-sm text-[#102A43]">
                  {tr(
                    `Verifikasi Cacat Tingkat ${verifyTarget.level}`,
                    `核验 ${verifyTarget.level} 级缺陷`
                  )}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  {resolveDisplayDefectId(verifyTarget)} · {verifyTarget.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div>
                <strong>{tr('Jenis Cacat:', '缺陷类型：')}</strong>{' '}
                {defectKindLabel(verifyTarget.defectKind, tr)}
              </div>
              <div>
                <strong>{tr('Lokasi:', '地点：')}</strong> {locationLabel(verifyTarget.location)}
              </div>
              <div>
                <strong>{tr('Inspektor:', '检验员：')}</strong> {verifyTarget.inspectorName}
              </div>
              <div>
                <strong>{tr('Kode Baja:', '钢材编号：')}</strong>{' '}
                <span className="font-mono">{verifyTarget.steelCode || '-'}</span>
              </div>
              <div>
                <strong>{tr('Uraian:', '说明：')}</strong>{' '}
                <AutoText text={verifyTarget.description} />
              </div>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Catatan Verifikasi (opsional)', '核验备注（可选）')}
              </span>
              <textarea
                rows={3}
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder={tr(
                  'Tulis catatan hasil pemeriksaan / tindak lanjut...',
                  '填写核验意见或处理建议...'
                )}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setVerifyTarget(null)}
                disabled={verifying}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {tr('Batal', '取消')}
              </button>
              <button
                type="button"
                onClick={handleConfirmVerify}
                disabled={verifying}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {verifying
                  ? tr('Memverifikasi...', '核验中...')
                  : tr('Sahkan Verifikasi', '确认核验')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
