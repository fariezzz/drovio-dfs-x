# Drovio DFS-X

**Drovio: Self-Healing Distributed File Storage dengan Deduplikasi, Consistency Control, Versioning, dan Replikasi Adaptif Berbasis Monitoring Real-Time**

Cloud-based Distributed File Storage (DFS-X) adalah sistem penyimpanan berkas terdistribusi yang menjadi lapisan penyimpanan utama aplikasi Drovio. Drovio melayani pengolahan berkas (pengunduhan, konversi, dan kompresi) di lapisan antarmuka, sedangkan seluruh berkas hasil disimpan, direplikasi, diverifikasi, dan diambil kembali dari klaster DFS-X. Folder unduhan lokal hanya berfungsi sebagai area kerja sementara.

| Keterangan | Isi |
| --- | --- |
| Mata kuliah | Komputasi Paralel dan Terdistribusi, 3 Satuan Kredit Semester (SKS) |
| Tugas | Ujian Akhir Semester (UAS) Ganjil 2026/2027, Tema 5: Cloud-based Distributed File Storage |
| Kelompok | Kelompok 2 (penulis tunggal) |
| Penyusun | Muhammad Fariez Riziq Ilham, Nomor Induk Mahasiswa (NIM) 247006111146, Kelas E |
| Program studi | Informatika, Fakultas Teknik, Universitas Siliwangi |
| Dosen pengampu | Ir. Randi Rizal, Ph.D. |

---

## 1. Arsitektur

Klaster DFS-X terdiri dari satu master node dan data node yang jumlahnya dapat diskalakan. Konfigurasi default memakai 1 master node dan 3 data node, masing-masing berjalan sebagai container Docker terpisah dengan volume penyimpanan sendiri, dan dapat diskalakan hingga 16 data node melalui profil Docker Compose (`n4`, `n8`, dan `n16`).

```text
                   Drovio (Next.js, port 48888)
                   Dashboard monitoring: /dfsx
                   src/lib/dfsx/ adapter penyimpanan
                              |
                              v
        +---------------- Master node (port 9100) ----------------+
        |  Metadata SQLite (WAL): berkas, versi, chunk, replika   |
        |  Penempatan chunk, consistency control, self-healing    |
        +---------------------------------------------------------+
            |                    |                     |
            v                    v                     v
      datanode-1           datanode-2            datanode-3
      port 9101            port 9102             port 9103
      isi chunk 4 MB       isi chunk 4 MB        isi chunk 4 MB
      heartbeat 5 detik    heartbeat 5 detik     heartbeat 5 detik
```

Pembagian peran:

- **Master node menyimpan metadata, bukan isi berkas.** Master mencatat daftar berkas, nomor versi, urutan chunk, hash Secure Hash Algorithm 256-bit (SHA-256), lokasi replika, status node, dan log aktivitas di SQLite dengan mode Write-Ahead Logging (WAL). Isi chunk tidak pernah masuk ke basis data master.
- **Data node menyimpan isi chunk saja.** Data node tidak mengetahui berkas, versi, atau urutan chunk karena seluruh pemetaan tersebut dikelola master.
- **Pemulihan berjalan antar data node.** Saat self-healing, master hanya memerintahkan node tujuan menarik chunk langsung dari node sumber yang masih hidup, sehingga isi chunk tidak perlu melintasi master.

### Pilihan teknologi dan alasannya

| Aspek | Pilihan | Alasan |
| --- | --- | --- |
| Protokol antar-node | Representational State Transfer (REST) melalui Hypertext Transfer Protocol (HTTP) | Lebih mudah diperiksa saat demo dengan `curl` dan dashboard, serta tidak memerlukan kompilasi stub seperti pada Remote Procedure Call (gRPC) |
| Bahasa layanan | Python, hanya pustaka standar | Image Docker tetap kecil dan dapat dibangun tanpa dependensi eksternal, penting saat 16 node berjalan di satu mesin |
| Metadata | SQLite dengan mode WAL | Ringan dan memadai untuk satu master tanpa layanan basis data tambahan |
| Hash | SHA-256 | Dipakai sebagai identitas chunk sekaligus verifikasi keutuhan data saat baca |
| Orkestrasi | Docker Compose dengan profil | Jumlah node dapat diubah lewat profil `n4`, `n8`, dan `n16` tanpa berkas compose terpisah |

