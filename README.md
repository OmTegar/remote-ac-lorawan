# RUANG Remote Operations

Aplikasi full-stack Express untuk memantau suhu ruangan dan mengelola remote AC/proyektor. Backend menggunakan PostgreSQL melalui `pg`, database Neon, migrasi `node-pg-migrate`, validasi Zod, dan sesi Passport yang disimpan di PostgreSQL.

## Persyaratan

- Node.js 20 atau lebih baru
- Database Neon PostgreSQL

## Menjalankan aplikasi

1. Salin `.env.example` menjadi `.env`, lalu isi `DATABASE_URL` Neon dengan `sslmode=require` dan `SESSION_SECRET` acak minimal 32 karakter.
2. Instal dependensi: `npm install`.
3. Buat tabel dan indeks: `npm run migrate`.
4. Isi data demo: `npm run seed`.
5. Jalankan server: `npm run dev`, lalu buka `http://localhost:3000`.

`npm run migrate:down` membatalkan migrasi terakhir. Jalankan seed lagi setelah migrasi pada database kosong. Seed bersifat idempoten untuk akun, katalog, ruangan, remote demo, dan telemetri awal.

## Akun demo

- Admin: `admin@remote.local` atau `admin` / `Admin123!`
- User: `user@remote.local` atau `operator` / `User123!`

Ganti `DEMO_ADMIN_PASSWORD` dan `DEMO_USER_PASSWORD` sebelum menjalankan seed pada environment produksi. Password disimpan sebagai bcrypt hash.

## Autentikasi dan akses

`passport-local` menerima identifier email atau username. Setelah verifikasi `bcryptjs`, Passport menyerialisasi ID user ke `express-session`; `connect-pg-simple` menyimpan sesi pada tabel PostgreSQL `session`. Cookie HTTP-only, SameSite Lax, delapan jam, dan Secure otomatis di produksi (atau melalui `SESSION_COOKIE_SECURE=true`). Login dibatasi 10 percobaan per IP per 15 menit. `requireAuth` menjaga API, sedangkan `requireAdmin` membatasi pembuatan ruangan dan tipe perangkat. User dan admin yang login dapat menambah remote serta mengirim perintah.

## API utama

- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `PATCH /api/auth/profile`, `PATCH /api/auth/password` (login required, CSRF token)
- `GET /api/users?search=&limit=20&offset=0`, `POST /api/users` (admin)
- `PATCH /api/users/:userId`, `PATCH /api/users/:userId/password`, `PATCH /api/users/:userId/status` (admin, CSRF token)
- `GET /api/rooms`, `GET /api/rooms/:id`, `POST /api/rooms` (admin)
- `POST /api/rooms/:roomId/remotes`, `PATCH /api/rooms/:roomId/remotes/:remoteId/activate`
- `GET /api/device-types`, `POST /api/device-types` (admin)
- `PATCH /api/remotes/:remoteId/control` dengan `{ "action": "SET_TEMP", "value": 22 }`
- `GET /api/health`

Kontrol yang tersedia meliputi power, suhu 16–30°C, mode, fan, swing, eco/timer, input, volume/mute, freeze/blank, aspect, keystone, dan focus. Setiap aksi mengunci remote, memvalidasi kategori/batas nilai, mengubah state, menyinkronkan ringkasan ruangan yang relevan, dan menyisipkan `control_logs` dalam transaksi yang sama.

## Struktur proyek

```text
migrations/              Skema PostgreSQL dan trigger updated_at
src/config/              Pool database dan konfigurasi Passport
src/controllers/         Handler HTTP
src/db/                  Runner migrasi dan seed idempoten
src/middlewares/         Auth, async errors, error handler
src/routes/              Route auth, ruangan, katalog, remote
src/services/            Query dan aturan bisnis/transaksi
src/validators/          Skema Zod dan middleware validasi
src/routes/pages.js      Route halaman MPA, terpisah dari /api
src/controllers/pages.js Data rendering halaman via service existing
src/views/layouts/       Layout EJS
src/views/partials/      Sidebar, breadcrumb, dan feedback
src/views/pages/         Login, dashboard, ruangan, detail, administrasi
public/css/              Design system dan layout responsif
public/js/shared.js      Fetch API, feedback, dan logout
public/js/pages/         Interaksi JavaScript per halaman
public/                  Frontend lama tetap tersedia selama transisi
```

Halaman utama menggunakan MPA: `/login`, `/dashboard`, `/rooms`, `/rooms/:id`, `/rooms/new` (admin), dan `/admin/device-types` (admin). Navigasi menggunakan tautan halaman biasa; JavaScript vanilla menangani autentikasi melalui API existing, monitoring dashboard berkala, pencarian, serta tindakan perangkat/admin. Route `/api/*`, Passport, sesi PostgreSQL, service bisnis, controller API, dan skema database tetap digunakan tanpa perubahan. Frontend statis lama belum dihapus dan masih tersedia melalui `/index.html`.

