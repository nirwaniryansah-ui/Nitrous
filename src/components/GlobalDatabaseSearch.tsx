import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  ClipboardCheck,
  Database,
  FolderOpen,
  GitPullRequest,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { getUserGmgpDocAccess, listGmgpDocuments } from '../lib/gmgpDocService';
import {
  GMGP_DOC_CATEGORIES,
  getInspectionDeputyPicLabel,
  getInspectionGroupPicLabel,
  resolveDailyTargets,
  resolveDefaultGmgpDocRole,
  type CapaRecord,
  type CollagePhoto,
  type GmgpDocument,
  type InspectionRecord,
  type NcrRecord,
  type OperationalCondition,
  type OrgMember,
  type ProductMaster,
  type QualityDocument,
  type StockpileTarget,
} from '../types/qmgp';
import type { NavModuleId } from './Layout';

export type SearchDbCategory =
  | 'ALL'
  | 'personel'
  | 'prestasi'
  | 'pelanggaran'
  | 'capa'
  | 'inspection'
  | 'operational'
  | 'stockpile'
  | 'documents'
  | 'products'
  | 'collage';

interface IndexedItem {
  id: string;
  category: Exclude<SearchDbCategory, 'ALL'>;
  module: NavModuleId;
  code: string;
  title: string;
  subtitle: string;
  snippet: string;
  meta: string;
  badge?: string;
  badgeClass?: string;
  date?: string;
  searchable: string;
  details: Array<{ label: string; value: string }>;
}

interface GlobalDatabaseSearchProps {
  orgMembers: OrgMember[];
  ncrs: NcrRecord[];
  capas: CapaRecord[];
  inspections: InspectionRecord[];
  operationalConditions: OperationalCondition[];
  stockpileTargets: StockpileTarget[];
  documents: QualityDocument[];
  products: ProductMaster[];
  collagePhotos: CollagePhoto[];
  onNavigate: (module: NavModuleId) => void;
}

const DEFAULT_BADGE = 'bg-slate-100 text-slate-700 border-slate-200';

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightText({ text, tokens }: { text: string; tokens: string[] }) {
  if (!text || tokens.length === 0) return <>{text}</>;
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = tokens.some((t) => part.toLowerCase() === t.toLowerCase());
        return isMatch ? (
          <mark
            key={idx}
            className="bg-amber-200/80 text-[#102A43] rounded-sm px-0.5 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
}

function extractDateText(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 16).replace('T', ' ');
  return '';
}

