import React, { useEffect, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  Link2,
  RotateCcw,
  Send,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { DocumentFullPreview } from './DocumentFullPreview';
import { MAX_CHUNKED_FILE_BYTES } from '../lib/cloudFileStore';
import {
  GMGP_DOC_CATEGORIES,
  GMGP_DOC_STATUS_INFO,
  formatFileSize,
  formatGmgpDocCode,
  type GmgpDocAccessRole,
  type GmgpDocCategory,
  type GmgpDocStatus,
  type GmgpDocument,
} from '../types/qmgp';
import {
  buildExternalLinkAttachment,
  createGmgpDocument,
  isUncNetworkPath,
  updateGmgpDocumentMetadataOrRevision,
  uploadGmgpDocumentFile,
  type GmgpDocActor,
  type UploadedCloudFile,
} from '../lib/gmgpDocService';
import { generateDocId } from '../types/qmgp';

const ACCEPTED_FILE_TYPES =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.gif,.txt,.csv,.md,.mp4,.webm,.zip';

interface UploadEditModalProps {
  open: boolean;
  mode: 'create' | 'edit' | 'revision';
  initialDoc?: GmgpDocument | null;
  defaultCategory?: GmgpDocCategory;
  existingCodes: string[];
  actor: GmgpDocActor;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function suggestNextVersion(current?: string): string {
  if (!current) return 'v1.0';
  const m = current.match(/^v?(\d+)\.(\d+)$/i);
  if (m) {
    return `v${m[1]}.${Number(m[2]) + 1}`;
  }
  return `${current}-rev`;
}

export function GmgpDocFormModal({
  open,
  mode,
  initialDoc,
  defaultCategory = 'ADMINISTRASI',
  existingCodes,
  actor,
  onClose,
  onSaved,
}: UploadEditModalProps) {
  const { tr, docCategoryLabel, docSubCategoryLabel } = useLanguage();
  const [category, setCategory] = useState<GmgpDocCategory>(defaultCategory);
  const [subCategory, setSubCategory] = useState('');
  const [documentCode, setDocumentCode] = useState('');
  const [title, setTitle] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [version, setVersion] = useState('v1.0');
  const [responsiblePerson, setResponsiblePerson] = useState(actor.name);
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<GmgpDocStatus>('Draft');
  const [revisionNotes, setRevisionNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceMode, setSourceMode] = useState<'file' | 'link'>('file');
  const [externalUrl, setExternalUrl] = useState('');
  const [externalLabel, setExternalLabel] = useState('');
  const [oversizeNotice, setOversizeNotice] = useState<string | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSelectedFile(null);
    setOversizeNotice(null);
    setUploadPct(0);
    setRevisionNotes('');

    if (mode === 'create' || !initialDoc) {
      const cat = defaultCategory;
      const meta = GMGP_DOC_CATEGORIES.find((c) => c.id === cat) || GMGP_DOC_CATEGORIES[0];
      setCategory(cat);
      setSubCategory(meta.subCategories[0] || '');
      setDocumentCode(formatGmgpDocCode(cat));
      setTitle('');
      setIssueDate(new Date().toISOString().slice(0, 10));
      setVersion('v1.0');
      setResponsiblePerson(actor.name);
      setDescription('');
      setStatus('Draft');
      setSourceMode('file');
      setExternalUrl('');
      setExternalLabel('');
    } else {
      setCategory(initialDoc.category);
      setSubCategory(initialDoc.subCategory || '');
      setDocumentCode(initialDoc.documentCode);
      setTitle(initialDoc.title);
      setIssueDate(initialDoc.issueDate);
      setVersion(mode === 'revision' ? suggestNextVersion(initialDoc.version) : initialDoc.version);
      setResponsiblePerson(initialDoc.responsiblePerson);
      setDescription(initialDoc.description);
      setStatus(mode === 'revision' ? 'Draft' : initialDoc.status);
      if (initialDoc.storageProvider === 'external-link' && initialDoc.fileUrl) {
        setSourceMode('link');
        setExternalUrl(initialDoc.fileUrl);
        setExternalLabel(initialDoc.fileName || '');
      } else {
        setSourceMode('file');
        setExternalUrl('');
        setExternalLabel('');
      }
    }
  }, [open, mode, initialDoc, defaultCategory, actor.name]);

  if (!open) return null;

  const activeCategoryMeta =
    GMGP_DOC_CATEGORIES.find((c) => c.id === category) || GMGP_DOC_CATEGORIES[0];

  const handleCategoryChange = (nextCat: GmgpDocCategory) => {
    setCategory(nextCat);
    const meta = GMGP_DOC_CATEGORIES.find((c) => c.id === nextCat);
    if (meta) {
      setSubCategory(meta.subCategories[0] || '');
      if (mode === 'create') {
        setDocumentCode(formatGmgpDocCode(nextCat));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedCode = documentCode.trim().toUpperCase();
    const isDuplicate = existingCodes.some(
      (c) =>
        c.toUpperCase() === normalizedCode &&
        (mode === 'create' || normalizedCode !== initialDoc?.documentCode.toUpperCase())
    );
    if (isDuplicate) {
      setErrorMsg(`Kode dokumen "${normalizedCode}" sudah digunakan. Gunakan kode unik lainnya.`);
      return;
    }

    if (mode === 'revision' && !revisionNotes.trim()) {
      setErrorMsg('Catatan perubahan revisi wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const targetDocId = mode === 'create' ? generateDocId('gmgpdoc') : initialDoc?.id || generateDocId('gmgpdoc');
      let uploadedFile: UploadedCloudFile | null = null;
      if (sourceMode === 'link') {
        const trimmedLink = externalUrl.trim();
        if (trimmedLink) {
          uploadedFile = buildExternalLinkAttachment(trimmedLink, externalLabel);
        }
      } else if (selectedFile) {
        uploadedFile = await uploadGmgpDocumentFile(selectedFile, targetDocId, (pct) => {
          setUploadPct(pct);
        });
      }

      if (mode === 'create') {
        await createGmgpDocument({
          documentId: targetDocId,
          documentCode: normalizedCode,
          title,
          category,
          subCategory,
          issueDate,
          version,
          responsiblePerson,
          description,
          status,
          file: uploadedFile,
          actor,
        });
      } else if (initialDoc) {
        await updateGmgpDocumentMetadataOrRevision({
          doc: initialDoc,
          isRevision: mode === 'revision',
          updates: {
            documentCode: normalizedCode,
            title,
            category,
            subCategory,
            issueDate,
            version,
            responsiblePerson,
            description,
            status,
            revisionNotes: revisionNotes.trim(),
          },
          newFile: uploadedFile,
          actor,
        });
      }

      await onSaved();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan dokumen GM-GP.');
    } finally {
      setSaving(false);
    }
  };

  const canDirectPublish = actor.docRole === 'Administrator';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#2563A6]">
              {tr('Pusat Dokumen Divisi · Divisi GM-GP', '部门文件中心 · GM-GP 部门')}
            </div>
            <h3 className="font-display font-bold text-base sm:text-lg text-[#102A43]">
              {mode === 'create'
                ? tr('Unggah Dokumen Baru', '上传新文件')
                : mode === 'revision'
                ? `${tr('Buat Revisi Baru', '创建新版本')} (${initialDoc?.documentCode})`
                : `${tr('Perbarui Informasi Dokumen', '更新文件信息')} (${initialDoc?.documentCode})`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Kategori Utama (Divisi GM-GP) *', '主分类（GM-GP 部门） *')}
              </span>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value as GmgpDocCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                required
              >
                {GMGP_DOC_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {docCategoryLabel(c.id)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Sub-Kategori / Jenis Dokumen', '子分类 / 文件类型')}
              </span>
              <select
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                {activeCategoryMeta.subCategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {docSubCategoryLabel(sub)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Kode Dokumen Unik *', '唯一文件编号 *')}
              </span>
              <input
                type="text"
                value={documentCode}
                onChange={(e) => setDocumentCode(e.target.value.toUpperCase())}
                minLength={3}
                maxLength={60}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Versi Dokumen *', '文件版本 *')}
              </span>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="v1.0"
                maxLength={20}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Nama / Judul Dokumen *', '文件名称 / 标题 *')}
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tr(
                  'Contoh: Memo Internal Koordinasi Shift Mingguan GM-GP',
                  '例如：GM-GP 每周班次协调内部备忘录'
                )}
                minLength={3}
                maxLength={200}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Tanggal Penerbitan *', '发布日期 *')}
              </span>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Penanggung Jawab Dokumen *', '文件负责人 *')}
              </span>
              <input
                type="text"
                value={responsiblePerson}
                onChange={(e) => setResponsiblePerson(e.target.value)}
                maxLength={120}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg min-h-[42px]"
                required
              />
            </label>

            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Status Awal / Pengajuan', '初始状态 / 提交状态')}
              </span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as GmgpDocStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
              >
                <option value="Draft">{tr('Draft (Dalam Penyusunan)', '草稿（编制中）')}</option>
                <option value="Pending Review">
                  {tr('Pending Review (Ajukan Pemeriksaan)', '待审核（提交审批）')}
                </option>
                {canDirectPublish && (
                  <>
                    <option value="Approved">
                      {tr('Approved (Langsung Disetujui)', '已批准（直接批准）')}
                    </option>
                    <option value="Published">
                      {tr('Published (Langsung Diterbitkan)', '已发布（直接发布）')}
                    </option>
                    <option value="Archived">{tr('Archived (Arsip)', '已归档（存档）')}</option>
                  </>
                )}
              </select>
            </label>

            <div className="block sm:col-span-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-xs font-semibold text-slate-700">
                  {tr('Lampiran Dokumen (Maks. 8 MB langsung / Tautan tak terbatas)', '文档附件（直传最大 8 MB / 外部链接不限大小）')}
                </span>
                <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setSourceMode('file');
                      setOversizeNotice(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      sourceMode === 'file' ? 'bg-[#102A43] text-white' : 'text-slate-600'
                    }`}
                  >
                    <Upload className="w-3 h-3" />
                    <span>{tr('Upload File', '上传文件')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode('link')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      sourceMode === 'link' ? 'bg-[#102A43] text-white' : 'text-slate-600'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                    <span>{tr('Tautan / Link Cloud', '云端/外部链接')}</span>
                  </button>
                </div>
              </div>

              {oversizeNotice && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900">
                  {oversizeNotice}
                </div>
              )}

              {sourceMode === 'file' ? (
                <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-[#2563A6]/50 bg-sky-50/40 hover:bg-sky-50 rounded-lg cursor-pointer min-h-[42px]">
                  <Upload className="w-4 h-4 text-[#2563A6] shrink-0" />
                  <span className="truncate text-[#102A43] font-medium">
                    {selectedFile
                      ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                      : initialDoc?.fileName
                      ? `${tr('Saat ini', '当前')}: ${initialDoc.fileName} (${tr('klik untuk ganti', '点击更换')})`
                      : tr(
                          'Pilih PDF, Word, Excel, PPT, JPG, PNG, Video (maks. 8 MB)...',
                          '选择 PDF、Word、Excel、PPT、图片或视频（最大 8 MB）...'
                        )}
                  </span>
                  <input
                    type="file"
                    accept={ACCEPTED_FILE_TYPES}
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      if (!f) {
                        setSelectedFile(null);
                        return;
                      }
                      if (f.size > MAX_CHUNKED_FILE_BYTES) {
                        const mb = (f.size / (1024 * 1024)).toFixed(1);
                        setSelectedFile(null);
                        setExternalLabel((prev) => prev || f.name);
                        setSourceMode('link');
                        setOversizeNotice(
                          tr(
                            `Ukuran "${f.name}" (${mb} MB) melebihi kapasitas unggah langsung 8 MB. Unggah file ke Google Drive / OneDrive / YouTube, lalu tempel tautannya di bawah agar dapat diakses semua pengguna.`,
                            `文件“${f.name}”（${mb} MB）超过 8 MB 直传上限。请先上传至 Google Drive / OneDrive / YouTube，然后在下方粘贴可访问链接。`
                          )
                        );
                        return;
                      }
                      setOversizeNotice(null);
                      setSelectedFile(f);
                    }}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/... atau \\\\10.3.5.53\\folder\\..."
                    className="sm:col-span-2 w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                  />
                  <input
                    type="text"
                    maxLength={150}
                    value={externalLabel}
                    onChange={(e) => setExternalLabel(e.target.value)}
                    placeholder={tr('Nama file / label tautan (opsional)', '链接显示名称（选填）')}
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white min-h-[42px]"
                  />
                  <p className="sm:col-span-3 text-[11px] text-slate-500">
                    {tr(
                      'Mendukung tautan cloud (Google Drive / YouTube / OneDrive untuk file 200–500 MB) maupun path folder jaringan lokal LAN (\\\\10.3.5.53\\...). Path lokal dapat disalin 1-klik lalu ditempel di Windows File Explorer.',
                      '支持云端链接（Google Drive / YouTube / OneDrive，适合 200–500 MB 文件）及局域网共享路径 (\\\\10.3.5.53\\...)。本地路径支持一键复制后粘贴到 Windows 文件资源管理器打开。'
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>

          {saving && selectedFile && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-[#2563A6]">
                <span>{tr('Mengunggah ke penyimpanan cloud...', '正在上传至云端存储...')}</span>
                <span>{uploadPct}%</span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563A6] transition-all duration-200"
                  style={{ width: `${uploadPct}%` }}
                />
              </div>
            </div>
          )}

          <label className="block">
            <span className="block text-xs font-semibold text-slate-700 mb-1">
              {tr('Keterangan / Deskripsi Dokumen *', '文件说明 / 摘要描述 *')}
            </span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              minLength={3}
              maxLength={2000}
              placeholder={tr(
                'Jelaskan isi singkat, tujuan, atau ruang lingkup dokumen untuk internal Divisi GM-GP...',
                '请简要说明本文件的内容、目的及适用范围（仅限 GM-GP 部门内部）...'
              )}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              required
            />
          </label>

          {mode !== 'create' && (
            <label className="block">
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {tr('Catatan Perubahan / Revisi', '修改 / 修订说明')} {mode === 'revision' ? '*' : ''}
              </span>
              <textarea
                rows={2}
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                maxLength={400}
                placeholder={tr(
                  'Ringkas perubahan pada versi ini...',
                  '请简述此版本的主要变更内容...'
                )}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required={mode === 'revision'}
              />
            </label>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {tr('Batal', '取消')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-[#102A43] text-white text-xs sm:text-sm font-semibold hover:bg-[#1c3e60] disabled:opacity-50 cursor-pointer"
          >
            {saving
              ? tr('Menyimpan...', '保存中...')
              : mode === 'create'
              ? tr('Simpan & Unggah', '保存并上传')
              : mode === 'revision'
              ? tr('Simpan Revisi Baru', '保存新版本')
              : tr('Simpan Perubahan', '保存修改')}
          </button>
        </div>
      </form>
    </div>
  );
}

interface PreviewModalProps {
  docItem: GmgpDocument | null;
  docRole: GmgpDocAccessRole;
  canDownload: boolean;
  busy: boolean;
  onClose: () => void;
  onDownload: (d: GmgpDocument, revisionUrl?: string, revisionName?: string) => Promise<void>;
  onWorkflow: (d: GmgpDocument, targetStatus: GmgpDocStatus) => void;
  onOpenRevision: (d: GmgpDocument) => void;
}

export function GmgpDocDetailModal({
  docItem,
  docRole,
  canDownload,
  busy,
  onClose,
  onDownload,
  onWorkflow,
  onOpenRevision,
}: PreviewModalProps) {
  const { tr, docCategoryLabel, docSubCategoryLabel, docStatusLabel } = useLanguage();
  const [copiedUnc, setCopiedUnc] = useState(false);
  if (!docItem) return null;

  const statusMeta = GMGP_DOC_STATUS_INFO[docItem.status];
  const canManage = docRole === 'Administrator' || docRole === 'Pengelola Dokumen';
  const canApprove = docRole === 'Administrator' || docRole === 'Approver';
  const isUnc = isUncNetworkPath(docItem.fileUrl);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-bold text-[#2563A6]">{docItem.documentCode}</span>
              <span className="font-mono text-slate-500">{docItem.version}</span>
              <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusMeta.badgeClass}`}>
                {docStatusLabel(docItem.status)}
              </span>
            </div>
            <h3 className="font-display font-bold text-lg text-[#102A43] mt-1">{docItem.title}</h3>
            <div className="text-xs text-slate-500 mt-0.5">
              {docCategoryLabel(docItem.category)}
              {docItem.subCategory ? ` · ${docSubCategoryLabel(docItem.subCategory)}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canDownload && (
              <button
                type="button"
                onClick={() => onDownload(docItem)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563A6] text-white text-xs font-semibold hover:bg-[#1d5088] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{tr('Unduh', '下载')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {docItem.status === 'Rejected' && docItem.rejectionReason && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              <span className="font-bold">{tr('Alasan Penolakan', '驳回原因')}:</span>{' '}
              {docItem.rejectionReason}
            </div>
          )}

          {/* Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <MetaBox label={tr('Tanggal Terbit', '发布日期')} value={docItem.issueDate} mono />
            <MetaBox label={tr('Pengunggah / Pembuat', '上传人 / 编制人')} value={docItem.uploaderName} />
            <MetaBox label={tr('Penanggung Jawab', '负责人')} value={docItem.responsiblePerson} />
            <MetaBox
              label={
                docItem.storageProvider === 'external-link'
                  ? tr('Tautan Eksternal', '外部云端链接')
                  : tr('Berkas Cloud', '云端附件')
              }
              value={
                docItem.storageProvider === 'external-link' && docItem.fileUrl
                  ? docItem.fileName || tr('Buka Tautan', '打开链接')
                  : docItem.fileName
                  ? `${docItem.fileName} (${formatFileSize(docItem.fileSize)})`
                  : tr('Tanpa lampiran biner', '无附件文件')
              }
            />
          </div>

          {docItem.storageProvider === 'external-link' && docItem.fileUrl && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0 flex items-center gap-2 text-[#102A43]">
                <Link2 className="w-4 h-4 text-[#2563A6] shrink-0" />
                <span className="truncate font-mono">{docItem.fileUrl}</span>
              </div>
              {isUnc ? (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(docItem.fileUrl || '').then(() => {
                      setCopiedUnc(true);
                      setTimeout(() => setCopiedUnc(false), 2500);
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold shrink-0 cursor-pointer"
                >
                  {copiedUnc ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUnc ? tr('Path Disalin!', '已复制！') : tr('Salin Path Jaringan', '复制局域网路径')}</span>
                </button>
              ) : (
                <a
                  href={docItem.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white font-semibold shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{tr('Buka Tautan', '打开链接')}</span>
                </a>
              )}
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <div className="text-xs font-bold text-[#102A43] mb-1">
              {tr('Keterangan / Deskripsi', '文件说明 / 摘要')}
            </div>
            {docItem.description}
          </div>

          {/* Full-Content Document Preview */}
          <DocumentFullPreview
            title={docItem.title}
            fileName={docItem.fileName}
            fileUrl={docItem.fileUrl}
            mimeType={docItem.mimeType}
            canDownload={canDownload}
            onDownload={() => onDownload(docItem)}
          />

          {/* Approval Info */}
          {(docItem.approvedByName || docItem.publishedByName) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {docItem.approvedByName && (
                <MetaBox
                  label={tr('Disetujui Oleh', '审批人')}
                  value={`${docItem.approvedByName}${
                    docItem.approvedAt ? ` (${docItem.approvedAt.slice(0, 10)})` : ''
                  }`}
                />
              )}
              {docItem.publishedByName && (
                <MetaBox
                  label={tr('Diterbitkan Oleh', '发布人')}
                  value={`${docItem.publishedByName}${
                    docItem.publishedAt ? ` (${docItem.publishedAt.slice(0, 10)})` : ''
                  }`}
                />
              )}
            </div>
          )}

          {/* Revision History */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#102A43]">
              <History className="w-4 h-4 text-[#2563A6]" />
              <span>
                {tr('Riwayat Versi & Revisi', '版本与修订历史')} ({(docItem.revisionHistory || []).length})
              </span>
            </div>
            {(docItem.revisionHistory || []).length === 0 ? (
              <div className="text-xs text-slate-500">
                {tr('Belum ada riwayat revisi tercatat.', '暂无版本修订记录。')}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {[...(docItem.revisionHistory || [])].reverse().map((rev, idx) => (
                  <div
                    key={`${rev.version}_${idx}`}
                    className="p-3 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-[#102A43]">{rev.version}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="text-slate-700">{rev.notes}</span>
                      {rev.fileName && (
                        <span className="ml-2 font-mono text-[11px] text-[#2563A6]">
                          [{rev.fileName}]
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-slate-500 shrink-0">
                      <span>
                        {rev.date} · {rev.updatedBy}
                      </span>
                      {canDownload && rev.fileUrl && (
                        <button
                          type="button"
                          onClick={() => onDownload(docItem, rev.fileUrl, rev.fileName)}
                          className="text-[#2563A6] hover:underline font-medium cursor-pointer"
                        >
                          {tr('Unduh', '下载')}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Workflow Footer */}
        {(canManage || canApprove) && (
          <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
            {canManage && ['Draft', 'Rejected'].includes(docItem.status) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onWorkflow(docItem, 'Pending Review')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{tr('Ajukan Pemeriksaan', '提交审核')}</span>
              </button>
            )}
            {canApprove && docItem.status === 'Pending Review' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onWorkflow(docItem, 'Rejected')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{tr('Tolak', '驳回')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onWorkflow(docItem, 'Approved')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563A6] text-white text-xs font-semibold hover:bg-[#1b4f86] cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{tr('Setujui', '批准')}</span>
                </button>
              </>
            )}
            {canApprove && docItem.status === 'Approved' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onWorkflow(docItem, 'Published')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{tr('Terbitkan (Publish)', '正式发布')}</span>
              </button>
            )}
            {canManage && docItem.status !== 'Archived' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenRevision(docItem)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102A43] hover:bg-slate-100 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>{tr('Buat Revisi Baru', '创建新版本')}</span>
              </button>
            )}
            {canApprove && docItem.status === 'Published' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onWorkflow(docItem, 'Archived')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{tr('Arsipkan', '归档')}</span>
              </button>
            )}
            {docRole === 'Administrator' && docItem.status === 'Archived' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onWorkflow(docItem, 'Draft')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#102A43] hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{tr('Pulihkan ke Draft', '恢复为草稿')}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MetaBox({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`text-xs font-semibold text-[#102A43] mt-0.5 break-words ${mono ? 'font-mono' : ''}`}>
        {value}
      </div>
    </div>
  );
}
