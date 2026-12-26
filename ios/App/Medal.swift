import SwiftUI

struct Medal: View {
    let badge: Badge
    /// Nil shows the level reached
    var level: Badge.Level?
    var isLocked = false

    private var shown: Badge.Level? { level ?? badge.current }
    private var tier: Int { isLocked || (level == nil && badge.current == nil) ? 0 : shown?.tier ?? 0 }

    var body: some View {
        let metal = tier > 0 ? Atlas.shared.rules.metals[tier - 1] : nil
        let rim = metal.map { Color(hex: $0[0]) } ?? Color(.systemGray4), dark = metal.map { Color(hex: $0[1]) } ?? Color(.systemGray5)
        let light = metal.map { Color(hex: $0[2]) } ?? .secondary, face = metal.map { Color(hex: $0[3]) } ?? Color.card
        Canvas { g, size in
            let k = min(size.width / 100, size.height / 106)
            g.scaleBy(x: k, y: k)
            g.fill(Medal.edge, with: .linearGradient(Gradient(colors: [rim.mix(.white, 0.35), rim, rim.mix(.black, 0.18)]), startPoint: CGPoint(x: 20, y: 4), endPoint: CGPoint(x: 80, y: 96)))
            let disc = Path(ellipseIn: CGRect(x: 14, y: 14, width: 72, height: 72))
            g.fill(disc, with: .color(face))
            g.stroke(disc, with: .color(dark), lineWidth: 2)
            if tier == 7 {
                for (x, y, r) in [(27, 34, 1.6), (70, 28, 1.3), (76, 44, 1.7), (23, 54, 1.2), (38, 22, 1.2), (73, 63, 1.2), (58, 19, 1.6), (30, 68, 1.4)] as [(CGFloat, CGFloat, CGFloat)] {
                    g.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r)), with: .color(Color(hex: "#ffd05a")))
                }
            }
            let art = SVGPath.path(badge.art).applying(CGAffineTransform(translationX: 28.4, y: 23).scaledBy(x: 1.8, y: 1.8))
            g.stroke(art, with: .color(tier > 0 ? .white : .secondary), style: StrokeStyle(lineWidth: 3.1, lineCap: .round, lineJoin: .round))
            if let n = (level ?? badge.current ?? badge.next)?.need {
                g.fill(Path(roundedRect: CGRect(x: 27, y: 81, width: 46, height: 23), cornerRadius: 11.5), with: .color(dark))
                g.draw(Text(verbatim: "\(n)").font(.system(size: n > 999 ? 14 : 16, weight: .heavy, design: .rounded)).foregroundStyle(tier > 0 ? light : .primary), at: CGPoint(x: 50, y: 92.5))
            }
        }
        .aspectRatio(100 / 106, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private static let edge: Path = {
        var p = Path()
        p.addLines((0...120).map { i in let a = Double(i) * .pi / 60, r = 44 + 2.2 * cos(a * 20); return CGPoint(x: 50 + r * cos(a), y: 50 + r * sin(a)) })
        p.closeSubpath()
        return p
    }()
}

extension Color {
    func mix(_ other: UIColor, _ by: CGFloat) -> Color {
        var a = (r: CGFloat(0), g: CGFloat(0), b: CGFloat(0), o: CGFloat(0)), c = a
        UIColor(self).getRed(&a.r, green: &a.g, blue: &a.b, alpha: &a.o)
        other.getRed(&c.r, green: &c.g, blue: &c.b, alpha: &c.o)
        return Color(red: a.r + (c.r - a.r) * by, green: a.g + (c.g - a.g) * by, blue: a.b + (c.b - a.b) * by)
    }
}
