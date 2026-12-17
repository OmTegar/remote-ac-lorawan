# 05 — Komunikasi

## Uplink rencana

ESP32 → LoRa RF → gateway concentrator → TTS Network/Application Server → authenticated webhook/API atau MQTT integration → backend RUANG.

ESP32 memproses sensor lokal; jangan kirim setiap sample lux. Kirim status change, health change yang ter-rate-limit, dan heartbeat. Uplink `received` TTS berarti server menerima frame, bukan bahwa status aplikasi atau proyektor fisik berubah.

## Downlink rencana

Web UI → backend command API → TTS schedule → gateway → end-device → command validation/execution → application ACK uplink.

Bedakan queued, scheduled, transmitted, received, executed, dan acknowledged. Status “sent” tidak membuktikan device menerima/menjalankan command. Gunakan command ID/sequence untuk deduplication dan idempotency.

Semua alur LoRaWAN/TTS di atas **planned**; remote control saat ini hanya menyimpan state di database. Lihat [diagram uplink](diagrams/telemetry-flow.mmd), [diagram downlink](diagrams/downlink-command-flow.mmd), dan [LoRaWAN design](../IOT/ESP32/documentation/lorawan.md).
