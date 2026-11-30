'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  DfsxStatus,
  formatDetik,
  formatUkuran,
  formatWaktu,
  persenHematDedup,
} from '@/lib/dfsx/format';

interface StorageStatsPanelProps {
  status: DfsxStatus;
}

function BarRuang({
  label,
  nilai,
  maks,
  aksen = false,
  keterangan,
}: {
  label: string;
  nilai: number;
  maks: number;
  aksen?: boolean;
  keterangan?: string;
}) {
  const persen = maks > 0 ? Math.min((nilai / maks) * 100, 100) : 0;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-obsidian-muted">{label}</span>
        <span className="font-medium tabular-nums text-white">
          {formatUkuran(nilai)}
          {keterangan && <span className="ml-1.5 font-normal">{keterangan}</span>}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-obsidian-elevated">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            aksen ? 'bg-violet-accent' : 'bg-obsidian-border-strong'
          }`}
          style={{ width: `${Math.max(persen, nilai > 0 ? 2 : 0)}%` }}
        />
      </div>
    </div>
  );
}

export default function StorageStatsPanel({ status }: StorageStatsPanelProps) {
  const { statistik: s, kesehatan_replikasi: kr, self_healing: sh, konfigurasi: cfg } = status;
  const [hashDisalin, setHashDisalin] = useState<string | null>(null);

  const hematPersen = persenHematDedup(s.ukuran_chunk_direferensikan, s.hemat_deduplikasi);
  const nilaiMaksBar = Math.max(
    s.ukuran_logis,
    s.ukuran_chunk_direferensikan,
    s.ukuran_fisik_unik,
    s.ukuran_fisik_dengan_replika,
    1
  );

  const salinHash = (hash: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(hash);
      setHashDisalin(hash);
      setTimeout(() => setHashDisalin((cur) => (cur === hash ? null : cur)), 1500);
    }
  };

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-12" aria-label="Statistik Penyimpanan">
      {/* Deduplikasi dan perbandingan ruang */}
      <div className="flex flex-col justify-between rounded-lg border border-obsidian-border bg-obsidian-surface p-5 lg:col-span-6">
        <div>
          <div className="flex items-baseline justify-between gap-2 border-b border-obsidian-border pb-3">
            <h3 className="text-sm font-medium text-white">Deduplikasi dan ruang</h3>
            <span className="text-xs tabular-nums text-white">
              Rasio {s.rasio_deduplikasi.toFixed(2)}x, hemat {hematPersen.toFixed(1)}%
            </span>
          </div>

          <div className="mt-4 space-y-3.5">
            <BarRuang
              label="Ukuran logis"
              nilai={s.ukuran_logis}
              maks={nilaiMaksBar}
              keterangan={`(${s.jumlah_berkas} berkas, ${s.jumlah_versi} versi)`}
            />
            <BarRuang
              label="Total chunk direferensikan"
              nilai={s.ukuran_chunk_direferensikan}
              maks={nilaiMaksBar}
            />
            <BarRuang
              label="Fisik unik setelah deduplikasi"
              nilai={s.ukuran_fisik_unik}
              maks={nilaiMaksBar}
              keterangan={`(${s.jumlah_chunk_unik} chunk)`}
            />
            <BarRuang
              label={`Fisik total dengan replika (RF ${cfg.replication_factor})`}
              nilai={s.ukuran_fisik_dengan_replika}
              maks={nilaiMaksBar}
              aksen
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-obsidian-border pt-3 text-xs">
          <span className="text-obsidian-muted">Ruang fisik dihemat</span>
          <span className="font-medium tabular-nums text-white">
            {formatUkuran(s.hemat_deduplikasi)}
          </span>
        </div>
      </div>

      {/* Replikasi, self-healing, dan parameter aktif */}
      <div className="flex flex-col justify-between rounded-lg border border-obsidian-border bg-obsidian-surface p-5 lg:col-span-6">
        <div>
          <div className="flex items-baseline justify-between gap-2 border-b border-obsidian-border pb-3">
            <h3 className="text-sm font-medium text-white">Replikasi dan self-healing</h3>
            <span
              className={`text-xs font-medium ${
                sh.sedang_memulihkan
                  ? 'text-violet-accent'
                  : kr.chunk_di_bawah_faktor === 0
                    ? 'text-white'
                    : 'text-crimson-accent'
              }`}
            >
              {sh.sedang_memulihkan
                ? 'Sedang memulihkan'
                : kr.chunk_di_bawah_faktor === 0
                  ? 'Replika lengkap'
                  : 'Perlu pemulihan'}
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-obsidian-muted">Di bawah RF</dt>
              <dd
                className={`mt-1 text-sm font-semibold tabular-nums ${
                  kr.chunk_di_bawah_faktor > 0 ? 'text-crimson-accent' : 'text-white'
                }`}
              >
                {kr.chunk_di_bawah_faktor} chunk
              </dd>
            </div>

            <div>
              <dt className="text-xs text-obsidian-muted">Tanpa replika</dt>
              <dd
                className={`mt-1 text-sm font-semibold tabular-nums ${
                  kr.chunk_tanpa_replika > 0 ? 'text-crimson-accent' : 'text-white'
                }`}
              >
                {kr.chunk_tanpa_replika} chunk
              </dd>
            </div>

            <div>
              <dt className="text-xs text-obsidian-muted">Dipulihkan</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-white">
                {sh.chunk_dipulihkan}
                {sh.chunk_gagal > 0 && (
                  <span className="ml-1 text-xs font-normal text-crimson-accent">
                    ({sh.chunk_gagal} gagal)
                  </span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-obsidian-muted">Siklus pemulihan</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-white">{sh.siklus}</dd>
            </div>

            <div>
              <dt className="text-xs text-obsidian-muted">Pemulihan terakhir</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-white">
                {formatWaktu(sh.pemulihan_terakhir)}
              </dd>
            </div>

            <div>
              <dt className="text-xs text-obsidian-muted">Durasi terakhir</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-white">
                {formatDetik(sh.durasi_terakhir)}
              </dd>
            </div>
          </dl>

          {kr.chunk_di_bawah_faktor > 0 && kr.contoh.length > 0 && (
            <div className="mt-4 border-t border-obsidian-border pt-3 text-xs">
              <p className="text-obsidian-muted">Prioritas pemulihan</p>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                {kr.contoh.slice(0, 4).map((c) => (
                  <button
                    key={c.chunk_hash}
                    type="button"
                    onClick={() => salinHash(c.chunk_hash)}
                    title="Salin hash lengkap"
                    className="inline-flex items-center gap-1 tabular-nums text-white transition-opacity hover:opacity-75"
                  >
                    <span>
                      {c.chunk_hash.slice(0, 10)} ({c.jumlah_replika}/{cfg.replication_factor})
                    </span>
                    {hashDisalin === c.chunk_hash ? (
                      <Check className="h-3 w-3 text-violet-accent" />
                    ) : (
                      <Copy className="h-3 w-3 opacity-60" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-obsidian-border pt-3 text-xs tabular-nums text-white">
          <span>Chunk {formatUkuran(cfg.chunk_size_bytes)}</span>
          <span>Heartbeat {cfg.heartbeat_interval_seconds}d</span>
          <span>Ambang mati {cfg.node_dead_threshold_seconds}d</span>
          <span>Ambang penuh {Math.round((cfg.ambang_hampir_penuh || 0.85) * 100)}%</span>
        </div>
      </div>
    </section>
  );
}
