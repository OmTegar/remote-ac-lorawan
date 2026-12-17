#ifndef RUANG_PROJECTOR_SENSOR_CONFIG_H
#define RUANG_PROJECTOR_SENSOR_CONFIG_H

#include <stdint.h>

// Prototype wiring assumption only. Confirm the ADDR straps on the purchased
// BH1750 breakouts before using these addresses.
constexpr uint8_t SCREEN_SENSOR_I2C_ADDRESS = 0x23;
constexpr uint8_t AMBIENT_SENSOR_I2C_ADDRESS = 0x5C;

// ESP32 Arduino board-variant I2C pins are used via Wire.begin().
// These timings are commissioning values, not verified installation limits.
constexpr uint32_t SENSOR_SAMPLE_INTERVAL_MS = 500;
constexpr uint32_t SENSOR_CONVERSION_WAIT_MS = 180;
constexpr uint32_t SENSOR_PAIR_MAX_TRIGGER_SKEW_MS = 50;
constexpr uint32_t SENSOR_MAX_SAMPLE_AGE_MS = 1500;
constexpr uint16_t SENSOR_I2C_TIMEOUT_MS = 50;
constexpr uint32_t SENSOR_HEARTBEAT_INTERVAL_MS = 900000;
constexpr uint32_t SENSOR_RETRY_INITIAL_MS = 1000;
constexpr uint32_t SENSOR_RETRY_MAX_MS = 30000;
constexpr uint8_t SENSOR_FAILURES_BEFORE_UNAVAILABLE = 3;
constexpr uint8_t SENSOR_MEDIAN_WINDOW = 5;
constexpr uint8_t DETECTION_MINIMUM_PERSISTENCE_SAMPLES = 4;
constexpr uint8_t DETECTOR_MINIMUM_HEALTHY_SAMPLES = 5;
constexpr uint32_t DETECTION_ON_PERSISTENCE_MS = 1500;
constexpr uint32_t DETECTION_OFF_PERSISTENCE_MS = 2000;
constexpr bool DIAGNOSTIC_LOGGING_ENABLED = false;
constexpr bool CALIBRATION_MODE_ENABLED = true;
constexpr uint32_t DIAGNOSTIC_LOG_INTERVAL_MS = 10000;
constexpr uint32_t CALIBRATION_LOG_INTERVAL_MS = 1000;

// Fill these only from site calibration records. Zero thresholds are
// intentionally non-operational; detection remains UNKNOWN until calibrated.
constexpr bool DETECTOR_CALIBRATION_VALID = false;
constexpr float DETECTION_THRESHOLD_ON_LUX = 0.0f;
constexpr float DETECTION_THRESHOLD_OFF_LUX = 0.0f;

#endif