### Batasan desain yang disadari

- **Single point of failure pada master node:** Bila master mati, permintaan baca maupun tulis tidak dapat dilayani meskipun isi chunk masih tersimpan di data node. Replikasi master berada di luar ruang lingkup proyek ini.
- **Simulasi klaster pada satu mesin:** Seluruh pengujian dijalankan pada satu laptop ASUS VivoBook M1403QA dengan prosesor AMD Ryzen 5 5600H 6 core, Random Access Memory (RAM) 16 Gigabyte (GB), sistem operasi Windows 11, dan Docker Desktop. Semua node adalah container di mesin yang sama, bukan 16 mesin fisik terpisah.

---

## 2. Menjalankan sistem dari nol

### Prasyarat

- Docker Desktop aktif di Windows 11. Di Windows Subsystem for Linux (WSL), gunakan distro Ubuntu secara eksplisit (`wsl -d Ubuntu`) atau jalankan Docker langsung dari Windows secara native.
- Python 3.10 atau lebih baru untuk menjalankan skrip pengujian dari host.
- Node.js 18.17 atau lebih baru untuk menjalankan aplikasi Drovio dan dashboard monitoring.
- Ruang disk kosong yang cukup. Pengujian 100 berkas berukuran 50 Megabyte (MB) dengan faktor replikasi 2 membutuhkan sekitar 15 GB ruang disk termasuk replika.

### Menyalakan stack DFS-X

Nyalakan stack default (1 master dan 3 data node) langsung dari folder `dfs-x/` menggunakan parameter bawaan di `docker-compose.yml`:

```bash
cd dfs-x
docker compose up -d --build
```

Bila ingin memakai berkas lingkungan kustom, salin `config/.env.example` menjadi `config/.env` (PowerShell/Bash: `cp config/.env.example config/.env`; Command Prompt: `copy config\.env.example config\.env`), lalu jalankan dengan `--env-file`:

```bash
docker compose --env-file config/.env up -d --build
```

Periksa bahwa master hidup dan ketiga data node sudah terdaftar:

```bash
curl http://127.0.0.1:9100/health
```

Keluaran yang diharapkan menunjukkan `node_hidup` bernilai 3:

```json
{"status": "hidup", "peran": "master", "node_hidup": 3, "node_total": 3,
 "chunk_size": 4194304, "replication_factor": 2, "min_replicas": 2,
 "replikasi_adaptif": true}
```

Menghentikan sistem:

```bash
docker compose down          # hentikan dan hapus container
docker compose down -v       # hapus juga seluruh volume data
```

### Mengubah jumlah data node

Profil Docker Compose menyediakan konfigurasi 4, 8, dan 16 data node, sedangkan konfigurasi 2 node dilakukan dengan menghentikan `datanode-3`:

```bash
docker compose --profile n4 up -d      # 4 node
docker compose --profile n8 up -d      # 8 node
docker compose --profile n16 up -d     # 16 node
docker compose stop datanode-3         # turun ke 2 node
```

### Menjalankan Drovio dan dashboard monitoring

Dari root repositori:

```bash
npm install
npm run build
npm run start
```

- Aplikasi Drovio berjalan di `http://127.0.0.1:48888`.
- Dashboard monitoring real-time ada di `http://127.0.0.1:48888/dfsx`.
- Status klaster dapat dibaca melalui Application Programming Interface (API) `GET http://127.0.0.1:48888/api/dfsx/status`.
- Konfigurasi integrasi berada di `.env.local` pada root proyek (bawaan `DFSX_MASTER_URL=http://127.0.0.1:9100`).

---

## 3. Konfigurasi

