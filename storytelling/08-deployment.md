# 08 — Deployment dan Operasi

## Existing web

Backend RUANG dideploy via Vercel; `main` adalah production dan `development` Preview. Database migration dikelola terpisah dan tidak otomatis dijalankan deployment. Ikuti petunjuk [README root](../README.md); jangan menyalin nilai environment/secret.

## IoT planned

1. Validasi BOM sensor dan posisi di site.
2. Build firmware untuk board/FQBN aktual, flash prototipe, kalibrasi.
3. Pilih modem LoRaWAN, regional plan, class, gateway concentrator dan TTS cluster.
4. Provision device/gateway credentials securely.
5. Setup gateway, TTS integration dan backend telemetry contract.
6. Uji end-to-end, expiry, failure modes, RF coverage dan recovery.
7. Rollout firmware/config versioned dan monitor health.

Langkah IoT belum merupakan deployment yang aktif. Dokumentasi per hardware ada di [ESP32](../IOT/ESP32/README.md) dan [Pi gateway](../IOT/RASPBERRY_PI/README.md).
