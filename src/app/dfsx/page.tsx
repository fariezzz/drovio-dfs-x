'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Sun,
} from 'lucide-react';
import ClusterOverview, { TelemetryPoint } from '@/components/dfsx/ClusterOverview';
import NodeStatusGrid from '@/components/dfsx/NodeStatusGrid';
import StorageStatsPanel from '@/components/dfsx/StorageStatsPanel';
import ReplicaMapPanel from '@/components/dfsx/ReplicaMapPanel';
import ActivityLogPanel from '@/components/dfsx/ActivityLogPanel';
import FileBrowserPanel from '@/components/dfsx/FileBrowserPanel';
import { DfsxStatus, formatWaktu } from '@/lib/dfsx/format';

const MAKS_SAMPEL_TELEMETRI = 40;
const PILIHAN_INTERVAL = [
  { label: '1d', ms: 1000 },
  { label: '2d', ms: 2000 },
  { label: '5d', ms: 5000 },
] as const;

export default function DfsxDashboardPage() {
  const [status, setStatus] = useState<DfsxStatus | null>(null);
  const [riwayat, setRiwayat] = useState<TelemetryPoint[]>([]);
  const [galat, setGalat] = useState<string | null>(null);
  const [memuatAwal, setMemuatAwal] = useState(true);
  const [menyegarkan, setMenyegarkan] = useState(false);
  const [otomatis, setOtomatis] = useState(true);
  const [intervalMs, setIntervalMs] = useState<number>(2000);
  const [waktuAmbil, setWaktuAmbil] = useState<number | null>(null);
  const [nodeDipilih, setNodeDipilih] = useState<string | null>(null);
  const [temaGelap, setTemaGelap] = useState(true);
  const [perintahDisalin, setPerintahDisalin] = useState(false);
  const sedangAmbil = useRef(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      setTemaGelap(document.documentElement.classList.contains('dark'));
    }
  }, []);

  const gantiTema = () => {
    const berikutnya = !temaGelap;
    setTemaGelap(berikutnya);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', berikutnya);
      try {
        localStorage.setItem('drovio_theme', berikutnya ? 'dark' : 'light');
      } catch {
        // Abaikan jika penyimpanan lokal tidak tersedia
      }
    }
  };

  const ambilStatus = useCallback(async (manual = false) => {
    if (sedangAmbil.current) return;
    sedangAmbil.current = true;
    if (manual) setMenyegarkan(true);
    try {
      const res = await fetch('/api/dfsx/status', { cache: 'no-store' });
      const data = await res.json();
      if (!data.success) {
        // Tampilkan galat apa adanya agar tidak menyajikan status usang.
        setGalat(data.error || 'Status DFS-X tidak dapat dibaca.');
        setStatus(null);
        return;
      }
      const next = data.data as DfsxStatus;
      setStatus(next);
      setGalat(null);
      setWaktuAmbil(Date.now());
      setNodeDipilih((cur) =>
        cur && !next.node.some((n) => n.node_id === cur) ? null : cur
      );

      const totalCap = next.node.reduce((a, n) => a + n.kapasitas_total, 0);
      const totalUsed = next.node.reduce((a, n) => a + n.kapasitas_terpakai, 0);
      const titikBaru: TelemetryPoint = {
        waktu: next.waktu,
        nodeHidup: next.ringkasan_node.hidup,
        nodeTotal: next.ringkasan_node.total,
        chunkDiBawahRf: next.kesehatan_replikasi.chunk_di_bawah_faktor,
        chunkUnik: next.statistik.jumlah_chunk_unik,
        rasioTerpakaiRata: totalCap > 0 ? totalUsed / totalCap : 0,
      };
      setRiwayat((prev) => [...prev.slice(-(MAKS_SAMPEL_TELEMETRI - 1)), titikBaru]);
    } catch (err) {
      setGalat((err as Error).message || 'Master DFS-X tidak dapat dihubungi.');
      setStatus(null);
    } finally {
      sedangAmbil.current = false;
      setMemuatAwal(false);
      if (manual) setMenyegarkan(false);
    }
  }, []);

  useEffect(() => {
    void ambilStatus();
  }, [ambilStatus]);

  useEffect(() => {
    if (!otomatis) return;
    const timer = setInterval(() => void ambilStatus(), intervalMs);
    return () => clearInterval(timer);
  }, [otomatis, intervalMs, ambilStatus]);

  const nodeHidup = (status?.node || [])
    .filter((n) => n.status === 'hidup')
    .map((n) => n.node_id);

  const salinPerintahStart = () => {
    const cmd = 'cd dfs-x && docker compose up -d';
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(cmd);
      setPerintahDisalin(true);
      setTimeout(() => setPerintahDisalin(false), 1800);
    }
  };

  const waktuTampil = status
    ? formatWaktu(status.waktu)
    : waktuAmbil
      ? new Date(waktuAmbil).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : null;

  return (
    <div className="min-h-screen bg-obsidian-canvas font-sans text-white">
      <header className="sticky top-0 z-40 w-full border-b border-obsidian-border bg-obsidian-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link
              href="/"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-white transition-colors hover:bg-obsidian-surface"
              aria-label="Kembali ke Drovio"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <h1 className="truncate text-sm font-semibold text-white">Monitor DFS-X</h1>

            <div className="hidden items-center gap-3 text-xs tabular-nums sm:flex">
              <span
                className={
                  galat
                    ? 'font-medium text-crimson-accent'
                    : otomatis
                      ? 'font-medium text-violet-accent'
                      : 'text-obsidian-muted'
                }
              >
                {galat ? 'Terputus' : otomatis ? 'Live' : 'Jeda'}
              </span>
              {waktuTampil && <span className="text-white">{waktuTampil}</span>}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 text-xs">
            <div
              className="hidden items-center gap-2.5 border-r border-obsidian-border pr-3 md:flex"
              role="group"
              aria-label="Interval pembaruan"
            >
              {PILIHAN_INTERVAL.map((opt) => (
                <button
                  key={opt.ms}
                  type="button"
                  onClick={() => setIntervalMs(opt.ms)}
                  className={`tabular-nums transition-colors ${
                    intervalMs === opt.ms
                      ? 'font-medium text-violet-accent'
                      : 'text-obsidian-muted hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOtomatis((v) => !v)}
              className="inline-flex items-center gap-1.5 text-white transition-opacity hover:opacity-75"
              title={otomatis ? 'Jeda pembaruan otomatis' : 'Lanjutkan pembaruan otomatis'}
            >
              {otomatis ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{otomatis ? 'Jeda' : 'Lanjut'}</span>
            </button>

            <button
              type="button"
              onClick={() => void ambilStatus(true)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-obsidian-surface"
              aria-label="Muat ulang status"
              title="Muat ulang sekarang"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${menyegarkan ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={gantiTema}
              className="flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-obsidian-surface"
              aria-label="Ganti tema tampilan"
              title={temaGelap ? 'Mode terang' : 'Mode gelap'}
            >
              {temaGelap ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] space-y-5 px-4 py-6 sm:px-6">
        {memuatAwal && (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-obsidian-border bg-obsidian-surface py-16 text-xs text-white">
            <Loader2 className="h-4 w-4 animate-spin text-violet-accent" />
            <span>Menghubungkan ke master DFS-X...</span>
          </div>
        )}

        {galat && !memuatAwal && (
          <div className="rounded-lg border border-obsidian-border bg-obsidian-surface p-5">
            <h2 className="text-sm font-semibold text-crimson-accent">
              Master DFS-X tidak dapat dihubungi
            </h2>
            <p className="mt-1 text-xs text-white">{galat}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
              <span className="rounded-md border border-obsidian-border bg-obsidian-lowest px-2.5 py-1.5 text-white">
                cd dfs-x &amp;&amp; docker compose up -d
              </span>
              <button
                type="button"
                onClick={salinPerintahStart}
                className="inline-flex items-center gap-1 text-white transition-opacity hover:opacity-75"
              >
                {perintahDisalin ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-violet-accent" />
                    Disalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Salin perintah
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void ambilStatus(true)}
                className="font-medium text-violet-accent hover:opacity-80"
              >
                Coba hubungkan lagi
              </button>
            </div>
          </div>
        )}

        {status && (
          <>
            <ClusterOverview
              status={status}
              riwayat={riwayat}
              nodeDipilih={nodeDipilih}
              onPilihNode={setNodeDipilih}
            />

            <NodeStatusGrid
              node={status.node}
              ambangMati={status.konfigurasi.node_dead_threshold_seconds}
              ambangPenuh={status.konfigurasi.ambang_hampir_penuh}
              nodeDipilih={nodeDipilih}
              onPilihNode={setNodeDipilih}
            />

            <StorageStatsPanel status={status} />

            <FileBrowserPanel
              berkas={status.berkas}
              totalBerkas={status.statistik.jumlah_berkas}
              totalVersi={status.statistik.jumlah_versi}
              onPerubahan={() => void ambilStatus()}
            />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <ReplicaMapPanel
                peta={status.peta_replika}
                totalChunkUnik={status.statistik.jumlah_chunk_unik}
                faktorReplikasi={status.konfigurasi.replication_factor}
                nodeHidup={nodeHidup}
                nodeDipilih={nodeDipilih}
                onHapusFilterNode={() => setNodeDipilih(null)}
              />
              <ActivityLogPanel log={status.log} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
