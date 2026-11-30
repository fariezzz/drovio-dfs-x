'use client';

import React, { useCallback, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Loader2,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import {
  DfsxBerkasRingkas,
  DfsxVersiRingkas,
  formatTanggalWaktu,
  formatUkuran,
} from '@/lib/dfsx/format';

interface FileBrowserPanelProps {
  berkas: DfsxBerkasRingkas[];
  totalBerkas?: number;
  totalVersi?: number;
  onPerubahan: () => void;
}

type UrutBerkas = 'terbaru' | 'terbesar' | 'nama';

export default function FileBrowserPanel({
  berkas,
  totalBerkas,
  totalVersi,
  onPerubahan,
}: FileBrowserPanelProps) {
  const [terbuka, setTerbuka] = useState<string | null>(null);
  const [versi, setVersi] = useState<Record<string, DfsxVersiRingkas[]>>({});
  const [versiAktif, setVersiAktif] = useState<Record<string, number>>({});
  const [memuat, setMemuat] = useState<string | null>(null);
  const [memproses, setMemproses] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [infoSukses, setInfoSukses] = useState<string | null>(null);
  const [cari, setCari] = useState('');
  const [urut, setUrut] = useState<UrutBerkas>('terbaru');
  const [hashDisalin, setHashDisalin] = useState<string | null>(null);

  const muatVersi = useCallback(async (fileId: string) => {
    setMemuat(fileId);
    setGalat(null);
    try {
      const res = await fetch(`/api/dfsx/files/${fileId}/versions`, { cache: 'no-store' });
      const data = await res.json();
      if (!data.success) {
        setGalat(data.error || 'Daftar versi tidak dapat dimuat.');
        return;
      }
      setVersi((prev) => ({ ...prev, [fileId]: data.data.versi }));
      setVersiAktif((prev) => ({ ...prev, [fileId]: data.data.versi_aktif }));
    } catch (err) {
      setGalat((err as Error).message);
    } finally {
      setMemuat(null);
    }
  }, []);

  const bukaTutup = useCallback(
    (fileId: string) => {
      if (terbuka === fileId) {
        setTerbuka(null);
        return;
      }
      setTerbuka(fileId);
      // Selalu muat ulang versi terbaru agar perubahan dari luar langsung terlihat.
      void muatVersi(fileId);
    },
    [terbuka, muatVersi]
  );

  const lakukanRollback = useCallback(
    async (fileId: string, nama: string, tujuan: number) => {
      setMemproses(`${fileId}-${tujuan}`);
      setGalat(null);
      setInfoSukses(null);
      try {
        const res = await fetch(`/api/dfsx/files/${fileId}/versions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ versi: tujuan }),
        });
        const data = await res.json();
        if (!data.success) {
          setGalat(data.error || 'Rollback versi gagal.');
          return;
        }
        setVersiAktif((prev) => ({ ...prev, [fileId]: tujuan }));
        setInfoSukses(`Versi aktif "${nama}" dikembalikan ke v${tujuan}.`);
        setTimeout(() => setInfoSukses(null), 4000);
        void muatVersi(fileId);
        onPerubahan();
      } catch (err) {
        setGalat((err as Error).message);
      } finally {
        setMemproses(null);
      }
    },
    [muatVersi, onPerubahan]
  );

  const salinHash = (hash: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(hash);
      setHashDisalin(hash);
      setTimeout(() => setHashDisalin((cur) => (cur === hash ? null : cur)), 1500);
    }
  };

  const berkasTersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const hasil = q
      ? berkas.filter(
          (b) =>
            b.nama.toLowerCase().includes(q) ||
            (b.hash_berkas || '').toLowerCase().includes(q)
        )
      : [...berkas];

    hasil.sort((a, b) => {
      if (urut === 'terbesar') return (b.ukuran || 0) - (a.ukuran || 0);
      if (urut === 'nama') return a.nama.localeCompare(b.nama, 'id');
      return (b.diperbarui_pada || 0) - (a.diperbarui_pada || 0);
    });
    return hasil;
  }, [berkas, cari, urut]);

  const jumlahBerkasAsli = totalBerkas ?? berkas.length;
  const jumlahVersiAsli = useMemo(
    () => totalVersi ?? berkas.reduce((acc, b) => acc + (b.jumlah_versi || 0), 0),
    [berkas, totalVersi]
  );

  return (
    <section className="rounded-lg border border-obsidian-border bg-obsidian-surface p-5">
      <div className="flex flex-col gap-3 border-b border-obsidian-border pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-3">
          <h3 className="text-sm font-medium text-white">Berkas dan versioning</h3>
          <span className="text-xs tabular-nums text-white">
            {jumlahBerkasAsli > berkas.length
              ? `${berkas.length} terbaru dari ${jumlahBerkasAsli} berkas`
              : `${jumlahBerkasAsli} berkas`}
            {`, ${jumlahVersiAsli} versi`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="relative flex-1 sm:w-52 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-obsidian-muted" />
            <input
              type="text"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari nama atau hash..."
              className="h-8 w-full rounded-md border border-obsidian-border bg-obsidian-lowest pl-8 pr-7 text-xs text-white placeholder:text-obsidian-muted focus:border-violet-accent focus:outline-none"
            />
            {cari && (
              <button
                type="button"
                onClick={() => setCari('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white hover:opacity-75"
                aria-label="Hapus pencarian"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            {(
              [
                { id: 'terbaru', label: 'Terbaru' },
                { id: 'terbesar', label: 'Terbesar' },
                { id: 'nama', label: 'A-Z' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setUrut(opt.id)}
                className={`pb-0.5 transition-colors ${
                  urut === opt.id
                    ? 'border-b-2 border-violet-accent font-medium text-white'
                    : 'text-obsidian-muted hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {galat && <p className="mt-3 text-xs text-crimson-accent">{galat}</p>}
      {infoSukses && <p className="mt-3 text-xs text-violet-accent">{infoSukses}</p>}

      {berkas.length === 0 ? (
        <p className="py-10 text-center text-xs text-white">
          Belum ada berkas tersimpan di DFS-X.
        </p>
      ) : berkasTersaring.length === 0 ? (
        <p className="py-8 text-center text-xs text-white">
          Tidak ada berkas yang cocok dengan &ldquo;{cari}&rdquo;.
        </p>
      ) : (
        <ul className="mt-1 max-h-[380px] divide-y divide-obsidian-border/60 overflow-y-auto pr-1">
          {berkasTersaring.map((b) => {
            const aktif = versiAktif[b.file_id] ?? b.versi_aktif;
            const sedangTerbuka = terbuka === b.file_id;

            return (
              <li key={b.file_id} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white" title={b.nama}>
                      {b.nama}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs tabular-nums text-white">
                      <span>{formatUkuran(b.ukuran)}</span>
                      <span>v{aktif}</span>
                      <span>{b.jumlah_chunk ?? 0} chunk</span>
                      <span className="text-obsidian-muted">
                        {formatTanggalWaktu(b.diperbarui_pada)}
                      </span>
                      {b.hash_berkas && (
                        <button
                          type="button"
                          onClick={() => salinHash(b.hash_berkas!)}
                          title="Salin hash lengkap"
                          className="inline-flex items-center gap-1 text-obsidian-muted transition-colors hover:text-white"
                        >
                          <span>{b.hash_berkas.slice(0, 10)}</span>
                          {hashDisalin === b.hash_berkas ? (
                            <Check className="h-3 w-3 text-violet-accent" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-60" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-4 text-xs">
                    <button
                      type="button"
                      onClick={() => bukaTutup(b.file_id)}
                      className={`inline-flex items-center gap-1 transition-colors ${
                        sedangTerbuka
                          ? 'font-medium text-violet-accent'
                          : 'text-white hover:text-violet-accent'
                      }`}
                    >
                      <span>{b.jumlah_versi} versi</span>
                      {sedangTerbuka ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <a
                      href={`/api/dfsx/files/${encodeURIComponent(b.file_id)}/content`}
                      className="inline-flex items-center gap-1 font-medium text-violet-accent transition-opacity hover:opacity-80"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh</span>
                    </a>
                  </div>
                </div>

                {sedangTerbuka && (
                  <div className="mt-3 border-l border-obsidian-border pl-4">
                    {memuat === b.file_id ? (
                      <p className="flex items-center gap-1.5 py-1 text-xs text-white">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Memuat riwayat versi...
                      </p>
                    ) : (
                      <ul className="divide-y divide-obsidian-border/50">
                        {(versi[b.file_id] || []).map((v) => {
                          const iniAktif = v.versi === aktif;
                          const kunciProses = `${b.file_id}-${v.versi}`;

                          return (
                            <li
                              key={v.versi}
                              className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-xs tabular-nums text-white"
                            >
                              <span className={iniAktif ? 'font-medium text-violet-accent' : ''}>
                                v{v.versi}
                                {iniAktif ? ' (aktif)' : ''}
                              </span>
                              <span>{formatUkuran(v.ukuran)}</span>
                              <span>{v.jumlah_chunk} chunk</span>
                              <span className="hidden text-obsidian-muted sm:inline">
                                {v.hash_berkas.slice(0, 12)}
                              </span>
                              <span className="hidden text-obsidian-muted md:inline">
                                {formatTanggalWaktu(v.dibuat_pada)}
                              </span>

                              <div className="ml-auto flex shrink-0 items-center gap-3">
                                <a
                                  href={`/api/dfsx/files/${encodeURIComponent(b.file_id)}/content?versi=${v.versi}`}
                                  className="text-white transition-colors hover:text-violet-accent"
                                >
                                  Unduh
                                </a>
                                {!iniAktif && (
                                  <button
                                    type="button"
                                    onClick={() => void lakukanRollback(b.file_id, b.nama, v.versi)}
                                    disabled={memproses === kunciProses}
                                    className="inline-flex items-center gap-1 font-medium text-violet-accent transition-opacity hover:opacity-80 disabled:opacity-50"
                                  >
                                    {memproses === kunciProses ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Undo2 className="h-3 w-3" />
                                    )}
                                    Rollback
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
