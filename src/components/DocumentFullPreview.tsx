import React, { useEffect, useState } from 'react';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  HardDrive,
  Loader2,
  Maximize2,
  Minimize2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { isChunkedCloudUrl, resolveCloudFileUrl } from '../lib/cloudFileStore';
import { isUncNetworkPath } from '../lib/gmgpDocService';

interface DocumentFullPreviewProps {
  title: string;
  fileName?: string;
  fileUrl?: string;
  mimeType?: string;
  canDownload?: boolean;
  onDownload?: () => void;
  defaultExpanded?: boolean;
}

interface ParsedWordBlock {
  kind: 'heading' | 'paragraph' | 'table';
  text?: string;
  rows?: string[][];
}

interface ParsedExcelSheet {
  name: string;
  rows: string[][];
  truncated: boolean;
}

interface ParsedSlide {
  index: number;
  title: string;
  paragraphs: string[];
  tables: string[][][];
}

function getFileExtension(fileName?: string, fileUrl?: string): string {
  const src = (fileName || fileUrl || '').split('?')[0].split('#')[0];
  const m = src.match(/\.([a-zA-Z0-9]+)$/);
  return m ? m[1].toLowerCase() : '';
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').trim();
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const id = u.searchParams.get('v');
      if (id) return `https://www.youtube.com/embed/${id}`;
      const embedMatch = u.pathname.match(/\/embed\/([^/]+)/);
      if (embedMatch) return `https://www.youtube.com/embed/${embedMatch[1]}`;
      const shortsMatch = u.pathname.match(/\/shorts\/([^/]+)/);
      if (shortsMatch) return `https://www.youtube.com/embed/${shortsMatch[1]}`;
    }
  } catch {
    return null;
  }
  return null;
}

function getGoogleDriveEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('drive.google.com')) return null;
    const m = u.pathname.match(/\/file\/d\/([^/]+)/);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
    const idParam = u.searchParams.get('id');
    if (idParam) return `https://drive.google.com/file/d/${idParam}/preview`;
  } catch {
    return null;
  }
  return null;
}

async function fetchAsArrayBuffer(fileUrl: string): Promise<ArrayBuffer> {
  const res = await fetch(fileUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}

function resolveExcelCellValue(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text || '').join('');
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return resolveExcelCellValue(val.result as ExcelJS.CellValue);
    }
  }
  return '';
}

async function parseDocx(buffer: ArrayBuffer): Promise<ParsedWordBlock[]> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) throw new Error('Format DOCX tidak valid (word/document.xml tidak ditemukan).');
  const xmlText = await docFile.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const body = xmlDoc.getElementsByTagName('w:body')[0];
  if (!body) return [];

  const blocks: ParsedWordBlock[] = [];
  const children = Array.from(body.childNodes);

  for (const node of children) {
    if (node.nodeName === 'w:p') {
      const pEl = node as Element;
      const texts = Array.from(pEl.getElementsByTagName('w:t')).map((t) => t.textContent || '');
      const fullText = texts.join('').trim();
      if (!fullText) continue;
      const styleEl = pEl.getElementsByTagName('w:pStyle')[0];
      const styleVal = (styleEl?.getAttribute('w:val') || '').toLowerCase();
      const isHeading = styleVal.includes('heading') || styleVal.includes('title');
      blocks.push({ kind: isHeading ? 'heading' : 'paragraph', text: fullText });
    } else if (node.nodeName === 'w:tbl') {
      const tblEl = node as Element;
      const trEls = Array.from(tblEl.getElementsByTagName('w:tr'));
      const rows: string[][] = [];
      for (const tr of trEls) {
        const tcEls = Array.from(tr.children).filter((c) => c.nodeName === 'w:tc');
        const cells = tcEls.map((tc) => {
          const tNodes = Array.from(tc.getElementsByTagName('w:t')).map((t) => t.textContent || '');
          return tNodes.join('').trim();
        });
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length > 0) blocks.push({ kind: 'table', rows });
    }
  }
  return blocks;
}

