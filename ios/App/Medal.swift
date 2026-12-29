import SwiftUI

/// Every badge: a flat medal with a laurel that grows and a star for each level. The same drawing as in the Android app.
struct Medal: View {
    @Environment(\.colorScheme) private var scheme
    let badge: Badge
    /// Nil shows the level reached
    var level: Badge.Level?
    var isLocked = false
    /// Rows have room for the icon alone
    var isSmall = false

    var body: some View {
        let tier = isLocked ? 0 : (level ?? badge.current)?.tier ?? 0, need = (level ?? badge.current ?? badge.next)?.need
        let look = tier > 0 ? MedalLook(Atlas.shared.rules.metals[tier - 1]) : .locked
        let art = SVGPath.path(badge.art), isDark = scheme == .dark
        Canvas { g, size in
            let mark = tier > 0 ? look.ink : .secondary
            if isSmall {
                MedalArt.small(&g, size, look, isDark)
                g.stroke(art.applying(CGAffineTransform(translationX: 26, y: 26).scaledBy(x: 2, y: 2)), with: .color(mark), style: StrokeStyle(lineWidth: 3.6, lineCap: .round, lineJoin: .round))
                return
            }
            MedalArt.full(&g, size, look, tier: tier, stars: tier, leaves: tier > 0 ? [5, 8, 11, 12, 13, 13, 13][tier - 1] : 5, isDark)
            g.fill(MedalArt.disc(58.6), with: .color(look.face))
            g.stroke(art.applying(CGAffineTransform(translationX: 78, y: 78).scaledBy(x: 3.5, y: 3.5)), with: .color(mark), style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round))
            if let need {
                let text = String(need), w = 46 + CGFloat(text.count) * 17
                g.fill(Path(roundedRect: CGRect(x: 120 - w / 2, y: 173, width: w, height: 50), cornerRadius: 25), with: .color(look.ink))
                g.fill(Path(roundedRect: CGRect(x: 123 - w / 2, y: 176, width: w - 6, height: 44), cornerRadius: 22), with: .color(look.plate))
                g.draw(Text(verbatim: text).font(.system(size: 32, weight: .heavy, design: .rounded)).foregroundStyle(tier > 0 ? look.ink : Color.card), at: CGPoint(x: 120, y: 198))
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// A country's badge: its flag, and how well the person knows it. Level 0 is a first visit and 5 is home.
struct CountryMedal: View {
    @Environment(\.colorScheme) private var scheme
    let id: String
    let level: Int
    var isSmall = false

    var body: some View {
        let rules = Atlas.shared.rules, isHome = level == Record.homeLevel, isDark = scheme == .dark
        let look = MedalLook(isHome ? rules.homeMetal : rules.metals[level < 4 ? level : 5])
        let flag = UIImage(named: id).map { Image(uiImage: $0) }
        Canvas { g, size in
            if isSmall {
                MedalArt.small(&g, size, look, isDark, ring: false)
                if let flag { g.draw(flag, in: CGRect(x: 14, y: 14, width: 72, height: 72)) }
                return
            }
            MedalArt.full(&g, size, look, tier: isHome ? 0 : level < 4 ? level + 1 : 6, stars: isHome ? 0 : level + 1, leaves: isHome ? 13 : [5, 8, 11, 13, 14][level], isDark)
            if let flag { g.draw(flag, in: CGRect(x: 61, y: 61, width: 118, height: 118)) }
            if isHome { g.fill(MedalArt.house, with: .color(look.ink)) }
            MedalArt.arc(g, Record.levelName(level).uppercased(), size: isHome ? 15 : 13, spacing: isHome ? 3 : 1.9, look.ink)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }

    static func exists(_ id: String) -> Bool { UIImage(named: id) != nil }
}

/// A country not visited yet. Want to go: a wavy rim made of dashes. Otherwise a plain grey rim.
struct PlanMedal: View {
    @Environment(\.colorScheme) private var scheme
    let id: String
    let isWanted: Bool

    var body: some View {
        let isDark = scheme == .dark, flag = UIImage(named: id).map { Image(uiImage: $0) }, wish = Color(light: 0xb51bb8, dark: 0xf050f0)
        Canvas { g, size in
            if isWanted { MedalArt.dashed(&g, size, wish) } else { MedalArt.plain(&g, size, isDark ? Color(hex: "#4a6b72") : Color(hex: "#a9bcbc")) }
            if let flag { g.draw(flag, in: isWanted ? CGRect(x: 15, y: 15, width: 70, height: 70) : CGRect(x: 14, y: 14, width: 72, height: 72)) }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// rim: the metal. line: its outline on a light page. face: behind the laurel. ink: laurel, stars and words. plate: behind a number
private struct MedalLook {
    let rim, line, face, ink, plate: Color

    init(_ c: [String]) { (rim, line, face, ink, plate) = (Color(hex: c[0]), Color(hex: c[1]), Color(hex: c[2]), Color(hex: c[3]), Color(hex: c[4])) }
    private init(rim: Color, face: Color, ink: Color, plate: Color) { (self.rim, line, self.face, self.ink, self.plate) = (rim, rim, face, ink, plate) }

    static let locked = MedalLook(rim: Color(light: 0xa9bcbc, dark: 0x36575e), face: Color(light: 0xe6efed, dark: 0x1c3b42), ink: Color(light: 0x6d8486, dark: 0x5f858c), plate: Color(light: 0x4b666a, dark: 0xa5bfc1))
}

private enum MedalArt {
    static func at(_ r: CGFloat, _ a: CGFloat, _ c: CGFloat = 120) -> CGPoint { CGPoint(x: c + r * cos(a), y: c + r * sin(a)) }
    static func disc(_ r: CGFloat, _ c: CGFloat = 120) -> Path { Path(ellipseIn: CGRect(x: c - r, y: c - r, width: 2 * r, height: 2 * r)) }

    private static func edge(_ n: Int, _ r: CGFloat, _ d: CGFloat, _ c: CGFloat) -> Path {
        var p = Path()
        p.addLines((0..<(n * 8)).map { i in let a = CGFloat(i) / CGFloat(n * 8) * 2 * .pi; return at(r + d * cos(a * CGFloat(n)), a, c) })
        p.closeSubpath()
        return p
    }
    private static let coin = edge(48, 108, 2.4, 120), rim = edge(28, 47, 1.9, 50)
    private static let star: Path = {
        var p = Path()
        p.addLines((0..<10).map { i in at(i % 2 == 0 ? 6.6 : 3, CGFloat(i) * .pi / 5 - .pi / 2, 0) })
        p.closeSubpath()
        return p
    }()
    private static let leaf = SVGPath.path("M0 0C3.1 -2.5 3.5 -7 0 -10.6C-3.5 -7 -3.1 -2.5 0 0Z")
    static let house = SVGPath.path("M0 -9L10 0H7V8H2.2V2.5H-2.2V8H-7V0H-10Z").applying(CGAffineTransform(translationX: 120, y: 43).scaledBy(x: 1.15, y: 1.15))

    private static let waves = edge(16, 44.8, 2.6, 50)
    static func plain(_ g: inout GraphicsContext, _ size: CGSize, _ rimColor: Color) {
        let k = min(size.width, size.height) / 100
        g.scaleBy(x: k, y: k)
        g.fill(rim, with: .color(rimColor))
        g.fill(disc(39, 50), with: .color(.card))
    }
    static func dashed(_ g: inout GraphicsContext, _ size: CGSize, _ ink: Color) {
        let k = min(size.width, size.height) / 100
        g.scaleBy(x: k, y: k)
        g.fill(waves, with: .color(ink.opacity(0.2)))
        for i in 0..<16 { // one dash on top of each wave
            let middle = CGFloat(i) * 2 * .pi / 16, half = 0.27 * 2 * CGFloat.pi / 16
            var dash = Path()
            dash.addLines((0...8).map { j in let a = middle - half + 2 * half * CGFloat(j) / 8; return at(44.8 + 2.6 * cos(a * 16), a, 50) })
            g.stroke(dash, with: .color(ink), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
        }
    }

    static func small(_ g: inout GraphicsContext, _ size: CGSize, _ look: MedalLook, _ isDark: Bool, ring: Bool = true) {
        let k = min(size.width, size.height) / 100
        g.scaleBy(x: k, y: k)
        g.fill(rim, with: .color(look.rim))
        if !isDark { g.stroke(rim, with: .color(look.line), lineWidth: 1.6) }
        g.fill(disc(39, 50), with: .color(ring ? look.ink : look.face))
        if ring { g.fill(disc(37.5, 50), with: .color(look.face)) }
    }

    static func full(_ g: inout GraphicsContext, _ size: CGSize, _ look: MedalLook, tier: Int, stars: Int, leaves: Int, _ isDark: Bool) {
        let k = min(size.width, size.height) / 240
        g.scaleBy(x: k, y: k)
        g.fill(coin, with: .color(look.rim))
        if !isDark { g.stroke(coin, with: .color(look.line), lineWidth: 2.2) }
        trim(g, tier)
        g.fill(disc(95.5), with: .color(look.ink))
        g.fill(disc(94), with: .color(look.face))
        g.stroke(disc(90.5), with: .color(look.ink.opacity(0.45)), lineWidth: 1)
        laurel(g, leaves, look.ink)
        for i in 0..<stars {
            let a = (CGFloat(i) - CGFloat(stars - 1) / 2) * (stars > 5 ? 0.168 : 0.188), p = at(78, a - .pi / 2)
            g.fill(star.applying(CGAffineTransform(translationX: p.x, y: p.y).rotated(by: a)), with: .color(look.ink))
        }
        g.fill(disc(64.5), with: .color(look.rim))
        g.fill(disc(60.2), with: .color(look.ink))
    }

    /// What the rim carries: dots on platinum, titanium and astronaut, cut facets on diamond
    private static func trim(_ g: GraphicsContext, _ tier: Int) {
        let turn = 2 * CGFloat.pi
        if tier == 6 {
            for i in 0..<24 {
                let a = CGFloat(i) * turn / 24 - .pi / 2
                var bright = Path(), shade = Path()
                bright.addLines([at(96, a - turn / 48), at(107, a), at(96, a + turn / 48)])
                shade.addLines([at(107, a), at(96, a + turn / 48), at(107, a + turn / 24)])
                g.fill(bright, with: .color(.white.opacity(0.72)))
                g.fill(shade, with: .color(Color(hex: "#7fa9cf").opacity(0.3)))
            }
        } else if let dot = [4: "#ffffff", 5: "#c9d3df", 7: "#ffe08a"][tier] {
            for i in 0..<48 {
                let p = at(101.2, CGFloat(i) * turn / 48)
                g.fill(Path(ellipseIn: CGRect(x: p.x - 2, y: p.y - 2, width: 4, height: 4)), with: .color(Color(hex: dot).opacity(0.85)))
            }
        }
    }

    private static func laurel(_ g: GraphicsContext, _ n: Int, _ ink: Color) {
        for side in [CGFloat(1), -1] {
            let start: CGFloat = side > 0 ? 0 : .pi
            var stem = Path()
            stem.addLines((0...20).map { i in at(78.5, start + side * (0.68 - CGFloat(i) / 20 * (CGFloat(n) * 0.118 + 0.02))) })
            g.stroke(stem, with: .color(ink), style: StrokeStyle(lineWidth: 1.3, lineCap: .round))
            for i in 0..<n {
                let t = 0.63 - CGFloat(i) * 0.118, p = at(78.5, start + side * t)
                for lean in [CGFloat(-36), 36] {
                    g.fill(leaf.applying(CGAffineTransform(translationX: p.x, y: p.y).rotated(by: side * t + lean * .pi / 180)), with: .color(ink))
                }
            }
        }
    }

    /// Words along the bottom, letter by letter
    static func arc(_ g: GraphicsContext, _ text: String, size: CGFloat, spacing: CGFloat, _ ink: Color) {
        let letters = text.map { g.resolve(Text(verbatim: String($0)).font(.system(size: size, weight: .heavy, design: .rounded)).foregroundStyle(ink)) }
        let widths = letters.map { $0.measure(in: CGSize(width: 100, height: 100)).width }
        let base: CGFloat = 83.5, r = base - size * 0.352
        var x = -(widths.reduce(0, +) + spacing * CGFloat(max(0, letters.count - 1))) / 2
        for (letter, w) in zip(letters, widths) {
            let a = (x + w / 2) / base
            var c = g
            c.translateBy(x: 120 + r * sin(a), y: 120 + r * cos(a))
            c.rotate(by: .radians(-a))
            c.draw(letter, at: .zero)
            x += w + spacing
        }
    }
}
