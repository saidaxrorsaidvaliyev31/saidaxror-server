const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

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

function mapTrack(item) {
  const durSec = Math.round((item.trackTimeMillis || 210000) / 1000);
  return {
    id: `${item.artistName} - ${item.trackName}`,
    title: item.trackName || 'Musiqa',
    artist: item.artistName || 'Ijrochi',
    duration: `${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, '0')}`,
    cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : '',
    // DIQQAT: iTunes faqat 30 soniyalik preview beradi. To'liq qo'shiq uchun /yt-id ishlating.
    preview: item.previewUrl || ''
  };
}

// ---------- Routes ----------

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC v15' });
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

// ---------- YouTube videoId ----------

const ytCache = new Map(); // q -> videoId

function parseDuration(text) {
  if (!text) return 0;
  return text.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

function collectVideoRenderers(node, out) {
  if (!node || typeof node !== 'object') return;
  if (node.videoRenderer && node.videoRenderer.videoId) out.push(node.videoRenderer);
  for (const key of Object.keys(node)) collectVideoRenderers(node[key], out);
}

async function ytViaApi(q) {
  const url =
    'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=1' +
    `&q=${encodeURIComponent(q)}&key=${YT_API_KEY}`;
  const r = await fetchWithTimeout(url);
  if (!r.ok) throw new Error(`YouTube API: ${r.status}`);
  const j = await r.json();
  return (j.items && j.items[0] && j.items[0].id && j.items[0].id.videoId) || null;
}

async function ytViaScrape(q) {
  const url = `https://${YT_HOST}/results?search_query=${encodeURIComponent(q)}`;
  const r = await fetchWithTimeout(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
      // Yevropa/consent sahifasiga tushib qolmaslik uchun
      Cookie: 'CONSENT=YES+1; SOCS=CAI'
    }
  });
  if (!r.ok) throw new Error(`YouTube sahifasi: ${r.status}`);
  const html = await r.text();

  // 1) ytInitialData ichidan haqiqiy video natijalarini olish (reklama/shorts emas)
  const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/s);
  if (m) {
    try {
      const renderers = [];
      collectVideoRenderers(JSON.parse(m[1]), renderers);
      const songLike = renderers.find(v => {
        const d = parseDuration(v.lengthText && v.lengthText.simpleText);
        return d >= 60 && d <= 600; // 1-10 daqiqa oralig'i
      });
      const pick = songLike || renderers[0];
      if (pick) return pick.videoId;
    } catch (_) {
      /* quyidagi zaxira usulga o'tamiz */
    }
  }

  // 2) Zaxira: birinchi videoId
  const fallback = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
  return fallback ? fallback[1] : null;
}

app.get('/yt-id', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ videoId: null });

  if (ytCache.has(q)) return res.json({ videoId: ytCache.get(q) });

  let videoId = null;
  try {
    if (YT_API_KEY) {
      videoId = await ytViaApi(`${q} official audio`).catch(e => {
        console.error('YouTube API xatosi:', e.message);
        return null;
      });
    }
    if (!videoId) {
      videoId = await ytViaScrape(`${q} official audio`);
    }
  } catch (e) {
    console.error('/yt-id xatosi:', e.message);
  }

  if (videoId) ytCache.set(q, videoId);
  res.json({ videoId });
});

// Kutilmagan xatolar serverni o'chirib qo'ymasligi uchun
process.on('unhandledRejection', err => console.error('unhandledRejection:', err));
process.on('uncaughtException', err => console.error('uncaughtException:', err));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Saidaxror Server v15 ishga tushdi (port ${PORT})`));
