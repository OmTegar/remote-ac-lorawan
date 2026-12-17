#include <assert.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>

#include "../firmware/common/DetectionCore.h"

using ruang::DetectionState;
using ruang::Detector;
using ruang::DetectorConfig;
using ruang::MedianResult;
using ruang::MedianWindow;
using ruang::SamplingSchedule;
using ruang::SensorHealth;
using ruang::SensorRecovery;
using ruang::SensorSample;

static DetectorConfig defaultConfig(bool calibrated = true) {
  DetectorConfig config = {
      20.0f,
      10.0f,
      500,
      500,
      1000,
      100,
      3,
      3,
      3,
      calibrated,
  };
  return config;
}

static SensorSample makeSample(float lux, uint32_t startedAtMs,
                               uint32_t observedAtMs, bool available = true,
                               bool valid = true) {
  SensorSample sample = {
      lux, startedAtMs, observedAtMs, available, valid
  };
  return sample;
}

static DetectionState updatePair(Detector& detector, float screenLux,
                                 float ambientLux, uint32_t nowMs) {
  return detector.update(makeSample(screenLux, nowMs, nowMs),
                         makeSample(ambientLux, nowMs, nowMs), nowMs);
}

static void warmHealthy(Detector& detector, float screenLux,
                        float ambientLux, uint32_t startMs = 0) {
  for (uint32_t i = 0; i < 3; ++i) {
    updatePair(detector, screenLux, ambientLux, startMs + i * 250);
  }
}

static void testMedianWindowSizeOneAndPartialBuffer() {
  MedianWindow window;
  MedianResult result = window.add(7, 1);
  assert(result.valid && result.value == 7 && result.count == 1);
  assert(window.ready(1));

  window.reset();
  result = window.add(10, 3);
  assert(result.valid && result.value == 10 && result.count == 1);
  assert(!window.ready(3));
  result = window.add(20, 3);
  assert(result.valid && result.value == 15 && result.count == 2);
}

static void testMedianWindowRejectsInvalidSizesAndValues() {
  MedianWindow window;
  assert(window.add(1, 0).valid == false);
  assert(window.add(1, MedianWindow::kCapacity + 1).valid == false);
  assert(window.add(NAN, 3).valid == false);
  assert(window.add(INFINITY, 3).valid == false);
  assert(window.count() == 0);

  assert(window.add(4, 3).valid);
  const MedianResult invalid = window.add(9, 0);
  assert(!invalid.valid && window.count() == 1);
}

static void testMedianWindowMaximumCapacityOutliersAndRepeatedValues() {
  MedianWindow window;
  assert(window.add(10, 5).value == 10);
  assert(window.add(10, 5).value == 10);
  assert(window.add(10, 5).value == 10);
  assert(window.add(10000, 5).value == 10);
  MedianResult result = window.add(10, 5);
  assert(result.valid && result.count == 5 && result.value == 10);
  assert(window.ready(5));

  result = window.add(10000, 5);
  assert(result.valid && result.value == 10);
}

static void testMedianWindowResetsWhenWindowSizeChanges() {
  MedianWindow window;
  window.add(1, 3);
  window.add(2, 3);
  assert(window.count() == 2);
  const MedianResult result = window.add(7, 1);
  assert(result.valid && result.count == 1 && result.value == 7);
  assert(window.ready(1));
}

static void testInitialStateAndProjectionDetectionAfterPersistence() {
  Detector detector(defaultConfig());
  assert(detector.state() == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);

  assert(updatePair(detector, 40, 10, 0) == DetectionState::UNKNOWN);
  assert(updatePair(detector, 40, 10, 250) == DetectionState::UNKNOWN);
  assert(updatePair(detector, 40, 10, 500) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::HEALTHY);
  assert(updatePair(detector, 40, 10, 750) == DetectionState::UNKNOWN);
  assert(updatePair(detector, 40, 10, 1000) ==
         DetectionState::PROJECTION_DETECTED);
}

static void testNoProjectionDetectionUsesOffThresholdAndPersistence() {
  Detector detector(defaultConfig());
  warmHealthy(detector, 10, 10);
  assert(updatePair(detector, 10, 10, 750) == DetectionState::UNKNOWN);
  assert(updatePair(detector, 10, 10, 1000) ==
         DetectionState::NO_PROJECTION_DETECTED);
  assert(detector.health() == SensorHealth::HEALTHY);
}

static void testHysteresisBoundariesAndRetention() {
  Detector detector(defaultConfig());
  warmHealthy(detector, 40, 10);
  updatePair(detector, 40, 10, 750);
  updatePair(detector, 40, 10, 1000);
  assert(detector.state() == DetectionState::PROJECTION_DETECTED);

  updatePair(detector, 25, 10, 1250);
  updatePair(detector, 25, 10, 1500);
  assert(detector.state() == DetectionState::PROJECTION_DETECTED);

  updatePair(detector, 20, 10, 1750);
  updatePair(detector, 20, 10, 2000);
  updatePair(detector, 20, 10, 2250);
  assert(detector.state() == DetectionState::PROJECTION_DETECTED);
  updatePair(detector, 20, 10, 2500);
  assert(detector.state() == DetectionState::NO_PROJECTION_DETECTED);
}

