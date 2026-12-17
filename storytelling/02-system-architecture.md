# 02 — Arsitektur Sistem

```mermaid
flowchart LR
  Browser[RUANG Web MPA] --> Backend[Express backend]
  Backend --> DB[(PostgreSQL / Neon)]
  ESP[ESP32 sensor prototype] -. planned LoRaWAN .-> Gateway[Pi + concentrator]
  Gateway -. planned packet forward .-> TTS[The Things Stack]
  TTS -. planned authenticated integration .-> Backend
  Screen[Sensor A on screen] --> ESP
  Ambient[Sensor B ambient] --> ESP
```

## Implemented

Browser berkomunikasi dengan Express; PostgreSQL menyimpan user, rooms, remotes, control logs, serta telemetry demo. API kontrol mengubah state aplikasi dalam transaksi. Tidak ada physical-device acknowledgement.

## Prototype/planned

ESP32 prototype membaca sensor A/B secara one-shot dan menghasilkan detection state (`UNKNOWN`, `PROJECTION_DETECTED`, `NO_PROJECTION_DETECTED`) terpisah dari sensor health (`HEALTHY`, `DEGRADED`, `ERROR`). Recovery/backoff dan CSV diagnostic/calibration berjalan lokal. Health `HEALTHY` hanya berarti kualitas sampel memadai, bukan membuktikan sensor tidak tertutup atau projector powered. Build dan hardware validation belum dilakukan.

Link ESP32–gateway–TTS–backend belum dikonfigurasi. Pi memerlukan concentrator radio; Raspberry Pi saja bukan LoRaWAN gateway. Backend belum menerima TTS uplink dan skema DB tidak mempunyai light-detection fields.

Tanggung jawab komponen dirinci pada [device management](04-device-management.md), [communication](05-communication-flow.md), dan [IOT docs](../IOT/README.md).
