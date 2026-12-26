import SwiftUI

/// A souvenir passport stamp, drawn from the same descriptions as the Android app's.
struct Stamp: View {
    let country: Country

    static let kit: (looks: [String: String], inks: [String: String], words: [String: String], icons: [String: String]) = {
        let url = Bundle.main.url(forResource: "stamps", withExtension: "json")!
        let d = try! JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! [String: [String: String]]
        return (d["looks"]!, d["inks"]!, d["words"]!, d["icons"]!)
    }()

    private var tilt: Double {
        var h = 0
        for u in country.id.utf16 { h = h &* 31 &+ Int(u) }
        return Double(h % 13 - 6)
    }

    var body: some View {
        Canvas { g, size in
            let k = min(size.width / 208, size.height / 148)
            g.translateBy(x: (size.width - 200 * k) / 2, y: (size.height - 140 * k) / 2)
            g.scaleBy(x: k, y: k)
            Press(g: g, country: country).draw()
        }
        .aspectRatio(208 / 148, contentMode: .fit)
        .rotationEffect(.degrees(tilt))
        .accessibilityElement()
        .accessibilityLabel("\(country.name) stamp")
    }

    private struct Press {
        let g: GraphicsContext
        let country: Country
        let look, word, icon, name, own, cap: String
        let ink, accent: Color

        init(g: GraphicsContext, country c: Country) {
            self.g = g
            country = c
            let kit = Stamp.kit, spec = (kit.looks[c.id] ?? "rect k r en").split(separator: " ").map(String.init)
            look = spec[0]
            ink = Color(hex: kit.inks[spec[1]] ?? "#23262b")
            accent = Color(hex: kit.inks[spec.count > 2 ? spec[2] : spec[1]] ?? "#c8332f")
            word = kit.words[spec.count > 3 ? spec[3] : "en"] ?? ""
            icon = spec.count > 4 ? kit.icons[spec[4]] ?? "" : ""
            name = c.name.uppercased()
            own = c.localName.uppercased() == c.name.uppercased() ? "" : c.localName.uppercased()
            cap = c.capital.uppercased()
        }

        private var under: String { cap.isEmpty ? own : cap }

        // MARK: Lines

        func line(_ p: Path, _ w: CGFloat, dash: [CGFloat] = []) { g.stroke(p, with: .color(ink), style: StrokeStyle(lineWidth: w, dash: dash)) }
        func box(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ r: CGFloat = 0, _ s: CGFloat = 2) { line(Path(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerRadius: r), s) }
        func oval(_ rx: CGFloat, _ ry: CGFloat, _ s: CGFloat = 2, dash: [CGFloat] = []) { line(Path(ellipseIn: CGRect(x: 100 - rx, y: 70 - ry, width: 2 * rx, height: 2 * ry)), s, dash: dash) }
        func poly(_ n: [CGFloat], _ s: CGFloat = 2) {
            var p = Path()
            p.addLines(stride(from: 0, to: n.count, by: 2).map { CGPoint(x: n[$0], y: n[$0 + 1]) })
            p.closeSubpath()
            line(p, s)
        }
        func svg(_ d: String, _ s: CGFloat) { line(SVGPath.path(d), s) }
        func solid(_ d: String, _ c: Color? = nil) { g.fill(SVGPath.path(d), with: .color(c ?? ink)) }
        func pic(_ d: String, _ x: CGFloat, _ y: CGFloat, _ k: CGFloat, outline: CGFloat? = nil) {
            guard !d.isEmpty else { return }
            let p = SVGPath.path(d).applying(CGAffineTransform(translationX: x, y: y).scaledBy(x: k, y: k))
            let thin = d == Stamp.kit.icons["palm"] || d == Stamp.kit.icons["fern"]
            if let outline { line(p, outline) } else if thin { line(p, 2.2 * k) } else { g.fill(p, with: .color(ink)) }
        }
        func star(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat) {
            var p = Path()
            p.addLines((0..<10).map { i in let a = Double.pi * (Double(i) / 5 - 0.5), q = i % 2 == 1 ? r * 0.42 : r; return CGPoint(x: x + q * cos(a), y: y + q * sin(a)) })
            p.closeSubpath()
            g.fill(p, with: .color(ink))
        }

