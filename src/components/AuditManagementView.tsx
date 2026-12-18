import React, { useState } from 'react';
import { Plus, CheckSquare, X, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { createAudit, deleteCollectionRecord, updateAudit } from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  formatCodeNumber,
  sanitizeText,
  type AuditChecklistItem,
  type AuditRecord,
  type AuditStatus,
} from '../types/qmgp';

interface AuditManagementViewProps {
  audits: AuditRecord[];
  onRefresh: () => Promise<void>;
}

const DEFAULT_CHECKLIST: AuditChecklistItem[] = [
  {
    id: 'chk_1',
    clause: 'ISO 9001:8.5.1',
    question: 'Kesesuaian instruksi kerja dan kalibrasi alat ukur dimensi baja',
    status: 'Sesuai',
    notes: '',
  },
  {
    id: 'chk_2',
    clause: 'ISO 9001:8.6',
    question: 'Kelengkapan bukti inspeksi visual, dimensi, dan ketertelusuran Heat Number',
    status: 'Sesuai',
    notes: '',
  },
  {
    id: 'chk_3',
    clause: 'ISO 9001:8.7',
    question: 'Pengendalian produk NG/HOLD dan pemisahan area karantina',
    status: 'Sesuai',
    notes: '',
  },
];

export function AuditManagementView({ audits, onRefresh }: AuditManagementViewProps) {
  const { profile, permissions } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [auditNumber, setAuditNumber] = useState(() => formatCodeNumber('AUD'));
  const [title, setTitle] = useState('');
  const [auditType, setAuditType] = useState('Audit Mutu Internal');
  const [scheduledDate, setScheduledDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [department, setDepartment] = useState('Produksi & Finishing QM-GP');
  const [checklist, setChecklist] = useState<AuditChecklistItem[]>(DEFAULT_CHECKLIST);
  const [findings, setFindings] = useState('');
  const [correctiveTracking, setCorrectiveTracking] = useState('');

  const [editAudit, setEditAudit] = useState<AuditRecord | null>(null);
  const [editStatus, setEditStatus] = useState<AuditStatus>('In Progress');
  const [editFindings, setEditFindings] = useState('');
  const [editTracking, setEditTracking] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AuditRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirmDelete = async (reason: string) => {
    if (!deleteTarget?.id || !profile || !permissions.canDeleteRecords) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteCollectionRecord(
        'audit_records',
        deleteTarget.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module: 'Audit Management',
          details: `Hapus ${deleteTarget.auditNumber} (${deleteTarget.title}) — ${reason}`,
        }
      );
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus catatan audit.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await createAudit(
        {
          organizationId: 'PT_TTRI_QMGP',
          auditNumber: sanitizeText(auditNumber, 60),
          title: sanitizeText(title, 200),
          auditType: sanitizeText(auditType, 80),
          scheduledDate,
          auditorId: profile.uid,
          auditorName: profile.displayName,
          department: sanitizeText(department, 120),
          checklistItems: checklist,
          findings: sanitizeText(findings, 3000),
          correctiveTracking: sanitizeText(correctiveTracking, 2000),
          status: 'Planned',
          createdBy: profile.uid,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setAuditNumber(formatCodeNumber('AUD'));
      setTitle('');
      setFindings('');
      setCorrectiveTracking('');
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menjadwalkan audit mutu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editAudit?.id || !profile) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await updateAudit(
        editAudit.id,
        {
          status: editStatus,
          findings: sanitizeText(editFindings, 3000),
          correctiveTracking: sanitizeText(editTracking, 2000),
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setEditAudit(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memperbarui catatan audit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            Manajemen Audit Mutu
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Perencanaan audit, jadwal, daftar periksa ISO, pencatatan temuan, dan penutupan audit
          </p>
        </div>
        {permissions.canManageAudit && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] text-white text-sm font-medium hover:bg-[#1a3a5c] min-h-[44px] cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? 'Tutup Formulir' : 'Jadwalkan Audit'}</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Nomor Audit</span>
              <input
                type="text"
                value={auditNumber}
                onChange={(e) => setAuditNumber(e.target.value)}
                minLength={3}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">Judul Audit *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                minLength={3}
                placeholder="Audit Kepatuhan Inspeksi Line Baja Balok"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Tanggal Jadwal *</span>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Jenis Audit</span>
              <select
                value={auditType}
                onChange={(e) => setAuditType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Audit Mutu Internal">Audit Mutu Internal</option>
                <option value="Audit Proses Produksi">Audit Proses Produksi</option>
                <option value="Audit Kepatuhan SOP">Audit Kepatuhan SOP</option>
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">Area / Departemen</span>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                minLength={2}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[#102A43]">Daftar Periksa (Audit Checklist)</div>
            {checklist.map((item, idx) => (
              <div key={item.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                <div className="md:col-span-2 font-mono text-xs font-semibold text-[#2563A6]">
                  {item.clause}
                </div>
                <div className="md:col-span-6 text-xs text-slate-700">{item.question}</div>
                <div className="md:col-span-4">
                  <select
                    value={item.status}
                    onChange={(e) =>
                      setChecklist((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, status: e.target.value as any } : c))
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  >
                    <option value="Sesuai">Sesuai</option>
                    <option value="Temuan Minor">Temuan Minor</option>
                    <option value="Temuan Mayor">Temuan Mayor</option>
                    <option value="N/A">N/A</option>
                  </select>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Temuan Audit</span>
              <textarea
                rows={2}
                value={findings}
                onChange={(e) => setFindings(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Pelacakan Tindakan Korektif</span>
              <textarea
                rows={2}
                value={correctiveTracking}
                onChange={(e) => setCorrectiveTracking(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#2563A6] text-white text-sm font-semibold cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Jadwal Audit'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">No. Audit</th>
                <th className="py-3 px-4">Judul & Departemen</th>
                <th className="py-3 px-4">Jadwal</th>
                <th className="py-3 px-4">Auditor</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {audits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Belum ada jadwal atau catatan audit mutu.
                  </td>
                </tr>
              ) : (
                audits.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#102A43] whitespace-nowrap">
                      {a.auditNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#102A43]">{a.title}</div>
                      <div className="text-xs text-slate-500">
                        {a.auditType} · {a.department}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {a.scheduledDate}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {a.auditorName}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">{a.status}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {permissions.canManageAudit && a.status !== 'Closed' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditAudit(a);
                              setEditStatus(a.status);
                              setEditFindings(a.findings || '');
                              setEditTracking(a.correctiveTracking || '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#102A43] text-white text-xs font-medium cursor-pointer"
                          >
                            <CheckSquare className="w-3.5 h-3.5" />
                            <span>Perbarui</span>
                          </button>
                        )}
                        {permissions.canDeleteRecords && a.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(a)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editAudit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#102A43]">
                Pembaruan Audit {editAudit.auditNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditAudit(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Status</span>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as AuditStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Planned">Planned</option>
                <option value="In Progress">In Progress</option>
                <option value="Findings Open">Findings Open</option>
                <option value="Closed">Closed</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Temuan Audit</span>
              <textarea
                rows={3}
                value={editFindings}
                onChange={(e) => setEditFindings(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Tindak Lanjut</span>
              <textarea
                rows={2}
                value={editTracking}
                onChange={(e) => setEditTracking(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditAudit(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Audit"
        itemLabel={deleteTarget ? `${deleteTarget.auditNumber} · ${deleteTarget.title}` : ''}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
