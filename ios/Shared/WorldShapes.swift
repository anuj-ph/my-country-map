import Foundation
import CoreGraphics

/// Land shapes and borders, read from the same TopoJSON file as the Android app.
final class WorldShapes {
    static let shared = WorldShapes(bundle: .main)

    struct Ring { let lon, lat: [Double]; let minLon, maxLon, minLat, maxLat: Double }
    struct Shape { let id: String; let rings: [Ring] }
    /// A stretch of border between two entries. Coasts are left out.
    struct Edge { let a, b: String; let lon, lat: [Double] }

    let shapes: [Shape]
    let edges: [Edge]

    init(bundle: Bundle) {
        let url = bundle.url(forResource: "world", withExtension: "json")!
        let root = try! JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! [String: Any]
        let tf = root["transform"] as! [String: [NSNumber]], scale = tf["scale"]!.map(\.doubleValue), move = tf["translate"]!.map(\.doubleValue)
        let arcs: [([Double], [Double])] = (root["arcs"] as! [[[NSNumber]]]).map { arc in
            var x = 0.0, y = 0.0, lon: [Double] = [], lat: [Double] = []
            for p in arc { x += p[0].doubleValue; y += p[1].doubleValue; lon.append(x * scale[0] + move[0]); lat.append(y * scale[1] + move[1]) }
            return (lon, lat)
        }
        var users: [Int: [String]] = [:]
        func ring(_ ids: [NSNumber], _ owner: String) -> Ring {
            var lon: [Double] = [], lat: [Double] = []
            for n in ids {
                let i = n.intValue, k = i < 0 ? ~i : i
                users[k, default: []].append(owner)
                let a = arcs[k], xs = i < 0 ? a.0.reversed() : a.0, ys = i < 0 ? a.1.reversed() : a.1
                lon += lon.isEmpty ? xs[...] : xs.dropFirst()
                lat += lat.isEmpty ? ys[...] : ys.dropFirst()
            }
            return Ring(lon: lon, lat: lat, minLon: lon.min()!, maxLon: lon.max()!, minLat: lat.min()!, maxLat: lat.max()!)
        }
        let list = ((root["objects"] as! [String: Any])["g"] as! [String: Any])["geometries"] as! [[String: Any]]
        shapes = list.compactMap { g in
            guard let id = g["id"] as? String, let raw = g["arcs"] else { return nil }
            let polygons = g["type"] as? String == "Polygon" ? [raw as! [[NSNumber]]] : raw as! [[[NSNumber]]]
            return Shape(id: id, rings: polygons.flatMap { $0.map { ring($0, id) } })
        }
        edges = users.compactMap { k, ids in ids.count == 2 && ids[0] != ids[1] ? Edge(a: ids[0], b: ids[1], lon: arcs[k].0, lat: arcs[k].1) : nil }
    }

    /// The entry at a position. Falls back to the closest coast within about 40 km, for photos taken on a beach or a boat.
    func shape(lon: Double, lat: Double) -> String? {
        // Vatican City is too small to have an outline in the map file
        if (12.4457...12.4584).contains(lon), (41.9002...41.9075).contains(lat) { return "VA" }
        for s in shapes {
            var inside = false
            for r in s.rings where lon >= r.minLon && lon <= r.maxLon && lat >= r.minLat && lat <= r.maxLat {
                var j = r.lon.count - 1
                for i in r.lon.indices {
                    if (r.lat[i] > lat) != (r.lat[j] > lat), lon < (r.lon[j] - r.lon[i]) * (lat - r.lat[i]) / (r.lat[j] - r.lat[i]) + r.lon[i] { inside.toggle() }
                    j = i
                }
            }
            if inside { return s.id }
        }
        let reach = 0.36, squeeze = max(0.1, cos(lat * .pi / 180))
        var best: String?, near = reach * reach
        for s in shapes {
            for r in s.rings where lon >= r.minLon - 4 && lon <= r.maxLon + 4 && lat >= r.minLat - reach && lat <= r.maxLat + reach {
                for i in r.lon.indices {
                    let dx = (r.lon[i] - lon) * squeeze, dy = r.lat[i] - lat, d = dx * dx + dy * dy
                    if d < near { near = d; best = s.id }
                }
            }
        }
        return best
    }
}

/// Equal Earth, centred on 11° east so no land is cut in two. Same map as Android.
enum FlatMap {
    static let centre = 11.0
    private static let m = 3.0.squareRoot() / 2

    /// Unit coordinates: x and y grow right and down from the centre of the map
    static func point(lon: Double, lat: Double) -> CGPoint {
        let l = asin(m * sin(lat * .pi / 180)), l2 = l * l, l6 = l2 * l2 * l2
        let x = (lon - centre) * .pi / 180 * cos(l) / (m * (1.340264 - 3 * 0.081106 * l2 + l6 * (7 * 0.000893 + 9 * 0.003796 * l2)))
        return CGPoint(x: x, y: -l * (1.340264 - 0.081106 * l2 + l6 * (0.000893 + 0.003796 * l2)))
    }

