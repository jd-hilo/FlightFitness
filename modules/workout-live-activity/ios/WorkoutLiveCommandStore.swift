import Foundation

// App Group shared with the widget extension. Must match the widget copy and
// ios.entitlements in app.json.
enum WorkoutLiveCommandStore {
  static let suite = "group.com.jdhilo.flightfitness"
  static let key = "flight.workout.live.commands"

  struct Command: Codable {
    var action: String
    var atMs: Double
  }

  static func drain() -> String {
    guard let defaults = UserDefaults(suiteName: suite) else { return "[]" }
    let commands = load(from: defaults)
    defaults.removeObject(forKey: key)
    guard
      let data = try? JSONEncoder().encode(commands),
      let json = String(data: data, encoding: .utf8)
    else { return "[]" }
    return json
  }

  private static func load(from defaults: UserDefaults) -> [Command] {
    guard
      let data = defaults.data(forKey: key),
      let commands = try? JSONDecoder().decode([Command].self, from: data)
    else { return [] }
    return commands
  }
}
