const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    return res.status(204).end();
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD, OPTIONS');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  let url = req.query?.url;
  if (Array.isArray(url)) url = url[0];

  if (!url && req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      url = parsed.searchParams.get('url');
    } catch {
      // handled below
    }
  }

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: "Missing 'url' query parameter" });
  }

  // Allow only HTTP(S) images from approved Yupoo domains
  let urlObj;
  try {
    urlObj = new URL(url);
  } catch {
    return res.status(400).json({ error: 'URL inválida' });
  }

  const hostname = urlObj.hostname.toLowerCase();
  const isAllowedProtocol = urlObj.protocol === 'https:' || urlObj.protocol === 'http:';
  const isAllowedDomain = hostname === 'yupoo.com' || hostname.endsWith('.yupoo.com');

  if (!isAllowedProtocol || !isAllowedDomain) {
    return res.status(400).json({ error: 'Domínio não permitido' });
  }

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Referer': 'https://wanfing.x.yupoo.com/'
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(urlObj.toString(), {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(10000)
      });

      if (!response.ok) {
        return res.status(response.status).json({ error: `Upstream returned ${response.status}` });
      }

      const rawType = (response.headers.get('content-type') || 'image/jpeg')
        .split(';')[0]
        .trim()
        .toLowerCase();

      if (!rawType.startsWith('image/') || rawType === 'image/svg+xml') {
        return res.status(415).json({ error: 'Unsupported media type' });
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      if (contentLength > MAX_IMAGE_BYTES) {
        return res.status(413).json({ error: 'Image too large' });
      }

      res.setHeader('Content-Type', rawType);
      res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400');
      res.setHeader('Access-Control-Allow-Origin', '*');

      if (req.method === 'HEAD') {
        if (contentLength) res.setHeader('Content-Length', String(contentLength));
        return res.status(200).end();
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length > MAX_IMAGE_BYTES) {
        return res.status(413).json({ error: 'Image too large' });
      }

      return res.status(200).send(buffer);
    } catch {
      // retry once on transient upstream error
    }
  }

  return res.status(502).json({ error: 'Failed to proxy image' });
}
