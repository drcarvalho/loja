import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

let cachedProducts = null;

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function getProducts() {
  if (cachedProducts) return cachedProducts;
  try {
    const raw = await readFile(join(process.cwd(), 'products.json'), 'utf-8');
    cachedProducts = JSON.parse(raw);
    return cachedProducts;
  } catch {
    return [];
  }
}

async function getStoreConfig() {
  try {
    const raw = await readFile(join(process.cwd(), 'store-config.json'), 'utf-8');
    return JSON.parse(raw);
  } catch {
    return { name: 'Loja Tetê', exchangeRate: 5.80, prices: { fan: 8.00 } };
  }
}

export default async function handler(req, res) {
  let id = req.query?.id;
  if (Array.isArray(id)) id = id[0];
  if (!id && req.url) {
    try {
      id = new URL(req.url, 'http://localhost').searchParams.get('id');
    } catch {
      id = '';
    }
  }
  id = String(id || '').trim();

  const proto = req.headers?.['x-forwarded-proto'] || 'https';
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || 'loja-tete.vercel.app';
  const origin = `${proto}://${host}`;

  const [products, cfg] = await Promise.all([getProducts(), getStoreConfig()]);
  const prod = id ? products.find(p => String(p.id) === id) : null;

  const storeName = cfg?.name || 'Loja Tetê';
  const rate = Number(cfg?.exchangeRate) || 5.80;
  const targetUrl = prod ? `/?produto=${encodeURIComponent(String(prod.id))}` : '/';

  let title = `${storeName} – Catálogo Premium`;
  let description = 'Camisas esportivas com frete grátis a partir de 5 peças e pedido direto no WhatsApp.';
  let ogImage = `${origin}/og-image.png`;

  if (prod) {
    const model = prod.model || prod.title || 'Camisa Esportiva';
    const typeKey = prod.item_type || 'fan';
    const usd = Number(cfg?.prices?.[typeKey] ?? prod.price_usd ?? prod.price ?? 8.00);
    const brl = (usd * rate).toFixed(2).replace('.', ',');
    title = `${model} — R$ ${brl} | ${storeName}`;
    description = `A partir de R$ ${brl} ($${usd.toFixed(2)} USD). Escolha tamanho, versão e personalização. Frete grátis a partir de 5 peças!`;
    if (prod.image) {
      ogImage = `${origin}/proxy-img?url=${encodeURIComponent(prod.image)}`;
    }
  }

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="${esc(storeName)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${esc(ogImage)}">
  <meta property="og:url" content="${esc(origin + targetUrl)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(ogImage)}">
  <meta http-equiv="refresh" content="0;url=${esc(targetUrl)}">
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</head>
<body>
  <p>Redirecionando para <a href="${esc(targetUrl)}">${esc(title)}</a>...</p>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(html);
}
