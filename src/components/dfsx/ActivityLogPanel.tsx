'use client';

import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  DfsxLogAktivitas,
  formatWaktu,
  kejadianBermasalah,
  labelKejadian,
} from '@/lib/dfsx/format';

interface ActivityLogPanelProps {
  log: DfsxLogAktivitas[];
}

type FilterLog = 'semua' | 'masalah' | 'pemulihan' | 'operasi';

function logBermasalah(l: DfsxLogAktivitas): boolean {
  if (kejadianBermasalah(l.jenis_kejadian)) return true;
  if (l.jenis_kejadian === 'self_healing') {
    const detail = l.detail || '';
    const adaGagal = /[1-9]\d*\s+gagal/i.test(detail);
    const nolPulih = /^0\s+chunk\s+dipulihkan/i.test(detail.trim());
    return adaGagal && nolPulih;
  }
  return false;
}

export default function ActivityLogPanel({ log }: ActivityLogPanelProps) {
  const [filter, setFilter] = useState<FilterLog>('semua');
  const [cari, setCari] = useState('');

  const hitungan = useMemo(() => {
    let masalah = 0;
    let pemulihan = 0;
    let operasi = 0;
    for (const l of log) {
      if (logBermasalah(l)) masalah += 1;
      else if (l.jenis_kejadian === 'self_healing' || l.jenis_kejadian === 'node_hidup')
        pemulihan += 1;
      else operasi += 1;
    }
    return { total: log.length, masalah, pemulihan, operasi };
  }, [log]);

  const logTersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return log.filter((l) => {
      const bermasalah = logBermasalah(l);
      const pulih =
        !bermasalah &&
        (l.jenis_kejadian === 'self_healing' || l.jenis_kejadian === 'node_hidup');

      if (filter === 'masalah' && !bermasalah) return false;
      if (filter === 'pemulihan' && !pulih) return false;
      if (filter === 'operasi' && (bermasalah || pulih)) return false;

      if (q) {
        const label = labelKejadian(l.jenis_kejadian).toLowerCase();
        const detail = (l.detail || '').toLowerCase();
        if (!label.includes(q) && !detail.includes(q) && !l.jenis_kejadian.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [log, filter, cari]);

  return (
    <section className="flex flex-col rounded-lg border border-obsidian-border bg-obsidian-surface p-5">
      <div className="flex items-baseline justify-between gap-2 border-b border-obsidian-border pb-3">
        <div className="flex items-baseline gap-3">
          <h3 className="text-sm font-medium text-white">Log aktivitas</h3>
          <span className="text-xs tabular-nums text-white">
            {logTersaring.length} dari {log.length}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[130px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-obsidian-muted" />
          <input
            type="text"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari kejadian..."
            className="h-8 w-full rounded-md border border-obsidian-border bg-obsidian-lowest pl-8 pr-7 text-xs text-white placeholder:text-obsidian-muted focus:border-violet-accent focus:outline-none"
          />
          {cari && (
            <button
              type="button"
              onClick={() => setCari('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-white hover:opacity-75"
              aria-label="Hapus pencarian log"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {(
            [
              { id: 'semua', label: 'Semua', count: hitungan.total },
              { id: 'masalah', label: 'Masalah', count: hitungan.masalah },
              { id: 'pemulihan', label: 'Pulih', count: hitungan.pemulihan },
              { id: 'operasi', label: 'Operasi', count: hitungan.operasi },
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

      {log.length === 0 ? (
        <p className="py-8 text-center text-xs text-white">Belum ada aktivitas tercatat.</p>
      ) : logTersaring.length === 0 ? (
        <p className="py-8 text-center text-xs text-white">
          Tidak ada log yang cocok dengan filter ini.
        </p>
      ) : (
        <ul className="mt-3 max-h-[340px] divide-y divide-obsidian-border/60 overflow-y-auto pr-1">
          {logTersaring.map((l, i) => {
            const bermasalah = logBermasalah(l);

            return (
              <li
                key={`${l.waktu}-${l.jenis_kejadian}-${i}`}
                className="flex items-start gap-3 py-2.5 text-xs"
              >
                <span className="w-14 shrink-0 tabular-nums text-obsidian-muted">
                  {formatWaktu(l.waktu)}
                </span>
                <div className="min-w-0 flex-1">
                  <span
                    className={`font-medium ${
                      bermasalah ? 'text-crimson-accent' : 'text-white'
                    }`}
                  >
                    {labelKejadian(l.jenis_kejadian)}
                  </span>
                  <p className="mt-0.5 break-words text-white">{l.detail || '-'}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
