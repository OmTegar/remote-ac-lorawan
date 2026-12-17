# Core Firmware Bersama

`DetectionCore.h` berisi algoritma yang tidak menggunakan Arduino API, `Wire`, radio, atau heap allocation dinamis. Ini memungkinkan core dan scheduler/recovery policy diuji pada host C++ dan dipakai oleh sketch.

Kontrak:

- Detection state: `UNKNOWN`, `PROJECTION_DETECTED`, `NO_PROJECTION_DETECTED`.
- Sensor health terpisah: `HEALTHY`, `DEGRADED`, `ERROR`. Kedua sensor unavailable menghasilkan `ERROR`; satu kanal unavailable, data invalid/stale, atau pasangan skew menghasilkan `DEGRADED`.
- Health menjadi `HEALTHY` hanya setelah window filter penuh dan minimum pasangan valid diterima; ini menilai kualitas pembacaan, bukan memastikan sensor tidak tertutup atau cahaya berasal dari proyektor.
- Invalid, non-finite, negatif, stale, duplikat, atau skew di luar batas tidak masuk filter dan mengembalikan detection ke `UNKNOWN`.
- Setelah kegagalan, filter dan persistence di-reset. Sampel baru harus mengisi window serta memenuhi persistence sebelum klasifikasi.
- Nilai dalam hysteresis band mempertahankan status yang diketahui.
- Kalibrasi invalid atau threshold tidak valid membuat hasil tetap `UNKNOWN` tanpa menyatakan sensor rusak.
- `MedianWindow::add` mengembalikan hasil bertanda valid dan menolak ukuran 0, ukuran di atas kapasitas, serta nilai non-finite.
- `SensorRecovery` dan `SamplingSchedule` menyediakan failure threshold/backoff dan interval non-blocking yang deterministik.

Jalankan host test yang didokumentasikan pada README sketch sebelum mengubah algoritma. Hasil host test belum membuktikan kompatibilitas Arduino core atau sensor fisik.
