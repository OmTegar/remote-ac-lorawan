#include <Arduino.h>
#include <Wire.h>
#include <stdio.h>

#if __has_include("config.h")
#include "config.h"
#else
#include "config.example.h"
#warning "Using uncalibrated example config; detection will remain UNKNOWN."
#endif

#include "../common/DetectionCore.h"

namespace {

constexpr uint8_t kBh1750PowerOn = 0x01;
constexpr uint8_t kBh1750OneTimeHighResolution = 0x20;
constexpr uint16_t kBh1750SaturatedRaw = 0xFFFF;

struct SensorChannel {
  explicit SensorChannel(uint8_t sensorAddress)
      : address(sensorAddress),
        initialized(false),
        recovery(SENSOR_FAILURES_BEFORE_UNAVAILABLE,
                 SENSOR_RETRY_INITIAL_MS, SENSOR_RETRY_MAX_MS),
        sampleStarted(false),
        measurementStartedAtMs(0),
        observedAtMs(0),
        lux(NAN),
        valid(false),
        consecutiveValidSamples(0) {}

  uint8_t address;
  bool initialized;
  ruang::SensorRecovery recovery;
  bool sampleStarted;
  uint32_t measurementStartedAtMs;
  uint32_t observedAtMs;
  float lux;
  bool valid;
  uint8_t consecutiveValidSamples;
};

enum class SamplingState : uint8_t {
  IDLE,
  WAITING_FOR_CONVERSION
};

ruang::Detector detector({
    DETECTION_THRESHOLD_ON_LUX,
    DETECTION_THRESHOLD_OFF_LUX,
    DETECTION_ON_PERSISTENCE_MS,
    DETECTION_OFF_PERSISTENCE_MS,
    SENSOR_MAX_SAMPLE_AGE_MS,
    SENSOR_PAIR_MAX_TRIGGER_SKEW_MS,
    SENSOR_MEDIAN_WINDOW,
    DETECTION_MINIMUM_PERSISTENCE_SAMPLES,
    DETECTOR_MINIMUM_HEALTHY_SAMPLES,
    DETECTOR_CALIBRATION_VALID,
});

SensorChannel screenSensor(SCREEN_SENSOR_I2C_ADDRESS);
SensorChannel ambientSensor(AMBIENT_SENSOR_I2C_ADDRESS);
ruang::SamplingSchedule samplingSchedule;
SamplingState samplingState = SamplingState::IDLE;
uint32_t lastDiagnosticAtMs = 0;
uint32_t lastHeartbeatAtMs = 0;
bool diagnosticHeaderWritten = false;
bool configurationOkay = true;
uint32_t droppedDiagnosticLines = 0;

bool writeBh1750Command(uint8_t address, uint8_t command) {
  Wire.beginTransmission(address);
  Wire.write(command);
  return Wire.endTransmission() == 0;
}

bool initializeBh1750(uint8_t address) {
  return writeBh1750Command(address, kBh1750PowerOn);
}

bool triggerBh1750Measurement(SensorChannel& sensor, uint32_t nowMs) {
  if (!sensor.initialized) return false;
  if (!writeBh1750Command(sensor.address,
                          kBh1750OneTimeHighResolution)) {
    sensor.recovery.recordFailure();
    if (sensor.recovery.unavailable()) sensor.initialized = false;
    return false;
  }

  sensor.sampleStarted = true;
  sensor.measurementStartedAtMs = nowMs;
  return true;
}

bool readBh1750Lux(uint8_t address, float& lux) {
  const uint8_t received =
      Wire.requestFrom(address, static_cast<uint8_t>(2));
  if (received != 2 || Wire.available() < 2) {
    while (Wire.available()) Wire.read();
    return false;
  }

  const uint16_t raw =
      (static_cast<uint16_t>(Wire.read()) << 8) |
      static_cast<uint16_t>(Wire.read());
  if (raw == kBh1750SaturatedRaw) return false;

  lux = static_cast<float>(raw) / 1.2f;
  return isfinite(lux) && lux >= 0;
}

void initializeIfDue(SensorChannel& sensor, uint32_t nowMs) {
  if (sensor.initialized || !sensor.recovery.retryDue(nowMs)) return;

  sensor.recovery.recordAttempt(nowMs);
  sensor.initialized = initializeBh1750(sensor.address);
  if (!sensor.initialized) sensor.recovery.recordFailure();
}

bool emitLine(const char* line, size_t length) {
  if (length == 0) return false;
  if (Serial.availableForWrite() < static_cast<int>(length)) {
    ++droppedDiagnosticLines;
    return false;
  }
  Serial.write(reinterpret_cast<const uint8_t*>(line), length);
  return true;
}

uint32_t timestampDistance(uint32_t firstMs, uint32_t secondMs) {
  const uint32_t forward = firstMs - secondMs;
  const uint32_t backward = secondMs - firstMs;
  return forward < backward ? forward : backward;
}

ruang::SensorHealth channelHealth(const SensorChannel& sensor);
bool emitDiagnosticHeader();

void emitDiagnosticRow(uint32_t nowMs, uint32_t triggerSkewMs) {
  if (!emitDiagnosticHeader()) return;

  char line[320];
  const bool pairValid =
      screenSensor.valid && ambientSensor.valid &&
      triggerSkewMs <= SENSOR_PAIR_MAX_TRIGGER_SKEW_MS;
  const float rawDeltaLux = pairValid
      ? screenSensor.lux - ambientSensor.lux
      : NAN;
  const float filteredDeltaLux = detector.ready()
      ? detector.deltaLux()
      : NAN;
  const int length = snprintf(
      line, sizeof(line),
      "%lu,%.2f,%.2f,%.2f,%.2f,%u,%u,%u,%u,%s,%s,%s,%lu,%lu,%lu,"
      "%u,%u,%u,%u,%u,%lu,%u\n",
      static_cast<unsigned long>(nowMs),
      screenSensor.lux,
      ambientSensor.lux,
      rawDeltaLux,
      filteredDeltaLux,
      static_cast<unsigned int>(screenSensor.valid ? 1 : 0),
      static_cast<unsigned int>(ambientSensor.valid ? 1 : 0),
      static_cast<unsigned int>(
          screenSensor.initialized && !screenSensor.recovery.unavailable()
              ? 1
              : 0),
      static_cast<unsigned int>(
          ambientSensor.initialized && !ambientSensor.recovery.unavailable()
              ? 1
              : 0),
      ruang::healthName(channelHealth(screenSensor)),
      ruang::healthName(channelHealth(ambientSensor)),
      ruang::stateName(detector.state()),
      static_cast<unsigned long>(triggerSkewMs),
      static_cast<unsigned long>(screenSensor.observedAtMs),
      static_cast<unsigned long>(ambientSensor.observedAtMs),
      static_cast<unsigned int>(
          detector.health() == ruang::SensorHealth::HEALTHY ? 1 : 0),
      static_cast<unsigned int>(screenSensor.recovery.failures()),
      static_cast<unsigned int>(ambientSensor.recovery.failures()),
      static_cast<unsigned int>(screenSensor.recovery.attempts()),
      static_cast<unsigned int>(ambientSensor.recovery.attempts()),
      static_cast<unsigned long>(droppedDiagnosticLines),
      static_cast<unsigned int>(DETECTOR_CALIBRATION_VALID ? 1 : 0));

  if (length <= 0 || static_cast<size_t>(length) >= sizeof(line)) {
    ++droppedDiagnosticLines;
    return;
  }
  emitLine(line, static_cast<size_t>(length));
}

ruang::SensorHealth channelHealth(const SensorChannel& sensor) {
  if (!sensor.initialized || sensor.recovery.unavailable()) {
    return ruang::SensorHealth::ERROR;
  }
  if (!sensor.valid ||
      sensor.consecutiveValidSamples < DETECTOR_MINIMUM_HEALTHY_SAMPLES) {
    return ruang::SensorHealth::DEGRADED;
  }
  return ruang::SensorHealth::HEALTHY;
}

bool emitDiagnosticHeader() {
  if (diagnosticHeaderWritten) return true;
  static const char header[] =
      "time_ms,screen_lux,ambient_lux,raw_delta_lux,filtered_delta_lux,"
      "screen_valid,ambient_valid,screen_available,ambient_available,"
      "screen_health,ambient_health,detection,"
      "trigger_skew_ms,screen_observed_ms,ambient_observed_ms,overall_healthy,"
      "screen_failures,ambient_failures,screen_recovery_attempts,"
      "ambient_recovery_attempts,dropped_lines,calibration_valid\n";
  diagnosticHeaderWritten = emitLine(header, sizeof(header) - 1);
  return diagnosticHeaderWritten;
}

void finishReading(SensorChannel& sensor, uint32_t nowMs) {
  sensor.valid = false;
  sensor.lux = NAN;
  sensor.observedAtMs = nowMs;

  if (!sensor.sampleStarted) {
    sensor.consecutiveValidSamples = 0;
    return;
  }

  sensor.valid = readBh1750Lux(sensor.address, sensor.lux);
  sensor.observedAtMs = millis();
  if (sensor.valid) {
    sensor.recovery.recordSuccess();
    if (sensor.consecutiveValidSamples < UINT8_MAX) {
      ++sensor.consecutiveValidSamples;
    }
    return;
  }

  sensor.consecutiveValidSamples = 0;
  sensor.recovery.recordFailure();
  if (sensor.recovery.unavailable()) sensor.initialized = false;
}

ruang::SensorSample makeSample(const SensorChannel& sensor,
                               bool pairWithinSkew) {
  ruang::SensorSample sample = {
      sensor.lux,
      sensor.measurementStartedAtMs,
      sensor.observedAtMs,
      sensor.initialized && !sensor.recovery.unavailable(),
      sensor.valid && pairWithinSkew,
  };
  return sample;
}

void completeSample(uint32_t nowMs) {
  finishReading(screenSensor, nowMs);
  finishReading(ambientSensor, nowMs);

  uint32_t triggerSkewMs = UINT32_MAX;
  bool bothTriggered = screenSensor.sampleStarted &&
                       ambientSensor.sampleStarted;
  if (bothTriggered) {
    triggerSkewMs = timestampDistance(
        screenSensor.measurementStartedAtMs,
        ambientSensor.measurementStartedAtMs);
  }
  const bool pairWithinSkew =
      bothTriggered && triggerSkewMs <= SENSOR_PAIR_MAX_TRIGGER_SKEW_MS;

  const ruang::DetectionState previousState = detector.state();
  const ruang::SensorHealth previousHealth = detector.health();
  detector.update(makeSample(screenSensor, pairWithinSkew),
                  makeSample(ambientSensor, pairWithinSkew), millis());

  const uint32_t completedAtMs = millis();
  const uint32_t loggingIntervalMs = CALIBRATION_MODE_ENABLED
      ? CALIBRATION_LOG_INTERVAL_MS
      : DIAGNOSTIC_LOG_INTERVAL_MS;
  const bool diagnosticIntervalElapsed =
      static_cast<uint32_t>(completedAtMs - lastDiagnosticAtMs) >=
      loggingIntervalMs;
  const bool shouldLog =
      ((CALIBRATION_MODE_ENABLED || DIAGNOSTIC_LOGGING_ENABLED) &&
       diagnosticIntervalElapsed) ||
      detector.state() != previousState ||
      detector.health() != previousHealth ||
      static_cast<uint32_t>(completedAtMs - lastHeartbeatAtMs) >=
          SENSOR_HEARTBEAT_INTERVAL_MS;

  if (shouldLog) {
    emitDiagnosticRow(completedAtMs, triggerSkewMs);
    lastDiagnosticAtMs = completedAtMs;
    lastHeartbeatAtMs = completedAtMs;
  }

  screenSensor.sampleStarted = false;
  ambientSensor.sampleStarted = false;
  samplingState = SamplingState::IDLE;
  samplingSchedule.finish();
}

void beginSample(uint32_t nowMs) {
  samplingSchedule.start(nowMs);
  initializeIfDue(screenSensor, nowMs);
  initializeIfDue(ambientSensor, nowMs);

  screenSensor.sampleStarted = false;
  ambientSensor.sampleStarted = false;
  const bool screenStarted = triggerBh1750Measurement(screenSensor, millis());
  const bool ambientStarted = triggerBh1750Measurement(ambientSensor, millis());

  if (screenStarted || ambientStarted) {
    samplingSchedule.waitForConversion(millis());
    samplingState = SamplingState::WAITING_FOR_CONVERSION;
    return;
  }
  completeSample(nowMs);
}

bool timingConfigurationValid() {
  return SENSOR_SAMPLE_INTERVAL_MS >= SENSOR_CONVERSION_WAIT_MS &&
         SENSOR_CONVERSION_WAIT_MS > 0 &&
         SENSOR_MAX_SAMPLE_AGE_MS > SENSOR_CONVERSION_WAIT_MS &&
         SENSOR_I2C_TIMEOUT_MS > 0 &&
         SENSOR_RETRY_INITIAL_MS > 0 &&
         SENSOR_RETRY_MAX_MS >= SENSOR_RETRY_INITIAL_MS &&
         SENSOR_FAILURES_BEFORE_UNAVAILABLE > 0 &&
         DIAGNOSTIC_LOG_INTERVAL_MS > 0 &&
         CALIBRATION_LOG_INTERVAL_MS > 0;
}

}  // namespace