Seluruh parameter operasional berasal dari `dfs-x/config/.env.example` dan `dfs-x/docker-compose.yml` sehingga dapat diatur tanpa menyentuh kode layanan. Hasil uji terverifikasi pada Bagian 7 memakai nilai berikut:

| Variabel | Nilai awal | Keterangan |
| --- | ---: | --- |
| `CHUNK_SIZE_MB` | `4` | Ukuran potongan berkas dalam MB |
| `REPLICATION_FACTOR` | `2` | Jumlah salinan setiap chunk unik (tahan 1 node mati) |
| `MIN_REPLICAS` | `2` | Replika minimum yang wajib tertulis sebelum penulisan diakui |
| `HEARTBEAT_INTERVAL_SECONDS` | `5` | Jeda pengiriman heartbeat data node ke master (detik) |
| `NODE_DEAD_THRESHOLD_SECONDS` | `15` | Ambang jeda heartbeat sebelum node ditandai mati (detik) |
| `HEAL_INTERVAL_SECONDS` | `5` | Jeda antar siklus pemeriksaan self-healing di master (detik) |
| `ADAPTIVE_REPLICATION` | `1` | Mode penempatan replika adaptif berbasis kapasitas dan kesehatan node |
| `CAPACITY_WARN_RATIO` | `0.85` | Rasio pemakaian kapasitas yang menandai node hampir penuh (85%) |
| `NODE_CAPACITY_MB` | `8192` | Kapasitas logis per data node dalam MB (8 GB) |
| `MASTER_IO_WORKERS` | `8` | Jumlah pekerja paralel master saat menyebar dan merakit chunk |
| `CHUNK_READ_TIMEOUT_SECONDS` | `10` | Batas waktu baca satu chunk dari satu replika sebelum failover (detik) |
| `MASTER_PUBLIC_PORT` | `9100` | Port publik master node yang dipetakan ke `127.0.0.1` |

Konfigurasi aktif dapat diperiksa melalui `GET /config` pada master.

---

## 4. Cara kerja enam fitur utama

### 4.1 Pemotongan berkas (chunking) dan verifikasi hash

Setiap berkas dipecah menjadi chunk berukuran tetap 4 MB. Master mencatat urutan chunk beserta lokasi node penyimpannya. Saat berkas diunduh, chunk diambil dari data node, dirakit sesuai urutan, lalu hash SHA-256 berkas hasil rakitan dicocokkan ulang dengan hash asal. Ketidakcocokan hash diperlakukan sebagai kegagalan baca.

### 4.2 Replikasi dan fault tolerance

Setiap chunk unik disimpan pada 2 data node berbeda (`REPLICATION_FACTOR = 2`). Ketika satu data node mati, pembacaan otomatis berpindah (failover) ke replika pada node sehat lain. Daftar replika diurutkan dari heartbeat terbaru dengan batas waktu baca 10 detik agar node yang baru mati tidak menghambat pembacaan.

### 4.3 Deduplikasi konten tingkat chunk

Sebelum chunk disimpan, hash SHA-256 dihitung lebih dulu. Jika hash sudah dikenal dan masih memiliki replika aktif di node hidup, chunk fisik tidak ditulis ulang dan master hanya menambah hitungan referensi. Pemeriksaan keberadaan replika aktif mencegah deduplikasi menunjuk ke chunk yang salinan fisiknya sudah hilang.

### 4.4 Consistency control dan versioning linear

Penulisan hanya disahkan bila jumlah replika minimum (`MIN_REPLICAS = 2`) terpenuhi untuk seluruh chunk. Pada mode dua tahap, master memverifikasi ulang keadaan replika saat commit dan menolak dengan kode HTTP `409` jika masih ada chunk di bawah batas minimum. Nomor versi diberikan dalam transaksi terkunci sehingga urutan versi tetap rapi.

Versioning berlaku di tingkat berkas secara linear (`v1`, `v2`, `v3`) tanpa menimpa versi sebelumnya. Rollback hanya mengganti penunjuk versi aktif pada metadata sehingga berjalan instan dan dapat dibalik kembali kapan saja.

