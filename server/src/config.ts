import path from 'node:path';
import fs from 'node:fs';

export const APP_VERSION = '2.11.0';

export const config = {
  port: Number(process.env.PORT || 3000),
  dataDir: path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data')),
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/+$/, ''),
  envSpotifyClientId: process.env.SPOTIFY_CLIENT_ID || '',
  envSpotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || '',
};

fs.mkdirSync(config.dataDir, { recursive: true });
