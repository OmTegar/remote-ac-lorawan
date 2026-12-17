# Rancangan Teknis Deteksi Cahaya Proyeksi

> **Status: rancangan untuk prototipe, belum divalidasi secara fisik.** Tidak ada model komponen, threshold, atau hasil uji yang ditetapkan sebagai final. Jangan mengimplementasikan firmware produksi sebelum hasil kalibrasi dan keputusan hardware ditinjau.

Dokumen gambaran sistem tersedia di [storytelling deteksi cahaya proyeksi](../storytelling/deteksi-cahaya-proyeksi.md).

## 1. Audit repository dan konteks integrasi

Baseline repository RUANG yang diaudit pada branch `development` berisi backend Express, PostgreSQL, halaman remote, dan skema awal database. Saat audit awal, pemeriksaan menemukan:

- Tidak ada source firmware ESP32, skema hardware, konfigurasi LoRaWAN/TTS, maupun integrasi uplink di repository. Pekerjaan ini menambahkan prototype firmware dan dokumentasi hardware; LoRaWAN/TTS tetap belum terintegrasi.
- `telemetry_logs` saat ini memiliki `room_temp`, `ac_temp`, `projector_status`, dan `recorded_at`. Tidak ada field untuk lux, hasil deteksi proyeksi, atau health sensor.
- `rooms.projector_status` dan state projector remote saat ini merepresentasikan kontrol aplikasi; jangan mengisinya dengan hasil sensor atau menyatakannya sebagai status daya fisik.
- README menyatakan data telemetri seed adalah demo dan ingest sensor produksi belum tersedia.

Dokumen ini mencakup rancangan dan rencana pengujian serta menunjuk prototype firmware yang ditambahkan pada pekerjaan ini. Tidak ada perubahan pada database schema, API, atau konfigurasi TTS. Prototype belum dibuild atau diuji secara fisik.

## 2. Sasaran dan terminologi

Sistem menguji apakah Sensor A menerima pola iluminansi layar yang konsisten dengan cahaya proyeksi pada area tetap. Hasilnya bukan status daya proyektor.

| Status | Makna |
|---|---|
| `UNKNOWN` | Belum terkalibrasi, sensor tidak valid/bermasalah, kondisi terhalang dicurigai, atau bukti belum cukup. |
| `PROJECTION_DETECTED` | Sinyal optik di area ukur memenuhi kriteria ON yang sudah dikalibrasi dan persisten. |
| `NO_PROJECTION_DETECTED` | Sensor sehat, tetapi sinyal tidak memenuhi kriteria deteksi setelah persistensi OFF. Ini tidak membuktikan proyektor mati. |

Gunakan label UI seperti “Cahaya proyeksi terdeteksi” dan “Cahaya proyeksi tidak terdeteksi”. Jangan gunakan `PROJECTOR_POWER_ON`, `PROJECTOR_POWER_OFF`, “proyektor berhasil menyala”, atau klaim bahwa perangkat telah menerima perintah.

## 3. Evaluasi rancangan dua sensor

### Sensor A — Projection Light Sensor

- Arahkan ke patch kecil yang tetap pada layar dan selalu berada dalam area proyeksi.
- Pasang hood/baffle hitam matte untuk mengurangi cahaya samping dan lampu yang tidak berasal dari area ukur. Jangan sampai baffle menutup garis pandang ke layar.
- Kunci posisi, sudut, jarak, dan orientasi. Catat agar pemasangan ulang konsisten.
- Baffle membatasi field of view, tetapi tidak menghilangkan refleksi atau menjadikan sensor kamera/identifikasi sumber cahaya.

### Sensor B — Ambient Light Sensor

- Pasang dekat Sensor A pada bidang yang mewakili cahaya sekitar layar.
- Gunakan pelindung optik agar tidak melihat layar atau menerima cahaya proyektor secara langsung, tetapi tetap menerima pencahayaan ruangan.
- Uji apakah layar/proyektor memantul ke sensor ini. Jika proyeksi memengaruhi Sensor B, kompensasi ambient menjadi bias.