### 4.5 Replikasi adaptif

Master mengurutkan kandidat data node dari yang paling sehat dan paling rendah rasio pemakaian kapasitasnya, serta menghindari node yang melewati ambang penuh `85%` kecuali tidak ada pilihan lain. Beban penempatan yang baru dipilih dicatat sebagai beban sementara hingga heartbeat berikutnya tiba, sehingga seluruh chunk satu berkas tidak menumpuk di satu node.

### 4.6 Self-healing dan monitoring real-time

Master menandai node mati berdasarkan jeda heartbeat terakhir (ambang 15 detik). Saat node dinyatakan mati, siklus self-healing berjalan setiap 5 detik dan memulihkan chunk dengan jumlah salinan paling sedikit lebih dulu hingga kembali memenuhi faktor replikasi. Seluruh status node, grafik distribusi, tren sesi, efisiensi deduplikasi, peta replika chunk, browser versi, dan log aktivitas dipantau secara langsung di dashboard `/dfsx`.

---

## 5. Kontrak API

### Master node (port 9100)

| Fungsi | Method dan path | Keterangan |
| --- | --- | --- |
| Rencana penempatan chunk | `POST /files` | Daftarkan berkas, balas node tujuan per chunk dan tandai chunk hasil deduplikasi |
| Sahkan versi baru | `POST /files/{file_id}/commit` | Verifikasi replika minimum, lalu catat metadata versi |
| Simpan berkas utuh | `PUT /files/content?nama=<nama>` | Jalur ringkas: master memotong dan menyebarkan chunk sendiri |
| Metadata berkas | `GET /files/{file_id}` | Versi aktif, daftar versi, daftar chunk, lokasi replika |
| Ambil isi berkas | `GET /files/{file_id}/content` | Rakit ulang chunk dan verifikasi hash hasil rakitan |
| Ambil versi tertentu | `GET /files/{file_id}/content?version={n}` | Unduh versi lama tanpa mengubah versi aktif |
| Daftar berkas | `GET /files` | Seluruh berkas beserta versi aktifnya |
| Daftar versi | `GET /files/{file_id}/versions` | Riwayat versi satu berkas |
| Rollback versi aktif | `POST /files/{file_id}/rollback` | Body `{"versi": n}` |
| Hapus berkas | `DELETE /files/{file_id}` | Hapus seluruh versi dan chunk yang tidak lagi dirujuk |
| Lokasi replika chunk | `GET /chunks/{chunk_hash}/locations` | Daftar node pemilik satu chunk |
| Terima heartbeat | `POST /nodes/heartbeat` | Dipanggil data node secara berkala |
| Status sistem | `GET /status` | Status node, statistik, peta replika, log aktivitas, keadaan self-healing |
| Konfigurasi aktif | `GET /config` | Nilai konfigurasi yang sedang dipakai |
| Kesehatan layanan | `GET /health` | Ringkasan singkat untuk pemeriksaan cepat |
| Pemulihan manual | `POST /maintenance/heal` | Jalankan satu siklus self-healing segera |
| Bersihkan metadata | `POST /maintenance/reset` | Hapus seluruh berkas agar pengujian mulai dari nol |

### Data node (port 9101, dipetakan ke 9101 dan seterusnya di host)

| Fungsi | Method dan path | Keterangan |
| --- | --- | --- |
| Simpan chunk | `PUT /chunks/{chunk_hash}` | Isi chunk biner, diverifikasi hash sebelum ditulis |
| Ambil chunk | `GET /chunks/{chunk_hash}` | Isi chunk biner |
| Hapus chunk | `DELETE /chunks/{chunk_hash}` | Dipakai saat berkas dihapus |
| Tarik chunk dari node lain | `POST /chunks/{chunk_hash}/tarik` | Dipakai master saat self-healing |
| Daftar chunk | `GET /chunks` | Seluruh hash chunk yang tersimpan di node ini |
| Kesehatan node | `GET /health` | Status, jumlah chunk, kapasitas total dan terpakai |

