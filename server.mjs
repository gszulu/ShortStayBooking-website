import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const port = process.env.PORT || 8080;
const app = express();

// Every build's index.html has the same size and timestamp, so an ETag would tell
// returning browsers that their outdated copy is still current. Never cache it.
const sendHome = (_req, res) =>
  res.sendFile(path.join(dist, 'index.html'), {
    etag: false,
    lastModified: false,
    cacheControl: false,
    headers: { 'Cache-Control': 'no-store' },
  });

app.get('/index.html', sendHome);
app.use(express.static(dist, { index: false }));
// A missing build file must be a real 404, not the home page.
app.use('/assets', (_req, res) => res.status(404).type('text').send('Not found'));
// Single-page app: let the client router handle every other path.
app.get('*', sendHome);

app.listen(port, '0.0.0.0', () => console.log(`Listening on ${port}`));