function statusBadgeClass(status: string): string {
  const s = status.toUpperCase();
  if (['OK', 'CLOSED', 'APPROVED', 'PUBLISHED', 'VERIFIED', 'AKTIF', 'TERCAPAI'].some((k) => s.includes(k))) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (['NG', 'CRITICAL', 'MAJOR', 'REJECTED', 'TERHENTI', 'PELANGGARAN'].some((k) => s.includes(k))) {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (['HOLD', 'PENDING', 'PROGRESS', 'OPEN', 'TERHAMBAT', 'REVIEW'].some((k) => s.includes(k))) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-sky-50 text-[#2563A6] border-sky-200';
}

export function GlobalDatabaseSearch({
  orgMembers,
  ncrs,
  capas,
  inspections,
  operationalConditions,
  stockpileTargets,
  documents,
  products,
  collagePhotos,
  onNavigate,
}: GlobalDatabaseSearchProps) {
  const { user, profile } = useAuth();
  const { tr, groupUnitLabel, productCategoryLabel, operationalImpactLabel, dateLocale } =
    useLanguage();

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SearchDbCategory>('ALL');
  const [panelOpen, setPanelOpen] = useState(false);
  const [showAllInCategory, setShowAllInCategory] = useState(false);
  const [selectedItem, setSelectedItem] = useState<IndexedItem | null>(null);

  // Lazy-loaded GM-GP Document Center repository (loaded once on first interaction)
  const [gmgpDocs, setGmgpDocs] = useState<GmgpDocument[]>([]);
  const [gmgpDocsLoaded, setGmgpDocsLoaded] = useState(false);
  const [loadingGmgpDocs, setLoadingGmgpDocs] = useState(false);
  const [gmgpDocsError, setGmgpDocsError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadGmgpDocsOnce = useCallback(async () => {
    if (gmgpDocsLoaded || loadingGmgpDocs || !user || !profile) return;
    setLoadingGmgpDocs(true);
    setGmgpDocsError(null);
    try {
      const access = await getUserGmgpDocAccess(user.uid, profile.role);
      const role =
        profile.role === 'Administrator' || profile.role === 'Admin Statistik'
          ? 'Administrator'
          : access?.docRole || resolveDefaultGmgpDocRole(profile.role);
      const rows = await listGmgpDocuments(role, 200);
      setGmgpDocs(rows);
      setGmgpDocsLoaded(true);
    } catch {
      setGmgpDocsError(
        tr(
          'Dokumen Divisi belum dapat dimuat saat ini.',
          '暂无法加载部门文件中心数据。'
        )
      );
    } finally {
      setLoadingGmgpDocs(false);
    }
  }, [gmgpDocsLoaded, loadingGmgpDocs, user, profile, tr]);

  // Global keyboard shortcut Ctrl+K / Cmd+K to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setPanelOpen(true);
        void loadGmgpDocsOnce();
      } else if (e.key === 'Escape') {
        if (selectedItem) {
          setSelectedItem(null);
        } else if (panelOpen) {
          setPanelOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panelOpen, selectedItem, loadGmgpDocsOnce]);

  // Click outside to collapse dropdown (only when detail modal is closed)
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (selectedItem) return;
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [selectedItem]);

  const categoryMeta = useMemo<
    Record<
      Exclude<SearchDbCategory, 'ALL'>,
      {
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        color: string;
        chipActive: string;
      }
    >
  >(
    () => ({
      personel: {
        label: tr('Personel & Organisasi', '人员与组织'),
        icon: Users,
        color: 'text-[#102A43] bg-slate-100 border-slate-200',
        chipActive: 'bg-[#102A43] text-white border-[#102A43]',
      },
      prestasi: {
        label: tr('Prestasi', '表彰记录'),
        icon: Award,
        color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
        chipActive: 'bg-emerald-700 text-white border-emerald-700',
      },
      pelanggaran: {
        label: tr('Pelanggaran', '违规记录'),
        icon: AlertTriangle,
        color: 'text-red-700 bg-red-50 border-red-200',
        chipActive: 'bg-red-700 text-white border-red-700',
      },
      capa: {
        label: tr('Tindak Lanjut (CAPA)', '整改跟进 (CAPA)'),
        icon: GitPullRequest,
        color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
        chipActive: 'bg-indigo-700 text-white border-indigo-700',
      },
      inspection: {
        label: tr('Inspeksi Kualitas', '每日质量检验'),
        icon: ClipboardCheck,
        color: 'text-[#2563A6] bg-sky-50 border-sky-200',
        chipActive: 'bg-[#2563A6] text-white border-[#2563A6]',
      },
      operational: {
        label: tr('Operasi Harian', '每日运行'),
        icon: Activity,
        color: 'text-cyan-700 bg-cyan-50 border-cyan-200',
        chipActive: 'bg-cyan-700 text-white border-cyan-700',
      },
      stockpile: {
        label: tr('Target & Stockpile', '目标与料场'),
        icon: Layers,
        color: 'text-amber-800 bg-amber-50 border-amber-200',
        chipActive: 'bg-amber-600 text-white border-amber-600',
      },
      documents: {
        label: tr('Dokumen Divisi & Mutu', '部门与质量文件'),
        icon: FolderOpen,
        color: 'text-teal-700 bg-teal-50 border-teal-200',
        chipActive: 'bg-teal-700 text-white border-teal-700',
      },
      products: {
        label: tr('Master Produk', '产品主数据'),
        icon: Package,
        color: 'text-violet-700 bg-violet-50 border-violet-200',
        chipActive: 'bg-violet-700 text-white border-violet-700',
      },
      collage: {
        label: tr('Galeri Foto', '部门相册'),
        icon: ImageIcon,
        color: 'text-rose-700 bg-rose-50 border-rose-200',
        chipActive: 'bg-rose-700 text-white border-rose-700',
      },
    }),
    [tr]
  );

  // Unified client-side search index across all loaded database collections
  const allItems = useMemo<IndexedItem[]>(() => {
    const items: IndexedItem[] = [];

    orgMembers.forEach((m, idx) => {
      const unitLbl = groupUnitLabel(m.groupUnit);
      const origin = m.divisionOrigin?.trim();
      items.push({
        id: `org_${m.id || idx}`,
        category: 'personel',
        module: 'dashboard',
        code: m.idCardNumber || '-',
        title: m.fullName,
        subtitle: `${m.position} · ${unitLbl}`,
        snippet:
          m.notes ||
          (origin
            ? tr(`Asal Divisi: ${origin}`, `所属部门：${origin}`)
            : tr(`${m.position} · ${unitLbl}`, `${m.position} · ${unitLbl}`)),
        meta: origin || unitLbl,
        badge: unitLbl,
        badgeClass: 'bg-sky-50 text-[#2563A6] border-sky-200',
        searchable: [
          m.fullName,
          m.idCardNumber,
          origin || '',
          m.groupUnit,
          unitLbl,
          m.position,
          m.notes || '',
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('Nama Lengkap', '姓名'), value: m.fullName },
          { label: tr('No. ID Card', '工牌号'), value: m.idCardNumber || '-' },
          ...(origin ? [{ label: tr('Asal Divisi', '所属部门'), value: origin }] : []),
          { label: tr('Unit / Grup', '班组 / 单位'), value: unitLbl },
          { label: tr('Jabatan', '岗位'), value: m.position },
          ...(m.notes ? [{ label: tr('Catatan', '备注'), value: m.notes }] : []),
        ],
      });
    });

    ncrs.forEach((n, idx) => {
      const isPrestasi = n.reportType === 'Prestasi';
      const dateStr = extractDateText(n.targetDate);
      items.push({
        id: `ncr_${n.id || idx}`,
        category: isPrestasi ? 'prestasi' : 'pelanggaran',
        module: isPrestasi ? 'prestasi' : 'pelanggaran',
        code: n.ncrNumber,
        title: n.productName || n.ncrNumber,
        subtitle: `${n.responsiblePerson || '-'}${n.employeeIdCard ? ` (${n.employeeIdCard})` : ''}${n.groupUnit ? ` · ${n.groupUnit}` : ''}`,
        snippet: n.description || '',
        meta: n.violationCategory || n.severity,
        badge: n.status,
        badgeClass: statusBadgeClass(n.status),
        date: dateStr,
        searchable: [
          n.ncrNumber,
          n.reportType || 'Pelanggaran',
          n.violationCategory || '',
          n.productName,
          n.responsiblePerson,
          n.employeeIdCard || '',
          n.groupUnit || '',
          n.teamMembers || '',
          n.category,
          n.lotNumber || '',
          n.description,
          n.rootCause || '',
          n.severity,
          n.status,
          n.targetDate,
          n.verificationNotes || '',
          n.createdByName,
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('Nomor Laporan', '报告编号'), value: n.ncrNumber },
          {
            label: tr('Jenis', '类型'),
            value: isPrestasi ? tr('Prestasi', '表彰') : tr('Pelanggaran', '违规'),
          },
          { label: tr('Judul / Perihal', '标题'), value: n.productName || '-' },
          { label: tr('Penerima / Personel', '涉及人员/团队'), value: n.responsiblePerson || '-' },
          ...(n.employeeIdCard
            ? [{ label: tr('ID Card', '工牌号'), value: n.employeeIdCard }]
            : []),
          ...(n.groupUnit ? [{ label: tr('Unit / Grup', '班组'), value: n.groupUnit }] : []),
          ...(n.teamMembers
            ? [{ label: tr('Anggota Tim', '团队成员'), value: n.teamMembers }]
            : []),
          ...(n.violationCategory
            ? [{ label: tr('Kategori', '类别'), value: n.violationCategory }]
            : []),
          { label: tr('Tingkat / Severity', '级别'), value: n.severity },
          { label: tr('Status', '状态'), value: n.status },
          { label: tr('Tanggal', '日期'), value: dateStr || '-' },
          { label: tr('Uraian / Kronologi', '详细经过'), value: n.description || '-' },
          ...(n.rootCause
            ? [{ label: tr('Akar Masalah / Dampak', '原因/影响'), value: n.rootCause }]
            : []),
        ],
      });
    });

    capas.forEach((c, idx) => {
      const dateStr = extractDateText(c.deadline);
      items.push({
        id: `capa_${c.id || idx}`,
        category: 'capa',
        module: 'capa',
        code: c.capaNumber,
        title: `${c.capaNumber} → ${c.ncrNumber}`,
        subtitle: `PIC: ${c.picName || '-'}${c.violationCategory ? ` · ${c.violationCategory}` : ''}`,
        snippet: c.correctiveAction || c.preventiveAction || c.rootCauseAnalysis || '',
        meta: dateStr ? `${tr('Batas', '截止')}: ${dateStr}` : c.status,
        badge: c.status,
        badgeClass: statusBadgeClass(c.status),
        date: dateStr,
        searchable: [
          c.capaNumber,
          c.ncrNumber,
          c.violationCategory || '',
          c.rootCauseAnalysis || '',
          c.correctiveAction,
          c.preventiveAction,
          c.picName,
          c.deadline,
          c.status,
          c.effectivenessResult || '',
          c.createdByName,
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('Nomor CAPA', 'CAPA 编号'), value: c.capaNumber },
          { label: tr('Ref. Laporan', '关联报告'), value: c.ncrNumber },
          { label: tr('PIC', '负责人'), value: c.picName || '-' },
          { label: tr('Tenggat', '截止日期'), value: dateStr || '-' },
          { label: tr('Status', '状态'), value: c.status },
          { label: tr('Tindakan Korektif', '纠正措施'), value: c.correctiveAction || '-' },
          { label: tr('Tindakan Preventif', '预防措施'), value: c.preventiveAction || '-' },
          ...(c.rootCauseAnalysis
            ? [{ label: tr('Analisis Akar Masalah', '根因分析'), value: c.rootCauseAnalysis }]
            : []),
          ...(c.effectivenessResult
            ? [{ label: tr('Hasil Efektivitas', '有效性评估'), value: c.effectivenessResult }]
            : []),
        ],
      });
    });

    inspections.forEach((ins, idx) => {
      const dateStr = extractDateText(ins.inspectionDate);
      const pjLabel = getInspectionGroupPicLabel(ins);
      const wpjLabel = getInspectionDeputyPicLabel(ins);
      const catLbl = productCategoryLabel(ins.category);
      const shortfall = ins.targetEvaluation?.shortfallReason || '';
      const total = ins.dailyInspection?.totalHarian ?? ins.quantity ?? 0;
      const penerimaan = ins.dailyInspection?.penerimaan ?? 0;
      const bExport = ins.dailyInspection?.bajaExport ?? 0;
      const defectNote = [
        ins.defectSummary?.keteranganParah,
        ins.defectSummary?.keteranganSedang,
        ins.defectSummary?.keteranganMenengah,
      ]
        .filter(Boolean)
        .join('; ');

      items.push({
        id: `ins_${ins.id || idx}`,
        category: 'inspection',
        module: 'inspection',
        code: ins.inspectionNumber,
        title: `${catLbl} · ${pjLabel}`,
        subtitle: `${dateStr}${ins.shift ? ` · ${ins.shift}` : ''}${ins.location ? ` · ${ins.location}` : ''}`,
        snippet:
          shortfall ||
          ins.dailyInspection?.notes ||
          defectNote ||
          tr(
            `Penerimaan: ${penerimaan.toLocaleString(dateLocale)} · Export: ${bExport.toLocaleString(dateLocale)} · Total: ${total.toLocaleString(dateLocale)}`,
            `入库: ${penerimaan.toLocaleString(dateLocale)} · 出口: ${bExport.toLocaleString(dateLocale)} · 总计: ${total.toLocaleString(dateLocale)}`
          ),
        meta: `${total.toLocaleString(dateLocale)} ${ins.unit || 'btg'}`,
        badge: ins.evaluationStatus,
        badgeClass: statusBadgeClass(ins.evaluationStatus),
        date: dateStr,
        searchable: [
          ins.inspectionNumber,
          ins.inspectionDate,
          ins.category,
          catLbl,
          ins.groupUnit || '',
          ins.shift || '',
          ins.picData?.penanggungJawabName || '',
          ins.picData?.penanggungJawabIdCard || '',
          ins.picData?.wakilPenanggungJawabName || '',
          ins.picData?.wakilPenanggungJawabIdCard || '',
          ins.productName,
          ins.productionNumber,
          ins.lotNumber,
          ins.heatNumber,
          ins.inspectorName,
          ins.location,
          shortfall,
          ins.dailyInspection?.notes || '',
          ins.evaluationStatus,
          ins.evaluationNotes || '',
          defectNote,
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('No. Inspeksi', '检验单号'), value: ins.inspectionNumber },
          { label: tr('Tanggal & Waktu', '日期时间'), value: dateStr || '-' },
          { label: tr('Kategori', '钢材类别'), value: catLbl },
          { label: tr('Grup / Penanggung Jawab', '班组 / 负责人'), value: pjLabel },
          { label: tr('Wakil PJ', '副负责人'), value: wpjLabel },
          { label: tr('Shift', '班次'), value: ins.shift || '-' },
          {
            label: tr('Hasil Harian', '检验数量'),
            value: `Penerimaan: ${penerimaan} · Export: ${bExport} · Total: ${total} ${ins.unit || ''}`,
          },
          { label: tr('Status Evaluasi', '评估状态'), value: ins.evaluationStatus },
          ...(shortfall
            ? [{ label: tr('Alasan Target', '未达标原因'), value: shortfall }]
            : []),
          ...(defectNote ? [{ label: tr('Catatan Cacat', '缺陷说明'), value: defectNote }] : []),
          ...(ins.evaluationNotes
            ? [{ label: tr('Catatan Evaluasi', '评估备注'), value: ins.evaluationNotes }]
            : []),
        ],
      });
    });

    operationalConditions.forEach((op, idx) => {
      const dateStr = extractDateText(op.recordedAt);
      const impactLbl = operationalImpactLabel(op.operationalImpact);
      items.push({
        id: `op_${op.id || idx}`,
        category: 'operational',
        module: 'operational',
        code: op.conditionNumber,
        title: `${op.location || '-'} · ${impactLbl}`,
        subtitle: `${dateStr}${op.shift ? ` · ${op.shift}` : ''}${op.groupUnit ? ` · ${op.groupUnit}` : ''} · ${op.recordedByName}`,
        snippet:
          op.remarks ||
          tr(
            `Cuaca: ${op.weather} · Kepadatan: ${op.deliveryCongestion} · Area: ${op.inspectionAreaAvailability}`,
            `天气: ${op.weather} · 拥堵: ${op.deliveryCongestion} · 场地: ${op.inspectionAreaAvailability}`
          ),
        meta: op.delayMinutes > 0 ? `${op.delayMinutes} mnt` : op.weather,
        badge: impactLbl,
        badgeClass: statusBadgeClass(op.operationalImpact),
        date: dateStr,
        searchable: [
          op.conditionNumber,
          op.recordedAt,
          op.shift || '',
          op.groupUnit || '',
          op.location,
          op.weather,
          op.deliveryCongestion,
          op.inspectionAreaAvailability,
          op.operationalImpact,
          impactLbl,
          op.remarks || '',
          op.recordedByName,
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('No. Laporan', '报告编号'), value: op.conditionNumber },
          { label: tr('Tanggal & Waktu', '时间'), value: dateStr || '-' },
          { label: tr('Lokasi Area', '区域位置'), value: op.location || '-' },
          { label: tr('Shift / Grup', '班次 / 班组'), value: `${op.shift || '-'} / ${op.groupUnit || '-'}` },
          { label: tr('Cuaca', '天气'), value: op.weather },
          { label: tr('Kepadatan Pengiriman', '来料拥堵'), value: op.deliveryCongestion },
          { label: tr('Ketersediaan Area', '检验场地'), value: op.inspectionAreaAvailability },
          { label: tr('Dampak Operasional', '运行影响'), value: impactLbl },
          { label: tr('Keterlambatan', '延误时长'), value: `${op.delayMinutes || 0} menit` },
          ...(op.remarks ? [{ label: tr('Keterangan', '备注'), value: op.remarks }] : []),
          { label: tr('Pelapor', '记录人'), value: op.recordedByName },
        ],
      });
    });

    stockpileTargets.forEach((st, idx) => {
      const resolved = resolveDailyTargets(st);
      items.push({
        id: `stk_${st.id || idx}`,
        category: 'stockpile',
        module: 'inspection',
        code: st.date,
        title: `${tr('Target Harian & Stockpile', '每日目标与料场')} · ${st.date}`,
        subtitle: `Stockpile: ${st.totalIncomingBars.toLocaleString(dateLocale)} btg (45%: ${st.targetPenerimaanBars.toLocaleString(dateLocale)})`,
        snippet: `Export: ${resolved.bajaExportTotal} (P:${resolved.shiftExport.pagi}/S:${resolved.shiftExport.sore}/M:${resolved.shiftExport.malam}) · Balok: ${resolved.bajaBalokTotal} · Bulat: ${resolved.bajaBulatTotal}`,
        meta: st.updatedByName || 'Admin',
        badge: resolved.isPerShiftConfigured ? tr('Per Shift', '按班次') : tr('Harian', '按日'),
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        date: st.date,
        searchable: [
          st.date,
          'stockpile',
          'target',
          'baja export',
          'baja balok',
          'baja bulat',
          st.notes || '',
          st.updatedByName || '',
          String(st.totalIncomingBars),
          String(resolved.bajaExportTotal),
          String(resolved.bajaBalokTotal),
          String(resolved.bajaBulatTotal),
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('Tanggal', '日期'), value: st.date },
          {
            label: tr('Total Stockpile Masuk', '料场总入库'),
            value: `${st.totalIncomingBars} btg (Target 45%: ${st.targetPenerimaanBars} btg)`,
          },
          {
            label: 'Shift Pagi (08.00–16.00)',
            value: `Stockpile: ${st.shiftPagiBars ?? '-'} · Export: ${resolved.shiftExport.pagi} · Balok: ${resolved.shiftBalok.pagi} · Bulat: ${resolved.shiftBulat.pagi}`,
          },
          {
            label: 'Shift Sore (16.00–24.00)',
            value: `Stockpile: ${st.shiftSoreBars ?? '-'} · Export: ${resolved.shiftExport.sore} · Balok: ${resolved.shiftBalok.sore} · Bulat: ${resolved.shiftBulat.sore}`,
          },
          {
            label: 'Shift Malam (24.00–08.00)',
            value: `Stockpile: ${st.shiftMalamBars ?? '-'} · Export: ${resolved.shiftExport.malam} · Balok: ${resolved.shiftBalok.malam} · Bulat: ${resolved.shiftBulat.malam}`,
          },
          ...(st.notes ? [{ label: tr('Catatan Admin', '管理员备注'), value: st.notes }] : []),
          { label: tr('Diperbarui Oleh', '更新人'), value: st.updatedByName || '-' },
        ],
      });
    });

    documents.forEach((d, idx) => {
      items.push({
        id: `qdoc_${d.id || idx}`,
        category: 'documents',
        module: 'gmgp_docs',
        code: d.documentNumber,
        title: d.title,
        subtitle: `${d.category} · Rev.${d.revisionNumber} · ${d.ownerName}`,
        snippet: d.contentSummary || d.fileName || '',
        meta: d.effectiveDate || '',
        badge: d.approvalStatus,
        badgeClass: statusBadgeClass(d.approvalStatus),
        date: d.effectiveDate,
        searchable: [
          d.documentNumber,
          d.title,
          d.category,
          d.revisionNumber,
          d.ownerName,
          d.approvalStatus,
          d.contentSummary,
          d.fullTextContent || '',
          d.fileName || '',
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('Nomor Dokumen', '文件编号'), value: d.documentNumber },
          { label: tr('Judul', '标题'), value: d.title },
          { label: tr('Kategori', '分类'), value: d.category },
          { label: tr('Revisi', '版本'), value: d.revisionNumber },
          { label: tr('Status', '状态'), value: d.approvalStatus },
          { label: tr('Pemilik', '负责人'), value: d.ownerName },
          { label: tr('Ringkasan', '内容摘要'), value: d.contentSummary || '-' },
        ],
      });
    });

    gmgpDocs.forEach((d, idx) => {
      const catMeta = GMGP_DOC_CATEGORIES.find((c) => c.id === d.category);
      items.push({
        id: `gdoc_${d.id || idx}`,
        category: 'documents',
        module: 'gmgp_docs',
        code: d.documentCode,
        title: d.title,
        subtitle: `${catMeta?.shortLabel || d.category}${d.subCategory ? ` · ${d.subCategory}` : ''} · v${d.version}`,
        snippet: d.description || d.fileName || '',
        meta: d.responsiblePerson || d.uploaderName,
        badge: d.status,
        badgeClass: statusBadgeClass(d.status),
        date: d.issueDate,
        searchable: [
          d.documentCode,
          d.title,
          d.category,
          catMeta?.label || '',
          d.subCategory || '',
          d.description,
          d.responsiblePerson,
          d.uploaderName,
          d.status,
          d.fileName || '',
          d.issueDate,
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('Kode Dokumen', '文件编码'), value: d.documentCode },
          { label: tr('Judul', '标题'), value: d.title },
          { label: tr('Kategori', '分类'), value: catMeta?.label || d.category },
          ...(d.subCategory
            ? [{ label: tr('Sub Kategori', '子分类'), value: d.subCategory }]
            : []),
          { label: tr('Versi', '版本'), value: `v${d.version}` },
          { label: tr('Status', '状态'), value: d.status },
          { label: tr('Penanggung Jawab', '负责人'), value: d.responsiblePerson || '-' },
          { label: tr('Deskripsi', '说明'), value: d.description || '-' },
          ...(d.fileName ? [{ label: tr('Lampiran File', '附件'), value: d.fileName }] : []),
        ],
      });
    });

    products.forEach((p, idx) => {
      const catLbl = productCategoryLabel(p.category);
      items.push({
        id: `prd_${p.id || idx}`,
        category: 'products',
        module: 'settings',
        code: p.code,
        title: p.name,
        subtitle: `${catLbl} · Rev.${p.specRevision}${p.steelGrade ? ` · ${p.steelGrade}` : ''}`,
        snippet: [p.customerName, p.standardReference, p.specificationDetail?.profileSize]
          .filter(Boolean)
          .join(' · '),
        meta: p.isActive ? tr('Aktif', '启用') : tr('Nonaktif', '停用'),
        badge: catLbl,
        badgeClass: p.isActive ? 'bg-violet-50 text-violet-700 border-violet-200' : DEFAULT_BADGE,
        searchable: [
          p.code,
          p.name,
          p.category,
          catLbl,
          p.specRevision,
          p.customerName || '',
          p.steelGrade || '',
          p.standardReference || '',
          p.specificationDetail?.profileSize || '',
          p.specificationDetail?.notes || '',
        ]
          .join(' ')
          .toLowerCase(),
        details: [
          { label: tr('Kode Produk', '产品编码'), value: p.code },
          { label: tr('Nama Produk', '产品名称'), value: p.name },
          { label: tr('Kategori', '类别'), value: catLbl },
          { label: tr('Revisi Spesifikasi', '规格版本'), value: p.specRevision },
          ...(p.steelGrade ? [{ label: 'Steel Grade', value: p.steelGrade }] : []),
          ...(p.standardReference
            ? [{ label: tr('Standar Referensi', '参考标准'), value: p.standardReference }]
            : []),
          ...(p.customerName
            ? [{ label: tr('Pelanggan', '客户'), value: p.customerName }]
            : []),
          {
            label: tr('Status', '状态'),
            value: p.isActive ? tr('Aktif', '启用') : tr('Nonaktif', '停用'),
          },
        ],
      });
    });

    collagePhotos.forEach((ph, idx) => {
      items.push({
        id: `col_${ph.id || idx}`,
        category: 'collage',
        module: 'dashboard',
        code: `#${ph.sortOrder || idx + 1}`,
        title: ph.title,
        subtitle: tr(`Galeri Foto Divisi · ${ph.createdByName || ''}`, `部门相册 · ${ph.createdByName || ''}`),
        snippet: ph.caption || '',
        meta: tr('Foto Dokumentasi', '相册照片'),
        searchable: [ph.title, ph.caption || '', ph.createdByName || ''].join(' ').toLowerCase(),
        details: [
          { label: tr('Judul Foto', '照片标题'), value: ph.title },
          { label: tr('Keterangan', '说明'), value: ph.caption || '-' },
          { label: tr('Diunggah Oleh', '上传人'), value: ph.createdByName || '-' },
        ],
      });
    });

    return items;
  }, [
    orgMembers,
    ncrs,
    capas,
    inspections,
    operationalConditions,
    stockpileTargets,
    documents,
    gmgpDocs,
    products,
    collagePhotos,
    groupUnitLabel,
    productCategoryLabel,
    operationalImpactLabel,
    dateLocale,
    tr,
  ]);

  const tokens = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query]
  );

  // Filter matching query tokens across ALL categories (for chip counts)
  const matchedByQuery = useMemo(() => {
    if (tokens.length === 0) return allItems;
    return allItems.filter((item) => tokens.every((t) => item.searchable.includes(t)));
  }, [allItems, tokens]);

  const countsByCategory = useMemo(() => {
    const map: Record<SearchDbCategory, number> = {
      ALL: matchedByQuery.length,
      personel: 0,
      prestasi: 0,
      pelanggaran: 0,
      capa: 0,
      inspection: 0,
      operational: 0,
      stockpile: 0,
      documents: 0,
      products: 0,
      collage: 0,
    };
    matchedByQuery.forEach((it) => {
      map[it.category] += 1;
    });
    return map;
  }, [matchedByQuery]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'ALL') return matchedByQuery;
    return matchedByQuery.filter((it) => it.category === selectedCategory);
  }, [matchedByQuery, selectedCategory]);

  // Group items by category for clean display
  const groupedResults = useMemo(() => {
    const order: Array<Exclude<SearchDbCategory, 'ALL'>> = [
      'personel',
      'prestasi',
      'pelanggaran',
      'capa',
      'inspection',
      'operational',
      'stockpile',
      'documents',
      'products',
      'collage',
    ];
    const bucket = new Map<Exclude<SearchDbCategory, 'ALL'>, IndexedItem[]>();
    filteredItems.forEach((item) => {
      const list = bucket.get(item.category) || [];
      list.push(item);
      bucket.set(item.category, list);
    });
    return order
      .map((cat) => ({ cat, items: bucket.get(cat) || [] }))
      .filter((g) => g.items.length > 0);
  }, [filteredItems]);

  const handleFocus = () => {
    setPanelOpen(true);
    void loadGmgpDocsOnce();
  };

  const handleClear = () => {
    setQuery('');
    setSelectedCategory('ALL');
    setShowAllInCategory(false);
    inputRef.current?.focus();
  };

  const chipKeys: SearchDbCategory[] = [
    'ALL',
    'personel',
    'prestasi',
    'pelanggaran',
    'capa',
    'inspection',
    'operational',
    'stockpile',
    'documents',
    'products',
    'collage',
  ];

  const showResults = panelOpen && (tokens.length > 0 || selectedCategory !== 'ALL');

  return (
    <section
      ref={containerRef}
      aria-label={tr('Dashboard Pencarian Seluruh Database', '全库统一搜索面板')}
      className="relative z-20"
    >
      {/* Main Search Card — positioned prominently between Hero Banner and KPI Cards */}
      <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl shadow-sm transition-all focus-within:border-[#2563A6] focus-within:ring-2 focus-within:ring-[#2563A6]/15 overflow-hidden">
        <div className="px-3.5 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Search Input Row */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#102A43] text-cyan-300 flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <input
                ref={inputRef}
                type="text"
                value={query}
                onFocus={handleFocus}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPanelOpen(true);
                  setShowAllInCategory(false);
                  void loadGmgpDocsOnce();
                }}
                placeholder={tr(
                  'Cari semua database: nama karyawan, ID card, inspeksi, prestasi, pelanggaran, CAPA, operasi, dokumen...',
                  '搜索全部数据库：员工姓名、工牌号、检验单、表彰、违规、CAPA、运行、文件...'
                )}
                className="w-full bg-transparent text-sm text-[#102A43] placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label={tr('Hapus pencarian', '清除搜索')}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-slate-200 bg-slate-50 text-[10px] font-mono font-semibold text-slate-500 shrink-0">
              Ctrl K
            </kbd>
          </div>

          {/* Right Summary Pill & Quick Filter Toggle */}
          <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0 border-t lg:border-t-0 border-slate-100 pt-2 lg:pt-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-semibold text-[#102A43]">
              <Database className="w-3.5 h-3.5 text-[#2563A6]" />
              <span className="tabular-nums">
                {allItems.length.toLocaleString(dateLocale)}{' '}
                {tr('data terindeks', '条数据已索引')}
              </span>
              {loadingGmgpDocs && (
                <Loader2 className="w-3 h-3 animate-spin text-[#2563A6] ml-0.5" />
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                if (panelOpen) {
                  setPanelOpen(false);
                } else {
                  setPanelOpen(true);
                  void loadGmgpDocsOnce();
                  inputRef.current?.focus();
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                panelOpen
                  ? 'bg-[#102A43] text-white'
                  : 'bg-sky-50 text-[#2563A6] hover:bg-sky-100 border border-sky-200'
              }`}
            >
              {panelOpen
                ? tr('Tutup Filter', '收起筛选')
                : tr('Filter Database', '筛选数据库')}
            </button>
          </div>
        </div>

        {/* Category Filter Strip (visible when search panel is open) */}
        {panelOpen && (
          <div className="px-3.5 sm:px-5 py-2.5 border-t border-slate-100 bg-slate-50/70 flex items-center gap-1.5 overflow-x-auto">
            {chipKeys.map((key) => {
              const active = selectedCategory === key;
              const count = countsByCategory[key];
              const meta = key === 'ALL' ? null : categoryMeta[key];
              const Icon = meta?.icon || Database;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(key);
                    setShowAllInCategory(false);
                    if (key === 'documents') void loadGmgpDocsOnce();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? meta?.chipActive || 'bg-[#102A43] text-white border-[#102A43]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{key === 'ALL' ? tr('Semua Database', '全部数据库') : meta!.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Quick hints when panel is open but no query/filter chosen yet */}
        {panelOpen && !showResults && (
          <div className="px-3.5 sm:px-5 py-3 border-t border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-slate-600">
                {tr('Coba cari cepat:', '快捷搜索：')}
              </span>
              {['GRUP A', 'GRUP B', 'GRUP C', 'GMI', 'K3', 'BAJA BALOK', 'SHIFT PAGI'].map(
                (term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setQuery(term);
                      void loadGmgpDocsOnce();
                    }}
                    className="px-2 py-0.5 rounded bg-slate-100 hover:bg-sky-50 hover:text-[#2563A6] text-slate-700 font-mono text-[11px] transition-colors cursor-pointer"
                  >
                    {term}
                  </button>
                )
              )}
            </div>
            {gmgpDocsError && <span className="text-amber-700 text-[11px]">{gmgpDocsError}</span>}
          </div>
        )}

        {/* Grouped Live Results Panel */}
        {showResults && (
          <div className="border-t border-slate-200 bg-white max-h-[62vh] overflow-y-auto">
            <div className="sticky top-0 z-10 px-4 sm:px-5 py-2.5 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-semibold text-[#102A43]">
                {tokens.length > 0
                  ? tr(
                      `Ditemukan ${filteredItems.length} hasil untuk "${query.trim()}"`,
                      `共找到 ${filteredItems.length} 条与 “${query.trim()}” 匹配的数据`
                    )
                  : tr(
                      `Menampilkan ${filteredItems.length} data ${selectedCategory === 'ALL' ? '' : categoryMeta[selectedCategory].label}`,
                      `正在显示 ${filteredItems.length} 条${selectedCategory === 'ALL' ? '数据' : categoryMeta[selectedCategory].label}`
                    )}
              </div>
              <div className="flex items-center gap-2">
                {(query || selectedCategory !== 'ALL') && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="text-[#2563A6] hover:underline font-semibold cursor-pointer"
                  >
                    {tr('Reset', '重置')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  className="text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                >
                  {tr('Tutup', '关闭')}
                </button>
              </div>
            </div>

            {groupedResults.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Search className="w-7 h-7 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-700">
                  {tr('Tidak ada data yang cocok', '未找到匹配数据')}
                </div>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Coba gunakan kata kunci lain seperti nama karyawan, nomor ID Card, nomor laporan (INS/LPR/LPL/CAPA), atau lokasi area.',
                    '请尝试其他关键词，如员工姓名、工牌号、报告编号（INS/LPR/LPL/CAPA）或区域名称。'
                  )}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {groupedResults.map(({ cat, items }) => {
                  const meta = categoryMeta[cat];
                  const Icon = meta.icon;
                  const limitCount =
                    selectedCategory === 'ALL'
                      ? showAllInCategory
                        ? 30
                        : 5
                      : showAllInCategory
                      ? 100
                      : 20;
                  const visibleItems = items.slice(0, limitCount);
                  const hiddenCount = items.length - visibleItems.length;

                  return (
                    <div key={cat} className="p-3 sm:p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#102A43]">
                          <span
                            className={`w-6 h-6 rounded-md border flex items-center justify-center ${meta.color}`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                          <span>{meta.label}</span>
                          <span className="font-mono text-[11px] font-semibold text-slate-500">
                            ({items.length})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPanelOpen(false);
                            onNavigate(visibleItems[0].module);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                        >
                          <span>{tr('Buka Modul', '打开模块')}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {visibleItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedItem(item)}
                            className="text-left p-3 rounded-xl border border-slate-200 bg-white hover:border-[#2563A6]/60 hover:bg-sky-50/40 transition-colors cursor-pointer flex flex-col justify-between gap-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-[#102A43]">
                                    <HighlightText text={item.code} tokens={tokens} />
                                  </span>
                                  {item.badge && (
                                    <span
                                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                        item.badgeClass || DEFAULT_BADGE
                                      }`}
                                    >
                                      {item.badge}
                                    </span>
                                  )}
                                </div>
                                <div className="font-display font-bold text-xs sm:text-[13px] text-[#102A43] mt-1 line-clamp-1">
                                  <HighlightText text={item.title} tokens={tokens} />
                                </div>
                              </div>
                              {item.date && (
                                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                  {item.date.slice(0, 10)}
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] text-slate-600 line-clamp-1">
                              <HighlightText text={item.subtitle} tokens={tokens} />
                            </div>
                            {item.snippet && (
                              <div className="text-[11px] text-slate-500 line-clamp-2 leading-snug">
                                <HighlightText text={item.snippet} tokens={tokens} />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>

                      {hiddenCount > 0 && (
                        <div className="pt-1 px-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory(cat);
                              setShowAllInCategory(true);
                            }}
                            className="text-[11px] font-semibold text-[#2563A6] hover:underline cursor-pointer"
                          >
                            {tr(
                              `Tampilkan ${hiddenCount} hasil lainnya di ${meta.label}...`,
                              `在${meta.label}中查看更多 ${hiddenCount} 条结果...`
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Record Detail Preview Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[88vh] overflow-y-auto shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
                      categoryMeta[selectedItem.category].color
                    }`}
                  >
                    {categoryMeta[selectedItem.category].label}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#102A43]">
                    {selectedItem.code}
                  </span>
                </div>
                <h3 className="font-display font-bold text-base text-[#102A43] mt-1.5 leading-snug">
                  {selectedItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-2.5">
              {selectedItem.details.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-3 py-2 border-b border-slate-100 last:border-b-0 text-xs"
                >
                  <div className="font-semibold text-slate-500">{row.label}</div>
                  <div className="sm:col-span-2 text-[#102A43] whitespace-pre-wrap break-words">
                    {row.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-5 py-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {tr('Tutup', '关闭')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedItem.module;
                  setSelectedItem(null);
                  setPanelOpen(false);
                  onNavigate(target);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1b3c5c] cursor-pointer"
              >
                <span>{tr('Buka di Modul Terkait', '前往对应模块')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
