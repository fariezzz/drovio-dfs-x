'use client';

import React, { useMemo, useState } from 'react';
import { LayoutGrid, List } from 'lucide-react';
import { urutkanNodeAlami } from '@/components/dfsx/ClusterOverview';
import {
  DfsxNodeStatus,
  formatDetik,
  formatPersen,
  formatUkuran,
  formatWaktu,
} from '@/lib/dfsx/format';

interface NodeStatusGridProps {
  node: DfsxNodeStatus[];
  ambangMati: number;
  ambangPenuh?: number;
  nodeDipilih?: string | null;
  onPilihNode?: (nodeId: string | null) => void;
}

type FilterNode = 'semua' | 'hidup' | 'mati' | 'penuh';

export default function NodeStatusGrid({
  node,
  ambangMati,
  ambangPenuh = 0.85,
  nodeDipilih = null,
  onPilihNode,
}: NodeStatusGridProps) {
  const [filter, setFilter] = useState<FilterNode>('semua');
  const [modeRingkas, setModeRingkas] = useState<boolean | null>(null);

  // Pakai mode ringkas otomatis bila jumlah node lebih dari 6.
  const ringkas = modeRingkas ?? node.length > 6;

  const nodeTerurut = useMemo(() => urutkanNodeAlami(node), [node]);

  const hitungan = useMemo(() => {
    let hidup = 0;
    let mati = 0;
    let penuh = 0;
    for (const n of nodeTerurut) {
      if (n.status === 'hidup') {
        hidup += 1;
        if (n.hampir_penuh) penuh += 1;
      } else {
        mati += 1;
      }
    }
    return { total: nodeTerurut.length, hidup, mati, penuh };
  }, [nodeTerurut]);

  const daftarTersaring = useMemo(() => {
    return nodeTerurut.filter((n) => {
      if (filter === 'hidup') return n.status === 'hidup';
      if (filter === 'mati') return n.status !== 'hidup';
      if (filter === 'penuh') return n.status === 'hidup' && n.hampir_penuh;
      return true;
    });
  }, [nodeTerurut, filter]);

  const ambangPersen = Math.round(ambangPenuh * 100);

  if (nodeTerurut.length === 0) {
    return (
      <section className="rounded-lg border border-obsidian-border bg-obsidian-surface p-8 text-center">
        <p className="text-sm font-medium text-white">Belum ada data node terdaftar</p>
        <p className="mt-1 text-xs text-white">
          Nyalakan container data node agar heartbeat masuk ke master.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-obsidian-border bg-obsidian-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-obsidian-border pb-3">
        <div className="flex items-baseline gap-3">
          <h3 className="text-sm font-medium text-white">Status data node</h3>
          <span className="text-xs tabular-nums text-white">
            {hitungan.hidup} dari {hitungan.total} aktif
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3.5 text-xs">
            {(
              [
                { id: 'semua', label: 'Semua', count: hitungan.total },
                { id: 'hidup', label: 'Hidup', count: hitungan.hidup },
                { id: 'mati', label: 'Mati', count: hitungan.mati },
                { id: 'penuh', label: 'Hampir penuh', count: hitungan.penuh },
              ] as const
            ).map((item) => {
              const aktif = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`pb-0.5 tabular-nums transition-colors ${
                    aktif
                      ? 'border-b-2 border-violet-accent font-medium text-white'
                      : 'text-obsidian-muted hover:text-white'
                  }`}
                >
                  {item.label} {item.count}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 border-l border-obsidian-border pl-3">
            <button
              type="button"
              onClick={() => setModeRingkas(false)}
              className={`rounded p-1 transition-colors ${
                !ringkas ? 'text-violet-accent' : 'text-obsidian-muted hover:text-white'
              }`}
              title="Tampilan kartu"
              aria-label="Tampilan kartu"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setModeRingkas(true)}
              className={`rounded p-1 transition-colors ${
                ringkas ? 'text-violet-accent' : 'text-obsidian-muted hover:text-white'
              }`}
              title="Tampilan tabel"
              aria-label="Tampilan tabel"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {daftarTersaring.length === 0 ? (
        <p className="py-8 text-center text-xs text-white">
          Tidak ada data node yang cocok dengan filter ini.
        </p>
      ) : ringkas ? (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-obsidian-border text-xs text-obsidian-muted">
                <th className="py-2.5 pr-4 font-medium">Node</th>
                <th className="py-2.5 pr-4 font-medium">Alamat</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium">Kapasitas</th>
                <th className="py-2.5 pr-4 font-medium">Chunk</th>
                <th className="py-2.5 text-right font-medium">Heartbeat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-border/60 text-xs">
              {daftarTersaring.map((n) => {
                const hidup = n.status === 'hidup';
                const terpilih = nodeDipilih === n.node_id;

                return (
                  <tr
                    key={n.node_id}
                    onClick={() => onPilihNode?.(terpilih ? null : n.node_id)}
                    className={`cursor-pointer transition-colors ${
                      terpilih ? 'bg-obsidian-elevated' : 'hover:bg-obsidian-lowest'
                    }`}
                  >
                    <td
                      className={`py-2.5 pr-4 font-medium ${
                        terpilih ? 'text-violet-accent' : 'text-white'
                      }`}
                    >
                      {n.node_id}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-white">
                      {n.alamat.replace(/^https?:\/\//, '')}
                    </td>
                    <td
                      className={`py-2.5 pr-4 font-medium ${
                        hidup ? 'text-white' : 'text-crimson-accent'
                      }`}
                    >
                      {hidup ? 'Hidup' : 'Mati'}
                    </td>
                    <td className="w-56 py-2.5 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-obsidian-elevated">
                          <div
                            className={`h-full rounded-full ${
                              n.hampir_penuh
                                ? 'bg-crimson-accent'
                                : hidup
                                  ? 'bg-violet-accent'
                                  : 'bg-obsidian-border-strong'
                            }`}
                            style={{ width: `${Math.min(n.rasio_terpakai * 100, 100)}%` }}
                          />
                        </div>
                        <span className="w-24 shrink-0 text-right tabular-nums text-white">
                          {formatUkuran(n.kapasitas_terpakai)} ({formatPersen(n.rasio_terpakai)})
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-white">{n.jumlah_chunk}</td>
                    <td
                      className={`py-2.5 text-right tabular-nums ${
                        hidup ? 'text-white' : 'text-crimson-accent'
                      }`}
                    >
                      {hidup ? formatDetik(n.jeda_heartbeat) : formatWaktu(n.heartbeat_terakhir)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {daftarTersaring.map((n) => {
            const hidup = n.status === 'hidup';
            const rasioHb = Math.min(n.jeda_heartbeat / Math.max(ambangMati, 1), 1);
            const terpilih = nodeDipilih === n.node_id;

            return (
              <button
                key={n.node_id}
                type="button"
                onClick={() => onPilihNode?.(terpilih ? null : n.node_id)}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  terpilih
                    ? 'border-violet-accent bg-obsidian-elevated/60'
                    : 'border-obsidian-border bg-obsidian-lowest hover:border-obsidian-border-strong'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{n.node_id}</p>
                    <p className="truncate text-xs text-obsidian-muted">
                      {n.alamat.replace(/^https?:\/\//, '')}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium ${
                      hidup ? 'text-white' : 'text-crimson-accent'
                    }`}
                  >
                    {hidup ? 'Hidup' : 'Mati'}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs tabular-nums text-white">
                    <span>
                      {formatUkuran(n.kapasitas_terpakai)} / {formatUkuran(n.kapasitas_total)}
                    </span>
                    <span className="font-medium">{formatPersen(n.rasio_terpakai)}</span>
                  </div>
                  <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-obsidian-elevated">
                    <div
                      className="pointer-events-none absolute inset-y-0 z-10 w-px bg-obsidian-border-strong"
                      style={{ left: `${ambangPersen}%` }}
                    />
                    <div
                      className={`h-full rounded-full transition-all ${
                        n.hampir_penuh
                          ? 'bg-crimson-accent'
                          : hidup
                            ? 'bg-violet-accent'
                            : 'bg-obsidian-border-strong'
                      }`}
                      style={{ width: `${Math.min(n.rasio_terpakai * 100, 100)}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-obsidian-border pt-2.5 text-xs tabular-nums text-white">
                  <span>{n.jumlah_chunk} chunk</span>
                  <span className={hidup && rasioHb > 0.6 ? 'text-crimson-accent' : ''}>
                    {hidup
                      ? `Heartbeat ${formatDetik(n.jeda_heartbeat)}`
                      : `Terakhir ${formatWaktu(n.heartbeat_terakhir)}`}
                  </span>
                </div>

                {n.hampir_penuh && hidup && (
                  <p className="mt-2 text-xs text-crimson-accent">
                    Melewati ambang {ambangPersen}%, replika baru dialihkan.
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