async function parseXlsx(buffer: ArrayBuffer): Promise<ParsedExcelSheet[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheets: ParsedExcelSheet[] = [];
  const MAX_ROWS = 400;
  const MAX_COLS = 40;

  wb.eachSheet((ws) => {
    const rows: string[][] = [];
    let maxColFound = 0;
    let truncated = false;

    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber > MAX_ROWS) {
        truncated = true;
        return;
      }
      const vals: string[] = [];
      const rowColCount = Math.min(row.cellCount || MAX_COLS, MAX_COLS);
      for (let c = 1; c <= rowColCount; c++) {
        vals.push(resolveExcelCellValue(row.getCell(c).value));
      }
      if (vals.length > maxColFound) maxColFound = vals.length;
      rows.push(vals);
    });

    const normalized = rows.map((r) => {
      while (r.length < maxColFound) r.push('');
      return r;
    });
    sheets.push({ name: ws.name || 'Sheet', rows: normalized, truncated });
  });

  return sheets;
}

async function parsePptx(buffer: ArrayBuffer): Promise<ParsedSlide[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });

  const parser = new DOMParser();
  const slides: ParsedSlide[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const path = slideEntries[i];
    const xmlText = await zip.file(path)!.async('text');
    const xmlDoc = parser.parseFromString(xmlText, 'application/xml');

    const paragraphs: string[] = [];
    const pNodes = Array.from(xmlDoc.getElementsByTagName('a:p'));
    for (const p of pNodes) {
      // Skip paragraphs inside tables so tables aren't duplicated
      let ancestor: Node | null = p.parentNode;
      let insideTable = false;
      while (ancestor) {
        if (ancestor.nodeName === 'a:tbl') {
          insideTable = true;
          break;
        }
        ancestor = ancestor.parentNode;
      }
      if (insideTable) continue;
      const tNodes = Array.from(p.getElementsByTagName('a:t')).map((t) => t.textContent || '');
      const line = tNodes.join('').trim();
      if (line) paragraphs.push(line);
    }

    const tables: string[][][] = [];
    const tblNodes = Array.from(xmlDoc.getElementsByTagName('a:tbl'));
    for (const tbl of tblNodes) {
      const trs = Array.from(tbl.getElementsByTagName('a:tr'));
      const rows: string[][] = [];
      for (const tr of trs) {
        const tcs = Array.from(tr.getElementsByTagName('a:tc'));
        const rowVals = tcs.map((tc) =>
          Array.from(tc.getElementsByTagName('a:t'))
            .map((t) => t.textContent || '')
            .join('')
            .trim()
        );
        if (rowVals.some(Boolean)) rows.push(rowVals);
      }
      if (rows.length > 0) tables.push(rows);
    }

    slides.push({
      index: i + 1,
      title: paragraphs[0] || `Slide ${i + 1}`,
      paragraphs: paragraphs.slice(1),
      tables,
    });
  }

  return slides;
}

