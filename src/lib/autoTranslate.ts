import type { AppLang } from '../contexts/LanguageContext';

const CACHE_STORAGE_KEY = 'qmgp_auto_translate_cache_v1';
const MAX_CACHE_ENTRIES = 600;
const BATCH_DELAY_MS = 220;
const MAX_BATCH_SIZE = 6;
const MAX_BATCH_CHARS = 1500;
const LONG_TEXT_THRESHOLD = 250;
const MAX_CONCURRENT_REQUESTS = 2;
const MAX_TEXT_LEN = 4000;

type Listener = () => void;

const memoryCache = new Map<string, string>();
let cacheLoaded = false;
const inFlightKeys = new Set<string>();
const failedAtKeys = new Map<string, number>();
const listeners = new Set<Listener>();

interface PendingItem {
  key: string;
  targetLang: AppLang;
  text: string;
}

let pendingQueue: PendingItem[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let activeRequests = 0;
let authTokenProvider: (() => Promise<string>) | null = null;
let translateEndpointDisabled = false;

export function registerAutoTranslateTokenProvider(fn: (() => Promise<string>) | null): void {
  authTokenProvider = fn;
}

function loadCacheOnce(): void {
  if (cacheLoaded) return;
  cacheLoaded = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.trim()) {
          memoryCache.set(k, v);
        }
      }
    }
  } catch {
    // Ignore corrupted cache
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePersistCache(): void {
  if (typeof window === 'undefined') return;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const entries = Array.from(memoryCache.entries()).slice(-MAX_CACHE_ENTRIES);
      const obj: Record<string, string> = {};
      for (const [k, v] of entries) {
        obj[k] = v;
      }
      window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore storage quota errors
    }
  }, 500);
}

function notifyListeners(): void {
  for (const fn of listeners) {
    fn();
  }
}