        // MARK: Words

        private func font(_ size: CGFloat) -> Font { .system(size: size, weight: .heavy, design: .rounded) }
        private func fit(_ s: String, _ size: CGFloat, _ room: CGFloat) -> CGFloat {
            let wide = s.unicodeScalars.contains { $0.value > 0x24f && !(0x370...0x5ff).contains($0.value) }
            return min(size, room / (CGFloat(s.count) * (wide ? 0.95 : 0.66)))
        }
        func text(_ s: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ room: CGFloat, accented: Bool = false, turn: Double = 0) {
            guard !s.isEmpty else { return }
            let z = fit(s, size, room)
            var c = g
            c.translateBy(x: x, y: y - z * 0.35)
            c.rotate(by: .degrees(turn))
            c.draw(Text(verbatim: s).font(font(z)).foregroundStyle(accented ? accent : ink), at: .zero)
        }
        /// Splits a long name over two lines
        func two(_ s: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ room: CGFloat, accented: Bool = false) {
            let words = s.split(separator: " ").map(String.init)
            guard CGFloat(s.count) * size * 0.6 > room * 1.25, words.count > 1 else { return text(s, x, y, size, room, accented: accented) }
            func first(_ i: Int) -> String { words.prefix(i).joined(separator: " ") }
            let cut = (1..<words.count).min { abs(first($0).count * 2 - s.count) < abs(first($1).count * 2 - s.count) }!
            text(first(cut), x, y - size * 0.5, size * 0.85, room, accented: accented)
            text(words.dropFirst(cut).joined(separator: " "), x, y + size * 0.5, size * 0.85, room, accented: accented)
        }
        /// Words that follow an oval, along its top or its bottom
        func arc(_ s: String, _ rx: CGFloat, _ ry: CGFloat, top: Bool, _ size: CGFloat, _ room: CGFloat) {
            curve(s, size: min(size, room / (CGFloat(s.count) * 0.7)), points: (0...180).map { i in
                let a = Double(i) * .pi / 180
                return CGPoint(x: 100 - rx * cos(a), y: 70 + (top ? -1 : 1) * ry * sin(a))
            })
        }
        func curve(_ s: String, size: CGFloat, points: [CGPoint]) {
            guard !s.isEmpty else { return }
            var along: [CGFloat] = [0]
            for i in 1..<points.count { along.append(along[i - 1] + hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)) }
            // Joined scripts cannot be split into letters
            let joined = s.unicodeScalars.contains { (0x590...0x8ff).contains($0.value) || (0x900...0x109f).contains($0.value) }
            let glyphs = (joined ? [s] : s.map { String($0) }).map { g.resolve(Text(verbatim: $0).font(font(size)).foregroundStyle(ink)) }
            let widths = glyphs.map { $0.measure(in: CGSize(width: 400, height: 100)).width + 0.4 }
            var at = along.last! / 2 - widths.reduce(0, +) / 2
            for (glyph, w) in zip(glyphs, widths) {
                let want = at + w / 2, i = max(1, along.firstIndex { $0 >= want } ?? along.count - 1)
                let a = points[i - 1], b = points[i], turn = atan2(b.y - a.y, b.x - a.x)
                var c = g
                c.translateBy(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
                c.rotate(by: .radians(turn))
                c.draw(glyph, at: CGPoint(x: 0, y: -size * 0.35))
                at += w
            }
        }

        // MARK: Layouts

        func arrow(_ x: CGFloat, _ y: CGFloat) { svg("M\(x + 7) \(y)h13v18h-13M\(x) \(y + 9)h12m-5 -5l5 5-5 5", 2) }

