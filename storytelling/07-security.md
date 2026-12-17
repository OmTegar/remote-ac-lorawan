# 07 — Keamanan

- Jangan commit `.env`, LoRaWAN keys, DevEUI lists, TTS tokens, private keys, atau certificate private keys.
- Simpan OTAA/AppKey dan gateway private credentials dalam secret store/provisioning workflow terpisah; rotate/revoke compromised identities.
- Authenticate TTS webhook/API; validate signatures/tokens, payload version/size, replay/sequence, and device identity mapping.
- Gunakan TLS/mTLS sesuai integration support; least privilege untuk TTS integration dan gateway account.
- Backend harus memperlakukan payload/device metadata sebagai input untrusted dan tidak menerima room ownership dari payload.
- Pisahkan control command authorization dari sensor telemetry.
- Batasi SSH/gateway management network, gunakan secure updates, time sync, log redaction, dan credential rotation.

Tidak ada credential TTS atau gateway saat ini. Aplikasi menggunakan autentikasi Passport/session untuk web/API, tetapi tidak ada device-authentication integration.
