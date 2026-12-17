const express = require('express');
const cors = require('cors');
const { Innertube, UniversalCache } = require('youtubei.js');

const app = express();
app.use(cors());

let yt = null;
async function getYT() {
  if (!yt) {
    yt = await Innertube.create({
      cache: new UniversalCache(false),
      generate_session_locally: true,
      client_type: 'ANDROID'
    });
  }
  return yt;
}

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC v8' });
});

app.get('/search', async (req, res) => {
  try {
    let query = (req.query.q || '').trim();
    if (!query || query.toLowerCase().includes('uzbek')) {
      query = 'Yangi uzbek xit qoshiqlar 2026 Hamdam Sobirov Shohruhxon';
    }

    const client = await getYT();
    const search = await client.search(query, { type: 'video' });

    const tracks = (search.videos || [])
      .filter(v => v.id && v.duration && v.duration.seconds > 60 && v.duration.seconds < 600)
      .slice(0, 25)
      .map(v => ({
        id: v.id,
        title: v.title ? v.title.toString() : 'Musiqa',
        artist: v.author ? v.author.name : 'Ijrochi',
        duration: v.duration ? v.duration.text : '',
        cover: v.thumbnails && v.thumbnails.length ? v.thumbnails[0].url : ''
      }));

    res.json(tracks);
  } catch (e) {
    console.error('Search error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', async (req, res) => {
  try {
    const client = await getYT();
    const stream = await client.download(req.params.id, {
      type: 'audio',
      quality: 'best',
      format: 'mp4'
    });

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'audio/mp4');

    const reader = stream.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
    res.end();
  } catch (e) {
    console.error('Stream error:', e.message);
    if (!res.headersSent) {
      res.status(500).send('Stream error: ' + e.message);
    }
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v8 ishga tushdi'));
