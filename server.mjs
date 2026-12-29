import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const port = process.env.PORT || 8080;
const app = express();

app.use(express.static(dist));
// Single-page app: let the client router handle every other path.
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));

app.listen(port, '0.0.0.0', () => console.log(`Listening on ${port}`));
