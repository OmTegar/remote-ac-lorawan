# Rencana Validasi Sensor

Dokumen ini adalah prosedur uji, bukan laporan hasil. Hardware belum diuji.

| Skenario | Hasil yang diharapkan | Amati | Risiko | Kriteria lulus |
|---|---|---|---|---|
| Tanpa proyeksi, ruang terang | `NO_PROJECTION_DETECTED` setelah persistensi jika calibration valid | Lux A/B, delta, false transitions | Lampu/siang tidak seimbang | Tidak ada false ON pada variasi kondisi tercatat |
| Tanpa proyeksi, gelap | NO projection bila sensor sehat | Noise floor, sensor validity | Floor dianggap invalid | Stabil tanpa error palsu |
| Layar putih | `PROJECTION_DETECTED` | Rentang, saturasi, delta | A saturasi/B terpengaruh pantulan | Melewati ON threshold dan tidak saturated |
| Video normal | Projection detected | Score sepanjang sequence | Konten gelap singkat menurunkan score | Tidak ada false OFF melebihi acceptance |
| Konten sangat gelap | State dipertahankan atau uncertainty sesuai aturan yang tervalidasi | Min/quantile score, duration | False negative | Batas use-case disepakati; ambiguitas didokumentasikan |
| Layar hitam, projector mungkin ON | Tidak klaim power; boleh no projection/unknown | Nilai optik dan sumber power independen bila ada | Tidak dapat dibedakan dari projector mati | Tidak ada label POWER_OFF |
| Brightness konten berubah | Hysteresis menahan transien | Timeline dan response time | Flicker/delay | Transisi sesuai durasi acceptance |
| Ambient berubah cepat | Tetap stabil atau sementara UNKNOWN | Lux A/B, score, health | Sensor B tidak representatif | Tidak ada false ON dan pulih terukur |
| Sensor A tertutup | Tidak ada jaminan dapat dideteksi software; hasil cahaya rendah dapat tetap dinilai sehat dan `NO_PROJECTION_DETECTED` | A flat/noise, B response, sampel saat exposure layar terang | Tertukar dengan black frame; health tidak membuktikan jalur optik terbuka | Dokumentasikan ambiguitas; jangan klaim sensor blockage atau projector power tanpa sinyal independen |
| Sensor B terputus/tertutup | Health `DEGRADED` (atau `ERROR` jika kedua channel unavailable), detection `UNKNOWN` | I2C, freshness, per-channel validity/health, recovery | Residual bias; sensor tertutup bisa tetap menjawab | Invalid pair tidak diklasifikasi; recovery tidak mengklaim no-projection |
| I2C error/NaN/saturasi | Detection `UNKNOWN`; health `DEGRADED`/`ERROR` sesuai availability | Failure count, retries, backoff, recovery | Last good data disangka valid | Pembacaan invalid tidak dipakai; recovery mencapai HEALTHY hanya setelah filter warm-up |
| Gateway/uplink hilang | Backend stale/unknown (setelah integrasi kelak) | Receive timestamp, sequence, RF | Last value terlihat live | TTL UI teruji setelah backend ada |

Untuk tiap skenario: lakukan beberapa pengulangan, catat setup dan raw data, ukur false positive/negative, delay state, recovery, dan sensor error. Acceptance threshold dan target response harus diputuskan sebelum pengujian; jangan mengisi hasil sebelum tes fisik.
