# Kandidat Komponen

## Sensor lux

### BH1750FVI — baseline prototipe

- Kelebihan: keluaran digital yang dapat dikonversi ke lux, mode pengukuran berbeda, I2C umum, dan dua pilihan alamat jika breakout expose pin ADDR.
- Batas: sampling dibatasi waktu konversi; full-scale/saturasi dan ketepatan bergantung mode dan rangkaian breakout; lux bukan identifikasi sumber cahaya; sudut respons dan spektrum dapat memengaruhi pembacaan.
- Pertimbangan proyek: sketch melakukan command continuous high-resolution dan konversi raw/1.2 sesuai konvensi BH1750. Verifikasi pada datasheet/revisi serta modul sebelum dipakai; sensor belum diverifikasi fisik.

### VEML7700 — alternatif evaluasi

- Dapat menawarkan rentang/gain/integration-time yang sesuai untuk pengukuran ambient dan lingkungan terang.
- I2C address dan breakout harus diperiksa; kemungkinan diperlukan bus atau multiplexer kedua jika address fixed.
- Pemilihan gain/integration mengubah sensitivitas dan latency; nilai lux tetap tidak mengidentifikasi cahaya proyeksi.

### TSL2591 — alternatif evaluasi

- Dua kanal broadband/IR dapat memberi lebih banyak informasi spektral untuk eksperimen.
- Perhitungan lux bergantung kanal, timing, dan spektrum; integrasi lebih kompleks daripada satu nilai lux.
- Kanal tambahan bukan jaminan dapat membedakan proyektor dari lampu sekitar.

Jangan membeli atau menetapkan final BOM hanya dari daftar ini. Validasi rentang aktual, akurasi, spektrum, FoV, waktu konversi, alamat I2C, supply, dan dokumentasi board.

## Komponen pendukung

- Baffle matte untuk Sensor A; desain tidak boleh menutup area ukur.
- Penutup optik ambient Sensor B yang menghalangi layar namun mempertahankan ambient representative.
- Kabel I2C pendek dan strain relief; periksa kapasitansi, noise, pull-ups, dan recovery bus pada panjang pemasangan aktual.
- Adaptor regulated sesuai board; validasi brownout/noise saat radio nanti ditambahkan.
- Radio LoRaWAN dan concentrator gateway belum dipilih. Modul LoRa point-to-point tidak otomatis merupakan modem/end device LoRaWAN.

## Status spesifikasi

Tidak ada datasheet/revisi breakout spesifik yang dipilih. Catat part number dan link manufacturer dari komponen aktual sebelum menetapkan parameter sensor atau pembelian produksi.
