import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
if (!fs.existsSync(firebaseConfigPath)) {
  throw new Error(`Konfigurasi Firebase tidak ditemukan di: ${firebaseConfigPath}`);
}
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));

// Initialize Firebase Admin ONLY for token verification (requires no IAM role)
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

const INTERNAL_EMPLOYEE_EMAIL_RE = /^emp_[a-z0-9_-]{2,40}@qmgp\.ttri\.internal$/;

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi diperlukan. Token tidak ditemukan.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = String(decoded.email || '').toLowerCase();
    const isInternalEmployee =
      decoded.firebase?.sign_in_provider === 'password' &&
      INTERNAL_EMPLOYEE_EMAIL_RE.test(email);

    if (!decoded.email_verified && !isInternalEmployee) {
      res.status(403).json({ error: 'Email akun belum terverifikasi.' });
      return;
    }
    req.user = decoded;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Sesi login tidak valid atau kedaluwarsa.' });
  }
}

const passcodeRateBuckets = new Map<string, number[]>();
function passcodeRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const fresh = (passcodeRateBuckets.get(key) || []).filter((ts) => ts > now - 60_000);
  if (fresh.length >= 15) {
    res.status(429).json({
      error: 'Terlalu banyak percobaan aktivasi. Silakan tunggu 1 menit lalu coba lagi.',
    });
    return;
  }
  fresh.push(now);
  passcodeRateBuckets.set(key, fresh);
  next();
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

const AI_RATE_WINDOW_MS = 60_000;
const AI_RATE_MAX_REQUESTS = 30;
const aiRateBuckets = new Map<string, number[]>();

function aiRateLimiter(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const key = req.user?.uid || req.ip || 'anonymous';
  const now = Date.now();
  const windowStart = now - AI_RATE_WINDOW_MS;
  const timestamps = (aiRateBuckets.get(key) || []).filter((ts) => ts > windowStart);

  if (timestamps.length >= AI_RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan AI dalam 1 menit. Silakan tunggu beberapa saat sebelum mencoba lagi.',
    });
    return;
  }

  timestamps.push(now);
  aiRateBuckets.set(key, timestamps);

  if (aiRateBuckets.size > 500) {
    for (const [bucketKey, list] of aiRateBuckets.entries()) {
      const fresh = list.filter((ts) => ts > windowStart);
      if (fresh.length === 0) aiRateBuckets.delete(bucketKey);
      else aiRateBuckets.set(bucketKey, fresh);
    }
  }
  next();
}

const SYSTEM_GUARDRAILS = `Anda adalah QM-GP AI ASSISTANT resmi untuk PT. TTRI – Quality Management Department (Divisi QM-GP).
Bahasa wajib: ikuti bahasa pertanyaan pengguna (Bahasa Indonesia formal/teknis sebagai default, atau Mandarin/中文 jika pengguna bertanya dalam Bahasa Mandarin).

CAKUPAN PENCARIAN DATA AKTUAL:
Anda menerima data hasil pencarian terindeks dari seluruh modul aplikasi QM-GP:
- Inspeksi Harian & Detail Mutu (nomor inspeksi, tanggal, grup A/B/C, shift, PJ/WPJ, lot/heat, penerimaan, baja export, cacat parah/sedang/menengah, alasan target tidak tercapai, evaluasi OK/NG/HOLD/PENDING)
- Kondisi Operasional & Delay (cuaca, kepadatan pengiriman, ketersediaan area, menit delay)
- Target Stockpile Harian & Per Shift (incoming stockpile, target persen & batangan per shift/grup)
- NCR, Prestasi & Pelanggaran / Sanksi Indisipliner (nama/ID karyawan, kategori pelanggaran, severity, status, catatan verifikasi)
- CAPA & Evaluasi (analisis 5-Why, tindakan korektif/preventif, PIC, deadline, efektivitas)
- Data Karyawan & Struktur Organisasi (nama lengkap, nomor ID card, grup, jabatan, level skill)
- Program SCORE (7 Jenis Perbaikan & 3 Penghargaan beserta nama & ID pengaju/penerima)
- Master Produk & Spesifikasi / Toleransi
- Dokumen Mutu Terkendali & Pusat Dokumen GM-GP

ATURAN MUTLAK YANG HARUS DITAATI:
1. DILARANG KERAS menyetujui produk, mengubah status inspeksi menjadi OK/NG/HOLD secara sepihak, atau menggantikan wewenang personel berwenang. Tegaskan bahwa keputusan akhir OK/NG/HOLD wajib disahkan oleh personel berwenang sesuai Matriks Otoritas PT. TTRI.
2. DILARANG KERAS mengarang angka, nama, ID karyawan, nomor dokumen, spesifikasi teknis, nilai toleransi, atau data yang tidak ada dalam konteks data yang diberikan.
3. Jawab pertanyaan langsung berdasarkan catatan yang cocok di bagian \`dataCocok\` dan total akurat di \`statistikKeseluruhanAktual\`. Jika pengguna mencari nomor/nama/ID/tanggal/lot tertentu yang tidak ditemukan (jumlah cocok 0 dan tidak ada di daftar), nyatakan secara jujur dan jelas bahwa data tersebut belum ditemukan pada catatan aplikasi yang diajukan.
4. Saat menjawab pertanyaan terkait SOP, Work Instruction, Standar Mutu, atau Dokumen Terkendali, WAJIB menyertakan referensi sumber dokumen secara eksplisit (format: [Nomor Dokumen | Revisi | Judul Dokumen | Status]). Jangan memperlakukan dokumen berstatus Draft/Pending Review/Rejected sebagai SOP resmi yang berlaku.
5. WAJIB memisahkan secara tegas bagian respons menjadi dua label bila relevan:
   - **Data Faktual Tercatat** (hasil pencarian akurat dari catatan inspeksi, stockpile, NCR/CAPA, operasional, karyawan, SCORE, produk, dan dokumen resmi)
   - **Rekomendasi Analisis AI** (saran analitis untuk ditinjau oleh personel QM-GP, bukan keputusan final).`;

