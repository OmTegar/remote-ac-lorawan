# Gateway Software

## Pemilihan software

LoRa Basics Station dapat digunakan bila concentrator dan packet forwarder mendukungnya serta kompatibel dengan endpoint TTS. Bila hardware yang dibeli memakai stack lain, ikuti dokumentasi vendor/TTS untuk concentrator tersebut. Jangan memasang gateway software berdasarkan asumsi Raspberry Pi model saja.

## Konfigurasi dan credential

Template [basic-station.example.conf](configuration/basic-station.example.conf) hanya memberi struktur placeholder. Validasi nama field dan format dengan versi Basic Station yang dipilih. TTS endpoint, gateway EUI, trust chain, certificate/private key merupakan nilai per environment.

- Jangan commit credential/key/certificate.
- Private key tidak boleh dibagikan atau ditampilkan.
- Terapkan izin file least-privilege dan rotasi/revoke di TTS.
- Jangan expose Basic Station management/status service ke jaringan publik tanpa proteksi.

## Commissioning

1. Catat Pi OS, concentrator model/revision, firmware, RF region, antenna, dan gateway EUI.
2. Verifikasi legal frequency plan dan TTS cluster region.
3. Setup NTP, hostname, secure update, firewall, dan akses SSH berbasis key.
4. Konfigurasi Basic Station menggunakan credential gateway dari TTS.
5. Periksa TLS, router connection, concentrator, packet forward, timestamps, dan uplink test device.
6. Uji downlink scheduling end-to-end; gateway online tidak membuktikan device menerima command.

Panduan setup dan pemulihan: [deployment](../deployment/setup-guide.md). Model concentrator masih menunggu keputusan.
