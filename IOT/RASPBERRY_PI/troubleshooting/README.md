# Troubleshooting Gateway

| Gejala | Pemeriksaan |
|---|---|
| Basic Station tidak TLS connect | NTP/time, hostname endpoint, CA trust, certificate validity, private-key match, egress firewall, TTS cluster. |
| TTS menunjukkan gateway offline | Service status, jaringan, DNS, NTP, process logs, credential expiry/revoke. |
| Gateway online tetapi tidak menerima uplink | Concentrator detected, radio configuration, antenna, legal region, coverage, device join/session, frequency plan. |
| Uplink ada tetapi RUANG tidak berubah | TTS application integration, webhook/MQTT authentication, payload decoder, device-to-room mapping, backend logs. |
| Downlink queued/sent tetapi tidak ada ACK | Class/device receive window, gateway downlink scheduling, RF, payload command, app ACK semantics; `sent` bukan proof of execution. |
| Gateway sering restart | Power supply, thermal, storage, watchdog, kernel/device logs, concentrator load. |

Kumpulkan status/log yang sudah disanitasi. Jangan membagikan private key, join keys, authorization headers, atau credential.
