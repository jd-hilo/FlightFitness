import ActivityKit
import Foundation

// Keep this type identical to targets/workout-live/WorkoutActivityAttributes.swift.
// ActivityKit matches the Live Activity by the unqualified type name.
struct WorkoutActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var title: String
    var detail: String
    var phase: String
    var completedSets: Int
    var totalSets: Int
    var elapsedAnchorMs: Double
    var pausedElapsedSec: Int
    var restEndsAtMs: Double
  }

  var sessionId: String
}

struct WorkoutLiveSync: Codable {
  var sessionId: String
  var title: String
  var detail: String
  var phase: String
  var completedSets: Int
  var totalSets: Int
  var elapsedAnchorMs: Double
  var pausedElapsedSec: Int
  var restEndsAtMs: Double

  var contentState: WorkoutActivityAttributes.ContentState {
    WorkoutActivityAttributes.ContentState(
      title: title,
      detail: detail,
      phase: phase,
      completedSets: completedSets,
      totalSets: totalSets,
      elapsedAnchorMs: elapsedAnchorMs,
      pausedElapsedSec: pausedElapsedSec,
      restEndsAtMs: restEndsAtMs
    )
  }
}