export function subscribeAutoTranslate(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Deterministic instant translation/cleanup for standard industrial phrases
 * (target shortfall reasons, units like "batang", and photo caption tags).
 */
export function normalizeIndustrialTextSync(raw: string, targetLang: AppLang): string {
  if (!raw) return '';
  let text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return '';

  // Fix common typos reported in manual Indonesian input
  const typoPairs: Array<[RegExp, string]> = [
    [/\binsoeksi\b/gi, 'inspeksi'],
    [/\bgrub\b/gi, 'grup'],
    [/\bmencapaui\b/gi, 'mencapai'],
    [/\burain\b/gi, 'uraian'],
    [/\bpengawasan\s+kualiatas\b/gi, 'pengawasan kualitas'],
    [/\bketerlamabatan\b/gi, 'keterlambatan'],
    [/\bpelanggran\b/gi, 'pelanggaran'],
    [/\bperstasi\b/gi, 'prestasi'],
    [/\bsekertaris\b/gi, 'Sekretaris'],
    [/\bsupervisior\b/gi, 'Supervisor'],
    [/\btidak\s+ad\b/gi, 'tidak ada'],
    [/\bbrifing\b/gi, 'briefing'],
    [/\bdi\s+haruskan\b/gi, 'diharuskan'],
    [/\bpencapian\b/gi, 'pencapaian'],
    [/\btidak\s+ada\s+hambatan\b/gi, 'Tidak ada hambatan'],
  ];
  for (const [re, replacement] of typoPairs) {
    text = text.replace(re, replacement);
  }

  if (targetLang !== 'zh') return text;

  const phraseReplacements: Array<[RegExp, string]> = [
    [/\[Cacat Tingkat Parah\]/gi, '[严重缺陷]'],
    [/\[Cacat Tingkat Menengah\]/gi, '[中等缺陷]'],
    [/\[Cacat Tingkat Ringan\]/gi, '[轻微缺陷]'],
    [/\[Sanksi Indisipliner\]/gi, '[违纪处分]'],
    [/\[Dokumentasi Evaluasi\]/gi, '[评估记录]'],
    [/\bBukti\s+Prestasi\b/gi, '表彰佐证'],
    [/\bBukti\s+Pelanggaran\b/gi, '违规佐证'],
    [/\bTarget Penerimaan\b/gi, '入库检验目标'],
    [/\bPenerimaan\b/gi, '入库检验'],
    [/\bBaja Export\b/gi, '出口钢材'],
    [/\bBaja Lebar\b/gi, '宽幅钢'],
    [/\bBaja Balok\b/gi, '型钢'],
    [/\bBaja Bulat\b/gi, '圆钢'],
    [/\bAktual\b/gi, '实际'],
    [/\bTarget\b/gi, '目标'],
    [/\bKurang\b/gi, '缺口'],
    [/\bBelum Mencapai Setengah Target\b/gi, '未达一半目标'],
    [/\bBelum Mencapai Target\b/gi, '未达标'],
    [/\bTidak Mencapai Target\b/gi, '未达标'],
    [/\bGrup\s*([ABC])\b/gi, '$1 组'],
    [/\bShift\s*Pagi\b/gi, '早班'],
    [/\bShift\s*Sore\b/gi, '中班'],
    [/\bShift\s*Malam\b/gi, '夜班'],
    [/\bMenghapus Data\b/gi, '删除数据'],
    [/\bMemperbarui\b/gi, '更新'],
    [/\bMenambah\b/gi, '新增'],
    [/\bMengunduh berkas\b/gi, '下载文件'],
    [/\bMengunggah\b/gi, '上传'],
    [/\bSinkronisasi Akses Login ID Karyawan\b/gi, '同步员工工号登录名单'],
    [/\bHapus dokumen\b/gi, '删除文件'],
    [/\bHapus\b/gi, '删除'],
    [/\btidak\s+ada\s+lokasi\s+di\s*GMI\b/gi, 'GMI 无可用场地'],
    [/\btidak\s+ada\s+lokasi\b/gi, '无可用场地'],
    [/\btidak\s+terdapat\s+lahan\s+kosong\b/gi, '无空余场地'],
    [/\blokasi\s+tidak\s+bisa\s+inspeksi\b/gi, '场地无法检验'],
    [/\blokasi\s+minim\b/gi, '场地不足'],
    [/\blokasi\s+padat\b/gi, '场地拥挤'],
    [/\bkondisi\s+pengapalan\b/gi, '装运状况'],
    [/\bkondisi\s+hujan\b/gi, '雨天'],
    [/\bcuaca\s+hujan\b/gi, '雨天'],
    [/\bcrane\s+rusak\b/gi, '吊车故障'],
    [/\barea\s+inspeksi\s+aman\b/gi, '检验区正常'],
    [/\btanpa\s+ada\s+pelanggaran\b/gi, '无违规'],
    [/\bbaja\s+tidak\s+ada\s+masuk\s+di\s+lokasi\b/gi, '现场无钢材入场'],
    [/\bmemberikan\s+pelatihan\s+ulang\b/gi, '安排重新培训'],
    [/\bbatang\b/gi, '支'],
    [/\bBTG\b/gi, '支'],
    [/\blembar\b/gi, '张'],
    [/\bton\b/gi, '吨'],
    [/\bPcs\b/gi, '件'],
  ];

  for (const [re, zh] of phraseReplacements) {
    text = text.replace(re, zh);
  }
  return text;
}

function shouldSendToAiTranslator(text: string, targetLang: AppLang): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 4 || trimmed.length > MAX_TEXT_LEN) return false;
  // Skip URLs or emails
  if (/^https?:\/\/\S+$/i.test(trimmed) || /^\S+@\S+\.\S+$/.test(trimmed)) return false;
  // Skip pure numbers, dates, times, punctuation, or percentages
  if (/^[\d\s./:,+\-_%()[\]#|]+$/.test(trimmed)) return false;
  // Skip single-token uppercase codes/IDs (e.g. INS-20261228-658, LPL-20261221-206, K1, HOLD, PENDING)
  if (!/\s/.test(trimmed) && /^[A-Z0-9._/\-#]+$/.test(trimmed)) return false;
  // Skip standalone status/group codes like "OK", "NG", "GRUP A", "GRUP B", "GRUP C"
  if (/^(OK|NG|HOLD|PENDING|OPEN|CLOSED|GRUP\s+[ABC]|SHIFT\s+\d)$/i.test(trimmed)) return false;
  // When target is Chinese and text is already purely Chinese with no Latin words (>=2 letters), skip
  if (targetLang === 'zh') {
    const hasLatin = /[a-zA-Z]{2,}/.test(trimmed);
    if (!hasLatin) return false;
  }
  return true;
}

function makeCacheKey(text: string, targetLang: AppLang): string {
  return `${targetLang}::${text.trim().slice(0, MAX_TEXT_LEN)}`;
}

export function getCachedTranslation(raw: string, targetLang: AppLang): string {
  loadCacheOnce();
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const key = makeCacheKey(trimmed, targetLang);
  const hit = memoryCache.get(key);
  if (hit) return hit;
  return normalizeIndustrialTextSync(trimmed, targetLang);
}

export function requestAutoTranslation(raw: string, targetLang: AppLang): void {
  if (translateEndpointDisabled) return;
  loadCacheOnce();
  const trimmed = (raw || '').trim();
  if (!shouldSendToAiTranslator(trimmed, targetLang)) return;

  const key = makeCacheKey(trimmed, targetLang);
  if (memoryCache.has(key) || inFlightKeys.has(key)) return;

  const failedAt = failedAtKeys.get(key);
  if (failedAt && Date.now() - failedAt < 180_000) return;

  if (pendingQueue.some((item) => item.key === key)) return;
  pendingQueue.push({ key, targetLang, text: trimmed });

  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushQueue();
    }, BATCH_DELAY_MS);
  }
}