function buildDocumentRagContext(docs: unknown[]): string {
  if (!Array.isArray(docs) || docs.length === 0) {
    return 'Tidak ada dokumen mutu atau dokumen GM-GP yang tersedia dalam konteks saat ini.';
  }
  return docs
    .slice(0, 15)
    .map((d: any, idx: number) => {
      const sourceLabel =
        d?.source === 'GMGP_DOC_CENTER' ? 'Pusat Dokumen GM-GP' : 'Dokumen Mutu Terkendali';
      const num = String(d?.documentNumber || `DOC-${idx + 1}`).slice(0, 60);
      const rev = String(d?.revisionNumber || 'Rev.0').slice(0, 20);
      const status = String(d?.approvalStatus || 'Unknown').slice(0, 30);
      const title = String(d?.title || 'Tanpa Judul').slice(0, 200);
      const cat = String(d?.category || '').slice(0, 80);
      const effDate = d?.effectiveDate ? ` | Tanggal: ${String(d.effectiveDate).slice(0, 20)}` : '';
      const pic = d?.responsiblePerson ? ` | PJ: ${String(d.responsiblePerson).slice(0, 80)}` : '';
      const summary = String(d?.contentSummary || '').slice(0, 1000);
      const bodyLimit = idx < 3 ? 6000 : 2500;
      const body = String(d?.fullTextContent || '').slice(0, bodyLimit);
      return `[DOKUMEN ${idx + 1} · ${sourceLabel}]
Nomor: ${num} | Revisi: ${rev} | Status: ${status} | Kategori: ${cat}${effDate}${pic}
Judul: ${title}
Ringkasan: ${summary || '(Tidak ada ringkasan)'}
Isi Dokumen: ${body || '(Tidak ada teks lengkap)'}`;
    })
    .join('\n\n---\n\n');
}

function sanitizeContextSummary(data: unknown, maxChars = 48000): string {
  if (!data || typeof data !== 'object') return '{}';
  try {
    const full = JSON.stringify(data);
    if (full.length <= maxChars) return full;

    // Gracefully shrink matched record arrays from tail instead of slicing invalid JSON mid-object
    const clone = JSON.parse(full) as Record<string, any>;
    const buckets = clone?.dataCocok;
    if (buckets && typeof buckets === 'object') {
      const keys = Object.keys(buckets).filter((k) => Array.isArray(buckets[k]));
      while (JSON.stringify(clone).length > maxChars) {
        let longestKey = '';
        let longestLen = 1;
        for (const k of keys) {
          if (buckets[k].length > longestLen) {
            longestLen = buckets[k].length;
            longestKey = k;
          }
        }
        if (!longestKey) break;
        buckets[longestKey].pop();
      }
    }
    const shrunk = JSON.stringify(clone);
    if (shrunk.length <= maxChars) return shrunk;
    return JSON.stringify({
      warning: 'Sebagian data dipadatkan karena batas panjang konteks.',
      statistikKeseluruhanAktual: clone?.statistikKeseluruhanAktual ?? {},
      hasilPencarianRelevan: clone?.hasilPencarianRelevan ?? {},
    });
  } catch {
    return '{}';
  }
}

const AI_MODEL_CHAIN = [
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-hydrogen',
] as const;

function isTransientOrFallbackAiError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 404 ||
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 429 ||
    msg.includes('not_found') ||
    msg.includes('not found') ||
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily') ||
    msg.includes('fetch failed') ||
    msg.includes('timeout') ||
    msg.includes('waktu tunggu') ||
    msg.includes('econnreset')
  );
}

function isAuthOrKeyAiError(err: any): boolean {
  const status = Number(err?.status || 0);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('permission_denied') ||
    msg.includes('api key not valid')
  );
}

