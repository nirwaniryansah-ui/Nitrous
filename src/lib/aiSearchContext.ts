import {
  getInspectionDeputyPicLabel,
  getInspectionGroupPicLabel,
  getScoreCategoryMeta,
  resolveDailyTargets,
  type CapaRecord,
  type GmgpDocument,
  type InspectionRecord,
  type NcrRecord,
  type OperationalCondition,
  type OrgMember,
  type ProductMaster,
  type QualityDocument,
  type ScoreRecord,
  type StockpileTarget,
} from '../types/qmgp';

export interface AiSearchDatasets {
  inspections: InspectionRecord[];
  operationalConditions: OperationalCondition[];
  ncrs: NcrRecord[];
  capas: CapaRecord[];
  documents: QualityDocument[];
  gmgpDocs: GmgpDocument[];
  orgMembers: OrgMember[];
  stockpileTargets: StockpileTarget[];
  scoreRecords: ScoreRecord[];
  products: ProductMaster[];
}

export interface AiMatchedSourcesSummary {
  inspections: number;
  operationalConditions: number;
  ncrs: number;
  capas: number;
  orgMembers: number;
  stockpileTargets: number;
  scoreRecords: number;
  products: number;
  documents: number;
  gmgpDocs: number;
  usedFallbackRecent: boolean;
}

export interface AiIndexedDocPayload {
  source: 'QUALITY_DOC' | 'GMGP_DOC_CENTER';
  documentNumber: string;
  revisionNumber: string;
  title: string;
  category: string;
  approvalStatus: string;
  effectiveDate?: string;
  responsiblePerson?: string;
  contentSummary: string;
  fullTextContent: string;
  relevanceScore: number;
}

export interface AiQueryContextResult {
  queryTokens: string[];
  documents: AiIndexedDocPayload[];
  operationalSummary: Record<string, unknown>;
  matchedSources: AiMatchedSourcesSummary;
}

const STOP_WORDS = new Set([
  'dan', 'yang', 'di', 'ke', 'dari', 'ini', 'itu', 'pada', 'dengan', 'untuk',
  'adalah', 'ada', 'saya', 'aku', 'kami', 'kita', 'anda', 'tolong', 'mohon',
  'bisa', 'dapat', 'cari', 'carikan', 'tampilkan', 'lihat', 'cek', 'periksa',
  'data', 'info', 'informasi', 'tentang', 'mengenai', 'terkait', 'apa', 'apakah',
  'siapa', 'berapa', 'bagaimana', 'dimana', 'kapan', 'kenapa', 'mengapa', 'mana',
  'saja', 'kah', 'nya', 'juga', 'atau', 'serta', 'agar', 'supaya', 'oleh',
  'dalam', 'akan', 'telah', 'sudah', 'belum', 'tidak', 'bukan', 'semua', 'seluruh',
  'setiap', 'saat', 'terbaru', 'terkini', 'daftar', 'list', 'kasih', 'berikan',
  'buat', 'buatkan', 'susun', 'ringkas', 'jelaskan', 'sebutkan', 'hitung', 'jumlah',
  'the', 'is', 'are', 'of', 'in', 'to', 'for', 'and', 'or', 'on', 'at', 'by', 'with',
  'what', 'who', 'when', 'where', 'how', 'show', 'find', 'search', 'all', 'list',
]);

