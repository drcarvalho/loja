const DEFAULT_SPREAD = 0.25;
const FALLBACK_RATE = 5.80;

async function fetchFromAwesomeApi() {
  const res = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL', {
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) throw new Error(`AwesomeAPI ${res.status}`);
  const data = await res.json();
  const bid = parseFloat(data?.USDBRL?.bid);
  if (!Number.isFinite(bid) || bid <= 0) throw new Error('Invalid AwesomeAPI bid');
  return { baseRate: bid, source: 'awesomeapi' };
}

async function fetchFromFrankfurter() {
  const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=BRL', {
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) throw new Error(`Frankfurter ${res.status}`);
  const data = await res.json();
  const brl = parseFloat(data?.rates?.BRL);
  if (!Number.isFinite(brl) || brl <= 0) throw new Error('Invalid Frankfurter rate');
  return { baseRate: brl, source: 'frankfurter' };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // Permite fixar a cotação diretamente pela variável de ambiente FIXED_RATE na Vercel
  const fixedEnv = parseFloat(process.env.FIXED_RATE ?? '');
  if (Number.isFinite(fixedEnv) && fixedEnv > 1) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json({
      rate: Number(fixedEnv.toFixed(2)),
      baseRate: Number(fixedEnv.toFixed(4)),
      spread: 0,
      source: 'fixed-env',
      updatedAt: new Date().toISOString()
    });
  }

  let querySpread = req.query?.spread;
  if (Array.isArray(querySpread)) querySpread = querySpread[0];
  if (!querySpread && req.url) {
    try {
      querySpread = new URL(req.url, 'http://localhost').searchParams.get('spread');
    } catch {
      querySpread = null;
    }
  }

  const parsedQuerySpread = querySpread !== null && querySpread !== undefined && querySpread !== ''
    ? parseFloat(querySpread)
    : NaN;
  const envSpread = parseFloat(process.env.RATE_SPREAD ?? String(DEFAULT_SPREAD));

  let spread = DEFAULT_SPREAD;
  if (Number.isFinite(parsedQuerySpread) && parsedQuerySpread >= 0 && parsedQuerySpread <= 5) {
    spread = parsedQuerySpread;
  } else if (Number.isFinite(envSpread) && envSpread >= 0 && envSpread <= 5) {
    spread = envSpread;
  }

  let result = null;
  try {
    result = await fetchFromAwesomeApi();
  } catch {
    try {
      result = await fetchFromFrankfurter();
    } catch {
      result = null;
    }
  }

  const baseRate = result ? result.baseRate : FALLBACK_RATE;
  const finalRate = result ? Number((baseRate + spread).toFixed(2)) : FALLBACK_RATE;

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400');
  res.setHeader('Access-Control-Allow-Origin', '*');

  return res.status(200).json({
    rate: finalRate,
    baseRate: Number(baseRate.toFixed(4)),
    spread: Number(spread.toFixed(2)),
    source: result ? result.source : 'fallback',
    updatedAt: new Date().toISOString()
  });
}
