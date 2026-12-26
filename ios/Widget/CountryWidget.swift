import WidgetKit
import SwiftUI

struct CountryEntry: TimelineEntry { let date: Date; let facts: WidgetFacts }

struct CountryTimeline: TimelineProvider {
    func placeholder(in context: Context) -> CountryEntry { CountryEntry(date: .now, facts: WidgetFacts(been: 23)) }
    func getSnapshot(in context: Context, completion: @escaping (CountryEntry) -> Void) { completion(CountryEntry(date: .now, facts: .load())) }
    // The app asks for a refresh whenever something changes
    func getTimeline(in context: Context, completion: @escaping (Timeline<CountryEntry>) -> Void) { completion(Timeline(entries: [CountryEntry(date: .now, facts: .load())], policy: .never)) }
}

private struct WidgetBody: View {
    @Environment(\.widgetFamily) private var family
    let facts: WidgetFacts
    var body: some View {
        Group { if family == .systemMedium { MediumWidget(facts: facts) } else { SmallWidget(facts: facts) } }.containerBackground(Color.card, for: .widget)
    }
}

@main
struct CountryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "CountryWidget", provider: CountryTimeline()) { WidgetBody(facts: $0.facts) }
            .configurationDisplayName("My map")
            .description("Your map, your count and how close you are to your goal.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}