void setup() {
  Serial.begin(115200);
  Wire.begin();
  Wire.setTimeOut(SENSOR_I2C_TIMEOUT_MS);

  if (SCREEN_SENSOR_I2C_ADDRESS == AMBIENT_SENSOR_I2C_ADDRESS ||
      !timingConfigurationValid()) {
    configurationOkay = false;
    screenSensor.initialized = false;
    ambientSensor.initialized = false;
    ruang::SensorSample unavailable = {NAN, 0, millis(), false, false};
    detector.update(unavailable, unavailable, millis());
    emitDiagnosticRow(millis(), UINT32_MAX);
    return;
  }

  const uint32_t nowMs = millis();
  lastDiagnosticAtMs = nowMs;
  lastHeartbeatAtMs = nowMs;
}

void loop() {
  const uint32_t nowMs = millis();
  if (!configurationOkay) {
    detector.refresh(nowMs);
    delay(1);
    return;
  }

  detector.refresh(nowMs);

  if (samplingState == SamplingState::WAITING_FOR_CONVERSION &&
      samplingSchedule.conversionDue(nowMs, SENSOR_CONVERSION_WAIT_MS)) {
    completeSample(nowMs);
  }

  if (samplingState == SamplingState::IDLE &&
      samplingSchedule.startDue(nowMs, SENSOR_SAMPLE_INTERVAL_MS)) {
    beginSample(nowMs);
  }

  delay(1);
}
