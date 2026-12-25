import Cocoa
import ImageIO
import UniformTypeIdentifiers
import Foundation

/// Generates a lightweight, detailed animated GIF (`docs/preview.gif`)
/// showcasing all 4 Papillon butterfly species flapping in 2.5D with full wing veins,
/// velvet borders, marginal pearls, dorsal ocelli, iridescent sheen, and soft cast shadows.

guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: swift generate-preview-gif.swift <species_dir> <output.gif>\n", stderr)
    exit(1)
}

let speciesDir = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let outURL = URL(fileURLWithPath: CommandLine.arguments[2])
try? FileManager.default.createDirectory(at: outURL.deletingLastPathComponent(), withIntermediateDirectories: true)

func parseHex(_ hex: String?) -> (CGFloat, CGFloat, CGFloat) {
    guard let hex = hex else { return (0.2, 0.4, 0.8) }
    let c = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
    var v: UInt64 = 0
    guard c.count == 6, Scanner(string: c).scanHexInt64(&v) else { return (0.2, 0.4, 0.8) }
    return (
        CGFloat((v >> 16) & 0xFF) / 255.0,
        CGFloat((v >> 8) & 0xFF) / 255.0,
        CGFloat(v & 0xFF) / 255.0
    )
}

func sampleLoop(_ segs: [[[Double]]], steps: Int = 6) -> [(Double, Double, Double)] {
    var pts: [(Double, Double, Double)] = []
    for seg in segs where seg.count == 4 {
        for s in 0..<steps {
            let t = Double(s) / Double(steps)
            let mt = 1.0 - t
            let x = mt*mt*mt*seg[0][0] + 3*mt*mt*t*seg[1][0] + 3*mt*t*t*seg[2][0] + t*t*t*seg[3][0]
            let y = mt*mt*mt*seg[0][1] + 3*mt*mt*t*seg[1][1] + 3*mt*t*t*seg[2][1] + t*t*t*seg[3][1]
            let u = min(1.1, hypot(x, y * 0.55) / 36.0)
            pts.append((x, y, u))
        }
    }
    return pts
}

func annotate(_ x: Double, _ y: Double) -> (Double, Double, Double) {
    (x, y, min(1.1, hypot(x, y * 0.55) / 36.0))
}

func evalDihedral(phi: Double, amp: Double, mid: Double) -> Double {
    let warped = phi + 0.36 * sin(phi)
    let wave = sin(warped) + 0.14 * sin(2 * warped - 0.35)
    return max(-0.52, min(1.42, mid + amp * 0.78 * wave))
}

struct Ocellus {
    let pt: (Double, Double, Double)
    let r: CGFloat
    let outer: (CGFloat, CGFloat, CGFloat)
    let inner: (CGFloat, CGFloat, CGFloat)
    let isFore: Bool
}

struct BandPoly {
    let pts: [(Double, Double, Double)]
    let color: (CGFloat, CGFloat, CGFloat)
}

struct SpeciesData {
    let name: String
    let forePts: [(Double, Double, Double)]
    let hindPts: [(Double, Double, Double)]
    let foreVeins: [[(Double, Double, Double)]]
    let hindVeins: [[(Double, Double, Double)]]
    let pearls: [(Double, Double, Double)]
    let ocelli: [Ocellus]
    let band: BandPoly?
    let apex: BandPoly?
    let inner: (CGFloat, CGFloat, CGFloat)
    let mid: (CGFloat, CGFloat, CGFloat)
    let base: (CGFloat, CGFloat, CGFloat)
    let borderBand: (CGFloat, CGFloat, CGFloat)
    let borderWidth: CGFloat
    let edge: (CGFloat, CGFloat, CGFloat)
    let body: (CGFloat, CGFloat, CGFloat)
    let translucency: CGFloat
}

let order = ["morpho.json", "swallowtail.json", "luna.json", "sakura.json", "kallima.json"]
var species: [SpeciesData] = []

