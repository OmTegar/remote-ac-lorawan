# Skenario Test Firmware

Host tests di `detector_core_test.cpp` menguji perilaku core tanpa sensor dengan timestamp deterministik:

- median window valid minimum/maksimum, ukuran nol/oversize, input non-finite, warm-up, ukuran berubah, repeated values, dan outlier;
- initial `UNKNOWN`, health `DEGRADED` saat warm-up, kemudian `HEALTHY` setelah pasangan valid yang cukup;
- transisi detection ON/OFF di threshold boundary setelah persistence, dan hysteresis band mempertahankan status;
- nilai noise/outlier tersaring; sample invalid, stale, duplicate, dan sampling skew mengembalikan detection ke `UNKNOWN`;
- nilai negatif/non-finite ditolak dan konfigurasi filter invalid tidak mengisi buffer;
- satu channel gagal memberi `DEGRADED`; dua channel unavailable memberi `ERROR`; kegagalan tidak dilabeli no projection;
- health tetap `HEALTHY` tetapi detection `UNKNOWN` bila kalibrasi belum valid;
- recovery detection kembali melalui warm-up dan persistence; retry schedule/backoff diuji secara deterministik;
- sampling interval, conversion wait non-blocking, dan rollover `millis()` diuji dengan fake timestamps;
- layar hitam/gelap hanya dapat diklasifikasikan menurut cahaya terukur, bukan bukti daya proyektor.

Perintah build test dan keterbatasan toolchain ada di README [sketch prototype](../firmware/projector_sensor/README.md). Test source diperluas, tetapi eksekusi host tetap BLOCKED sampai compiler C++ tersedia. Test scheduler/core tidak menguji HardwareSerial, `Wire`, atau lifecycle sensor fisik.

Hardware scenarios serta criteria terdapat di [sensor-validation](sensor-validation.md). Host test tidak menggantikan build Arduino, sensor calibration, I2C recovery test, RF test, atau TTS integration test.
