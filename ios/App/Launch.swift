import SwiftUI

/// Starting points for screenshots. Release builds ignore them.
@MainActor
enum Launch {
    private static let args = ProcessInfo.processInfo.arguments

    private static func value(_ key: String) -> String? {
        #if DEBUG
        guard let i = args.firstIndex(of: "-" + key), i + 1 < args.count else { return nil }
        return args[i + 1]
        #else
        return nil
        #endif
    }

    static var isDemo: Bool { value("demo") != nil }
    static var looksAtPhotos: Bool { value("screen") == "photos" }
    static var tab: AppTab { value("tab").flatMap(AppTab.init) ?? .map }
    static var words: String { value("words") ?? "" }
    static var kind: PlacesScreen.Kind { value("kind").flatMap(PlacesScreen.Kind.init) ?? .countries }

    static func store() -> Store {
        guard let name = value("demo") else { return Store() }
        let data = Bundle.main.url(forResource: name, withExtension: "json").flatMap { try? Data(contentsOf: $0) }
        let store = Store(file: nil, start: data.flatMap { try? Travels.decode($0, atlas: .shared).travels } ?? Travels())
        if let b = value("badge") { store.newBadge = store.badges.first { $0.id == b } }
        WidgetPicture.write(store.record)
        return store
    }

    /// Opens one screen straight away
    struct Screen: ViewModifier {
        @Environment(Store.self) private var store
        @State private var shown = Launch.value("screen") != nil

        func body(content: Content) -> some View {
            #if DEBUG
            content.sheet(isPresented: $shown) { screen }
            #else
            content
            #endif
        }

        @ViewBuilder private var screen: some View {
            let name = Launch.value("screen") ?? "", id = Launch.value("id") ?? ""
            switch name {
            case "settings": SettingsScreen()
            case "share": ShareScreen()
            case "welcome": Welcome()
            case "photos": NavigationStack { PhotoFinder() }
            case "country": NavigationStack { CountryDetail(id: id) }
            case "site": NavigationStack { SiteDetail(site: store.atlas.siteByID[id]!) }
            case "set": NavigationStack { SetScreen(set: store.atlas.setByID[id]!) }
            case "trip": NavigationStack { TripDetail(id: store.travels.trips.first?.id ?? "") }
            case "find": StopFinder { _ in }
            case "guide": NavigationStack { GuideScreen() }
            case "totals": JourneyScreen()
            case "food": NavigationStack { List { TravelSections(country: store.atlas.countryByID[id]!) } }
            case "widget": WidgetGallery()
            case "stamps": StampGallery()
            default: EmptyView()
            }
        }
    }
}

#if DEBUG
/// Shows the widgets at their real sizes
private struct WidgetGallery: View {
    var body: some View {
        VStack(spacing: 24) {
            frame(158, 158) { SmallWidget(facts: .load()) }
            frame(338, 158) { MediumWidget(facts: .load()) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity).background(LinearGradient(colors: [.teal, .indigo], startPoint: .top, endPoint: .bottom))
    }
    private func frame(_ w: CGFloat, _ h: CGFloat, @ViewBuilder _ view: () -> some View) -> some View {
        view().padding(16).frame(width: w, height: h).background(Color.card, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
}

private struct StampGallery: View {
    var body: some View {
        let ids = ["FR", "GP", "IN", "BD", "US", "PH", "CA", "CN", "KE", "KR", "VC", "LR", "LI", "JP", "SM", "CU", "CL", "SG", "TH", "AE"]
        LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 16) { ForEach(ids, id: \.self) { Stamp(country: Atlas.shared.countryByID[$0]!) } }.padding(16)
            .frame(maxWidth: .infinity, maxHeight: .infinity).background(Color(hex: "#f7f1e1"))
    }
}
#endif
