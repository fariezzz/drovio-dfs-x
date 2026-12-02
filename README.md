# Drovio DFS-X

**Drovio: Self-Healing Distributed File Storage dengan Deduplikasi, Consistency Control, Versioning, dan Replikasi Adaptif Berbasis Monitoring Real-Time**

Repositori ini memuat implementasi lengkap **Drovio Cloud-based Distributed File Storage (DFS-X)**, yaitu sistem penyimpanan berkas terdistribusi berbasis komputasi awan yang terintegrasi dengan antarmuka web pengelolaan media, kompresi, konversi berkas, dan dashboard pemantauan real-time.

| Keterangan | Isi |
| --- | --- |
| Mata kuliah | Komputasi Paralel dan Terdistribusi, Tema 5 |
| Jenis proyek | Ujian Akhir Semester (UAS) Ganjil 2026/2027 |
| Penulis | Muhammad Fariez Riziq Ilham, Nomor Induk Mahasiswa (NIM) 247006111146 |
| Program studi | Informatika, Fakultas Teknik, Universitas Siliwangi (Kelas E, Kelompok 2) |
| Dosen pengampu | Ir. Randi Rizal, Ph.D. |

Untuk dokumentasi teknis mendalam mengenai arsitektur klaster, kontrak Application Programming Interface (API), skrip pengujian performa, serta rincian hasil uji resmi, lihat [dfs-x/README.md](dfs-x/README.md).

---

## 1. Ikhtisar Sistem

### A. Lapisan Penyimpanan Terdistribusi (DFS-X)
- **Klaster Master dan Data Node:** 1 master node (port `9100`, metadata SQLite mode Write-Ahead Logging (WAL)) dan 3 data node default (port `9101` dan seterusnya) yang dapat diskalakan hingga 16 node lewat profil Docker Compose (`n4`, `n8`, `n16`).
- **Chunking 4 Megabyte (MB) dan Verifikasi Secure Hash Algorithm 256-bit (SHA-256):** Setiap berkas dipecah menjadi chunk 4 MB dan diverifikasi keutuhannya dengan SHA-256 saat diunduh kembali.
- **Deduplikasi Tingkat Chunk:** Chunk dengan hash SHA-256 identik tidak ditulis ulang ke disk, cukup menambah referensi pada metadata master.
- **Consistency Control dan Versioning Linear:** Faktor replikasi 2 dan replika minimum 2 memastikan penulisan baru hanya disahkan setelah kedua salinan tersimpan. Unggahan dengan nama sama membuat versi linear (`v1`, `v2`, `v3`) lengkap dengan rollback instan.
- **Replikasi Adaptif dan Self-Healing:** Penempatan chunk menghindari node yang melewati ambang penuh `85%`. Heartbeat setiap 5 detik dan ambang mati 15 detik memicu pemulihan replika otomatis saat data node mati.
- **Dashboard Monitoring Real-Time (`/dfsx`):** Menampilkan status klaster, 4 Key Performance Indicator (KPI) utama, distribusi beban per node, tren sesi, status setiap data node, analisis deduplikasi, browser berkas dengan rollback versi, peta replika chunk, serta log aktivitas melalui `GET /api/dfsx/status`.

### B. Antarmuka Aplikasi Klien Drovio
Seluruh hasil pengolahan berkas di antarmuka Drovio otomatis diarsipkan ke DFS-X dan dilayani kembali dari klaster terdistribusi tersebut:
- **Kompresor Berkas:** Optimasi gambar (Joint Photographic Experts Group (JPEG), Portable Network Graphics (PNG), WebP, AVIF, TIFF), dokumen Portable Document Format (PDF), video/audio (FFmpeg), dan berkas generik (GZIP).
- **Konverter Format Berkas:** Konversi antar format gambar (termasuk gambar ke PDF), video (`mp4`, `webm`, `mkv`, `gif`, `mp3`), dan audio (`mp3`, `wav`, `m4a`, `ogg`, `flac`).
- **Pengunduh Media dan Pemotong Video:** Pengunduh tautan media publik (`yt-dlp` dan FFmpeg), mode batch, serta pemotong durasi visual. *(Catatan jujur: pengujian `yt-dlp` dari ujung ke ujung belum dilakukan.)*
- **Pembersihan Area Kerja Lokal:** Mesin pembersihan berkala menjaga folder sementara `downloads/` tetap bersih dengan retensi fleksibel dan riwayat privat per sesi browser.
- **Tema Gelap/Terang dan Navigasi Responsif:** Mendukung tema gelap dan terang tanpa kedip serta bilah navigasi mobile 5 tab (Unduh, Kompres, Konversi, Riwayat, dan DFS-X).

