import { GoogleGenAI } from '@google/genai';
import { requireFirebaseAuth } from './_auth.js';

const MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'];
const ALLOWED_TASKS = ['five_why', 'delay_analysis', 'ncr_draft', 'capa_draft', 'quality_report'];

const SYSTEM_GUARDRAILS = `Anda adalah QM-GP AI ASSISTANT resmi untuk PT. TTRI – Quality Management Department (Divisi QM-GP).
Ikuti bahasa konteks/permintaan pengguna (Bahasa Indonesia atau Mandarin/中文).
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

  const { taskType, payload, documents, userRole, lang } = req.body || {};
  if (!ALLOWED_TASKS.includes(taskType)) {
    return res.status(400).json({ error: 'Jenis tugas analisis AI tidak valid.' });
  }
  const targetLang = lang === 'zh' ? 'zh' : 'id';
  const langDirective =
    targetLang === 'zh'
      ? 'WAJIB: Tulis SELURUH hasil analisis dalam Bahasa Mandarin Sederhana (简体中文). Terjemahkan semua catatan/alasan Bahasa Indonesia (termasuk huruf besar semua/ALL-CAPS) dari data aktual ke Bahasa Mandarin dengan tetap mempertahankan angka, tanggal, kode dokumen/inspeksi/NCR/CAPA, ID karyawan, dan nama orang.'
      : 'WAJIB: Tulis SELURUH hasil analisis dalam Bahasa Indonesia yang rapi dan profesional. Rapikan typo dari catatan manual jika ada.';

  let taskDirective = '';
  if (taskType === 'five_why') {
    taskDirective =
      targetLang === 'zh'
        ? '请针对以下违规/NCR记录编制结构化的 5 Why 与鱼骨图（人、机、料、法、测、环）分析草案，并说明需要现场核实的假设。'
        : 'Susun draf analisis 5 Why dan Fishbone (Man, Machine, Material, Method, Measurement, Environment) untuk temuan NCR berikut. Berikan dalam format terstruktur berbahasa Indonesia dan jelaskan asumsi yang perlu diverifikasi di lapangan.';
  } else if (taskType === 'delay_analysis') {
    taskDirective =
      targetLang === 'zh'
        ? '请基于以下实际记录分析现场检验延误因素（天气、发货区拥堵、检验场地可用性），识别影响检验效率的根本瓶颈（与产品质量状态区分开）并给出改进建议。'
        : 'Analisis faktor keterlambatan operasional inspeksi (cuaca, kepadatan area pengiriman, ketersediaan area inspeksi) dari data aktual berikut. Identifikasi akar hambatan produktivitas inspeksi (terpisah dari status mutu produk) dan rekomendasikan mitigasi operasional.';
  } else if (taskType === 'ncr_draft') {
    taskDirective =
      targetLang === 'zh'
        ? '请基于以下检验数据编制违规/不合格报告（NCR）草案，包括事实描述、建议严重等级以及需主管/经理批准的核验计划。'
        : 'Susun draf Laporan Ketidaksesuaian (NCR) berdasarkan data inspeksi berikut. Jelaskan deskripsi ketidaksesuaian faktual, klasifikasi tingkat keparahan yang disarankan, dan rencana verifikasi yang perlu disetujui Supervisor/Manager.';
  } else if (taskType === 'capa_draft') {
    taskDirective =
      targetLang === 'zh'
        ? '请基于以下 NCR 数据编制纠正与预防措施（CAPA）建议草案，并列出有效性验证指标。'
        : 'Susun draf rekomendasi Tindakan Korektif dan Pencegahan (CAPA) berdasarkan data NCR berikut, lengkap dengan indikator verifikasi efektivitas.';
  } else {
    taskDirective =
      targetLang === 'zh'
        ? '请基于以下 QM-GP 实际数据撰写管理层质量执行摘要：重点说明宽幅钢/型钢/圆钢检验趋势、OK/NG/HOLD 分布、未结案 NCR、进行中 CAPA 及现场运行障碍。'
        : 'Susun ringkasan laporan eksekutif mutu (harian/mingguan/bulanan) dari data aktual QM-GP berikut: soroti tren inspeksi Baja Lebar/Balok/Bulat, distribusi OK/NG/HOLD, NCR terbuka, CAPA berjalan, dan hambatan operasional.';
  }

  const ragDocs = buildDocContext(documents);
  const dataStr =
    typeof payload === 'string'
      ? payload.slice(0, 30000)
      : JSON.stringify(payload ?? {}).slice(0, 30000);

  const promptInput = `Peran Pemohon: ${String(userRole || 'Staff QM-GP').slice(0, 60)}
Bahasa Output Wajib: ${targetLang === 'zh' ? 'Bahasa Mandarin Sederhana (简体中文)' : 'Bahasa Indonesia'}
Tugas: ${taskDirective}

=== DOKUMEN REFERENSI APPROVED ===
${ragDocs}

=== DATA AKTUAL YANG DIANALISIS ===
${dataStr}`;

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
      const analysis = interaction.output_text?.trim();
      if (analysis) {
        return res.status(200).json({ analysis, taskType });
      }
      lastError = new Error('Model AI tidak mengembalikan teks analisis.');
    } catch (err) {
      lastError = err;
    }
  }

  return res.status(502).json({
    error: lastError?.message || 'Gagal menjalankan analisis AI.',
  });
}
