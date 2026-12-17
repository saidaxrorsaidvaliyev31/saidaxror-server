const express = require('express');
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

const APPLE_HOST = ['itunes', 'apple', 'com'].join('.');
const YT_HOST = ['www', 'youtube', 'com'].join('.');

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

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC v15' });
});

app.get('/search', async (req, res) => {
  try {
    let query = (req.query.q || '').trim();
    const isDefault = !query || query.toLowerCase().includes('uzbek');

    if (isDefault) {
      const groups = await Promise.all(
        UZ_RU_TRENDS.map(artist =>
          fetch(`https://${APPLE_HOST}/search?term=${encodeURIComponent(artist)}&media=music&entity=song&limit=4`)
            .then(r => r.json())
            .then(j => j.results || [])
            .catch(() => [])
        )
      );

      const merged = [];
      for (let i = 0; i < 4; i++) {
        for (const g of groups) {
          if (g[i]) merged.push(g[i]);
        }
      }

      return res.json(
        merged.map(item => {
          const durSec = Math.round((item.trackTimeMillis || 210000) / 1000);
          return {
            id: `${item.artistName} - ${item.trackName}`,
            title: item.trackName || 'Musiqa',
            artist: item.artistName || 'Ijrochi',
            duration: `${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, '0')}`,
            cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : '',
            preview: item.previewUrl || ''
          };
        })
      );
    }

    const response = await fetch(
      `https://${APPLE_HOST}/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=25`
    );
    const json = await response.json();

    const tracks = (json.results || []).map(item => {
      const durSec = Math.round((item.trackTimeMillis || 210000) / 1000);
      return {
        id: `${item.artistName} - ${item.trackName}`,
        title: item.trackName || 'Musiqa',
        artist: item.artistName || 'Ijrochi',
        duration: `${Math.floor(durSec / 60)}:${String(durSec % 60).padStart(2, '0')}`,
        cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : '',
        preview: item.previewUrl || ''
      };
    });

    res.json(tracks);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/yt-id', async (req, res) => {
  try {
    const q = req.query.q || '';
    const html = await fetch(`https://${YT_HOST}/results?search_query=${encodeURIComponent(q + ' official audio')}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    }).then(r => r.text());

    const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    res.json({ videoId: match ? match[1] : null });
  } catch (e) {
    res.json({ videoId: null });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v15 ishga tushdi'));
