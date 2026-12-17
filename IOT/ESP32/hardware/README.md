# Hardware Sensor ESP32

Dokumen ini mencakup prototype deteksi cahaya; bukan BOM produksi. Detail teori dan risiko ada di [rancangan teknis](../../deteksi-cahaya-proyeksi.md).

## Kandidat komponen

| Komponen | Fungsi | Status |
|---|---|---|
| ESP32 board | Sampling lokal, filter, state machine | Model/variant belum diketahui |
| BH1750FVI breakout A | Screen illumination | Kandidat awal; alamat dan breakout belum diuji |
| BH1750FVI breakout B | Ambient reference | Kandidat awal; alamat dan breakout belum diuji |
| Optical baffle/enclosure | Membatasi stray light pada Sensor A dan melindungi sensor | Geometri/material harus diprototipekan |
| LoRaWAN radio/modem | Uplink/downlink ke gateway/TTS | Belum dipilih; jangan hubungkan sebelum model dan stack diverifikasi |
| Raspberry Pi + concentrator | Forwarding LoRaWAN packet | Model concentrator belum diketahui |

BH1750 cukup sederhana untuk memulai pengukuran lux, tetapi dua sensor tidak menjamin dapat memisahkan konten hitam dari proyektor mati. Bandingkan kandidat lain hanya bila rentang, saturasi, atau respons spektral menuntutnya.

## Status dan dokumen

- [Komponen dan evaluasi kandidat](components.md)
- [Wiring](wiring.md)
- [Pinout yang belum dikunci](pinout.md)

Periksa breakout aktual: supply range, pull-up I2C, level logic, layout ADDR, filter optik, dan datasheet revisi. IC datasheet tidak menjamin breakout compatible dengan 3.3 V.
