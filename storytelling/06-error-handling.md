# 06 — Error Handling

## Sensor/perangkat

- I2C read error, saturation, invalid/stale/duplicate sample atau skew berlebih: detection kembali `UNKNOWN`; sensor health menjadi `DEGRADED`, atau `ERROR` bila kedua sensor unavailable.
- Setelah recovery, data harus mengisi kembali median window dan memenuhi minimum valid pairs serta persistence sebelum detection berubah. Reinitialization memakai retry backoff; power cycling fisik tidak tersedia.
- Calibration missing menahan detection di `UNKNOWN`, tetapi sensor health tetap dapat menjadi `HEALTHY` bila kualitas pengukuran memenuhi syarat.
- Sensor tertutup yang masih menghasilkan angka lux valid tidak selalu dapat dibedakan dari layar gelap. `HEALTHY` bukan bukti bahwa jalur optik tidak terhalang.
- Device/gateway/TTS offline: backend mendatang harus menandai telemetry stale setelah TTL; nilai terakhir bukan status live.

## Integrasi

- MQTT/webhook disconnect: retry terbatas dengan observability, authentication dan deduplication; jangan membuat duplicate event.
- Downlink timeout: tampilkan status belum dikonfirmasi, bukan command sukses.
- Duplicate/out-of-order frames: idempotent handling dengan device sequence dan server received-at.
- Database error: transaction rollback; jangan menyimpan state sukses tanpa log konsisten.

Sensor health, TTL, retry/backoff, dan notification policy backend belum diimplementasikan. Existing aplikasi menangani error API/session; tidak ada IoT integration runtime saat ini.
