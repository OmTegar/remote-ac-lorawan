# Wiring Prototype

## Dua BH1750 dengan alamat berbeda pada satu I2C bus

```text
ESP32 3V3  ── VCC breakout Sensor A
           └─ VCC breakout Sensor B
ESP32 GND  ── GND Sensor A
           └─ GND Sensor B
ESP32 SDA  ── SDA kedua sensor
ESP32 SCL  ── SCL kedua sensor

Sensor A ADDR ── strap yang menghasilkan 0x23 (verify)
Sensor B ADDR ── strap yang menghasilkan 0x5C (verify)
```

Diagram adalah koneksi konseptual; cek datasheet dan label board. BH1750 dapat punya dua alamat melalui ADDR, tetapi modul breakout mungkin memodifikasi atau tidak expose pin tersebut. Jalankan I2C scanner sebelum sketch.

## Jika kedua board hanya mendukung address sama

Jangan paralelkan dua target address sama lalu mengira pembacaan dapat dipisahkan. Pilih salah satu:

1. Ganti satu breakout agar ADDR strap benar-benar berbeda.
2. Gunakan I2C multiplexer yang disetujui dan tambahkan driver channel terpisah.
3. Gunakan dua bus I2C independen jika board, pins, dan firmware sudah diverifikasi.

Sketch prototype saat ini hanya menerima dua address berbeda pada satu `Wire`; tidak mendukung multiplexer atau bus kedua.

## Proteksi dan validasi

- Pastikan semua pull-ups menuju 3.3 V, bukan 5 V; beberapa breakout memiliki regulator/level shifter dan beberapa tidak.
- Hubungkan ground bersama. Jangan memberi sensor supply sebelum memeriksa board schematic.
- Gunakan kabel pendek untuk prototipe; bila kabel panjang diperlukan, uji signal integrity, pull-up, dan error recovery.
- Pasang Sensor A dengan garis pandang ke patch layar serta baffle. Sensor B dekat tetapi terlindung dari cahaya proyektor langsung.
- Pin I2C ESP32 ditentukan oleh board variant; tidak ditetapkan di sketch sampai model board dikonfirmasi.
- Modul LoRa tidak disertakan pada diagram karena model/pinout belum diketahui.
