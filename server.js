const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());

const APPLE_HOST = ['itunes', 'apple', 'com'].join('.');
const INVIDIOUS_NODES = [
  ['inv', 'nadeko', 'net'].join('.'),
  ['invidious', 'nerdvpn', 'de'].join('.'),
  ['yt', 'artemislena', 'eu'].join('.')
];

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'SAIDAXROR MUSIC HYBRID FULL v12' });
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
      .map(item => {
        const durSec = Math.round((item.trackTimeMillis || 180000) / 1000);
        const mins = Math.floor(durSec / 60);
        const secs = String(durSec % 60).padStart(2, '0');
        const payload = JSON.stringify({
          q: `${item.artistName} - ${item.trackName}`,
          fb: item.previewUrl
        });

        return {
          id: Buffer.from(payload).toString('base64url'),
          title: item.trackName || 'Musiqa',
          artist: item.artistName || 'Ijrochi',
          duration: `${mins}:${secs}`,
          cover: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : ''
        };
      });

    res.json(tracks);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/stream/:id', async (req, res) => {
  let fallbackUrl = '';
  try {
    const data = JSON.parse(Buffer.from(req.params.id, 'base64url').toString('utf8'));
    fallbackUrl = data.fb;

    for (const host of INVIDIOUS_NODES) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 3500);
        const sRes = await fetch(
          `https://${host}/api/v1/search?q=${encodeURIComponent(data.q + ' audio')}&type=video`,
          { signal: ctrl.signal }
        );
        clearTimeout(timer);
        if (!sRes.ok) continue;

        const list = await sRes.json();
        const video = list.find(v => v.videoId && v.lengthSeconds > 60 && v.lengthSeconds < 600);
        if (!video) continue;

        const vRes = await fetch(`https://${host}/api/v1/videos/${video.videoId}`);
        if (!vRes.ok) continue;
        const vData = await vRes.json();
        const audio = (vData.adaptiveFormats || [])
          .filter(f => f.type && f.type.startsWith('audio/'))
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];

        if (audio && audio.url) {
          return res.redirect(302, audio.url);
        }
      } catch (_) {}
    }

    return res.redirect(302, fallbackUrl);
  } catch (e) {
    if (fallbackUrl) return res.redirect(302, fallbackUrl);
    res.status(500).send('Stream error');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Saidaxror Server v12 (Hybrid Full) ishga tushdi'));
