import SwiftUI

extension Color {
    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
    init(hex: String) { self.init(uiColor: UIColor(hex: UInt32(hex.count == 4 ? hex.dropFirst().map { "\($0)\($0)" }.joined() : String(hex.dropFirst()), radix: 16) ?? 0)) }

    static let sea = Color(light: 0x0e7c86, dark: 0x0a3f47)
    static let deep = Color(light: 0x0a5f68, dark: 0x062a30)
    static let land = Color(light: 0xe3f0ec, dark: 0x3b6d72)
    static let been = Color(light: 0xff5436, dark: 0xff6a4b)
    static let want = Color(light: 0xffc93c, dark: 0xffd05a)
    static let page = Color(light: 0xeef3f2, dark: 0x08191d)
    static let card = Color(light: 0xffffff, dark: 0x11292f)
    static let act = Color(light: 0x0a5f68, dark: 0x7fd3d8)
    static let onAct = Color(light: 0xffffff, dark: 0x062a30)
    static let nature = Color(light: 0x2f7a4d, dark: 0x7fcf9a)
    static let count = Color(light: 0xc2331a, dark: 0xff8d74)
}

extension UIColor {
    convenience init(hex: UInt32) { self.init(red: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1) }
}

/// A single-colour map of the whole world, small enough for cards, pictures and widgets
struct FlatMapPicture: View {
    let record: Record

    var body: some View {
        Canvas { g, size in
            let k = min(size.width / FlatMap.size.width, size.height / FlatMap.size.height)
            g.translateBy(x: size.width / 2, y: size.height / 2)
            g.scaleBy(x: k, y: k)
            g.clip(to: Path(FlatMap.outline))
            g.fill(Path(FlatMap.outline), with: .color(.sea))
            FlatLayers.shared.draw(g, record: record, line: 0.5 / k)
        }
    }
}

/// Each entry's outline on the flat map, made once
final class FlatLayers {
    static let shared = FlatLayers()
    let shapes: [(id: String, path: CGPath)] = WorldShapes.shared.shapes.map { ($0.id, FlatMap.path($0)) }
    let edges: [(a: String, b: String, path: CGPath)] = WorldShapes.shared.edges.map { ($0.a, $0.b, FlatMap.path($0)) }

    func draw(_ g: GraphicsContext, record: Record, line: CGFloat) {
        var land = Path(), been = Path(), want = Path(), borders = Path()
        for s in shapes {
            switch record.status(record.borders.visible(s.id)) {
            case .been: been.addPath(Path(s.path))
            case .want: want.addPath(Path(s.path))
            case nil: land.addPath(Path(s.path))
            }
        }
        for e in edges where record.borders.visible(e.a) != record.borders.visible(e.b) { borders.addPath(Path(e.path)) }
        g.fill(land, with: .color(.land), style: FillStyle(eoFill: true))
        g.fill(been, with: .color(.been), style: FillStyle(eoFill: true))
        g.fill(want, with: .color(.want), style: FillStyle(eoFill: true))
        g.stroke(borders, with: .color(.sea), lineWidth: line)
    }

    func shape(at p: CGPoint) -> String? { shapes.first { $0.path.contains(p, using: .evenOdd) }?.id }
}