### Kandidat komponen (belum final)

| Kandidat | Kelebihan untuk prototipe | Pertimbangan/risiko |
|---|---|---|
| BH1750FVI | Sensor digital lux sederhana; rentang output pengukuran datasheet sampai 65.535 lx; resolusi mode high-resolution nominal 1 lx (mode 2 dapat 0,5 lx); antarmuka I2C umum; tersedia dalam banyak breakout. | Rentang aktual dan akurasi harus diperiksa pada modul yang dibeli; waktu konversi mode high-resolution tipikal sekitar 120 ms sehingga dua pembacaan berurutan membatasi rate; lux tidak mengidentifikasi sumber cahaya; respons sudut dan spektrum dapat berbeda dari pencahayaan proyektor. Dua IC bisa memakai alamat 0x23/0x5C bila pin ADDR dan breakout mendukung; verifikasi board sebelum membeli. |
| VEML7700 | Kandidat lux digital dengan rentang tinggi (datasheet mencantumkan sampai sekitar 120 klx) dan pilihan gain/integration time; berguna bila BH1750 mendekati saturasi. | Alamat I2C tetap pada IC; dua modul beralamat sama memerlukan mux atau bus terpisah; waktu integrasi, gain, dan skala lux harus ditangani dengan benar; breakout tetap perlu diverifikasi. |
| TSL2591 | Dua kanal spektral (broadband dan IR) dan rentang dinamis luas; kombinasi kanal berpotensi membantu memeriksa perubahan spektrum sumber. | Bukan jaminan mengidentifikasi proyektor; konversi lux tergantung komposisi spektrum dan kalibrasi; konfigurasi integrasi/gain menambah kompleksitas; alamat IC tetap sehingga dua modul pada bus yang sama perlu mux/bus terpisah. |

BH1750 layak menjadi baseline pembanding karena alur ukur lux sederhana, tetapi rentang, saturasi, respons konten, dan sudut sensor harus diukur di lokasi. Bila nilai layar sering saturasi atau cahaya ambient sangat lebar rentangnya, bandingkan VEML7700 dan/atau TSL2591 dengan set-up optik yang sama. Pemilihan akhir menunggu logger pengukuran dan hasil matriks uji.

