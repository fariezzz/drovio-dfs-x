// Kelola cookie YouTube privat di data/youtube-cookies.txt (jangan diekspos).

import fs from 'fs';
import path from 'path';

export interface YoutubeCookieStatus {
  present: boolean;
  youtubeCount: number;
  googleCount: number;
  earliestExpiry: number | null; // epoch detik, null kalau semua sesi
  expired: boolean; // true kalau file ada tapi semua cookie YouTube kedaluwarsa
  totalLines: number;
}

interface ParsedCookies {
  youtubeLines: string[];
  googleLines: string[];
  droppedExpired: number;
  droppedOtherDomain: number;
}

const MAX_UPLOAD_BYTES = 512 * 1024;

export function getYoutubeCookiesPath(): string {
  return path.join(process.cwd(), 'data', 'youtube-cookies.txt');
}

function isYoutubeDomain(domain: string): boolean {
  const d = domain.replace(/^\./, '').toLowerCase();
  return d === 'youtube.com' || d.endsWith('.youtube.com');
}

function isGoogleDomain(domain: string): boolean {
  const d = domain.replace(/^\./, '').toLowerCase();
  return d === 'google.com' || d.endsWith('.google.com');
}

// Parse cookies.txt format Netscape (tetap izinkan prefix #HttpOnly_).
function parseNetscape(text: string): ParsedCookies {
  const youtubeLines: string[] = [];
  const googleLines: string[] = [];
  let droppedExpired = 0;
  let droppedOtherDomain = 0;
  const nowSec = Math.floor(Date.now() / 1000);

  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#HttpOnly_')) {
      line = line.slice('#HttpOnly_'.length);
    } else if (line.startsWith('#')) {
      continue;
    }
    const parts = line.split(/\t+/).length >= 7 ? line.split(/\t+/) : line.split(/\s+/);
    if (parts.length < 7) continue;
    const domain = parts[0];
    const expiry = parseInt(parts[4], 10);
    if (!Number.isNaN(expiry) && expiry !== 0 && expiry <= nowSec) {
      droppedExpired++;
      continue;
    }
    // Normalisasi ke tab agar yt-dlp selalu bisa membacanya.
    const normalized = parts.slice(0, 7).join('\t');
    if (isYoutubeDomain(domain)) {
      youtubeLines.push(normalized);
    } else if (isGoogleDomain(domain)) {
      googleLines.push(normalized);
    } else {
      droppedOtherDomain++;
    }
  }

  return { youtubeLines, googleLines, droppedExpired, droppedOtherDomain };
}

export function getYoutubeCookieStatus(): YoutubeCookieStatus {
  const filePath = getYoutubeCookiesPath();
  const empty: YoutubeCookieStatus = {
    present: false, youtubeCount: 0, googleCount: 0,
    earliestExpiry: null, expired: false, totalLines: 0,
  };
  if (!fs.existsSync(filePath)) return empty;
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf-8');
  } catch {
    return empty;
  }
  const parsed = parseNetscape(content);
  const total = parsed.youtubeLines.length + parsed.googleLines.length;
  if (total === 0) {
    // File ada tapi tidak ada cookie YouTube yang masih berlaku.
    return { ...empty, present: true, expired: true, totalLines: 0 };
  }
  let earliest: number | null = null;
  for (const line of [...parsed.youtubeLines, ...parsed.googleLines]) {
    const expiry = parseInt(line.split('\t')[4], 10);
    if (!Number.isNaN(expiry) && expiry !== 0) {
      earliest = earliest === null ? expiry : Math.min(earliest, expiry);
    }
  }
  return {
    present: true,
    youtubeCount: parsed.youtubeLines.length,
    googleCount: parsed.googleLines.length,
    earliestExpiry: earliest,
    expired: false,
    totalLines: total,
  };
}

// true hanya kalau ada cookie YouTube yang masih berlaku.
export function hasValidYoutubeCookies(): boolean {
  const status = getYoutubeCookieStatus();
  return status.present && !status.expired && status.youtubeCount > 0;
}

// Argumen --cookies yt-dlp; hanya panggil untuk URL YouTube.
export function getYoutubeCookiesArgs(): string[] {
  if (!hasValidYoutubeCookies()) return [];
  return ['--cookies', getYoutubeCookiesPath()];
}

export function saveYoutubeCookies(
  rawText: string
): { status: YoutubeCookieStatus; droppedExpired: number; droppedOtherDomain: number } {
  if (Buffer.byteLength(rawText, 'utf-8') > MAX_UPLOAD_BYTES) {
    throw new Error('File cookie terlalu besar (maksimal 512 KB). Ekspor ulang hanya untuk youtube.com.');
  }
  const parsed = parseNetscape(rawText);
  if (parsed.youtubeLines.length === 0) {
    throw new Error(
      'Tidak ditemukan cookie youtube.com yang masih berlaku di file ini. ' +
      'Pastikan kamu login YouTube di browser, lalu ekspor dari youtube.com (bukan dari situs lain).'
    );
  }
  const dir = path.dirname(getYoutubeCookiesPath());
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(dir, 0o700);
  } catch {}
  // Sertakan header Netscape wajib agar diterima yt-dlp.
  const content = '# Netscape HTTP Cookie File\n' +
    [...parsed.youtubeLines, ...parsed.googleLines].join('\n') + '\n';
  // Tulis atomik lewat file sementara lalu rename.
  const tmpPath = getYoutubeCookiesPath() + '.tmp';
  fs.writeFileSync(tmpPath, content, { mode: 0o600 });
  try {
    fs.chmodSync(tmpPath, 0o600);
  } catch {}
  fs.renameSync(tmpPath, getYoutubeCookiesPath());
  return {
    status: getYoutubeCookieStatus(),
    droppedExpired: parsed.droppedExpired,
    droppedOtherDomain: parsed.droppedOtherDomain,
  };
}

export function deleteYoutubeCookies(): boolean {
  const filePath = getYoutubeCookiesPath();
  if (!fs.existsSync(filePath)) return false;
  try {
    fs.unlinkSync(filePath);
    return true;
  } catch {
    return false;
  }
}
