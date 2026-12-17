const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

const APPLE_HOST = ['itunes', 'apple', 'com'].join('.');

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC API v11' });
});

app.get('/search', async (req, res) => {
  try {
    let query = (req.query.q || '').trim();
    if (!query || query.toLowerCase().includes('uzbek')) {
      query = 'Hamdam Sobirov';
    }

    const url = `https://${APPLE_HOST}/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=25`;
    const response = await fetch(url);
    const json = await response.json();

    const tracks = (json.results || [])
      .filter(item => item.previewUrl)
      .map(item => ({
        id: Buffer.from(item.previewUrl).toString('base64url'),
        title: item.trackName || 'Musiqa',
        artist: item.artistName || 'Ijrochi',
        duration: '0:30',
        cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : ''
      }));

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
app.listen(PORT, () => console.log('Saidaxror Server v11 ishga tushdi'));

