# Automation IoT

Belum ada build, flash, provisioning, TTS decoder, atau gateway setup script karena toolchain dan hardware belum dipastikan.

Manual host-test dan Arduino CLI workflow ada di [README firmware](../../IOT/ESP32/firmware/projector_sensor/README.md). Tambahkan automation hanya setelah board/FQBN, versi compiler, payload contract, dan target deployment disepakati; pastikan default-nya tidak mengunggah firmware atau mengubah gateway secara otomatis.
