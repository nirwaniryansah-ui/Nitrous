import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Calendar,
  CreditCard,
  ExternalLink,
  FileText,
  MapPin,
  Monitor,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import bgOrgChart from '../assets/images/bg_org_chart_1797903535722.jpg';
import { useLanguage } from '../contexts/LanguageContext';
import type { NcrRecord, OrgMember } from '../types/qmgp';
import type { NavModuleId } from './Layout';
import { AutoText } from './AutoText';

export type ShowcaseTab = 'all' | 'Prestasi' | 'Pelanggaran';

interface ProfileRecognitionShowcaseProps {
  ncrs: NcrRecord[];
  orgMembers: OrgMember[];
  activeTab: ShowcaseTab;
  onChangeTab: (tab: ShowcaseTab) => void;
  onNavigate: (module: NavModuleId) => void;
  onOpenScreenSaver?: () => void;
}

function isTeamRecord(item: NcrRecord): boolean {
  const idCard = String(item.employeeIdCard || '').trim().toUpperCase();
  return idCard.startsWith('TIM') || Boolean(String(item.teamMembers || '').trim());
}

function findMemberForNcr(item: NcrRecord, members: OrgMember[]): OrgMember | null {
  if (isTeamRecord(item)) return null;
  const idCandidates = [item.employeeIdCard, item.lotNumber]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);

  if (idCandidates.length > 0) {
    const byId = members.find((m) =>
      idCandidates.includes(String(m.idCardNumber || '').trim().toLowerCase())
    );
    if (byId) return byId;
  }

  const targetName = String(item.responsiblePerson || '').trim().toLowerCase();
  if (targetName) {
    const byName = members.find(
      (m) => String(m.fullName || '').trim().toLowerCase() === targetName
    );
    if (byName) return byName;
  }

  return null;
}

