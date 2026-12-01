import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getAdminCredentials, requireAdminAuth } from './_auth.js';

const REDIS_KEY = 'loja_tete:store_config';

function getRedisRestConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  return { url: url.replace(/\/$/, ''), token };
}

function hasUpstash() {
  const { url, token } = getRedisRestConfig();
  return Boolean(url && token);
}

async function redisCommand(commandArray) {
  const { url, token } = getRedisRestConfig();
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArray),
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) throw new Error(`Upstash ${res.status}`);
  return res.json();
}

async function readStaticConfig() {
  try {
    const filePath = join(process.cwd(), 'store-config.json');
    const raw = await readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    const cloudEnabled = hasUpstash();
    const creds = getAdminCredentials();
    let config = null;
    let source = 'static';

    if (cloudEnabled) {
      try {
        const data = await redisCommand(['GET', REDIS_KEY]);
        if (data?.result) {
          config = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
          source = 'cloud';
        }
      } catch {
        // fallback to static
      }
    }

    if (!config) {
      config = await readStaticConfig();
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).json({
      cloudEnabled,
      passwordProtected: creds.configured,
      source,
      config
    });
  }

  if (req.method === 'POST') {
    const auth = requireAdminAuth(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    if (!hasUpstash()) {
      return res.status(503).json({
        error: 'Configure UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN na Vercel (plano gratuito) para salvar na nuvem, ou use o botão Baixar store-config.json.'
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

    const payload = body?.config || body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Configuração ausente.' });
    }

    try {
      await redisCommand(['SET', REDIS_KEY, JSON.stringify(payload)]);
      return res.status(200).json({ ok: true, source: 'cloud', updatedAt: new Date().toISOString() });
    } catch {
      return res.status(502).json({ error: 'Falha ao gravar configuração na nuvem.' });
    }
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  return res.status(405).json({ error: 'Method Not Allowed' });
}
