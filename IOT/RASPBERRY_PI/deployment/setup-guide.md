# Setup Guide Raspberry Pi Gateway

## Prasyarat yang harus dipilih

- Model Pi dan OS 64/32-bit yang didukung oleh concentrator vendor.
- Concentrator SKU, bus (SPI/USB/PCIe), firmware, dan antenna regional.
- TTS cluster/tenant, gateway EUI, mode Basic Station atau forwarder kompatibel.
- Regional plan yang sah untuk lokasi operasi.
- Credential gateway dan trust chain dari TTS.

## Prosedur tingkat tinggi

1. Pasang OS image resmi, update package, atur hostname/timezone/NTP, dan secure SSH.
2. Pasang concentrator sesuai vendor; periksa SPI/device permissions dan firmware.
3. Install versi gateway software yang didukung hardware; jangan campur dua forwarder yang membuka radio bersamaan.
4. Konfigurasi TTS URI, gateway EUI, CA trust, client certificate/key secara lokal. Jangan commit secret.
5. Atur service restart, log rotation, health monitoring, disk limits, dan update strategy.
6. Hubungkan gateway ke TTS; verifikasi status, TLS, concentrator, dan uplink packet.
7. Join test end-device yang telah diprovisioning; ukur uplink dan downlink, loss, RSSI/SNR, dan waktu.
8. Dokumentasikan versi, konfigurasi non-secret, backup, owner, dan recovery steps.

## Recovery

- Gateway disconnected: periksa jaringan, NTP, TTS endpoint, TLS expiration, service, dan log.
- Radio tidak ditemukan: periksa power/concentrator bus, device node, firmware, permission, dan single-process ownership.
- Tidak ada uplink: periksa region/frequency plan, antenna, device activation/keys/frame counter, RF coverage, dan TTS application routing.
- Jangan menghapus frame counters atau mengganti keys sebagai langkah coba-coba tanpa prosedur TTS/device yang aman.

Perintah spesifik installation/systemd sengaja tidak diberikan sampai hardware/software stack diputuskan.
