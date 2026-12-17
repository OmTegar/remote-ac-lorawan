# Konfigurasi Gateway

`basic-station.example.conf` adalah template ilustratif JSON, bukan jaminan kompatibilitas dengan versi station atau TTS tenant tertentu.

Sebelum dipakai:

- Cocokkan schema dengan release Basic Station yang dipasang.
- Ganti semua placeholder dari konfigurasi TTS/gateway yang sah.
- Pasang trust certificate dan gateway client certificate/private key secara lokal dengan permission minimal.
- Jangan menyimpan credential dalam image, source control, atau log.
- Cocokkan `routerid` dengan gateway EUI dan regional endpoint dengan TTS cluster.
- Uji TLS, clock/NTP, dan concentrator sebelum onboarding end device.

Tidak ada credentials nyata pada repository.
