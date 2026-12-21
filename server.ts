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
    if (!decoded.email_verified) {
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
Bahasa wajib: Bahasa Indonesia formal, teknis, dan profesional.

ATURAN MUTLAK YANG HARUS DITAATI:
1. DILARANG KERAS menyetujui produk, mengubah status inspeksi menjadi OK/NG/HOLD secara sepihak, atau menggantikan wewenang personel berwenang. Selalu tegaskan bahwa keputusan akhir OK/NG/HOLD wajib disahkan oleh personel berwenang sesuai Matriks Otoritas PT. TTRI.
2. DILARANG KERAS mengarang spesifikasi teknis, nilai toleransi, standar uji, atau data inspeksi yang tidak ada dalam konteks data atau dokumen yang diberikan.
3. Saat menjawab pertanyaan terkait SOP, Work Instruction, Standar Mutu, atau Dokumen Terkendali, WAJIB menyertakan referensi sumber dokumen secara eksplisit (format: [Nomor Dokumen | Revisi | Judul Dokumen]). Jika informasi tidak ditemukan dalam dokumen yang disetujui yang tersedia, nyatakan secara jujur bahwa dokumen referensi belum tersedia.
4. WAJIB memisahkan secara tegas bagian respons menjadi dua label bila relevan:
   - **Data Faktual Tercatat** (berdasarkan catatan inspeksi, NCR, CAPA, operasional, dan dokumen resmi)
   - **Rekomendasi Analisis AI** (saran analitis untuk ditinjau oleh personel QM-GP, bukan keputusan final).`;

function buildDocumentRagContext(docs: unknown[]): string {
  if (!Array.isArray(docs) || docs.length === 0) {
    return 'Tidak ada dokumen mutu berstatus Approved yang tersedia dalam konteks saat ini.';
  }
  return docs
    .slice(0, 15)
    .map((d: any, idx: number) => {
      const num = String(d?.documentNumber || `DOC-${idx + 1}`).slice(0, 60);
      const rev = String(d?.revisionNumber || 'Rev.0').slice(0, 20);
      const title = String(d?.title || 'Tanpa Judul').slice(0, 200);
      const cat = String(d?.category || '').slice(0, 60);
      const summary = String(d?.contentSummary || '').slice(0, 800);
      const body = String(d?.fullTextContent || '').slice(0, 3500);
      return `[DOKUMEN ${idx + 1}]
Nomor: ${num} | Revisi: ${rev} | Kategori: ${cat} | Judul: ${title}
Ringkasan: ${summary}
Isi Dokumen: ${body || '(Tidak ada teks lengkap)'}`;
    })
    .join('\n\n---\n\n');
}

function sanitizeContextSummary(data: unknown): string {
  try {
    return JSON.stringify(data).slice(0, 24000);
  } catch {
    return '{}';
  }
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
      timestamp: new Date().toISOString(),
    });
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
        if (!writeStream.destroyed) {
          writeStream.destroy();
        }
        fs.unlink(targetPath, () => {});
      };

      req.on('data', (chunk: Buffer) => {
        if (aborted || finished) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_SAFETY_VIDEO_BYTES) {
          aborted = true;
          cleanupPartial();
          if (!res.headersSent) {
            res.status(413).json({
              error: 'Ukuran video melebihi batas maksimal 50 MB.',
            });
          }
          req.destroy();
        }
      });

      const handleDisconnect = () => {
        if (!finished && !res.writableEnded && !aborted) {
          aborted = true;
          cleanupPartial();
        }
      };

      req.on('aborted', handleDisconnect);
      req.on('close', handleDisconnect);

      req.on('error', (err) => {
        console.error('Safety video request stream error:', err);
        if (!finished && !aborted) {
          aborted = true;
          cleanupPartial();
          if (!res.headersSent) {
            res.status(400).json({ error: 'Koneksi unggah video terputus.' });
          }
        }
      });

      writeStream.on('error', (err) => {
        console.error('Safety video write error:', err);
        if (!finished && !aborted) {
          aborted = true;
          cleanupPartial();
          if (!res.headersSent) {
            res.status(500).json({ error: 'Gagal menyimpan file video pada server.' });
          }
        }
      });

      writeStream.on('finish', () => {
        if (aborted) return;
        if (totalBytes === 0) {
          aborted = true;
          cleanupPartial();
          if (!res.headersSent) {
            res.status(400).json({ error: 'File video kosong.' });
          }
          return;
        }
        finished = true;
        if (!res.headersSent) {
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
      fs.createReadStream(targetPath, { start, end }).pipe(res);
    } else {
      res.setHeader('Content-Length', fileSize);
      res.setHeader('Content-Type', contentType);
      fs.createReadStream(targetPath).pipe(res);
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

    const { message, history, documents, operationalSummary, userRole } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Pertanyaan atau instruksi tidak boleh kosong.' });
      return;
    }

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

=== DOKUMEN MUTU TERKENDALI (STATUS: APPROVED) ===
${ragDocs}

=== RINGKASAN DATA OPERASIONAL AKTUAL QM-GP ===
${statsContext}

${historyText ? `=== RIWAYAT PERCAKAPAN SEBELUMNYA ===\n${historyText}\n` : ''}
=== PERTANYAAN / PERMINTAAN PENGGUNA ===
${message.trim().slice(0, 4000)}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptInput,
        system_instruction: SYSTEM_GUARDRAILS,
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'Model AI tidak mengembalikan teks respons.' });
        return;
      }

      res.json({
        reply: answer,
        disclaimer: 'Analisis AI bersifat pendukung keputusan. Pengesahan OK/NG/HOLD dan persetujuan dokumen tetap berada pada otoritas personel QM-GP PT. TTRI.',
      });
    } catch (error: any) {
      console.error('Gemini AI Chat Error:', error);
      const status = error?.status || 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: error?.message || 'Gagal memproses permintaan AI pada server.',
      });
    }
  });

  app.post('/api/ai/analyze', requireFirebaseAuth, aiRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
    if (!ai) {
      res.status(503).json({
        error: 'Layanan Gemini AI belum dikonfigurasi pada variabel lingkungan server (GEMINI_API_KEY).',
      });
      return;
    }

    const { taskType, payload, documents, userRole } = req.body ?? {};
    const allowedTasks = ['five_why', 'delay_analysis', 'ncr_draft', 'capa_draft', 'quality_report'];
    if (!allowedTasks.includes(taskType)) {
      res.status(400).json({ error: 'Jenis tugas analisis AI tidak valid.' });
      return;
    }

    try {
      const ragDocs = buildDocumentRagContext(documents);
      const dataStr = sanitizeContextSummary(payload ?? {});

      let taskDirective = '';
      if (taskType === 'five_why') {
        taskDirective = `Susun draf analisis 5 Why dan Fishbone (Man, Machine, Material, Method, Measurement, Environment) untuk temuan NCR berikut. Berikan dalam format terstruktur berbahasa Indonesia dan jelaskan asumsi yang perlu diverifikasi di lapangan.`;
      } else if (taskType === 'delay_analysis') {
        taskDirective = `Analisis faktor keterlambatan operasional inspeksi (cuaca, kepadatan area pengiriman, ketersediaan area inspeksi) dari data aktual berikut. Identifikasi akar hambatan produktivitas inspeksi (terpisah dari status mutu produk) dan rekomendasikan mitigasi operasional.`;
      } else if (taskType === 'ncr_draft') {
        taskDirective = `Susun draf Laporan Ketidaksesuaian (NCR) berdasarkan data inspeksi berikut. Jelaskan deskripsi ketidaksesuaian faktual, klasifikasi tingkat keparahan yang disarankan, dan rencana verifikasi yang perlu disetujui Supervisor/Manager.`;
      } else if (taskType === 'capa_draft') {
        taskDirective = `Susun draf rekomendasi Tindakan Korektif dan Pencegahan (CAPA) berdasarkan data NCR berikut, lengkap dengan indikator verifikasi efektivitas.`;
      } else {
        taskDirective = `Susun ringkasan laporan eksekutif mutu (harian/mingguan/bulanan) dari data aktual QM-GP berikut: soroti tren inspeksi Baja Lebar/Balok/Bulat, distribusi OK/NG/HOLD, NCR terbuka, CAPA berjalan, dan hambatan operasional.`;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Peran Pemohon: ${String(userRole || 'Staff QM-GP')}
Tugas: ${taskDirective}

=== DOKUMEN REFERENSI APPROVED ===
${ragDocs}

=== DATA AKTUAL YANG DIANALISIS ===
${dataStr}`,
        system_instruction: SYSTEM_GUARDRAILS,
        store: false,
      });

      res.json({
        analysis: interaction.output_text?.trim() || '',
        taskType,
      });
    } catch (error: any) {
      console.error('Gemini AI Analyze Error:', error);
      res.status(500).json({ error: error?.message || 'Gagal menjalankan analisis AI.' });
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
