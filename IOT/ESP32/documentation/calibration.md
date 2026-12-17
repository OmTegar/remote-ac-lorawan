# Kalibrasi Sensor

Threshold firmware tidak universal. `config.example.h` menonaktifkan validitas kalibrasi sehingga detection tetap `UNKNOWN`, walaupun sensor sehat. Prototype menyalakan CSV calibration mode melalui Serial secara default; hasil CSV bersifat observasi lokal dan bukan uplink.

## Data yang direkam

CSV berisi waktu observasi, lux A/B, raw/filtered delta, validity, health per sensor dan keseluruhan, trigger skew, recovery counters, detection state, serta flag kalibrasi. Catat tambahan model/revisi sensor, alamat, mode, posisi, kondisi ruangan, dan konten proyektor secara terpisah. Timestamp command/observasi bukan timestamp exposure optik hardware. Logging periodik dapat melewatkan baris ketika UART buffer penuh; periksa counter `dropped_lines`.

## Prosedur

1. Catat serial/revisi board, modul sensor, alamat I2C, gain/integration mode, pin, lokasi, sudut, jarak, layar, dan baffle.
2. Verifikasi kedua sensor terdeteksi dan kumpulkan CSV mentah; perintah one-shot dan ACK I2C tidak memberikan hardware acquisition timestamp.
3. Rekam baseline projector tidak memproyeksikan saat terang/gelap dan variasi lampu/waktu.
4. Rekam layar putih, video normal, scene gelap, layar hitam, perubahan brightness, dan transisi konten.
5. Uji perubahan ambient mendadak, Sensor A/B tertutup bergantian, sensor disconnected, I2C reset, serta saturasi.
6. Plot screen, ambient, raw delta, filtered delta, validity, skew, serta health. Firmware saat ini mengevaluasi `screen_lux - ambient_lux`; model `screen - (k * ambient + b)` hanya analisis offline dan belum diimplementasikan pada firmware.
7. Pilih `threshold_on > threshold_off` dan persistence/filter dari distribusi serta target latency yang disetujui. Validasi pada data kondisi/waktu berbeda.
8. Jika distribusi kondisi OFF dan layar hitam/gelap overlap, catat bahwa sensor optik ini tidak dapat memenuhi pembedaan itu; jangan mengarang ambang untuk menyembunyikan overlap.
9. Simpan versi kalibrasi, parameter, data mentah, acceptance result, tanggal, lokasi, dan operator.
10. Aktifkan `DETECTOR_CALIBRATION_VALID` dan threshold hanya setelah data serta konfigurasi ditinjau; mengaktifkan mode CSV calibration sendiri tidak mengubah algoritma. Ulangi bila posisi, layar, proyektor, firmware, gain, atau enclosure berubah.

Penempatan Sensor B harus dipastikan mewakili ambient di Sensor A namun tidak melihat screen/projector langsung. Baffle Sensor A harus mengurangi stray light tanpa mengurangi signal layar.

Lihat [matriks validasi](../test/sensor-validation.md) dan [algoritma firmware](../firmware/common/README.md).
