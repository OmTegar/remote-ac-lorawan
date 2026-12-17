# 04 — Manajemen Perangkat

Saat ini database RUANG memiliki rooms, device types, dan remotes. Remote terhubung ke room dan memiliki category/state JSONB. TTS device identity dan mapping device-to-room belum tersedia.

Untuk tahap IoT mendatang:

- provision setiap LoRaWAN end-device melalui identitas TTS tepercaya;
- mapping DevEUI/device identity ke room dilakukan server-side, bukan menerima room ID bebas dari payload;
- pisahkan remote control state, projection detection, sensor health, dan last telemetry received;
- jangan memakai satu field `projector_status` untuk command request, sensor light detection, dan physical power;
- sediakan provisioning ownership, disable/revoke, calibration version dan maintenance history.

Skema/API ini belum dirancang sebagai migration; lakukan design review sebelum perubahan database.
