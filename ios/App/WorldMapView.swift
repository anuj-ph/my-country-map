import SwiftUI

/// The map people drag, pinch and tap. Shows a globe or a flat map.
struct WorldMapView: View {
    enum Layer: String, CaseIterable, Identifiable { case countries = "Countries", cities = "Cities", places = "Places"; var id: Self { self } }

    let record: Record
    var isGlobe: Bool
    var layer = Layer.countries
    /// Moves the map up, to clear anything over the bottom
    var rise: CGFloat = 0
    var onTap: (String) -> Void = { _ in }

    @State private var lon = 60.0
    @State private var lat = 18.0
    @State private var zoom = 1.0
    @State private var offset = CGSize.zero
    @State private var dragStart: (lon: Double, lat: Double, offset: CGSize)?
    @State private var zoomStart: (zoom: Double, offset: CGSize)?

    var body: some View {
        GeometryReader { geo in
            Canvas { g, size in isGlobe ? drawGlobe(g, size) : drawFlat(g, size) }
                .background(isGlobe ? Color.deep : Color.sea)
                .contentShape(Rectangle())
                .gesture(drag(geo.size).simultaneously(with: pinch(geo.size)))
                .simultaneousGesture(SpatialTapGesture(count: 2).onEnded { tap in withAnimation(.snappy) { magnify(zoom * 2, about: tap.location, geo.size, from: (zoom, offset)) } })
                .simultaneousGesture(SpatialTapGesture().onEnded { if let id = find($0.location, geo.size) { onTap(id) } })
                .onChange(of: isGlobe) { zoom = 1; offset = .zero }
                .onAppear {
                    if let home = record.atlas.countryByID[record.travels.options.home] { lon = home.lon; lat = max(-35, min(35, home.lat)) }
                }
        }
        .accessibilityElement()
        .accessibilityLabel("World map. \(record.been.count) countries been to. Use the Places tab to change countries.")
        .accessibilityAdjustableAction { zoom = max(1, min(40, $0 == .increment ? zoom * 1.5 : zoom / 1.5)) }
    }

    func resetView() { zoom = 1; offset = .zero }

    // MARK: Moving

    private func drag(_ size: CGSize) -> some Gesture {
        DragGesture(minimumDistance: 4).onChanged { v in
            let s = dragStart ?? (lon, lat, offset)
            dragStart = s
            guard zoomStart == nil else { return }
            if isGlobe {
                let per = 180 / .pi / radius(size)
                lon = s.lon - v.translation.width * per / max(0.3, cos(s.lat * .pi / 180))
                lat = max(-88, min(88, s.lat + v.translation.height * per))
            } else {
                offset = held(CGSize(width: s.offset.width + v.translation.width, height: s.offset.height + v.translation.height), zoom, size)
            }
        }.onEnded { _ in dragStart = nil }
    }

    private func pinch(_ size: CGSize) -> some Gesture {
        MagnifyGesture().onChanged { v in
            let s = zoomStart ?? (zoom, offset)
            zoomStart = s
            magnify(s.zoom * v.magnification, about: v.startLocation, size, from: s)
        }.onEnded { _ in zoomStart = nil; dragStart = nil }
    }

    private func magnify(_ to: Double, about p: CGPoint, _ size: CGSize, from: (zoom: Double, offset: CGSize)) {
        let z = max(1, min(isGlobe ? 12 : 40, to)), k = z / from.zoom
        if !isGlobe {
            let x = p.x - size.width / 2, y = p.y - size.height / 2 + rise
            offset = held(CGSize(width: x - (x - from.offset.width) * k, height: y - (y - from.offset.height) * k), z, size)
        }
        zoom = z
    }

    /// Keeps some of the map on screen
    private func held(_ o: CGSize, _ z: Double, _ size: CGSize) -> CGSize {
        let k = scale(size) / zoom * z, w = max(0, FlatMap.size.width * k / 2 - size.width / 2 + 24), h = max(0, FlatMap.size.height * k / 2 - size.height / 2 + 24)
        return CGSize(width: max(-w, min(w, o.width)), height: max(-h, min(h, o.height)))
    }

    private func radius(_ size: CGSize) -> Double { min(size.width, size.height) * 0.46 * zoom }
    /// Fills a tall screen without cropping the map away
    private func scale(_ size: CGSize) -> Double { max(size.width / FlatMap.size.width, min(size.height * 0.62 / FlatMap.size.height, size.width * 2.4 / FlatMap.size.width)) * zoom }
    private func globe(_ size: CGSize) -> Globe { Globe(lon: lon, lat: lat, radius: radius(size), centre: CGPoint(x: size.width / 2, y: size.height / 2 - rise)) }