function ShowcaseAvatar({
  photoUrl,
  name,
  isPrestasi,
  isTeam,
  size = 'md',
}: {
  photoUrl?: string;
  name: string;
  isPrestasi: boolean;
  isTeam: boolean;
  size?: 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const dim = size === 'lg' ? 'w-16 h-16 text-xl' : 'w-12 h-12 text-base';
  const tone = isPrestasi
    ? 'border-emerald-400/50 bg-emerald-950/70 text-emerald-100'
    : 'border-amber-400/50 bg-amber-950/70 text-amber-100';

  if (isTeam) {
    return (
      <div
        className={`${dim} rounded-xl border ${tone} flex items-center justify-center shrink-0 shadow-sm`}
      >
        <Users className={size === 'lg' ? 'w-7 h-7' : 'w-5 h-5'} />
      </div>
    );
  }

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dim} rounded-xl object-cover object-top border ${tone} shrink-0 shadow-sm`}
      />
    );
  }

  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
  return (
    <div
      className={`${dim} rounded-xl border ${tone} flex items-center justify-center font-display font-bold shrink-0 shadow-sm`}
    >
      {initial}
    </div>
  );
}

function getAwardOrLocationLabel(item: NcrRecord): string {
  const raw = String(item.lotNumber || '').trim();
  return raw;
}

export function ProfileRecognitionShowcase({
  ncrs,
  orgMembers,
  activeTab,
  onChangeTab,
  onNavigate,
  onOpenScreenSaver,
}: ProfileRecognitionShowcaseProps) {
  const { tr, groupUnitLabel, orgPositionLabel, violationTitle } = useLanguage();
  const [selectedRecord, setSelectedRecord] = useState<NcrRecord | null>(null);

  const sortedAll = useMemo(() => {
    return [...ncrs].sort((a, b) =>
      String(b.targetDate || '').localeCompare(String(a.targetDate || ''))
    );
  }, [ncrs]);

  const prestasiList = useMemo(
    () => sortedAll.filter((n) => n.reportType === 'Prestasi'),
    [sortedAll]
  );

  const pelanggaranList = useMemo(
    () => sortedAll.filter((n) => n.reportType !== 'Prestasi'),
    [sortedAll]
  );

  const visibleList = useMemo(() => {
    if (activeTab === 'Prestasi') return prestasiList;
    if (activeTab === 'Pelanggaran') return pelanggaranList;
    return sortedAll;
  }, [activeTab, prestasiList, pelanggaranList, sortedAll]);

  const selectedMember = selectedRecord
    ? findMemberForNcr(selectedRecord, orgMembers)
    : null;
  const selectedIsPrestasi = selectedRecord?.reportType === 'Prestasi';
  const selectedIsTeam = selectedRecord ? isTeamRecord(selectedRecord) : false;

  useEffect(() => {
    if (!selectedRecord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRecord(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRecord]);

  return (
    <section
      id="profil-prestasi-pelanggaran"
      className="relative rounded-2xl overflow-hidden border border-[#1c466e]/50 bg-[#102A43] text-white shadow-sm scroll-mt-20"
    >
      {/* Subtle architectural navy/cyan background matching PT. TTRI palette */}
      <img
        src={bgOrgChart}
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0b1f33]/92 via-[#102A43]/86 to-[#133b5c]/88"
      />

      {/* Section Header */}
      <div className="relative z-10 px-5 sm:px-6 pt-5 pb-4 border-b border-cyan-400/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {tr(
                'Papan Apresiasi & Pembelajaran Karyawan · PT. TTRI',
                '员工表彰与违规反思看板 · PT. TTRI'
              )}
            </span>
          </div>
          <h3 className="font-display font-bold text-lg sm:text-xl text-white">
            {tr(
              'Galeri Prestasi & Kronologi Pelanggaran Divisi QM-GP',
              'QM-GP 部门表彰展示与违规经过'
            )}
          </h3>
          <p className="text-xs sm:text-sm text-slate-300">
            {tr(
              'Klik kartu mana saja untuk membaca identitas personel/tim serta uraian kronologi lengkap.',
              '点击任意卡片即可查看人员/团队信息及完整事件经过。'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenScreenSaver && (
            <button
              type="button"
              onClick={onOpenScreenSaver}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Monitor className="w-3.5 h-3.5 text-cyan-300" />
              <span>{tr('Layar Screen Saver', '屏保看板')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('prestasi')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700/90 hover:bg-emerald-600 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Award className="w-3.5 h-3.5" />
            <span>{tr('Kelola Prestasi', '管理表彰')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pelanggaran')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-700/90 hover:bg-red-600 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{tr('Kelola Pelanggaran', '管理违规')}</span>
          </button>
        </div>
      </div>

      {/* Interactive Filter Tabs */}
      <div className="relative z-10 px-5 sm:px-6 py-3 flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#0b1f33]/40">
        <button
          type="button"
          onClick={() => onChangeTab('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'all'
              ? 'bg-[#2563A6] text-white shadow-sm'
              : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          {tr('Semua Catatan', '全部记录')}{' '}
          <span className="font-mono tabular-nums opacity-85">({sortedAll.length})</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('Prestasi')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'Prestasi'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white/5 text-emerald-200 hover:bg-emerald-900/50'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>{tr('Prestasi', '表彰')}</span>
          <span className="font-mono tabular-nums opacity-85">({prestasiList.length})</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('Pelanggaran')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'Pelanggaran'
              ? 'bg-red-600 text-white shadow-sm'
              : 'bg-white/5 text-amber-200 hover:bg-red-900/40'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{tr('Pelanggaran', '违规')}</span>
          <span className="font-mono tabular-nums opacity-85">({pelanggaranList.length})</span>
        </button>
      </div>

      {/* Cards Grid */}
      <div className="relative z-10 p-5 sm:p-6">
        {visibleList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/20 bg-white/5 px-6 py-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-200">
              {activeTab === 'Prestasi'
                ? tr('Belum ada catatan prestasi karyawan atau tim.', '暂无员工或团队表彰记录。')
                : activeTab === 'Pelanggaran'
                ? tr('Belum ada catatan pelanggaran aktif.', '暂无违规记录。')
                : tr('Belum ada catatan prestasi atau pelanggaran.', '暂无表彰或违规记录。')}
            </p>
            <p className="text-xs text-slate-400">
              {tr(
                'Tambahkan laporan melalui menu Laporan Prestasi atau Laporan Pelanggaran.',
                '请通过表彰报告或违规报告菜单添加记录。'
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleList.map((item) => {
              const isPrestasi = item.reportType === 'Prestasi';
              const isTeam = isTeamRecord(item);
              const member = findMemberForNcr(item, orgMembers);
              const awardOrLoc = getAwardOrLocationLabel(item);
              const idLabel = isTeam
                ? isPrestasi
                  ? tr('Prestasi Tim', '团队表彰')
                  : tr('Pelanggaran Tim', '团队违规')
                : item.employeeIdCard || member?.idCardNumber || '';

              return (
                <button
                  key={item.id || item.ncrNumber}
                  type="button"
                  onClick={() => setSelectedRecord(item)}
                  className={`group text-left rounded-xl p-4 border transition-all flex flex-col justify-between gap-3 cursor-pointer backdrop-blur-sm ${
                    isPrestasi
                      ? 'bg-[#0e2d34]/75 border-emerald-400/35 hover:border-emerald-300 hover:bg-[#0f3840]/85'
                      : 'bg-[#1a2940]/80 border-amber-400/30 hover:border-amber-300 hover:bg-[#22344f]/90'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header Identity Row */}
                    <div className="flex items-start gap-3">
                      <ShowcaseAvatar
                        photoUrl={member?.photoUrl}
                        name={item.responsiblePerson}
                        isPrestasi={isPrestasi}
                        isTeam={isTeam}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`font-bold uppercase tracking-wide inline-flex items-center gap-1 ${
                              isPrestasi ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {isPrestasi ? (
                              <Award className="w-3 h-3 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                            )}
                            <span>
                              {isPrestasi
                                ? tr('Prestasi', '表彰')
                                : item.severity || tr('Pelanggaran', '违规')}
                            </span>
                          </span>
                          <span className="font-mono text-slate-300 tabular-nums shrink-0">
                            {item.targetDate || '-'}
                          </span>
                        </div>
                        <div className="font-semibold text-sm text-white truncate">
                          {item.responsiblePerson}
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {[
                            idLabel,
                            item.groupUnit ? groupUnitLabel(item.groupUnit) : member?.groupUnit ? groupUnitLabel(member.groupUnit) : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>

                    {/* Title & Excerpt */}
                    <div className="space-y-1.5">
                      <h4 className="font-display font-bold text-sm text-white leading-snug line-clamp-2 group-hover:text-cyan-200 transition-colors">
                        <AutoText text={item.productName} />
                      </h4>
                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                        <AutoText text={item.description} />
                      </p>
                    </div>
                  </div>

                  {/* Clean Metadata Footer */}
                  <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-300 truncate">
                      {awardOrLoc ? (
                        <>
                          {isPrestasi
                            ? tr('Tingkat', '级别')
                            : tr('Lokasi', '地点')}
                          : <AutoText text={awardOrLoc} />
                        </>
                      ) : item.violationCategory ? (
                        violationTitle(item.violationCategory)
                      ) : (
                        item.ncrNumber
                      )}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold shrink-0 transition-transform group-hover:translate-x-0.5 ${
                        isPrestasi ? 'text-emerald-300' : 'text-cyan-300'
                      }`}
                    >
                      <span>{tr('Baca Kronologi', '查看详情')}</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Chronology Reader Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedRecord(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white text-slate-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Banner */}
            <div
              className={`px-6 py-5 text-white flex items-start justify-between gap-4 ${
                selectedIsPrestasi
                  ? 'bg-gradient-to-r from-[#0f3d32] via-emerald-800 to-[#102A43]'
                  : 'bg-gradient-to-r from-[#5c1616] via-red-800 to-[#102A43]'
              }`}
            >
              <div className="flex items-start gap-4 min-w-0">
                <ShowcaseAvatar
                  photoUrl={selectedMember?.photoUrl}
                  name={selectedRecord.responsiblePerson}
                  isPrestasi={selectedIsPrestasi}
                  isTeam={selectedIsTeam}
                  size="lg"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className={selectedIsPrestasi ? 'text-emerald-200' : 'text-amber-200'}>
                      {selectedIsPrestasi
                        ? tr('CATATAN PRESTASI', '员工/团队表彰记录')
                        : tr('CATATAN PELANGGARAN', '违规记录与经过')}
                    </span>
                    <span className="text-white/50">·</span>
                    <span className="font-mono text-white/90">{selectedRecord.ncrNumber}</span>
                  </div>
                  <h4 className="font-display font-bold text-lg text-white leading-snug">
                    {selectedRecord.productName}
                  </h4>
                  <div className="text-xs text-white/85 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {selectedRecord.targetDate || '-'}
                    </span>
                    {selectedRecord.severity && (
                      <span>
                        {selectedIsPrestasi
                          ? tr('Tingkat Apresiasi', '表彰等级')
                          : tr('Tingkat Pelanggaran', '违规等级')}
                        : {selectedRecord.severity}
                      </span>
                    )}
                    <span>
                      {tr('Status', '状态')}: {selectedRecord.status}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
                aria-label={tr('Tutup dialog kronologi', '关闭详情窗口')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Identity Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500 font-medium">
                    {selectedIsTeam
                      ? tr('Nama Tim / Unit', '团队 / 班组名称')
                      : tr('Nama Karyawan', '员工姓名')}
                  </div>
                  <div className="text-sm font-bold text-[#102A43] mt-0.5">
                    {selectedRecord.responsiblePerson}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium inline-flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5" />
                    {tr('Identitas / ID Card', '工牌号 / 身份')}
                  </div>
                  <div className="text-sm font-mono font-semibold text-[#102A43] mt-0.5">
                    {selectedIsTeam
                      ? selectedIsPrestasi
                        ? tr('TIM — Prestasi Bersama', '团队共同表彰')
                        : tr('TIM — Pelanggaran Bersama', '团队共同违规')
                      : selectedRecord.employeeIdCard || selectedMember?.idCardNumber || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium">
                    {tr('Unit / Grup Kerja', '所属班组')}
                  </div>
                  <div className="font-semibold text-[#102A43] mt-0.5">
                    {selectedRecord.groupUnit
                      ? groupUnitLabel(selectedRecord.groupUnit)
                      : selectedMember?.groupUnit
                      ? groupUnitLabel(selectedMember.groupUnit)
                      : '-'}
                    {selectedMember?.position
                      ? ` · ${orgPositionLabel(selectedMember.position)}`
                      : ''}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-medium inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {selectedIsPrestasi
                      ? tr('Tingkat Penghargaan', '表彰级别')
                      : tr('Lokasi Kejadian', '发生地点')}
                  </div>
                  <div className="font-semibold text-[#102A43] mt-0.5">
                    {getAwardOrLocationLabel(selectedRecord) || '-'}
                  </div>
                </div>
                {!selectedIsPrestasi && selectedRecord.violationCategory && (
                  <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                    <div className="text-slate-500 font-medium">
                      {tr('Kategori Pelanggaran', '违规类别')}
                    </div>
                    <div className="font-semibold text-red-800 mt-0.5">
                      {violationTitle(selectedRecord.violationCategory)}
                    </div>
                  </div>
                )}
              </div>

              {/* Team Members List (if applicable) */}
              {selectedRecord.teamMembers && selectedRecord.teamMembers.trim() && (
                <div className="space-y-1.5">
                  <h5 className="text-xs font-bold uppercase tracking-wide text-[#102A43] inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#2563A6]" />
                    <span>{tr('Daftar Anggota Tim', '团队成员名单')}</span>
                  </h5>
                  <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 text-xs sm:text-sm text-[#102A43] leading-relaxed whitespace-pre-wrap">
                    {selectedRecord.teamMembers}
                  </div>
                </div>
              )}

              {/* Full Chronology */}
              <div className="space-y-1.5">
                <h5 className="text-xs font-bold uppercase tracking-wide text-[#102A43] inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#2563A6]" />
                  <span>
                    {selectedIsPrestasi
                      ? tr('Uraian & Kronologi Prestasi', '表彰详情与经过')
                      : tr('Kronologi Kejadian Lengkap', '完整事件经过')}
                  </span>
                </h5>
                <div className="p-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                  <AutoText text={selectedRecord.description} fallback="-" />
                </div>
              </div>

              {/* Supporting Notes / Root Cause */}
              {selectedRecord.rootCause && selectedRecord.rootCause.trim() && (
                <div className="space-y-1.5">
                  <h5 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    {selectedIsPrestasi
                      ? tr('Faktor Pendukung / Dampak Positif', '支持因素 / 积极影响')
                      : tr('Analisis Awal / Akar Penyebab', '初步分析 / 根本原因')}
                  </h5>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    <AutoText text={selectedRecord.rootCause} />
                  </div>
                </div>
              )}

              {/* Verification Notes */}
              {selectedRecord.verificationNotes && selectedRecord.verificationNotes.trim() && (
                <div className="space-y-1.5">
                  <h5 className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    {tr('Catatan Verifikasi Pimpinan', '领导核实意见')}
                  </h5>
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-950 leading-relaxed whitespace-pre-wrap">
                    <AutoText text={selectedRecord.verificationNotes} />
                    {selectedRecord.verifiedBy && (
                      <div className="text-[11px] text-emerald-800/80 mt-2 font-medium">
                        — {selectedRecord.verifiedBy}
                        {selectedRecord.verifiedAt ? ` · ${selectedRecord.verifiedAt}` : ''}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const target: NavModuleId = selectedIsPrestasi ? 'prestasi' : 'pelanggaran';
                  setSelectedRecord(null);
                  onNavigate(target);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#102A43] cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#2563A6]" />
                <span>
                  {selectedIsPrestasi
                    ? tr('Buka Halaman Laporan Prestasi', '前往表彰报告页面')
                    : tr('Buka Halaman Laporan Pelanggaran', '前往违规报告页面')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1a3d5e] text-xs font-semibold text-white cursor-pointer"
              >
                {tr('Tutup', '关闭')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