for file in order {
    let u = speciesDir.appendingPathComponent(file)
    guard let data = try? Data(contentsOf: u),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let name = obj["name"] as? String,
          let fore = obj["foreSegments"] as? [[[Double]]],
          let hind = obj["hindSegments"] as? [[[Double]]],
          let dorsal = obj["dorsal"] as? [String: Any],
          let body = obj["body"] as? [String: Any] else { continue }

    let fVeins = ((obj["foreVeins"] as? [[[Double]]]) ?? []).map { line in
        line.map { annotate($0[0], $0[1]) }
    }
    let hVeins = ((obj["hindVeins"] as? [[[Double]]]) ?? []).map { line in
        line.map { annotate($0[0], $0[1]) }
    }
    let pearls = ((dorsal["pearls"] as? [[Double]]) ?? []).map { annotate($0[0], $0[1]) }

    var ocelli: [Ocellus] = []
    if let oc = dorsal["dorsalOcellus"] as? [String: Any],
       let x = oc["x"] as? Double, let y = oc["y"] as? Double, let r = oc["r"] as? Double {
        ocelli.append(Ocellus(
            pt: annotate(x, y), r: CGFloat(r),
            outer: parseHex(oc["outer"] as? String),
            inner: parseHex(oc["inner"] as? String),
            isFore: y < 2
        ))
    }
    if let oc = dorsal["hindOcellus"] as? [String: Any],
       let x = oc["x"] as? Double, let y = oc["y"] as? Double, let r = oc["r"] as? Double {
        ocelli.append(Ocellus(
            pt: annotate(x, y), r: CGFloat(r),
            outer: parseHex(oc["outer"] as? String),
            inner: parseHex(oc["inner"] as? String),
            isFore: false
        ))
    }

    var band: BandPoly? = nil
    if let b = dorsal["diagonalBand"] as? [String: Any], let pts = b["points"] as? [[Double]] {
        band = BandPoly(pts: pts.map { annotate($0[0], $0[1]) }, color: parseHex(b["color"] as? String))
    }
    var apex: BandPoly? = nil
    if let a = dorsal["apexTip"] as? [String: Any], let pts = a["points"] as? [[Double]] {
        apex = BandPoly(pts: pts.map { annotate($0[0], $0[1]) }, color: parseHex(a["color"] as? String))
    }

    species.append(SpeciesData(
        name: name,
        forePts: sampleLoop(fore),
        hindPts: sampleLoop(hind),
        foreVeins: fVeins,
        hindVeins: hVeins,
        pearls: pearls,
        ocelli: ocelli,
        band: band,
        apex: apex,
        inner: parseHex(dorsal["inner"] as? String),
        mid: parseHex(dorsal["mid"] as? String),
        base: parseHex(dorsal["base"] as? String),
        borderBand: parseHex(dorsal["borderBand"] as? String),
        borderWidth: CGFloat((dorsal["borderWidth"] as? Double) ?? 2.4),
        edge: parseHex(dorsal["edge"] as? String),
        body: parseHex(body["thorax"] as? String),
        translucency: CGFloat((dorsal["translucency"] as? Double) ?? 0.94)
    ))
}

let W = 800
let H = 256
let frameCount = 30
let colorSpace = CGColorSpaceCreateDeviceRGB()
let bitmapInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)

