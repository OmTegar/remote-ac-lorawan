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
public/                  Frontend responsif statis
```

Kontrol saat ini menyimpan state perangkat dan log perintah ke database; ia belum mengirim sinyal fisik melalui IR, MQTT, atau LoRaWAN. Integrasikan adapter hardware pada service kontrol sebelum menganggap perintah sebagai eksekusi perangkat. Telemetri yang disediakan seed adalah data demo; ingest sensor produksi perlu menulis `telemetry_logs` dan memperbarui `rooms`.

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
