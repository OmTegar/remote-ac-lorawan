# Rancangan LoRaWAN

## Status

Belum ada LoRaWAN modem/library, provisioning, DevEUI/JoinEUI/AppKey, regional plan, atau TTS integration dalam repository. Firmware saat ini hanya diagnostic Serial. Jangan mengisi credentials ke repo.

## Perangkat dan tanggung jawab

- ESP32 + modem yang **terverifikasi LoRaWAN** bertindak sebagai end device; sensor classification tetap lokal.
- Raspberry Pi hanya gateway bila dilengkapi concentrator kompatibel dan packet forwarder/Basic Station.
- TTS bertindak sebagai LoRaWAN Network/Application Server dan menjadwalkan downlink.
- Backend RUANG menerima uplink melalui integrasi terautentikasi TTS (webhook/API atau MQTT yang dipilih kemudian). Gateway tidak menjadi Network Server; backend tidak membuat koneksi MQTT lokal ke ESP32.

## Class C dan keterbatasan

ESP32 selalu menyala sehingga Class C dapat dievaluasi untuk downlink lebih tersedia. Class C bukan latency guarantee: jadwal device, radio/modem, gateway, RF, TTS, airtime, duty-cycle/regional rules, dan jaringan menentukan waktu nyata. Class C meningkatkan waktu radio receive dan konsumsi daya; adaptor tetap memerlukan validasi.

Untuk sistem sensor satu arah, pilih Class A kecuali kebutuhan downlink cepat benar-benar terukur dan disetujui. Konfirmasi dukungan Class C pada **modem + library + TTS**, bukan hanya ESP32.

## Keputusan sebelum integrasi

1. Identifikasi modem/module exact dan versi firmware AT/native protocol.
2. Pastikan end-device LoRaWAN, Class C, region/frequency plan, output power, antenna, dan certification.
3. Verifikasi regional parameter Indonesia dari dokumentasi regulasi dan TTS terbaru sebelum provisioning; jangan menyalin sub-band negara lain.
4. Tentukan activation method, key custody, rejoin/recovery, frame counter, payload size, dan downlink duty-cycle.
5. Pilih TTS integration dan autentikasi backend; implementasi webhook/MQTT belum ada.
6. Tambahkan decoder payload dan integration test setelah kontrak disetujui.

## Device state versus command state

Pisahkan “uplink diterima TTS”, “downlink dijadwalkan”, “downlink dikirim”, “device menerima”, “device mengeksekusi”, dan “device melaporkan hasil”. Status sent tidak berarti command diterima atau dieksekusi. Gunakan command ID idempotent dan application ACK hanya setelah perangkat melaporkan hasil sesuai kontrak.

Lihat [telemetry proposal](telemetry.md), [gateway setup](../../RASPBERRY_PI/README.md), dan [alur komunikasi](../../../storytelling/05-communication-flow.md).