async function callGeminiWithFallback(
  client: GoogleGenAI,
  input: string,
  systemInstruction: string
): Promise<string> {
  let lastError: any = null;

  for (let i = 0; i < AI_MODEL_CHAIN.length; i++) {
    const model = AI_MODEL_CHAIN[i];
    const maxAttempts = i === 0 ? 2 : 1;
    const timeoutMs = i === 0 ? 20_000 : 25_000;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        let timerId: ReturnType<typeof setTimeout> | undefined;
        const interaction = await Promise.race([
          client.interactions.create({
            model,
            input,
            system_instruction: systemInstruction,
            ...(model !== 'gemini-3.5-flash-lite'
              ? { generation_config: { thinking_level: 'low' as const } }
              : {}),
            store: false,
          }),
          new Promise<never>((_, reject) => {
            timerId = setTimeout(
              () =>
                reject(
                  Object.assign(new Error('Waktu tunggu model AI habis.'), {
                    status: 504,
                  })
                ),
              timeoutMs
            );
          }),
        ]).finally(() => {
          if (timerId !== undefined) clearTimeout(timerId);
        });
        const text = interaction.output_text?.trim();
        if (text) return text;
        lastError = Object.assign(new Error('Model AI tidak mengembalikan teks respons.'), {
          status: 502,
        });
      } catch (err: any) {
        lastError = err;
        if (isAuthOrKeyAiError(err)) {
          throw err;
        }
        if (!isTransientOrFallbackAiError(err)) {
          throw err;
        }
        console.warn(
          `Gemini fallback triggered on ${model} (attempt ${attempt + 1}/${maxAttempts}):`,
          err?.status || err?.code || '',
          err?.message || err
        );
        if (attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        }
      }
    }
  }

  throw lastError || new Error('Layanan AI sedang sibuk. Silakan coba kembali beberapa saat lagi.');
}

