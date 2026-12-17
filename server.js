const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

const PIPED_INSTANCES = [
  'https://kavin.rocks',
  'https://adminforge.de',
  'https://piped.yt',
  'https://nosebs.ru'
];

async function fetchFromPiped(path) {
  for (const base of PIPED_INSTANCES) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${base}${path}`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) return await res.json();
    } catch (_) {}
  }
  throw new Error('Barcha audio serverlar band');
}

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC v9' });
});

app.get('/search', async (req, res) => {
  try {
    let query = (req.query.q || '').trim();
    if (!query || query.toLowerCase().includes('uzbek')) {
      query = 'Hamdam Sobirov yangi uzbek xit 2026';
    }

    const data = await fetchFromPiped(`/search?q=${encodeURIComponent(query)}&filter=music_songs`);
    const items = data.items || [];

    const tracks = items
      .filter(v => v.url && v.duration > 60 && v.duration < 600)
      .slice(0, 25)
      .map(v => {
        const id = v.url.split('v=')[1] || v.url.split('/').pop();
        const mins = Math.floor(v.duration / 60);
        const secs = String(v.duration % 60).padStart(2, '0');
        return {
          id,
          title: v.title || 'Musiqa',
          artist: v.uploaderName || 'Ijrochi',
          duration: `${mins}:${secs}`,
          cover: v.thumbnail || ''
        };
      });

    res.json(tracks);
  } catch (e) {
    console.error('Search error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', async (req, res) => {
  try {
    const data = await fetchFromPiped(`/streams/${req.params.id}`);
    const audioStreams = (data.audioStreams || []).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

    if (!audioStreams.length || !audioStreams[0].url) {
      return res.status(404).send('Audio topilmadi');
    }

    res.redirect(302, audioStreams[0].url);
  } catch (e) {
    console.error('Stream error:', e.message);
    res.status(500).send('Stream error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v9 ishga tushdi'));
