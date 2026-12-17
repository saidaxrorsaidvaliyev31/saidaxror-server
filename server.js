const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

const HOST = ['api', 'deezer', 'com'].join('.');

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC API v6' });
});

app.get('/search', async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    const isDefault = !query || query.toLowerCase().includes('uzbek');

    const endpoint = isDefault
      ? `https://${HOST}/chart/0/tracks?limit=25`
      : `https://${HOST}/search?q=${encodeURIComponent(query)}&limit=25`;

    const response = await fetch(endpoint);
    const json = await response.json();

    const tracks = (json.data || [])
      .filter(item => item.preview)
      .map(item => ({
        id: item.id,
        title: item.title,
        artist: item.artist ? item.artist.name : 'Artist',
        duration: '0:30',
        cover: item.album ? (item.album.cover_big || item.album.cover_medium) : ''
      }));

    res.json(tracks);
  } catch (e) {
    console.error('Search error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', async (req, res) => {
  try {
    const response = await fetch(`https://${HOST}/track/${req.params.id}`);
    const track = await response.json();

    if (!track.preview) {
      return res.status(404).send('Audio topilmadi');
    }

    res.redirect(302, track.preview);
  } catch (e) {
    console.error('Stream error:', e);
    res.status(500).send('Stream error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v6 ishga tushdi'));
