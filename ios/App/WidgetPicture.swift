import SwiftUI
import WidgetKit

/// Draws the widget's map ahead of time, because widgets have little memory to work with.
enum WidgetPicture {
    @MainActor private static var waiting: Task<Void, Never>?

    @MainActor static func update(_ record: Record) {
        waiting?.cancel()
        waiting = Task { @MainActor in
            try? await Task.sleep(for: .seconds(1))
            guard !Task.isCancelled else { return }
            write(record)
        }
    }

    @MainActor static func write(_ record: Record) {
        for scheme in [ColorScheme.light, .dark] {
            let map = FlatMapPicture(record: record).frame(width: 360, height: 176).environment(\.colorScheme, scheme)
            let r = ImageRenderer(content: map)
            r.scale = 3
            r.isOpaque = false
            try? r.uiImage?.pngData()?.write(to: WidgetFacts.map(dark: scheme == .dark), options: .atomic)
        }
        WidgetFacts(been: record.been.count, of: record.counted.count, goal: record.travels.goal.count, year: record.travels.goal.year, cities: record.travels.cities.count,
                    level: record.badges.first { $0.id == "Countries" }?.current?.name ?? "", totals: record.travels.options.showsTotals).save()
        WidgetCenter.shared.reloadAllTimelines()
    }
}
