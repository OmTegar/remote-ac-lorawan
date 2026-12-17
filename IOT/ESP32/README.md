# ESP32 End Device

## Tujuan

ESP32 membaca dua sensor cahaya, menyaring pembacaan, dan menentukan apakah cahaya proyeksi terdeteksi pada area tetap. Hasil optik tidak membuktikan daya proyektor.

## Status

- Firmware prototype tersedia di [projector_sensor](firmware/projector_sensor/README.md).
- Core deteksi portable tersedia di [DetectionCore.h](firmware/common/DetectionCore.h).
- Implementasi menggunakan BH1750 low-level I2C untuk prototipe; sensor dan alamat belum dipilih final.
- Detection state (`UNKNOWN`, `PROJECTION_DETECTED`, `NO_PROJECTION_DETECTED`) dipisahkan dari sensor health (`HEALTHY`, `DEGRADED`, `ERROR`); error sensor tidak dipetakan menjadi no projection.
- Sampel satu-kali BH1750 dipicu berurutan dan dibaca setelah waktu konversi terkonfigurasi. Timestamp adalah waktu command/observasi firmware, bukan hardware optical-acquisition timestamp.
- Recovery memakai failure counter dan retry backoff per sensor. Data tetap `UNKNOWN` sampai pasangan sampel valid, fresh, cukup rapat waktunya, dan filter warm-up selesai.
- Calibration logging CSV berjalan lokal lewat Serial pada prototype; ini bukan telemetry LoRaWAN. Logger tidak mengubah algoritma deteksi.
- Transport saat ini hanya diagnostic Serial. Belum ada radio driver, LoRaWAN stack, payload wire contract, atau koneksi TTS.
- Board ESP32, external LoRa module, pin mapping, region, dan Class C support belum dikonfirmasi.

## Build

Workflow yang disarankan adalah Arduino CLI karena firmware berupa sketch Arduino `.ino` dan tidak memerlukan framework tambahan. Toolchain Arduino dan host C++ tidak tersedia pada audit terakhir; build serta eksekusi host test perlu diverifikasi sebelum validasi hardware.

Langkah build/flash dan batas konfigurasi ada pada [petunjuk firmware](firmware/projector_sensor/README.md). Pilih FQBN sesuai board aktual; FQBN generic yang ditampilkan di sana hanya contoh syntax build.

## Dokumen terkait

- [Komponen dan wiring](hardware/README.md)
- [Pinout](hardware/pinout.md)
- [LoRaWAN](documentation/lorawan.md)
- [Telemetry](documentation/telemetry.md)
- [Kalibrasi](documentation/calibration.md)
- [Troubleshooting](documentation/troubleshooting.md)
- [Matriks validasi sensor](test/sensor-validation.md)