export function DocumentFullPreview({
  title,
  fileName,
  fileUrl,
  mimeType,
  canDownload = true,
  onDownload,
  defaultExpanded = false,
}: DocumentFullPreviewProps) {
  const { tr } = useLanguage();
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  const [loading, setLoading] = useState<boolean>(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [wordBlocks, setWordBlocks] = useState<ParsedWordBlock[] | null>(null);
  const [excelSheets, setExcelSheets] = useState<ParsedExcelSheet[] | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [slides, setSlides] = useState<ParsedSlide[] | null>(null);
  const [slideMode, setSlideMode] = useState<'all' | 'single'>('all');
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [plainText, setPlainText] = useState<string | null>(null);
  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [resolvingUrl, setResolvingUrl] = useState<boolean>(false);
  const [copiedUnc, setCopiedUnc] = useState<boolean>(false);

  const ext = getFileExtension(fileName, fileUrl);
  const mime = (mimeType || '').toLowerCase();
  const rawUrl = fileUrl || '';
  const url = resolvedUrl;
  const isUnc = isUncNetworkPath(rawUrl);

  const handleCopyUnc = () => {
    if (!rawUrl) return;
    navigator.clipboard?.writeText(rawUrl).then(
      () => {
        setCopiedUnc(true);
        setTimeout(() => setCopiedUnc(false), 2500);
      },
      () => {
        setCopiedUnc(false);
      }
    );
  };

  const ytEmbed = rawUrl ? getYouTubeEmbedUrl(rawUrl) : null;
  const gdriveEmbed = rawUrl ? getGoogleDriveEmbedUrl(rawUrl) : null;

  const isImage = Boolean(
    mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)
  );
  const isPdf = Boolean(mime === 'application/pdf' || ext === 'pdf');
  const isVideo = Boolean(
    mime.startsWith('video/') || ['mp4', 'webm', 'ogg', 'mov', 'm4v'].includes(ext)
  );
  const isDocx = Boolean(
    ext === 'docx' ||
      mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  const isXlsx = Boolean(
    ext === 'xlsx' ||
      mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  const isPptx = Boolean(
    ext === 'pptx' ||
      mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  );
  const isText = Boolean(
    mime.startsWith('text/') || ['txt', 'csv', 'md', 'json', 'log'].includes(ext)
  );

  useEffect(() => {
    let cancelled = false;
    setParseError(null);
    if (!rawUrl) {
      setResolvedUrl('');
      setResolvingUrl(false);
      return;
    }
    if (!isChunkedCloudUrl(rawUrl) || isUnc) {
      setResolvedUrl(isUnc ? '' : rawUrl);
      setResolvingUrl(false);
      return;
    }
    setResolvedUrl('');
    setResolvingUrl(true);
    resolveCloudFileUrl(rawUrl, mimeType)
      .then((blobUrl) => {
        if (!cancelled) setResolvedUrl(blobUrl);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setParseError(
            err?.message ||
              tr('Gagal memuat file dari penyimpanan cloud.', '无法从云端加载文件内容。')
          );
        }
      })
      .finally(() => {
        if (!cancelled) setResolvingUrl(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rawUrl, mimeType, tr]);

  useEffect(() => {
    let cancelled = false;
    if (!resolvingUrl) setParseError(null);
    setWordBlocks(null);
    setExcelSheets(null);
    setActiveSheetIdx(0);
    setSlides(null);
    setActiveSlideIdx(0);
    setPlainText(null);

    if (!url || isUnc || ytEmbed || gdriveEmbed || isImage || isPdf || isVideo) return;
    if (!isDocx && !isXlsx && !isPptx && !isText) return;

    (async () => {
      setLoading(true);
      try {
        if (isDocx) {
          const buf = await fetchAsArrayBuffer(url);
          const parsed = await parseDocx(buf);
          if (!cancelled) setWordBlocks(parsed);
        } else if (isXlsx) {
          const buf = await fetchAsArrayBuffer(url);
          const parsed = await parseXlsx(buf);
          if (!cancelled) setExcelSheets(parsed);
        } else if (isPptx) {
          const buf = await fetchAsArrayBuffer(url);
          const parsed = await parsePptx(buf);
          if (!cancelled) setSlides(parsed);
        } else if (isText) {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          if (!cancelled) setPlainText(text);
        }
      } catch (err: any) {
        if (!cancelled) {
          setParseError(
            err?.message ||
              tr(
                'Tidak dapat membaca isi file secara langsung. Gunakan tombol Unduh untuk membuka dokumen penuh.',
                '无法直接解析文件内容，请点击“下载”查看完整文档。'
              )
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url, resolvingUrl, isDocx, isXlsx, isPptx, isText, isImage, isPdf, isVideo, ytEmbed, gdriveEmbed, tr]);

  if (!rawUrl) {
    return (
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
        {tr(
          'Dokumen ini belum memiliki file lampiran cloud. Metadata tetap tercatat.',
          '该文件暂未上传云端附件，元数据已记录。'
        )}
      </div>
    );
  }

  const heightClass = expanded ? 'h-[78vh]' : 'h-[58vh]';

  const toolbar = (
    <div className="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        <FileText className="w-3.5 h-3.5 text-[#2563A6] shrink-0" />
        <span className="font-semibold text-[#102A43] truncate">
          {tr('Mode Pratinjau Penuh', '全文预览模式')}
          {fileName ? ` · ${fileName}` : ''}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {isPptx && slides && slides.length > 0 && (
          <div className="inline-flex rounded border border-slate-300 bg-white overflow-hidden text-[11px] mr-1">
            <button
              type="button"
              onClick={() => setSlideMode('all')}
              className={`px-2 py-1 cursor-pointer ${
                slideMode === 'all' ? 'bg-[#102A43] text-white font-semibold' : 'text-slate-600'
              }`}
            >
              {tr('Semua Slide', '全部幻灯片')}
            </button>
            <button
              type="button"
              onClick={() => setSlideMode('single')}
              className={`px-2 py-1 cursor-pointer ${
                slideMode === 'single' ? 'bg-[#102A43] text-white font-semibold' : 'text-slate-600'
              }`}
            >
              {tr('Per Slide', '单页')}
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
        >
          {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span>{expanded ? tr('Perkecil', '缩小') : tr('Perbesar', '放大')}</span>
        </button>
        {isUnc && (
          <button
            type="button"
            onClick={handleCopyUnc}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold cursor-pointer"
          >
            {copiedUnc ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-emerald-700" />}
            <span>{copiedUnc ? tr('Disalin!', '已复制！') : tr('Salin Path Jaringan', '复制局域网路径')}</span>
          </button>
        )}
        {!isUnc && /^https?:\/\//i.test(rawUrl) && (
          <a
            href={rawUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#2563A6]/40 bg-sky-50 hover:bg-sky-100 text-[#102A43] font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#2563A6]" />
            <span>{tr('Buka Tautan', '打开链接')}</span>
          </a>
        )}
        {canDownload && onDownload && !isUnc && (
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2563A6] hover:bg-[#1e5189] text-white font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tr('Unduh', '下载')}</span>
          </button>
        )}
      </div>
    </div>
  );

  const renderContent = () => {
    if (isUnc) {
      return (
        <div className="p-6 sm:p-8 bg-slate-50 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-sky-100 text-[#2563A6] flex items-center justify-center mx-auto">
            <HardDrive className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-bold text-[#102A43]">
              {tr('Folder / File Jaringan Lokal (LAN / SMB)', '局域网共享路径 (LAN / SMB)')}
            </div>
            <p className="text-xs text-slate-600 max-w-lg mx-auto">
              {tr(
                'Browser tidak dapat membuka path folder lokal (\\\\server\\...) secara langsung demi keamanan. Salin path di bawah, lalu tempel di Address Bar Windows File Explorer saat terhubung ke jaringan lokal perusahaan.',
                '出于安全原因，浏览器无法直接打开局域网共享路径 (\\\\server\\...)。请点击下方按钮复制路径，在连接公司内网时粘贴到 Windows 文件资源管理器地址栏打开。'
              )}
            </p>
          </div>
          <div className="max-w-xl mx-auto px-3.5 py-2.5 rounded-lg bg-white border border-slate-300 font-mono text-xs text-slate-800 break-all select-all">
            {rawUrl}
          </div>
          <button
            type="button"
            onClick={handleCopyUnc}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563A6] hover:bg-[#1e5189] text-white text-xs font-bold cursor-pointer"
          >
            {copiedUnc ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>
              {copiedUnc
                ? tr('Path Jaringan Disalin — Tempel di File Explorer', '路径已复制 — 请粘贴到文件资源管理器')
                : tr('Salin Path Jaringan', '复制局域网路径')}
            </span>
          </button>
        </div>
      );
    }

    if (ytEmbed) {
      return (
        <iframe
          src={ytEmbed}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className={`w-full ${heightClass} bg-black`}
        />
      );
    }

    if (gdriveEmbed) {
      return (
        <iframe
          src={gdriveEmbed}
          title={title}
          allow="autoplay"
          allowFullScreen
          className={`w-full ${heightClass} bg-slate-900`}
        />
      );
    }

    if (isImage) {
      return (
        <div className={`p-3 bg-slate-50 flex items-center justify-center overflow-auto ${expanded ? 'max-h-[78vh]' : 'max-h-[60vh]'}`}>
          <img src={url} alt={title} className="max-w-full object-contain rounded-lg shadow-xs" />
        </div>
      );
    }

    if (isPdf) {
      return (
        <iframe
          src={url}
          title={title}
          className={`w-full ${heightClass} bg-slate-50`}
        />
      );
    }

    if (isVideo) {
      return (
        <div className="bg-black flex items-center justify-center">
          <video
            src={url}
            controls
            playsInline
            className={`w-full ${expanded ? 'max-h-[78vh]' : 'max-h-[60vh]'}`}
          />
        </div>
      );
    }

    if (resolvingUrl || loading) {
      return (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-600 bg-white">
          <Loader2 className="w-6 h-6 animate-spin text-[#2563A6]" />
          <span>{tr('Memuat seluruh isi dokumen...', '正在解析并加载完整文档内容...')}</span>
        </div>
      );
    }

    if (parseError) {
      return (
        <div className="p-6 text-center space-y-3 bg-slate-50">
          <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
          <div className="text-xs font-medium text-slate-700 max-w-md mx-auto">{parseError}</div>
          {canDownload && onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563A6] text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{tr('Unduh Dokumen', '下载文档')}</span>
            </button>
          )}
        </div>
      );
    }

    // Word DOCX rendered full content
    if (isDocx && wordBlocks) {
      return (
        <div className={`overflow-y-auto bg-white p-5 sm:p-7 space-y-3 ${expanded ? 'max-h-[78vh]' : 'max-h-[62vh]'}`}>
          {wordBlocks.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              {tr('Dokumen Word tidak memiliki teks yang dapat ditampilkan.', 'Word 文档中没有可显示的文本内容。')}
            </p>
          ) : (
            wordBlocks.map((b, idx) => {
              if (b.kind === 'heading') {
                return (
                  <h4 key={idx} className="font-display font-bold text-base sm:text-lg text-[#102A43] pt-2">
                    {b.text}
                  </h4>
                );
              }
              if (b.kind === 'table' && b.rows) {
                return (
                  <div key={idx} className="overflow-x-auto my-2 border border-slate-300 rounded-lg">
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        {b.rows.map((r, rIdx) => (
                          <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-semibold' : ''}>
                            {r.map((cell, cIdx) => (
                              <td key={cIdx} className="border border-slate-200 px-2.5 py-1.5 text-slate-800 align-top">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              return (
                <p key={idx} className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {b.text}
                </p>
              );
            })
          )}
        </div>
      );
    }

    // Excel XLSX rendered full workbook with sheet tabs
    if (isXlsx && excelSheets) {
      const sheet = excelSheets[activeSheetIdx] || excelSheets[0];
      return (
        <div className="bg-white flex flex-col">
          {excelSheets.length > 1 && (
            <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5">
              {excelSheets.map((s, idx) => (
                <button
                  key={`${s.name}_${idx}`}
                  type="button"
                  onClick={() => setActiveSheetIdx(idx)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    idx === activeSheetIdx
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <div className={`overflow-auto ${expanded ? 'max-h-[72vh]' : 'max-h-[56vh]'}`}>
            {!sheet || sheet.rows.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                {tr('Sheet Excel ini kosong.', '此 Excel 工作表为空。')}
              </p>
            ) : (
              <table className="w-full border-collapse text-[11px]">
                <tbody>
                  {sheet.rows.map((r, rIdx) => (
                    <tr key={rIdx} className={rIdx === 0 ? 'bg-emerald-50 font-bold text-emerald-950 sticky top-0' : 'hover:bg-slate-50'}>
                      <td className="border border-slate-200 bg-slate-100 px-2 py-1 text-center font-mono text-[10px] text-slate-500 select-none w-9">
                        {rIdx + 1}
                      </td>
                      {r.map((val, cIdx) => (
                        <td key={cIdx} className="border border-slate-200 px-2.5 py-1 text-slate-800 whitespace-pre-wrap max-w-[260px]">
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {sheet?.truncated && (
              <div className="p-2 text-[11px] text-amber-800 bg-amber-50 border-t border-amber-200 text-center">
                {tr(
                  'Menampilkan 400 baris pertama. Unduh file untuk melihat seluruh baris.',
                  '仅显示前 400 行，请下载文件查看全部内容。'
                )}
              </div>
            )}
          </div>
        </div>
      );
    }

    // PowerPoint PPTX rendered full slide deck
    if (isPptx && slides) {
      const shownSlides = slideMode === 'single' ? [slides[activeSlideIdx]].filter(Boolean) : slides;
      return (
        <div className={`bg-slate-100 p-4 space-y-4 overflow-y-auto ${expanded ? 'max-h-[78vh]' : 'max-h-[62vh]'}`}>
          {slideMode === 'single' && slides.length > 1 && (
            <div className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                disabled={activeSlideIdx === 0}
                onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{tr('Sebelumnya', '上一页')}</span>
              </button>
              <span className="font-mono font-bold text-[#102A43]">
                Slide {activeSlideIdx + 1} / {slides.length}
              </span>
              <button
                type="button"
                disabled={activeSlideIdx >= slides.length - 1}
                onClick={() => setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 disabled:opacity-40 cursor-pointer"
              >
                <span>{tr('Berikutnya', '下一页')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {shownSlides.map((s) => (
            <div key={s.index} className="bg-white border border-slate-300 rounded-xl shadow-xs overflow-hidden">
              <div className="px-4 py-2 bg-[#102A43] text-white flex items-center justify-between gap-2">
                <span className="font-display font-bold text-sm truncate">{s.title}</span>
                <span className="text-[10.5px] font-mono bg-white/15 px-2 py-0.5 rounded shrink-0">
                  Slide {s.index} / {slides.length}
                </span>
              </div>
              <div className="p-4 sm:p-5 space-y-2.5">
                {s.paragraphs.length === 0 && s.tables.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">
                    {tr('(Slide berisi gambar/grafik — unduh PPTX untuk tampilan desain penuh)', '（此页包含图片/图形，请下载 PPTX 查看完整排版）')}
                  </p>
                ) : (
                  <>
                    {s.paragraphs.map((p, pIdx) => (
                      <div key={pIdx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800">
                        <span className="text-[#2563A6] font-bold mt-0.5">•</span>
                        <span className="leading-relaxed">{p}</span>
                      </div>
                    ))}
                    {s.tables.map((rows, tIdx) => (
                      <div key={tIdx} className="overflow-x-auto border border-slate-300 rounded-lg mt-2">
                        <table className="w-full border-collapse text-xs">
                          <tbody>
                            {rows.map((r, rIdx) => (
                              <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-semibold' : ''}>
                                {r.map((cell, cIdx) => (
                                  <td key={cIdx} className="border border-slate-200 px-2.5 py-1.5 text-slate-800">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      );
    }

    // Plain text / CSV / MD
    if (isText && plainText !== null) {
      return (
        <pre className={`p-4 bg-white overflow-auto text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed ${expanded ? 'max-h-[78vh]' : 'max-h-[60vh]'}`}>
          {plainText}
        </pre>
      );
    }

    // Remote Office file fallback (legacy .doc / .xls / .ppt)
    const isRemoteHttp = /^https?:\/\//i.test(url);
    if (isRemoteHttp && ['doc', 'xls', 'ppt'].includes(ext)) {
      const officeViewerUrl = `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
      return (
        <div className="flex flex-col">
          <iframe src={officeViewerUrl} title={title} className={`w-full ${heightClass} bg-white`} />
          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between gap-2">
            <span>{tr('Ditampilkan melalui Office Online Viewer.', '通过 Office 在线预览显示。')}</span>
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2563A6] hover:underline font-semibold">
              <ExternalLink className="w-3 h-3" />
              <span>{tr('Buka Berkas', '打开文件')}</span>
            </a>
          </div>
        </div>
      );
    }

    return (
      <div className="p-8 rounded-b-xl bg-slate-50 text-center space-y-2.5">
        <FileText className="w-10 h-10 text-[#2563A6] mx-auto" />
        <div className="text-sm font-semibold text-[#102A43]">{fileName || title}</div>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          {tr(
            `Format file (${ext.toUpperCase() || mimeType || 'dokumen'}) tersimpan di cloud. Klik Unduh untuk membuka dokumen lengkap.`,
            `文件格式（${ext.toUpperCase() || mimeType || '文档'}）已保存至云端，请点击“下载”打开完整文件。`
          )}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {isRemoteHttp && (
            <a
              href={rawUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102A43] hover:bg-[#1d3e5e] text-white text-xs font-semibold"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{tr('Buka Tautan Asli', '打开原始链接')}</span>
            </a>
          )}
          {canDownload && onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563A6] text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{tr('Unduh Dokumen', '下载文档')}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="border border-slate-300 rounded-xl overflow-hidden bg-white shadow-xs">
      {toolbar}
      {renderContent()}
    </div>
  );
}
