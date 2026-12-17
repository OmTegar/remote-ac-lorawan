# Deteksi Cahaya Proyeksi di RUANG

## Tujuan dan batas interpretasi

Rancangan ini mengusulkan cara mengamati apakah cahaya proyeksi terdeteksi pada satu area tetap di layar menggunakan ESP32 dan dua sensor cahaya. Tujuannya adalah menghasilkan telemetry yang membantu operator memahami aktivitas proyeksi, bukan membuktikan bahwa proyektor mendapat daya atau berada dalam kondisi ON.

Gunakan status:

- `PROJECTION_DETECTED`: pola cahaya pada area ukur memenuhi kriteria deteksi yang telah dikalibrasi.
- `NO_PROJECTION_DETECTED`: pola cahaya tidak memenuhi kriteria tersebut dan sensor dinilai sehat.
- `UNKNOWN`: data tidak cukup, sensor bermasalah, sistem belum terkalibrasi, atau data sudah kedaluwarsa.

Firmware prototype memisahkan detection state tersebut dari `sensor_health` (`HEALTHY`, `DEGRADED`, `ERROR`). `DEGRADED` berarti salah satu kanal atau kualitas pasangan sampel belum memadai; `ERROR` digunakan bila kedua kanal unavailable. Status `HEALTHY` berarti pembacaan fresh/valid/sinkron dan filter telah warm-up, bukan bukti optik tidak terhalang.

Proyektor yang menyala dengan layar hitam atau konten sangat gelap dapat terlihat sama seperti tidak memproyeksikan cahaya pada area ukur. Sensor juga tidak dapat memastikan proyektor menyala bila tertutup atau gagal. Untuk mengetahui daya/perintah proyektor secara independen, gunakan sensor arus yang dirancang aman atau integrasi status proyektor melalui jaringan/API.

## Gambaran arsitektur yang diusulkan

```mermaid
flowchart LR
  PA[Sensor A: cahaya pada layar] --> ESP[ESP32: sampling, filter, deteksi, health]
  AM[Sensor B: cahaya sekitar] --> ESP
  ESP -->|LoRaWAN uplink: perubahan status, heartbeat, health| GW[Gateway LoRaWAN dengan concentrator]
  GW --> TTS[The Things Stack]
  TTS -->|integrasi uplink terautentikasi| BE[Backend RUANG]
  BE --> UI[Status deteksi, health, waktu diterima, stale]
```

ESP32 yang selalu mendapat catu daya dapat mengevaluasi Class C sebagai kandidat kelas LoRaWAN. Gateway membutuhkan radio/concentrator LoRaWAN yang sesuai; Raspberry Pi saja bukan otomatis gateway LoRaWAN. Perangkat Class C, gateway, frekuensi regional, dan konfigurasi TTS belum tersedia atau diverifikasi di repository ini.

ESP32 mengirim ringkasan hasil dan kesehatan sensor, bukan setiap pembacaan. Backend harus mengikat identitas perangkat ke ruangan melalui konfigurasi tepercaya, mencatat waktu penerimaan server, dan menandai data kedaluwarsa. Jangan menafsirkan telemetry ini sebagai `PROJECTOR_POWER_ON/OFF`, dan jangan menimpa `rooms.projector_status` yang saat ini merepresentasikan state kontrol aplikasi.

## Mengapa dua sensor dan batasnya

Sensor A diarahkan ke area layar yang selalu terkena proyeksi dan dilengkapi baffle untuk membatasi cahaya dari samping. Sensor B berada di dekatnya tetapi terlindung dari cahaya proyektor langsung, sambil tetap merepresentasikan pencahayaan sekitar layar. Selisih atau residual antara keduanya dapat membantu mengurangi pengaruh perubahan cahaya ruangan.

Dua sensor adalah rancangan awal yang layak diuji, bukan jaminan deteksi universal. Pantulan cahaya proyektor dapat mencapai Sensor B, Sensor A dapat menerima cahaya lingkungan, dan distribusi cahaya layar berubah mengikuti konten. Nilai lux Sensor A yang rendah tidak dapat membedakan proyektor mati, frame hitam, area tertutup, atau kegagalan sensor tanpa bukti tambahan.

## Prinsip keandalan

- Ambang dan persistensi dikalibrasi pada lokasi sebenarnya, tidak disalin sebagai angka universal.
- Gunakan `UNKNOWN` untuk data tidak valid, belum terkalibrasi, dicurigai terhalang, atau basi.
- Kirim event ketika status deteksi berubah, heartbeat berkala, dan perubahan health; batasi uplink.
- Tampilkan waktu penerimaan dan status sensor bersama hasil deteksi.
- Validasi fisik dilakukan pada beragam konten dan kondisi ruangan sebelum fitur dipakai untuk operasional.

## Tahap berikutnya

1. Pastikan jenis/properti papan sensor yang tersedia dan titik pemasangan.
2. Buat prototipe dua sensor serta logger lokal yang mencatat lux mentah, residual, status filter, dan waktu.
3. Jalankan matriks pengujian pada [rancangan teknis sensor cahaya](../IOT/deteksi-cahaya-proyeksi.md).
4. Tetapkan sensor, kalibrasi, ambang, dan aturan freshness berdasarkan hasil pengukuran.
5. Setelah disetujui, rancang format uplink final dan kontrak ingest terpisah dari status remote aplikasi.

## Status fakta dan asumsi

- **Fakta repository:** aplikasi saat ini menyimpan state remote dan telemetri demo di PostgreSQL; prototype firmware ESP32 tersedia tetapi belum dibuild/diuji secara fisik. Parser uplink TTS dan integrasi LoRaWAN produksi belum tersedia.
- **Kondisi desain yang diberikan:** proyektor dan layar tetap; Sensor A dapat diarahkan ke area layar yang terkena proyeksi; ESP32 mendapat catu daya terus-menerus.
- **Belum dibuktikan:** pemasangan optik, pilihan sensor final, rentang lux lokasi, threshold, latency deteksi, reliabilitas untuk video gelap, dan keberhasilan uplink.

Lihat [dokumen teknis IOT](../IOT/deteksi-cahaya-proyeksi.md) untuk kandidat sensor, wiring, algoritma, kalibrasi, matriks uji, dan payload usulan.
