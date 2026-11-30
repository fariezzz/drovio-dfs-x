import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { getConfig } from './config';
import { validateAndSanitizeUrl, checkHostResolvesPublic } from './security';
import { getYoutubeCookiesArgs } from './youtube-cookies';

interface PreviewTask {
  promise: Promise<string>;
  startTime: number;
}

const activePreviewTasks = new Map<string, PreviewTask>();

export function getPreviewDir(): string {
  const config = getConfig();
  const dir = path.join(config.downloadDir, 'previews');
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {}
  }
  return dir;
}

export function getPreviewFilePath(url: string): string {
  const hash = crypto.createHash('md5').update(url).digest('hex');
  return path.join(getPreviewDir(), `${hash}.mp4`);
}

export async function ensurePreviewMedia(
  url: string
): Promise<{ ready: boolean; filePath?: string; streamUrl: string; error?: string }> {
  const validation = validateAndSanitizeUrl(url);
  if (!validation.valid || !validation.url) {
    return {
      ready: false,
      streamUrl: '',
      error: validation.error || 'URL tidak valid',
    };
  }

  const safeUrl = validation.url;

  // P2: cek resolusi DNS sebelum yt-dlp dipanggil (SSRF via DNS).
  const dnsCheck = await checkHostResolvesPublic(new URL(safeUrl).hostname);
  if (!dnsCheck.ok) {
    return { ready: false, streamUrl: '', error: dnsCheck.error || 'Domain ditolak demi keamanan.' };
  }

  const filePath = getPreviewFilePath(safeUrl);
  const streamUrl = `/api/media/stream?url=${encodeURIComponent(safeUrl)}`;

  // 1. Periksa apakah berkas cache preview sudah ada dan ukurannya valid
  if (fs.existsSync(filePath)) {
    try {
      const stats = fs.statSync(filePath);
      if (stats.size > 1024) {
        return { ready: true, filePath, streamUrl };
      }
    } catch {}
  }

  // 2. Tunggu tugas pembuatan preview yang sedang berjalan.
  const existingTask = activePreviewTasks.get(safeUrl);
  if (existingTask) {
    try {
      await existingTask.promise;
      if (fs.existsSync(filePath)) {
        return { ready: true, filePath, streamUrl };
      }
    } catch (err: unknown) {
      const error = err as Error;
      return { ready: false, streamUrl, error: error.message };
    }
  }

  // 3. Buat preview media di latar belakang lewat yt-dlp.
  const config = getConfig();
  const isYoutube = safeUrl.includes('youtube.com') || safeUrl.includes('youtu.be');
  const isBotError = (msg: string): boolean => {
    const l = (msg || '').toLowerCase();
    return l.includes('sign in') || l.includes('not a bot') || l.includes('cookies') ||
      l.includes('login required') || l.includes('requested format is not available') ||
      l.includes('video is unavailable');
  };
  // Jalankan satu percobaan yt-dlp dengan pesan error penuh untuk deteksi retry.
  const runPreviewAttempt = (useAndroid: boolean) => new Promise<string>((resolve, reject) => {
    // Pakai format 360p/480p agar preview cepat siap.
    const args: string[] = [
      '--newline',
      '--no-playlist',
      '--no-warnings',
      '-f',
      '18/bv*[height<=360]+ba/b[height<=360] / b[height<=360] / best',
      '--merge-output-format',
      'mp4',
      '-o',
      filePath,
    ];

    // Gunakan klien Android saat fallback bot-check YouTube.
    if (useAndroid) {
      args.push('--extractor-args', 'youtube:player_client=android');
    }
    // Cookie hanya untuk jalur web YouTube agar fallback Android tetap bersih.
    if (isYoutube && !useAndroid) {
      args.push(...getYoutubeCookiesArgs());
    }

    // Hanya bila YTDLP_NO_CHECK_CERTIFICATES=true (lihat config.ts).
    if (config.ytdlpNoCheckCertificates) {
      args.push('--no-check-certificates');
    }

    if (config.ffmpegPath) {
      args.push('--ffmpeg-location', config.ffmpegPath);
    }

    args.push(safeUrl);

    let child;
    try {
      child = spawn(config.ytdlpPath, args, {
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err: unknown) {
      const error = err as Error;
      return reject(new Error(`Gagal memulai pemrosesan preview: ${error.message}`));
    }

    let stderr = '';
    child.stderr?.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('close', (code) => {
      if (code === 0 && fs.existsSync(filePath)) {
        try {
          const stats = fs.statSync(filePath);
          if (stats.size > 0) {
            return resolve(filePath);
          }
        } catch {}
      }
      // Pertahankan 2000 karakter awal stderr agar frasa bot-check terbaca.
      reject(new Error(stderr.slice(0, 2000) || `Pembuatan preview gagal dengan kode ${code}`));
    });

    child.on('error', (err) => {
      reject(err);
    });
  });

  // Coba web dulu lalu fallback ke Android bila terkena bot-check YouTube.
  const taskPromise = (async () => {
    try {
      return await runPreviewAttempt(false);
    } catch (err: unknown) {
      const error = err as Error;
      if (isYoutube && isBotError(error.message)) {
        return await runPreviewAttempt(true);
      }
      throw err;
    }
  })();
  activePreviewTasks.set(safeUrl, { promise: taskPromise, startTime: Date.now() });

  try {
    await taskPromise;
    return { ready: true, filePath, streamUrl };
  } catch (err: unknown) {
    const error = err as Error;
    return { ready: false, streamUrl, error: error.message };
  } finally {
    // Bersihkan map hanya kalau masih menunjuk tugas ini.
    if (activePreviewTasks.get(safeUrl)?.promise === taskPromise) {
      activePreviewTasks.delete(safeUrl);
    }
  }
}

// Hapus berkas cache preview media dari disk.
export function deletePreviewMedia(url: string): boolean {
  try {
    const filePath = getPreviewFilePath(url);
    activePreviewTasks.delete(url);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch {}
  return false;
}