function scheduleNextFlush(delayMs = 260): void {
  if (pendingQueue.length > 0 && activeRequests < MAX_CONCURRENT_REQUESTS && !flushTimer && !translateEndpointDisabled) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushQueue();
    }, delayMs);
  }
}

async function flushQueue(): Promise<void> {
  if (
    pendingQueue.length === 0 ||
    !authTokenProvider ||
    translateEndpointDisabled ||
    activeRequests >= MAX_CONCURRENT_REQUESTS
  ) {
    return;
  }

  // Group by targetLang and keep batches small & fast so Gemini responds well under timeout
  const firstItem = pendingQueue[0];
  const firstLang = firstItem.targetLang;
  const firstIsLong = firstItem.text.length >= LONG_TEXT_THRESHOLD;
  const batch: PendingItem[] = [];
  const rest: PendingItem[] = [];
  let totalChars = 0;

  for (const item of pendingQueue) {
    if (firstIsLong) {
      if (batch.length === 0 && item === firstItem) {
        batch.push(item);
      } else {
        rest.push(item);
      }
      continue;
    }

    const itemIsLong = item.text.length >= LONG_TEXT_THRESHOLD;
    if (
      !itemIsLong &&
      item.targetLang === firstLang &&
      batch.length < MAX_BATCH_SIZE &&
      totalChars + item.text.length <= MAX_BATCH_CHARS
    ) {
      batch.push(item);
      totalChars += item.text.length;
    } else {
      rest.push(item);
    }
  }
  pendingQueue = rest;

  if (batch.length === 0) return;

  activeRequests += 1;
  for (const item of batch) {
    inFlightKeys.add(item.key);
  }

  // Trigger another worker immediately if queue still has items and slot is free
  if (pendingQueue.length > 0 && activeRequests < MAX_CONCURRENT_REQUESTS) {
    scheduleNextFlush(80);
  }

  try {
    const token = await authTokenProvider();
    if (!token) {
      for (const item of batch) inFlightKeys.delete(item.key);
      return;
    }

    const controller = new AbortController();
    const abortTimer = setTimeout(() => controller.abort(), 42_000);
    let res: Response;
    try {
      res = await fetch('/api/ai/translate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          targetLang: firstLang,
          texts: batch.map((b) => b.text),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(abortTimer);
    }

    if (res.status === 404) {
      // Backend endpoint not deployed on this host yet — stop retrying this session
      translateEndpointDisabled = true;
      for (const item of batch) {
        inFlightKeys.delete(item.key);
      }
      return;
    }

    if (!res.ok) {
      const now = Date.now();
      for (const item of batch) {
        inFlightKeys.delete(item.key);
        failedAtKeys.set(item.key, now);
      }
      return;
    }

    const json = (await res.json()) as { results?: unknown };
    const results = Array.isArray(json?.results) ? json.results : [];
    let changed = false;

    batch.forEach((item, idx) => {
      inFlightKeys.delete(item.key);
      const val = typeof results[idx] === 'string' ? results[idx].trim() : '';
      if (val) {
        memoryCache.set(item.key, val);
        changed = true;
      } else {
        failedAtKeys.set(item.key, Date.now());
      }
    });

    if (changed) {
      schedulePersistCache();
      notifyListeners();
    }
  } catch {
    const now = Date.now();
    for (const item of batch) {
      inFlightKeys.delete(item.key);
      failedAtKeys.set(item.key, now);
    }
  } finally {
    activeRequests = Math.max(0, activeRequests - 1);
    scheduleNextFlush(260);
  }
}
