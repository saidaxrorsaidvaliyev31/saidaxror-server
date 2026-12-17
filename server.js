const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

const SAAVN_HOST = ['saavn', 'dev'].join('.');

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC FULL MP3 v10' });
});

app.get('/search', async (req, res) => {
  try {
    let query = (req.query.q || '').trim();
    if (!query || query.toLowerCase().includes('uzbek')) {
      query = 'Hamdam Sobirov';
    }

    const endpoint = `https://${SAAVN_HOST}/api/search/songs?query=${encodeURIComponent(query)}&limit=25`;
    const response = await fetch(endpoint);
    const json = await response.json();

    const results = (json.data && json.data.results) ? json.data.results : [];

    const tracks = results
      .filter(item => item.downloadUrl && item.downloadUrl.length > 0)
      .map(item => {
        const bestAudio = item.downloadUrl[item.downloadUrl.length - 1].url;
        const bestImg = item.image && item.image.length ? item.image[item.image.length - 1].url : '';
        const dur = Number(item.duration) || 0;
        const mins = Math.floor(dur / 60);
        const secs = String(dur % 60).padStart(2, '0');

        return {
          id: Buffer.from(bestAudio).toString('base64url'),
          title: item.name ? item.name.replace(/&quot;/g, '"') : 'Musiqa',
          artist: item.artists && item.artists.primary && item.artists.primary.length
            ? item.artists.primary.map(a => a.name).join(', ')
            : 'Ijrochi',
          duration: `${mins}:${secs}`,
          cover: bestImg
        };
      });

    res.json(tracks);
  } catch (e) {
    console.error('Search error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', (req, res) => {
  try {
    const audioUrl = Buffer.from(req.params.id, 'base64url').toString('utf8');
    if (!audioUrl.startsWith('http')) {
      return res.status(400).send('Noto‘g‘ri havola');
    }
    res.redirect(302, audioUrl);
  } catch (e) {
    res.status(500).send('Stream error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v10 (Full MP3) ishga tushdi'));