---

## 2. Prasyarat Sistem

1. **Docker Desktop** (wajib, untuk menjalankan klaster master dan data node DFS-X)
2. **Node.js** (v18.17.0 ke atas) dan **npm** (wajib, untuk antarmuka web dan dashboard `/dfsx`)
3. **Python 3.10+** (wajib untuk menjalankan skrip pengujian klaster di `dfs-x/tests/`, tanpa dependensi eksternal karena hanya memakai pustaka standar Python)
4. **FFmpeg & FFprobe** serta **yt-dlp** *(opsional, hanya dibutuhkan jika menggunakan fitur pengunduh dan konverter media pada antarmuka Drovio; tidak diperlukan untuk menjalankan klaster DFS-X, dashboard `/dfsx`, maupun seluruh skrip pengujian klaster)*

Di Windows 11, dependensi media opsional tersebut dapat dipasang lewat WinGet:

```powershell
winget install yt-dlp
winget install Gyan.FFmpeg
```

---

## 3. Instalasi dan Menjalankan Aplikasi dari Nol

### Langkah 1: Nyalakan klaster DFS-X (Master + 3 Data Node)

Buka terminal di root folder proyek (hasil ekstrak arsip atau klon repositori), pastikan **Docker Desktop** sudah berjalan, lalu nyalakan stack default:

```bash
cd dfs-x
docker compose up -d --build
```

Perintah di atas langsung menggunakan seluruh parameter bawaan yang sudah terpasang di `dfs-x/docker-compose.yml`. Bila ingin menyesuaikan parameter klaster, salin dulu `config/.env.example` menjadi `config/.env` (PowerShell/Bash: `cp config/.env.example config/.env`; Command Prompt: `copy config\.env.example config\.env`), lalu jalankan:

```bash
docker compose --env-file config/.env up -d --build
```

Verifikasi bahwa master aktif dan ketiga data node sudah terhubung (`node_hidup` bernilai `3`):

```bash
curl http://127.0.0.1:9100/health
```

### Langkah 2: Jalankan aplikasi web Drovio dan dashboard monitoring

Kembali ke root folder proyek (`cd ..`). Berkas `.env.local` bersifat opsional karena aplikasi secara bawaan sudah mengarah ke `http://127.0.0.1:9100` dengan `DFSX_ENABLED=true`. Bangun dan jalankan aplikasi Next.js:

```bash
npm install
npm run build
npm run start
```

Setelah berjalan:
- Aplikasi utama Drovio dapat dibuka di `http://127.0.0.1:48888`
- Dashboard monitoring DFS-X dapat dibuka di `http://127.0.0.1:48888/dfsx`
- Status sistem dapat diperiksa lewat `GET http://127.0.0.1:48888/api/dfsx/status`

### Langkah 3: Verifikasi cepat dan cara menghentikan sistem

Untuk memverifikasi fungsi inti (upload, deduplikasi, versioning `v1-v3`, dan rollback) dalam hitungan detik tanpa perlu membuat 100 berkas dummy 5 Gigabyte (GB) terlebih dahulu, jalankan:

```bash
npm test
python dfs-x/tests/test_dedup_versioning.py --ukuran-mb 16 --ulangi 3
```

Untuk menghentikan klaster DFS-X setelah selesai digunakan:

```bash
cd dfs-x
docker compose down          # hentikan container, pertahankan volume data
docker compose down -v       # hentikan container dan bersihkan seluruh volume data
```

---

## 4. Konfigurasi Lingkungan (`.env.local`)

Salin [.env.example](.env.example) menjadi `.env.local` pada root repositori bila ingin menyesuaikan parameter berikut:

```env
# Direktori kerja sementara dan batas proses Drovio
DOWNLOAD_DIR=./downloads
MAX_CONCURRENT_DOWNLOADS=1
MAX_DURATION_MINUTES=180
AUTO_CLEANUP_MINUTES=60
PORT=48888
HOST=0.0.0.0

# Integrasi penyimpanan terdistribusi DFS-X
DFSX_MASTER_URL=http://127.0.0.1:9100
DFSX_ENABLED=true
DFSX_PRUNE_LOCAL=false
DFSX_TIMEOUT_MS=600000
DFSX_STATE_DIR=./state
```

Konfigurasi parameter klaster DFS-X (`CHUNK_SIZE_MB`, `REPLICATION_FACTOR`, `MIN_REPLICAS`, `HEARTBEAT_INTERVAL_SECONDS`, dan lainnya) diatur terpisah di `dfs-x/config/.env` (lihat [dfs-x/config/.env.example](dfs-x/config/.env.example)).

