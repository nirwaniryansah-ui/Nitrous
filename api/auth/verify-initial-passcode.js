import crypto from 'crypto';

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_ATTEMPTS = 15;
const rateBuckets = new Map();

function checkRateLimit(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const key =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.socket?.remoteAddress ||
    'unknown';
  const now = Date.now();
  const fresh = (rateBuckets.get(key) || []).filter((ts) => ts > now - RATE_WINDOW_MS);
  if (fresh.length >= RATE_MAX_ATTEMPTS) return false;
  fresh.push(now);
  rateBuckets.set(key, fresh);
  return true;
}

function timingSafeTextEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export default function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Gunakan metode POST.' });
  }
  if (!checkRateLimit(req)) {
    return res.status(429).json({
      error: 'Terlalu banyak percobaan aktivasi. Silakan tunggu 1 menit lalu coba lagi.',
    });
  }

  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  if (rawPassword.length < 6) {
    return res.status(400).json({ error: 'Sandi minimal terdiri dari 6 karakter.' });
  }

  const configuredPasscode = (process.env.EMPLOYEE_DEFAULT_PASSWORD || '').trim();
  if (!configuredPasscode) {
    return res.status(200).json({ ok: true, mode: 'first_claim' });
  }

  if (!timingSafeTextEqual(rawPassword, configuredPasscode)) {
    return res.status(401).json({
      error: 'Sandi awal aktivasi tidak sesuai. Gunakan sandi standar perusahaan atau hubungi Admin.',
    });
  }

  return res.status(200).json({ ok: true, mode: 'default_passcode' });
}