### API DFS-X di sisi Drovio

| Fungsi | Method dan path |
| --- | --- |
| Status untuk dashboard | `GET /api/dfsx/status` |
| Daftar berkas | `GET /api/dfsx/files` |
| Daftar versi | `GET /api/dfsx/files/{fileId}/versions` |
| Rollback versi | `POST /api/dfsx/files/{fileId}/versions` |
| Unduh berkas | `GET /api/dfsx/files/{fileId}/content?versi={n}` |

Ketiga endpoint unduh Drovio (`/api/jobs/{id}/file`, `/api/convert/{id}/file`, dan `/api/compress/{id}/file`) mengambil berkas dari DFS-X terlebih dahulu dengan header `X-Sumber-Berkas: dfs-x` dan `X-DFSX-Versi`. Berkas di area kerja lokal hanya menjadi cadangan bila berkas belum masuk DFS-X atau klaster sedang tidak dapat dihubungi.

---

## 6. Menjalankan pengujian

Pengujian performa memakai berkas dummy lokal berukuran 50 MB dengan isi acak dan unik agar tidak terdeduplikasi saat mengukur throughput.

### Membuat 100 berkas dummy 50 MB

```bash
python dfs-x/tests/make_dummy_files.py --jumlah 100 --ukuran-mb 50 --bersihkan
```

### Skrip pengujian resmi

```bash
# 1. Uji upload dan download massal, speedup, efisiensi, dan latensi
python dfs-x/tests/test_upload_download.py --jumlah 100 --paralel 4

# 2. Uji skalabilitas pada konfigurasi 2, 4, 8, dan 16 node
python dfs-x/tests/test_scalability.py --jumlah 100 --paralel 4 --node-list 2,4,8,16

# 3. Uji fault tolerance dan self-healing dengan mematikan datanode-2
python dfs-x/tests/test_fault_tolerance.py --jumlah 20 --node dfsx-datanode-2

# 4. Uji deduplikasi konten dan versioning linear dengan rollback
python dfs-x/tests/test_dedup_versioning.py --ukuran-mb 16 --ulangi 3

# 5. Membuat 5 grafik Scalable Vector Graphics (SVG) dari data hasil uji
python dfs-x/tests/make_charts.py
```

Catatan penting: `test_scalability.py` sudah dilengkapi batas waktu 120 detik untuk perintah `docker stop` dan `docker start`. Berkas hasil tersimpan di `dfs-x/tests/results/raw/` dalam format JavaScript Object Notation (JSON) dan Comma-Separated Values (CSV), sedangkan 5 grafik SVG berada di `dfs-x/tests/results/charts/`.

### Dua mode klien pengujian

| Mode | Cara kerja | Kapan dipakai |
| --- | --- | --- |
| `ringkas` | Klien mengirim berkas utuh ke master, lalu master memotong dan menyebarkan chunk | Dapat dijalankan langsung dari host; jalur ini yang dipakai integrasi Drovio |
| `dua_tahap` | Klien memotong berkas dan mengunggah chunk langsung ke data node secara paralel | Mengukur paralelisme penyimpanan langsung dari dalam jaringan Docker |

---

## 7. Hasil pengujian resmi terverifikasi

Seluruh angka berikut diverifikasi dari berkas hasil uji di `dfs-x/tests/results/raw/` pada laptop uji (ASUS VivoBook M1403QA, AMD Ryzen 5 5600H, RAM 16 GB, Windows 11, Docker Desktop, chunk 4 MB, `REPLICATION_FACTOR = 2`, `MIN_REPLICAS = 2`, mode klien `ringkas`). Satuan kecepatan adalah Megabyte per detik (MB/s); $S$ adalah speedup dan $E$ adalah efisiensi.

### 7.1 Uji massal (100 berkas x 50 MB, 3 node)

