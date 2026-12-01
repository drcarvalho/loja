const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function decodeEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseAlbumImages(html) {
  const images = [];
  const seen = new Set();

  // Priority: high-res / medium Yupoo photo URLs inside album containers
  const imgRegex = /(?:data-origin-src|data-src|src)="((?:https?:)?\/\/photo\.yupoo\.com\/[^"]+)"/gi;
  let match;
  while ((match = imgRegex.exec(html)) !== null) {
    let url = decodeEntities(match[1]);
    if (url.startsWith('//')) url = `https:${url}`;

    // Skip tiny avatars / icons
    if (/avatar|logo|icon|placeholder/i.test(url)) continue;

    // Normalize small/square thumbs to medium for sharper gallery viewing
    const normalized = url.replace(/\/(?:square|small)\.(jpg|jpeg|png|webp)$/i, '/medium.$1');
    const dedupKey = normalized.split('?')[0].toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    images.push(normalized);

    if (images.length >= 20) break;
  }

  return images;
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

  let albumUrl = req.query?.url;
  if (Array.isArray(albumUrl)) albumUrl = albumUrl[0];
  if (!albumUrl && req.url) {
    try {
      albumUrl = new URL(req.url, 'http://localhost').searchParams.get('url');
    } catch {
      albumUrl = null;
    }
  }

  if (!albumUrl || typeof albumUrl !== 'string') {
    return res.status(400).json({ error: "Missing 'url' query parameter" });
  }

  let parsed;
  try {
    parsed = new URL(albumUrl);
  } catch {
    return res.status(400).json({ error: 'URL inválida' });
  }

  const host = parsed.hostname.toLowerCase();
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !(host === 'yupoo.com' || host.endsWith('.yupoo.com'))) {
    return res.status(400).json({ error: 'Domínio não permitido' });
  }

  try {
    const response = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': 'https://wanfing.x.yupoo.com/',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: `Upstream returned ${response.status}` });
    }

    const html = await response.text();
    const images = parseAlbumImages(html);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json({ images });
  } catch {
    return res.status(502).json({ error: 'Failed to fetch album gallery' });
  }
}