const GROUP_INTENT_RE = /\bgrup\s*([abc])\b/gi;

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .toLowerCase()
    .replace(/[_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractQueryTokens(rawQuery: string, historyTexts: string[] = []): {
  primaryTokens: string[];
  contextTokens: string[];
  normalizedQuery: string;
  explicitGroups: string[];
  explicitDates: string[];
} {
  const normalizedQuery = normalizeText(rawQuery);

  const explicitGroups = new Set<string>();
  let groupMatch: RegExpExecArray | null;
  GROUP_INTENT_RE.lastIndex = 0;
  while ((groupMatch = GROUP_INTENT_RE.exec(rawQuery)) !== null) {
    explicitGroups.add(`GRUP ${groupMatch[1].toUpperCase()}`);
  }

  const explicitDates = new Set<string>();
  const isoDates = rawQuery.match(/\b\d{4}-\d{2}(?:-\d{2})?\b/g) || [];
  isoDates.forEach((d) => explicitDates.add(d));
  const dmyDates = rawQuery.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g) || [];
  dmyDates.forEach((raw) => {
    const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw);
    if (m) {
      explicitDates.add(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`);
    }
  });

  const tokenize = (text: string): string[] => {
    const parts = normalizeText(text)
      .replace(/[^\p{L}\p{N}\-:.]/gu, ' ')
      .split(/\s+/)
      .map((t) => t.replace(/^[.:-]+|[.:-]+$/g, ''))
      .filter(Boolean);

    const out: string[] = [];
    for (const part of parts) {
      if (STOP_WORDS.has(part)) continue;
      if (
        part.length >= 2 ||
        (/^[abc]$/i.test(part) && /\bgrup\b/i.test(text)) ||
        /\p{Script=Han}/u.test(part)
      ) {
        out.push(part);
      }
    }
    return Array.from(new Set(out)).slice(0, 24);
  };

  const primaryTokens = tokenize(rawQuery);
  const recentHistory = historyTexts.slice(-2).join(' ');
  const contextTokens = tokenize(recentHistory)
    .filter((t) => !primaryTokens.includes(t))
    .slice(0, 10);

  return {
    primaryTokens,
    contextTokens,
    normalizedQuery,
    explicitGroups: Array.from(explicitGroups),
    explicitDates: Array.from(explicitDates),
  };
}

function scoreRecord(
  haystack: string,
  exactCodes: string[],
  tokens: string[],
  contextTokens: string[],
  normalizedQuery: string,
  explicitGroups: string[],
  explicitDates: string[],
  recordGroup?: string,
  recordDate?: string
): { score: number; matchedPrimary: number } {
  let score = 0;
  let matchedPrimary = 0;
  const hay = normalizeText(haystack);
  const codeHay = exactCodes.map((c) => normalizeText(c)).filter(Boolean);

  if (explicitGroups.length > 0 && recordGroup) {
    const gNorm = recordGroup.toUpperCase();
    if (explicitGroups.some((g) => gNorm.includes(g))) {
      score += 18;
      matchedPrimary += 1;
    }
  }

  if (explicitDates.length > 0 && recordDate) {
    if (explicitDates.some((d) => recordDate.startsWith(d) || recordDate.includes(d))) {
      score += 24;
      matchedPrimary += 1;
    }
  }

  if (normalizedQuery.length >= 6 && hay.includes(normalizedQuery)) {
    score += 28;
    matchedPrimary += 2;
  }

  for (const tok of tokens) {
    const isNumeric = /\d/.test(tok);
    if (codeHay.some((c) => c === tok)) {
      score += 35;
      matchedPrimary += 1;
      continue;
    }
    if (codeHay.some((c) => c.includes(tok) && tok.length >= 3)) {
      score += 20;
      matchedPrimary += 1;
      continue;
    }
    if (hay.includes(tok)) {
      score += isNumeric ? 14 : tok.length >= 5 ? 9 : 6;
      matchedPrimary += 1;
    }
  }

  if (tokens.length <= 4 && matchedPrimary > 0) {
    for (const cTok of contextTokens) {
      if (hay.includes(cTok)) {
        score += 2;
      }
    }
  }

  return { score, matchedPrimary };
}

function detectIntentBoosts(rawQuery: string) {
  const q = normalizeText(rawQuery);
  return {
    inspeksi: /inspeksi|baja|lebar|balok|bulat|export|lot|heat|dimensi|berat|visual|cacat|parah|sedang|menengah|ok|ng|hold|pending|检验|钢坯|缺陷/.test(q),
    operasional: /operasional|delay|terlambat|keterlambatan|cuaca|hujan|padat|antre|kepadatan|area|hambatan|kendala|延误|天气|拥堵/.test(q),
    ncr: /ncr|pelanggaran|sanksi|indisipliner|prestasi|disiplin|temuan|ketidaksesuaian|minor|major|critical|违规|处罚|表彰|不合格/.test(q),
    capa: /capa|evaluasi|korektif|preventif|5\s*why|fishbone|akar masalah|tindak lanjut|deadline|efektivitas|纠正|预防|整改/.test(q),
    personel: /karyawan|personel|pegawai|member|anggota|id\s*card|nomor\s*id|nik|jabatan|posisi|pj|wpj|penanggung\s*jawab|supervisor|sekretaris|admin|skill|level|struktur|tim|员工|工牌|负责人|级别/.test(q),
    stockpile: /stockpile|stockfile|stok|target|pencapaian|penerimaan|incoming|batang|shift|pagi|sore|malam|45%|目标|达成率|库存|班次/.test(q),
    score: /score|perbaikan teknis|resiko kesehatan|risiko kesehatan|resiko keselamatan|risiko keselamatan|manajemen tetap|tanda penanda|perhatian.*perempuan|sop.*visual|penghargaan|saran proyek|ide emas|perbaikan unggulan|ide kolektif|sebelum|sesudah|改善|金点子|表彰奖/.test(q),
    produk: /produk|spesifikasi|toleransi|grade|customer|pelanggan|panjang|lebar|tebal|diameter|standar|产品|规格|公差/.test(q),
    dokumen: /sop|dokumen|prosedur|instruksi|wi|work instruction|kebijakan|manual|revisi|formulir|policy|approved|terkendali|文件|制度|标准/.test(q),
    isSummary: /ringkas|rangkum|laporan|tren|statistik|rekap|keseluruhan|total|semua|dashboard|overview|总结|报告|统计|趋势/.test(q),
  };
}

function safeDateSlice(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val.slice(0, 16).replace('T', ' ');
  return '';
}

function compactInspection(i: InspectionRecord) {
  const rec: Record<string, unknown> = {
    no: i.inspectionNumber,
    tanggal: safeDateSlice(i.inspectionDate),
    kategori: i.category,
    grup: i.groupUnit || '',
    shift: i.shift || '',
    pj: getInspectionGroupPicLabel(i),
    wpj: getInspectionDeputyPicLabel(i),
    produk: i.productName,
    noProduksi: i.productionNumber,
    lot: i.lotNumber,
    heat: i.heatNumber,
    qty: i.quantity,
    lokasi: i.location,
    status: i.evaluationStatus,
  };
  if (i.inspectorName) rec.inspector = i.inspectorName;
  if (i.dailyInspection) {
    rec.harian = {
      penerimaan: i.dailyInspection.penerimaan,
      bajaExport: i.dailyInspection.bajaExport,
      totalHarian: i.dailyInspection.totalHarian,
      ...(i.dailyInspection.notes ? { catatan: i.dailyInspection.notes.slice(0, 180) } : {}),
    };
  }
  if (i.defectSummary) {
    rec.cacat = {
      parah: i.defectSummary.tingkatParah,
      sedang: i.defectSummary.tingkatSedang,
      menengah: i.defectSummary.tingkatMenengah,
      ...(i.defectSummary.keteranganParah ? { ketParah: i.defectSummary.keteranganParah.slice(0, 140) } : {}),
      ...(i.defectSummary.keteranganSedang ? { ketSedang: i.defectSummary.keteranganSedang.slice(0, 140) } : {}),
      ...(i.defectSummary.keteranganMenengah ? { ketMenengah: i.defectSummary.keteranganMenengah.slice(0, 140) } : {}),
    };
  }
  if (i.targetEvaluation) {
    rec.evaluasiTarget = {
      targetMet: i.targetEvaluation.targetMet,
      ...(i.targetEvaluation.penerimaanSharePct !== undefined
        ? { penerimaanPct: i.targetEvaluation.penerimaanSharePct }
        : {}),
      ...(i.targetEvaluation.shortfallReason
        ? { alasanTidakTercapai: i.targetEvaluation.shortfallReason.slice(0, 220) }
        : {}),
      ...(i.targetEvaluation.missedTargets?.length
        ? { targetBelumTercapai: i.targetEvaluation.missedTargets }
        : {}),
    };
  }
  if (i.visualInspection?.visualResult && i.visualInspection.visualResult !== 'Sesuai') {
    rec.visual = `${i.visualInspection.visualResult}: ${[
      i.visualInspection.surfaceDefects,
      i.visualInspection.cracksOrDeformation,
      i.visualInspection.remarks,
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 160)}`;
  }
  if (i.evaluationNotes) rec.catatanEvaluasi = i.evaluationNotes.slice(0, 180);
  if (i.evaluatedByName) rec.dievaluasiOleh = i.evaluatedByName;
  return rec;
}

function compactOperational(o: OperationalCondition) {
  return {
    no: o.conditionNumber,
    waktu: safeDateSlice(o.recordedAt),
    shift: o.shift || '',
    grup: o.groupUnit || '',
    lokasi: o.location,
    cuaca: o.weather,
    kepadatanPengiriman: o.deliveryCongestion,
    ketersediaanArea: o.inspectionAreaAvailability,
    dampak: o.operationalImpact,
    delayMenit: o.delayMinutes,
    pelapor: o.recordedByName,
    ...(o.remarks ? { keterangan: o.remarks.slice(0, 220) } : {}),
  };
}

function compactNcr(n: NcrRecord) {
  return {
    no: n.ncrNumber,
    jenis: n.reportType || 'Pelanggaran',
    ...(n.violationCategory ? { kategoriPelanggaran: n.violationCategory } : {}),
    ...(n.employeeIdCard ? { idKaryawan: n.employeeIdCard } : {}),
    ...(n.groupUnit ? { grup: n.groupUnit } : {}),
    ...(n.teamMembers ? { anggotaTim: n.teamMembers.slice(0, 200) } : {}),
    noInspeksi: n.inspectionNumber || '',
    produk: n.productName,
    kategoriProduk: n.category,
    lot: n.lotNumber || '',
    severity: n.severity,
    status: n.status,
    penanggungJawab: n.responsiblePerson,
    targetSelesai: n.targetDate,
    deskripsi: (n.description || '').slice(0, 320),
    ...(n.rootCause ? { akarMasalah: n.rootCause.slice(0, 220) } : {}),
    ...(n.verificationNotes ? { catatanVerifikasi: n.verificationNotes.slice(0, 180) } : {}),
    hasFotoSanksi: Boolean(n.sanctionPhotoIds?.length),
  };
}

function compactCapa(c: CapaRecord) {
  const out: Record<string, unknown> = {
    no: c.capaNumber,
    noNcr: c.ncrNumber,
    status: c.status,
    deadline: c.deadline,
    pic: c.picName,
    ...(c.picIdCard ? { idPic: c.picIdCard } : {}),
    ...(c.wakilPicName ? { wakilPic: c.wakilPicName } : {}),
    ...(c.employeeName ? { karyawan: c.employeeName } : {}),
    ...(c.employeeIdCard ? { idKaryawan: c.employeeIdCard } : {}),
    ...(c.teamMembers ? { anggotaTim: c.teamMembers.slice(0, 180) } : {}),
    ...(c.violationCategory ? { kategoriPelanggaran: c.violationCategory } : {}),
    tindakanKorektif: (c.correctiveAction || '').slice(0, 260),
    tindakanPreventif: (c.preventiveAction || '').slice(0, 260),
    ...(c.rootCauseAnalysis ? { analisisAkarMasalah: c.rootCauseAnalysis.slice(0, 240) } : {}),
    ...(c.effectivenessResult ? { hasilEfektivitas: c.effectivenessResult.slice(0, 180) } : {}),
    hasFotoEvaluasi: Boolean(c.evaluationPhotoIds?.length),
  };
  if (c.fiveWhy && Object.values(c.fiveWhy).some(Boolean)) {
    out.fiveWhy = c.fiveWhy;
  }
  return out;
}

function compactMember(m: OrgMember) {
  return {
    nama: m.fullName,
    idCard: m.idCardNumber,
    ...(m.divisionOrigin ? { asalDivisi: m.divisionOrigin } : {}),
    grup: m.groupUnit,
    jabatan: m.position,
    ...(m.notes ? { catatan: m.notes.slice(0, 180) } : {}),
  };
}

function compactStockpile(t: StockpileTarget) {
  const daily = resolveDailyTargets(t);
  return {
    tanggal: t.date,
    totalIncomingStockpile: t.totalIncomingBars,
    targetPenerimaanPct: t.targetPenerimaanPct,
    targetPenerimaanBars: t.targetPenerimaanBars,
    targetBajaExportTotal: daily.bajaExportTotal,
    targetBajaBalokTotal: daily.bajaBalokTotal,
    targetBajaBulatTotal: daily.bajaBulatTotal,
    targetBajaExportPerGrup: daily.bajaExportPerGroup,
    targetBajaBalokPerGrup: daily.bajaBalokPerGroup,
    targetBajaBulatPerGrup: daily.bajaBulatPerGroup,
    shiftPagiTargetBars: t.targetShiftPagiBars ?? t.shiftPagiBars,
    shiftSoreTargetBars: t.targetShiftSoreBars ?? t.shiftSoreBars,
    shiftMalamTargetBars: t.targetShiftMalamBars ?? t.shiftMalamBars,
    shiftExport: daily.shiftExport,
    shiftBalok: daily.shiftBalok,
    shiftBulat: daily.shiftBulat,
    ...(t.notes ? { catatan: t.notes.slice(0, 180) } : {}),
    diperbaruiOleh: t.updatedByName,
  };
}

function compactScore(s: ScoreRecord) {
  const meta = getScoreCategoryMeta(s.section, s.subCategory);
  return {
    bagian: s.section,
    kategori: meta.label,
    judul: s.title,
    tipePengajuan: s.submissionType,
    ...(s.teamName ? { namaTim: s.teamName } : {}),
    ...(s.groupUnit ? { grup: s.groupUnit } : {}),
    tanggal: s.eventDate,
    peserta: (s.participants || []).map((p) => `${p.name} (ID: ${p.idCardNumber})`),
    ...(s.description ? { deskripsi: s.description.slice(0, 300) } : {}),
    hasFotoSebelumSesudah: Boolean(s.beforePhotoUrl && s.afterPhotoUrl),
    hasFotoPenerimaanPenghargaan: Boolean(s.awardPhotoUrl),
  };
}

function compactProduct(p: ProductMaster) {
  return {
    kode: p.code,
    nama: p.name,
    kategori: p.category,
    revisi: p.specRevision,
    customer: p.customerName || '',
    steelGrade: p.steelGrade || '',
    standar: p.standardReference || '',
    aktif: p.isActive,
    ...(p.standardLengthMm ? { panjangMm: p.standardLengthMm } : {}),
    ...(p.standardWidthMm ? { lebarMm: p.standardWidthMm } : {}),
    ...(p.standardThicknessMm ? { tebalMm: p.standardThicknessMm } : {}),
    ...(p.standardDiameterMm ? { diameterMm: p.standardDiameterMm } : {}),
    ...(p.toleranceMinMm !== undefined || p.toleranceMaxMm !== undefined
      ? { toleransiMm: `${p.toleranceMinMm ?? '-'} s/d ${p.toleranceMaxMm ?? '-'}` }
      : {}),
    ...(p.standardWeightKg ? { beratStandarKg: p.standardWeightKg } : {}),
  };
}

export function buildAiQueryContext(
  userQuery: string,
  historyTexts: string[],
  datasets: AiSearchDatasets
): AiQueryContextResult {
  const {
    primaryTokens,
    contextTokens,
    normalizedQuery,
    explicitGroups,
    explicitDates,
  } = extractQueryTokens(userQuery, historyTexts);
  const intent = detectIntentBoosts(userQuery);

  const pickTop = <T,>(
    items: T[],
    getSearchData: (item: T) => {
      haystack: string;
      codes: string[];
      group?: string;
      date?: string;
    },
    limit: number,
    fallbackCount: number
  ): { selected: T[]; matchedCount: number; usedFallback: boolean } => {
    if (items.length === 0) return { selected: [], matchedCount: 0, usedFallback: false };

    const scored = items.map((item, idx) => {
      const sd = getSearchData(item);
      const res = scoreRecord(
        sd.haystack,
        sd.codes,
        primaryTokens,
        contextTokens,
        normalizedQuery,
        explicitGroups,
        explicitDates,
        sd.group,
        sd.date
      );
      return { item, score: res.score, matchedPrimary: res.matchedPrimary, idx };
    });

    const matched = scored
      .filter((s) => s.matchedPrimary > 0)
      .sort((a, b) => b.score - a.score || a.idx - b.idx);

    if (matched.length > 0) {
      return {
        selected: matched.slice(0, limit).map((s) => s.item),
        matchedCount: matched.length,
        usedFallback: false,
      };
    }

    return {
      selected: items.slice(0, fallbackCount),
      matchedCount: 0,
      usedFallback: fallbackCount > 0,
    };
  };

  const groupStats = (['GRUP A', 'GRUP B', 'GRUP C'] as const).map((g) => {
    const rows = datasets.inspections.filter((i) => i.groupUnit === g);
    return {
      grup: g,
      totalInspeksi: rows.length,
      OK: rows.filter((r) => r.evaluationStatus === 'OK').length,
      NG: rows.filter((r) => r.evaluationStatus === 'NG').length,
      HOLD: rows.filter((r) => r.evaluationStatus === 'HOLD').length,
      PENDING: rows.filter((r) => r.evaluationStatus === 'PENDING').length,
      totalPenerimaanBatang: rows.reduce((s, r) => s + Number(r.dailyInspection?.penerimaan || 0), 0),
      totalBajaExportBatang: rows.reduce((s, r) => s + Number(r.dailyInspection?.bajaExport || 0), 0),
      totalHarianBatang: rows.reduce((s, r) => s + Number(r.dailyInspection?.totalHarian || 0), 0),
      cacatParah: rows.reduce((s, r) => s + Number(r.defectSummary?.tingkatParah || 0), 0),
      cacatSedang: rows.reduce((s, r) => s + Number(r.defectSummary?.tingkatSedang || 0), 0),
      cacatMenengah: rows.reduce((s, r) => s + Number(r.defectSummary?.tingkatMenengah || 0), 0),
    };
  });

  const scoreBySubCategory: Record<string, number> = {};
  for (const s of datasets.scoreRecords) {
    const label = getScoreCategoryMeta(s.section, s.subCategory).label;
    scoreBySubCategory[label] = (scoreBySubCategory[label] || 0) + 1;
  }

  const aggregates = {
    inspeksi: {
      total: datasets.inspections.length,
      status: {
        OK: datasets.inspections.filter((i) => i.evaluationStatus === 'OK').length,
        NG: datasets.inspections.filter((i) => i.evaluationStatus === 'NG').length,
        HOLD: datasets.inspections.filter((i) => i.evaluationStatus === 'HOLD').length,
        PENDING: datasets.inspections.filter((i) => i.evaluationStatus === 'PENDING').length,
      },
      kategori: {
        'BAJA LEBAR': datasets.inspections.filter((i) => i.category === 'BAJA LEBAR').length,
        'BAJA BALOK': datasets.inspections.filter((i) => i.category === 'BAJA BALOK').length,
        'BAJA BULAT': datasets.inspections.filter((i) => i.category === 'BAJA BULAT').length,
      },
      perGrup: groupStats,
    },
    operasional: {
      totalCatatan: datasets.operationalConditions.length,
      totalDelayMenit: datasets.operationalConditions.reduce(
        (s, o) => s + Number(o.delayMinutes || 0),
        0
      ),
    },
    ncr: {
      total: datasets.ncrs.length,
      prestasi: datasets.ncrs.filter((n) => n.reportType === 'Prestasi').length,
      pelanggaran: datasets.ncrs.filter((n) => (n.reportType || 'Pelanggaran') === 'Pelanggaran').length,
      open: datasets.ncrs.filter((n) => n.status === 'Open').length,
      inReview: datasets.ncrs.filter((n) => n.status === 'In Review').length,
      capaRequired: datasets.ncrs.filter((n) => n.status === 'CAPA Required').length,
      verified: datasets.ncrs.filter((n) => n.status === 'Verified').length,
      closed: datasets.ncrs.filter((n) => n.status === 'Closed').length,
    },
    capa: {
      total: datasets.capas.length,
      aktifBelumClosed: datasets.capas.filter((c) => c.status !== 'Closed').length,
      closed: datasets.capas.filter((c) => c.status === 'Closed').length,
    },
    karyawan: {
      total: datasets.orgMembers.length,
      perGrup: datasets.orgMembers.reduce<Record<string, number>>((acc, m) => {
        acc[m.groupUnit] = (acc[m.groupUnit] || 0) + 1;
        return acc;
      }, {}),
    },
    stockpileTarget: {
      totalTanggalTercatat: datasets.stockpileTargets.length,
      tanggalTerbaru: datasets.stockpileTargets[0]?.date || null,
    },
    score: {
      total: datasets.scoreRecords.length,
      jenisCount: datasets.scoreRecords.filter((s) => s.section === 'JENIS').length,
      penghargaanCount: datasets.scoreRecords.filter((s) => s.section === 'PENGHARGAAN').length,
      perKategori: scoreBySubCategory,
    },
    masterProduk: {
      total: datasets.products.length,
    },
    dokumen: {
      qualityDocsTotal: datasets.documents.length,
      qualityDocsApproved: datasets.documents.filter((d) => d.approvalStatus === 'Approved').length,
      gmgpDocCenterTotal: datasets.gmgpDocs.length,
    },
  };

  const insRes = pickTop(
    datasets.inspections,
    (i) => ({
      codes: [i.inspectionNumber, i.productionNumber, i.lotNumber, i.heatNumber],
      group: i.groupUnit,
      date: i.inspectionDate,
      haystack: [
        i.inspectionNumber,
        i.inspectionDate,
        i.category,
        i.groupUnit,
        i.shift,
        i.productName,
        i.productionNumber,
        i.lotNumber,
        i.heatNumber,
        i.location,
        i.inspectorName,
        i.evaluationStatus,
        i.evaluationNotes,
        getInspectionGroupPicLabel(i),
        getInspectionDeputyPicLabel(i),
        i.dailyInspection?.notes,
        i.defectSummary?.keteranganParah,
        i.defectSummary?.keteranganSedang,
        i.defectSummary?.keteranganMenengah,
        i.targetEvaluation?.shortfallReason,
        ...(i.targetEvaluation?.missedTargets || []),
        i.visualInspection?.surfaceDefects,
        i.visualInspection?.cracksOrDeformation,
        i.visualInspection?.remarks,
      ]
        .filter(Boolean)
        .join(' '),
    }),
    intent.inspeksi ? 30 : 18,
    intent.isSummary || intent.inspeksi ? 12 : 5
  );

  const opsRes = pickTop(
    datasets.operationalConditions,
    (o) => ({
      codes: [o.conditionNumber],
      group: o.groupUnit,
      date: o.recordedAt,
      haystack: [
        o.conditionNumber,
        o.recordedAt,
        o.shift,
        o.groupUnit,
        o.location,
        o.weather,
        o.deliveryCongestion,
        o.inspectionAreaAvailability,
        o.operationalImpact,
        o.remarks,
        o.recordedByName,
      ]
        .filter(Boolean)
        .join(' '),
    }),
    intent.operasional ? 25 : 15,
    intent.isSummary || intent.operasional ? 10 : 4
  );

  const ncrRes = pickTop(
    datasets.ncrs,
    (n) => ({
      codes: [n.ncrNumber, n.inspectionNumber || '', n.lotNumber || '', n.employeeIdCard || ''],
      group: n.groupUnit,
      date: n.targetDate,
      haystack: [
        n.ncrNumber,
        n.reportType,
        n.violationCategory,
        n.employeeIdCard,
        n.groupUnit,
        n.teamMembers,
        n.inspectionNumber,
        n.productName,
        n.category,
        n.lotNumber,
        n.description,
        n.severity,
        n.rootCause,
        n.responsiblePerson,
        n.targetDate,
        n.status,
        n.verificationNotes,
        n.createdByName,
      ]
        .filter(Boolean)
        .join(' '),
    }),
    intent.ncr ? 25 : 15,
    intent.isSummary || intent.ncr ? 10 : 4
  );

  const capaRes = pickTop(
    datasets.capas,
    (c) => ({
      codes: [
        c.capaNumber,
        c.ncrNumber,
        c.picIdCard || '',
        c.wakilPicIdCard || '',
        c.employeeIdCard || '',
      ],
      date: c.deadline,
      haystack: [
        c.capaNumber,
        c.ncrNumber,
        c.violationCategory,
        c.rootCauseAnalysis,
        c.correctiveAction,
        c.preventiveAction,
        c.picName,
        c.picIdCard,
        c.wakilPicName,
        c.wakilPicIdCard,
        c.employeeName,
        c.employeeIdCard,
        c.teamMembers,
        c.deadline,
        c.effectivenessResult,
        c.status,
        c.approvedByName,
        c.createdByName,
        c.fiveWhy ? Object.values(c.fiveWhy).join(' ') : '',
        c.fishbone ? Object.values(c.fishbone).join(' ') : '',
      ]
        .filter(Boolean)
        .join(' '),
    }),
    intent.capa ? 25 : 15,
    intent.isSummary || intent.capa ? 10 : 4
  );

  const memberRes = pickTop(
    datasets.orgMembers,
    (m) => ({
      codes: [m.idCardNumber],
      group: m.groupUnit,
      haystack: [m.fullName, m.idCardNumber, m.divisionOrigin, m.groupUnit, m.position, m.notes]
        .filter(Boolean)
        .join(' '),
    }),
    intent.personel ? 35 : 18,
    intent.personel ? 20 : 0
  );

  const stockRes = pickTop(
    datasets.stockpileTargets,
    (t) => ({
      codes: [t.date],
      date: t.date,
      haystack: [t.date, t.notes, t.updatedByName, 'stockpile target penerimaan shift'].filter(Boolean).join(' '),
    }),
    intent.stockpile ? 20 : 10,
    intent.stockpile || intent.isSummary ? 8 : 3
  );

  const scoreRes = pickTop(
    datasets.scoreRecords,
    (s) => {
      const meta = getScoreCategoryMeta(s.section, s.subCategory);
      return {
        codes: (s.participants || []).map((p) => p.idCardNumber),
        group: s.groupUnit,
        date: s.eventDate,
        haystack: [
          'score',
          s.section,
          s.subCategory,
          meta.label,
          meta.shortLabel,
          meta.zhLabel,
          meta.description,
          s.title,
          s.submissionType,
          s.teamName,
          s.groupUnit,
          s.description,
          s.eventDate,
          s.participantSummary,
          ...(s.participants || []).flatMap((p) => [p.name, p.idCardNumber, p.groupUnit || '']),
        ]
          .filter(Boolean)
          .join(' '),
      };
    },
    intent.score ? 25 : 12,
    intent.score || intent.isSummary ? 10 : 0
  );

  const productRes = pickTop(
    datasets.products,
    (p) => ({
      codes: [p.code],
      haystack: [
        p.code,
        p.name,
        p.category,
        p.specRevision,
        p.customerName,
        p.steelGrade,
        p.standardReference,
        p.specificationDetail ? JSON.stringify(p.specificationDetail) : '',
        p.toleranceDetail ? JSON.stringify(p.toleranceDetail) : '',
      ]
        .filter(Boolean)
        .join(' '),
    }),
    intent.produk ? 20 : 10,
    intent.produk ? 12 : 0
  );

  const combinedDocs: AiIndexedDocPayload[] = [];
  for (const d of datasets.documents) {
    const res = scoreRecord(
      [d.documentNumber, d.title, d.category, d.contentSummary, d.fullTextContent, d.ownerName]
        .filter(Boolean)
        .join(' '),
      [d.documentNumber],
      primaryTokens,
      contextTokens,
      normalizedQuery,
      explicitGroups,
      explicitDates,
      undefined,
      d.effectiveDate
    );
    const isApproved = d.approvalStatus === 'Approved';
    if (isApproved || res.matchedPrimary > 0) {
      combinedDocs.push({
        source: 'QUALITY_DOC',
        documentNumber: d.documentNumber,
        revisionNumber: d.revisionNumber || 'Rev.0',
        title: d.title,
        category: d.category,
        approvalStatus: d.approvalStatus,
        effectiveDate: d.effectiveDate,
        responsiblePerson: d.ownerName,
        contentSummary: (d.contentSummary || '').slice(0, 1000),
        fullTextContent: (d.fullTextContent || '').slice(0, 6000),
        relevanceScore: res.score + (isApproved ? 5 : 0),
      });
    }
  }

  for (const g of datasets.gmgpDocs) {
    const res = scoreRecord(
      [
        g.documentCode,
        g.title,
        g.category,
        g.subCategory,
        g.description,
        g.responsiblePerson,
        g.uploaderName,
        g.fileName,
      ]
        .filter(Boolean)
        .join(' '),
      [g.documentCode],
      primaryTokens,
      contextTokens,
      normalizedQuery,
      explicitGroups,
      explicitDates,
      undefined,
      g.issueDate
    );
    const isOfficial = g.status === 'Approved' || g.status === 'Published';
    if (isOfficial || res.matchedPrimary > 0) {
      combinedDocs.push({
        source: 'GMGP_DOC_CENTER',
        documentNumber: g.documentCode,
        revisionNumber: g.version || 'v1.0',
        title: g.title,
        category: g.category + (g.subCategory ? ` / ${g.subCategory}` : ''),
        approvalStatus: g.status,
        effectiveDate: g.issueDate,
        responsiblePerson: g.responsiblePerson,
        contentSummary: g.description || '',
        fullTextContent: g.fileName ? `File lampiran: ${g.fileName}` : '',
        relevanceScore: res.score + (isOfficial ? 4 : 0),
      });
    }
  }

  combinedDocs.sort((a, b) => b.relevanceScore - a.relevanceScore);
  const topDocs = combinedDocs.slice(0, 15).map((doc, idx) => ({
    ...doc,
    contentSummary: doc.contentSummary.slice(0, 1000),
    fullTextContent: doc.fullTextContent.slice(0, idx < 3 ? 6000 : 2500),
  }));
  const matchedQualityDocs = combinedDocs.filter(
    (d) => d.source === 'QUALITY_DOC' && d.relevanceScore > 5
  ).length;
  const matchedGmgpDocs = combinedDocs.filter(
    (d) => d.source === 'GMGP_DOC_CENTER' && d.relevanceScore > 4
  ).length;

  const totalExplicitMatches =
    insRes.matchedCount +
    opsRes.matchedCount +
    ncrRes.matchedCount +
    capaRes.matchedCount +
    memberRes.matchedCount +
    stockRes.matchedCount +
    scoreRes.matchedCount +
    productRes.matchedCount +
    matchedQualityDocs +
    matchedGmgpDocs;

  return {
    queryTokens: primaryTokens,
    documents: topDocs,
    operationalSummary: {
      kataKunciPencarian: primaryTokens,
      grupTerdeteksi: explicitGroups,
      tanggalTerdeteksi: explicitDates,
      statistikKeseluruhanAktual: aggregates,
      hasilPencarianRelevan: {
        inspeksiCocokTotal: insRes.matchedCount,
        operasionalCocokTotal: opsRes.matchedCount,
        ncrCocokTotal: ncrRes.matchedCount,
        capaCocokTotal: capaRes.matchedCount,
        karyawanCocokTotal: memberRes.matchedCount,
        stockpileCocokTotal: stockRes.matchedCount,
        scoreCocokTotal: scoreRes.matchedCount,
        produkCocokTotal: productRes.matchedCount,
      },
      dataCocok: {
        inspeksi: insRes.selected.map(compactInspection),
        operasional: opsRes.selected.map(compactOperational),
        ncrDanPrestasiPelanggaran: ncrRes.selected.map(compactNcr),
        capaDanEvaluasi: capaRes.selected.map(compactCapa),
        karyawan: memberRes.selected.map(compactMember),
        targetStockpile: stockRes.selected.map(compactStockpile),
        scoreDanPenghargaan: scoreRes.selected.map(compactScore),
        masterProduk: productRes.selected.map(compactProduct),
      },
    },
    matchedSources: {
      inspections: insRes.matchedCount,
      operationalConditions: opsRes.matchedCount,
      ncrs: ncrRes.matchedCount,
      capas: capaRes.matchedCount,
      orgMembers: memberRes.matchedCount,
      stockpileTargets: stockRes.matchedCount,
      scoreRecords: scoreRes.matchedCount,
      products: productRes.matchedCount,
      documents: matchedQualityDocs,
      gmgpDocs: matchedGmgpDocs,
      usedFallbackRecent: totalExplicitMatches === 0,
    },
  };
}

export async function postAiJson<T = Record<string, any>>(
  endpoint: '/api/ai/chat' | '/api/ai/analyze' | '/api/ai/translate',
  rawToken: string,
  body: Record<string, unknown>
): Promise<T> {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) {
    throw new Error('Sesi login tidak valid. Silakan masuk ulang terlebih dahulu.');
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const rawBody = await res.text();
  let json: any = null;
  if (rawBody) {
    try {
      json = JSON.parse(rawBody);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        json?.error ||
          `Layanan AI (${endpoint}) tidak ditemukan pada server (HTTP 404). Pastikan aplikasi dijalankan melalui server penuh (bukan halaman statis).`
      );
    }
    throw new Error(
      json?.error ||
        `Server AI mengembalikan respons tidak valid (HTTP ${res.status}). Silakan coba lagi.`
    );
  }

  if (!json || typeof json !== 'object') {
    throw new Error('Format respons dari server AI tidak sesuai. Silakan coba kirim ulang.');
  }

  return json as T;
}
