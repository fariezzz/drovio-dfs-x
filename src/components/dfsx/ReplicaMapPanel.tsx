'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Search, X } from 'lucide-react';
import { DfsxPetaReplika, formatUkuran } from '@/lib/dfsx/format';

interface ReplicaMapPanelProps {
  peta: DfsxPetaReplika[];
  totalChunkUnik?: number;
  faktorReplikasi: number;
  nodeHidup: string[];
  nodeDipilih?: string | null;
  onHapusFilterNode?: () => void;
}

type FilterChunk = 'semua' | 'kurang' | 'dedup';

export default function ReplicaMapPanel({
  peta,
  totalChunkUnik,
  faktorReplikasi,
  nodeHidup,
  nodeDipilih = null,
  onHapusFilterNode,
}: ReplicaMapPanelProps) {
  const [cari, setCari] = useState('');
  const [filter, setFilter] = useState<FilterChunk>('semua');
  const [hashDisalin, setHashDisalin] = useState<string | null>(null);

  const setNodeHidup = useMemo(() => new Set(nodeHidup), [nodeHidup]);

  const hitungan = useMemo(() => {
    let kurang = 0;
    let dedup = 0;
    for (const c of peta) {
      if (c.jumlah_replika < faktorReplikasi) kurang += 1;
      if (c.jumlah_referensi > 1) dedup += 1;
    }
    return { total: peta.length, kurang, dedup };
  }, [peta, faktorReplikasi]);

  const petaTersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return peta.filter((c) => {
      const daftarNode = (c.node_list || '')
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);

      if (nodeDipilih && !daftarNode.includes(nodeDipilih)) return false;
      if (filter === 'kurang' && c.jumlah_replika >= faktorReplikasi) return false;
      if (filter === 'dedup' && c.jumlah_referensi <= 1) return false;
      if (q && !c.chunk_hash.toLowerCase().includes(q) && !daftarNode.some((n) => n.includes(q))) {
        return false;
      }
      return true;
    });
  }, [peta, cari, filter, faktorReplikasi, nodeDipilih]);

  const salinHash = (hash: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(hash);
      setHashDisalin(hash);
      setTimeout(() => setHashDisalin((cur) => (cur === hash ? null : cur)), 1500);
    }
  };

  return (
    <section className="flex flex-col rounded-lg border border-obsidian-border bg-obsidian-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-obsidian-border pb-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h3 className="text-sm font-medium text-white">Peta replika chunk</h3>
          <span className="text-xs tabular-nums text-white">
            {totalChunkUnik && totalChunkUnik > peta.length
              ? `${petaTersaring.length}/${peta.length} sampel (${totalChunkUnik} unik)`
              : `${petaTersaring.length} dari ${peta.length}`}
          </span>
        </div>

        {nodeDipilih && (
          <button
            type="button"
            onClick={onHapusFilterNode}
            className="inline-flex items-center gap-1 text-xs font-medium text-violet-accent hover:opacity-80"
          >
            <span>Filter: {nodeDipilih.replace('datanode-', 'dn-')}</span>
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[140px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-obsidian-muted" />
          <input
            type="text"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Filter hash atau node..."
            className="h-8 w-full rounded-md border border-obsidian-border bg-obsidian-lowest pl-8 pr-7 text-xs text-white placeholder:text-obsidian-muted focus:border-violet-accent focus:outline-none"
          />
          {cari && (
            <button
              type="button"
              onClick={() => setCari('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white hover:opacity-75"
              aria-label="Hapus filter"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs">
          {(
            [
              { id: 'semua', label: 'Semua', count: hitungan.total },
              { id: 'kurang', label: 'Kurang', count: hitungan.kurang },
              { id: 'dedup', label: 'Dedup', count: hitungan.dedup },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`pb-0.5 tabular-nums transition-colors ${
                filter === tab.id
                  ? 'border-b-2 border-violet-accent font-medium text-white'
                  : 'text-obsidian-muted hover:text-white'
              }`}
            >
              {tab.label} {tab.count}
            </button>
          ))}
        </div>
      </div>

      {peta.length === 0 ? (
        <p className="py-8 text-center text-xs text-white">Belum ada chunk tersimpan.</p>
      ) : petaTersaring.length === 0 ? (
        <p className="py-8 text-center text-xs text-white">
          Tidak ada chunk yang cocok dengan filter aktif.
        </p>
      ) : (
        <div className="mt-3 max-h-[340px] overflow-y-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 z-10 bg-obsidian-surface">
              <tr className="border-b border-obsidian-border text-xs text-obsidian-muted">
                <th className="py-2 pr-3 font-medium">Hash</th>
                <th className="py-2 pr-3 font-medium">Ukuran</th>
                <th className="py-2 pr-3 font-medium">Ref</th>
                <th className="py-2 pr-3 font-medium">RF</th>
                <th className="py-2 font-medium">Lokasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-obsidian-border/60 text-xs tabular-nums text-white">
              {petaTersaring.map((c) => {
                const daftarNode = (c.node_list || '')
                  .split(',')
                  .map((n) => n.trim())
                  .filter(Boolean);
                const kurang = c.jumlah_replika < faktorReplikasi;

                return (
                  <tr key={c.chunk_hash} className="hover:bg-obsidian-lowest">
                    <td className="py-2 pr-3">
                      <button
                        type="button"
                        onClick={() => salinHash(c.chunk_hash)}
                        title="Salin hash lengkap"
                        className="inline-flex items-center gap-1 text-white transition-opacity hover:opacity-75"
                      >
                        <span>{c.chunk_hash.slice(0, 10)}</span>
                        {hashDisalin === c.chunk_hash ? (
                          <Check className="h-3 w-3 text-violet-accent" />
                        ) : (
                          <Copy className="h-3 w-3 opacity-50" />
                        )}
                      </button>
                    </td>
                    <td className="py-2 pr-3">{formatUkuran(c.ukuran)}</td>
                    <td
                      className={`py-2 pr-3 ${
                        c.jumlah_referensi > 1 ? 'font-medium text-violet-accent' : ''
                      }`}
                    >
                      {c.jumlah_referensi}x
                    </td>
                    <td className={`py-2 pr-3 ${kurang ? 'text-crimson-accent' : ''}`}>
                      {c.jumlah_replika}/{faktorReplikasi}
                    </td>
                    <td className="py-2">
                      {daftarNode.length === 0 ? (
                        <span className="text-crimson-accent">Tanpa replika</span>
                      ) : (
                        <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                          {daftarNode.map((n) => (
                            <span
                              key={n}
                              className={
                                setNodeHidup.has(n)
                                  ? n === nodeDipilih
                                    ? 'font-medium text-violet-accent'
                                    : 'text-white'
                                  : 'text-crimson-accent line-through'
                              }
                            >
                              {n.replace('datanode-', 'dn-')}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