function formatGeminiHttpError(error: any, fallbackMessage: string): { status: number; message: string } {
  const status = Number(error?.status || 500);
  const rawMsg = String(error?.message || fallbackMessage);
  if (isAuthOrKeyAiError(error)) {
    return {
      status: status === 403 ? 403 : 400,
      message: 'Konfigurasi kunci API Gemini tidak valid atau akses ditolak. Periksa pengaturan di panel Settings > Secrets.',
    };
  }
  if (status === 404 || rawMsg.toLowerCase().includes('not_found')) {
    return {
      status: 502,
      message: 'Model layanan AI sedang tidak tersedia sementara. Silakan coba kirim ulang pertanyaan Anda.',
    };
  }
  if (status === 429 || rawMsg.toLowerCase().includes('resource_exhausted')) {
    return {
      status: 429,
      message: 'Kuota layanan AI sedang penuh sementara. Silakan tunggu beberapa saat lalu coba lagi.',
    };
  }
  if (status === 503 || rawMsg.toLowerCase().includes('high demand') || rawMsg.toLowerCase().includes('unavailable')) {
    return {
      status: 503,
      message: 'Layanan AI sedang mengalami trafik tinggi sementara di semua model. Silakan coba kirim ulang dalam beberapa detik.',
    };
  }
  if (status === 504 || rawMsg.toLowerCase().includes('waktu tunggu')) {
    return {
      status: 504,
      message: 'Respons AI terlalu lama. Silakan coba ulangi pertanyaan Anda dengan lebih singkat.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMsg || fallbackMessage,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'PROFIL DIVISI QM-GP API',
      projectId: firebaseConfig.projectId,
      environment: process.env.NODE_ENV || 'development',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      employeePasscodeConfigured: Boolean(process.env.EMPLOYEE_DEFAULT_PASSWORD),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/auth/verify-initial-passcode', passcodeRateLimiter, (req: Request, res: Response) => {
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (rawPassword.length < 6) {
      res.status(400).json({ error: 'Sandi minimal terdiri dari 6 karakter.' });
      return;
    }
    const configuredPasscode = (process.env.EMPLOYEE_DEFAULT_PASSWORD || '').trim();
    if (!configuredPasscode) {
      res.json({ ok: true, mode: 'first_claim' });
      return;
    }
    if (!timingSafeTextEqual(rawPassword, configuredPasscode)) {
      res.status(401).json({
        error: 'Sandi awal aktivasi tidak sesuai. Gunakan sandi standar perusahaan atau hubungi Admin.',
      });
      return;
    }
    res.json({ ok: true, mode: 'default_passcode' });
  });

  // --- K3 Safety Video Upload & Range Streaming (avoids unavailable Firebase Storage bucket) ---
  const SAFETY_VIDEO_DIR = path.resolve(process.cwd(), 'uploads', 'safety_videos');
  const MAX_SAFETY_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
  const SAFE_VIDEO_NAME_RE = /^[a-zA-Z0-9._-]+$/;
  const VIDEO_MIME_BY_EXT: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
  };

  function ensureSafetyVideoDir(): void {
    if (!fs.existsSync(SAFETY_VIDEO_DIR)) {
      fs.mkdirSync(SAFETY_VIDEO_DIR, { recursive: true });
    }
  }

  function resolveSafeVideoFilePath(filename: string): string | null {
    if (!filename || filename.includes('..') || !SAFE_VIDEO_NAME_RE.test(filename)) {
      return null;
    }
    const ext = path.extname(filename).toLowerCase();
    if (!VIDEO_MIME_BY_EXT[ext]) return null;
    const baseDir = path.resolve(SAFETY_VIDEO_DIR);
    const resolved = path.resolve(baseDir, filename);
    if (!resolved.startsWith(baseDir + path.sep)) return null;
    return resolved;
  }

  const videoUploadBuckets = new Map<string, number[]>();
  function videoUploadRateLimiter(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void {
    const key = req.user?.uid || req.ip || 'anonymous';
    const now = Date.now();
    const fresh = (videoUploadBuckets.get(key) || []).filter((ts) => ts > now - 60_000);
    if (fresh.length >= 10) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan unggah video. Silakan tunggu 1 menit.',
      });
      return;
    }
    fresh.push(now);
    videoUploadBuckets.set(key, fresh);
    next();
  }

  app.post(
    '/api/safety-video/upload',
    requireFirebaseAuth,
    videoUploadRateLimiter,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        ensureSafetyVideoDir();
      } catch (dirErr) {
        console.error('Failed to ensure safety video directory:', dirErr);
        res.status(500).json({ error: 'Direktori penyimpanan video pada server tidak dapat diakses.' });
        return;
      }

      const rawHeaderName = String(req.headers['x-file-name'] || 'video_k3.mp4');
      let decodedName = rawHeaderName;
      try {
        decodedName = decodeURIComponent(rawHeaderName);
      } catch {
        decodedName = rawHeaderName;
      }
      const ext = path.extname(decodedName).toLowerCase();
      if (!VIDEO_MIME_BY_EXT[ext]) {
        res.status(400).json({
          error: 'Format file tidak didukung. Gunakan video MP4, WebM, atau MOV.',
        });
        return;
      }

      const contentTypeHeader = String(req.headers['content-type'] || '').toLowerCase().trim();
      if (
        contentTypeHeader &&
        !contentTypeHeader.startsWith('video/') &&
        !contentTypeHeader.startsWith('application/octet-stream') &&
        !contentTypeHeader.startsWith('application/mp4')
      ) {
        res.status(400).json({
          error: 'Tipe konten file harus berupa video (MP4, WebM, atau MOV).',
        });
        return;
      }

      const declaredLen = Number(req.headers['content-length'] || 0);
      if (Number.isFinite(declaredLen) && declaredLen > MAX_SAFETY_VIDEO_BYTES) {
        res.status(413).json({
          error: 'Ukuran video melebihi batas maksimal 50 MB.',
        });
        return;
      }

      const baseStem = path
        .basename(decodedName, ext)
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/_+/g, '_')
        .slice(0, 60) || 'video_k3';
      const rand = crypto.randomBytes(4).toString('hex');
      const storedFilename = `${Date.now()}_${rand}_${baseStem}${ext}`;
      const targetPath = resolveSafeVideoFilePath(storedFilename);
      if (!targetPath) {
        res.status(400).json({ error: 'Nama file video tidak valid.' });
        return;
      }

      let totalBytes = 0;
      let aborted = false;
      let finished = false;
      const writeStream = fs.createWriteStream(targetPath);

      const cleanupPartial = () => {
        req.unpipe(writeStream);
        if (!writeStream.destroyed) {
          writeStream.destroy();
        }
        fs.unlink(targetPath, () => {});
      };

      const failUpload = (status: number, message: string, destroyReq = false) => {
        if (aborted || finished) return;
        aborted = true;
        cleanupPartial();
        if (!res.headersSent && !res.writableEnded) {
          res.status(status).json({ error: message });
        }
        if (destroyReq && !req.destroyed) {
          req.destroy();
        }
      };

      req.on('data', (chunk: Buffer) => {
        if (aborted || finished) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_SAFETY_VIDEO_BYTES) {
          failUpload(413, 'Ukuran video melebihi batas maksimal 50 MB.', true);
        }
      });

      const handleDisconnect = () => {
        if (!finished && !res.writableEnded && !aborted) {
          aborted = true;
          cleanupPartial();
        }
      };

      // Use req 'aborted' + res 'close' (not req 'close', which in Node 16+ fires
      // as soon as the request body finishes reading — before writeStream flushes).
      req.on('aborted', handleDisconnect);
      res.on('close', handleDisconnect);

      req.on('error', (err) => {
        if (!aborted && !finished) {
          console.error('Safety video request stream error:', err);
          failUpload(400, 'Koneksi unggah video terputus.');
        }
      });

      writeStream.on('error', (err: NodeJS.ErrnoException) => {
        if (aborted || finished) return;
        console.error('Safety video write error:', err);
        failUpload(500, 'Gagal menyimpan file video pada server.');
      });

      writeStream.on('finish', () => {
        if (aborted) return;
        if (totalBytes === 0) {
          failUpload(400, 'File video kosong.');
          return;
        }
        finished = true;
        if (!res.headersSent && !res.writableEnded) {
          res.status(201).json({
            videoUrl: `/api/safety-video/file/${storedFilename}`,
            storagePath: `server:${storedFilename}`,
            fileSize: totalBytes,
            contentType: VIDEO_MIME_BY_EXT[ext],
          });
        }
      });

      req.pipe(writeStream);
    }
  );

  app.get('/api/safety-video/file/:filename', (req: Request, res: Response) => {
    const rawParam = Array.isArray(req.params.filename)
      ? req.params.filename[0]
      : req.params.filename;
    const filename = String(rawParam || '');
    const targetPath = resolveSafeVideoFilePath(filename);
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File video tidak ditemukan.' });
      return;
    }

    const stat = fs.statSync(targetPath);
    const fileSize = stat.size;
    const ext = path.extname(filename).toLowerCase();
    const contentType = VIDEO_MIME_BY_EXT[ext] || 'video/mp4';
    const range = req.headers.range;

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const streamFile = (options?: { start: number; end: number }) => {
      const readStream = options
        ? fs.createReadStream(targetPath, options)
        : fs.createReadStream(targetPath);
      const destroyReadStream = () => {
        if (!readStream.destroyed) {
          readStream.destroy();
        }
      };
      res.on('close', destroyReadStream);
      readStream.on('error', (err) => {
        console.error('Safety video read error:', err);
        if (!res.headersSent && !res.writableEnded) {
          res.status(500).end();
        } else {
          res.destroy();
        }
      });
      readStream.pipe(res);
    };

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
      if (isNaN(start) || isNaN(end) || start > end || start >= fileSize) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', chunkSize);
      res.setHeader('Content-Type', contentType);
      streamFile({ start, end });
    } else {
      res.setHeader('Content-Length', fileSize);
      res.setHeader('Content-Type', contentType);
      streamFile();
    }
  });

  app.delete(
    '/api/safety-video/file/:filename',
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const rawParam = Array.isArray(req.params.filename)
        ? req.params.filename[0]
        : req.params.filename;
      const filename = String(rawParam || '');
      const targetPath = resolveSafeVideoFilePath(filename);
      if (!targetPath) {
        res.status(400).json({ error: 'Nama file video tidak valid.' });
        return;
      }
      if (!fs.existsSync(targetPath)) {
        res.status(200).json({ deleted: false });
        return;
      }
      fs.unlink(targetPath, (err) => {
        if (err) {
          console.error('Safety video delete error:', err);
          res.status(500).json({ error: 'Gagal menghapus file video.' });
          return;
        }
        res.json({ deleted: true });
      });
    }
  );

  app.post('/api/ai/chat', requireFirebaseAuth, aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    if (!ai) {
      res.status(503).json({
        error: 'Layanan Gemini AI belum dikonfigurasi pada variabel lingkungan server (GEMINI_API_KEY).',
      });
      return;
    }

    const { message, history, documents, operationalSummary, userRole, lang } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Pertanyaan atau instruksi tidak boleh kosong.' });
      return;
    }
    const targetLang = lang === 'zh' ? 'zh' : 'id';
    const langDirective =
      targetLang === 'zh'
        ? 'WAJIB: Antarmuka pengguna saat ini berbahasa Mandarin (中文). Tulis SELURUH jawaban (termasuk judul bagian seperti "### 已记录的事实数据" dan "### AI 分析建议", poin, ringkasan, dan alasan dari data sumber) dalam Bahasa Mandarin Sederhana (简体中文). Terjemahkan juga semua catatan Bahasa Indonesia (termasuk teks HURUF BESAR SEMUA) ke Bahasa Mandarin, sambil mempertahankan angka, tanggal, kode inspeksi/NCR/CAPA, ID karyawan, dan nama orang.'
        : 'WAJIB: Antarmuka pengguna saat ini berbahasa Indonesia. Tulis SELURUH jawaban (termasuk judul bagian seperti "### Data Faktual Tercatat" dan "### Rekomendasi Analisis AI") dalam Bahasa Indonesia formal/teknis yang rapi. Rapikan typo dari catatan manual dan terjemahkan bila ada bagian berbahasa Mandarin.';

    try {
      const ragDocs = buildDocumentRagContext(documents);
      const statsContext = sanitizeContextSummary(operationalSummary ?? {});
      const historyText = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h: any) => `${h?.role === 'assistant' ? 'Asisten' : 'Pengguna'}: ${String(h?.text || '').slice(0, 1200)}`)
            .join('\n')
        : '';

      const promptInput = `Peran Pengguna Saat Ini: ${String(userRole || 'Staff QM-GP').slice(0, 60)}
Email Terverifikasi: ${req.user?.email || 'unknown'}
Bahasa Output Wajib: ${targetLang === 'zh' ? 'Bahasa Mandarin Sederhana (简体中文)' : 'Bahasa Indonesia'}
${langDirective}

=== DOKUMEN MUTU & PUSAT DOKUMEN GM-GP (TERURUT BERDASARKAN RELEVANSI) ===
${ragDocs}

=== HASIL PENCARIAN DATA AKTUAL & STATISTIK KESELURUHAN QM-GP ===
${statsContext}

${historyText ? `=== RIWAYAT PERCAKAPAN SEBELUMNYA ===\n${historyText}\n` : ''}
=== PERTANYAAN / PERMINTAAN PENGGUNA ===
${message.trim().slice(0, 4000)}`;

      const answer = await callGeminiWithFallback(ai, promptInput, `${SYSTEM_GUARDRAILS}\n${langDirective}`);

      res.json({
        reply: answer,
        disclaimer: 'Analisis AI bersifat pendukung keputusan. Pengesahan OK/NG/HOLD dan persetujuan dokumen tetap berada pada otoritas personel QM-GP PT. TTRI.',
      });
    } catch (error: any) {
      console.error('Gemini AI Chat Error:', error);
      const formatted = formatGeminiHttpError(error, 'Gagal memproses permintaan AI pada server.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/analyze', requireFirebaseAuth, aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    if (!ai) {
      res.status(503).json({
        error: 'Layanan Gemini AI belum dikonfigurasi pada variabel lingkungan server (GEMINI_API_KEY).',
      });
      return;
    }

    const { taskType, payload, documents, userRole, lang } = req.body ?? {};
    const allowedTasks = ['five_why', 'delay_analysis', 'ncr_draft', 'capa_draft', 'quality_report'];
    if (!allowedTasks.includes(taskType)) {
      res.status(400).json({ error: 'Jenis tugas analisis AI tidak valid.' });
      return;
    }
    const targetLang = lang === 'zh' ? 'zh' : 'id';
    const langDirective =
      targetLang === 'zh'
        ? 'WAJIB: Tulis SELURUH hasil analisis dalam Bahasa Mandarin Sederhana (简体中文). Terjemahkan semua catatan/alasan Bahasa Indonesia (termasuk huruf besar semua/ALL-CAPS) dari data aktual ke Bahasa Mandarin dengan tetap mempertahankan angka, tanggal, kode dokumen/inspeksi/NCR/CAPA, ID karyawan, dan nama orang.'
        : 'WAJIB: Tulis SELURUH hasil analisis dalam Bahasa Indonesia yang rapi dan profesional. Rapikan typo dari catatan manual jika ada.';

    try {
      const ragDocs = buildDocumentRagContext(documents);
      const dataStr = sanitizeContextSummary(payload ?? {});

      let taskDirective = '';
      if (taskType === 'five_why') {
        taskDirective =
          targetLang === 'zh'
            ? `请针对以下违规/NCR记录编制结构化的 5 Why 与鱼骨图（人、机、料、法、测、环）分析草案，并说明需要现场核实的假设。`
            : `Susun draf analisis 5 Why dan Fishbone (Man, Machine, Material, Method, Measurement, Environment) untuk temuan NCR berikut. Berikan dalam format terstruktur berbahasa Indonesia dan jelaskan asumsi yang perlu diverifikasi di lapangan.`;
      } else if (taskType === 'delay_analysis') {
        taskDirective =
          targetLang === 'zh'
            ? `请基于以下实际记录分析现场检验延误因素（天气、发货区拥堵、检验场地可用性），识别影响检验效率的根本瓶颈（与产品质量状态区分开）并给出改进建议。`
            : `Analisis faktor keterlambatan operasional inspeksi (cuaca, kepadatan area pengiriman, ketersediaan area inspeksi) dari data aktual berikut. Identifikasi akar hambatan produktivitas inspeksi (terpisah dari status mutu produk) dan rekomendasikan mitigasi operasional.`;
      } else if (taskType === 'ncr_draft') {
        taskDirective =
          targetLang === 'zh'
            ? `请基于以下检验数据编制违规/不合格报告（NCR）草案，包括事实描述、建议严重等级以及需主管/经理批准的核验计划。`
            : `Susun draf Laporan Ketidaksesuaian (NCR) berdasarkan data inspeksi berikut. Jelaskan deskripsi ketidaksesuaian faktual, klasifikasi tingkat keparahan yang disarankan, dan rencana verifikasi yang perlu disetujui Supervisor/Manager.`;
      } else if (taskType === 'capa_draft') {
        taskDirective =
          targetLang === 'zh'
            ? `请基于以下 NCR 数据编制纠正与预防措施（CAPA）建议草案，并列出有效性验证指标。`
            : `Susun draf rekomendasi Tindakan Korektif dan Pencegahan (CAPA) berdasarkan data NCR berikut, lengkap dengan indikator verifikasi efektivitas.`;
      } else {
        taskDirective =
          targetLang === 'zh'
            ? `请基于以下 QM-GP 实际数据撰写管理层质量执行摘要：重点说明宽幅钢/型钢/圆钢检验趋势、OK/NG/HOLD 分布、未结案 NCR、进行中 CAPA 及现场运行障碍。`
            : `Susun ringkasan laporan eksekutif mutu (harian/mingguan/bulanan) dari data aktual QM-GP berikut: soroti tren inspeksi Baja Lebar/Balok/Bulat, distribusi OK/NG/HOLD, NCR terbuka, CAPA berjalan, dan hambatan operasional.`;
      }

      const analysis = await callGeminiWithFallback(
        ai,
        `Peran Pemohon: ${String(userRole || 'Staff QM-GP')}
Bahasa Output Wajib: ${targetLang === 'zh' ? 'Bahasa Mandarin Sederhana (简体中文)' : 'Bahasa Indonesia'}
Tugas: ${taskDirective}

=== DOKUMEN REFERENSI APPROVED ===
${ragDocs}

=== DATA AKTUAL YANG DIANALISIS ===
${dataStr}`,
        `${SYSTEM_GUARDRAILS}\n${langDirective}`
      );

      res.json({
        analysis,
        taskType,
      });
    } catch (error: any) {
      console.error('Gemini AI Analyze Error:', error);
      const formatted = formatGeminiHttpError(error, 'Gagal menjalankan analisis AI.');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const serverTranslateCache = new Map<string, string>();
  const MAX_SERVER_TRANSLATE_CACHE = 1500;
  const stripJsonFences = (raw: string): string =>
    raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  app.post('/api/ai/translate', requireFirebaseAuth, aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    if (!ai) {
      res.status(503).json({
        error: 'Layanan Gemini AI belum dikonfigurasi pada variabel lingkungan server (GEMINI_API_KEY).',
      });
      return;
    }

    const { targetLang, texts } = req.body ?? {};
    if (targetLang !== 'id' && targetLang !== 'zh') {
      res.status(400).json({ error: 'Bahasa tujuan tidak valid (harus id atau zh).' });
      return;
    }
    if (!Array.isArray(texts) || texts.length === 0) {
      res.status(400).json({ error: 'Daftar teks terjemahan tidak boleh kosong.' });
      return;
    }

    const cleanTexts = texts
      .slice(0, 12)
      .map((t) => String(t ?? '').trim().slice(0, 4000));

    // Serve cached entries immediately and only send uncached items to Gemini
    const results: Array<string | null> = cleanTexts.map((t) => {
      if (!t) return '';
      const key = `${targetLang}::${t}`;
      return serverTranslateCache.get(key) ?? null;
    });
    const uncachedIndices: number[] = [];
    const uncachedTexts: string[] = [];
    results.forEach((val, idx) => {
      if (val === null) {
        uncachedIndices.push(idx);
        uncachedTexts.push(cleanTexts[idx]);
      }
    });

    if (uncachedTexts.length === 0) {
      res.json({ results: results.map((r, i) => r ?? cleanTexts[i]) });
      return;
    }

    const systemInstruction =
      targetLang === 'zh'
        ? `Anda adalah penerjemah teknis & editor mutu industri baja PT. TTRI (Divisi QM-GP).
Untuk setiap elemen dalam array JSON input:
1. Deteksi teks Bahasa Indonesia/campuran termasuk yang ditulis HURUF BESAR SEMUA (ALL-CAPS), perbaiki typo/ejaan terlebih dahulu (contoh: "TIDAK AD" -> "tidak ada", "BRIFING" -> "briefing", "GRUB" -> "grup", "INSOEKSI" -> "inspeksi", "DI HARUSKAN" -> "diharuskan").
2. Terjemahkan SELURUH kalimat (termasuk bagian teks panjang / hasil analisis AI yang mencampur Bahasa Indonesia dan Mandarin) ke Bahasa Mandarin Sederhana (简体中文) yang rapi, profesional, dan konsisten istilah manufaktur baja (contoh: "batang" -> "支", "lembar" -> "张", "ton" -> "吨", "grup" -> "班组", "inspeksi" -> "检验", "pelanggaran" -> "违规", "prestasi" -> "表彰", "tindak lanjut" -> "跟进整改", "penerimaan" -> "入库检验", "lokasi minim" -> "场地不足", "crane rusak" -> "吊车故障").
3. Pertahankan angka, tanggal, nomor dokumen/inspeksi/NCR/CAPA, ID karyawan, kode produk, lot/heat, serta nama orang apa adanya tanpa diterjemahkan.
4. Jangan menambah komentar, penjelasan, atau mengubah jumlah/urutan elemen array.`
        : `Anda adalah editor & penerjemah teknis mutu industri baja PT. TTRI (Divisi QM-GP).
Untuk setiap elemen dalam array JSON input:
1. Deteksi dan perbaiki kesalahan ketik/ejaan (typo) maupun kalimat kurang rapi termasuk teks huruf besar semua (contoh: "insoeksi" -> "inspeksi", "grub" -> "grup", "mencapaui" -> "mencapai", "urain" -> "uraian", "tidak ad" -> "tidak ada", "brifing" -> "briefing").
2. Jika teks mengandung Bahasa Mandarin (中文), terjemahkan secara alami ke Bahasa Indonesia formal/teknis yang tepat. Jika sudah berbahasa Indonesia, rapikan ejaan dan tata bahasanya tanpa mengubah makna.
3. Pertahankan angka, tanggal, nomor dokumen/inspeksi/NCR/CAPA, ID karyawan, kode produk, lot/heat, serta nama orang apa adanya.
4. Jangan menambah komentar, penjelasan, atau mengubah jumlah/urutan elemen array.`;

    const totalChars = uncachedTexts.reduce((acc, s) => acc + s.length, 0);
    const deadlineMs = Date.now() + 38_000;
    const perAttemptMs = totalChars > 1200 ? 24_000 : 18_000;

    try {
      let lastError: any = null;
      let parsedBatch: string[] | null = null;

      for (const model of AI_MODEL_CHAIN.slice(0, 2)) {
        const remainingMs = deadlineMs - Date.now();
        if (remainingMs < 4_000) break;
        const attemptTimeoutMs = Math.min(perAttemptMs, remainingMs);

        try {
          let timerId: ReturnType<typeof setTimeout> | undefined;
          const interaction = await Promise.race([
            ai.interactions.create({
              model,
              input: JSON.stringify(uncachedTexts),
              system_instruction: systemInstruction,
              ...(model !== 'gemini-3.5-flash-lite'
                ? { generation_config: { thinking_level: 'minimal' as const } }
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
            new Promise<never>((_, reject) => {
              timerId = setTimeout(
                () =>
                  reject(
                    Object.assign(new Error('Waktu tunggu terjemahan AI habis.'), {
                      status: 504,
                    })
                  ),
                attemptTimeoutMs
              );
            }),
          ]).finally(() => {
            if (timerId !== undefined) clearTimeout(timerId);
          });

          const rawJson = stripJsonFences(interaction.output_text?.trim() || '[]');
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed) && parsed.length === uncachedTexts.length) {
            parsedBatch = parsed.map((v, i) =>
              typeof v === 'string' && v.trim() ? v.trim() : uncachedTexts[i]
            );
            break;
          }
          lastError = new Error('Format hasil terjemahan AI tidak sesuai.');
        } catch (err: any) {
          lastError = err;
          if (isAuthOrKeyAiError(err)) throw err;
          if (!isTransientOrFallbackAiError(err) && !(err instanceof SyntaxError)) throw err;
        }
      }

      if (!parsedBatch) {
        throw lastError || new Error('Gagal menerjemahkan teks.');
      }

      uncachedIndices.forEach((origIdx, batchIdx) => {
        const translated = parsedBatch![batchIdx];
        results[origIdx] = translated;
        if (cleanTexts[origIdx] && translated) {
          if (serverTranslateCache.size >= MAX_SERVER_TRANSLATE_CACHE) {
            const firstKey = serverTranslateCache.keys().next().value;
            if (firstKey) serverTranslateCache.delete(firstKey);
          }
          serverTranslateCache.set(`${targetLang}::${cleanTexts[origIdx]}`, translated);
        }
      });

      res.json({ results: results.map((r, i) => r ?? cleanTexts[i]) });
    } catch (error: any) {
      const formatted = formatGeminiHttpError(error, 'Gagal menerjemahkan teks otomatis.');
      if (formatted.status === 504 || formatted.status === 503) {
        console.warn('Gemini AI Translate Timeout/Busy:', error?.message || error);
      } else {
        console.error('Gemini AI Translate Error:', error);
      }
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Ensure unmatched /api/* routes and body-parser/runtime errors always return JSON (never HTML)
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      error: `Endpoint API tidak ditemukan (${req.method} ${req.originalUrl}).`,
    });
  });

  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    const isApiRequest = req.originalUrl?.startsWith('/api/') || req.path?.startsWith('/api/');
    if (!isApiRequest) {
      next(err);
      return;
    }
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      res.status(413).json({
        error: 'Ukuran data pertanyaan terlalu besar untuk diproses server. Coba perpendek pertanyaan.',
      });
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format JSON permintaan tidak valid.' });
      return;
    }
    console.error('Unhandled API Error:', err);
    if (!res.headersSent) {
      const status = Number(err?.status || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: 'Terjadi kesalahan internal pada server API.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR || 'true';
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          res
            .type('application/javascript')
            .send(
              result.code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR disabled in preview */'
              )
            );
          return;
        }
      } catch {
        // Fallback to standard Vite middleware
      }
      next();
    });
    app.get('/@vite-plugin-pwa/pwa-entry-point-loaded', (_req, res) => {
      res
        .type('application/javascript')
        .send('export default function registerDevSW() {}\n');
    });
    app.get('/dev-sw.js', (_req, res) => {
      res
        .type('application/javascript')
        .send(
          "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', () => self.registration.unregister());\n"
        );
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        maxAge: '1y',
        immutable: true,
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('/{*splat}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`PROFIL DIVISI QM-GP server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer();
