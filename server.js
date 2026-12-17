const express = require('express');
const cors = require('cors');
const { Readable } = require('stream');
const path = require('path');

const app = express();
app.use(cors({ exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length'] }));

const APPLE_HOST = 'itunes.apple.com';
const YT_HOST = 'www.youtube.com';
const YT_API_KEY = process.env.YT_API_KEY || ''; // ixtiyoriy, lekin eng ishonchli yo'l

const UZ_RU_TRENDS = [
  'Hamdam Sobirov',
  'Miyagi & Andy Panda',
  'Shohruhxon',
  'MACAN',
  'Jaloliddin Ahmadaliyev',
  'Xcho',
  'Ozoda Nursaidova',
  'Instasamka'
];

// ---------- Yordamchi funksiyalar ----------

async function fetchWithTimeout(url, options = {}, ms = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function itunesSearch(term, limit) {
  const url = `https://${APPLE_HOST}/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}`;
  const r = await fetchWithTimeout(url);
  if (!r.ok) throw new Error(`iTunes javobi: ${r.status}`);
  const j = await r.json();
  return j.results || [];
}

// ID: "Artist - Title" ni base64url qilamiz, shunda URL va HTML ichida xavfsiz (', ", /, ? belgilari muammo bermaydi)
function encodeId(text) {
  return Buffer.from(text, 'utf8').toString('base64url');
}

function decodeId(id) {
  if (id.includes(' ')) return id; // eski format: "Artist - Title"
  try {
    return Buffer.from(id, 'base64url').toString('utf8');
  } catch (_) {
    return '';
  }
}

const previewCache = new Map(); // id -> previewUrl

function mapTrack(item) {
  const durSec = Math.round((item.trackTimeMillis || 210000) / 1000);
  const id = encodeId(`${item.artistName} - ${item.trackName}`);
  if (item.previewUrl) previewCache.set(id, item.previewUrl);
  return {
    id,
    title: item.trackName || 'Musiqa',
    artist: item.artistName || 'Ijrochi',
    duration: `${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, '0')}`,
    cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : '',
    // DIQQAT: iTunes faqat 30 soniyalik preview beradi. To'liq qo'shiq uchun /yt-id ishlating.
    preview: item.previewUrl || ''
  };
}

// ---------- Routes ----------

// Ilovaning o'zi (public/index.html) shu serverdan https:// orqali beriladi.
// Shunda YouTube pleyer to'g'ri manzilni (referrer) ko'radi va xato 153 chiqmaydi.
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC v16', youtube: true });
});

// Trendlar keshi (10 daqiqa) - iTunes'ga ortiqcha so'rov yubormaslik uchun
let trendsCache = { time: 0, data: null };

app.get('/search', async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    const isDefault = !query || query.toLowerCase().includes('uzbek');

    if (isDefault) {
      if (trendsCache.data && Date.now() - trendsCache.time < 10 * 60 * 1000) {
        return res.json(trendsCache.data);
      }

      const groups = await Promise.all(
        UZ_RU_TRENDS.map(artist => itunesSearch(artist, 4).catch(() => []))
      );

      const merged = [];
      for (let i = 0; i < 4; i++) {
        for (const g of groups) {
          if (g[i]) merged.push(g[i]);
        }
      }

      const data = merged.map(mapTrack);
      if (data.length) trendsCache = { time: Date.now(), data };
      return res.json(data);
    }

    const results = await itunesSearch(query, 25);
    res.json(results.map(mapTrack));
  } catch (e) {
    console.error('/search xatosi:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ---------- Audio oqimi (ilova <audio src="/stream/:id"> va oflayn yuklash uchun) ----------

async function resolvePreview(id) {
  if (previewCache.has(id)) return previewCache.get(id);
  const text = decodeId(id);
  if (!text) return null;

  const results = await itunesSearch(text, 10);
  const norm = x => (x || '').toLowerCase().trim();
  const exact = results.find(r => norm(`${r.artistName} - ${r.trackName}`) === norm(text));
  const pick = exact || results.find(r => r.previewUrl);
  const url = (pick && pick.previewUrl) || null;
  if (url) previewCache.set(id, url);
  return url;
}

app.get('/stream/:id', async (req, res) => {
  try {
    const url = await resolvePreview(req.params.id);
    if (!url) return res.status(404).json({ error: "Qo'shiq topilmadi" });

    const host = new URL(url).hostname;
    if (!(host.endsWith('.apple.com') || host.endsWith('.mzstatic.com'))) {
      return res.status(502).json({ error: 'Noto\'g\'ri audio manba' });
    }

    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range; // seek (oldinga-orqaga surish) uchun
    const upstream = await fetchWithTimeout(url, { headers }, 15000);
    if (!upstream.ok) return res.status(502).json({ error: `Audio manba: ${upstream.status}` });

    res.status(upstream.status);
    res.set('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
    for (const h of ['content-length', 'content-range', 'accept-ranges']) {
      const v = upstream.headers.get(h);
      if (v) res.set(h, v);
    }
    res.set('Cache-Control', 'public, max-age=86400');

    const stream = Readable.fromWeb(upstream.body);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch (e) {
    console.error('/stream xatosi:', e.message);
    if (!res.headersSent) res.status(502).json({ error: e.message });
  }
});

// ---------- YouTube videoId (to'liq qo'shiq uchun) ----------

const ytCache = new Map(); // q -> [videoId, ...]

function parseDuration(text) {
  if (!text) return 0;
  return text.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

function collectVideoRenderers(node, out) {
  if (!node || typeof node !== 'object') return;
  if (node.videoRenderer && node.videoRenderer.videoId) out.push(node.videoRenderer);
  for (const key of Object.keys(node)) collectVideoRenderers(node[key], out);
}

// Rasmiy API: faqat saytga joylash (embed) mumkin bo'lgan videolarni qaytaradi
async function ytViaApi(q) {
  const url =
    'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoSyndicated=true&maxResults=5' +
    `&q=${encodeURIComponent(q)}&key=${YT_API_KEY}`;
  const r = await fetchWithTimeout(url);
  if (!r.ok) throw new Error(`YouTube API: ${r.status}`);
  const j = await r.json();
  return (j.items || []).map(i => i.id && i.id.videoId).filter(Boolean);
}

// Zaxira: YouTube qidiruv sahifasidan o'qish (embed mumkinligini bilib bo'lmaydi, shuning uchun bir nechta variant qaytaramiz)
async function ytViaScrape(q) {
  const url = `https://${YT_HOST}/results?search_query=${encodeURIComponent(q)}`;
  const r = await fetchWithTimeout(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
      Cookie: 'CONSENT=YES+1; SOCS=CAI'
    }
  });
  if (!r.ok) throw new Error(`YouTube sahifasi: ${r.status}`);
  const html = await r.text();

  const ids = [];
  const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/s);
  if (m) {
    try {
      const renderers = [];
      collectVideoRenderers(JSON.parse(m[1]), renderers);
      const items = renderers.map(v => ({
        id: v.videoId,
        d: parseDuration(v.lengthText && v.lengthText.simpleText)
      }));
      const isSong = v => v.d >= 60 && v.d <= 600; // 1-10 daqiqa
      for (const v of [...items.filter(isSong), ...items.filter(v => !isSong(v))]) {
        if (!ids.includes(v.id)) ids.push(v.id);
      }
    } catch (_) {
      /* zaxira usulga o'tamiz */
    }
  }

  if (!ids.length) {
    const fallback = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    if (fallback) ids.push(fallback[1]);
  }
  return ids.slice(0, 5);
}

app.get('/yt-id', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ videoId: null, candidates: [] });

  if (ytCache.has(q)) {
    const c = ytCache.get(q);
    return res.json({ videoId: c[0], candidates: c });
  }

  let ids = [];
  try {
    if (YT_API_KEY) {
      ids = await ytViaApi(`${q} official audio`).catch(e => {
        console.error('YouTube API xatosi:', e.message);
        return [];
      });
    }
    if (!ids.length) ids = await ytViaScrape(`${q} official audio`);
  } catch (e) {
    console.error('/yt-id xatosi:', e.message);
  }

  if (ids.length) {
    if (ytCache.size > 2000) ytCache.delete(ytCache.keys().next().value);
    ytCache.set(q, ids);
  }
  res.json({ videoId: ids[0] || null, candidates: ids });
});

// Kutilmagan xatolar serverni o'chirib qo'ymasligi uchun
process.on('unhandledRejection', err => console.error('unhandledRejection:', err));
process.on('uncaughtException', err => console.error('uncaughtException:', err));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Saidaxror Server v16 ishga tushdi (port ${PORT})`));
