import ActivityKit
import Foundation

// Keep this type identical to modules/workout-live-activity/ios/WorkoutActivityAttributes.swift.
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
