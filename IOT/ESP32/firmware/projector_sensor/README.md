# Firmware Prototype Sensor Proyeksi

## Status dan batasan

Sketch ini mengimplementasikan sampling one-time BH1750 pada dua alamat, median filter, delta lux, hysteresis, persistence, detection state dan sensor health yang terpisah, retry/reinitialization per sensor, CSV diagnostic Serial, serta heartbeat lokal.

Ini **belum** firmware produksi:

- `config.example.h` menandai threshold belum dikalibrasi; default-nya sengaja menghasilkan detection `UNKNOWN`.
- Alamat `0x23` dan `0x5C` adalah pilihan wiring contoh, bukan hasil identifikasi breakout.
- Detection state hanya `UNKNOWN`, `PROJECTION_DETECTED`, atau `NO_PROJECTION_DETECTED`. Sensor health terpisah menjadi `HEALTHY`, `DEGRADED`, atau `ERROR`.
- `HEALTHY` berarti data dua kanal valid, fresh, cukup sinkron, dan filter telah warm-up; bukan bukti sensor tidak tertutup atau proyektor mendapatkan daya.
- Reinitialization mengirim ulang perintah power-on/configurasi I2C setelah failure threshold dan retry backoff. Board tidak memiliki switched sensor power, jadi firmware tidak dapat memulihkan sensor atau bus yang memerlukan power cycle fisik.
- Sketch belum mengirim uplink LoRaWAN dan tidak menerima downlink/TTS.
- Status yang dihasilkan menyatakan deteksi cahaya proyeksi, tidak menyatakan daya atau operasi proyektor.
- Belum ada hasil build atau pengujian hardware pada board nyata. Nilai waktu di contoh config adalah commissioning awal dan wajib diverifikasi terhadap datasheet/revisi breakout.

## Struktur

- `projector_sensor.ino`: setup I2C, driver BH1750 minimal, sampling, diagnostics, heartbeat.
- `config.example.h`: parameter wiring dan waktu contoh; nilai threshold nol dan kalibrasi off.
- `../common/DetectionCore.h`: filter median, hysteresis, persistensi, dan state machine yang tidak bergantung Arduino.
- `../../test/detector_core_test.cpp`: host test source untuk core.

## Konfigurasi

1. Konfirmasi board ESP32, versi core Arduino, pin I2C variant, breakout sensor, ADDR strap, dan level tegangan.
2. Salin `config.example.h` menjadi `config.h` pada folder sketch; `config.h` diabaikan Git.
3. Pertahankan `DETECTOR_CALIBRATION_VALID = false` sampai data Serial dari prosedur [kalibrasi](../../documentation/calibration.md) ditinjau dan threshold/persistence disetujui.
4. Threshold harus memenuhi `threshold_on > threshold_off`; nilai contoh tidak mengaktifkan klasifikasi.
5. Untuk dua BH1750, pastikan alamat yang dibaca benar-benar berbeda. Sketch tidak menggunakan multiplexer.
6. Pilih `CALIBRATION_MODE_ENABLED` untuk CSV periodik, atau `DIAGNOSTIC_LOGGING_ENABLED` untuk diagnostic periodik. Keduanya tidak mengubah deteksi; CSV tetap dikirim lewat Serial dan baris dapat dijatuhkan bila buffer UART penuh.

`Wire.begin()` memakai pin default dari variant board; jangan mengasumsikan GPIO sebelum board teridentifikasi.

## Sampling dan recovery

Sketch mengirim perintah one-time high-resolution ke masing-masing sensor, menunggu interval konversi konfigurasi secara non-blocking, lalu membaca hasil. `measurementStartedAtMs` adalah waktu firmware saat memulai command; `observedAtMs` adalah waktu pembacaan selesai. BH1750 tidak memberikan timestamp akuisisi optik untuk sampel ini, sehingga keduanya bukan timestamp exposure hardware. Firmware hanya dapat memeriksa ACK command I2C dan keberadaan dua byte pembacaan; tidak ada identifikasi model atau readback konfigurasi sensor.

Pasangan ditolak bila command-start skew atau usia sampel melewati batas konfigurasi. I2C transaction dapat menunggu hingga timeout `Wire`; operasi konversi dan serial log tidak menahan loop. Setelah kegagalan berturut-turut melewati ambang, channel dicoba ulang dengan backoff; komunikasi yang kembali berhasil belum langsung membuat sistem healthy karena pasangan valid dan filter perlu pulih. Recovery software tidak dapat memperbaiki kabel putus, bus tertahan, atau kerusakan yang memerlukan pemutusan daya sensor.

## Mode operasi

- **Normal:** logging hanya saat health/detection berubah dan heartbeat.
- **Diagnostic:** baris CSV periodik lebih jarang pada `DIAGNOSTIC_LOG_INTERVAL_MS`.
- **Calibration:** baris CSV lebih rapat pada `CALIBRATION_LOG_INTERVAL_MS`, berisi data lux mentah, raw/filtered delta, validitas, health per kanal, skew, timestamp observasi, failure/recovery counters. Mengaktifkannya tidak mengaktifkan threshold yang belum dikalibrasi.

Sample pair yang rejected memiliki validity flag rendah dan tidak dipakai menghitung deteksi. `trigger_skew_ms` adalah selisih waktu command-start firmware, bukan perbedaan timestamp exposure.

## Build, flash, serial

Instal Arduino CLI dan core ESP32 dengan versi yang disetujui tim. Contoh berikut menunjukkan workflow, bukan board yang dipastikan:

```powershell
arduino-cli core install esp32:esp32
arduino-cli compile --fqbn esp32:esp32:esp32 "IOT\ESP32\firmware\projector_sensor"
arduino-cli board list
arduino-cli upload -p COMx --fqbn esp32:esp32:esp32 "IOT\ESP32\firmware\projector_sensor"
arduino-cli monitor -p COMx --config baudrate=115200
```

Ganti FQBN dan port dengan perangkat teridentifikasi. Build dan flash tidak dijalankan pada lingkungan ini karena Arduino CLI, compiler host, dan hardware tidak tersedia.

## Output diagnostik

Serial mengeluarkan CSV dengan lux, raw/filtered delta, validitas dan health dua kanal, detection state, trigger skew, observation timestamps, recovery counters, serta calibration flag. Ini log lokal, **bukan uplink telemetry**. Jangan masukkan kredensial ke output serial atau commit konfigurasi lokal.

## Host test

Jika compiler C++ tersedia, dari root repo:

```powershell
g++ -std=c++11 -Wall -Wextra -pedantic "IOT\ESP32\test\detector_core_test.cpp" -o "$env:TEMP\ruang-detector-test.exe"
& "$env:TEMP\ruang-detector-test.exe"
```

Test menguji MedianWindow (ukuran invalid, kapasitas, warm-up, outlier), threshold/hysteresis/persistence, sample invalid/stale/duplicate/skew, pemisahan health, recovery/backoff, calibration disabled, scheduler non-blocking, dan rollover `millis()`. Test source tersedia tetapi belum dijalankan karena compiler C++ tidak ditemukan.
