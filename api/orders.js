const REDIS_ORDERS_KEY = 'loja_tete:orders';
const MAX_ORDERS = 200;

function hasUpstash() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function redisCommand(commandArray) {
  const url = process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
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

function getBearerToken(req) {
  const auth = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'JSON inválido' });
      }
    }

    if (!body || !body.orderCode || !body.customerName) {
      return res.status(400).json({ error: 'Dados do pedido incompletos' });
    }

    const record = {
      orderCode: String(body.orderCode).slice(0, 24),
      createdAt: new Date().toISOString(),
      customerName: String(body.customerName).slice(0, 100),
      customerAddress: String(body.customerAddress || '').slice(0, 180),
      pieces: Number(body.pieces) || 0,
      subtotalUSD: Number(body.subtotalUSD) || 0,
      discountUSD: Number(body.discountUSD) || 0,
      couponCode: String(body.couponCode || '').slice(0, 32),
      shippingUSD: Number(body.shippingUSD) || 0,
      totalUSD: Number(body.totalUSD) || 0,
      totalBRL: Number(body.totalBRL) || 0,
      exchangeRate: Number(body.exchangeRate) || 0,
      channel: String(body.channel || 'whatsapp').slice(0, 20),
      itemsSummary: String(body.itemsSummary || '').slice(0, 600)
    };

    let savedCloud = false;
    if (hasUpstash()) {
      try {
        await redisCommand(['LPUSH', REDIS_ORDERS_KEY, JSON.stringify(record)]);
        await redisCommand(['LTRIM', REDIS_ORDERS_KEY, 0, MAX_ORDERS - 1]);
        savedCloud = true;
      } catch {
        // non-blocking
      }
    }

    // Optional Google Sheets / Zapier / Make webhook
    const webhookUrl = process.env.ORDERS_WEBHOOK_URL;
    if (webhookUrl && webhookUrl.startsWith('https://')) {
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(5000)
        });
      } catch {
        // non-blocking
      }
    }

    return res.status(200).json({ ok: true, savedCloud, orderCode: record.orderCode });
  }

  if (req.method === 'GET') {
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      return res.status(200).json({ cloudEnabled: false, orders: [] });
    }
    const token = getBearerToken(req);
    if (!token || token !== adminPassword) {
      return res.status(401).json({ error: 'Senha de administrador inválida.' });
    }
    if (!hasUpstash()) {
      return res.status(200).json({ cloudEnabled: false, orders: [] });
    }

    try {
      const data = await redisCommand(['LRANGE', REDIS_ORDERS_KEY, 0, 99]);
      const list = Array.isArray(data?.result)
        ? data.result.map(raw => {
            try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
          }).filter(Boolean)
        : [];
      return res.status(200).json({ cloudEnabled: true, orders: list });
    } catch {
      return res.status(502).json({ error: 'Falha ao consultar pedidos na nuvem.' });
    }
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  return res.status(405).json({ error: 'Method Not Allowed' });
}
