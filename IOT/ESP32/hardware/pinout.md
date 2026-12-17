# Pinout dan Alamat

## Pin assignment saat ini

| Signal | ESP32 pin | Status |
|---|---|---|
| SDA | Default `Wire` board variant | Belum dipastikan |
| SCL | Default `Wire` board variant | Belum dipastikan |
| 3V3 | Board regulated 3.3 V output | Periksa kemampuan arus dan breakout |
| GND | Ground bersama | Wajib |
| LoRa SPI/UART, reset, IRQ/busy | Tidak ditetapkan | Radio belum dipilih |

Sketch menggunakan `Wire.begin()` tanpa pin khusus. Sebelum build untuk instalasi, catat board exact/FQBN dan pin I2C dari datasheet/pinout board; jangan mengambil angka GPIO generic dari board lain.

## Alamat BH1750 prototype config

`config.example.h` mencontohkan `0x23` untuk Screen dan `0x5C` untuk Ambient. Alamat harus diverifikasi dari ADDR strap/breakout aktual; sketch fail-safe pada address duplikat. Belum ada konfigurasi mux.

Catat versi akhir pinout di sini setelah board dipilih dan ukur bus di hardware.
