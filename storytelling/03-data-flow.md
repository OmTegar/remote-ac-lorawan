# 03 — Alur Data

## Aplikasi saat ini

1. Pengguna membuka RUANG MPA.
2. Express membaca data ruangan/telemetry/activity dari PostgreSQL.
3. Kontrol remote mengubah state aplikasi dan menyimpan activity dalam transaksi.
4. UI menyatakan nilai tersimpan; tidak ada bukti perangkat fisik menjalankan perintah.

## Rancangan telemetry sensor

1. ESP32 membaca Sensor A (screen) dan Sensor B (ambient).
2. ESP32 memvalidasi sample, filter, hitung residual, dan melakukan hysteresis/persistence.
3. Setelah radio dipilih, event status/health dan heartbeat dapat dikirim melalui LoRaWAN.
4. Gateway forward ke TTS; TTS meneruskan melalui integrasi backend terautentikasi.
5. Backend validasi, deduplicate, map device identity ke room, simpan received-at, dan menerapkan TTL.
6. UI kelak menampilkan deteksi proyeksi, health, timestamp dan freshness terpisah dari projector control state.

Langkah 3–6 **belum diimplementasikan**. Skema telemetry aktual di database hanya menyimpan temperatur, projector control status, dan recorded-at.