Sumber spesifikasi yang harus diperiksa sebelum pengadaan adalah datasheet manufacturer untuk BH1750FVI (ROHM), VEML7700 ([Vishay datasheet](https://www.vishay.com/docs/84286/veml7700.pdf)), dan TSL2591 (ams OSRAM), termasuk revisi IC dan dokumentasi breakout yang benar-benar akan dibeli. Angka ringkas di atas adalah spesifikasi kandidat, bukan hasil uji di ruangan RUANG.

### I2C, wiring, dan proteksi

Rancangan wiring awal untuk modul yang kompatibel dengan logika 3,3 V:

```text
ESP32 3V3  ── VCC Sensor A
           ├─ VCC Sensor B
ESP32 GND  ── GND Sensor A
           └─ GND Sensor B
ESP32 SDA  ── SDA kedua sensor (atau channel mux)
ESP32 SCL  ── SCL kedua sensor (atau channel mux)
```

- Pastikan pinout, tegangan suplai, level I2C, dan pull-up sesuai datasheet **breakout**, bukan hanya IC. Hindari level pull-up 5 V ke ESP32.
- Dua BH1750 pada satu bus mungkin dapat dibedakan melalui alamat ADDR; jika kedua modul hanya expose alamat yang sama, gunakan I2C multiplexer (contoh kelas TCA9548A) atau bus yang benar-benar terpisah. Konfirmasi dengan pemindaian alamat.
- Jangan menambahkan mux secara otomatis bila alamat berbeda dan bus stabil; mux menambah komponen dan jalur error.
- Pertimbangkan panjang kabel, routing SDA/SCL, pull-up paralel, decoupling dekat modul, strain relief, dan noise dari adaptor. Jalankan uji komunikasi pada panjang kabel pemasangan sebenarnya.
- Lindungi enclosure dari debu, sentuhan, dan cahaya bocor tanpa menutup sensor. Sediakan akses servis untuk membersihkan optik.

## 4. Model pengukuran dan risiko deteksi

Mulai dengan:

```text
delta_lux = screen_lux - ambient_lux
```

Nilai tersebut bukan indikator universal. Sensor A menerima cahaya proyeksi **dan** ambient, sensor B hanya pendekatan ambient. Posisi, sudut, spektrum, refleksi layar, pantulan proyektor ke dinding, dan arah lampu dapat membuat kontribusinya berbeda.

Untuk commissioning, catat `screen_lux`, `ambient_lux`, `delta_lux`, serta konfigurasi gain/integration. Evaluasi residual terkoreksi:

```text
projection_score = filtered_screen - (k * filtered_ambient + b)
```

`k` dan `b` hanya parameter kalibrasi empiris untuk pemasangan tertentu; mulai dengan `k=1`, `b=0` sebagai baseline pembanding, bukan nilai produksi. Jangan menyesuaikan `k` hanya agar test set terlihat berhasil tanpa memvalidasi pada kondisi terpisah.

Risiko utama:

- **False negative:** konten hitam/gelap, patch berada pada area gambar gelap, fokus/brightness berubah, proyektor terhalang, sensor A tertutup, sensor saturasi/fault.
- **False positive:** cahaya lampu atau matahari jatuh pada patch, layar memantulkan sumber lain, baffle bocor, ambient sensor tidak mewakili cahaya di Sensor A.
- **Kegagalan identifikasi:** Sensor A terhalang dan proyektor mati sama-sama dapat menghasilkan lux rendah. Sensor B membantu diagnosis hanya dalam sebagian kondisi, bukan bukti tunggal.
- **Perubahan lingkungan:** lampu dinyalakan, pintu/jendela berubah, atau cahaya mendadak masuk dapat menciptakan transien. Filter dan persistensi menahan transien tetapi menambah latency.
- **Keterbatasan prinsip:** frame hitam yang benar-benar tidak memancarkan cahaya ke patch tidak dapat dibedakan dengan pasti dari tiadanya proyeksi hanya memakai dua sensor iluminansi pada satu area.

Mitigasi untuk konten bervariasi: pilih patch yang biasanya menerima gambar dan ukur beberapa pola; bila false negative konten gelap tidak dapat diterima, evaluasi beberapa titik sensor di area layar (OR/score gabungan dengan health per sensor) atau metode independen seperti status jaringan proyektor/sensor arus yang sesuai. Multi-point tetap tidak membuktikan power bila seluruh layar hitam atau tertutup.

## 5. Sampling, filter, dan state machine

### Parameter yang harus dikalibrasi

- Periode sampling dan mode/gain/integration time sensor.
- Panjang median window dan/atau konstanta EMA.
- `threshold_on` dan `threshold_off`, dengan `threshold_on > threshold_off`.
- Durasi persistensi untuk transisi ON/OFF.
- Rentang sensor valid, indikator saturasi, batas ambient yang dapat dipercaya.
- Ambang diagnosis obstruction hanya bila dibuktikan oleh pengujian.
- Heartbeat dan masa kedaluwarsa telemetry.

Prototype firmware saat ini memakai median window kecil dan belum memakai EMA. Filter menambah latency; ukuran window dipilih berdasarkan rekaman data. Threshold dipilih dari sebaran residual pada banyak kondisi OFF dan ON, termasuk video; buat margin di atas noise dan drift. Uji pada data yang tidak digunakan untuk memilih threshold. Catat response time dan false-positive/negative rate. Jangan hard-code angka kalibrasi sebelum data lokasi tersedia.

### Status deteksi dan kesehatan terpisah

Status deteksi (`UNKNOWN`, `PROJECTION_DETECTED`, `NO_PROJECTION_DETECTED`) dipisahkan dari `sensor_health` dan `calibration_valid`. Prototype firmware menggunakan health `HEALTHY`, `DEGRADED`, dan `ERROR`: kedua channel unavailable menghasilkan `ERROR`; satu channel unavailable atau pasangan invalid/stale/duplikat/skew berlebih menghasilkan `DEGRADED`. Health baru `HEALTHY` setelah median window penuh dan jumlah pasangan valid minimum tercapai. Kalibrasi threshold yang belum valid menahan detection di `UNKNOWN`, tetapi tidak menandai sensor yang sehat sebagai rusak. Pembacaan stabil tidak membuktikan sensor tidak tertutup.

Kondisi sensor tertutup hanya boleh dilabeli `BLOCKED_SUSPECTED` bila pola itu dibedakan secara empiris, contohnya Sensor B tetap responsif terhadap perubahan ambient sementara Sensor A tidak merespons semua stimulus layar selama prosedur uji. Saat operasi, keadaan itu tetap diagnosis probabilistik. Jika pola tak dapat dibedakan dari layar hitam, tandai `DEGRADED/UNKNOWN`, bukan pastikan sensor tertutup.

### State machine

```mermaid
stateDiagram-v2
  [*] --> UNKNOWN
  UNKNOWN --> PROJECTION_DETECTED: calibrated + valid samples + ON persistence
  UNKNOWN --> NO_PROJECTION_DETECTED: calibrated + healthy + OFF persistence
  PROJECTION_DETECTED --> NO_PROJECTION_DETECTED: score <= threshold_off for OFF persistence
  NO_PROJECTION_DETECTED --> PROJECTION_DETECTED: score >= threshold_on for ON persistence
  PROJECTION_DETECTED --> UNKNOWN: invalid/stale sensor evidence or suspected blockage
  NO_PROJECTION_DETECTED --> UNKNOWN: invalid/stale sensor evidence or suspected blockage
  UNKNOWN --> UNKNOWN: calibration missing or sensor fault persists
```

Gunakan confidence/kualitas sebagai kualitas bukti (`HIGH`, `MEDIUM`, `LOW`) atau nilai internal berdasarkan kestabilan, jarak score terhadap threshold, validitas dua sensor, dan calibration; jangan tampilkan sebagai probabilitas statistik sebelum divalidasi. Status `UNKNOWN` tetap lebih aman daripada status lama yang tampak segar padahal sensor sudah gagal.

### Pseudocode

```text
initialize detection = UNKNOWN, health = DEGRADED

loop:
    trigger/read both sensors with timestamps and sensor diagnostics
    reject pair if timestamp skew exceeds calibrated maximum
    if both channels unavailable:
        health = ERROR
        state = UNKNOWN
        clear pending transition timers
        reset filters and valid-pair warm-up
        continue

    if one channel unavailable or either sample invalid, stale, duplicate,
       or pair command-start skew exceeds configured maximum:
        health = DEGRADED
        state = UNKNOWN
        reset filters and valid-pair warm-up
        continue

    reject non-finite, negative, saturated, duplicate, or non-fresh samples
    screen_f = median(screen samples)
    ambient_f = median(ambient samples)
    if filter window is not full or minimum valid-pair count is unmet:
        health = DEGRADED
        state = UNKNOWN
        continue

    health = HEALTHY
    if calibration_valid is false or thresholds are invalid:
        state = UNKNOWN
        clear pending transition timers
        continue

    score = screen_f - ambient_f
    next_state = state
    if score >= calibrated_threshold_on:
        accumulate ON persistence; clear OFF persistence
        if ON persistence elapsed and required valid sample count met:
            next_state = PROJECTION_DETECTED
    else if score <= calibrated_threshold_off:
        accumulate OFF persistence; clear ON persistence
        if OFF persistence elapsed and required valid sample count met:
            next_state = NO_PROJECTION_DETECTED
    else:
        clear both persistence timers
        retain previous valid state (or UNKNOWN during initialization)

    if next_state differs from state:
        state = next_state
        publish status-change uplink
    periodically publish heartbeat and health
```

Pseudocode sengaja tidak menetapkan periode, threshold, jumlah sampel, maupun durasi final. Semua harus diukur terhadap target response dan noise di tempat pemasangan.

## 6. Matriks validasi hardware

Catat raw lux kedua sensor, timestamp, gain/integration, filtered values, residual/score, status health, hasil yang diharapkan, dan hasil aktual. Gunakan logger lokal berfrekuensi lebih tinggi daripada LoRaWAN; jangan menyimpulkan performa dari uplink jarang.

| Kondisi | Respons yang diharapkan | Nilai untuk diamati | Potensi salah deteksi | Kriteria keberhasilan |
|---|---|---|---|---|
| Proyektor tidak memproyeksikan, ruangan terang | Setelah persistensi: `NO_PROJECTION_DETECTED` bila kedua sensor sehat | Screen, ambient, score dan variasinya | Lampu/siang menaikkan screen berbeda dari ambient | Tidak masuk `PROJECTION_DETECTED` pada variasi cahaya yang diuji; health valid |
| Tidak memproyeksikan, ruangan gelap | `NO_PROJECTION_DETECTED`, bukan fault | Noise floor kedua sensor, score | Nilai mendekati batas bawah/noise dianggap invalid | Stabil di status OFF tanpa false event setelah startup |
| Proyeksi layar putih | `PROJECTION_DETECTED` setelah persistensi | Rentang screen lux, ambient, score, saturasi | Sensor A saturasi; pantulan menaikkan Sensor B | Score melampaui ON threshold tanpa saturasi yang tak dapat ditafsirkan |
| Video/konten normal | Umumnya `PROJECTION_DETECTED` | Distribusi score sepanjang beberapa scene | Scene gelap memicu drop sementara | Tidak ada transisi OFF palsu selama sequence uji, atau batasan scene dicatat |
| Konten gelap | Status dipertahankan jika score melewati hysteresis; jika bukti rendah dapat jadi UNKNOWN/OFF sesuai aturan tervalidasi | Minimum/kuantil score, durasi drop | False negative / status flicker | Respons memenuhi kriteria use-case yang disetujui; bila tidak, desain dinyatakan tidak cukup |
| Layar hitam, proyektor mungkin tetap menyala | Jangan klaim power; hasil boleh `NO_PROJECTION_DETECTED` atau `UNKNOWN` sesuai nilai dan health | Score, state proyektor independen bila tersedia | Secara optik tidak dapat dibedakan dari tidak memproyeksikan | UI menyatakan batasan dan tidak mengklaim `POWER_OFF` |
| Konten berubah dari terang ke gelap/brightness berubah | Tahan status dari transient; transisi hanya setelah hysteresis/persistensi | Timeline score dan status | Transisi palsu/latency tinggi | Tidak ada transisi pada perubahan singkat; latency transisi nyata terukur |
| Ambient berubah cepat (lampu, pintu, matahari) | Tetap stabil jika kompensasi valid; bila tidak cukup bukti, UNKNOWN sementara | Kedua sensor, score, health | Sensor B tidak mewakili perubahan di area A | Uji semua sumber ambient relevan tanpa false ON; pemulihan setelah transien terukur |
| Sensor A tertutup/terhalang | Tidak ada jaminan software dapat mendeteksi blockage; lux rendah yang valid dapat menghasilkan `NO_PROJECTION_DETECTED` dan health `HEALTHY` | Screen stagnan/noise, ambient response, exposure layar terang | Tertukar dengan konten layar hitam | Dokumentasikan ambiguitas; jangan klaim sensor atau projector power tanpa sinyal independen |
| Sensor B tertutup/terputus | `UNKNOWN`/`DEGRADED`; jangan menganggap delta valid | status I2C, nilai terakhir, umur sampel, screen sensor | Score bias karena ambient stale | Invalid terdeteksi dalam batas waktu dan tidak mempertahankan status sebagai data segar |
| I2C error, sensor reset, nilai NaN/out-of-range | Detection `UNKNOWN`; health `DEGRADED` atau `ERROR` bila kedua channel unavailable | error count, timestamp, raw validity | Nilai terakhir digunakan tanpa batas | Tidak menggunakan sample invalid/stale; health kembali `HEALTHY` setelah warm-up |
| Sensor A saturasi/over-range | `UNKNOWN`/`DEGRADED` kecuali mode gain lebih rendah tervalidasi | flag saturasi, range mode, score | Saturasi dianggap nilai lux valid atau cahaya proyeksi | Saturasi ditandai eksplisit; tidak mengeluarkan kesimpulan yang tak didukung |
| Uplink hilang | Backend menandai data kedaluwarsa menjadi UNKNOWN/stale | timestamp penerimaan, sequence, RSSI/SNR jika tersedia | Status terakhir tampil seolah-olah live | Setelah TTL backend, UI jelas menyatakan stale; tidak mengarang status baru |

Keberhasilan fungsional memerlukan hasil konsisten pada beberapa siklus dan ulangan, evaluasi false event, waktu transisi, serta catatan konfigurasi. Tentukan angka batas waktu/error rate bersama pemilik kebutuhan sebelum uji; tabel ini bukan bukti hasil pengujian.

## 7. Prosedur kalibrasi dan commissioning

1. **Bekukan geometri:** tandai titik Sensor A/B, sudut, orientasi, jarak, baffle, tipe layar, dan kondisi pemasangan.
2. **Periksa bus:** identifikasi IC dan revisi breakout, suplai/level logika, alamat I2C, pull-up, waktu integrasi, serta perilaku error.
3. **Logger lokal:** simpan raw Lux A/B dan status sensor dengan timestamp, konfigurasi sensor, nilai filter, residual, status algoritma, dan transisi. Jangan mengandalkan telemetry LoRaWAN untuk data kalibrasi padat.
4. **Baseline tanpa proyeksi:** ambil data pada ruangan gelap/terang dan variasi lampu/waktu yang relevan; estimasi noise dan distribusi residual OFF.
5. **Kondisi proyeksi:** ukur layar putih, video normal, konten gelap, area hitam, brightness berbeda, startup, dan transisi scene.
6. **Gangguan:** tutup tiap sensor bergantian, cabut/reset I2C, uji saturasi, ubah cahaya ambient tiba-tiba, dan uji pemulihan.
7. **Pisahkan data:** gunakan sebagian rekaman untuk memilih parameter dan sebagian kondisi/waktu lain untuk validasi; hindari mengkalibrasi dan menguji pada sampel yang sama saja.
8. **Set threshold/hysteresis:** cari rentang ON/OFF yang memisahkan distribusi score; `threshold_on > threshold_off`. Bila distribusi tumpang tindih (misalnya layar hitam versus OFF), catat keterbatasan dan jangan memaksakan klasifikasi.
9. **Pilih persistensi/filter:** ukur trade-off false events versus latency. Persetujuan target “cepat” harus berdasarkan waktu transisi aktual, bukan nilai asumsi.
10. **Validasi pemasangan ulang:** lepas/pasang kembali sensor dan ulangi baseline untuk mengukur sensitivitas geometri.
11. **Dokumentasikan kalibrasi:** ID lokasi/perangkat, serial/revisi modul, posisi, konfigurasi, rentang score, parameter, tanggal, operator, matriks uji, hasil/error, dan alasan threshold. Simpan versi kalibrasi agar perubahan dapat dilacak.

Jangan memakai threshold contoh dari internet atau ruangan lain sebagai production default.

## 8. Telemetry LoRaWAN dan integrasi backend

### Strategi uplink

- Uplink segera pada transisi status (termasuk menjadi `UNKNOWN`/sensor fault).
- Heartbeat periodik dengan status terbaru, data sensor ringkas, health, dan versi kalibrasi.
- Uplink health change/error sesuai rate limit; hindari retransmit tanpa batas.
- Jangan mengirim setiap sampel lux. Sampling dan klasifikasi berjalan lokal.
- Simpan timestamp penerimaan di TTS/backend; gunakan sequence counter untuk mendeteksi duplikasi/out-of-order, bukan untuk menggantikan waktu server.
- ESP32 yang selalu menyala dapat mengevaluasi LoRaWAN Class C jika modem, network server, regional plan, dan konsumsi radio sesuai. Class C meningkatkan ketersediaan downlink tetapi mengonsumsi lebih banyak daya radio; catu daya adaptor tetap perlu divalidasi. Untuk telemetry satu arah, pastikan Class C memang diperlukan.
- Gateway Raspberry Pi harus memiliki concentrator/radio dan packet-forwarder/bridge yang sesuai untuk region. Uji RF, antena, duty-cycle/regulasi, dan cakupan pada lokasi.

### Payload binary usulan untuk eksperimen

Contoh frame 10 byte, big-endian. Ini proposal untuk diskusi, **belum merupakan kontrak backend**:

| Byte | Field | Encoding |
|---|---|---|
| 0 | `version` | `0x01` |
| 1 | `detection` | `0=UNKNOWN`, `1=NO_PROJECTION_DETECTED`, `2=PROJECTION_DETECTED`, nilai lain reserved |
| 2 | `health_flags` | bit 0 screen valid, 1 ambient valid, 2 screen saturated, 3 ambient saturated, 4 blockage suspected, 5 calibration valid, bit 6–7 reserved |
| 3–4 | `screen_lux` | unsigned 16-bit lux; `0xFFFF` invalid/over-range |
| 5–6 | `ambient_lux` | unsigned 16-bit lux; `0xFFFF` invalid/over-range |
| 7–8 | `projection_score` | signed 16-bit residual integer lux; `0x7FFF` invalid/omitted |
| 9 | `sequence` | unsigned 8-bit rolling counter |

Batasan format: `0xFFFF` menggabungkan invalid dan over-range sehingga flag health wajib dibaca; byte sequence hanya membantu deteksi urutan sederhana. Untuk implementasi final pertimbangkan sequence 16-bit, kode fault yang eksplisit, quantization lux, versi schema, dan byte limit regional/data rate. Jangan mengandalkan `device_name` di payload: identitas device harus dipetakan dari DevEUI/identitas TTS yang terautentikasi ke room di backend.

Backend perlu menyimpan atau memproyeksikan data ini secara terpisah dari `projector_status`, misalnya tabel/event projection telemetry dengan status deteksi, lux, flags/health, sequence, waktu perangkat (jika dipercaya), dan waktu penerimaan. Skema/API belum ditentukan; butuh desain kontrak dan migration terpisah sebelum implementasi. Data bermasalah harus tetap dicatat dengan health tetapi tidak digunakan sebagai status deteksi valid.

Aturan tampilan backend yang diusulkan:

- `UNKNOWN` / health fault: “Deteksi tidak tersedia” beserta alasan sensor.
- `PROJECTION_DETECTED`: “Cahaya proyeksi terdeteksi” (bukan proyektor ON).
- `NO_PROJECTION_DETECTED`: “Cahaya proyeksi tidak terdeteksi” (bukan proyektor OFF).
- Tidak ada uplink dalam TTL yang dikonfigurasi: tandai “Data kedaluwarsa”; jangan biarkan status terakhir tampil sebagai real-time.
- TTL/heartbeat harus dipilih dari interval uplink, toleransi loss, dan kebutuhan UI; belum ditentukan.

### Alur data ke backend

1. Sensor menghasilkan pembacaan dan health lokal.
2. ESP32 memfilter, menghitung score, memutuskan state dengan hysteresis/persistensi.
3. ESP32 mengirim frame perubahan status/heartbeat.
4. Gateway LoRaWAN meneruskan packet ke TTS.
5. TTS meneruskan uplink melalui integrasi yang diautentikasi.
6. Backend memvalidasi versi/payload, mengikat identitas device ke room, mencatat received-at/sequence, mendeteksi duplikasi dan freshness.
7. UI menampilkan status deteksi, health, waktu diterima, dan kedaluwarsa secara terpisah dari kontrol projector.

Tidak ada langkah ini yang saat ini terimplementasi di repo aplikasi.

## 9. Troubleshooting

| Gejala | Pemeriksaan |
|---|---|
| Dua sensor membaca sama walau proyeksi berubah | Verifikasi arah Sensor A, baffle, posisi Sensor B, pantulan layar, dan alamat sensor; lihat data mentah sebelum mengubah threshold. |
| Status berubah mengikuti lampu ruangan | Cocokkan waktu raw A/B, periksa apakah B benar-benar merepresentasikan ambient di area A, ulangi baseline untuk tiap sumber cahaya. |
| Proyeksi gelap dianggap OFF | Bandingkan score video gelap dan hitam; jika distribusi bertumpang tindih, status optik saja tidak dapat memenuhi use-case tanpa sensor tambahan/definisi status lain. |
| Nilai tidak berubah atau saturasi | Periksa gain/integration, rentang sensor, orientasi, I2C, dan `health_flags`; jangan menginterpretasikan sample saturated sebagai lux valid. |
| Sensor tidak ditemukan di I2C | Periksa 3.3 V/GND, SDA/SCL, pull-up, alamat ADDR/mux channel, panjang kabel, dan startup/reset. |
| Backend menunjukkan status lama | Periksa uplink TTS, device identity mapping, sequence, server received-at, error integrasi, dan aturan TTL. Tampilkan stale/unknown, bukan mengasumsikan sensor sehat. |

## 10. Keputusan dan langkah implementasi berikutnya

### Rekomendasi

1. Bangun prototipe dua kanal; bandingkan BH1750 dengan VEML7700 atau TSL2591 jika rentang/saturasi/spektrum menjadi masalah.
2. Uji sensor dan baffle di lokasi sebelum menetapkan BOM.
3. Pilih komponen prototipe dan pinout aktual; sesuaikan prototype firmware/logger yang tersedia tanpa mengaktifkan klasifikasi sebelum kalibrasi.
4. Build firmware untuk board/FQBN yang dipilih, lalu tinjau hasil matriks uji, false-positive/negative, delay, dan ambiguity konten hitam.
5. Setelah acceptance criteria disetujui, tetapkan schema uplink dan backend integration terpisah; jangan gunakan `projector_status` untuk hasil sensor.
6. Tambahkan UI dengan istilah deteksi proyeksi, health sensor, waktu update, dan stale state setelah kontrak backend tersedia.

### Masih membutuhkan konfirmasi/pengukuran

- Model/revisi breakout dan ketersediaan dua alamat BH1750.
- Apakah layar, proyektor, jarak, dan titik pemasangan memenuhi asumsi geometri tetap.
- Lux dan dinamika aktual pada kondisi lingkungan/konten.
- Threshold, `k`, `b`, filter, persistensi, response time, dan TTL.
- Apakah kegagalan berupa layar hitam harus dibedakan dari proyektor mati.
- Modul LoRaWAN, kelas perangkat, regional plan, concentrator gateway, payload budget, integrasi TTS, identitas device-room, dan cara backend ingest.
- Kriteria acceptance, sensor health fault codes, dan tindakan operator terhadap `UNKNOWN`.