| Aspek | Hasil |
| --- | --- |
| Upload berhasil | 100 dari 100 berkas |
| Waktu upload | 184,74 detik |
| Kecepatan upload | 27,07 MB/s |
| Latensi upload rata-rata | 7,35 detik |
| Download berhasil | 100 dari 100 berkas, semua hash SHA-256 cocok |
| Waktu download | 22,01 detik |
| Kecepatan download | 227,18 MB/s |
| Latensi download rata-rata | 0,79 detik |

### 7.2 Uji skalabilitas (100 berkas, 2, 4, 8, dan 16 node)

| Jumlah node | Upload S | Upload E | Download S | Download E |
| ---: | ---: | ---: | ---: | ---: |
| 2 | 1,831 | 0,915 | 2,467 | 1,234 |
| 4 | 1,150 | 0,288 | 2,166 | 0,542 |
| 8 | 1,568 | 0,196 | 2,135 | 0,267 |
| 16 | 1,614 | 0,101 | 2,148 | 0,134 |

Catatan analisis dan kejujuran data:

- **Perbedaan baseline antar-run:** Baseline sekuensial pada run 2 (`307,72` detik untuk upload) berbeda dengan baseline pada run 3 (`340,89` detik untuk upload). Karena baseline berbeda, speedup antar-run tidak dapat dibandingkan secara langsung tanpa memperhatikan perbedaan tersebut.
- **Efisiensi di atas 1 (efek cache):** Nilai efisiensi di atas 1 (yaitu `1,234` pada download 2 node dan `1,53` pada contoh speedup uji massal) disebabkan oleh efek cache sistem berkas pada tahap paralel terhadap baseline, bukan percepatan superlinear sejati.
- **Bottleneck upload:** Upload menjadi titik leher botol utama karena master node berperan sebagai titik serialisasi tempat permintaan mengantre dan diproses satu jalur.
- **Saturasi download:** Kecepatan download sudah jenuh di sekitar `282 MB/s` pada laptop uji, sehingga penambahan node dari 4 ke 8 dan 16 tidak menaikkan kecepatan download secara berarti.

### 7.3 Uji fault tolerance dan self-healing (`datanode-2` dimatikan)

| Aspek | Hasil |
| --- | --- |
| Waktu deteksi node mati | 16,12 detik |
| Ambang deteksi yang dikonfigurasi | 15 detik |
| Chunk yang dipulihkan otomatis | 175 chunk |
| Chunk yang gagal dipulihkan | 0 |
| Waktu pemulihan penuh | 46,45 detik |
| Download saat node mati | 20 dari 20 berkas, semua hash SHA-256 cocok |

### 7.4 Deduplikasi dan versioning

- **Deduplikasi:** Pada berkas campuran, 2 dari 4 chunk terdeduplikasi (chunk yang hash-nya sudah dikenal tidak ditulis ulang dan hanya referensinya yang ditambah). Pada unggahan berulang berkas identik, chunk fisik unik tetap disimpan sekali.
- **Versioning dan rollback:** Penyimpanan ulang dengan nama yang sama membentuk versi linear `v1`, `v2`, dan `v3`. Unduhan tiap versi lolos verifikasi hash, dan rollback berhasil memindahkan penunjuk versi aktif kembali ke versi sebelumnya tanpa menghapus versi lain.

### 7.5 Status integrasi aplikasi Drovio

- Integrasi kompresi gambar lewat Drovio terverifikasi menyimpan hasil ke DFS-X dan melayani unduhan kembali dengan HTTP `200` serta header `X-Sumber-Berkas: dfs-x` dan `X-DFSX-Versi`.
- Jalur konversi berkas dan pengunduh media memakai pintu pengarsipan yang sama (`arsipkanKeDfsx`), namun uji `yt-dlp` dari ujung ke ujung dengan tautan eksternal belum dilakukan.

---

## 8. Pemecahan masalah

