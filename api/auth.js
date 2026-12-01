import {
  getAdminCredentials,
  safeEqual,
  signSessionToken,
  verifySessionToken,
  extractBearerToken
} from './_auth.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const creds = getAdminCredentials();

  if (req.method === 'GET') {
    if (!creds.configured) {
      return res.status(200).json({ authenticated: false, configured: false });
    }
    const token = extractBearerToken(req);
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(200).json({ authenticated: false, configured: true });
    }
    return res.status(200).json({
      authenticated: true,
      configured: true,
      user: session.sub,
      exp: session.exp || null
    });
  }

  if (req.method === 'POST') {
    if (!creds.configured) {
      return res.status(503).json({
        error: 'Configure ADMIN_USER e ADMIN_PASSWORD nas Environment Variables da Vercel para ativar o login do Painel Admin.'
      });
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'JSON inválido.' });
      }
    }

    const username = String(body?.username || '').trim();
    const password = String(body?.password || '').trim();

    if (!username || !password) {
      return res.status(400).json({ error: 'Informe usuário e senha.' });
    }

    const userOk = safeEqual(username.toLowerCase(), creds.user.toLowerCase());
    const passOk = safeEqual(password, creds.password);

    if (!userOk || !passOk) {
      return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
    }

    const token = signSessionToken(creds.user);
    return res.status(200).json({
      ok: true,
      token,
      user: creds.user,
      expiresInHours: 12
    });
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  return res.status(405).json({ error: 'Method Not Allowed' });
}
