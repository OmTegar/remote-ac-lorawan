# Troubleshooting ESP32 Sensor

| Gejala | Pemeriksaan |
|---|---|
| Sensor tidak muncul | Tegangan/ground, SDA/SCL board variant, alamat ADDR, pull-up, kabel, I2C scanner. |
| Kedua sensor sama alamat | Jangan paralelkan; ubah strap, pilih modul lain, atau desain multiplexer/bus tambahan dan implementasikan driver. |
| Detection `UNKNOWN` dan health `DEGRADED` | Periksa kalibrasi threshold, validitas dua kanal, conversion wait, freshness/skew, warm-up, dan persistence. Jangan bypass fail-safe sebelum kalibrasi. |
| Health `DEGRADED` berulang | Periksa I2C timeout, jumlah byte, perintah power-on/one-shot, saturasi raw, skew, suplai/noise, kabel, failure count, dan retry backoff. |
| Health `ERROR` | Kedua channel dianggap unavailable. Periksa alamat, bus, kabel, suplai, dan apakah retry mencapai sensor; firmware tidak dapat power-cycle sensor. |
| Sensor pulih tetapi detection masih `UNKNOWN` | Perilaku yang diharapkan: tunggu pasangan valid yang cukup untuk mengisi median window dan memenuhi persistence. Periksa CSV validity, channel health, timestamp, dan failure counters. |
| Tidak ada baris CSV | Periksa `CALIBRATION_MODE_ENABLED`/`DIAGNOSTIC_LOGGING_ENABLED`, interval log, baud 115200, dan buffer Serial. Baris dapat dijatuhkan bila TX buffer tidak cukup; periksa `dropped_lines`. |
| False detection saat lampu berubah | Periksa orientasi/baffle dan apakah Ambient sensor merepresentasikan lingkungan; ulangi rekaman kedua sensor. |
| Konten gelap menjadi no projection | Ini batasan sensor satu area; cek distribusi data. Pertimbangkan titik sensor lain atau sinyal proyektor independen. |
| Tidak ada TTS uplink | Memang belum diimplementasikan; Serial output bukan LoRaWAN. Verifikasi radio/modem dan integration sebagai pekerjaan terpisah. |

`HEALTHY` menilai kualitas pembacaan, bukan memastikan optik sensor terbuka. Sensor yang tertutup tetapi masih memberi nilai valid dapat terlihat seperti layar gelap; ini tidak dapat dibedakan tanpa uji/diagnostic tambahan. Jangan menganggap status terakhir valid saat sample stale. Backend belum memiliki freshness logic untuk sensor ini.
