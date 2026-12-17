const express = require('express');
const cors = require('cors');
const play = require('play-dl');

const app = express();
app.use(cors());

app.get('/search', async (req, res) => {
  try {
    const query = req.query.q || 'Uzbekistan top hits';
    const results = await play.search(query, { limit: 20, source: { youtube: 'video' } });
    const tracks = results.map(v => ({
      id: v.id,
      title: v.title,
      artist: v.channel ? v.channel.name : 'YouTube Music',
      duration: v.durationRaw,
      cover: v.thumbnails && v.thumbnails.length > 0 ? v.thumbnails[v.thumbnails.length - 1].url : ''
    }));
    res.json(tracks);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', async (req, res) => {
  try {
    const url = `https://youtube.com{req.params.id}`;
    const stream = await play.stream(url);
    res.setHeader('Content-Type', 'audio/mpeg');
    stream.stream.pipe(res);
  } catch (e) {
    res.status(500).send('Stream error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server ishga tushdi'));