---

## 5. Ringkasan Hasil Uji Terverifikasi

Pengujian resmi dijalankan pada satu laptop ASUS VivoBook M1403QA (AMD Ryzen 5 5600H 6 core, Random Access Memory (RAM) 16 Gigabyte (GB), Windows 11, Docker Desktop) sebagai simulasi klaster container:

- **Uji Massal (100 berkas x 50 MB, 3 node):** 100/100 upload berhasil (`184,74` detik, `27,07` Megabyte per detik (MB/s), latensi rata-rata `7,35` detik) dan 100/100 download berhasil dengan seluruh hash SHA-256 cocok (`22,01` detik, `227,18` MB/s, latensi rata-rata `0,79` detik).
- **Uji Fault Tolerance (`datanode-2` dimatikan):** Deteksi node mati dalam `16,12` detik (ambang `15` detik), `175` chunk dipulihkan otomatis (`0` gagal) dalam `46,45` detik, dan `20/20` download saat node mati lolos verifikasi hash.
- **Uji Skalabilitas (2, 4, 8, dan 16 node) & Deduplikasi:** Hasil lengkap, analisis efek cache pada efisiensi di atas 1, perbedaan baseline antar-run, bottleneck serialisasi upload di master, serta saturasi download di sekitar `282 MB/s` terdokumentasi rinci di [dfs-x/README.md](dfs-x/README.md).

---

## 6. Pengujian Otomatis dan Pemeriksaan Kode

```bash
# Menjalankan 25 unit test aplikasi dan logika inti DFS-X
npm test

# Memeriksa validitas tipe TypeScript
npx tsc --noEmit
```

Untuk menjalankan skrip pengujian klaster (upload massal, skalabilitas, fault tolerance, deduplikasi, dan pembangkitan grafik), ikuti panduan pada Bagian 6 di [dfs-x/README.md](dfs-x/README.md).

---

## 7. Keamanan dan Privasi

- **Proteksi Anti-Server-Side Request Forgery (SSRF):** Validasi Uniform Resource Locator (URL) dan resolusi Domain Name System (DNS) menolak protokol non-Hypertext Transfer Protocol (HTTP)/HTTPS, loopback, dan alamat jaringan privat.
- **Sanitasi Nama Berkas dan Path:** Membersihkan karakter terlarang Windows, membatasi panjang byte UTF-8, dan mencegah directory traversal.
- **Eksekusi Aman Proses Anak:** Menggunakan `spawn` dengan argumen array dan `shell: false`.
- **Berkas Rahasia Terisolasi:** Berkas konfigurasi lokal dan kredensial (`.env.local`, `data/youtube-cookies.txt`, `bin/`, `downloads/`, `state/*.json`) diabaikan oleh Git melalui `.gitignore`.

---

## 8. Struktur Direktori Proyek

```text
├── dfs-x/                          # Inti layanan DFS-X (Python standard library & Docker)
│   ├── common/                     # Modul bersama (dfsx_core.py, http_mini.py)
│   ├── master/                     # Master node & metadata SQLite WAL
│   ├── datanode/                   # Layanan penyimpanan chunk & heartbeat
│   ├── config/.env.example         # Parameter klaster DFS-X
│   ├── tests/                      # Skrip uji performa, data hasil raw/, dan grafik charts/
│   ├── docker-compose.yml          # Orkestrasi 1 master + 3 sampai 16 data node
│   └── README.md                   # Dokumentasi teknis lengkap DFS-X
├── src/
│   ├── app/
│   │   ├── dfsx/page.tsx           # Halaman dashboard monitoring real-time (/dfsx)
│   │   ├── api/                    # Route handler API (dfsx, jobs, compress, convert, media)
│   │   ├── globals.css             # Token warna tema gelap/terang
│   │   ├── layout.tsx              # Root layout
│   │   └── page.tsx                # Antarmuka utama aplikasi Drovio
│   ├── components/
│   │   ├── dfsx/                   # Komponen dashboard monitoring (6 panel modular)
│   │   └── ...                     # Komponen kompresor, konverter, pengunduh, dan navbar
│   └── lib/
│       ├── dfsx/                   # Adapter HTTP, registry, pengarsipan, dan format DFS-X
│       ├── compressor/             # Layanan kompresi gambar, PDF, media, generik
│       ├── converter/              # Layanan konversi format berkas
│       └── ...                     # Konfigurasi, antrean pekerjaan, keamanan, cleanup
├── tests/                          # Unit test otomatis (termasuk dfsx.test.mjs)
├── .env.example                    # Contoh konfigurasi lingkungan aplikasi web
└── package.json
```