guard let dest = CGImageDestinationCreateWithURL(outURL as CFURL, UTType.gif.identifier as CFString, frameCount, nil) else {
    fputs("Failed to create GIF destination\n", stderr)
    exit(1)
}
CGImageDestinationSetProperties(dest, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
let frameProps: [CFString: Any] = [
    kCGImagePropertyGIFDictionary: [
        kCGImagePropertyGIFDelayTime: 0.045,
        kCGImagePropertyGIFUnclampedDelayTime: 0.045,
    ]
]

let tilt = 28.0 * Double.pi / 180.0
let cosT = cos(tilt)
let sinT = sin(tilt)

func project(x: Double, y: Double, z: Double, yaw: Double, alt: Double, cx: CGFloat, cy: CGFloat, scale: Double) -> CGPoint {
    let cosY = cos(yaw), sinY = sin(yaw)
    let x3 = x * cosY - y * sinY
    let y3 = x * sinY + y * cosY
    let z3 = z + alt
    let yc = y3 * cosT - z3 * sinT
    let zc = y3 * sinT + z3 * cosT
    let persp = 420.0 / max(120.0, 420.0 - zc)
    return CGPoint(x: cx + CGFloat(x3 * persp * scale), y: cy - CGFloat(yc * persp * scale))
}

func projectShadow(x: Double, y: Double, z: Double, yaw: Double, alt: Double, cx: CGFloat, cy: CGFloat, scale: Double) -> CGPoint {
    let cosY = cos(yaw), sinY = sin(yaw)
    let x3 = x * cosY - y * sinY
    let y3 = x * sinY + y * cosY
    let z3 = z + alt
    let gx = x3 + z3 * 0.34
    let gy = y3 + z3 * 0.44
    let yc = gy * cosT
    return CGPoint(x: cx + CGFloat(gx * scale), y: cy - CGFloat(yc * scale))
}

for f in 0..<frameCount {
    let t = Double(f) / Double(frameCount)
    guard let ctx = CGContext(
        data: nil, width: W, height: H, bitsPerComponent: 8,
        bytesPerRow: W * 4, space: colorSpace, bitmapInfo: bitmapInfo.rawValue
    ) else { continue }

    // Warm ivory editorial backdrop
    ctx.setFillColor(CGColor(red: 0.965, green: 0.957, blue: 0.937, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: W, height: H))
    ctx.setStrokeColor(CGColor(red: 0.12, green: 0.11, blue: 0.10, alpha: 0.08))
    ctx.setLineWidth(2)
    ctx.stroke(CGRect(x: 1, y: 1, width: W - 2, height: H - 2))

    for (idx, sp) in species.enumerated() {
        let cx = CGFloat(80 + idx * 160)
        let cy = CGFloat(136)
        let phase = t * Double.pi * 2.0 + Double(idx) * 0.9
        let bob = -sin(phase + 0.3) * 4.0
        let alt = 22.0 + bob
        let yaw = -0.35 + sin(t * Double.pi * 2.0 + Double(idx)) * 0.06
        let sc = 1.52

        func projectWingPt(_ pt: (Double, Double, Double), side: Double, isHind: Bool, shadowOnly: Bool) -> CGPoint {
            let pBase = isHind ? (phase - 0.30) : phase
            let amp = isHind ? 0.88 : 1.0
            let localPhi = pBase - 0.40 * pow(pt.2, 1.4)
            let th = evalDihedral(phi: localPhi, amp: amp, mid: 0.28)
            let wx = side * pt.0 * cos(th)
            let wz = pt.0 * sin(th)
            let wy = pt.1 - sin(th) * 1.3 * pt.2
            return shadowOnly
                ? projectShadow(x: wx, y: wy, z: wz, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
                : project(x: wx, y: wy, z: wz, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
        }

        func drawWing(pts: [(Double, Double, Double)], veins: [[(Double, Double, Double)]], side: Double, isHind: Bool, shadowOnly: Bool) {
            let path = CGMutablePath()
            for (i, pt) in pts.enumerated() {
                let cgPt = projectWingPt(pt, side: side, isHind: isHind, shadowOnly: shadowOnly)
                if i == 0 { path.move(to: cgPt) } else { path.addLine(to: cgPt) }
            }
            path.closeSubpath()

            if shadowOnly {
                ctx.setFillColor(CGColor(red: 0.12, green: 0.10, blue: 0.08, alpha: 0.09))
                ctx.addPath(path)
                ctx.fillPath()
                return
            }

            ctx.saveGState()
            ctx.addPath(path)
            ctx.clip()

            // Base wing gradient
            let cols = [
                CGColor(red: sp.inner.0, green: sp.inner.1, blue: sp.inner.2, alpha: sp.translucency),
                CGColor(red: sp.mid.0, green: sp.mid.1, blue: sp.mid.2, alpha: sp.translucency),
                CGColor(red: sp.base.0, green: sp.base.1, blue: sp.base.2, alpha: sp.translucency),
            ] as CFArray
            let p0 = project(x: 0, y: 0, z: 0, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
            let p1 = project(x: side * 32, y: isHind ? 16 : -14, z: 10, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
            if let g = CGGradient(colorsSpace: colorSpace, colors: cols, locations: [0, 0.52, 1]) {
                ctx.drawLinearGradient(g, start: p0, end: p1, options: [.drawsAfterEndLocation])
            }

            // Optional diagonal orange sash & dark apex tip (Kallima inachus)
            if !isHind, let b = sp.band {
                let bp = CGMutablePath()
                for (i, pt) in b.pts.enumerated() {
                    let p = projectWingPt(pt, side: side, isHind: false, shadowOnly: false)
                    if i == 0 { bp.move(to: p) } else { bp.addLine(to: p) }
                }
                bp.closeSubpath()
                ctx.setFillColor(CGColor(red: b.color.0, green: b.color.1, blue: b.color.2, alpha: 0.96))
                ctx.addPath(bp)
                ctx.fillPath()
            }
            if !isHind, let a = sp.apex {
                let ap = CGMutablePath()
                for (i, pt) in a.pts.enumerated() {
                    let p = projectWingPt(pt, side: side, isHind: false, shadowOnly: false)
                    if i == 0 { ap.move(to: p) } else { ap.addLine(to: p) }
                }
                ap.closeSubpath()
                ctx.setFillColor(CGColor(red: a.color.0, green: a.color.1, blue: a.color.2, alpha: 0.94))
                ctx.addPath(ap)
                ctx.fillPath()
            }

            // Velvet outer border band (clipped cleanly inside wing)
            ctx.setStrokeColor(CGColor(red: sp.borderBand.0, green: sp.borderBand.1, blue: sp.borderBand.2, alpha: 0.86))
            ctx.setLineWidth(sp.borderWidth * CGFloat(sc) * 1.45)
            ctx.addPath(path)
            ctx.strokePath()

            // Delicate iridescent sheen flash
            let midTheta = evalDihedral(phi: isHind ? phase - 0.30 : phase, amp: isHind ? 0.88 : 1.0, mid: 0.28)
            let sheenAlpha = pow(max(0.0, cos(midTheta - 0.38)), 2.8) * 0.42
            if sheenAlpha > 0.02 {
                let sCols = [
                    CGColor(red: 1, green: 1, blue: 1, alpha: 0),
                    CGColor(red: 1, green: 1, blue: 1, alpha: CGFloat(sheenAlpha)),
                    CGColor(red: 1, green: 1, blue: 1, alpha: 0),
                ] as CFArray
                if let sg = CGGradient(colorsSpace: colorSpace, colors: sCols, locations: [0.05, 0.42, 0.85]) {
                    ctx.drawLinearGradient(sg, start: p0, end: p1, options: [])
                }
            }

            // Branching wing veins
            ctx.setStrokeColor(CGColor(red: sp.edge.0, green: sp.edge.1, blue: sp.edge.2, alpha: 0.46))
            ctx.setLineWidth(1.05)
            ctx.setLineCap(.round)
            ctx.setLineJoin(.round)
            for line in veins {
                ctx.beginPath()
                for (i, pt) in line.enumerated() {
                    let p = projectWingPt(pt, side: side, isHind: isHind, shadowOnly: false)
                    if i == 0 { ctx.move(to: p) } else { ctx.addLine(to: p) }
                }
                ctx.strokePath()
            }

            // Marginal pearls on forewing
            if !isHind {
                ctx.setFillColor(CGColor(red: 0.98, green: 0.98, blue: 1.0, alpha: 0.88))
                for pt in sp.pearls {
                    let p = projectWingPt(pt, side: side, isHind: false, shadowOnly: false)
                    let r: CGFloat = 1.9
                    ctx.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
                }
            }

            // Dorsal ocelli (Swallowtail red/blue jewel spot, Luna moon eyespots)
            for oc in sp.ocelli where oc.isFore == !isHind {
                let p = projectWingPt(oc.pt, side: side, isHind: isHind, shadowOnly: false)
                let r1 = oc.r * CGFloat(sc)
                let r2 = r1 * 0.52
                ctx.setFillColor(CGColor(red: oc.outer.0, green: oc.outer.1, blue: oc.outer.2, alpha: 0.95))
                ctx.fillEllipse(in: CGRect(x: p.x - r1, y: p.y - r1, width: r1 * 2, height: r1 * 2))
                ctx.setFillColor(CGColor(red: oc.inner.0, green: oc.inner.1, blue: oc.inner.2, alpha: 0.95))
                ctx.fillEllipse(in: CGRect(x: p.x - r2, y: p.y - r2, width: r2 * 2, height: r2 * 2))
            }

            ctx.restoreGState()

            // Crisp hairline rim
            ctx.setStrokeColor(CGColor(red: sp.edge.0, green: sp.edge.1, blue: sp.edge.2, alpha: 0.85))
            ctx.setLineWidth(1.25)
            ctx.setLineJoin(.round)
            ctx.addPath(path)
            ctx.strokePath()
        }

        // Shadows
        drawWing(pts: sp.hindPts, veins: sp.hindVeins, side: -1, isHind: true, shadowOnly: true)
        drawWing(pts: sp.hindPts, veins: sp.hindVeins, side: 1, isHind: true, shadowOnly: true)
        drawWing(pts: sp.forePts, veins: sp.foreVeins, side: -1, isHind: false, shadowOnly: true)
        drawWing(pts: sp.forePts, veins: sp.foreVeins, side: 1, isHind: false, shadowOnly: true)

        // Wings
        drawWing(pts: sp.hindPts, veins: sp.hindVeins, side: -1, isHind: true, shadowOnly: false)
        drawWing(pts: sp.hindPts, veins: sp.hindVeins, side: 1, isHind: true, shadowOnly: false)
        drawWing(pts: sp.forePts, veins: sp.foreVeins, side: -1, isHind: false, shadowOnly: false)
        drawWing(pts: sp.forePts, veins: sp.foreVeins, side: 1, isHind: false, shadowOnly: false)

        // Body & antennae
        let head = project(x: 0, y: -7.5, z: 1, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
        let tail = project(x: 0, y: 12.5, z: 0.5, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
        ctx.setStrokeColor(CGColor(red: sp.body.0, green: sp.body.1, blue: sp.body.2, alpha: 1))
        ctx.setLineCap(.round)
        ctx.setLineWidth(3.4)
        ctx.beginPath()
        ctx.move(to: head)
        ctx.addLine(to: tail)
        ctx.strokePath()

        ctx.setLineWidth(1.15)
        for side in [-1.0, 1.0] {
            let tip = project(x: side * 5.8, y: -16.2, z: 3.0, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
            let ctrl = project(x: side * 3.4, y: -12.6, z: 2.2, yaw: yaw, alt: alt, cx: cx, cy: cy, scale: sc)
            ctx.beginPath()
            ctx.move(to: head)
            ctx.addQuadCurve(to: tip, control: ctrl)
            ctx.strokePath()
        }

        // Species name label
        let attrs: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: 12, weight: .medium),
            .foregroundColor: NSColor(calibratedRed: 0.25, green: 0.23, blue: 0.21, alpha: 0.85),
        ]
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
        let attrStr = NSAttributedString(string: sp.name, attributes: attrs)
        let sz = attrStr.size()
        attrStr.draw(at: NSPoint(x: cx - sz.width * 0.5, y: 24))
        NSGraphicsContext.restoreGraphicsState()
    }

    if let cgImg = ctx.makeImage() {
        CGImageDestinationAddImage(dest, cgImg, frameProps as CFDictionary)
    }
}

CGImageDestinationFinalize(dest)
print("Generated detailed GIF: \(outURL.path)")