| Gejala | Penyebab dan penanganan |
| --- | --- |
| Perintah `docker stop` atau `docker start` menggantung di WSL | Docker melalui WSL terkadang tidak stabil. Jalankan perintah Docker yang sama dari PowerShell Windows secara native sebelum menyimpulkan container bermasalah |
| `docker: command not found` di WSL | Pastikan memakai distro Ubuntu (`wsl -d Ubuntu`) dan gunakan `docker.exe` atau aktifkan integrasi WSL di Docker Desktop |
| Ruang bebas drive C menipis setelah uji berulang | Berkas virtual disk `docker_data.vhdx` dapat membengkak karena siklus tulis-hapus chunk yang berulang. Matikan Docker Desktop sepenuhnya lalu lakukan `compact` melalui `diskpart` (jangan menghapus berkas `.vhdx`) |
| Container keluar dengan kode 137 | Kehabisan memori. Hindari menjalankan `npm run build` bersamaan dengan 16 data node aktif, lalu nyalakan ulang stack dengan `docker compose up -d` |
| Dashboard menampilkan "Master DFS-X tidak dapat dihubungi" | Container master belum menyala. Periksa dengan `docker ps`, lalu jalankan `cd dfs-x && docker compose up -d` |
| `POST /files` menjawab `503` | Jumlah data node hidup kurang dari `MIN_REPLICAS`. Nyalakan data node yang mati |
| `commit` menjawab `409` | Consistency control menolak commit karena ada chunk di bawah replika minimum. Periksa kesehatan data node lalu ulangi |

---

## 9. Struktur berkas

```text
dfs-x/
  docker-compose.yml            1 master dan hingga 16 data node (profil n4, n8, n16)
  pyrightconfig.json            konfigurasi pemeriksa tipe Python
  README.md                     dokumen ini
  common/
    dfsx_core.py                konfigurasi, hash SHA-256, klien HTTP, pencatat log
    http_mini.py                server dan perute HTTP berbasis pustaka standar
  master/
    Dockerfile
    app.py                      penempatan chunk, consistency control, self-healing
    metadata.py                 skema dan kueri metadata SQLite mode WAL
  datanode/
    Dockerfile
    app.py                      simpan, baca, hapus, tarik chunk, dan heartbeat
  config/
    .env.example                konfigurasi awal beserta penjelasannya
  tests/
    lib_uji.py                  klien pengujian dan penulis hasil
    make_dummy_files.py         pembuat 100 berkas dummy 50 MB
    test_upload_download.py     uji upload dan download massal
    test_fault_tolerance.py     uji fault tolerance dan self-healing
    test_dedup_versioning.py    uji deduplikasi dan versioning
    test_scalability.py         uji skalabilitas 2, 4, 8, dan 16 node (timeout 120 detik)
    make_charts.py              pembuat 5 grafik SVG
    results/raw/                data mentah JSON dan CSV hasil uji resmi
    results/charts/             5 grafik SVG hasil pengujian
    results/screenshots/        tangkapan layar dashboard
```

Integrasi pada sisi aplikasi Drovio:

```text
src/
  app/
    dfsx/page.tsx               halaman dashboard monitoring real-time
    api/dfsx/                   API status, daftar berkas, versi, rollback, dan unduhan
  components/dfsx/
    ClusterOverview.tsx         status klaster, 4 KPI utama, distribusi node, dan tren sesi
    NodeStatusGrid.tsx          daftar dan filter kesehatan data node (kartu/tabel)
    StorageStatsPanel.tsx       analisis ruang deduplikasi dan kesehatan self-healing
    FileBrowserPanel.tsx        browser berkas, riwayat versi, unduh, dan rollback
    ReplicaMapPanel.tsx         peta replika chunk SHA-256 dan filter deduplikasi
    ActivityLogPanel.tsx        log aktivitas master dengan filter kategori
  lib/dfsx/
    client.ts                   adapter HTTP ke master DFS-X
    registry.ts                 pemetaan hasil Drovio ke berkas DFS-X
    archive.ts                  pintu tunggal pengarsipan hasil ke DFS-X
    format.ts                   tipe TypeScript dan format tampilan dashboard
    dfsx-core.mjs               logika murni bersama untuk dashboard dan unit test
tests/
  dfsx.test.mjs                 unit test sanitasi, format, chunking, dan deduplikasi
```
