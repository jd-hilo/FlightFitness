import ActivityKit
import ExpoModulesCore
import Foundation

public class WorkoutLiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WorkoutLiveActivity")

    AsyncFunction("sync") { (json: String) async -> Bool in
      guard #available(iOS 16.2, *) else { return false }
      return await WorkoutLiveActivityController.sync(json: json)
    }

    AsyncFunction("end") { () async in
      guard #available(iOS 16.2, *) else { return }
      await WorkoutLiveActivityController.endAll()
    }

    Function("drainCommands") { () -> String in
      WorkoutLiveCommandStore.drain()
    }
  }
}

@available(iOS 16.2, *)
@MainActor
enum WorkoutLiveActivityController {
  static func sync(json: String) async -> Bool {
    guard
      ActivityAuthorizationInfo().areActivitiesEnabled,
      let data = json.data(using: .utf8),
      let envelope = try? JSONDecoder().decode(WorkoutLiveSync.self, from: data)
    else { return false }

    let state = envelope.contentState
    let content = ActivityContent(
      state: state,
      staleDate: Date().addingTimeInterval(8 * 60 * 60)
    )

    let existing = Activity<WorkoutActivityAttributes>.activities
    if let match = existing.first(where: { $0.attributes.sessionId == envelope.sessionId }) {
      for extra in existing where extra.id != match.id {
        await extra.end(nil, dismissalPolicy: .immediate)
      }
      await match.update(content)
      return true
    }

    for extra in existing {
      await extra.end(nil, dismissalPolicy: .immediate)
    }

    do {
      _ = try Activity.request(
        attributes: WorkoutActivityAttributes(sessionId: envelope.sessionId),
        content: content,
        pushType: nil
      )
      return true
    } catch {
      print("[WorkoutLiveActivity] start failed: \(error.localizedDescription)")
      return false
    }
  }

  static func endAll() async {
    for activity in Activity<WorkoutActivityAttributes>.activities {
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }
}