Halaman akun tersedia di `/profile` dan `/admin/users` (khusus admin). Profil hanya dapat mengubah nama, email, dan username milik sendiri. Password untuk login, pembuatan akun, reset, dan penggantian minimal 4 karakter, kombinasi karakter bebas, dan dibatasi maksimum 200 karakter; perubahan password sendiri memverifikasi password saat ini dan menginvalidasi sesi lain. Login tidak mewajibkan kompleksitas karakter. Manajemen pengguna memakai soft-disable (`is_active`) alih-alih penghapusan permanen agar referensi audit tidak hilang. Aksi akun memerlukan token CSRF yang disediakan halaman terautentikasi. Password di-hash dengan bcrypt; hash tidak dikirim ke client. Perubahan akun mencatat event tanpa data sensitif ke log aplikasi; tidak ada tabel audit khusus.

Label remote menunjukkan state yang disimpan di aplikasi; bukan konfirmasi perangkat online atau keberhasilan pengiriman sinyal fisik. Dashboard memperbarui data menggunakan API yang tersedia setiap 60 detik. Telemetri disajikan terpisah sebagai pembacaan terakhir.

Kontrol saat ini menyimpan state perangkat dan log perintah ke database; ia belum mengirim sinyal fisik melalui IR, MQTT, atau LoRaWAN. Integrasikan adapter hardware pada service kontrol sebelum menganggap perintah sebagai eksekusi perangkat. Telemetri yang disediakan seed adalah data demo; ingest sensor produksi belum tersedia. Skema telemetry saat ini tidak memuat status deteksi cahaya proyeksi, dan `projector_status` tidak boleh dianggap sebagai hasil sensor tersebut.

Rancangan deteksi cahaya proyeksi dua sensor, matriks pengujian, kalibrasi, dan kandidat hardware didokumentasikan di [storytelling sistem](storytelling/deteksi-cahaya-proyeksi.md) dan [rancangan teknis IOT](IOT/deteksi-cahaya-proyeksi.md). Prototype firmware ESP32 tersedia di [dokumentasi IOT](IOT/README.md); belum dibuild atau divalidasi secara fisik, dan belum ada integrasi LoRaWAN/TTS.

## Profiling performa kontrol

Set `PERFORMANCE_LOGGING=true` pada environment lokal/staging untuk mengaktifkan log JSON berjenis `performance`. Instrumentasi mencatat durasi request dan middleware session/Passport, waktu akuisisi koneksi pada transaksi kontrol, durasi query yang ditandai pada alur detail ruangan/kontrol, jumlah query terukur per request, snapshot jumlah koneksi pool, serta durasi Fetch API dan header `Server-Timing`. Payload query, password, token, session ID, dan connection string tidak dicatat. Biarkan `false` kecuali sedang melakukan profiling terkontrol; instrumentasi nonaktif secara default.

Kontrol sukses mengembalikan state remote dan entri activity log yang baru dalam response yang sama. Halaman detail menambahkan entri tersebut secara lokal; perubahan kontrol tidak lagi mengambil ulang `/rooms/:id`, telemetry, atau katalog tipe perangkat. Response API tetap menyertakan properti `remote` yang sudah ada dan menambahkan properti `activity`.

## Branch dan deployment Vercel

- Kerjakan dan verifikasi fitur di branch `development`; setiap push ke branch ini membuat deployment Vercel Preview, bukan production. Branch lain selain `development` dan `main` dilewati.
- Setelah perubahan ditinjau dan disetujui, promosikan/merge secara manual ke `main`. Push ke `main` otomatis memicu deployment produksi melalui integrasi Git Vercel.
- Workflow GitHub Actions menjalankan tes pada `development` dan Pull Request menuju `main`. Aktifkan branch protection untuk `main`: wajibkan Pull Request, approval reviewer (jika tersedia), dan status check `CI / test`; larang direct push dan force push. Tanpa aturan repo ini, seseorang masih dapat mendorong langsung ke `main` dan memicu deployment.
- Atur **Production Branch** pada Vercel Project Settings ke `main`. Konfigurasi `ignoreCommand` di `vercel.json` mengizinkan `main` dan hanya mengizinkan Preview `development` jika `DATABASE_URL` Preview tersedia; branch lain dan Preview tanpa database dilewati.
- Atur `DATABASE_URL` pada Vercel Preview dengan database Neon khusus development; batasi nilainya untuk branch `development` bila ada pilihan branch-specific. Atur `DATABASE_URL` Production dengan database Neon production yang terpisah. Untuk lokal, `.env` tetap digunakan dan jangan pernah di-commit. Atur `SESSION_SECRET` terpisah untuk Preview dan Production.
- Jika tiga URL yang tersedia adalah URL lokal, development, dan production, gunakan masing-masing hanya pada environment tersebut. Jangan mencampur database production dengan Preview.
- Jangan jalankan deployment manual/CLI ke production tanpa persetujuan eksplisit. Tes di `development` saja bukan persetujuan rilis.
- Sebelum menghubungkan Vercel, atur Environment Variables `DATABASE_URL` dan `SESSION_SECRET` untuk Production. `SESSION_SECRET` harus rahasia dan minimal 32 karakter. Jangan commit `.env`.
- Vercel mendeteksi aplikasi Express sebagai satu function dari `src/app.js`; file statis tetap disajikan dari `public/`. Migrasi database tetap langkah terpisah: tinjau perubahan lalu jalankan `npm run migrate` secara sengaja sebelum kode yang memerlukannya dipromosikan.

Catatan operasional AI yang lebih ketat ada di [AGENTS.md](AGENTS.md).
