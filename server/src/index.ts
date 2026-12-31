import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { APP_VERSION, config } from './config.js';
import { getDb } from './db.js';
import { backfillBaselineSonicDna } from './enrichment/sonicDna.js';
import { apiRouter } from './routes/api.js';
import { startSyncWorker } from './worker.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize SQLite database & instant offline baseline Sonic DNA backfill (0 API calls)
getDb();
const backfilled = backfillBaselineSonicDna();
if (backfilled > 0) {
  console.log(`[sonic-dna] Backfilled baseline Valence/Arousal/BPM/Key for ${backfilled} tracks`);
}

const app = express();
app.set('trust proxy', true);
app.use(cors());
app.use(express.json({ limit: '50mb' }));

app.use('/api', apiRouter);

// Serve built React frontend in production / Docker
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

startSyncWorker();

app.listen(config.port, '0.0.0.0', () => {
  console.log(`Spotilike v${APP_VERSION} running on http://127.0.0.1:${config.port}`);
});
