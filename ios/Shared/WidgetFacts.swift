import Foundation

/// The few numbers the widget shows, passed over from the app
struct WidgetFacts: Codable {
    var been = 0, of = 195, goal = 50, year = 2030, cities = 0
    var level = ""
    /// Missing in files saved by older versions, which always showed the numbers
    var totals: Bool?

    static var folder: URL { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.anujph.countrymap") ?? URL.documentsDirectory }
    static func map(dark: Bool) -> URL { folder.appending(path: dark ? "map-dark.png" : "map-light.png") }
    private static var file: URL { folder.appending(path: "widget.json") }

    func save() { try? JSONEncoder().encode(self).write(to: WidgetFacts.file, options: .atomic) }
    static func load() -> WidgetFacts { (try? JSONDecoder().decode(WidgetFacts.self, from: Data(contentsOf: file))) ?? WidgetFacts() }
}
