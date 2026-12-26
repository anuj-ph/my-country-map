import SwiftUI

/// Draws the app's line icons, which are stored as SVG path text.
enum SVGPath {
    private static var made: [String: Path] = [:]

    static func path(_ text: String) -> Path {
        if let p = made[text] { return p }
        let p = parse(text)
        made[text] = p
        return p
    }

    private static func parse(_ text: String) -> Path {
        var s = Reader(text), path = Path()
        var at = CGPoint.zero, start = CGPoint.zero, handle = CGPoint.zero, command: Character = "M", last: Character = " "
        while s.more {
            if let c = s.command() { command = c } else if command == "M" { command = "L" } else if command == "m" { command = "l" }
            let rel = command.isLowercase, kind = Character(command.uppercased())
            func pt() -> CGPoint { let x = s.number(), y = s.number(); return rel ? CGPoint(x: at.x + x, y: at.y + y) : CGPoint(x: x, y: y) }
            func mirror(_ kinds: String) -> CGPoint { kinds.contains(last) ? CGPoint(x: 2 * at.x - handle.x, y: 2 * at.y - handle.y) : at }
            switch kind {
            case "M": at = pt(); start = at; path.move(to: at)
            case "L": at = pt(); path.addLine(to: at)
            case "H": let x = s.number(); at.x = rel ? at.x + x : x; path.addLine(to: at)
            case "V": let y = s.number(); at.y = rel ? at.y + y : y; path.addLine(to: at)
            case "C": let a = pt(), b = pt(), e = pt(); path.addCurve(to: e, control1: a, control2: b); handle = b; at = e
            case "S": let a = mirror("CS"), b = pt(), e = pt(); path.addCurve(to: e, control1: a, control2: b); handle = b; at = e
            case "Q": let a = pt(), e = pt(); path.addQuadCurve(to: e, control: a); handle = a; at = e
            case "T": let a = mirror("QT"), e = pt(); path.addQuadCurve(to: e, control: a); handle = a; at = e
            case "A":
                let rx = s.number(), ry = s.number(), turn = s.number(), large = s.flag(), sweep = s.flag(), e = pt()
                arc(&path, from: at, to: e, rx: rx, ry: ry, turn: turn * .pi / 180, large: large, sweep: sweep)
                at = e
            case "Z": path.closeSubpath(); at = start
            default: return path
            }
            last = kind
        }
        return path
    }

    private static func arc(_ path: inout Path, from a: CGPoint, to b: CGPoint, rx: CGFloat, ry: CGFloat, turn: CGFloat, large: Bool, sweep: Bool) {
        var rx = abs(rx), ry = abs(ry)
        guard rx > 0, ry > 0, a != b else { return path.addLine(to: b) }
        let c = cos(turn), s = sin(turn), dx = (a.x - b.x) / 2, dy = (a.y - b.y) / 2
        let x = c * dx + s * dy, y = -s * dx + c * dy
        let grow = x * x / (rx * rx) + y * y / (ry * ry)
        if grow > 1 { rx *= grow.squareRoot(); ry *= grow.squareRoot() }
        let top = rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x, under = rx * rx * y * y + ry * ry * x * x
        let k = (large == sweep ? -1 : 1) * max(0, top / under).squareRoot()
        let ox = k * rx * y / ry, oy = -k * ry * x / rx
        let mid = CGPoint(x: c * ox - s * oy + (a.x + b.x) / 2, y: s * ox + c * oy + (a.y + b.y) / 2)
        let from = atan2((y - oy) / ry, (x - ox) / rx)
        var by = atan2((-y - oy) / ry, (-x - ox) / rx) - from
        if sweep, by < 0 { by += 2 * .pi } else if !sweep, by > 0 { by -= 2 * .pi }
        let n = max(1, Int((abs(by) / (.pi / 2)).rounded(.up))), step = by / CGFloat(n), h = 4 / 3 * tan(step / 4)
        func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: mid.x + c * rx * x - s * ry * y, y: mid.y + s * rx * x + c * ry * y) }
        for i in 0..<n {
            let p = from + CGFloat(i) * step, q = p + step
            path.addCurve(to: i == n - 1 ? b : at(cos(q), sin(q)), control1: at(cos(p) - h * sin(p), sin(p) + h * cos(p)), control2: at(cos(q) + h * sin(q), sin(q) - h * cos(q)))
        }
    }

    private struct Reader {
        let c: [UInt8]
        var i = 0
        init(_ s: String) { c = Array(s.utf8) }
        mutating func skip() { while i < c.count, c[i] == 32 || c[i] == 44 || c[i] == 10 { i += 1 } }
        var more: Bool { mutating get { skip(); return i < c.count } }
        mutating func command() -> Character? {
            skip()
            guard i < c.count, (65...90).contains(c[i]) || (97...122).contains(c[i]) else { return nil }
            i += 1
            return Character(UnicodeScalar(c[i - 1]))
        }
        mutating func flag() -> Bool { skip(); guard i < c.count else { return false }; i += 1; return c[i - 1] == 49 }
        mutating func number() -> CGFloat {
            skip()
            let from = i
            var dot = false
            if i < c.count, c[i] == 45 || c[i] == 43 { i += 1 }
            while i < c.count, (48...57).contains(c[i]) || (c[i] == 46 && !dot) { if c[i] == 46 { dot = true }; i += 1 }
            if from == i { i += 1; return 0 }
            return CGFloat(Double(String(decoding: c[from..<i], as: UTF8.self)) ?? 0)
        }
    }
}

struct LineIcon: View {
    let path: String
    var body: some View {
        GeometryReader { g in
            let k = min(g.size.width, g.size.height) / 24
            SVGPath.path(path).applying(.init(scaleX: k, y: k)).stroke(style: StrokeStyle(lineWidth: 1.6 * k, lineCap: .round, lineJoin: .round))
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}
