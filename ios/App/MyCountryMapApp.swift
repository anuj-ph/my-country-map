import SwiftUI

@main
struct MyCountryMapApp: App {
    @State private var store = Launch.store()

    var body: some Scene {
        WindowGroup { RootView().environment(store).tint(.act) }
    }
}

enum AppTab: String, Hashable { case map, places, passport, badges, journey }

struct RootView: View {
    @Environment(Store.self) private var store
    @AppStorage("welcomed") private var welcomed = false
    @State private var tab = Launch.tab
    @State private var showsWelcome = false

    var body: some View {
        TabView(selection: $tab) {
            MapScreen(tab: $tab).tabItem { Label("Map", systemImage: "globe.europe.africa.fill") }.tag(AppTab.map)
            PlacesScreen().tabItem { Label("Places", systemImage: "list.bullet") }.tag(AppTab.places)
            PassportScreen().tabItem { Label("Passport", systemImage: "book.closed.fill") }.tag(AppTab.passport)
            BadgesScreen().tabItem { Label("Badges", systemImage: "medal.fill") }.tag(AppTab.badges)
            JourneyScreen(tab: $tab).tabItem { Label("Journey", systemImage: "chart.line.uptrend.xyaxis") }.tag(AppTab.journey)
        }
        .overlay(alignment: .bottom) { NoticeBar().padding(.bottom, 64) }
        .overlay { if let b = store.newBadge { NewBadge(badge: b) } }
        .animation(.snappy, value: store.notice?.id)
        .animation(.snappy, value: store.newBadge)
        .safeAreaInset(edge: .top) { SavingProblem() }
        .sheet(isPresented: $showsWelcome) { Welcome().interactiveDismissDisabled() }
        .onAppear { if !welcomed, store.travels.isEmpty, store.damaged == nil, !Launch.isDemo { showsWelcome = true } }
        .onChange(of: showsWelcome) { if !showsWelcome { welcomed = true } }
        .modifier(Launch.Screen())
    }
}

private struct SavingProblem: View {
    @Environment(Store.self) private var store
    var body: some View {
        if store.damaged != nil || store.saveFailed {
            VStack(alignment: .leading, spacing: 8) {
                Text(store.damaged != nil ? "Your saved travels could not be opened. Editing is paused so nothing is overwritten. Restore a backup in Settings, or start again."
                     : "Your latest changes are not saved yet. Free up some space on your iPhone, then try again.").font(.subheadline)
                if store.damaged != nil { Button("Start with an empty map") { store.restore(Travels()) } } else { Button("Try again") { store.save() } }
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding()
            .background(Color.want.opacity(0.25)).background(.background)
        }
    }
}

private struct NewBadge: View {
    @Environment(Store.self) private var store
    let badge: Badge
    @State private var shown = false

    var body: some View {
        ZStack {
            Color.black.opacity(0.45).ignoresSafeArea().onTapGesture { store.newBadge = nil }
            VStack(spacing: 12) {
                Medal(badge: badge).frame(width: 150).scaleEffect(shown ? 1 : 0.4).rotationEffect(.degrees(shown ? 0 : -25))
                Text("New badge").font(.subheadline).foregroundStyle(.secondary)
                Text("\(badge.id), \(badge.current.map(badge.lowered) ?? "")").font(.title2.bold()).multilineTextAlignment(.center)
                Text("You have earned it with \(badge.count.formatted()) \(badge.unit).").multilineTextAlignment(.center).foregroundStyle(.secondary)
                Button { store.newBadge = nil } label: { Text("Done").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent).controlSize(.large).padding(.top, 6)
            }
            .padding(24).frame(maxWidth: 320)
            .background(.background, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
            .padding(28)
        }
        .accessibilityAddTraits(.isModal)
        .sensoryFeedback(.success, trigger: shown)
        .onAppear { withAnimation(.bouncy(duration: 0.6)) { shown = true } }
    }
}