        func draw() {
            let plane = Stamp.kit.icons["plane"]!, second = own.isEmpty ? cap : own
            switch look {
            case "schengen":
                let tags = ["AT": "A", "BE": "B", "FI": "FIN", "FR": "F", "DE": "D", "HU": "H", "IT": "I", "LU": "L", "MT": "M", "NO": "N", "PT": "P", "ES": "E", "SE": "S", "XK": "RKS"]
                box(8, 10, 184, 120, ["FR", "IS", "LT"].contains(country.id) ? 12 : 2, 3)
                for i in 0..<12 {
                    let a = Double(i) * .pi / 6
                    g.fill(Path(ellipseIn: CGRect(x: 33 + 13 * cos(a) - 1.3, y: 30 + 13 * sin(a) - 1.3, width: 2.6, height: 2.6)), with: .color(ink))
                }
                box(126, 18, 56, 24, 0, 1.6)
                pic(icon.isEmpty ? plane : icon, 154, 30, 1, outline: 1.6)
                arrow(20, 98)
                text(tags[country.id] ?? country.id, 33, 34, 11, 18)
                two(name, 100, 77, 20, 158, accented: true)
                text(under, 118, 112, 12, 110)
            case "overseas":
                poly([30, 10, 170, 10, 194, 70, 170, 130, 30, 130, 6, 70], 2.6)
                box(116, 18, 46, 22, 0, 1.6)
                pic(plane, 141, 29, 0.85, outline: 1.6)
                arrow(42, 100)
                text("F", 46, 34, 14, 20)
                two(name, 100, 77, 19, 142, accented: true)
                text(cap, 120, 114, 11, 90)
            case "frame":
                box(6, 8, 188, 124, 0, 3); box(38, 34, 124, 72, 0, 2.6)
                for (x, y) in [(22, 44), (22, 96), (178, 44), (178, 96)] as [(CGFloat, CGFloat)] { star(x, y, 7) }
                pic(icon, 24, 118, 0.7)
                text(name, 100, 28, 17, 168)
                two(cap.isEmpty ? name : cap, 100, 77, 19, 102, accented: true)
                text(word, 100, 125, 15, 130)
                text(country.id, 22, 75, 12, 20); text(country.id, 178, 75, 12, 20)
            case "ticks":
                var d = ""
                for x in stride(from: 10, through: 186, by: 11) { d += "M\(x) 9h6v6h-6zM\(x) 125h6v6h-6z" }
                for y in stride(from: 21, to: 122, by: 11) { d += "M10 \(y)h6v6h-6zM184 \(y)h6v6h-6z" }
                solid(d); box(22, 21, 156, 98, 6, 2.4)
                two(name, 100, 46, 18, 140); text(word, 100, 82, 24, 130, accented: true); text(under, 100, 109, 12, 140)
            case "lines":
                box(12, 16, 176, 108, 0, 2.4); svg("M12 50H188M12 92H188M12 108H188", 1.5)
                two(name, 100, 39, 18, 160); text(word, 100, 80, 24, 150, accented: true); text(under, 100, 104, 10.5, 150)
            case "oct":
                poly([34, 10, 166, 10, 192, 34, 192, 106, 166, 130, 34, 130, 8, 106, 8, 34], 3)
                poly([38, 17, 162, 17, 184, 38, 184, 102, 162, 123, 38, 123, 16, 102, 16, 38], 1.2)
                box(34, 50, 132, 40)
                two(name, 100, 39, 17, 130); text(word, 100, 79, 24, 118, accented: true); text(under, 100, 112, 12, 118)
                pic(icon, 25, 70, 0.42)
            case "barrel":
                svg("M20 34Q100 -2 180 34V106Q100 142 20 106z", 3); svg("M34 46Q100 22 166 46V94Q100 118 34 94z", 1.8)
                func bend(_ y: CGFloat, _ mid: CGFloat) -> [CGPoint] {
                    (0...100).map { i in let t = CGFloat(i) / 100, u = 1 - t; return CGPoint(x: u * u * 26 + 2 * u * t * 100 + t * t * 174, y: u * u * y + 2 * u * t * mid + t * t * y) }
                }
                curve(word, size: min(13, 150 / (CGFloat(word.count) * 0.7)), points: bend(48, 10))
                curve(name, size: min(14, 150 / (CGFloat(name.count) * 0.7)), points: bend(102, 136))
                two(cap.isEmpty ? name : cap, 100, 76, 18, 118, accented: true)
            case "crown":
                oval(94, 46, 2.6); solid("M84 21l-5 -15 9 6 12 -10 12 10 9 -6 -5 15z", accent)
                text(word, 100, 62, 13, 120); two(name, 100, 84, 20, 150, accented: true)
            case "oval", "gear":
                let gear = look == "gear"
                oval(94, 62, 3)
                if gear { oval(87, 55, 6, dash: [3, 3.6]) } else { oval(66, 37, 1.6) }
                arc(name, gear ? 68 : 74, gear ? 40 : 43, top: true, 14, 150)
                arc(under, gear ? 74 : 81, gear ? 46 : 51, top: false, 12, 140)
                text(word, 100, 78, 21, 108, accented: true)
                pic(icon, 100, 94, gear ? 0.75 : 0.6)
            case "wreath":
                oval(66, 66, 3); oval(58, 58, 7, dash: [5, 4]); oval(51, 51, 1.4)
                two(name, 100, 50, 13, 78); text(word, 100, 78, 19, 88, accented: true); text(under, 100, 98, 10, 74)
                pic(icon, 100, 110, 0.62)
            case "disc", "hex":
                let hex = look == "hex"
                oval(66, 66, 3); oval(hex ? 60 : 47, hex ? 60 : 47, 1.5)
                if hex { poly([72, 40, 128, 40, 146, 70, 128, 100, 72, 100, 54, 70], 1.4) }
                arc(name, 51, 51, top: true, 12.5, 140); arc(under, 60, 60, top: false, 11, 120)
                text(word, 100, 77, hex ? 17 : 19, 78, accented: true)
                pic(icon, 100, 98, 0.62)
            case "tri":
                poly([100, 4, 192, 134, 8, 134], 3); poly([100, 44, 150, 116, 50, 116], 1.6)
                text(word, 100, 104, 18, 60, accented: true); text(name, 100, 129, 11, 150)
                text(cap, 62, 76, 10, 84, turn: -55); text("IMMIGRATION", 138, 76, 10, 84, turn: 55)
            case "crest":
                oval(64, 64, 2.6)
                svg("M84 38h32v20q0 14 -16 20 -16 -6 -16 -20z", 2)
                solid("M84 38h8v10h-8zM100 38h8v10h-8zM92 48h8v10h-8zM108 48h8v10h-8zM84 58h8v8h-8zM100 58h8v10h-8z")
                arc(name, 50, 50, top: true, 14, 120); text(word, 100, 108, 17, 84, accented: true)
            case "tall":
                let same = word == "IMMIGRATION"
                box(42, 4, 116, 116, 0, 3)
                if !same { text("IMMIGRATION", 100, 22, 11, 100) }
                text(word, 100, 58, same ? 13 : 26, 100, accented: true); text(cap, 100, 82, 12, 100)
                two(name, 100, 107, 16, 104); text(own, 100, 135, 12, 110)
            case "open":
                svg("M10 34V14H34M166 14H190V34M10 106V126H34M166 126H190V106", 3)
                pic(icon, 32, 72, 0.9)
                two(name, 100, 42, 19, 150); text(word, icon.isEmpty ? 100 : 112, 80, 24, 120, accented: true); text(under, 100, 112, 13, 150)
            default: // rect, round and star
                let r: CGFloat = look == "round" ? 16 : 0, codes = Array(country.id.utf16)
                box(8, 12, 184, 116, r, 3)
                if codes[1] % 2 == 1 { box(13, 17, 174, 106, max(0, r - 5), 1) }
                if look == "star" { star(28, 72, 10); star(172, 72, 10); box(44, 50, 112, 42) }
                else if codes[0] % 2 == 1 { box(26, 52, 148, 40, r / 3, 1.8) } else { svg("M20 46H180M20 98H180", 1.6) }
                two(name, icon.isEmpty ? 100 : 116, 38, 17, icon.isEmpty ? 160 : 116)
                text(word.isEmpty ? cap : word, 100, 81, 25, look == "star" ? 92 : 136, accented: true)
                text(word.isEmpty ? second : under, 100, 116, 12, 160)
                pic(icon, 34, 34, 0.8)
            }
        }
    }
}
