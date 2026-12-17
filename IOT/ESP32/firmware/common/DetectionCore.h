#ifndef RUANG_DETECTION_CORE_H
#define RUANG_DETECTION_CORE_H

#include <math.h>
#include <stdint.h>

namespace ruang {

enum class DetectionState : uint8_t {
  UNKNOWN = 0,
  PROJECTION_DETECTED = 1,
  NO_PROJECTION_DETECTED = 2
};

enum class SensorHealth : uint8_t {
  HEALTHY = 0,
  DEGRADED = 1,
  ERROR = 2
};

struct SensorSample {
  float lux;
  uint32_t measurementStartedAtMs;
  uint32_t observedAtMs;
  bool available;
  bool valid;
};

struct DetectorConfig {
  float thresholdOnLux;
  float thresholdOffLux;
  uint32_t onPersistenceMs;
  uint32_t offPersistenceMs;
  uint32_t maxSampleAgeMs;
  uint32_t maxAcquisitionSkewMs;
  uint8_t medianWindow;
  uint8_t minimumPersistenceSamples;
  uint8_t minimumHealthySamples;
  bool calibrationValid;
};

struct MedianResult {
  float value;
  uint8_t count;
  bool valid;
};

class MedianWindow {
 public:
  MedianWindow() : count_(0), next_(0), windowSize_(0) {}

  void reset() {
    count_ = 0;
    next_ = 0;
    windowSize_ = 0;
  }

  MedianResult add(float value, uint8_t windowSize) {
    MedianResult result = {0, count_, false};
    if (windowSize == 0 || windowSize > kCapacity || !isfinite(value)) {
      return result;
    }

    if (windowSize_ != windowSize) {
      reset();
      windowSize_ = windowSize;
    }

    values_[next_] = value;
    next_ = static_cast<uint8_t>((next_ + 1) % windowSize_);
    if (count_ < windowSize_) ++count_;

    float sorted[kCapacity];
    for (uint8_t i = 0; i < count_; ++i) sorted[i] = values_[i];
    for (uint8_t i = 1; i < count_; ++i) {
      const float item = sorted[i];
      int8_t j = static_cast<int8_t>(i) - 1;
      while (j >= 0 && sorted[j] > item) {
        sorted[j + 1] = sorted[j];
        --j;
      }
      sorted[j + 1] = item;
    }

    result.value = count_ % 2 == 1
        ? sorted[count_ / 2]
        : (sorted[count_ / 2 - 1] + sorted[count_ / 2]) / 2.0f;
    result.count = count_;
    result.valid = true;
    return result;
  }

  uint8_t count() const { return count_; }
  bool ready(uint8_t windowSize) const {
    return windowSize > 0 && windowSize <= kCapacity &&
           windowSize_ == windowSize && count_ == windowSize;
  }

  static const uint8_t kCapacity = 5;

 private:
  float values_[kCapacity] = {};
  uint8_t count_;
  uint8_t next_;
  uint8_t windowSize_;
};

class Detector {
 public:
  explicit Detector(const DetectorConfig& config)
      : config_(config),
        state_(DetectionState::UNKNOWN),
        health_(SensorHealth::DEGRADED),
        pendingState_(DetectionState::UNKNOWN),
        pendingSinceMs_(0),
        pendingSamples_(0),
        goodPairSamples_(0),
        hasFreshPair_(false),
        hasAcceptedTimestamps_(false),
        lastObservedAtMs_(0),
        lastScreenStartedAtMs_(0),
        lastAmbientStartedAtMs_(0),
        filteredScreenLux_(0),
        filteredAmbientLux_(0),
        deltaLux_(0) {}

  DetectionState state() const { return state_; }
  SensorHealth health() const { return health_; }
  float filteredScreenLux() const { return filteredScreenLux_; }
  float filteredAmbientLux() const { return filteredAmbientLux_; }
  float deltaLux() const { return deltaLux_; }
  uint8_t goodPairSamples() const { return goodPairSamples_; }
  bool ready() const {
    return validQualityConfig() &&
           screenWindow_.ready(config_.medianWindow) &&
           ambientWindow_.ready(config_.medianWindow);
  }

