const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');

function markdownFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(fullPath);
    return entry.isFile() && entry.name.endsWith('.md') ? [fullPath] : [];
  });
}

test('IoT and storytelling documentation links resolve', () => {
  const files = [
    path.join(root, 'README.md'),
    ...markdownFiles(path.join(root, 'IOT')),
    ...markdownFiles(path.join(root, 'storytelling')),
    ...markdownFiles(path.join(root, 'scripts'))
  ];
  const broken = [];

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const target = match[1].split(/\s+/)[0];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue;
      if (!fs.existsSync(path.resolve(path.dirname(file), target.split('#')[0]))) {
        broken.push(`${path.relative(root, file)} -> ${target}`);
      }
    }
  }

  assert.deepEqual(broken, []);
});

test('firmware example is fail-safe and does not claim LoRaWAN transport', () => {
  const config = fs.readFileSync(path.join(root, 'IOT/ESP32/firmware/projector_sensor/config.example.h'), 'utf8');
  const sketch = fs.readFileSync(path.join(root, 'IOT/ESP32/firmware/projector_sensor/projector_sensor.ino'), 'utf8');
  const core = fs.readFileSync(path.join(root, 'IOT/ESP32/firmware/common/DetectionCore.h'), 'utf8');

  assert.match(config, /DETECTOR_CALIBRATION_VALID = false/);
  assert.match(config, /DETECTION_THRESHOLD_ON_LUX = 0\.0f/);
  assert.match(config, /CALIBRATION_MODE_ENABLED = true/);
  assert.match(sketch, /"config\.example\.h"/);
  assert.match(sketch, /Wire\.setTimeOut/);
  assert.match(sketch, /kBh1750OneTimeHighResolution/);
  assert.match(sketch, /SENSOR_CONVERSION_WAIT_MS/);
  assert.match(sketch, /SENSOR_PAIR_MAX_TRIGGER_SKEW_MS/);
  assert.match(sketch, /emitDiagnosticRow/);
  assert.match(core, /PROJECTION_DETECTED/);
  assert.match(core, /NO_PROJECTION_DETECTED/);
  assert.match(core, /enum class SensorHealth/);
  assert.match(core, /class SensorRecovery/);
  assert.doesNotMatch(sketch, /LoRaWAN|TTN|The Things Stack/);
});
