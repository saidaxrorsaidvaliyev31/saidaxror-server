const express = require('express');
const cors = require('cors');
const YouTube = require('youtube-sr').default;
const ytdl = require('@distube/ytdl-core');

const app = express();
app.use(cors());

app.get('/search', async (req, res) => {
  try {
    const query = req.query.q || 'Uzbekistan top hits';
    const videos = await YouTube.search(query, { limit: 25, type: 'video' });
    const tracks = videos.map(v => ({
      id: v.id,
      title: v.title,
      artist: v.channel ? v.channel.name : 'Music',
      duration: v.durationFormatted || '',
      cover: v.thumbnail ? v.thumbnail.url : ''
    }));
    res.json(tracks);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', async (req, res) => {
  try {
    const url = `https://youtube.com{req.params.id}`;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Access-Control-Allow-Origin', '*');
    ytdl(url, {
      filter: 'audioonly',
      quality: 'highestaudio',
      highWaterMark: 1 << 25
    }).pipe(res);
  } catch (e) {
    res.status(500).send('Stream error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v2 ishga tushdi'));
