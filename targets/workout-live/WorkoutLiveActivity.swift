import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

enum WorkoutLivePalette {
  static let gold = Color(red: 1, green: 0.843, blue: 0)
}

private let sessionURL = URL(string: "lightfunction://workout-session")!

struct WorkoutTimerText: View {
  let state: WorkoutActivityAttributes.ContentState
  var size: CGFloat = 22

  var body: some View {
    Group {
      if state.phase == "resting", state.restEndsAtMs > 0 {
        let end = Date(timeIntervalSince1970: state.restEndsAtMs / 1000)
        if end > Date() {
          Text(timerInterval: Date()...end, countsDown: true)
        } else {
          Text("0:00")
        }
      } else if state.phase == "paused" {
        Text(Self.format(state.pausedElapsedSec))
      } else {
        let start = Date(timeIntervalSince1970: state.elapsedAnchorMs / 1000)
        Text(timerInterval: start...Date.distantFuture, countsDown: false)
      }
    }
    .font(.system(size: size, weight: .bold, design: .rounded))
    .monospacedDigit()
    .foregroundStyle(WorkoutLivePalette.gold)
    .lineLimit(1)
    .minimumScaleFactor(0.7)
  }

  static func format(_ seconds: Int) -> String {
    let safe = max(0, seconds)
    let hours = safe / 3600
    let minutes = (safe % 3600) / 60
    let remain = safe % 60
    if hours > 0 {
      return String(format: "%d:%02d:%02d", hours, minutes, remain)
    }
    return String(format: "%d:%02d", minutes, remain)
  }
}

struct WorkoutLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
      WorkoutLockScreenView(state: context.state)
        .activityBackgroundTint(.black)
        .activitySystemActionForegroundColor(WorkoutLivePalette.gold)
        .widgetURL(sessionURL)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text(kicker(for: context.state))
            .font(.system(size: 11, weight: .heavy))
            .tracking(1.4)
            .foregroundStyle(WorkoutLivePalette.gold)
        }
        DynamicIslandExpandedRegion(.trailing) {
          WorkoutTimerText(state: context.state, size: 16)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 8) {
            Text(context.state.title)
              .font(.system(size: 15, weight: .semibold))
              .foregroundStyle(.white)
              .lineLimit(1)
            Text(context.state.detail)
              .font(.system(size: 13, weight: .medium))
              .foregroundStyle(Color.white.opacity(0.72))
              .lineLimit(1)
            WorkoutActionControl(state: context.state)
          }
        }
      } compactLeading: {
        Image(systemName: context.state.phase == "resting" ? "timer" : "dumbbell.fill")
          .foregroundStyle(WorkoutLivePalette.gold)
      } compactTrailing: {
        WorkoutTimerText(state: context.state, size: 12)
      } minimal: {
        Image(systemName: context.state.phase == "paused" ? "pause.fill" : "dumbbell.fill")
          .foregroundStyle(WorkoutLivePalette.gold)
      }
      .keylineTint(WorkoutLivePalette.gold)
      .widgetURL(sessionURL)
    }
  }
}

private struct WorkoutLockScreenView: View {
  let state: WorkoutActivityAttributes.ContentState

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline) {
        Text(kicker(for: state))
          .font(.system(size: 11, weight: .heavy))
          .tracking(1.4)
          .foregroundStyle(WorkoutLivePalette.gold)
        Spacer(minLength: 8)
        WorkoutTimerText(state: state, size: 22)
      }
      Text(state.title)
        .font(.system(size: 18, weight: .semibold))
        .foregroundStyle(.white)
        .lineLimit(1)
      Text(state.detail)
        .font(.system(size: 13, weight: .medium))
        .foregroundStyle(Color.white.opacity(0.72))
        .lineLimit(2)
      if state.totalSets > 0 {
        ProgressView(
          value: Double(state.completedSets),
          total: Double(state.totalSets)
        )
        .tint(WorkoutLivePalette.gold)
        Text("\(state.completedSets) of \(state.totalSets) sets")
          .font(.system(size: 11, weight: .medium))
          .foregroundStyle(Color.white.opacity(0.55))
      }
      WorkoutActionControl(state: state)
    }
    .padding(16)
  }
}

private struct WorkoutActionControl: View {
  let state: WorkoutActivityAttributes.ContentState

  var body: some View {
    let meta = actionMeta(for: state)
    if #available(iOS 17.0, *) {
      Button(intent: WorkoutLiveActionIntent(action: meta.action)) {
        actionLabel(meta.title)
      }
      .buttonStyle(.plain)
    } else {
      Link(destination: URL(string: "lightfunction://workout-action?action=\(meta.action)")!) {
        actionLabel(meta.title)
      }
    }
  }
}

private func actionLabel(_ title: String) -> some View {
  Text(title)
    .font(.system(size: 13, weight: .bold))
    .foregroundStyle(.black)
    .padding(.horizontal, 14)
    .padding(.vertical, 7)
    .background(WorkoutLivePalette.gold)
    .clipShape(Capsule())
}

private func kicker(for state: WorkoutActivityAttributes.ContentState) -> String {
  switch state.phase {
  case "resting":
    return "REST"
  case "paused":
    return "PAUSED"
  default:
    return "FLIGHT"
  }
}

private func actionMeta(for state: WorkoutActivityAttributes.ContentState) -> (title: String, action: String) {
  switch state.phase {
  case "resting":
    return ("Skip rest", "skip-rest")
  case "paused":
    return ("Resume", "resume")
  default:
    return ("Pause", "pause")
  }
}
