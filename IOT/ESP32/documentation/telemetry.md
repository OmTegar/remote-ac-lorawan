# Kontrak Telemetry (Rancangan)

## Yang tersedia sekarang

Sketch mengeluarkan CSV diagnostic Serial lokal: raw lux/delta, filtered delta, validity, health per kanal dan keseluruhan, detection state, trigger skew, waktu command-start/observasi, failure/recovery counters, dan calibration flag. CSV calibration/diagnostic dapat dijadwalkan; baris yang tidak muat pada TX buffer dilewatkan dan dihitung. Timestamp firmware bukan timestamp exposure optik sensor. Data ini tidak dikirim lewat LoRaWAN.

Schema PostgreSQL backend saat ini mempunyai `telemetry_logs` berisi suhu ruangan/AC, `projector_status`, dan waktu. Tidak ada parser TTS, endpoint ingest, lux fields, sensor health, projection detection, sequence, maupun received-at khusus telemetry. Jangan mengubah `rooms.projector_status` menjadi state optik.

## Payload belum final

Binary payload yang dibahas di [rancangan teknis](../../deteksi-cahaya-proyeksi.md) adalah proposal saja. Jangan mengaktifkan encoder, decoder production, atau mengklaim integrasi hingga field version, invalid representation, precision, sequence rollover, LoRaWAN regional payload budget, health flags, identity mapping, dan authentication disetujui.

Data kandidat: message version/type, sequence, detection, sensor validity/health, screen/ambient lux terkuantisasi, residual, calibration version. Device ID harus berasal dari identitas device TTS yang terautentikasi dan dipetakan server-side ke room; jangan mempercayai room ID kiriman device.

## Ingest dan freshness

Backend mendatang perlu:

- memvalidasi payload version/length/range;
- deduplikasi sequence dan menangani out-of-order;
- menyimpan timestamp penerimaan server terpisah dari timestamp device;
- mencatat sensor fault tetapi tidak memakai sample invalid sebagai detection;
- menentukan TTL dari heartbeat, loss tolerance, dan UX;
- menampilkan `UNKNOWN`/stale saat tidak ada uplink dalam TTL;
- mempertahankan projection detection terpisah dari control state/status daya.

Heartbeat/interval, TTL, storage, dan API belum ditetapkan. Tidak ada telemetry produksi yang dapat diuji pada repo saat ini.
