import crypto from 'node:crypto';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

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

  // Compatibilidade: aceita também a senha direta caso usada por automações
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

export function extractBearerToken(req) {
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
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
  const token = extractBearerToken(req);
  const session = verifySessionToken(token);
  if (!session) {
    return { ok: false, status: 401, error: 'Sessão expirada ou credenciais inválidas. Faça login novamente.' };
  }
  return { ok: true, session };
}
