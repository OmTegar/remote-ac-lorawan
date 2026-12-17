# Raspberry Pi LoRaWAN Gateway

## Status

Belum ada gateway/concentrator, provisioning TTS, atau konfigurasi aktif dalam repository. Raspberry Pi tanpa concentrator LoRaWAN bukan gateway radio. Dokumen ini hanya memberi langkah bersyarat; model concentrator dan regional band harus dipastikan sebelum instalasi.

## Fungsi

Gateway menerima paket RF dari LoRaWAN end-device dan meneruskannya ke TTS menggunakan gateway forwarder/Basic Station yang cocok. Downlink terjadwal TTS diteruskan ke end-device melalui gateway. Gateway tidak mengakhiri aplikasi RUANG dan bukan Network Server.

## Panduan

- [Setup/deployment](deployment/README.md)
- [Setup guide](deployment/setup-guide.md)
- [Gateway software dan credential](gateway/README.md)
- [Template configuration](gateway/configuration/README.md)
- [Troubleshooting](troubleshooting/README.md)

Gunakan credential per gateway dari TTS dengan izin minimal; simpan di file lokal berizin ketat atau secret store, bukan repository. Template berisi placeholder dan tidak dapat digunakan untuk koneksi sebelum dikonfigurasi.
