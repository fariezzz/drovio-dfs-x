'use client';

import React, { useMemo, useState } from 'react';
import {
  DfsxNodeStatus,
  DfsxStatus,
  formatPersen,
  formatUkuran,
  persenHematDedup,
} from '@/lib/dfsx/format';

export interface TelemetryPoint {
  waktu: number;
  nodeHidup: number;
  nodeTotal: number;
  chunkDiBawahRf: number;
  chunkUnik: number;
  rasioTerpakaiRata: number;
}

interface ClusterOverviewProps {
  status: DfsxStatus;
  riwayat: TelemetryPoint[];
  nodeDipilih: string | null;
  onPilihNode: (nodeId: string | null) => void;
}

// Urutkan nama node secara numerik (datanode-1, datanode-2, ..., datanode-16).
export function urutkanNodeAlami(daftar: DfsxNodeStatus[]): DfsxNodeStatus[] {
  return [...daftar].sort((a, b) =>
    a.node_id.localeCompare(b.node_id, 'en', { numeric: true, sensitivity: 'base' })
  );
}

function Sparkline({
  data,
  maxVal,
  strokeClass,
}: {
  data: number[];
  maxVal: number;
  strokeClass: string;
}) {
  const width = 220;
  const height = 44;
  const padY = 4;

  const points = useMemo(() => {
    if (data.length === 0) return '';
    const safeMax = Math.max(maxVal, 1);
    const step = data.length > 1 ? width / (data.length - 1) : width;
    return data
      .map((v, i) => {
        const x = data.length === 1 ? width : i * step;
        const ratio = Math.min(Math.max(v / safeMax, 0), 1);
        const y = height - padY - ratio * (height - padY * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [data, maxVal]);

  if (data.length < 2) {
    return (
      <div className="flex h-[44px] items-center text-xs text-obsidian-muted">
        Mengumpulkan sampel...
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-[44px] w-full overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <line
        x1="0"
        y1={height - padY}
        x2={width}
        y2={height - padY}
        className="stroke-obsidian-border"
        strokeWidth="1"
      />
      <polyline
        fill="none"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
        className={strokeClass}
      />
    </svg>
  );
}

export default function ClusterOverview({
  status,
  riwayat,
  nodeDipilih,
  onPilihNode,
}: ClusterOverviewProps) {
  const {
    ringkasan_node: rn,
    node,
    statistik: s,
    kesehatan_replikasi: kr,
    self_healing: sh,
    konfigurasi: cfg,
  } = status;

  const [modeDistribusi, setModeDistribusi] = useState<'chunk' | 'kapasitas'>('chunk');

  const nodeTerurut = useMemo(() => urutkanNodeAlami(node), [node]);
  const totalKapasitas = node.reduce((acc, n) => acc + n.kapasitas_total, 0);
  const totalTerpakai = node.reduce((acc, n) => acc + n.kapasitas_terpakai, 0);
  const rasioKlaster = totalKapasitas > 0 ? totalTerpakai / totalKapasitas : 0;
  const hematPersen = persenHematDedup(s.ukuran_chunk_direferensikan, s.hemat_deduplikasi);

  const bermasalah =
    rn.hidup === 0 || rn.mati > 0 || kr.chunk_di_bawah_faktor > 0 || kr.chunk_tanpa_replika > 0;

  const ringkasanKondisi = useMemo(() => {
    if (rn.hidup === 0) return 'Tidak ada data node aktif. Operasi baca dan tulis terhenti.';
    if (sh.sedang_memulihkan) {
      return `Memulihkan ${kr.chunk_di_bawah_faktor} chunk di bawah faktor replikasi.`;
    }
    const bagian: string[] = [];
    if (rn.mati > 0) bagian.push(`${rn.mati} node mati`);
    if (kr.chunk_tanpa_replika > 0) {
      bagian.push(`${kr.chunk_tanpa_replika} chunk tanpa replika`);
    } else if (kr.chunk_di_bawah_faktor > 0) {
      bagian.push(`${kr.chunk_di_bawah_faktor} chunk di bawah faktor replikasi`);
    }
    if (bagian.length > 0) {
      return `${bagian.join(', ')}. Menunggu siklus pemulihan berikutnya.`;
    }
    return `Seluruh ${rn.hidup} node aktif dan ${s.jumlah_chunk_unik} chunk unik memenuhi faktor replikasi.`;
  }, [rn.hidup, rn.mati, sh.sedang_memulihkan, kr.chunk_di_bawah_faktor, kr.chunk_tanpa_replika, s.jumlah_chunk_unik]);

  const judulKondisi =
    rn.hidup === 0
      ? 'Klaster kritis'
      : sh.sedang_memulihkan
        ? 'Pemulihan berjalan'
        : bermasalah
          ? 'Klaster terdegradasi'
          : 'Klaster sehat';

  const maxChunkNode = Math.max(...node.map((n) => n.jumlah_chunk), 1);
  const ambangPersen = Math.round((cfg.ambang_hampir_penuh || 0.85) * 100);
  const seriNodeHidup = riwayat.map((r) => r.nodeHidup);
  const seriUnderRf = riwayat.map((r) => r.chunkDiBawahRf);
  const maxUnderRf = Math.max(...seriUnderRf, 1);

  return (
    <section className="space-y-5" aria-label="Ringkasan Klaster">
      {/* Ringkasan status dan 4 metrik utama dalam satu kontainer terpadu */}
      <div className="rounded-lg border border-obsidian-border bg-obsidian-surface">
        <div className="flex flex-col gap-2 border-b border-obsidian-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className={`text-sm font-semibold ${
                bermasalah ? 'text-crimson-accent' : 'text-white'
              }`}
            >
              {judulKondisi}
            </h2>
            <p className="mt-0.5 text-xs text-white">{ringkasanKondisi}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-white sm:justify-end">
            <span>RF {cfg.replication_factor}</span>
            <span>Min {cfg.min_replicas}</span>
            <span>Adaptif {cfg.replikasi_adaptif ? 'aktif' : 'nonaktif'}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-y divide-obsidian-border lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <p className="text-xs text-obsidian-muted">Node aktif</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-white">
              {rn.hidup} / {rn.total}
            </p>
            <p className="mt-1 text-xs tabular-nums text-white">
              {rn.mati > 0 ? (
                <span className="text-crimson-accent">{rn.mati} node mati</span>
              ) : (
                'Semua node terhubung'
              )}
            </p>
          </div>

          <div className="border-l border-obsidian-border p-5 lg:border-l-0">
            <p className="text-xs text-obsidian-muted">Kapasitas klaster</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-white">
              {formatUkuran(totalTerpakai)}
            </p>
            <p className="mt-1 text-xs tabular-nums text-white">
              {formatPersen(rasioKlaster)} dari {formatUkuran(totalKapasitas)}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-obsidian-muted">Rasio deduplikasi</p>
            <p className="mt-1.5 text-xl font-semibold tabular-nums text-white">
              {s.rasio_deduplikasi.toFixed(2)}x
            </p>
            <p className="mt-1 text-xs tabular-nums text-white">
              Hemat {hematPersen.toFixed(1)}% ({formatUkuran(s.hemat_deduplikasi)})
            </p>
          </div>

          <div className="border-l border-obsidian-border p-5 lg:border-l-0">
            <p className="text-xs text-obsidian-muted">Chunk di bawah RF</p>
            <p
              className={`mt-1.5 text-xl font-semibold tabular-nums ${
                kr.chunk_di_bawah_faktor > 0 ? 'text-crimson-accent' : 'text-white'
              }`}
            >
              {kr.chunk_di_bawah_faktor}
            </p>
            <p className="mt-1 text-xs tabular-nums text-white">
              {sh.chunk_dipulihkan} dipulihkan ({sh.siklus} siklus)
            </p>
          </div>
        </div>
      </div>

      {/* Distribusi beban node dan tren telemetri */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-lg border border-obsidian-border bg-obsidian-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-obsidian-border pb-3">
            <h3 className="text-sm font-medium text-white">Distribusi per node</h3>

            <div className="flex items-center gap-4 text-xs">
              <button
                type="button"
                onClick={() => setModeDistribusi('chunk')}
                className={`pb-0.5 transition-colors ${
                  modeDistribusi === 'chunk'
                    ? 'border-b-2 border-violet-accent font-medium text-white'
                    : 'text-obsidian-muted hover:text-white'
                }`}
              >
                Chunk
              </button>
              <button
                type="button"
                onClick={() => setModeDistribusi('kapasitas')}
                className={`pb-0.5 transition-colors ${
                  modeDistribusi === 'kapasitas'
                    ? 'border-b-2 border-violet-accent font-medium text-white'
                    : 'text-obsidian-muted hover:text-white'
                }`}
              >
                Kapasitas
              </button>
            </div>
          </div>

          {nodeTerurut.length === 0 ? (
            <p className="py-8 text-center text-xs text-white">
              Belum ada data node terdaftar.
            </p>
          ) : (
            <div className="mt-3 max-h-[210px] space-y-1.5 overflow-y-auto pr-1">
              {nodeTerurut.map((n) => {
                const hidup = n.status === 'hidup';
                const lebarAktif =
                  modeDistribusi === 'chunk'
                    ? (n.jumlah_chunk / maxChunkNode) * 100
                    : Math.min(n.rasio_terpakai * 100, 100);
                const adaIsi =
                  modeDistribusi === 'chunk' ? n.jumlah_chunk > 0 : n.kapasitas_terpakai > 0;
                const terpilih = nodeDipilih === n.node_id;

                return (
                  <button
                    key={n.node_id}
                    type="button"
                    onClick={() => onPilihNode(terpilih ? null : n.node_id)}
                    className={`flex w-full items-center gap-3 rounded px-2 py-1.5 text-left transition-colors ${
                      terpilih ? 'bg-obsidian-elevated' : 'hover:bg-obsidian-lowest'
                    }`}
                  >
                    <span
                      className={`w-12 shrink-0 text-xs tabular-nums ${
                        terpilih
                          ? 'font-medium text-violet-accent'
                          : hidup
                            ? 'text-white'
                            : 'text-crimson-accent'
                      }`}
                    >
                      {n.node_id.replace('datanode-', 'dn-')}
                    </span>

                    <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-obsidian-elevated">
                      {modeDistribusi === 'kapasitas' && (
                        <div
                          className="pointer-events-none absolute inset-y-0 z-10 w-px bg-obsidian-border-strong"
                          style={{ left: `${ambangPersen}%` }}
                        />
                      )}
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          !hidup
                            ? 'bg-obsidian-border-strong'
                            : n.hampir_penuh && modeDistribusi === 'kapasitas'
                              ? 'bg-crimson-accent'
                              : 'bg-violet-accent'
                        }`}
                        style={{ width: `${Math.max(lebarAktif, adaIsi ? 2 : 0)}%` }}
                      />
                    </div>

                    <span className="w-36 shrink-0 text-right text-xs tabular-nums text-white">
                      {modeDistribusi === 'chunk'
                        ? `${n.jumlah_chunk} chunk (${formatUkuran(n.kapasitas_terpakai)})`
                        : `${formatPersen(n.rasio_terpakai)} (${formatUkuran(n.kapasitas_terpakai)})`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-obsidian-border bg-obsidian-surface p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-obsidian-border pb-3">
            <h3 className="text-sm font-medium text-white">Tren sesi</h3>
            <span className="text-xs tabular-nums text-white">{riwayat.length} sampel</span>
          </div>

          <div className="mt-4 space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-obsidian-muted">Node aktif</span>
                <span className="font-medium tabular-nums text-white">
                  {rn.hidup} / {rn.total}
                </span>
              </div>
              <Sparkline
                data={seriNodeHidup}
                maxVal={Math.max(rn.total, 1)}
                strokeClass="stroke-violet-accent"
              />
            </div>

            <div className="border-t border-obsidian-border pt-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-obsidian-muted">Chunk di bawah RF</span>
                <span
                  className={`font-medium tabular-nums ${
                    kr.chunk_di_bawah_faktor > 0 ? 'text-crimson-accent' : 'text-white'
                  }`}
                >
                  {kr.chunk_di_bawah_faktor} chunk
                </span>
              </div>
              <Sparkline
                data={seriUnderRf}
                maxVal={maxUnderRf}
                strokeClass={
                  kr.chunk_di_bawah_faktor > 0 ? 'stroke-crimson-accent' : 'stroke-obsidian-border-strong'
                }
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