    // MARK: Drawing

    private func drawFlat(_ g: GraphicsContext, _ size: CGSize) {
        let k = scale(size), mid = CGPoint(x: size.width / 2 + offset.width, y: size.height / 2 - rise + offset.height)
        var m = g
        m.translateBy(x: mid.x, y: mid.y)
        m.scaleBy(x: k, y: k)
        FlatLayers.shared.draw(m, record: record, line: 0.7 / k)
        for p in pins {
            let at = FlatMap.point(lon: p.lon < FlatMap.centre - 180 ? p.lon + 360 : p.lon, lat: p.lat)
            dot(g, CGPoint(x: mid.x + at.x * k, y: mid.y + at.y * k), p.color)
        }
    }

    private func drawGlobe(_ g: GraphicsContext, _ size: CGSize) {
        let ball = globe(size), r = ball.radius
        let disc = Path(ellipseIn: CGRect(x: ball.centre.x - r, y: ball.centre.y - r, width: 2 * r, height: 2 * r))
        g.fill(disc, with: .color(.sea))
        let land = CGMutablePath(), been = CGMutablePath(), want = CGMutablePath(), borders = CGMutablePath()
        var shown: [String: String] = [:]
        func visible(_ id: String) -> String { if let v = shown[id] { return v }; let v = record.borders.visible(id); shown[id] = v; return v }
        for l in Globe.land {
            switch record.status(visible(l.id)) {
            case .been: ball.add(l.points, to: been)
            case .want: ball.add(l.points, to: want)
            case nil: ball.add(l.points, to: land)
            }
        }
        for e in Globe.edges where visible(e.id) != visible(e.other) { ball.addEdge(e.points, to: borders) }
        let holes = FillStyle(eoFill: true)
        g.fill(Path(land), with: .color(.land), style: holes)
        g.fill(Path(been), with: .color(.been), style: holes)
        g.fill(Path(want), with: .color(.want), style: holes)
        g.stroke(Path(borders), with: .color(.sea), lineWidth: 0.7)
        for p in pins {
            let (at, visible) = ball.point(Globe.unit(p.lon, p.lat))
            if visible { dot(g, at, p.color) }
        }
    }

    private struct Pin { let lon, lat: Double; let color: Color }
    private var pins: [Pin] {
        switch layer {
        case .countries: []
        case .cities: record.travels.cities.compactMap { record.atlas.cityByID[$0] }.map { Pin(lon: $0.lon, lat: $0.lat, color: .white) }
        case .places: record.travels.wish.compactMap { record.atlas.siteByID[$0] }.map { Pin(lon: $0.lon, lat: $0.lat, color: .want) }
            + record.travels.seen.compactMap { record.atlas.siteByID[$0] }.map { Pin(lon: $0.lon, lat: $0.lat, color: .white) }
        }
    }
    private func dot(_ g: GraphicsContext, _ p: CGPoint, _ c: Color) {
        let r = CGRect(x: p.x - 4, y: p.y - 4, width: 8, height: 8)
        g.fill(Path(ellipseIn: r), with: .color(c))
        g.stroke(Path(ellipseIn: r), with: .color(.deep), lineWidth: 1.5)
    }

    // MARK: Finding what was tapped

    private func find(_ p: CGPoint, _ size: CGSize) -> String? {
        var hit: String?
        if isGlobe {
            guard let at = globe(size).position(at: p) else { return nil }
            hit = WorldShapes.shared.shape(lon: at.lon, lat: at.lat)
        } else {
            let k = scale(size)
            hit = FlatLayers.shared.shape(at: CGPoint(x: (p.x - size.width / 2 - offset.width) / k, y: (p.y - size.height / 2 + rise - offset.height) / k))
        }
        if let hit { return record.borders.visible(hit) }
        // Tiny islands are easier to tap near than on
        let ball = globe(size), k = scale(size)
        func distance(_ c: Country) -> Double {
            if isGlobe { let q = ball.point(Globe.unit(c.lon, c.lat)); return q.visible ? hypot(q.at.x - p.x, q.at.y - p.y) : .infinity }
            let q = FlatMap.point(lon: c.lon < FlatMap.centre - 180 ? c.lon + 360 : c.lon, lat: c.lat)
            return hypot(size.width / 2 + offset.width + q.x * k - p.x, size.height / 2 - rise + offset.height + q.y * k - p.y)
        }
        return record.borders.shown.map { ($0.id, distance($0)) }.filter { $0.1 < 22 }.min { $0.1 < $1.1 }?.0
    }
}
