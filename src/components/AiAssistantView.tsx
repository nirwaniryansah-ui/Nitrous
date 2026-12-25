import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Database,
  FileText,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  buildAiQueryContext,
  type AiMatchedSourcesSummary,
} from '../lib/aiSearchContext';
import { getUserGmgpDocAccess, listGmgpDocuments } from '../lib/gmgpDocService';
import {
  resolveDefaultGmgpDocRole,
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

interface AiAssistantViewProps {
  inspections: InspectionRecord[];
  operationalConditions: OperationalCondition[];
  ncrs: NcrRecord[];
  capas: CapaRecord[];
  documents: QualityDocument[];
  orgMembers?: OrgMember[];
  stockpileTargets?: StockpileTarget[];
  scoreRecords?: ScoreRecord[];
  products?: ProductMaster[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  matchedSources?: AiMatchedSourcesSummary;
}

const QUICK_PROMPTS: Array<{ id: string; zh: string }> = [
  {
    id: 'Ringkas tren kualitas inspeksi dan distribusi OK/NG/HOLD per grup saat ini.',
    zh: '总结当前的检验质量趋势以及各班组 OK/NG/HOLD 的分布情况。',
  },
  {
    id: 'Cari pencapaian target stockpile dan alasan target belum tercapai.',
    zh: '查找堆场目标达成情况及未达标原因。',
  },
  {
    id: 'Apa faktor utama keterlambatan operasional inspeksi di lapangan?',
    zh: '导致现场检验运行延误的主要因素有哪些？',
  },
  {
    id: 'Tampilkan daftar pelanggaran, prestasi, dan status NCR/CAPA yang tercatat.',
    zh: '显示已记录的违规、表彰及 NCR/CAPA 状态列表。',
  },
  {
    id: 'Tampilkan daftar proyek dan penghargaan SCORE beserta nama dan ID pengaju.',
    zh: '显示已录入的 SCORE 改善项目和表彰奖项及提交人姓名与工牌号。',
  },
  {
    id: 'Berdasarkan dokumen SOP yang disetujui, apa ketentuan toleransi dan prosedur evaluasinya?',
    zh: '根据已批准的 SOP 文件，公差要求和评估流程是什么？',
  },
];

export function AiAssistantView({
  inspections,
  operationalConditions,
  ncrs,
  capas,
  documents,
  orgMembers = [],
  stockpileTargets = [],
  scoreRecords = [],
  products = [],
}: AiAssistantViewProps) {
  const { user, profile, getIdToken } = useAuth();
  const { tr, isZh, dateLocale } = useLanguage();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gmgpDocs, setGmgpDocs] = useState<GmgpDocument[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    if (!user || !profile) return;
    (async () => {
      try {
        const access = await getUserGmgpDocAccess(user.uid, profile.role);
        const role = access?.docRole || resolveDefaultGmgpDocRole(profile.role);
        const rows = await listGmgpDocuments(role, 200);
        if (active) setGmgpDocs(rows);
      } catch {
        // Non-blocking: other datasets remain fully searchable
      }
    })();
    return () => {
      active = false;
    };
  }, [user, profile]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const approvedDocumentsCount = useMemo(
    () => documents.filter((d) => d.approvalStatus === 'Approved').length,
    [documents]
  );

  const officialGmgpDocsCount = useMemo(
    () => gmgpDocs.filter((d) => d.status === 'Approved' || d.status === 'Published').length,
    [gmgpDocs]
  );

  const formatSourceChips = (src: AiMatchedSourcesSummary): string[] => {
    const chips: string[] = [];
    if (src.inspections > 0) chips.push(`${src.inspections} ${tr('Inspeksi', '条检验')}`);
    if (src.stockpileTargets > 0)
      chips.push(`${src.stockpileTargets} ${tr('Target Stockpile', '条堆场目标')}`);
    if (src.operationalConditions > 0)
      chips.push(`${src.operationalConditions} ${tr('Operasional', '条运行')}`);
    if (src.ncrs > 0) chips.push(`${src.ncrs} ${tr('NCR/Sanksi', '条NCR')}`);
    if (src.capas > 0) chips.push(`${src.capas} ${tr('CAPA/Evaluasi', '条CAPA')}`);
    if (src.orgMembers > 0) chips.push(`${src.orgMembers} ${tr('Karyawan', '名员工')}`);
    if (src.scoreRecords > 0) chips.push(`${src.scoreRecords} SCORE`);
    if (src.products > 0) chips.push(`${src.products} ${tr('Produk', '项产品')}`);
    if (src.documents > 0) chips.push(`${src.documents} ${tr('Dokumen SOP', '份SOP文件')}`);
    if (src.gmgpDocs > 0) chips.push(`${src.gmgpDocs} ${tr('Dokumen GM-GP', '份部门文件')}`);
    return chips;
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString(dateLocale, {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    const priorHistory = messages.slice(-6);
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const searchContext = buildAiQueryContext(
        trimmed,
        priorHistory.map((m) => m.text),
        {
          inspections,
          operationalConditions,
          ncrs,
          capas,
          documents,
          gmgpDocs,
          orgMembers,
          stockpileTargets,
          scoreRecords,
          products,
        }
      );

      const rawToken = await getIdToken();
      const token = typeof rawToken === 'string' ? rawToken.trim() : '';
      if (!token) {
        throw new Error(
          tr('Sesi login tidak valid. Silakan masuk ulang.', '登录会话无效，请重新登录。')
        );
      }

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: trimmed,
          history: priorHistory.map((h) => ({ role: h.role, text: h.text })),
          documents: searchContext.documents,
          operationalSummary: searchContext.operationalSummary,
          userRole: profile?.role,
        }),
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
        throw new Error(
          json?.error ||
            tr(
              `Server AI mengembalikan respons tidak valid (HTTP ${res.status}). Silakan coba lagi.`,
              `AI 服务器返回了无效响应（HTTP ${res.status}），请重试。`
            )
        );
      }
      if (!json || typeof json.reply !== 'string') {
        throw new Error(
          tr(
            'Format respons dari server AI tidak sesuai. Silakan coba kirim ulang.',
            'AI 服务器响应格式异常，请重试。'
          )
        );
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: json.reply,
          timestamp: new Date().toLocaleTimeString(dateLocale, {
            hour: '2-digit',
            minute: '2-digit',
          }),
          matchedSources: searchContext.matchedSources,
        },
      ]);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('Gagal terhubung ke server AI.', '无法连接到 AI 服务器。'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      {/* Header & Indexed Data Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#102A43] text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-[#102A43]">
                {tr('QM-GP AI ASSISTANT', 'QM-GP AI 智能助手')}
              </h2>
              <p className="text-xs text-slate-500">
                {tr(
                  'Asisten Pencarian Data Aktual, Analitik Mutu & Dokumen Terkendali',
                  '实时数据检索、质量分析与受控文件助手'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[#2563A6] font-medium">
              <FileText className="w-4 h-4 shrink-0" />
              <span>
                {approvedDocumentsCount + officialGmgpDocsCount}{' '}
                {tr('Dokumen Resmi Terindeks', '份官方文件已索引')}
              </span>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{tr('Reset', '清空对话')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Indexed Database Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
          <span className="inline-flex items-center gap-1 font-semibold text-[#102A43]">
            <Database className="w-3.5 h-3.5 text-[#2563A6]" />
            {tr('Data Terindeks:', '已索引数据：')}
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{inspections.length}</strong>{' '}
            {tr('Inspeksi', '检验')}
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{stockpileTargets.length}</strong>{' '}
            {tr('Target Stockpile', '堆场目标')}
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{operationalConditions.length}</strong>{' '}
            {tr('Operasional', '运行记录')}
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{ncrs.length}</strong> NCR/Sanksi
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{capas.length}</strong> CAPA
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{orgMembers.length}</strong>{' '}
            {tr('Karyawan', '员工')}
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{scoreRecords.length}</strong> SCORE
          </span>
          <span>
            <strong className="font-mono text-[#102A43]">{products.length}</strong>{' '}
            {tr('Produk', '产品')}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p>
            {tr(
              'AI mencari langsung dari seluruh data yang telah diajukan (inspeksi, stockpile, operasional, NCR/CAPA, karyawan, SCORE, produk & SOP), membedakan Data Faktual Tercatat dan Rekomendasi Analisis AI, serta tidak berwenang menyetujui produk (OK/NG).',
              'AI 会直接从所有已提交数据（检验、堆场、运行、NCR/CAPA、员工、SCORE、产品及 SOP）中检索匹配记录，区分“已记录的事实数据”与“AI 分析建议”，且无权批准产品（OK/NG）。'
            )}
          </p>
        </div>
      </div>

      {/* Chat Viewport */}
      <div className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[460px] max-h-[65vh]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-8 text-center max-w-2xl mx-auto space-y-5">
              <Sparkles className="w-8 h-8 text-[#2563A6] mx-auto" />
              <div>
                <h3 className="font-display font-bold text-base text-[#102A43]">
                  {tr(
                    'Ajukan Pertanyaan Sesuai Data QM-GP yang Diajukan',
                    '针对已提交的 QM-GP 数据提问或检索'
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {tr(
                    'Cari berdasarkan nama/ID karyawan, nomor inspeksi/lot/NCR, tanggal, grup (A/B/C), target stockpile, proyek SCORE, atau isi dokumen SOP.',
                    '可按员工姓名/工牌号、检验/炉号/NCR编号、日期、班组(A/B/C)、堆场目标、SCORE 项目或 SOP 内容检索。'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((q) => {
                  const text = isZh ? q.zh : q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => sendMessage(text)}
                      className="text-left px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-[#2563A6]/40 text-xs text-[#102A43] transition-colors cursor-pointer"
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => {
              const sourceChips = m.matchedSources ? formatSourceChips(m.matchedSources) : [];
              return (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#102A43] text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    <div>{m.text}</div>

                    {m.role === 'assistant' && m.matchedSources && (
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="font-semibold text-slate-500">
                          {sourceChips.length > 0
                            ? tr('Sumber Data Cocok:', '匹配数据来源：')
                            : tr('Sumber Data:', '数据来源：')}
                        </span>
                        {sourceChips.length > 0 ? (
                          sourceChips.map((chip) => (
                            <span
                              key={chip}
                              className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[#102A43] font-medium"
                            >
                              {chip}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-500">
                            {tr(
                              'Ringkasan agregat seluruh database QM-GP',
                              'QM-GP 全库汇总统计数据'
                            )}
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className={`text-[10px] mt-1.5 ${
                        m.role === 'user' ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {m.timestamp}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500">
                {tr(
                  'Mencari data relevan & menganalisis seluruh catatan QM-GP...',
                  '正在检索相关记录并分析 QM-GP 全部数据...'
                )}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {errorMsg && (
          <div className="mx-5 mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-slate-200 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={tr(
              'Cari nama/ID, inspeksi, lot, stockpile, delay, NCR/CAPA, SCORE, atau isi SOP...',
              '检索姓名/工牌号、检验、批号、堆场、延误、NCR/CAPA、SCORE 或 SOP...'
            )}
            className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[44px]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-sm font-semibold disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{tr('Kirim', '发送')}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
