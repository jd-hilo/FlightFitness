import Foundation

// App Group shared with the main app. Must match WorkoutLiveCommandStore in the module.
enum WorkoutLiveCommandStore {
  static let suite = "group.com.jdhilo.flightfitness"
  static let key = "flight.workout.live.commands"

  struct Command: Codable {
    var action: String
    var atMs: Double
  }

  static func append(action: String) {
    guard let defaults = UserDefaults(suiteName: suite) else { return }
    var commands = load(from: defaults)
    commands.append(
      Command(action: action, atMs: Date().timeIntervalSince1970 * 1000)
    )
    if commands.count > 20 {
      commands = Array(commands.suffix(20))
    }
    if let data = try? JSONEncoder().encode(commands) {
      defaults.set(data, forKey: key)
    }
  }

  private static func load(from defaults: UserDefaults) -> [Command] {
    guard
      let data = defaults.data(forKey: key),
      let commands = try? JSONDecoder().decode([Command].self, from: data)
    else { return [] }
    return commands
  }
}
