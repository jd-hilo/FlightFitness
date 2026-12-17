import ActivityKit
import AppIntents
import Foundation

@available(iOS 17.0, *)
struct WorkoutLiveActionIntent: AppIntent {
  static var title: LocalizedStringResource = "Workout Live Action"
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Action")
  var action: String

  init() {
    self.action = "pause"
  }

  init(action: String) {
    self.action = action
  }

  func perform() async throws -> some IntentResult {
    let applied = await WorkoutLiveActivityUpdater.apply(action: action)
    if applied {
      WorkoutLiveCommandStore.append(action: action)
    }
    return .result()
  }
}

@MainActor
enum WorkoutLiveActivityUpdater {
  static func apply(action: String) async -> Bool {
    guard #available(iOS 16.2, *) else { return false }
    var applied = false
    for activity in Activity<WorkoutActivityAttributes>.activities {
      var state = activity.content.state
      switch action {
      case "pause":
        guard state.phase == "active" else { continue }
        let start = Date(timeIntervalSince1970: state.elapsedAnchorMs / 1000)
        state.phase = "paused"
        state.pausedElapsedSec = max(0, Int(Date().timeIntervalSince(start)))
      case "resume":
        guard state.phase == "paused" else { continue }
        let elapsed = state.pausedElapsedSec
        state.phase = "active"
        state.elapsedAnchorMs =
          Date().timeIntervalSince1970 * 1000 - Double(elapsed) * 1000
      case "skip-rest":
        guard state.phase == "resting" else { continue }
        state.phase = "active"
        state.restEndsAtMs = 0
        let prefix = "Next: "
        if state.detail.hasPrefix(prefix) {
          state.detail = String(state.detail.dropFirst(prefix.count))
        }
      default:
        continue
      }
      await activity.update(
        ActivityContent(
          state: state,
          staleDate: Date().addingTimeInterval(8 * 60 * 60)
        )
      )
      applied = true
    }
    return applied
  }
}