  DetectionState update(const SensorSample& screen,
                        const SensorSample& ambient,
                        uint32_t nowMs) {
    if (!screen.available && !ambient.available) {
      invalidate(SensorHealth::ERROR);
      return state_;
    }

    if (!screen.available || !ambient.available) {
      invalidate(SensorHealth::DEGRADED);
      return state_;
    }

    if (!validQualityConfig() || !screen.valid || !ambient.valid ||
        !isfinite(screen.lux) || !isfinite(ambient.lux) ||
        screen.lux < 0 || ambient.lux < 0 ||
        !isFresh(screen.observedAtMs, nowMs) ||
        !isFresh(ambient.observedAtMs, nowMs) ||
        !isFresh(screen.measurementStartedAtMs, nowMs) ||
        !isFresh(ambient.measurementStartedAtMs, nowMs) ||
        (hasAcceptedTimestamps_ &&
         (!isNewer(screen.measurementStartedAtMs,
                   lastScreenStartedAtMs_) ||
          !isNewer(ambient.measurementStartedAtMs,
                   lastAmbientStartedAtMs_))) ||
        timestampDistance(screen.measurementStartedAtMs,
                          ambient.measurementStartedAtMs) >
            config_.maxAcquisitionSkewMs) {
      invalidate(SensorHealth::DEGRADED);
      return state_;
    }

    const MedianResult screenResult =
        screenWindow_.add(screen.lux, config_.medianWindow);
    const MedianResult ambientResult =
        ambientWindow_.add(ambient.lux, config_.medianWindow);
    if (!screenResult.valid || !ambientResult.valid) {
      invalidate(SensorHealth::DEGRADED);
      return state_;
    }

    filteredScreenLux_ = screenResult.value;
    filteredAmbientLux_ = ambientResult.value;
    lastObservedAtMs_ = nowMs;
    lastScreenStartedAtMs_ = screen.measurementStartedAtMs;
    lastAmbientStartedAtMs_ = ambient.measurementStartedAtMs;
    hasAcceptedTimestamps_ = true;
    hasFreshPair_ = true;
    if (goodPairSamples_ < UINT8_MAX) ++goodPairSamples_;

    if (!ready() || goodPairSamples_ < config_.minimumHealthySamples) {
      health_ = SensorHealth::DEGRADED;
      state_ = DetectionState::UNKNOWN;
      resetPending();
      return state_;
    }

    health_ = SensorHealth::HEALTHY;
    deltaLux_ = filteredScreenLux_ - filteredAmbientLux_;
    if (!calibrationValid()) {
      state_ = DetectionState::UNKNOWN;
      resetPending();
      return state_;
    }

    updateDetection(nowMs);
    return state_;
  }

  DetectionState refresh(uint32_t nowMs) {
    if (hasFreshPair_ &&
        !isFresh(lastObservedAtMs_, nowMs, config_.maxSampleAgeMs)) {
      invalidate(SensorHealth::DEGRADED);
    }
    return state_;
  }

 private:
  bool validQualityConfig() const {
    return config_.medianWindow > 0 &&
           config_.medianWindow <= MedianWindow::kCapacity &&
           config_.minimumPersistenceSamples >= 2 &&
           config_.minimumHealthySamples >= config_.medianWindow &&
           config_.maxSampleAgeMs > 0 &&
           config_.maxSampleAgeMs < 0x80000000UL &&
           config_.maxAcquisitionSkewMs < 0x80000000UL;
  }

  bool calibrationValid() const {
    return config_.calibrationValid &&
           isfinite(config_.thresholdOnLux) &&
           isfinite(config_.thresholdOffLux) &&
           config_.thresholdOnLux > config_.thresholdOffLux &&
           config_.onPersistenceMs > 0 &&
           config_.offPersistenceMs > 0;
  }

  bool isFresh(uint32_t timestampMs, uint32_t nowMs) const {
    return isFresh(timestampMs, nowMs, config_.maxSampleAgeMs);
  }

  static bool isFresh(uint32_t timestampMs, uint32_t nowMs,
                      uint32_t maximumAgeMs) {
    const uint32_t ageMs = nowMs - timestampMs;
    return ageMs < 0x80000000UL && ageMs <= maximumAgeMs;
  }

  static uint32_t timestampDistance(uint32_t firstMs, uint32_t secondMs) {
    const uint32_t forward = firstMs - secondMs;
    const uint32_t backward = secondMs - firstMs;
    return forward < backward ? forward : backward;
  }

  static bool isNewer(uint32_t candidateMs, uint32_t previousMs) {
    const uint32_t difference = candidateMs - previousMs;
    return difference > 0 && difference < 0x80000000UL;
  }

  void invalidate(SensorHealth health) {
    health_ = health;
    state_ = DetectionState::UNKNOWN;
    resetFilters();
    goodPairSamples_ = 0;
    hasFreshPair_ = false;
    resetPending();
  }

  void resetFilters() {
    screenWindow_.reset();
    ambientWindow_.reset();
    filteredScreenLux_ = 0;
    filteredAmbientLux_ = 0;
    deltaLux_ = 0;
  }

  void resetPending() {
    pendingState_ = DetectionState::UNKNOWN;
    pendingSinceMs_ = 0;
    pendingSamples_ = 0;
  }

  void updateDetection(uint32_t nowMs) {
    DetectionState candidate = DetectionState::UNKNOWN;
    uint32_t persistenceMs = 0;
    if (deltaLux_ >= config_.thresholdOnLux) {
      candidate = DetectionState::PROJECTION_DETECTED;
      persistenceMs = config_.onPersistenceMs;
    } else if (deltaLux_ <= config_.thresholdOffLux) {
      candidate = DetectionState::NO_PROJECTION_DETECTED;
      persistenceMs = config_.offPersistenceMs;
    } else {
      resetPending();
      return;
    }

    if (candidate == state_) {
      resetPending();
      return;
    }

    if (pendingState_ != candidate) {
      pendingState_ = candidate;
      pendingSinceMs_ = nowMs;
      pendingSamples_ = 1;
      return;
    }

    if (pendingSamples_ < UINT8_MAX) ++pendingSamples_;
    if (static_cast<uint32_t>(nowMs - pendingSinceMs_) >= persistenceMs &&
        pendingSamples_ >= config_.minimumPersistenceSamples) {
      state_ = candidate;
      resetPending();
    }
  }

