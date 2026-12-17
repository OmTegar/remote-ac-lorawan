# Storytelling RUANG

Bagian ini menjelaskan arsitektur dan perjalanan data sambil membedakan sistem yang berjalan dari rencana IoT.

## Kondisi implementasi

- **Implemented:** RUANG web application Express, PostgreSQL, MPA pages, user sessions, remote state/control logs dalam database.
- **Partially implemented:** room telemetry schema dan UI tersedia, tetapi data seed demo; production sensor ingest belum ada.
- **Prototype:** firmware sensor cahaya ESP32 berada di [IOT/ESP32](../IOT/ESP32/README.md); belum build/physical-tested.
- **Planned:** LoRaWAN modem/Class C, Raspberry Pi concentrator gateway, TTS integration, device provisioning, telemetry ingestion, and IR execution/ACK.

## Urutan cerita sistem

1. [Overview](01-overview.md)
2. [Arsitektur](02-system-architecture.md)
3. [Alur data](03-data-flow.md)
4. [Manajemen perangkat](04-device-management.md)
5. [Komunikasi](05-communication-flow.md)
6. [Error handling](06-error-handling.md)
7. [Keamanan](07-security.md)
8. [Deployment](08-deployment.md)

## Diagram

- [System context](diagrams/system-context.mmd)
- [System architecture](diagrams/system-architecture.mmd)
- [Telemetry flow](diagrams/telemetry-flow.mmd)
- [Downlink command flow](diagrams/downlink-command-flow.mmd)

Untuk penjelasan hardware/kalibrasi sensor cahaya, lihat [IOT design](../IOT/deteksi-cahaya-proyeksi.md). Diagram planned tidak boleh dibaca sebagai integrasi produksi aktif.
