import { GoogleGenAI } from '@google/genai';
import { requireFirebaseAuth } from './_auth.js';

const MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-helium'];
const warmCache = new Map();
const MAX_WARM_CACHE = 800;

const stripJsonFences = (raw) =>
  raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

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

  const { targetLang, texts } = req.body || {};
  if (targetLang !== 'id' && targetLang !== 'zh') {
    return res.status(400).json({ error: 'Bahasa tujuan tidak valid (harus id atau zh).' });
  }
  if (!Array.isArray(texts) || texts.length === 0) {
    return res.status(400).json({ error: 'Daftar teks terjemahan tidak boleh kosong.' });
  }

  const cleanTexts = texts.slice(0, 12).map((t) => String(t ?? '').trim().slice(0, 4000));
  const results = cleanTexts.map((t) => (t ? warmCache.get(`${targetLang}::${t}`) ?? null : ''));
  const uncachedIndices = [];
  const uncachedTexts = [];
  results.forEach((v, i) => {
    if (v === null) {
      uncachedIndices.push(i);
      uncachedTexts.push(cleanTexts[i]);
    }
  });
  if (uncachedTexts.length === 0) {
    return res.status(200).json({ results: results.map((r, i) => r ?? cleanTexts[i]) });
  }

  const systemInstruction =
    targetLang === 'zh'
      ? `Anda adalah penerjemah teknis & editor mutu industri baja PT. TTRI (Divisi QM-GP). Deteksi teks Bahasa Indonesia/campuran termasuk yang ditulis HURUF BESAR SEMUA (ALL-CAPS), perbaiki typo ("tidak ad"->"tidak ada", "brifing"->"briefing", "grub"->"grup", "insoeksi"->"inspeksi", "di haruskan"->"diharuskan"), lalu terjemahkan SELURUH kalimat (termasuk hasil analisis AI panjang atau campuran ID/ZH) ke Bahasa Mandarin Sederhana (简体中文). Istilah baku: "batang"->"支", "lembar"->"张", "ton"->"吨", "grup"->"班组", "inspeksi"->"检验", "pelanggaran"->"违规", "prestasi"->"表彰", "tindak lanjut"->"跟进整改", "penerimaan"->"入库检验", "lokasi minim"->"场地不足", "crane rusak"->"吊车故障". Pertahankan angka, tanggal, nomor dokumen/inspeksi/NCR/CAPA, ID karyawan, dan nama orang.`
      : `Anda adalah editor & penerjemah teknis mutu industri baja PT. TTRI (Divisi QM-GP). Perbaiki typo dan rapikan ejaan setiap elemen input termasuk huruf besar semua (contoh: "insoeksi"->"inspeksi", "grub"->"grup", "mencapaui"->"mencapai", "urain"->"uraian", "tidak ad"->"tidak ada", "brifing"->"briefing"). Jika teks mengandung Mandarin, terjemahkan ke Bahasa Indonesia formal/teknis. Pertahankan angka, tanggal, nomor dokumen/inspeksi/NCR/CAPA, ID karyawan, dan nama orang.`;

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const totalChars = uncachedTexts.reduce((acc, s) => acc + s.length, 0);
  const perAttemptMs = totalChars > 1200 ? 22_000 : 16_000;
  const deadlineMs = Date.now() + 36_000;

  let lastError = null;
  for (const model of MODEL_CHAIN) {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs < 4_000) break;
    let timerId;
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model,
          input: JSON.stringify(uncachedTexts),
          system_instruction: systemInstruction,
          ...(model !== 'gemini-3.5-flash-lite'
            ? { generation_config: { thinking_level: 'minimal' } }
            : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          store: false,
        }),
        new Promise((_, reject) => {
          timerId = setTimeout(
            () => reject(Object.assign(new Error('Waktu tunggu terjemahan AI habis.'), { status: 504 })),
            Math.min(perAttemptMs, remainingMs)
          );
        }),
      ]).finally(() => {
        if (timerId !== undefined) clearTimeout(timerId);
      });

      const raw = stripJsonFences(interaction.output_text?.trim() || '[]');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === uncachedTexts.length) {
        uncachedIndices.forEach((origIdx, batchIdx) => {
          const val = typeof parsed[batchIdx] === 'string' && parsed[batchIdx].trim()
            ? parsed[batchIdx].trim()
            : uncachedTexts[batchIdx];
          results[origIdx] = val;
          if (cleanTexts[origIdx] && val) {
            if (warmCache.size >= MAX_WARM_CACHE) {
              const firstKey = warmCache.keys().next().value;
              if (firstKey) warmCache.delete(firstKey);
            }
            warmCache.set(`${targetLang}::${cleanTexts[origIdx]}`, val);
          }
        });
        return res.status(200).json({ results: results.map((r, i) => r ?? cleanTexts[i]) });
      }
      lastError = new Error('Format hasil terjemahan AI tidak sesuai.');
    } catch (err) {
      lastError = err;
    }
  }

  return res.status(lastError?.status === 504 ? 504 : 502).json({
    error: lastError?.message || 'Gagal menerjemahkan teks otomatis.',
  });
}
