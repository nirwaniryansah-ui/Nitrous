import { GoogleGenAI } from '@google/genai';
import { requireFirebaseAuth } from './_auth.js';

const MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'];

const SYSTEM_GUARDRAILS = `Anda adalah QM-GP AI ASSISTANT resmi untuk PT. TTRI – Quality Management Department (Divisi QM-GP).
Ikuti bahasa pertanyaan pengguna (Bahasa Indonesia atau Mandarin/中文).
Jangan mengarang angka, nama, ID karyawan, atau nomor dokumen di luar data konteks.
Pisahkan jawaban menjadi "Data Faktual Tercatat" dan "Rekomendasi Analisis AI" bila relevan.
Tegaskan keputusan akhir OK/NG/HOLD wajib disahkan personel berwenang PT. TTRI.`;

function buildDocContext(docs) {
  if (!Array.isArray(docs) || docs.length === 0) return 'Tidak ada dokumen dalam konteks.';
  return docs
    .slice(0, 15)
    .map((d, i) => {
      return `[DOKUMEN ${i + 1}] Nomor: ${String(d?.documentNumber || '-').slice(0, 60)} | Revisi: ${String(d?.revisionNumber || 'Rev.0').slice(0, 20)} | Status: ${String(d?.approvalStatus || '-').slice(0, 30)} | Judul: ${String(d?.title || '-').slice(0, 200)}\nRingkasan: ${String(d?.contentSummary || '-').slice(0, 800)}`;
    })
    .join('\n\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Gunakan metode POST.' });
  }

  const user = await requireFirebaseAuth(req, res);
  if (!user) return;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'Layanan Gemini AI belum dikonfigurasi pada variabel lingkungan server (GEMINI_API_KEY).',
    });
  }

  const body = req.body || {};
  const userText = String(body.message || body.prompt || '').trim();
  if (!userText) {
    return res.status(400).json({ error: 'Pertanyaan atau instruksi tidak boleh kosong.' });
  }
  const targetLang = body.lang === 'zh' ? 'zh' : 'id';
  const langDirective =
    targetLang === 'zh'
      ? 'WAJIB: Antarmuka pengguna berbahasa Mandarin (中文). Tulis SELURUH jawaban (termasuk judul bagian "### 已记录的事实数据" dan "### AI 分析建议", poin, serta alasan dari catatan Indonesia termasuk HURUF BESAR SEMUA) dalam Bahasa Mandarin Sederhana (简体中文). Pertahankan angka, tanggal, kode dokumen/inspeksi/NCR/CAPA, ID karyawan, dan nama orang.'
      : 'WAJIB: Antarmuka pengguna berbahasa Indonesia. Tulis SELURUH jawaban (termasuk judul bagian "### Data Faktual Tercatat" dan "### Rekomendasi Analisis AI") dalam Bahasa Indonesia formal/teknis yang rapi.';

  const ragDocs = buildDocContext(body.documents);
  const summaryObj = body.operationalSummary ?? body.context ?? body.data ?? {};
  const summaryStr =
    typeof summaryObj === 'string'
      ? summaryObj.slice(0, 30000)
      : JSON.stringify(summaryObj).slice(0, 30000);
  const historyText = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .map((h) => `${h?.role === 'assistant' ? 'Asisten' : 'Pengguna'}: ${String(h?.text || '').slice(0, 1000)}`)
        .join('\n')
    : '';

  const promptInput = `Peran Pengguna: ${String(body.userRole || 'Staff QM-GP').slice(0, 60)}
Bahasa Output Wajib: ${targetLang === 'zh' ? 'Bahasa Mandarin Sederhana (简体中文)' : 'Bahasa Indonesia'}
${langDirective}

=== DOKUMEN TERINDEKS ===
${ragDocs}

=== DATA AKTUAL & STATISTIK QM-GP ===
${summaryStr}

${historyText ? `=== RIWAYAT ===\n${historyText}\n` : ''}
=== PERTANYAAN PENGGUNA ===
${userText.slice(0, 4000)}`;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  let lastError = null;
  for (const model of MODEL_CHAIN) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: promptInput,
        system_instruction: `${SYSTEM_GUARDRAILS}\n${langDirective}`,
        ...(model !== 'gemini-3.5-flash-lite'
          ? { generation_config: { thinking_level: 'low' } }
          : {}),
        store: false,
      });
      const reply = interaction.output_text?.trim();
      if (reply) {
        return res.status(200).json({
          reply,
          disclaimer:
            'Analisis AI bersifat pendukung keputusan. Pengesahan OK/NG/HOLD dan persetujuan dokumen tetap berada pada otoritas personel QM-GP PT. TTRI.',
        });
      }
      lastError = new Error('Model AI tidak mengembalikan teks respons.');
    } catch (err) {
      lastError = err;
    }
  }

  return res.status(502).json({
    error: lastError?.message || 'Layanan AI sedang sibuk sementara. Silakan coba lagi.',
  });
}