static void testMedianFiltersOutlierAndNoise() {
  DetectorConfig config = defaultConfig();
  config.onPersistenceMs = 2000;
  Detector detector(config);
  warmHealthy(detector, 40, 10);
  updatePair(detector, 10000, 10, 750);
  assert(detector.deltaLux() == 30);
  updatePair(detector, 39, 10, 1000);
  updatePair(detector, 41, 10, 1250);
  assert(detector.health() == SensorHealth::HEALTHY);
  assert(detector.state() == DetectionState::UNKNOWN);
}

static void testInvalidSampleNeverBecomesNoProjection() {
  Detector detector(defaultConfig());
  warmHealthy(detector, 40, 10);
  updatePair(detector, 40, 10, 750);
  updatePair(detector, 40, 10, 1000);
  assert(detector.state() == DetectionState::PROJECTION_DETECTED);

  SensorSample invalidScreen = makeSample(NAN, 1250, 1250, true, false);
  SensorSample validAmbient = makeSample(10, 1250, 1250);
  assert(detector.update(invalidScreen, validAmbient, 1250) ==
         DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);

  SensorSample negativeScreen = makeSample(-1, 1500, 1500);
  SensorSample nextAmbient = makeSample(10, 1500, 1500);
  assert(detector.update(negativeScreen, nextAmbient, 1500) ==
         DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
}

static void testOneSensorAndBothSensorFailures() {
  Detector detector(defaultConfig());
  SensorSample failed = makeSample(0, 0, 0, false, false);
  SensorSample healthy = makeSample(10, 0, 0, true, true);

  assert(detector.update(failed, healthy, 0) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
  assert(detector.update(healthy, failed, 1) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
  assert(detector.update(failed, failed, 2) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::ERROR);
}

static void testStaleSamplesAreRejectedAndHealthyStateExpires() {
  Detector detector(defaultConfig());
  warmHealthy(detector, 40, 10);
  assert(detector.health() == SensorHealth::HEALTHY);

  SensorSample staleScreen = makeSample(40, 0, 0);
  SensorSample staleAmbient = makeSample(10, 0, 0);
  assert(detector.update(staleScreen, staleAmbient, 1501) ==
         DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);

  warmHealthy(detector, 40, 10, 2000);
  assert(detector.health() == SensorHealth::HEALTHY);
  assert(detector.refresh(3501) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
}

static void testSamplingSkewIsRejected() {
  Detector detector(defaultConfig());
  SensorSample screen = makeSample(40, 100, 120);
  SensorSample ambient = makeSample(10, 201, 220);
  assert(detector.update(screen, ambient, 220) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
}

static void testDuplicateMeasurementTimestampIsRejected() {
  Detector detector(defaultConfig());
  warmHealthy(detector, 40, 10);
  const SensorSample duplicateScreen = makeSample(40, 500, 750);
  const SensorSample duplicateAmbient = makeSample(10, 500, 750);
  assert(detector.update(duplicateScreen, duplicateAmbient, 750) ==
         DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
}

static void testRecoveryNeedsWarmupAndStableDetectionEvidence() {
  Detector detector(defaultConfig());
  warmHealthy(detector, 40, 10);
  updatePair(detector, 40, 10, 750);
  updatePair(detector, 40, 10, 1000);
  assert(detector.state() == DetectionState::PROJECTION_DETECTED);

  SensorSample failed = makeSample(0, 1250, 1250, false, false);
  SensorSample valid = makeSample(10, 1250, 1250);
  detector.update(failed, valid, 1250);
  assert(detector.state() == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);

  assert(updatePair(detector, 40, 10, 1500) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
  assert(updatePair(detector, 40, 10, 1750) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::DEGRADED);
  assert(updatePair(detector, 40, 10, 2000) == DetectionState::UNKNOWN);
  assert(detector.health() == SensorHealth::HEALTHY);
  assert(updatePair(detector, 40, 10, 2250) == DetectionState::UNKNOWN);
  assert(updatePair(detector, 40, 10, 2500) ==
         DetectionState::PROJECTION_DETECTED);
}

static void testUncalibratedButHealthySensorsRemainUnknown() {
  Detector detector(defaultConfig(false));
  warmHealthy(detector, 1000, 0);
  assert(detector.health() == SensorHealth::HEALTHY);
  assert(detector.state() == DetectionState::UNKNOWN);
}

static void testInvalidFilterConfigurationNeverClaimsHealthy() {
  DetectorConfig config = defaultConfig();
  config.medianWindow = MedianWindow::kCapacity + 1;
  Detector detector(config);
  for (uint32_t nowMs = 0; nowMs < 2000; nowMs += 250) {
    assert(updatePair(detector, 40, 10, nowMs) == DetectionState::UNKNOWN);
    assert(detector.health() == SensorHealth::DEGRADED);
  }
}

static void testBlackContentCannotProveProjectorPower() {
  Detector detector(defaultConfig());
  warmHealthy(detector, 15, 15);
  updatePair(detector, 15, 15, 750);
  updatePair(detector, 15, 15, 1000);
  assert(detector.health() == SensorHealth::HEALTHY);
  assert(detector.state() == DetectionState::NO_PROJECTION_DETECTED);
}

static void testSensorRecoveryRetryBackoffAndSuccessReset() {
  SensorRecovery recovery(3, 1000, 4000);
  assert(recovery.retryDue(0));
  recovery.recordAttempt(100);
  recovery.recordFailure();
  recovery.recordFailure();
  assert(!recovery.unavailable());
  assert(!recovery.retryDue(1099));
  assert(recovery.retryDue(1100));

  recovery.recordAttempt(1100);
  recovery.recordFailure();
  assert(recovery.unavailable());
  assert(recovery.failures() == 3);
  assert(!recovery.retryDue(3099));
  assert(recovery.retryDue(3100));

  recovery.recordAttempt(3100);
  recovery.recordSuccess();
  assert(!recovery.unavailable());
  assert(recovery.failures() == 0);
  assert(recovery.retryDue(3100));
  assert(recovery.attempts() == 3);
}

static void testRecoveryCounterSaturatesAndRepeatedFailuresStayUnavailable() {
  SensorRecovery recovery(2, 10, 40);
  recovery.recordFailure();
  recovery.recordFailure();
  recovery.recordFailure();
  assert(recovery.unavailable());
  assert(recovery.failures() == 3);
  assert(recovery.retryDelayMs() == 10);
}

static void testSamplingScheduleWaitsForIntervalAndConversion() {
  SamplingSchedule schedule;
  assert(schedule.startDue(0, 500));
  schedule.start(0);
  assert(!schedule.startDue(499, 500));
  assert(schedule.startDue(500, 500));

  schedule.waitForConversion(520);
  assert(schedule.waitingForConversion());
  assert(!schedule.startDue(1000, 500));
  assert(!schedule.conversionDue(699, 180));
  assert(schedule.conversionDue(700, 180));
  schedule.finish();
  assert(!schedule.waitingForConversion());
  assert(schedule.startDue(1000, 500));
}

static void testSamplingScheduleHandlesMillisWraparound() {
  SamplingSchedule schedule;
  const uint32_t start = UINT32_MAX - 100;
  schedule.start(start);
  assert(!schedule.startDue(start + 499, 500));
  assert(schedule.startDue(start + 500, 500));

  schedule.waitForConversion(start + 510);
  assert(!schedule.conversionDue(start + 689, 180));
  assert(schedule.conversionDue(start + 690, 180));
}

static void testPersistenceTimerHandlesMillisWraparound() {
  Detector detector(defaultConfig());
  const uint32_t start = UINT32_MAX - 500;
  updatePair(detector, 40, 10, start);
  updatePair(detector, 40, 10, start + 250);
  updatePair(detector, 40, 10, start + 500);
  updatePair(detector, 40, 10, start + 750);
  assert(updatePair(detector, 40, 10, start + 1000) ==
         DetectionState::PROJECTION_DETECTED);
}

int main() {
  testMedianWindowSizeOneAndPartialBuffer();
  testMedianWindowRejectsInvalidSizesAndValues();
  testMedianWindowMaximumCapacityOutliersAndRepeatedValues();
  testMedianWindowResetsWhenWindowSizeChanges();
  testInitialStateAndProjectionDetectionAfterPersistence();
  testNoProjectionDetectionUsesOffThresholdAndPersistence();
  testHysteresisBoundariesAndRetention();
  testMedianFiltersOutlierAndNoise();
  testInvalidSampleNeverBecomesNoProjection();
  testOneSensorAndBothSensorFailures();
  testStaleSamplesAreRejectedAndHealthyStateExpires();
  testSamplingSkewIsRejected();
  testDuplicateMeasurementTimestampIsRejected();
  testRecoveryNeedsWarmupAndStableDetectionEvidence();
  testUncalibratedButHealthySensorsRemainUnknown();
  testInvalidFilterConfigurationNeverClaimsHealthy();
  testBlackContentCannotProveProjectorPower();
  testSensorRecoveryRetryBackoffAndSuccessReset();
  testRecoveryCounterSaturatesAndRepeatedFailuresStayUnavailable();
  testSamplingScheduleWaitsForIntervalAndConversion();
  testSamplingScheduleHandlesMillisWraparound();
  testPersistenceTimerHandlesMillisWraparound();
  puts("DetectionCore host tests passed.");
  return 0;
}
