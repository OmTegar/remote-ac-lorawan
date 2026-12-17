# RUANG IoT

Dokumentasi ini membedakan kemampuan repository saat ini dengan rancangan dan hardware yang belum diintegrasikan.

## Status implementasi

| Area | Status |
|---|---|
| Backend RUANG, PostgreSQL, halaman room/remote | **Implemented** untuk state aplikasi dan telemetry demo. |
| ESP32 + dua sensor BH1750 | **Prototype firmware** dengan one-shot sampling, recovery/backoff per sensor, CSV calibration diagnostics, dan detection/health terpisah; belum dibuild atau diuji di hardware. |
| Filter median, hysteresis, persistence, stale/skew rejection, retry schedule | **Implemented** pada core C++ portable; host test source tersedia tetapi belum dikompilasi/dijalankan di environment ini. |
| LoRaWAN radio, Class C, uplink/downlink TTS | **Planned**; tidak ada modul, keys, regional plan, maupun integrasi aktual di repo. |
| Raspberry Pi LoRaWAN gateway | **Planned**; model concentrator belum diketahui. |
| Projection-detection storage/API/UI di backend | **Not implemented**; existing schema tidak menyimpan lux atau detection state. |
| IR control fisik dan ACK device | **Not implemented**; control existing hanya menyimpan state dan activity. |

Firmware menggunakan BH1750 melalui I2C tanpa library vendor tambahan. Konfigurasi contoh memakai calibration disabled sehingga status tetap `UNKNOWN` sampai nilai hasil kalibrasi dimasukkan. Alamat sensor dan wiring harus diverifikasi terhadap breakout nyata.

## Dokumen

- [ESP32 dan firmware](ESP32/README.md)
- [Hardware sensor, wiring, dan pinout](ESP32/hardware/README.md)
- [LoRaWAN dan telemetry proposal](ESP32/documentation/lorawan.md)
- [Kalibrasi](ESP32/documentation/calibration.md)
- [Validasi dan skenario uji](ESP32/test/sensor-validation.md)
- [Raspberry Pi gateway](RASPBERRY_PI/README.md)
- [Gambaran arsitektur sistem](../storytelling/README.md)
- [Rancangan deteksi cahaya proyeksi](deteksi-cahaya-proyeksi.md)

Tidak ada credential, DevEUI, AppKey, atau token TTS di file contoh.
