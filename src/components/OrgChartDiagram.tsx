import React, { useState } from 'react';
import {
  Building2,
  CreditCard,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import bgOrgChart from '../assets/images/bg_org_chart_1797903535722.jpg';
import {
  MAX_ADMIN_STATISTIK,
  MAX_EMPLOYEES_PER_GROUP,
  ORG_OPERATIONAL_GROUPS,
  type OrgGroupUnit,
  type OrgMember,
  type OrgPosition,
} from '../types/qmgp';

interface OrgChartDiagramProps {
  members: OrgMember[];
  canManage: boolean;
  onAddPreset: (groupUnit: OrgGroupUnit, position: OrgPosition) => void;
  onEditMember: (member: OrgMember) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'QM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ChartAvatar({
  name,
  photoUrl,
  size = 'md',
}: {
  name: string;
  photoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [broken, setBroken] = useState(false);
  const dim =
    size === 'lg'
      ? 'w-14 h-14 text-sm'
      : size === 'md'
      ? 'w-11 h-11 text-xs'
      : 'w-8 h-8 text-[10px]';

  if (photoUrl && !broken) {
    return (
      <img
        src={photoUrl}
        alt={`Foto ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={`${dim} rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-lg bg-[#102A43] text-white font-display font-bold flex items-center justify-center shrink-0 border border-slate-200`}
    >
      {getInitials(name)}
    </div>
  );
}

function ChartNodeCard({
  member,
  roleLabel,
  accentClass,
  size = 'md',
  slotNumber,
  canManage,
  onAdd,
  onEdit,
}: {
  member?: OrgMember | null;
  roleLabel: string;
  accentClass: string;
  size?: 'sm' | 'md' | 'lg';
  slotNumber?: number;
  canManage: boolean;
  onAdd: () => void;
  onEdit: (m: OrgMember) => void;
}) {
  const { tr } = useLanguage();

  if (!member) {
    return (
      <button
        type="button"
        disabled={!canManage}
        onClick={onAdd}
        className={`w-full rounded-lg border border-dashed border-slate-300 bg-slate-50/90 text-left transition-colors ${
          size === 'sm' ? 'p-1.5 min-h-[46px]' : 'p-2.5 min-h-[70px]'
        } ${
          canManage
            ? 'hover:border-[#2563A6] hover:bg-sky-50/70 cursor-pointer'
            : 'cursor-default opacity-85'
        }`}
      >
        <div className="flex items-center gap-2">
          <div
            className={`${
              size === 'sm' ? 'w-7 h-7' : 'w-10 h-10'
            } rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-slate-400 shrink-0`}
          >
            {canManage ? (
              <Plus className={size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'} />
            ) : (
              <span className="font-mono text-[10px] tabular-nums">
                {slotNumber ?? '—'}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div
              className={`font-semibold text-slate-400 truncate ${
                size === 'sm' ? 'text-[10px]' : 'text-[11px]'
              }`}
            >
              {slotNumber
                ? `${tr('Slot', '空位')} #${String(slotNumber).padStart(2, '0')}`
                : roleLabel}
            </div>
            <div
              className={`text-slate-400 truncate ${
                size === 'sm' ? 'text-[9px]' : 'text-[10px]'
              }`}
            >
              {canManage ? tr('Klik untuk isi', '点击录入') : tr('Kosong', '空缺')}
            </div>
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => (canManage ? onEdit(member) : undefined)}
      title={
        canManage
          ? `${tr('Edit', '编辑')} ${member.fullName} (${member.idCardNumber})${
              member.divisionOrigin ? ` · ${tr('Asal Divisi', '原部门')}: ${member.divisionOrigin}` : ''
            }`
          : `${member.fullName} · ${member.idCardNumber}${
              member.divisionOrigin ? ` · ${member.divisionOrigin}` : ''
            }`
      }
      className={`w-full rounded-lg border border-slate-200 bg-white text-left overflow-hidden transition-colors ${
        canManage ? 'hover:border-[#2563A6] hover:bg-sky-50/30 cursor-pointer' : 'cursor-default'
      }`}
    >
      <div className={`h-1 w-full ${accentClass}`} />
      <div className={size === 'sm' ? 'p-1.5 flex items-center gap-1.5' : 'p-2.5 flex items-center gap-2.5'}>
        <ChartAvatar name={member.fullName} photoUrl={member.photoUrl} size={size} />
        <div className="min-w-0 flex-1 space-y-0.5">
          {size !== 'sm' && (
            <div className="text-[9.5px] font-bold uppercase tracking-wide text-[#2563A6] truncate">
              {roleLabel}
            </div>
          )}
          <div
            className={`font-bold text-[#102A43] truncate ${
              size === 'lg' ? 'text-sm' : size === 'md' ? 'text-xs' : 'text-[10.5px] leading-tight'
            }`}
          >
            {member.fullName}
          </div>
          <div
            className={`inline-flex items-center gap-1 font-mono tabular-nums text-slate-600 max-w-full ${
              size === 'sm' ? 'text-[9px]' : 'text-[10.5px]'
            }`}
          >
            <CreditCard className={size === 'sm' ? 'w-2.5 h-2.5 text-slate-400 shrink-0' : 'w-3 h-3 text-slate-400 shrink-0'} />
            <span className="truncate">{member.idCardNumber}</span>
          </div>
          {size !== 'sm' && member.divisionOrigin && (
            <div className="inline-flex items-center gap-1 text-[9.5px] font-medium text-teal-700 max-w-full">
              <Building2 className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{member.divisionOrigin}</span>
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

export function OrgChartDiagram({
  members,
  canManage,
  onAddPreset,
  onEditMember,
}: OrgChartDiagramProps) {
  const { tr, groupUnitLabel } = useLanguage();

  const supervisor = members.find((m) => m.position === 'Supervisor') || null;
  const sekretaris = members.find((m) => m.position === 'Sekretaris') || null;
  const admins = members.filter(
    (m) => m.position === 'Admin' || m.position === 'Admin Statistik'
  );
  const cadanganKeahlian =
    members.find(
      (m) => m.position === 'Cadangan Keahlian' || m.groupUnit === 'CADANGAN KEAHLIAN'
    ) || null;
  const multitalenta = members.filter(
    (m) => m.groupUnit === 'KARYAWAN MULTITALENTA' || m.position === 'Karyawan Multitalenta'
  );

  return (
    <div className="border border-[#1d4770]/45 rounded-xl bg-[#102A43] overflow-hidden shadow-md">
      {/* Diagram Title Bar */}
      <div className="bg-gradient-to-r from-[#0b1f33] via-[#102A43] to-[#17466e] border-b border-cyan-400/35 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-cyan-300" />
          <span className="font-display font-bold text-sm">
            {tr(
              'BAGAN STRUKTUR ORGANISASI DIVISI QM-GP · PT. TTRI',
              'QM-GP 部门组织架构图 · PT. TTRI'
            )}
          </span>
        </div>
        <span className="text-[11px] text-cyan-200/90">
          {tr(
            'Menampilkan Foto & Nomor ID Card · Klik kotak untuk tambah/edit',
            '展示员工照片与工牌号 · 点击卡片即可录入或编辑'
          )}
        </span>
      </div>

      {/* Scrollable Diagram Canvas with Modern Industrial Blueprint Backdrop */}
      <div className="relative overflow-x-auto">
        <img
          src={bgOrgChart}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b2036]/65 via-[#102A43]/60 to-[#0d2842]/75"
        />
        <div className="relative z-10 p-4 sm:p-6 min-w-[1020px] flex flex-col items-center">
          {/* LEVEL 1: SUPERVISOR (1 orang) */}
          <div className="w-[300px]">
            <div className="text-center mb-1.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#091c30]/90 border border-cyan-400/50 text-cyan-200 text-[10px] font-bold tracking-wide shadow-sm">
                {tr('SUPERVISOR (1 Orang)', '主管 (1 人)')}
              </span>
            </div>
            <ChartNodeCard
              member={supervisor}
              roleLabel={tr('Supervisor', '主管')}
              accentClass="bg-gradient-to-r from-[#102A43] to-cyan-500"
              size="lg"
              canManage={canManage}
              onAdd={() => onAddPreset('PIMPINAN', 'Supervisor')}
              onEdit={onEditMember}
            />
          </div>

          {/* Stem down from Supervisor */}
          <div className="w-0.5 h-6 bg-cyan-300/70" />

          {/* LEVEL 2: SUPPORT BRANCH (Sekretaris 1 | Admin 3 | Cadangan Keahlian 1) */}
          <div className="w-full relative">
            {/* Horizontal connector across 3 support blocks */}
            <div className="absolute top-0 left-[14%] right-[18%] h-0.5 bg-cyan-300/70" />
            <div className="grid grid-cols-12 gap-3 pt-0">
              {/* Sekretaris (1) */}
              <div className="col-span-3 flex flex-col items-center">
                <div className="w-0.5 h-4 bg-cyan-300/70" />
                <div className="w-full border border-white/40 rounded-xl bg-white/95 shadow-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span className="text-[11px] font-bold text-[#102A43]">
                      {tr('SEKRETARIS', '秘书')}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {sekretaris ? 1 : 0}/1 {tr('org', '人')}
                    </span>
                  </div>
                  <ChartNodeCard
                    member={sekretaris}
                    roleLabel={tr('Sekretaris', '秘书')}
                    accentClass="bg-indigo-600"
                    size="md"
                    canManage={canManage}
                    onAdd={() => onAddPreset('PIMPINAN', 'Sekretaris')}
                    onEdit={onEditMember}
                  />
                </div>
              </div>

              {/* Admin (3 orang) */}
              <div className="col-span-6 flex flex-col items-center">
                <div className="w-0.5 h-4 bg-cyan-300/70" />
                <div className="w-full border border-white/40 rounded-xl bg-white/95 shadow-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span className="text-[11px] font-bold text-[#102A43]">
                      {tr('ADMIN / STATISTIK', '行政 / 统计员')}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {admins.length}/{MAX_ADMIN_STATISTIK} {tr('org', '人')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[0, 1, 2].map((idx) => (
                      <ChartNodeCard
                        key={`admin-slot-${idx}`}
                        member={admins[idx] || null}
                        roleLabel={`${tr('Admin', '管理员')} ${idx + 1}`}
                        accentClass="bg-[#2563A6]"
                        size="md"
                        slotNumber={idx + 1}
                        canManage={canManage}
                        onAdd={() => onAddPreset('PIMPINAN', 'Admin')}
                        onEdit={onEditMember}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Cadangan Keahlian (1 orang) */}
              <div className="col-span-3 flex flex-col items-center">
                <div className="w-0.5 h-4 bg-cyan-300/70" />
                <div className="w-full border border-white/40 rounded-xl bg-white/95 shadow-lg p-2.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#102A43]">
                      <Sparkles className="w-3 h-3 text-amber-600" />
                      <span>{tr('CADANGAN KEAHLIAN', '技能储备')}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                      {cadanganKeahlian ? 1 : 0}/1 {tr('org', '人')}
                    </span>
                  </div>
                  <ChartNodeCard
                    member={cadanganKeahlian}
                    roleLabel={tr('Cadangan Keahlian', '技能储备')}
                    accentClass="bg-amber-500"
                    size="md"
                    canManage={canManage}
                    onAdd={() => onAddPreset('CADANGAN KEAHLIAN', 'Cadangan Keahlian')}
                    onEdit={onEditMember}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Stem down to Operational Groups */}
          <div className="w-0.5 h-6 bg-cyan-300/70" />

          {/* LEVEL 3: GRUP A, GRUP B, GRUP C (PJ + Wakil PJ + 20 Anggota each) */}
          <div className="w-full relative">
            <div className="absolute top-0 left-[16.5%] right-[16.5%] h-0.5 bg-cyan-300/80" />
            <div className="grid grid-cols-3 gap-4">
              {ORG_OPERATIONAL_GROUPS.map((grp) => {
                const grpMembers = members.filter((m) => m.groupUnit === grp);
                const pj = grpMembers.find((m) => m.position === 'Penanggung Jawab') || null;
                const wpj =
                  grpMembers.find((m) => m.position === 'Wakil Penanggung Jawab') || null;
                const anggotaList = grpMembers.filter((m) => m.position === 'Anggota');

                return (
                  <div key={grp} className="flex flex-col items-center">
                    <div className="w-0.5 h-5 bg-cyan-300/80" />

                    {/* Group Column Container */}
                    <div className="w-full border border-white/40 rounded-xl bg-white/95 shadow-lg overflow-hidden">
                      {/* Group Header */}
                      <div className="bg-gradient-to-r from-[#1e4f86] via-[#2563A6] to-[#0ea5e9] text-white px-3 py-2 flex items-center justify-between">
                        <span className="font-display font-bold text-xs tracking-wide">
                          {groupUnitLabel(grp)}
                        </span>
                        <span className="font-mono text-[10px] bg-white/15 px-2 py-0.5 rounded tabular-nums">
                          {tr('Anggota', '成员')} {anggotaList.length}/{MAX_EMPLOYEES_PER_GROUP}
                        </span>
                      </div>

                      <div className="p-2.5 flex flex-col items-center">
                        {/* Penanggung Jawab */}
                        <div className="w-full">
                          <div className="flex items-center gap-1 text-[10px] font-bold text-slate-600 mb-1">
                            <ShieldCheck className="w-3 h-3 text-[#2563A6]" />
                            <span>{tr('Penanggung Jawab (1)', '负责人 (1)')}</span>
                          </div>
                          <ChartNodeCard
                            member={pj}
                            roleLabel={tr('Penanggung Jawab', '负责人')}
                            accentClass="bg-[#102A43]"
                            size="md"
                            canManage={canManage}
                            onAdd={() => onAddPreset(grp, 'Penanggung Jawab')}
                            onEdit={onEditMember}
                          />
                        </div>

                        <div className="w-0.5 h-3 bg-slate-300" />

                        {/* Wakil Penanggung Jawab */}
                        <div className="w-full">
                          <div className="flex items-center gap-1 text-[10px] font-bold text-slate-600 mb-1">
                            <UserCheck className="w-3 h-3 text-sky-600" />
                            <span>{tr('Wakil Penanggung Jawab (1)', '副负责人 (1)')}</span>
                          </div>
                          <ChartNodeCard
                            member={wpj}
                            roleLabel={tr('Wakil Penanggung Jawab', '副负责人')}
                            accentClass="bg-sky-600"
                            size="md"
                            canManage={canManage}
                            onAdd={() => onAddPreset(grp, 'Wakil Penanggung Jawab')}
                            onEdit={onEditMember}
                          />
                        </div>

                        <div className="w-0.5 h-3 bg-slate-300" />

                        {/* Anggota (20 Slot Grid) */}
                        <div className="w-full">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 mb-1.5 border-t border-slate-100 pt-2">
                            <span>
                              {tr('Anggota Karyawan (20)', '班组成员 (20 人)')}
                            </span>
                            <span className="font-mono text-slate-400 tabular-nums">
                              {anggotaList.length}/20
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {Array.from({ length: MAX_EMPLOYEES_PER_GROUP }).map((_, idx) => (
                              <ChartNodeCard
                                key={`${grp}-slot-${idx + 1}`}
                                member={anggotaList[idx] || null}
                                roleLabel={tr('Anggota', '成员')}
                                accentClass="bg-emerald-600"
                                size="sm"
                                slotNumber={idx + 1}
                                canManage={canManage}
                                onAdd={() => onAddPreset(grp, 'Anggota')}
                                onEdit={onEditMember}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* LEVEL 4: KARYAWAN MULTITALENTA POOL */}
          <div className="w-0.5 h-5 bg-cyan-300/70" />
          <div className="w-full border border-white/40 rounded-xl bg-white/95 shadow-lg overflow-hidden">
            <div className="bg-gradient-to-r from-teal-800 to-cyan-700 text-white px-3.5 py-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-teal-200" />
                <span className="font-display font-bold text-xs tracking-wide">
                  {tr(
                    'UNIT KARYAWAN MULTITALENTA (Lintas Grup)',
                    '多能工 / 复合人才库（跨班组支持）'
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] bg-white/15 px-2 py-0.5 rounded tabular-nums">
                  {multitalenta.length} {tr('org', '人')}
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onAddPreset('KARYAWAN MULTITALENTA', 'Karyawan Multitalenta')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-teal-800 text-[10px] font-bold hover:bg-teal-50 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{tr('Tambah', '添加')}</span>
                  </button>
                )}
              </div>
            </div>
            <div className="p-3">
              {multitalenta.length === 0 ? (
                <div className="text-center py-3 text-xs text-slate-400">
                  {tr(
                    'Belum ada personel di unit Karyawan Multitalenta.',
                    '多能工 / 复合人才单元暂未登记人员。'
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {multitalenta.map((m) => (
                    <ChartNodeCard
                      key={m.id || m.idCardNumber}
                      member={m}
                      roleLabel={tr('Multitalenta', '多能工')}
                      accentClass="bg-teal-600"
                      size="md"
                      canManage={canManage}
                      onAdd={() => onAddPreset('KARYAWAN MULTITALENTA', 'Karyawan Multitalenta')}
                      onEdit={onEditMember}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
