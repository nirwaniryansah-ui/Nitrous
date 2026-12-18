import React, { useMemo, useState } from 'react';
import { Bot, Send, FileText, ShieldAlert, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getInspectionGroupPicLabel,
  type CapaRecord,
  type InspectionRecord,
  type NcrRecord,
  type OperationalCondition,
  type QualityDocument,
} from '../types/qmgp';

interface AiAssistantViewProps {
  inspections: InspectionRecord[];
  operationalConditions: OperationalCondition[];
  ncrs: NcrRecord[];
  capas: CapaRecord[];
  documents: QualityDocument[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

const QUICK_PROMPTS = [
  'Ringkas tren kualitas inspeksi dan distribusi OK/NG/HOLD saat ini.',
  'Apa faktor utama keterlambatan operasional inspeksi di lapangan?',
  'Berdasarkan dokumen SOP yang disetujui, apa ketentuan toleransi dan prosedur evaluasinya?',
  'Identifikasi masalah mutu berulang dari NCR dan CAPA yang tercatat.',
  'Susun draf laporan mutu mingguan divisi QM-GP PT. TTRI.',
];

export function AiAssistantView({
  inspections,
  operationalConditions,
  ncrs,
  capas,
  documents,
}: AiAssistantViewProps) {
  const { profile, getIdToken } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const approvedDocuments = useMemo(
    () => documents.filter((d) => d.approvalStatus === 'Approved'),
    [documents]
  );

  const operationalSummary = useMemo(() => {
    const okCount = inspections.filter((i) => i.evaluationStatus === 'OK').length;
    const ngCount = inspections.filter((i) => i.evaluationStatus === 'NG').length;
    const holdCount = inspections.filter((i) => i.evaluationStatus === 'HOLD').length;
    const pendingCount = inspections.filter((i) => i.evaluationStatus === 'PENDING').length;

    return {
      totalInspections: inspections.length,
      byStatus: { OK: okCount, NG: ngCount, HOLD: holdCount, PENDING: pendingCount },
      byCategory: {
        'BAJA LEBAR': inspections.filter((i) => i.category === 'BAJA LEBAR').length,
        'BAJA BALOK': inspections.filter((i) => i.category === 'BAJA BALOK').length,
        'BAJA BULAT': inspections.filter((i) => i.category === 'BAJA BULAT').length,
      },
      recentInspections: inspections.slice(0, 15).map((i) => ({
        inspectionNumber: i.inspectionNumber,
        date: i.inspectionDate,
        category: i.category,
        productName: i.productName,
        lotNumber: i.lotNumber,
        evaluationStatus: i.evaluationStatus,
        penanggungJawabGrup: getInspectionGroupPicLabel(i),
      })),
      operationalDelays: operationalConditions.slice(0, 15).map((o) => ({
        conditionNumber: o.conditionNumber,
        weather: o.weather,
        deliveryCongestion: o.deliveryCongestion,
        inspectionAreaAvailability: o.inspectionAreaAvailability,
        operationalImpact: o.operationalImpact,
        delayMinutes: o.delayMinutes,
      })),
      openNcrs: ncrs.slice(0, 15).map((n) => ({
        ncrNumber: n.ncrNumber,
        productName: n.productName,
        severity: n.severity,
        status: n.status,
        description: n.description,
      })),
      capas: capas.slice(0, 15).map((c) => ({
        capaNumber: c.capaNumber,
        ncrNumber: c.ncrNumber,
        status: c.status,
        correctiveAction: c.correctiveAction,
      })),
    };
  }, [inspections, operationalConditions, ncrs, capas]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-6),
          documents: approvedDocuments.map((d) => ({
            documentNumber: d.documentNumber,
            revisionNumber: d.revisionNumber,
            title: d.title,
            category: d.category,
            contentSummary: d.contentSummary,
            fullTextContent: d.fullTextContent,
          })),
          operationalSummary,
          userRole: profile?.role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Gagal memproses respons AI.');
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: json.reply,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal terhubung ke server AI.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      {/* Header & RAG Guardrail Notice */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#102A43] text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-[#102A43]">
                QM-GP AI ASSISTANT
              </h2>
              <p className="text-xs text-slate-500">
                Asisten Analitik Mutu & Pencarian Dokumen Terkendali (Server-Side Gemini API)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#2563A6] font-medium">
            <FileText className="w-4 h-4" />
            <span>{approvedDocuments.length} Dokumen Approved Terindeks</span>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p>
            AI membedakan <strong>Data Faktual Tercatat</strong> dan <strong>Rekomendasi Analisis AI</strong>, menyertakan referensi dokumen resmi, serta <strong>tidak berwenang</strong> menyetujui produk (OK/NG) atau mengubah standar spesifikasi.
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
                  Ajukan Pertanyaan Mutu, Operasional, atau SOP
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Pilih contoh perintah cepat di bawah ini atau ketik pertanyaan Anda secara langsung.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-[#2563A6]/40 text-xs text-[#102A43] transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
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
                  <div
                    className={`text-[10px] mt-1.5 ${
                      m.role === 'user' ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {m.timestamp}
                  </div>
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500">
                Menganalisis data QM-GP & dokumen referensi...
              </div>
            </div>
          )}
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
            placeholder="Tanyakan analisis inspeksi, delay operasional, NCR/CAPA, atau isi SOP..."
            className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2563A6] min-h-[44px]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563A6] hover:bg-[#1e5088] text-white text-sm font-semibold disabled:opacity-50 min-h-[44px] cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
}
