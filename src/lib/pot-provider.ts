// Penyedia PO token BGUtil lokal untuk yt-dlp YouTube (jalur web + cookie).
import fs from 'fs';
import { getConfig } from './config';
import { hasValidYoutubeCookies } from './youtube-cookies';

export function getPotArgs(): string[] {
  // PO token hanya efektif bila disertai cookie YouTube yang valid.
  if (!hasValidYoutubeCookies()) return [];
  const config = getConfig();
  if (!fs.existsSync(config.potPluginDir)) return [];
  // Pastikan direktori plugin mengandung paket yt_dlp_plugins yang valid.
  if (!fs.existsSync(`${config.potPluginDir}/yt_dlp_plugins`)) return [];
  return [
    '--plugin-dirs', config.potPluginDir,
    '--extractor-args', `youtubepot-bgutilhttp:base_url=${config.potBaseUrl}`,
  ];
}
