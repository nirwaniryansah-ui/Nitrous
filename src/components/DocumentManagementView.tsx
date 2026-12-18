import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  FileText,
  Upload,
  CheckCircle2,
  History,
  X,
  Trash2,
  Eye,
  Download,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createDocument,
  deleteCollectionRecord,
  updateDocument,
  uploadQualityDocumentFile,
} from '../lib/dbService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  DOCUMENT_CATEGORIES,
  formatCodeNumber,
  sanitizeText,
  type DocumentApprovalStatus,
  type DocumentCategory,
  type QualityDocument,
} from '../types/qmgp';

interface DocumentManagementViewProps {
  documents: QualityDocument[];
  onRefresh: () => Promise<void>;
}

export function DocumentManagementView({
  documents,
  onRefresh,
}: DocumentManagementViewProps) {
  const { profile, permissions } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [documentNumber, setDocumentNumber] = useState(() => formatCodeNumber('SOP-QMGP'));
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('SOP');
  const [revisionNumber, setRevisionNumber] = useState('Rev.00');
  const [effectiveDate, setEffectiveDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [approvalStatus, setApprovalStatus] = useState<DocumentApprovalStatus>('Approved');
  const [contentSummary, setContentSummary] = useState('');
  const [fullTextContent, setFullTextContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [previewDoc, setPreviewDoc] = useState<QualityDocument | null>(null);
  const [historyDoc, setHistoryDoc] = useState<QualityDocument | null>(null);
  const [reviseDoc, setReviseDoc] = useState<QualityDocument | null>(null);
  const [newRevNum, setNewRevNum] = useState('');
  const [newRevNotes, setNewRevNotes] = useState('');
  const [newRevStatus, setNewRevStatus] = useState<DocumentApprovalStatus>('Approved');
  const [deleteTarget, setDeleteTarget] = useState<QualityDocument | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async (reason: string) => {
    if (!deleteTarget?.id || !profile || !permissions.canDeleteRecords) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteCollectionRecord(
        'documents',
        deleteTarget.id,
        { uid: profile.uid, name: profile.displayName, role: profile.role },
        {
          module: 'Document Management',
          details: `Hapus ${deleteTarget.documentNumber} (${deleteTarget.title}) — ${reason}`,
        }
      );
      setDeleteTarget(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus dokumen.');
    } finally {
      setDeleting(false);
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFileName(file.name);
    if (file.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '').slice(0, 28000);
        setFullTextContent(text);
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  const handleDownloadDocument = async (docItem: QualityDocument) => {
    setErrorMsg(null);
    const fallbackName = `${docItem.documentNumber}_${docItem.revisionNumber}`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    const targetName = docItem.fileName || `${fallbackName}.txt`;

    if (docItem.fileUrl) {
      if (docItem.fileUrl.startsWith('data:')) {
        const a = document.createElement('a');
        a.href = docItem.fileUrl;
        a.download = targetName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
      try {
        const res = await fetch(docItem.fileUrl);
        if (!res.ok) throw new Error('Gagal mengunduh berkas');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = targetName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      } catch {
        const a = document.createElement('a');
        a.href = docItem.fileUrl;
        a.download = targetName;
        a.target = '_blank';
        a.rel = 'noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
    }

    const textBody = [
      `Nomor Dokumen : ${docItem.documentNumber}`,
      `Judul         : ${docItem.title}`,
      `Kategori      : ${docItem.category}`,
      `Revisi        : ${docItem.revisionNumber}`,
      `Berlaku       : ${docItem.effectiveDate}`,
      `Pemilik       : ${docItem.ownerName}`,
      `Status        : ${docItem.approvalStatus}`,
      '',
      'RINGKASAN:',
      docItem.contentSummary,
      '',
      ...(docItem.fullTextContent ? ['ISI KONTEN TEKNIS:', docItem.fullTextContent] : []),
    ].join('\n');

    const blob = new Blob([textBody], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = targetName.endsWith('.txt') ? targetName : `${fallbackName}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !permissions.canPublishDocuments) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      let uploadedFileUrl = '';
      let uploadedFileName = fileName;

      if (selectedFile) {
        const uploaded = await uploadQualityDocumentFile(selectedFile);
        uploadedFileUrl = uploaded.fileUrl;
        uploadedFileName = uploaded.fileName;
      }

      await createDocument(
        {
          organizationId: 'PT_TTRI_QMGP',
          documentNumber: sanitizeText(documentNumber, 60),
          title: sanitizeText(title, 200),
          category,
          revisionNumber: sanitizeText(revisionNumber, 20),
          effectiveDate,
          ownerId: profile.uid,
          ownerName: profile.displayName,
          approvalStatus,
          contentSummary: sanitizeText(contentSummary, 1000),
          fullTextContent: sanitizeText(fullTextContent, 29000),
          ...(uploadedFileUrl ? { fileUrl: uploadedFileUrl } : {}),
          ...(uploadedFileName ? { fileName: sanitizeText(uploadedFileName, 200) } : {}),
          revisionHistory: [
            {
              revisionNumber: sanitizeText(revisionNumber, 20),
              effectiveDate,
              updatedBy: profile.displayName,
              notes: 'Penerbitan awal dokumen',
            },
          ],
          ...(approvalStatus === 'Approved'
            ? {
                approvedBy: profile.uid,
                approvedAt: new Date().toISOString(),
              }
            : {}),
          createdBy: profile.uid,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setDocumentNumber(formatCodeNumber('SOP-QMGP'));
      setTitle('');
      setContentSummary('');
      setFullTextContent('');
      setFileName('');
      setSelectedFile(null);
      setShowForm(false);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengunggah dokumen.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRevision = async () => {
    if (!reviseDoc?.id || !profile || !permissions.canPublishDocuments) return;
    if (sanitizeText(newRevNum, 20).length < 1) {
      setErrorMsg('Nomor revisi tidak boleh kosong.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const nextHistory = [
        ...(reviseDoc.revisionHistory || []),
        {
          revisionNumber: sanitizeText(newRevNum, 20),
          effectiveDate: new Date().toISOString().slice(0, 10),
          updatedBy: profile.displayName,
          notes: sanitizeText(newRevNotes, 300),
        },
      ].slice(-25);

      await updateDocument(
        reviseDoc.id,
        reviseDoc.documentNumber,
        {
          revisionNumber: sanitizeText(newRevNum, 20),
          approvalStatus: newRevStatus,
          revisionNotes: sanitizeText(newRevNotes, 1000),
          revisionHistory: nextHistory,
        },
        { uid: profile.uid, name: profile.displayName, role: profile.role }
      );
      setReviseDoc(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan revisi dokumen.');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        d.documentNumber.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.contentSummary.toLowerCase().includes(q) ||
        (d.fileName || '').toLowerCase().includes(q)
      );
    });
  }, [documents, search, categoryFilter]);

  const isPreviewImage = (docItem: QualityDocument) =>
    Boolean(
      docItem.fileUrl?.startsWith('data:image/') ||
        /\.(png|jpe?g|webp|gif)$/i.test(docItem.fileName || '')
    );

  const isPreviewPdfOrText = (docItem: QualityDocument) =>
    Boolean(
      docItem.fileUrl?.startsWith('data:application/pdf') ||
        docItem.fileUrl?.startsWith('data:text/') ||
        /\.(pdf|txt|md|csv)$/i.test(docItem.fileName || '') ||
        (docItem.fileUrl?.startsWith('https://') && /\.pdf($|\?)/i.test(docItem.fileUrl))
    );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-lg text-[#102A43]">
            Repositori Dokumen Mutu Terkendali
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            SOP, Work Instruction, Standar Mutu &amp; Lampiran File — dapat dilihat langsung dan diunduh oleh personel aktif
          </p>
        </div>
        {permissions.canPublishDocuments && (
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#102A43] text-white text-sm font-medium hover:bg-[#1a3a5c] min-h-[44px] cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? 'Tutup Formulir' : 'Terbitkan Dokumen'}</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {showForm && permissions.canPublishDocuments && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Nomor Dokumen *</span>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                minLength={3}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">Judul Dokumen *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                minLength={3}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Kategori Dokumen</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Nomor Revisi</span>
              <input
                type="text"
                value={revisionNumber}
                onChange={(e) => setRevisionNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Tanggal Berlaku</span>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Status Persetujuan</span>
              <select
                value={approvalStatus}
                onChange={(e) => setApprovalStatus(e.target.value as DocumentApprovalStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Draft">Draft</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Approved">Approved (Resmi &amp; Aktif RAG AI)</option>
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Unggah File Dokumen (.pdf, .doc, .docx, .xls, .xlsx, .txt, .csv, gambar)
              </span>
              <label className="flex items-center gap-2 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50 cursor-pointer min-h-[42px]">
                <Upload className="w-4 h-4 text-[#2563A6] shrink-0" />
                <span className="truncate">
                  {fileName || 'Pilih file dokumen untuk disimpan, dilihat, dan diunduh...'}
                </span>
                <input
                  type="file"
                  accept=".txt,.md,.csv,.pdf,.doc,.docx,.xls,.xlsx,image/*"
                  onChange={handleFileSelected}
                  className="hidden"
                />
              </label>
            </label>
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Ringkasan Dokumen *</span>
            <textarea
              rows={2}
              value={contentSummary}
              onChange={(e) => setContentSummary(e.target.value)}
              minLength={3}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Isi Konten Teknis / Klausul Standar (Digunakan oleh QM-GP AI RAG)
            </span>
            <textarea
              rows={4}
              value={fullTextContent}
              onChange={(e) => setFullTextContent(e.target.value)}
              placeholder="Tempelkan atau tulis poin standar inspeksi, toleransi resmi, atau langkah Work Instruction..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>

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
              {submitting ? 'Menyimpan...' : 'Simpan Dokumen'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor dokumen, judul, nama file, atau isi ringkasan..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
        >
          <option value="ALL">Semua Kategori</option>
          {DOCUMENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Document Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">No. Dokumen</th>
                <th className="py-3 px-4">Judul, Lampiran &amp; Kategori</th>
                <th className="py-3 px-4">Revisi &amp; Berlaku</th>
                <th className="py-3 px-4">Pemilik</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    Belum ada dokumen mutu tersimpan.
                  </td>
                </tr>
              ) : (
                filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#102A43] whitespace-nowrap">
                      {d.documentNumber}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#102A43] flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#2563A6] shrink-0" />
                        <span>{d.title}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {d.category} · {d.contentSummary}
                      </div>
                      {d.fileName && (
                        <div className="text-[11px] font-mono text-[#2563A6] mt-0.5">
                          Lampiran: {d.fileName}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      <div>{d.revisionNumber}</div>
                      <div className="text-[11px]">{d.effectiveDate}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {d.ownerName}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          d.approvalStatus === 'Approved'
                            ? 'text-emerald-700 inline-flex items-center gap-1'
                            : d.approvalStatus === 'Obsolete'
                            ? 'text-slate-400'
                            : 'text-amber-700'
                        }
                      >
                        {d.approvalStatus === 'Approved' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {d.approvalStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#2563A6]/30 text-xs font-medium text-[#2563A6] hover:bg-sky-50 cursor-pointer"
                          title="Lihat Isi & Lampiran Dokumen"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadDocument(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50/70 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          title="Unduh Dokumen"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryDoc(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Riwayat</span>
                        </button>
                        {permissions.canPublishDocuments && d.approvalStatus !== 'Obsolete' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviseDoc(d);
                              setNewRevNum(d.revisionNumber);
                              setNewRevStatus(d.approvalStatus);
                              setNewRevNotes('');
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-[#102A43] text-white text-xs font-medium cursor-pointer"
                          >
                            Revisi
                          </button>
                        )}
                        {permissions.canDeleteRecords && d.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(d)}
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

      {/* Preview & Download Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
              <div>
                <div className="font-mono text-xs text-[#2563A6] font-semibold">
                  {previewDoc.documentNumber} · {previewDoc.revisionNumber} · {previewDoc.category}
                </div>
                <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43] mt-0.5">
                  {previewDoc.title}
                </h3>
                <div className="text-xs text-slate-500 mt-1">
                  Berlaku: {previewDoc.effectiveDate} · Pemilik: {previewDoc.ownerName}
                  {previewDoc.fileName ? ` · File: ${previewDoc.fileName}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadDocument(previewDoc)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563A6] text-white text-xs font-semibold hover:bg-[#1e5088] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              <div className="font-semibold text-[#102A43] mb-1">Ringkasan Dokumen</div>
              <div>{previewDoc.contentSummary}</div>
            </div>

            {previewDoc.fileUrl ? (
              isPreviewImage(previewDoc) ? (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 flex justify-center">
                  <img
                    src={previewDoc.fileUrl}
                    alt={previewDoc.fileName || previewDoc.title}
                    className="max-h-[58vh] object-contain rounded"
                  />
                </div>
              ) : isPreviewPdfOrText(previewDoc) ? (
                <iframe
                  src={previewDoc.fileUrl}
                  title={previewDoc.title}
                  className="w-full h-[58vh] border border-slate-200 rounded-lg bg-slate-50"
                />
              ) : (
                <div className="p-5 rounded-lg bg-slate-50 border border-slate-200 text-center space-y-3">
                  <FileText className="w-8 h-8 text-[#2563A6] mx-auto" />
                  <div className="text-sm font-semibold text-[#102A43]">
                    {previewDoc.fileName || 'Lampiran Dokumen Tersedia'}
                  </div>
                  <p className="text-xs text-slate-600 max-w-md mx-auto">
                    Format dokumen ini tidak dapat dipratinjau langsung di browser. Klik tombol di bawah untuk mengunduh dan membuka file di perangkat Anda.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDownloadDocument(previewDoc)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold hover:bg-[#1b3c5c] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh {previewDoc.fileName || 'Dokumen'}</span>
                  </button>
                </div>
              )
            ) : !previewDoc.fullTextContent ? (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Dokumen ini diterbitkan tanpa lampiran file biner. Anda tetap dapat mengunduh ringkasan resmi dalam format teks (.txt) menggunakan tombol Unduh File di atas.
              </div>
            ) : null}

            {previewDoc.fullTextContent && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#102A43]">Isi Konten Teknis Dokumen</div>
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
                  {previewDoc.fullTextContent}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="font-mono text-xs text-[#2563A6]">{historyDoc.documentNumber}</div>
                <h3 className="font-display font-bold text-base text-[#102A43]">{historyDoc.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryDoc(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {historyDoc.fullTextContent && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap max-h-48 overflow-y-auto">
                {historyDoc.fullTextContent}
              </div>
            )}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#102A43]">Riwayat Revisi</div>
              {(historyDoc.revisionHistory || []).length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada riwayat revisi tercatat.</p>
              ) : (
                historyDoc.revisionHistory!.map((r, i) => (
                  <div key={i} className="p-2.5 rounded border border-slate-200 text-xs flex justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{r.revisionNumber}</span> · {r.notes}
                    </div>
                    <div className="text-slate-500 shrink-0">
                      {r.effectiveDate} · {r.updatedBy}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Revise Modal */}
      {reviseDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#102A43]">
                Revisi Dokumen {reviseDoc.documentNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReviseDoc(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Nomor Revisi Baru</span>
              <input
                type="text"
                value={newRevNum}
                onChange={(e) => setNewRevNum(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Status</span>
              <select
                value={newRevStatus}
                onChange={(e) => setNewRevStatus(e.target.value as DocumentApprovalStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Draft">Draft</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Approved">Approved</option>
                <option value="Obsolete">Obsolete</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Catatan Perubahan</span>
              <textarea
                rows={2}
                value={newRevNotes}
                onChange={(e) => setNewRevNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviseDoc(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveRevision}
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Revisi'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Hapus Dokumen Mutu"
        itemLabel={
          deleteTarget ? `${deleteTarget.documentNumber} · ${deleteTarget.title}` : ''
        }
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
