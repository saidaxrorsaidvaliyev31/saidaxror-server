const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

const AUDIUS_HOST = 'https://' + 'api.audius.co';

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC API v3' });
});

app.get('/search', async (req, res) => {
  try {
    const query = req.query.q || 'Uzbekistan';
    const response = await fetch(
      `${AUDIUS_HOST}/v1/tracks/search?query=${encodeURIComponent(query)}&limit=25&app_name=SAIDAXROR_MUSIC`
    );
    const json = await response.json();

    const tracks = (json.data || []).map(item => ({
      id: item.id,
      title: item.title,
      artist: item.user ? item.user.name : 'Artist',
      duration: item.duration ? `${Math.floor(item.duration / 60)}:${String(item.duration % 60).padStart(2, '0')}` : '',
      cover: item.artwork ? (item.artwork['480x480'] || item.artwork['150x150']) : ''
    }));

    res.json(tracks);
  } catch (e) {
    console.error('Search error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', async (req, res) => {
  try {
    const streamUrl = `${AUDIUS_HOST}/v1/tracks/${req.params.id}/stream?app_name=SAIDAXROR_MUSIC`;
    res.redirect(302, streamUrl);
  } catch (e) {
    console.error('Stream error:', e);
    res.status(500).send('Stream error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v3 ishga tushdi'));
