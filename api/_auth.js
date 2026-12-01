import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'lt_admin_session';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_SEC = 15 * 60; // 15 minutos

export function getAdminCredentials() {
  const user = (process.env.ADMIN_USER || 'admin').trim();
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  const secret = (process.env.ADMIN_SESSION_SECRET || password || '').trim();
  return { user, password, secret, configured: Boolean(password) };
}

export function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSessionToken(username) {
  const { secret } = getAdminCredentials();
  if (!secret) return null;
  const payload = {
    sub: username,
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token) {
  const { secret, password } = getAdminCredentials();
  if (!token || typeof token !== 'string' || !secret) return null;

  if (password && safeEqual(token, password)) {
    return { sub: getAdminCredentials().user, legacy: true };
  }

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || typeof payload.exp !== 'number' || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const map = {};
  if (!header || typeof header !== 'string') return map;
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      map[k] = decodeURIComponent(v);
    }
  });
  return map;
}

export function extractAuthToken(req) {
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  return '';
}

export function buildSessionCookie(token, maxAgeSec = 12 * 3600) {
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSec}`
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}

export function requireAdminAuth(req) {
  const creds = getAdminCredentials();
  if (!creds.configured) {
    return {
      ok: false,
      status: 503,
      error: 'Configure ADMIN_USER e ADMIN_PASSWORD nas Environment Variables da Vercel para ativar o Painel Admin.'
    };
  }
  const token = extractAuthToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    return { ok: false, status: 401, error: 'Sessão expirada ou credenciais inválidas. Faça login novamente.' };
  }
  return { ok: true, session };
}

// === Rate Limiting via Upstash Redis (proteção contra força bruta) ===
function getRedisRest() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  return { url, token, enabled: Boolean(url && token) };
}

async function redisCmd(cmd) {
  const { url, token } = getRedisRest();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(4000)
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return res.json();
}

export function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || '';
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return 'unknown';
}

export async function checkLoginRateLimit(ip) {
  const { enabled } = getRedisRest();
  if (!enabled) return { blocked: false, retryAfter: 0 };
  const key = `loja_tete:rl:login:${ip}`;
  try {
    const data = await redisCmd(['GET', key]);
    const attempts = parseInt(data?.result || '0', 10) || 0;
    if (attempts >= RATE_LIMIT_MAX) {
      const ttlData = await redisCmd(['TTL', key]);
      const retryAfter = Math.max(60, parseInt(ttlData?.result || String(RATE_LIMIT_WINDOW_SEC), 10) || RATE_LIMIT_WINDOW_SEC);
      return { blocked: true, retryAfter };
    }
  } catch {
    // fail-open if Redis transient error
  }
  return { blocked: false, retryAfter: 0 };
}

export async function recordFailedLogin(ip) {
  const { enabled } = getRedisRest();
  if (!enabled) return;
  const key = `loja_tete:rl:login:${ip}`;
  try {
    const inc = await redisCmd(['INCR', key]);
    if (Number(inc?.result) === 1) {
      await redisCmd(['EXPIRE', key, RATE_LIMIT_WINDOW_SEC]);
    }
  } catch {
    // ignore
  }
}

export async function clearFailedLogin(ip) {
  const { enabled } = getRedisRest();
  if (!enabled) return;
  try {
    await redisCmd(['DEL', `loja_tete:rl:login:${ip}`]);
  } catch {
    // ignore
  }
}