  DetectorConfig config_;
  DetectionState state_;
  SensorHealth health_;
  DetectionState pendingState_;
  uint32_t pendingSinceMs_;
  uint8_t pendingSamples_;
  uint8_t goodPairSamples_;
  bool hasFreshPair_;
  bool hasAcceptedTimestamps_;
  uint32_t lastObservedAtMs_;
  uint32_t lastScreenStartedAtMs_;
  uint32_t lastAmbientStartedAtMs_;
  MedianWindow screenWindow_;
  MedianWindow ambientWindow_;
  float filteredScreenLux_;
  float filteredAmbientLux_;
  float deltaLux_;
};

class SensorRecovery {
 public:
  SensorRecovery(uint8_t failureThreshold, uint32_t initialRetryMs,
                 uint32_t maximumRetryMs)
      : failureThreshold_(failureThreshold),
        initialRetryMs_(initialRetryMs),
        maximumRetryMs_(maximumRetryMs),
        retryDelayMs_(initialRetryMs),
        nextRetryAtMs_(0),
        failures_(0),
        attempts_(0),
        retryScheduled_(false),
        unavailable_(false) {}

  void recordFailure() {
    if (failures_ < UINT8_MAX) ++failures_;
    if (failureThreshold_ == 0 || failures_ >= failureThreshold_) {
      unavailable_ = true;
    }
  }

  void recordAttempt(uint32_t nowMs) {
    if (attempts_ < UINT16_MAX) ++attempts_;
    nextRetryAtMs_ = nowMs + retryDelayMs_;
    retryScheduled_ = true;
    if (retryDelayMs_ < maximumRetryMs_) {
      const uint32_t doubled = retryDelayMs_ > UINT32_MAX / 2
          ? maximumRetryMs_
          : retryDelayMs_ * 2;
      retryDelayMs_ = doubled > maximumRetryMs_ ? maximumRetryMs_ : doubled;
    }
  }

  void recordSuccess() {
    failures_ = 0;
    retryDelayMs_ = initialRetryMs_;
    retryScheduled_ = false;
    unavailable_ = false;
  }

  bool retryDue(uint32_t nowMs) const {
    return !retryScheduled_ ||
           static_cast<int32_t>(nowMs - nextRetryAtMs_) >= 0;
  }

  bool unavailable() const { return unavailable_; }
  uint8_t failures() const { return failures_; }
  uint16_t attempts() const { return attempts_; }
  uint32_t retryDelayMs() const { return retryDelayMs_; }

 private:
  uint8_t failureThreshold_;
  uint32_t initialRetryMs_;
  uint32_t maximumRetryMs_;
  uint32_t retryDelayMs_;
  uint32_t nextRetryAtMs_;
  uint8_t failures_;
  uint16_t attempts_;
  bool retryScheduled_;
  bool unavailable_;
};

class SamplingSchedule {
 public:
  SamplingSchedule()
      : lastStartAtMs_(0),
        conversionWaitStartedAtMs_(0),
        hasStarted_(false),
        waitingForConversion_(false) {}

  bool startDue(uint32_t nowMs, uint32_t intervalMs) const {
    return !hasStarted_ ||
           (!waitingForConversion_ &&
            static_cast<uint32_t>(nowMs - lastStartAtMs_) >= intervalMs);
  }

  void start(uint32_t nowMs) {
    lastStartAtMs_ = nowMs;
    hasStarted_ = true;
  }

  void waitForConversion(uint32_t nowMs) {
    conversionWaitStartedAtMs_ = nowMs;
    waitingForConversion_ = true;
  }

  bool conversionDue(uint32_t nowMs, uint32_t waitMs) const {
    return waitingForConversion_ &&
           static_cast<uint32_t>(nowMs - conversionWaitStartedAtMs_) >=
               waitMs;
  }

  bool waitingForConversion() const { return waitingForConversion_; }
  void finish() { waitingForConversion_ = false; }

 private:
  uint32_t lastStartAtMs_;
  uint32_t conversionWaitStartedAtMs_;
  bool hasStarted_;
  bool waitingForConversion_;
};

inline const char* stateName(DetectionState state) {
  switch (state) {
    case DetectionState::PROJECTION_DETECTED: return "PROJECTION_DETECTED";
    case DetectionState::NO_PROJECTION_DETECTED: return "NO_PROJECTION_DETECTED";
    default: return "UNKNOWN";
  }
}

inline const char* healthName(SensorHealth health) {
  switch (health) {
    case SensorHealth::HEALTHY: return "HEALTHY";
    case SensorHealth::ERROR: return "ERROR";
    default: return "DEGRADED";
  }
}

}  // namespace ruang

#endif