    static let size: CGSize = {
        let e = point(lon: centre + 180, lat: 0), p = point(lon: 0, lat: 90)
        return CGSize(width: e.x * 2, height: -p.y * 2)
    }()

    static let outline: CGPath = {
        let p = CGMutablePath(), lats = stride(from: -90.0, through: 90, by: 2)
        p.addLines(between: lats.map { point(lon: centre + 180, lat: $0) } + lats.reversed().map { point(lon: centre - 180, lat: $0) })
        p.closeSubpath()
        return p
    }()

    static func path(_ s: WorldShapes.Shape) -> CGPath {
        let p = CGMutablePath(), edge = centre - 180
        for r in s.rings {
            // Land that runs past the left edge is drawn again on the right
            let shifts: [Double] = r.maxLon < edge ? [360] : r.minLon < edge ? [0, 360] : [0]
            for by in shifts {
                p.addLines(between: zip(r.lon, r.lat).map { point(lon: $0 + by, lat: $1) })
                p.closeSubpath()
            }
        }
        return p
    }

    static func path(_ e: WorldShapes.Edge) -> CGPath {
        let p = CGMutablePath(), by = e.lon.max()! < centre - 180 ? 360.0 : 0
        p.addLines(between: zip(e.lon, e.lat).map { point(lon: $0 + by, lat: $1) })
        return p
    }
}

/// Points on a sphere, worked out once so turning the globe is only a matrix.
struct Globe {
    struct Line { let id, other: String; let points: [SIMD3<Double>] }
    static let land: [Line] = WorldShapes.shared.shapes.flatMap { s in s.rings.map { Line(id: s.id, other: "", points: zip($0.lon, $0.lat).map(unit)) } }
    static let edges: [Line] = WorldShapes.shared.edges.map { Line(id: $0.a, other: $0.b, points: zip($0.lon, $0.lat).map(unit)) }

    static func unit(_ lon: Double, _ lat: Double) -> SIMD3<Double> {
        let a = lon * .pi / 180, b = lat * .pi / 180
        return [cos(b) * sin(a), sin(b), cos(b) * cos(a)]
    }

    let lon, lat, radius: Double
    let centre: CGPoint
    private let right, up, front: SIMD3<Double>

    init(lon: Double, lat: Double, radius: Double, centre: CGPoint) {
        self.lon = lon; self.lat = lat; self.radius = radius; self.centre = centre
        let a = lon * .pi / 180, b = lat * .pi / 180
        front = [cos(b) * sin(a), sin(b), cos(b) * cos(a)]
        right = [cos(a), 0, -sin(a)]
        up = [-sin(b) * sin(a), cos(b), -sin(b) * cos(a)]
    }

    private func dot(_ a: SIMD3<Double>, _ b: SIMD3<Double>) -> Double { a.x * b.x + a.y * b.y + a.z * b.z }

    func point(_ p: SIMD3<Double>) -> (at: CGPoint, visible: Bool) {
        (CGPoint(x: centre.x + dot(p, right) * radius, y: centre.y - dot(p, up) * radius), dot(p, front) > 0)
    }

    /// Land behind the horizon is pressed flat against the rim
    func add(_ line: [SIMD3<Double>], to path: CGMutablePath) {
        guard line.contains(where: { dot($0, front) > 0 }) else { return }
        var pts: [CGPoint] = []
        pts.reserveCapacity(line.count)
        for p in line {
            var x = dot(p, right), y = dot(p, up)
            if dot(p, front) < 0 { let k = 1 / max(1e-9, (x * x + y * y).squareRoot()); x *= k; y *= k }
            pts.append(CGPoint(x: centre.x + x * radius, y: centre.y - y * radius))
        }
        path.addLines(between: pts)
        path.closeSubpath()
    }

    func addEdge(_ line: [SIMD3<Double>], to path: CGMutablePath) {
        var open = false
        for p in line {
            let (at, visible) = point(p)
            if visible { if open { path.addLine(to: at) } else { path.move(to: at) } }
            open = visible
        }
    }

    func position(at p: CGPoint) -> (lon: Double, lat: Double)? {
        let x = (p.x - centre.x) / radius, y = (centre.y - p.y) / radius, d = x * x + y * y
        guard d <= 1 else { return nil }
        let v = right * x + up * y + front * (1 - d).squareRoot()
        return (atan2(v.x, v.z) * 180 / .pi, asin(max(-1, min(1, v.y))) * 180 / .pi)
    }
}
