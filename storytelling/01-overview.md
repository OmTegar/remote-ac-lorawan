# 01 — Overview RUANG

RUANG adalah aplikasi operasi ruangan yang saat ini menyediakan dashboard Express untuk ringkasan ruangan, telemetri yang tersimpan di PostgreSQL, dan remote AC/proyektor berbasis state aplikasi.

## Tujuan

- Menyatukan informasi ruangan dan state kontrol dalam halaman yang mudah dioperasikan.
- Menyimpan perubahan kontrol beserta activity log.
- Menyiapkan integrasi IoT secara bertahap dengan batas status yang jujur.

## Kondisi saat ini dan target

Saat ini remote control memperbarui database dan tidak mengirim IR, MQTT, atau LoRaWAN. Telemetry pada seed adalah demo; ingest produksi belum tersedia. ESP32 light-sensor sketch adalah prototype lokal yang menilai iluminansi di patch layar. Gateway, TTS, backend integration, dan status proyeksi di UI masih planned.

Lihat [system architecture](02-system-architecture.md), [data flow](03-data-flow.md), dan [IOT overview](../IOT/README.md).
