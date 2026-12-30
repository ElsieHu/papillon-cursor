import Cocoa
import WebKit
import Darwin
import IOKit.pwr_mgt

/// Integrated macOS WindowServer cursor theme manager (built directly into Papillon.app).
/// Dynamically renders Retina-crisp soft mist dot, pointing halo ring, and I-beam light-thread
/// matching the active butterfly species' color, and cleanly restores native macOS cursors via
/// CGSRemoveRegisteredCursor + CoreCursorUnregisterAll(cid) + CoreCursorSet(cid, 0).
final class SystemCapeManager {
    private typealias CGSMainConnectionIDFn = @convention(c) () -> Int32
    private typealias CGSRegisterCursorWithImagesFn = @convention(c) (
        Int32,
        UnsafePointer<CChar>,
        Bool,
        Bool,
        UInt,
        CFArray,
        CGSize,
        CGPoint,
        UnsafeMutablePointer<Int32>,
        CGRect,
        CGFloat,
        Int
    ) -> Int32
    private typealias CGSRemoveRegisteredCursorFn = @convention(c) (
        Int32,
        UnsafePointer<CChar>,
        Bool
    ) -> Int32
    private typealias CoreCursorUnregisterAllFn = @convention(c) (Int32) -> Void
    private typealias CoreCursorSetFn = @convention(c) (Int32, Int32) -> Int32
    private typealias CGSSetConnectionPropertyFn = @convention(c) (Int32, Int32, CFString, CFTypeRef) -> Int32

    private(set) var isApplied = false
    private var bgCursorPropertySet = false
    private(set) var idleDotHidden = false

    /// Cleanly hides ALL system cursors while the butterfly rests using Apple's native
    /// CGDisplayHideCursor / CGDisplayShowCursor (instant even while stationary, zero
    /// WindowServer registry mutation, zero Dock arrow glitch, auto-restores on crash).
    func setIdleDotHidden(_ hidden: Bool) {
        if hidden {
            guard isApplied, !idleDotHidden else { return }
            if !bgCursorPropertySet,
               let getMainConn = loadSymbol("CGSMainConnectionID", as: CGSMainConnectionIDFn.self),
               let setProp = loadSymbol("CGSSetConnectionProperty", as: CGSSetConnectionPropertyFn.self) {
                let cid = getMainConn()
                _ = setProp(cid, cid, "SetsCursorInBackground" as CFString, kCFBooleanTrue)
                bgCursorPropertySet = true
            }
            CGDisplayHideCursor(CGMainDisplayID())
            idleDotHidden = true
        } else {
            guard idleDotHidden else { return }
            CGDisplayShowCursor(CGMainDisplayID())
            idleDotHidden = false
        }
    }

    private func loadSymbol<T>(_ name: String, as type: T.Type) -> T? {
        let libs = [
            "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices",
            "/System/Library/Frameworks/ApplicationServices.framework/Frameworks/HIServices.framework/HIServices",
            "/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight",
        ]
        for path in libs {
            if let handle = dlopen(path, RTLD_LAZY), let sym = dlsym(handle, name) {
                return unsafeBitCast(sym, to: type)
            }
        }
        return nil
    }

    private func parseHexColor(_ hex: String) -> (r: Double, g: Double, b: Double) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var val: UInt64 = 0
        guard cleaned.count == 6, Scanner(string: cleaned).scanHexInt64(&val) else {
            return (76.0 / 255.0, 126.0 / 255.0, 204.0 / 255.0)
        }
        return (
            Double((val >> 16) & 0xFF) / 255.0,
            Double((val >> 8) & 0xFF) / 255.0,
            Double(val & 0xFF) / 255.0
        )
    }

    private func makeCGImage(size: Int, pixelFn: (Double, Double, Double) -> (Double, Double, Double, Double)) -> CGImage? {
        var bytes = [UInt8](repeating: 0, count: size * size * 4)
        let s = Double(size)
        var idx = 0
        for y in 0..<size {
            for x in 0..<size {
                let (r, g, b, a) = pixelFn(Double(x) + 0.5, Double(y) + 0.5, s)
                // Premultiplied RGBA for CGImage
                let ca = max(0.0, min(1.0, a))
                bytes[idx]     = UInt8(max(0, min(255, Int(r * ca * 255.0))))
                bytes[idx + 1] = UInt8(max(0, min(255, Int(g * ca * 255.0))))
                bytes[idx + 2] = UInt8(max(0, min(255, Int(b * ca * 255.0))))
                bytes[idx + 3] = UInt8(max(0, min(255, Int(ca * 255.0))))
                idx += 4
            }
        }
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        let bitmapInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
        guard let provider = CGDataProvider(data: Data(bytes) as CFData) else { return nil }
        return CGImage(
            width: size,
            height: size,
            bitsPerComponent: 8,
            bitsPerPixel: 32,
            bytesPerRow: size * 4,
            space: colorSpace,
            bitmapInfo: bitmapInfo,
            provider: provider,
            decode: nil,
            shouldInterpolate: true,
            intent: .defaultIntent
        )
    }

    private func makeRetinaPair(pts: Int, pixelFn: (Double, Double, Double) -> (Double, Double, Double, Double)) -> [CGImage] {
        var imgs: [CGImage] = []
        if let i1 = makeCGImage(size: pts, pixelFn: pixelFn) { imgs.append(i1) }
        if let i2 = makeCGImage(size: pts * 2, pixelFn: pixelFn) { imgs.append(i2) }
        return imgs
    }

    /// Dynamically renders & registers species-matched soft mist cursors into macOS WindowServer,
    /// with independent scaling for `dotScale` (0.7..5.0), `ibeamScale` (0.7..2.5), and `utilScale` (0.7..2.5).
    @discardableResult
    func applySoftCursors(hexColor: String, dotScale: Double = 1.0, ibeamScale: Double = 1.0, utilScale: Double = 1.0) -> Bool {
        guard let getMainConn = loadSymbol("CGSMainConnectionID", as: CGSMainConnectionIDFn.self),
              let registerFn = loadSymbol("CGSRegisterCursorWithImages", as: CGSRegisterCursorWithImagesFn.self) else {
            return false
        }

        let ds = max(0.7, min(5.0, dotScale))
        let ibs = max(0.7, min(2.5, ibeamScale))
        let dotPts = min(128, max(24, Int(ceil(24.0 * ds))))
        let dotPtsD = Double(dotPts)
        let ibPts = min(64, max(24, Int(ceil(24.0 * ibs))))
        let ibPtsD = Double(ibPts)
        let (rawR, rawG, rawB) = parseHexColor(hexColor)
        // Automatically boost dark butterfly accents (e.g. Kallima brown / Euploea purple / Peacock crimson)
        // in macOS Dark Mode so every butterfly's cursor stays luminous and crystal clear on dark backgrounds!
        let isDarkUI = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let lum = 0.299 * rawR + 0.587 * rawG + 0.114 * rawB
        let boost = (isDarkUI && lum < 0.58) ? (0.58 - lum) / max(0.22, 1.0 - lum) : 0.0
        let cr = min(1.0, rawR + (1.0 - rawR) * boost * 0.85)
        let cg = min(1.0, rawG + (1.0 - rawG) * boost * 0.85)
        let cb = min(1.0, rawB + (1.0 - rawB) * boost * 0.85)

        let arrowImgs = makeRetinaPair(pts: dotPts) { x, y, s in
            let cx = s * 0.5
            let d = hypot(x - cx, y - cx) / (s / dotPtsD)
            let rMax = min(dotPtsD * 0.48, 9.5 * ds)
            if d >= rMax { return (0, 0, 0, 0) }
            let t = d / rMax
            var a = pow(1.0 - t, 2.25) * 0.86
            let coreR = min(rMax * 0.42, 3.2 * ds)
            var rOut = cr, gOut = cg, bOut = cb
            if d < coreR {
                let u = d / coreR
                let coreBoost = (1.0 - u * u)
                a = min(0.96, a + coreBoost * 0.30)
                if isDarkUI {
                    // Subtle luminous pearl center in Dark Mode for effortless visibility
                    rOut = min(1.0, cr + (1.0 - cr) * coreBoost * 0.42)
                    gOut = min(1.0, cg + (1.0 - cg) * coreBoost * 0.42)
                    bOut = min(1.0, cb + (1.0 - cb) * coreBoost * 0.42)
                }
            }
            return (rOut, gOut, bOut, a)
        }

        let pointingImgs = makeRetinaPair(pts: dotPts) { x, y, s in
            let cx = s * 0.5
            let d = hypot(x - cx, y - cx) / (s / dotPtsD)
            let ringR = min(dotPtsD * 0.36, 7.2 * ds)
            let ringA = pow(max(0.0, 1.0 - abs(d - ringR) / (1.5 * sqrt(ds))), 1.6) * 0.90
            let auraA = pow(max(0.0, 1.0 - d / min(dotPtsD * 0.49, 11.2 * ds)), 2.5) * (isDarkUI ? 0.30 : 0.24)
            let dotA  = pow(max(0.0, 1.0 - d / min(dotPtsD * 0.2, 2.7 * ds)), 1.8) * 0.86
            let a = min(0.96, ringA + auraA + dotA)
            if a <= 0.002 { return (0, 0, 0, 0) }
            let lift = isDarkUI ? min(1.0, max(ringA, dotA) * 0.45) : 0.0
            return (cr + (1 - cr) * lift, cg + (1 - cg) * lift, cb + (1 - cb) * lift, a)
        }

        let ibeamImgs = makeRetinaPair(pts: ibPts) { x, y, s in
            let cx = s * 0.5
            let dx = abs(x - cx) / (s / ibPtsD)
            let dy = abs(y - cx) / (s / ibPtsD)
            let halfH = min(ibPtsD * 0.46, 9.2 * ibs)
            let halfW = 1.25 * sqrt(ibs)
            if dy > halfH || dx > halfW * 2.2 { return (0, 0, 0, 0) }
            let hx = pow(max(0.0, 1.0 - dx / halfW), 1.5)
            let vy = dy < (halfH - 2.6 * ibs) ? 1.0 : max(0.0, (halfH - dy) / (2.6 * ibs))
            let a = hx * vy * 0.95
            let lift = isDarkUI ? min(1.0, a * 0.45) : 0.0
            return (cr + (1 - cr) * lift, cg + (1 - cg) * lift, cb + (1 - cb) * lift, a)
        }

        // #15 Horizontal light-thread for vertical text layouts!
        let ibeamVertImgs = makeRetinaPair(pts: ibPts) { x, y, s in
            let cx = s * 0.5
            let dx = abs(x - cx) / (s / ibPtsD)
            let dy = abs(y - cx) / (s / ibPtsD)
            let halfW = min(ibPtsD * 0.46, 9.2 * ibs)
            let halfH = 1.25 * sqrt(ibs)
            if dx > halfW || dy > halfH * 2.2 { return (0, 0, 0, 0) }
            let hy = pow(max(0.0, 1.0 - dy / halfH), 1.5)
            let vx = dx < (halfW - 2.6 * ibs) ? 1.0 : max(0.0, (halfW - dx) / (2.6 * ibs))
            let a = hy * vx * 0.95
            let lift = isDarkUI ? min(1.0, a * 0.45) : 0.0
            return (cr + (1 - cr) * lift, cg + (1 - cg) * lift, cb + (1 - cb) * lift, a)
        }

        // Option 2 (Bibata-inspired): Warm solid pearl-ivory rounded hand with butterfly-colored rim & soft glow
        func makeWarmSolidHandImgs(folder: String, pts: Int) -> [CGImage] {
            let p1 = "/System/Library/Frameworks/ApplicationServices.framework/Versions/A/Frameworks/HIServices.framework/Versions/A/Resources/cursors/macos27/\(folder)/cursor.pdf"
            let p2 = "/System/Library/Frameworks/ApplicationServices.framework/Versions/A/Frameworks/HIServices.framework/Versions/A/Resources/cursors/\(folder)/cursor.pdf"
            guard let src = NSImage(contentsOfFile: p1) ?? NSImage(contentsOfFile: p2) else { return arrowImgs }
            let cs = CGColorSpaceCreateDeviceRGB()
            var out: [CGImage] = []
            for scale in [1.0, 2.0] {
                let pxSize = max(24, Int(round(Double(pts) * scale)))
                guard let ctx = CGContext(
                    data: nil, width: pxSize, height: pxSize, bitsPerComponent: 8,
                    bytesPerRow: pxSize * 4, space: cs,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
                ) else { continue }
                let pad = Double(pxSize) * 0.04
                let drawSide = Double(pxSize) - pad * 2.0
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
                src.draw(in: NSRect(x: pad, y: pad, width: drawSide, height: drawSide))
                NSGraphicsContext.restoreGraphicsState()

                if let data = ctx.data {
                    let ptr = data.bindMemory(to: UInt8.self, capacity: pxSize * pxSize * 4)
                    for i in stride(from: 0, to: pxSize * pxSize * 4, by: 4) {
                        let a = Double(ptr[i + 3]) / 255.0
                        if a < 0.02 { continue }
                        let r = Double(ptr[i]) / max(1.0, Double(ptr[i + 3]))
                        let g = Double(ptr[i + 1]) / max(1.0, Double(ptr[i + 3]))
                        let b = Double(ptr[i + 2]) / max(1.0, Double(ptr[i + 3]))
                        let lum = 0.299 * r + 0.587 * g + 0.114 * b
                        let fillMix = max(0.0, min(1.0, (lum - 0.25) / 0.45))

                        let fillR = 0.965 + cr * 0.035
                        let fillG = 0.972 + cg * 0.028
                        let fillB = 0.985 + cb * 0.015
                        let rimR = min(1.0, cr * 0.95 + 0.05)
                        let rimG = min(1.0, cg * 0.95 + 0.05)
                        let rimB = min(1.0, cb * 0.95 + 0.05)

                        let outR = rimR * (1.0 - fillMix) + fillR * fillMix
                        let outG = rimG * (1.0 - fillMix) + fillG * fillMix
                        let outB = rimB * (1.0 - fillMix) + fillB * fillMix
                        let outA = a * (fillMix > 0.5 ? 0.97 : 0.96)

                        ptr[i + 0] = UInt8(max(0, min(255, Int(round(outR * outA * 255.0)))))
                        ptr[i + 1] = UInt8(max(0, min(255, Int(round(outG * outA * 255.0)))))
                        ptr[i + 2] = UInt8(max(0, min(255, Int(round(outB * outA * 255.0)))))
                        ptr[i + 3] = UInt8(max(0, min(255, Int(round(outA * 255.0)))))
                    }
                }
                guard let handCG = ctx.makeImage() else { continue }
                guard let outCtx = CGContext(
                    data: nil, width: pxSize, height: pxSize, bitsPerComponent: 8,
                    bytesPerRow: pxSize * 4, space: cs,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
                ) else {
                    out.append(handCG)
                    continue
                }
                outCtx.saveGState()
                let glow = NSColor(calibratedRed: CGFloat(cr), green: CGFloat(cg), blue: CGFloat(cb), alpha: 0.36).cgColor
                outCtx.setShadow(offset: CGSize(width: 0, height: -1.0 * scale), blur: 3.2 * scale, color: glow)
                outCtx.draw(handCG, in: CGRect(x: 0, y: 0, width: pxSize, height: pxSize))
                outCtx.restoreGState()
                if let finalCG = outCtx.makeImage() { out.append(finalCG) }
            }
            return out.isEmpty ? arrowImgs : out
        }

        // Independent user-controlled scaling for utility cursors (resize, crosshair, move, hands, zoom, wait, notAllowed)
        let utilDs = max(0.7, min(2.5, utilScale))
        let handPts = min(84, max(32, Int(ceil(36.0 * utilDs))))
        let openHandImgs = makeWarmSolidHandImgs(folder: "openhand", pts: handPts)
        let closedHandImgs = makeWarmSolidHandImgs(folder: "closedhand", pts: handPts)

        let utilPts = min(84, max(24, Int(ceil(32.0 * utilDs))))
        let utilPtsD = Double(utilPts)
        let uScale = min(utilPtsD / 32.0, utilDs)

        func tintCore(_ r: Double, _ g: Double, _ b: Double, _ a: Double, _ core: Double) -> (Double, Double, Double, Double) {
            if a <= 0.002 { return (0, 0, 0, 0) }
            let lift = isDarkUI ? min(1.0, core * 0.45) : 0.0
            return (r + (1 - r) * lift, g + (1 - g) * lift, b + (1 - b) * lift, min(0.97, a))
        }

        func distToSeg(_ px: Double, _ py: Double, _ ax: Double, _ ay: Double, _ bx: Double, _ by: Double) -> (Double, Double) {
            let dx = bx - ax, dy = by - ay
            let len2 = dx * dx + dy * dy
            let t = len2 > 1e-9 ? max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0.0
            return (hypot(px - (ax + t * dx), py - (ay + t * dy)), t)
        }

        // Fixed: independent fadeStart & fadeEnd so arrowhead vertices stay 100% solid & crisp!
        func beam(_ x: Double, _ y: Double, _ ax: Double, _ ay: Double, _ bx: Double, _ by: Double, halfW: Double = 1.18, fadeStart: Double = 0.0, fadeEnd: Double = 0.22) -> (Double, Double) {
            let (d, t) = distToSeg(x, y, ax, ay, bx, by)
            if d > halfW * 3.0 { return (0, 0) }
            let core = pow(max(0.0, 1.0 - d / halfW), 1.5) * 0.94
            let glow = pow(max(0.0, 1.0 - d / (halfW * 2.8)), 2.2) * (isDarkUI ? 0.30 : 0.22)
            let fA = fadeStart > 0 ? min(1.0, t / fadeStart) : 1.0
            let fB = fadeEnd > 0 ? min(1.0, (1.0 - t) / fadeEnd) : 1.0
            let m = min(fA, fB)
            return ((core + glow) * m, core * m)
        }

        func mistOrb(_ x: Double, _ y: Double, rMax: Double, coreR: Double, peak: Double = 0.85) -> (Double, Double) {
            let d = hypot(x, y)
            if d >= rMax { return (0, 0) }
            var a = pow(1.0 - d / rMax, 2.2) * peak
            var core = 0.0
            if d < coreR {
                let u = d / coreR
                core = 1.0 - u * u
                a = min(0.96, a + core * 0.30)
            }
            return (a, core)
        }

        func makeResizeImgs(angle: Double) -> [CGImage] {
            let ca = cos(-angle), sa = sin(-angle)
            return makeRetinaPair(pts: utilPts) { x, y, s in
                let cx = s * 0.5
                let inv = (s / utilPtsD) * uScale
                let lx = (x - cx) / inv
                let ly = (y - cx) / inv
                let rx = lx * ca - ly * sa
                let ry = lx * sa + ly * ca
                let L = 9.0, h = 3.4
                var (a, c) = mistOrb(rx, ry, rMax: 11.5, coreR: 2.3, peak: 0.32)
                let (sa1, sc1) = beam(rx, ry, -L, 0, L, 0, halfW: 1.15, fadeStart: 0.0, fadeEnd: 0.0)
                a = max(a, sa1); c = max(c, sc1)
                for seg in [(-L, 0.0, -L+h, -h), (-L, 0.0, -L+h, h), (L, 0.0, L-h, -h), (L, 0.0, L-h, h)] {
                    let (ba, bc) = beam(rx, ry, seg.0, seg.1, seg.2, seg.3, halfW: 1.15, fadeStart: 0.0, fadeEnd: 0.22)
                    a = max(a, ba); c = max(c, bc)
                }
                let (da, dc) = mistOrb(rx, ry, rMax: 3.3, coreR: 1.5, peak: 0.55)
                return tintCore(cr, cg, cb, min(0.96, a + da), max(c, dc))
            }
        }

        let resizeWEImgs   = makeResizeImgs(angle: 0)
        let resizeNSImgs   = makeResizeImgs(angle: .pi * 0.5)
        let resizeNWSEImgs = makeResizeImgs(angle: .pi * 0.25)
        let resizeNESWImgs = makeResizeImgs(angle: -.pi * 0.25)

        let crosshairImgs = makeRetinaPair(pts: utilPts) { x, y, s in
            let cx = s * 0.5
            let inv = (s / utilPtsD) * uScale
            let lx = (x - cx) / inv
            let ly = (y - cx) / inv
            let gap = 2.6, end = 9.8
            var (a, c) = mistOrb(lx, ly, rMax: 11.0, coreR: 1.5, peak: 0.16)
            for seg in [(-end, 0.0, -gap, 0.0), (gap, 0.0, end, 0.0), (0.0, -end, 0.0, -gap), (0.0, gap, 0.0, end)] {
                let (ba, bc) = beam(lx, ly, seg.0, seg.1, seg.2, seg.3, halfW: 1.18, fadeStart: 0.22, fadeEnd: 0.22)
                a = max(a, ba); c = max(c, bc)
            }
            let (da, dc) = mistOrb(lx, ly, rMax: 1.6, coreR: 0.9, peak: 0.88)
            return tintCore(cr, cg, cb, max(a, da), max(c, dc))
        }

        let moveImgs = makeRetinaPair(pts: utilPts) { x, y, s in
            let cx = s * 0.5
            let inv = (s / utilPtsD) * uScale
            let lx = (x - cx) / inv
            let ly = (y - cx) / inv
            let L = 9.2, h = 2.8
            var (a, c) = mistOrb(lx, ly, rMax: 11.8, coreR: 2.2, peak: 0.28)
            let (h1, hc1) = beam(lx, ly, -L, 0, L, 0, halfW: 1.1, fadeStart: 0, fadeEnd: 0)
            let (v1, vc1) = beam(lx, ly, 0, -L, 0, L, halfW: 1.1, fadeStart: 0, fadeEnd: 0)
            a = max(a, max(h1, v1)); c = max(c, max(hc1, vc1))
            for seg in [(-L,0.0,-L+h,-h),(-L,0.0,-L+h,h),(L,0.0,L-h,-h),(L,0.0,L-h,h),(0.0,-L,-h,-L+h),(0.0,-L,h,-L+h),(0.0,L,-h,L-h),(0.0,L,h,L-h)] {
                let (ba, bc) = beam(lx, ly, seg.0, seg.1, seg.2, seg.3, halfW: 1.1, fadeStart: 0.0, fadeEnd: 0.22)
                a = max(a, ba); c = max(c, bc)
            }
            let (da, dc) = mistOrb(lx, ly, rMax: 3.0, coreR: 1.5, peak: 0.55)
            return tintCore(cr, cg, cb, min(0.96, a + da), max(c, dc))
        }

        // #12 Busy / Wait: pure graceful fading crescent arc (NO center dot!)
        let waitImgs = makeRetinaPair(pts: utilPts) { x, y, s in
            let cx = s * 0.5
            let inv = (s / utilPtsD) * uScale
            let lx = (x - cx) / inv
            let ly = (y - cx) / inv
            let d = hypot(lx, ly)
            var ang = atan2(ly, lx) + .pi * 0.5
            if ang < 0 { ang += .pi * 2.0 }
            let tail = ang < (.pi * 1.48) ? pow(ang / (.pi * 1.48), 0.85) : 0.0
            let headFade = ang > (.pi * 1.34) && ang < (.pi * 1.48) ? (1.0 - (ang - .pi * 1.34) / (.pi * 0.14)) : 1.0
            let arcA = pow(max(0.0, 1.0 - abs(d - 7.6) / 1.65), 1.55) * 0.94 * tail * headFade
            let auraA = pow(max(0.0, 1.0 - d / 11.8), 2.6) * (isDarkUI ? 0.22 : 0.16)
            return tintCore(cr, cg, cb, min(0.96, arcA + auraA), arcA)
        }

        let notAllowedImgs = makeRetinaPair(pts: utilPts) { x, y, s in
            let cx = s * 0.5
            let inv = (s / utilPtsD) * uScale
            let lx = (x - cx) / inv
            let ly = (y - cx) / inv
            let d = hypot(lx, ly)
            let ringA = pow(max(0.0, 1.0 - abs(d - 7.0) / 1.55), 1.6) * 0.92
            let auraA = pow(max(0.0, 1.0 - d / 11.4), 2.5) * 0.24
            let (slashA, slashC) = beam(lx, ly, -4.8, -4.8, 4.8, 4.8, halfW: 1.25, fadeStart: 0.10, fadeEnd: 0.10)
            let rr = isDarkUI ? 0.98 : 0.90, rg = isDarkUI ? 0.48 : 0.36, rb = isDarkUI ? 0.48 : 0.38
            return tintCore(rr, rg, rb, min(0.96, max(ringA, slashA) + auraA * 0.6), max(ringA, slashC))
        }

        let copyImgs = makeRetinaPair(pts: utilPts) { x, y, s in
            let cx = s * 0.5
            let inv = (s / utilPtsD) * uScale
            let lx = (x - cx) / inv
            let ly = (y - cx) / inv
            let (dotA, dotC) = mistOrb(lx + 2.2, ly + 2.2, rMax: 8.4, coreR: 3.0, peak: 0.84)
            let px = lx - 5.6, py = ly - 5.2
            let (p1, c1) = beam(px, py, -3.4, 0, 3.4, 0, halfW: 1.12, fadeStart: 0.16, fadeEnd: 0.16)
            let (p2, c2) = beam(px, py, 0, -3.4, 0, 3.4, halfW: 1.12, fadeStart: 0.16, fadeEnd: 0.16)
            let plusA = max(p1, p2)
            let totalA = min(0.96, dotA + plusA)
            if totalA < 0.002 { return (0, 0, 0, 0) }
            let wPlus = plusA / max(0.001, dotA + plusA)
            let mr = isDarkUI ? 0.38 : 0.22, mg = isDarkUI ? 0.90 : 0.76, mb = isDarkUI ? 0.66 : 0.52
            return tintCore(cr * (1.0 - wPlus) + mr * wPlus, cg * (1.0 - wPlus) + mg * wPlus, cb * (1.0 - wPlus) + mb * wPlus, totalA, max(dotC, max(c1, c2)))
        }

        // #16 & #17 ZoomIn (+) / ZoomOut (-)
        func makeZoomImgs(isPlus: Bool) -> [CGImage] {
            return makeRetinaPair(pts: utilPts) { x, y, s in
                let cx = s * 0.5
                let inv = (s / utilPtsD) * uScale
                let lx = (x - cx) / inv + 1.2
                let ly = (y - cx) / inv + 1.2
                let d = hypot(lx, ly)
                let ring = pow(max(0.0, 1.0 - abs(d - 6.4) / 1.4), 1.55) * 0.90
                let aura = pow(max(0.0, 1.0 - d / 10.6), 2.4) * 0.24
                let (hA, hC) = beam(lx, ly, 4.6, 4.6, 8.6, 8.6, halfW: 1.25, fadeStart: 0.0, fadeEnd: 0.18)
                let (mA, mC) = beam(lx, ly, -3.0, 0, 3.0, 0, halfW: 1.05, fadeStart: 0.14, fadeEnd: 0.14)
                var symA = mA, symC = mC
                if isPlus {
                    let (vA, vC) = beam(lx, ly, 0, -3.0, 0, 3.0, halfW: 1.05, fadeStart: 0.14, fadeEnd: 0.14)
                    symA = max(symA, vA); symC = max(symC, vC)
                }
                let a = min(0.96, max(max(ring, hA), symA) + aura * 0.65)
                return tintCore(cr, cg, cb, a, max(max(ring, hC), symC))
            }
        }
        let zoomInImgs  = makeZoomImgs(isPlus: true)
        let zoomOutImgs = makeZoomImgs(isPlus: false)

        // #18 Help (?): soft mist dot + crisp rounded SF '?' glyph with luminous mist glow (zero broken hook!)
        func makeHelpImgs() -> [CGImage] {
            let cs = CGColorSpaceCreateDeviceRGB()
            var out: [CGImage] = []
            for scale in [1.0, 2.0] {
                let pxSize = max(32, Int(round(Double(utilPts) * scale)))
                guard let ctx = CGContext(
                    data: nil, width: pxSize, height: pxSize, bitsPerComponent: 8,
                    bytesPerRow: pxSize * 4, space: cs,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
                ) else { continue }
                let s = CGFloat(pxSize)
                let sc = s / 32.0
                let col = NSColor(calibratedRed: CGFloat(cr), green: CGFloat(cg), blue: CGFloat(cb), alpha: 0.96)
                let haloCol = NSColor(calibratedRed: CGFloat(cr), green: CGFloat(cg), blue: CGFloat(cb), alpha: isDarkUI ? 0.55 : 0.34).cgColor

                // Soft mist dot on upper-left
                ctx.saveGState()
                let dotCenter = CGPoint(x: s * 0.40, y: s * 0.56)
                let dotGrad = CGGradient(colorsSpace: cs, colors: [
                    NSColor(calibratedRed: CGFloat(isDarkUI ? min(1, cr + 0.35) : cr), green: CGFloat(isDarkUI ? min(1, cg + 0.35) : cg), blue: CGFloat(isDarkUI ? min(1, cb + 0.35) : cb), alpha: 0.95).cgColor,
                    col.withAlphaComponent(0.45).cgColor,
                    col.withAlphaComponent(0.0).cgColor,
                ] as CFArray, locations: [0, 0.42, 1.0])!
                ctx.drawRadialGradient(dotGrad, startCenter: dotCenter, startRadius: 0, endCenter: dotCenter, endRadius: 8.2 * sc, options: [])
                ctx.restoreGState()

                // Crisp rounded '?' nestled cleanly at bottom-right
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
                ctx.saveGState()
                ctx.setShadow(offset: .zero, blur: 2.5 * sc, color: haloCol)
                let qFont = NSFont.systemFont(ofSize: 13.5 * sc, weight: .semibold)
                let qAttr = NSAttributedString(string: "?", attributes: [.font: qFont, .foregroundColor: col])
                qAttr.draw(at: NSPoint(x: s * 0.54, y: s * 0.14))
                ctx.restoreGState()
                NSGraphicsContext.restoreGraphicsState()

                if let img = ctx.makeImage() { out.append(img) }
            }
            return out.isEmpty ? arrowImgs : out
        }
        let helpImgs = makeHelpImgs()

        let mapping: [(String, [CGImage], Int)] = [
            ("com.apple.coregraphics.Arrow", arrowImgs, dotPts),
            ("com.apple.coregraphics.ArrowS", arrowImgs, dotPts),
            ("com.apple.coregraphics.ArrowCtx", arrowImgs, dotPts),
            ("com.apple.coregraphics.Alias", arrowImgs, dotPts),
            ("com.apple.coregraphics.Copy", copyImgs, utilPts),
            ("com.apple.coregraphics.Move", moveImgs, utilPts),
            ("com.apple.cursor.0",  arrowImgs, dotPts),
            ("com.apple.cursor.1",  arrowImgs, dotPts),
            ("com.apple.cursor.2",  arrowImgs, dotPts),
            ("com.apple.cursor.6",  arrowImgs, dotPts),
            ("com.apple.cursor.9",  arrowImgs, dotPts),
            ("com.apple.cursor.10", arrowImgs, dotPts),
            ("com.apple.cursor.14", arrowImgs, dotPts),
            ("com.apple.cursor.15", arrowImgs, dotPts),
            ("com.apple.cursor.16", arrowImgs, dotPts),
            ("com.apple.cursor.24", arrowImgs, dotPts),
            ("com.apple.cursor.25", arrowImgs, dotPts),
            ("com.apple.cursor.40", helpImgs, utilPts),
            ("com.apple.cursor.42", zoomInImgs, utilPts),
            ("com.apple.cursor.43", zoomOutImgs, utilPts),
            ("com.apple.coregraphics.PointingHand", pointingImgs, dotPts),
            ("com.apple.cursor.13", pointingImgs, dotPts),
            ("com.apple.coregraphics.IBeam", ibeamImgs, ibPts),
            ("com.apple.coregraphics.IBeamS", ibeamImgs, ibPts),
            ("com.apple.coregraphics.IBeamXOR", ibeamImgs, ibPts),
            ("com.apple.coregraphics.IBeamXORS", ibeamImgs, ibPts),
            ("com.apple.cursor.26", ibeamVertImgs, ibPts),
            ("com.apple.cursor.11", closedHandImgs, handPts),
            ("com.apple.cursor.12", openHandImgs, handPts),
            ("com.apple.cursor.3",  notAllowedImgs, utilPts),
            ("com.apple.cursor.4",  waitImgs, utilPts),
            ("com.apple.coregraphics.Wait", waitImgs, utilPts),
            ("com.apple.cursor.5",  copyImgs, utilPts),
            ("com.apple.cursor.7",  crosshairImgs, utilPts),
            ("com.apple.cursor.8",  crosshairImgs, utilPts),
            ("com.apple.cursor.20", crosshairImgs, utilPts),
            ("com.apple.cursor.41", crosshairImgs, utilPts),
            // Exact Apple-verified _coreCursorType IDs for all 4 resize axes!
            // Horizontal (↔): 17, 18, 19, 27 (East), 28 (EastWest), 38 (West)
            ("com.apple.cursor.17", resizeWEImgs, utilPts),
            ("com.apple.cursor.18", resizeWEImgs, utilPts),
            ("com.apple.cursor.19", resizeWEImgs, utilPts),
            ("com.apple.cursor.27", resizeWEImgs, utilPts),
            ("com.apple.cursor.28", resizeWEImgs, utilPts),
            ("com.apple.cursor.38", resizeWEImgs, utilPts),
            // Vertical (↕): 21, 22, 23, 31 (North), 32 (NorthSouth), 36 (South)
            ("com.apple.cursor.21", resizeNSImgs, utilPts),
            ("com.apple.cursor.22", resizeNSImgs, utilPts),
            ("com.apple.cursor.23", resizeNSImgs, utilPts),
            ("com.apple.cursor.31", resizeNSImgs, utilPts),
            ("com.apple.cursor.32", resizeNSImgs, utilPts),
            ("com.apple.cursor.36", resizeNSImgs, utilPts),
            // Diagonal NW-SE (⤢): 33 (NW), 34 (NW-SE), 35 (SE)
            ("com.apple.cursor.33", resizeNWSEImgs, utilPts),
            ("com.apple.cursor.34", resizeNWSEImgs, utilPts),
            ("com.apple.cursor.35", resizeNWSEImgs, utilPts),
            // Diagonal NE-SW (⤡): 29 (NE), 30 (NE-SW, bottom-left / top-right!), 37 (SW)
            ("com.apple.cursor.29", resizeNESWImgs, utilPts),
            ("com.apple.cursor.30", resizeNESWImgs, utilPts),
            ("com.apple.cursor.37", resizeNESWImgs, utilPts),
            ("com.apple.cursor.39", moveImgs, utilPts),
        ]

        let cid = getMainConn()
        var okCount = 0
        for (key, imgs, pts) in mapping {
            guard !imgs.isEmpty else { continue }
            let pD = Double(pts)
            let size = CGSize(width: pts, height: pts)
            let hot = CGPoint(x: pD * 0.5, y: pD * 0.5)
            let bounds = CGRect(x: hot.x, y: hot.y, width: pD, height: pD)
            var seed: Int32 = 0
            let err = key.withCString { cName in
                registerFn(cid, cName, true, true, 1, imgs as CFArray, size, hot, &seed, bounds, 1.0, 0)
            }
            if err == 0 { okCount += 1 }
        }

        isApplied = okCount > 0
        return isApplied
    }

    /// Loads a genuine immutable macOS built-in cursor PDF from HIServices.framework (including frameCount/delay).
    private func loadSystemPDFCursor(folder: String) -> ([CGImage], CGSize, CGPoint, Int, Double)? {
        let base = "/System/Library/Frameworks/ApplicationServices.framework/Versions/A/Frameworks/HIServices.framework/Versions/A/Resources/cursors/\(folder)"
        let pdfURL = URL(fileURLWithPath: "\(base)/cursor.pdf")
        let plistURL = URL(fileURLWithPath: "\(base)/info.plist")
        guard let img = NSImage(contentsOf: pdfURL) else { return nil }

        let size = img.size
        var hot = CGPoint(x: size.width * 0.5, y: size.height * 0.5)
        var frames = 1
        var delay = 1.0
        if let data = try? Data(contentsOf: plistURL),
           let info = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any] {
            let hx = (info["hotx"] as? Double) ?? Double(hot.x)
            let hy = (info["hoty"] as? Double) ?? Double(hot.y)
            hot = CGPoint(x: hx, y: hy)
            if let f = info["frames"] as? Int, f > 1 { frames = f }
            if let d = info["delay"] as? Double, d > 0 { delay = d }
        }

        let frameSize = CGSize(width: size.width, height: size.height / CGFloat(frames))
        var out: [CGImage] = []
        for scale in [1.0, 2.0] {
            let w = max(1, Int(round(size.width * scale)))
            let h = max(1, Int(round(size.height * scale)))
            let colorSpace = CGColorSpaceCreateDeviceRGB()
            let bitmapInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
            if let ctx = CGContext(
                data: nil, width: w, height: h, bitsPerComponent: 8,
                bytesPerRow: w * 4, space: colorSpace, bitmapInfo: bitmapInfo.rawValue
            ) {
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
                ctx.scaleBy(x: scale, y: scale)
                img.draw(in: NSRect(origin: .zero, size: size), from: .zero, operation: .sourceOver, fraction: 1.0)
                NSGraphicsContext.restoreGraphicsState()
                if let cg = ctx.makeImage() { out.append(cg) }
            }
        }
        return out.isEmpty ? nil : (out, frameSize, hot, frames, delay)
    }

    /// Renders a crisp Retina macOS classic black arrow with white outline (never polluted by WindowServer cache).
    private func makeClassicMacArrow() -> ([CGImage], CGSize, CGPoint, Int, Double) {
        let size = CGSize(width: 24, height: 24)
        let hot = CGPoint(x: 4, y: 3)
        var out: [CGImage] = []

        for scale in [1.0, 2.0] {
            let w = Int(size.width * scale)
            let h = Int(size.height * scale)
            let colorSpace = CGColorSpaceCreateDeviceRGB()
            let bitmapInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
            guard let ctx = CGContext(
                data: nil, width: w, height: h, bitsPerComponent: 8,
                bytesPerRow: w * 4, space: colorSpace, bitmapInfo: bitmapInfo.rawValue
            ) else { continue }

            // Flip Y so coordinates match top-left cursor space
            ctx.translateBy(x: 0, y: CGFloat(h))
            ctx.scaleBy(x: scale, y: -scale)

            let path = CGMutablePath()
            // Authentic Apple macOS arrow proportions (pointing up-left ↖, tip at (4, 3))
            path.move(to: CGPoint(x: 4.0, y: 2.5))
            path.addLine(to: CGPoint(x: 4.0, y: 17.6))
            path.addLine(to: CGPoint(x: 7.5, y: 14.2))
            path.addLine(to: CGPoint(x: 10.0, y: 19.6))
            path.addLine(to: CGPoint(x: 12.1, y: 18.6))
            path.addLine(to: CGPoint(x: 9.6, y: 13.2))
            path.addLine(to: CGPoint(x: 14.6, y: 13.0))
            path.closeSubpath()

            // Soft macOS drop shadow
            ctx.saveGState()
            ctx.setShadow(offset: CGSize(width: 0, height: -1.0), blur: 1.6, color: CGColor(gray: 0, alpha: 0.35))
            ctx.setStrokeColor(CGColor(gray: 1.0, alpha: 1.0))
            ctx.setLineWidth(2.2)
            ctx.setLineJoin(.round)
            ctx.addPath(path)
            ctx.strokePath()
            ctx.restoreGState()

            // Crisp black arrow fill + white rim
            ctx.setFillColor(CGColor(gray: 0.0, alpha: 1.0))
            ctx.addPath(path)
            ctx.fillPath()

            if let cg = ctx.makeImage() { out.append(cg) }
        }
        return (out, size, hot, 1, 1.0)
    }

    /// Restores all genuine macOS system cursors cleanly into WindowServer.
    func restoreDefaults() {
        guard let getMainConn = loadSymbol("CGSMainConnectionID", as: CGSMainConnectionIDFn.self),
              let registerFn = loadSymbol("CGSRegisterCursorWithImages", as: CGSRegisterCursorWithImagesFn.self) else {
            return
        }
        let cid = getMainConn()

        let arrow = makeClassicMacArrow()
        func loadSys(_ name: String) -> ([CGImage], CGSize, CGPoint, Int, Double) {
            return loadSystemPDFCursor(folder: "macos27/\(name)")
                ?? loadSystemPDFCursor(folder: name)
                ?? arrow
        }

        let pointing = loadSys("pointinghand")
        let ibeam = loadSys("ibeamhorizontal")
        let ibeamVertLayout = loadSys("ibeamvertical")
        let closedHand = loadSys("closedhand")
        let openHand = loadSys("openhand")
        let notAllowed = loadSys("notallowed")
        let busy = loadSys("busybutclickable")
        let copyCur = loadSys("copy")
        let crossCur = loadSys("cross")
        let moveCur = loadSys("move")

        let defaults: [(String, ([CGImage], CGSize, CGPoint, Int, Double))] = [
            ("com.apple.coregraphics.Arrow", arrow),
            ("com.apple.coregraphics.ArrowS", arrow),
            ("com.apple.coregraphics.ArrowCtx", loadSys("contextualmenu")),
            ("com.apple.coregraphics.Alias", loadSys("makealias")),
            ("com.apple.coregraphics.Copy", copyCur),
            ("com.apple.coregraphics.Move", moveCur),
            ("com.apple.cursor.0",  arrow),
            ("com.apple.cursor.1",  arrow),
            ("com.apple.cursor.2",  loadSys("makealias")),
            ("com.apple.cursor.6",  arrow),
            ("com.apple.cursor.9",  arrow),
            ("com.apple.cursor.10", arrow),
            ("com.apple.cursor.14", arrow),
            ("com.apple.cursor.15", arrow),
            ("com.apple.cursor.16", arrow),
            ("com.apple.cursor.20", crossCur),
            ("com.apple.cursor.24", loadSys("contextualmenu")),
            ("com.apple.cursor.25", arrow),
            ("com.apple.cursor.40", loadSys("help")),
            ("com.apple.cursor.41", loadSys("cell")),
            ("com.apple.cursor.42", loadSys("zoomin")),
            ("com.apple.cursor.43", loadSys("zoomout")),
            ("com.apple.coregraphics.PointingHand", pointing),
            ("com.apple.cursor.13", pointing),
            ("com.apple.coregraphics.IBeam", ibeam),
            ("com.apple.coregraphics.IBeamS", ibeam),
            ("com.apple.coregraphics.IBeamXOR", ibeam),
            ("com.apple.coregraphics.IBeamXORS", ibeam),
            ("com.apple.cursor.26", ibeamVertLayout),
            ("com.apple.cursor.11", closedHand),
            ("com.apple.cursor.12", openHand),
            ("com.apple.cursor.3",  notAllowed),
            ("com.apple.cursor.4",  busy),
            ("com.apple.coregraphics.Wait", busy),
            ("com.apple.cursor.5",  copyCur),
            ("com.apple.cursor.7",  crossCur),
            ("com.apple.cursor.8",  crossCur),
            ("com.apple.cursor.17", loadSys("resizeleft")),
            ("com.apple.cursor.18", loadSys("resizeright")),
            ("com.apple.cursor.19", loadSys("resizeleftright")),
            ("com.apple.cursor.21", loadSys("resizeup")),
            ("com.apple.cursor.22", loadSys("resizedown")),
            ("com.apple.cursor.23", loadSys("resizeupdown")),
            ("com.apple.cursor.27", loadSys("resizeeast")),
            ("com.apple.cursor.28", loadSys("resizeeastwest")),
            ("com.apple.cursor.29", loadSys("resizenortheast")),
            ("com.apple.cursor.30", loadSys("resizenortheastsouthwest")),
            ("com.apple.cursor.31", loadSys("resizenorth")),
            ("com.apple.cursor.32", loadSys("resizenorthsouth")),
            ("com.apple.cursor.33", loadSys("resizenorthwest")),
            ("com.apple.cursor.34", loadSys("resizenorthwestsoutheast")),
            ("com.apple.cursor.35", loadSys("resizesoutheast")),
            ("com.apple.cursor.36", loadSys("resizesouth")),
            ("com.apple.cursor.37", loadSys("resizesouthwest")),
            ("com.apple.cursor.38", loadSys("resizewest")),
            ("com.apple.cursor.39", moveCur),
        ]

        for (key, (imgs, size, hot, frames, delay)) in defaults {
            guard !imgs.isEmpty else { continue }
            var seed: Int32 = 0
            let bounds = CGRect(x: hot.x, y: hot.y, width: size.width, height: size.height)
            _ = key.withCString { cName in
                registerFn(cid, cName, true, true, UInt(frames), imgs as CFArray, size, hot, &seed, bounds, delay, 0)
            }
        }

        if idleDotHidden {
            CGDisplayShowCursor(CGMainDisplayID())
            idleDotHidden = false
        }
        NSCursor.arrow.set()
        isApplied = false
    }
}

/// Custom URL scheme handler so ES Modules load cleanly in WKWebView without CORS or local ports.
final class LocalAssetSchemeHandler: NSObject, WKURLSchemeHandler {
    let webRoot: URL

    init(webRoot: URL) {
        self.webRoot = webRoot
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(NSError(domain: "Papillon", code: 400))
            return
        }
        var relPath = url.path
        if relPath.hasPrefix("/") { relPath.removeFirst() }
        if relPath.isEmpty { relPath = "overlay.html" }

        let fileURL = webRoot.appendingPathComponent(relPath).standardizedFileURL
        guard fileURL.path.hasPrefix(webRoot.standardizedFileURL.path),
              let data = try? Data(contentsOf: fileURL) else {
            urlSchemeTask.didFailWithError(NSError(domain: "Papillon", code: 404))
            return
        }

        let mimeType: String
        switch fileURL.pathExtension.lowercased() {
        case "html": mimeType = "text/html"
        case "js", "mjs": mimeType = "application/javascript"
        case "css": mimeType = "text/css"
        case "json": mimeType = "application/json"
        case "svg": mimeType = "image/svg+xml"
        default: mimeType = "application/octet-stream"
        }

        let headers: [String: String] = [
            "Content-Type": "\(mimeType); charset=utf-8",
            "Content-Length": "\(data.count)",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        ]

        let response = HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) ?? URLResponse(
            url: url,
            mimeType: mimeType,
            expectedContentLength: data.count,
            textEncodingName: "utf-8"
        )
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}

struct SpeciesMeta {
    let id: String
    let name: String
    let accentHex: String
    let jsonObj: [String: Any]
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private var overlayWindow: NSWindow!
    private var webView: WKWebView!
    private var settingsWindow: NSWindow?
    private var settingsWebView: WKWebView?
    private var statusItem: NSStatusItem!
    private var activeScreen: NSScreen?
    private var mouseTimer: Timer?
    private var globalMonitors: [Any] = []

    private var webLoaded = false
    private var speciesList: [SpeciesMeta] = []
    private var currentSpeciesId = "helena"
    private var currentArtStyle = "natural"
    private var currentScale: Double = 1.05
    private var currentFollowSpeed: Double = 1.0
    private var currentDotScale: Double = 1.0
    private var currentIBeamScale: Double = 1.0
    private var currentUtilScale: Double = 1.0
    private var currentRestDelay: Double = 5.0
    private var pollenEnabled = true
    private var softCapeEnabled = true
    private var isPaused = false
    private let capeManager = SystemCapeManager()
    private var dotUpdateWorkItem: DispatchWorkItem?

    private var currentAccentHex: String {
        speciesList.first(where: { $0.id == currentSpeciesId })?.accentHex ?? "#3464b8"
    }

    private var userSpeciesDir: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        return base.appendingPathComponent("Papillon/species", isDirectory: true)
    }

    private var bundledWebRoot: URL {
        if let res = Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true),
           FileManager.default.fileExists(atPath: res.path) {
            return res
        }
        return URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        if let iconURL = Bundle.main.url(forResource: "AppIcon", withExtension: "icns"),
           let appIcon = NSImage(contentsOf: iconURL) {
            NSApp.applicationIconImage = appIcon
        }
        loadSavedPrefs()
        ensureUserSpeciesFolder()
        loadAllSpecies()
        setupOverlayWindow()
        DispatchQueue.main.asyncAfter(deadline: .now() + 4.0) { [weak self] in
            self?.checkForUpdates(interactive: false)
        }
        syncSoftCapeState()
        setupMenuBar()
        startEventTracking()
        syncAppearance()

        let wsCenter = NSWorkspace.shared.notificationCenter
        wsCenter.addObserver(
            self,
            selector: #selector(handleActiveAppChange),
            name: NSWorkspace.didActivateApplicationNotification,
            object: nil
        )
        wsCenter.addObserver(
            self,
            selector: #selector(handleWorkspaceWakeOrSpaceChange),
            name: NSWorkspace.activeSpaceDidChangeNotification,
            object: nil
        )
        wsCenter.addObserver(
            self,
            selector: #selector(handleWorkspaceWakeOrSpaceChange),
            name: NSWorkspace.didWakeNotification,
            object: nil
        )
        DistributedNotificationCenter.default().addObserver(
            self,
            selector: #selector(handleSystemThemeChanged),
            name: Notification.Name("AppleInterfaceThemeChangedNotification"),
            object: nil
        )
    }

    @objc private func handleSystemThemeChanged() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) { [weak self] in
            self?.syncAppearance()
            self?.syncSoftCapeState()
        }
    }

    private func loadSavedPrefs() {
        let d = UserDefaults.standard
        if let sp = d.string(forKey: "species") { currentSpeciesId = sp }
        if let st = d.string(forKey: "artStyle") { currentArtStyle = st }
        if d.object(forKey: "scale") != nil { currentScale = d.double(forKey: "scale") }
        if d.object(forKey: "followSpeed") != nil { currentFollowSpeed = d.double(forKey: "followSpeed") }
        if d.object(forKey: "dotScale") != nil { currentDotScale = d.double(forKey: "dotScale") }
        if d.object(forKey: "ibeamScale") != nil { currentIBeamScale = d.double(forKey: "ibeamScale") }
        if d.object(forKey: "utilScale") != nil { currentUtilScale = d.double(forKey: "utilScale") }
        if d.object(forKey: "restDelay") != nil { currentRestDelay = d.double(forKey: "restDelay") }
        if d.object(forKey: "pollen") != nil { pollenEnabled = d.bool(forKey: "pollen") }
        if d.object(forKey: "softCape") != nil { softCapeEnabled = d.bool(forKey: "softCape") }
    }

    private func savePrefs() {
        let d = UserDefaults.standard
        d.set(currentSpeciesId, forKey: "species")
        d.set(currentArtStyle, forKey: "artStyle")
        d.set(currentScale, forKey: "scale")
        d.set(currentFollowSpeed, forKey: "followSpeed")
        d.set(currentDotScale, forKey: "dotScale")
        d.set(currentIBeamScale, forKey: "ibeamScale")
        d.set(currentUtilScale, forKey: "utilScale")
        d.set(currentRestDelay, forKey: "restDelay")
        d.set(pollenEnabled, forKey: "pollen")
        d.set(softCapeEnabled, forKey: "softCape")
    }

    func applicationWillTerminate(_ notification: Notification) {
        capeManager.restoreDefaults()
    }

    @objc private func handleActiveAppChange() {
        overlayWindow.orderFrontRegardless()
    }

    @objc private func handleWorkspaceWakeOrSpaceChange() {
        overlayWindow.orderFrontRegardless()
        if softCapeEnabled && !isPaused {
            _ = capeManager.applySoftCursors(hexColor: currentAccentHex, dotScale: currentDotScale, ibeamScale: currentIBeamScale, utilScale: currentUtilScale)
        }
    }

    private func syncSoftCapeState() {
        if softCapeEnabled && !isPaused {
            _ = capeManager.applySoftCursors(hexColor: currentAccentHex, dotScale: currentDotScale, ibeamScale: currentIBeamScale, utilScale: currentUtilScale)
        } else {
            capeManager.restoreDefaults()
        }
    }

    private func ensureUserSpeciesFolder() {
        try? FileManager.default.createDirectory(at: userSpeciesDir, withIntermediateDirectories: true)
        let readmeDst = userSpeciesDir.appendingPathComponent("README.md")
        let readmeSrc = bundledWebRoot.appendingPathComponent("species/README.md")
        if !FileManager.default.fileExists(atPath: readmeDst.path),
           FileManager.default.fileExists(atPath: readmeSrc.path) {
            try? FileManager.default.copyItem(at: readmeSrc, to: readmeDst)
        }
    }

    private func loadAllSpecies() {
        var byId: [String: SpeciesMeta] = [:]
        var orderedIds: [String] = []

        func scanFolder(_ dir: URL) {
            guard let files = try? FileManager.default.contentsOfDirectory(
                at: dir,
                includingPropertiesForKeys: nil
            ) else { return }

            for file in files.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
                guard file.pathExtension.lowercased() == "json",
                      file.lastPathComponent != "manifest.json",
                      let data = try? Data(contentsOf: file),
                      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let id = obj["id"] as? String,
                      let name = obj["name"] as? String else { continue }
                let accent = (obj["accent"] as? String) ?? (obj["swatch"] as? String) ?? "#3464b8"
                if byId[id] == nil { orderedIds.append(id) }
                byId[id] = SpeciesMeta(id: id, name: name, accentHex: accent, jsonObj: obj)
            }
        }

        scanFolder(bundledWebRoot.appendingPathComponent("species"))

        let preferred = [
            "helena", "glasswing", "pireta", "kallima", "kallima_leaf", "peacock",
            "luna", "hecuba", "alexandrae", "euploea", "monarch",
        ]
        let sortedIds = preferred.filter { byId[$0] != nil } + orderedIds.filter { !preferred.contains($0) }
        speciesList = sortedIds.compactMap { byId[$0] }
        if !speciesList.contains(where: { $0.id == currentSpeciesId }), let first = speciesList.first {
            currentSpeciesId = first.id
        }
    }

    private func setupOverlayWindow() {
        let screen = NSScreen.main ?? NSScreen.screens.first!
        activeScreen = screen

        overlayWindow = NSWindow(
            contentRect: screen.frame,
            styleMask: [.borderless],
            backing: .buffered,
            defer: false
        )
        overlayWindow.isOpaque = false
        overlayWindow.backgroundColor = .clear
        overlayWindow.hasShadow = false
        overlayWindow.ignoresMouseEvents = true
        let cursorLevel = Int(CGWindowLevelForKey(.cursorWindow))
        overlayWindow.level = NSWindow.Level(rawValue: cursorLevel)
        overlayWindow.collectionBehavior = [
            .canJoinAllSpaces,
            .fullScreenAuxiliary,
            .stationary,
            .ignoresCycle,
        ]

        let config = WKWebViewConfiguration()
        let handler = LocalAssetSchemeHandler(webRoot: bundledWebRoot)
        config.setURLSchemeHandler(handler, forURLScheme: "papillon")
        config.userContentController.add(self, name: "papillonOverlayReady")
        config.userContentController.add(self, name: "papillonRestState")

        webView = WKWebView(frame: overlayWindow.contentView!.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        overlayWindow.contentView?.addSubview(webView)
        overlayWindow.orderFrontRegardless()

        if let url = URL(string: "papillon://app/overlay.html") {
            webView.load(URLRequest(url: url))
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === self.settingsWebView {
            pushStateToSettingsWindow()
            return
        }
        webLoaded = true
        syncOverlayBridgeState()
    }

    private func syncOverlayBridgeState() {
        guard webLoaded else { return }
        pushSpeciesToWeb()
        evalJS("window.PapillonBridge?.setSpecies(\(jsString(currentSpeciesId)));")
        evalJS("window.PapillonBridge?.setArtStyle(\(jsString(currentArtStyle)));")
        evalJS("window.PapillonBridge?.setScale(\(currentScale));")
        evalJS("window.PapillonBridge?.setFollowSpeed(\(currentFollowSpeed));")
        evalJS("window.PapillonBridge?.setDotScale(\(currentDotScale));")
        evalJS("window.PapillonBridge?.setIBeamScale(\(currentIBeamScale));")
        evalJS("window.PapillonBridge?.setRestDelay(\(currentRestDelay));")
        evalJS("window.PapillonBridge?.setPollen(\(pollenEnabled ? "true" : "false"));")
        evalJS("window.PapillonBridge?.setMistDot(false);")
        syncAppearance()
    }

    private func pushSpeciesToWeb() {
        guard webLoaded, !speciesList.isEmpty else { return }
        let rawList = speciesList.map { $0.jsonObj }
        if let data = try? JSONSerialization.data(withJSONObject: rawList),
           let json = String(data: data, encoding: .utf8) {
            evalJS("window.PapillonBridge?.loadCustomSpecies(\(json));")
        }
    }

    private func syncAppearance() {
        let isDark = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        evalJS("window.PapillonBridge?.setDarkMode(\(isDark ? "true" : "false"));")
    }

    private func setupMenuBar() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        updateStatusBarIcon()
        rebuildMenu()
    }

    /// Renders a crisp Retina 18×18pt menu bar icon directly from the active butterfly species'
    /// real wing silhouettes and dorsal colors! Dims gracefully when paused.
    private func updateStatusBarIcon() {
        guard let button = statusItem?.button else { return }
        button.title = ""
        button.toolTip = "Papillon · \(speciesList.first(where: { $0.id == currentSpeciesId })?.name ?? "蝴蝶指针")"

        guard let sp = speciesList.first(where: { $0.id == currentSpeciesId }) else { return }
        button.image = renderMenuBarButterflyIcon(species: sp.jsonObj, dimmed: isPaused)
        button.image?.isTemplate = false
    }

    private func parseColorHex(_ hex: String?, fallback: NSColor) -> NSColor {
        guard let hex = hex else { return fallback }
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var val: UInt64 = 0
        guard cleaned.count == 6, Scanner(string: cleaned).scanHexInt64(&val) else { return fallback }
        return NSColor(
            calibratedRed: CGFloat((val >> 16) & 0xFF) / 255.0,
            green: CGFloat((val >> 8) & 0xFF) / 255.0,
            blue: CGFloat(val & 0xFF) / 255.0,
            alpha: 1.0
        )
    }

    /// Renders an elegant, crisp side-profile butterfly at 18×18pt,
    /// accurately reflecting each species (including translucent glass wings for Greta oto & Pireta,
    /// and true folded autumn-leaf disguise with leaf midrib for Kallima inachus!).
    private func renderMenuBarButterflyIcon(species: [String: Any], dimmed: Bool) -> NSImage {
        let ptSize = NSSize(width: 18, height: 18)
        let img = NSImage(size: ptSize)
        img.lockFocus()

        guard let ctx = NSGraphicsContext.current?.cgContext else {
            img.unlockFocus()
            return img
        }

        ctx.setAlpha(dimmed ? 0.42 : 1.0)
        // Flip Y so coordinates run top-left (0,0) -> bottom-right (18,18)
        ctx.translateBy(x: 0, y: 18)
        ctx.scaleBy(x: 1, y: -1)

        let spId = (species["id"] as? String) ?? ""
        let dorsal = species["dorsal"] as? [String: Any]
        let cInner = parseColorHex(dorsal?["inner"] as? String, fallback: .systemBlue)
        let cMid   = parseColorHex(dorsal?["mid"] as? String, fallback: .systemBlue)
        let cBase  = parseColorHex(dorsal?["base"] as? String, fallback: .blue)
        let bodyDict = species["body"] as? [String: Any]
        let cBody  = parseColorHex(bodyDict?["thorax"] as? String, fallback: .labelColor)
        let colorSpace = CGColorSpaceCreateDeviceRGB()

        let hasTail = ["luna", "kallima", "kallima_leaf"].contains(spId)

        // 1. Back (far) wing silhouette
        let backWing = CGMutablePath()
        backWing.move(to: CGPoint(x: 6.4, y: 10.6))
        backWing.addCurve(to: CGPoint(x: 7.4, y: 2.8), control1: CGPoint(x: 5.5, y: 6.6), control2: CGPoint(x: 5.8, y: 3.2))
        backWing.addCurve(to: CGPoint(x: 12.2, y: 5.8), control1: CGPoint(x: 9.0, y: 2.4), control2: CGPoint(x: 11.4, y: 4.0))
        backWing.addCurve(to: CGPoint(x: 14.0, y: 10.5), control1: CGPoint(x: 13.6, y: 5.4), control2: CGPoint(x: 14.6, y: 8.2))
        if hasTail {
            backWing.addCurve(to: CGPoint(x: 15.6, y: 13.4), control1: CGPoint(x: 14.2, y: 11.8), control2: CGPoint(x: 15.4, y: 12.4))
            backWing.addCurve(to: CGPoint(x: 12.2, y: 12.4), control1: CGPoint(x: 15.2, y: 14.2), control2: CGPoint(x: 13.6, y: 13.2))
        } else {
            backWing.addCurve(to: CGPoint(x: 11.8, y: 12.6), control1: CGPoint(x: 13.8, y: 12.0), control2: CGPoint(x: 13.0, y: 12.8))
        }
        backWing.closeSubpath()

        // 2. Front (near) wing silhouette
        let frontWing = CGMutablePath()
        frontWing.move(to: CGPoint(x: 6.6, y: 11.0))
        frontWing.addCurve(to: CGPoint(x: 12.4, y: 3.1), control1: CGPoint(x: 7.4, y: 6.8), control2: CGPoint(x: 10.4, y: 2.8))
        frontWing.addCurve(to: CGPoint(x: 11.8, y: 9.6), control1: CGPoint(x: 13.8, y: 3.3), control2: CGPoint(x: 13.4, y: 7.4))
        frontWing.addCurve(to: CGPoint(x: 13.2, y: 13.5), control1: CGPoint(x: 13.2, y: 10.2), control2: CGPoint(x: 13.8, y: 12.2))
        if hasTail {
            frontWing.addCurve(to: CGPoint(x: 14.9, y: 15.6), control1: CGPoint(x: 13.8, y: 14.5), control2: CGPoint(x: 15.0, y: 14.9))
            frontWing.addCurve(to: CGPoint(x: 11.6, y: 14.4), control1: CGPoint(x: 14.3, y: 16.3), control2: CGPoint(x: 12.8, y: 15.2))
        }
        frontWing.addCurve(to: CGPoint(x: 6.6, y: 11.0), control1: CGPoint(x: 10.0, y: 15.0), control2: CGPoint(x: 7.6, y: 13.6))
        frontWing.closeSubpath()

        if spId == "glasswing" {
            // Special case 2: 宽纹黑脉绡蝶 — crystal-clear glass pane + burnt-orange/espresso rim + white apex slash
            ctx.setFillColor(NSColor(calibratedRed: 0.88, green: 0.96, blue: 1.0, alpha: 0.22).cgColor)
            ctx.addPath(backWing); ctx.fillPath()
            ctx.setStrokeColor(NSColor(calibratedRed: 0.55, green: 0.24, blue: 0.08, alpha: 0.72).cgColor)
            ctx.setLineWidth(0.9)
            ctx.addPath(backWing); ctx.strokePath()

            ctx.setFillColor(NSColor(calibratedRed: 0.92, green: 0.97, blue: 1.0, alpha: 0.26).cgColor)
            ctx.addPath(frontWing); ctx.fillPath()

            // Crisp dark-espresso + burnt-copper wing border
            ctx.saveGState()
            ctx.addPath(frontWing)
            ctx.clip()
            // White oblique slash near forewing tip
            ctx.setStrokeColor(NSColor(calibratedWhite: 1.0, alpha: 0.92).cgColor)
            ctx.setLineWidth(1.5)
            ctx.setLineCap(.round)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 10.2, y: 4.4))
            ctx.addLine(to: CGPoint(x: 12.4, y: 6.4))
            ctx.strokePath()
            // Burnt-orange hindwing rim accent
            ctx.setFillColor(NSColor(calibratedRed: 0.78, green: 0.32, blue: 0.08, alpha: 0.85).cgColor)
            ctx.fillEllipse(in: CGRect(x: 9.6, y: 11.6, width: 4.4, height: 3.4))
            ctx.restoreGState()

            ctx.setStrokeColor(NSColor(calibratedRed: 0.26, green: 0.14, blue: 0.09, alpha: 0.92).cgColor)
            ctx.setLineWidth(1.2)
            ctx.setLineJoin(.round)
            ctx.addPath(frontWing); ctx.strokePath()
        } else if spId == "pireta" {
            // Special case 3: 玫瑰粉透翅蝶 — translucent crystal upper wing + coral-rose glowing hindwing blush
            ctx.setFillColor(NSColor(calibratedRed: 0.98, green: 0.93, blue: 0.95, alpha: 0.26).cgColor)
            ctx.addPath(backWing); ctx.fillPath()
            ctx.setStrokeColor(NSColor(calibratedRed: 0.65, green: 0.45, blue: 0.52, alpha: 0.55).cgColor)
            ctx.setLineWidth(0.75)
            ctx.addPath(backWing); ctx.strokePath()

            ctx.saveGState()
            ctx.addPath(frontWing)
            ctx.clip()
            // Translucent glass upper + vibrant rose-pink lower blush
            let piretaColors = [
                NSColor(calibratedRed: 1.0, green: 0.97, blue: 0.98, alpha: 0.28).cgColor,
                NSColor(calibratedRed: 0.96, green: 0.46, blue: 0.64, alpha: 0.68).cgColor,
                NSColor(calibratedRed: 0.95, green: 0.28, blue: 0.49, alpha: 0.96).cgColor,
            ] as CFArray
            if let grad = CGGradient(colorsSpace: colorSpace, colors: piretaColors, locations: [0.0, 0.55, 1.0]) {
                ctx.drawLinearGradient(
                    grad,
                    start: CGPoint(x: 11.8, y: 3.4),
                    end: CGPoint(x: 11.2, y: 14.6),
                    options: [.drawsAfterEndLocation]
                )
            }
            // Tiny iconic dark eyespot with white pinpoint
            ctx.setFillColor(NSColor(calibratedRed: 0.16, green: 0.08, blue: 0.12, alpha: 0.92).cgColor)
            ctx.fillEllipse(in: CGRect(x: 10.6, y: 11.2, width: 1.9, height: 1.9))
            ctx.setFillColor(NSColor.white.cgColor)
            ctx.fillEllipse(in: CGRect(x: 11.2, y: 11.8, width: 0.7, height: 0.7))
            ctx.restoreGState()

            ctx.setStrokeColor(NSColor(calibratedRed: 0.82, green: 0.36, blue: 0.52, alpha: 0.78).cgColor)
            ctx.setLineWidth(0.85)
            ctx.setLineJoin(.round)
            ctx.addPath(frontWing); ctx.strokePath()
        } else if spId == "peacock" {
            // Special case 4: 孔雀蛱蝶 — velvety crimson wing + miniature jeweled blue peacock eye
            ctx.setFillColor(NSColor(calibratedRed: 0.42, green: 0.14, blue: 0.10, alpha: 0.85).cgColor)
            ctx.addPath(backWing); ctx.fillPath()

            ctx.saveGState()
            ctx.addPath(frontWing)
            ctx.clip()
            let peacockColors = [
                NSColor(calibratedRed: 0.88, green: 0.24, blue: 0.11, alpha: 1.0).cgColor,
                NSColor(calibratedRed: 0.68, green: 0.14, blue: 0.10, alpha: 1.0).cgColor,
                NSColor(calibratedRed: 0.28, green: 0.20, blue: 0.15, alpha: 1.0).cgColor,
            ] as CFArray
            if let grad = CGGradient(colorsSpace: colorSpace, colors: peacockColors, locations: [0.0, 0.62, 1.0]) {
                ctx.drawLinearGradient(
                    grad,
                    start: CGPoint(x: 7.0, y: 10.5),
                    end: CGPoint(x: 13.5, y: 3.5),
                    options: [.drawsAfterEndLocation]
                )
            }
            // Iconic miniature peacock eye on forewing apex (cream halo -> dark ring -> sapphire blue)
            ctx.setFillColor(NSColor(calibratedRed: 0.96, green: 0.87, blue: 0.58, alpha: 0.95).cgColor)
            ctx.fillEllipse(in: CGRect(x: 9.2, y: 4.5, width: 3.6, height: 3.6))
            ctx.setFillColor(NSColor(calibratedRed: 0.12, green: 0.10, blue: 0.16, alpha: 0.96).cgColor)
            ctx.fillEllipse(in: CGRect(x: 9.8, y: 5.1, width: 2.4, height: 2.4))
            ctx.setFillColor(NSColor(calibratedRed: 0.36, green: 0.66, blue: 1.0, alpha: 1.0).cgColor)
            ctx.fillEllipse(in: CGRect(x: 10.3, y: 5.6, width: 1.4, height: 1.4))
            ctx.restoreGState()

            ctx.setStrokeColor(NSColor(calibratedRed: 0.25, green: 0.16, blue: 0.12, alpha: 0.9).cgColor)
            ctx.setLineWidth(0.7)
            ctx.setLineJoin(.round)
            ctx.addPath(frontWing); ctx.strokePath()
        } else if spId == "kallima" || spId == "kallima_leaf" {
            // 枯叶蝶 / 秋叶枯叶蝶: genuine two-wing side-profile butterfly with autumn-leaf venation!
            if spId == "kallima" {
                // Far wing peeks out with indigo-blue & marigold dorsal flash
                ctx.saveGState()
                ctx.addPath(backWing)
                ctx.clip()
                let dorsalPeek = [
                    NSColor(calibratedRed: 0.14, green: 0.36, blue: 0.72, alpha: 0.92).cgColor,
                    NSColor(calibratedRed: 0.96, green: 0.62, blue: 0.12, alpha: 0.95).cgColor,
                ] as CFArray
                if let g = CGGradient(colorsSpace: colorSpace, colors: dorsalPeek, locations: [0, 1]) {
                    ctx.drawLinearGradient(g, start: CGPoint(x: 6.2, y: 10.5), end: CGPoint(x: 11.2, y: 3.4), options: [.drawsAfterEndLocation])
                }
                ctx.restoreGState()
            } else {
                ctx.setFillColor(NSColor(calibratedRed: 0.48, green: 0.31, blue: 0.16, alpha: 0.85).cgColor)
                ctx.addPath(backWing); ctx.fillPath()
            }

            // Near wing: warm toasted autumn-leaf gradient + delicate leaf midrib
            ctx.saveGState()
            ctx.addPath(frontWing)
            ctx.clip()
            let leafGrad = [
                NSColor(calibratedRed: 0.78, green: 0.58, blue: 0.34, alpha: 1.0).cgColor,
                NSColor(calibratedRed: 0.58, green: 0.39, blue: 0.20, alpha: 1.0).cgColor,
                NSColor(calibratedRed: 0.38, green: 0.24, blue: 0.11, alpha: 1.0).cgColor,
            ] as CFArray
            if let g = CGGradient(colorsSpace: colorSpace, colors: leafGrad, locations: [0, 0.55, 1]) {
                ctx.drawLinearGradient(g, start: CGPoint(x: 6.8, y: 11.2), end: CGPoint(x: 13.4, y: 3.4), options: [.drawsAfterEndLocation])
            }
            ctx.setStrokeColor(NSColor(calibratedRed: 0.24, green: 0.14, blue: 0.06, alpha: 0.85).cgColor)
            ctx.setLineWidth(0.7)
            ctx.setLineCap(.round)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 12.2, y: 3.8))
            ctx.addQuadCurve(to: CGPoint(x: 14.0, y: 14.6), control: CGPoint(x: 9.8, y: 9.8))
            ctx.strokePath()
            ctx.restoreGState()

            ctx.setStrokeColor(NSColor(calibratedRed: 0.28, green: 0.17, blue: 0.08, alpha: 0.88).cgColor)
            ctx.setLineWidth(0.68)
            ctx.setLineJoin(.round)
            ctx.addPath(frontWing); ctx.strokePath()
        } else if spId == "alexandrae" {
            // Special case 5: 亚历山大女王鸟翼蝶 — deep obsidian wing framed by luminous turquoise-cyan bands
            ctx.setFillColor(NSColor(calibratedRed: 0.12, green: 0.36, blue: 0.38, alpha: 0.88).cgColor)
            ctx.addPath(backWing); ctx.fillPath()

            ctx.saveGState()
            ctx.addPath(frontWing)
            ctx.clip()
            let alexColors = [
                NSColor(calibratedRed: 0.48, green: 0.93, blue: 0.80, alpha: 1.0).cgColor,
                NSColor(calibratedRed: 0.28, green: 0.78, blue: 0.88, alpha: 1.0).cgColor,
                NSColor(calibratedRed: 0.08, green: 0.08, blue: 0.10, alpha: 1.0).cgColor,
            ] as CFArray
            if let grad = CGGradient(colorsSpace: colorSpace, colors: alexColors, locations: [0.0, 0.45, 1.0]) {
                ctx.drawLinearGradient(
                    grad,
                    start: CGPoint(x: 11.8, y: 3.4),
                    end: CGPoint(x: 7.6, y: 12.6),
                    options: [.drawsAfterEndLocation]
                )
            }
            // Bold dark velvet center streak
            ctx.setStrokeColor(NSColor(calibratedRed: 0.07, green: 0.06, blue: 0.08, alpha: 0.92).cgColor)
            ctx.setLineWidth(1.8)
            ctx.beginPath()
            ctx.move(to: CGPoint(x: 7.4, y: 10.4))
            ctx.addLine(to: CGPoint(x: 12.2, y: 6.2))
            ctx.strokePath()
            ctx.restoreGState()

            ctx.setStrokeColor(NSColor(calibratedRed: 0.07, green: 0.06, blue: 0.09, alpha: 0.92).cgColor)
            ctx.setLineWidth(0.75)
            ctx.setLineJoin(.round)
            ctx.addPath(frontWing); ctx.strokePath()
        } else {
            // Standard luminous species icon
            ctx.setFillColor(cBase.withAlphaComponent(0.72).cgColor)
            ctx.addPath(backWing)
            ctx.fillPath()

            let gradColors = [cInner.cgColor, cMid.cgColor] as CFArray
            ctx.saveGState()
            ctx.addPath(frontWing)
            ctx.clip()
            if let grad = CGGradient(colorsSpace: colorSpace, colors: gradColors, locations: [0, 1]) {
                ctx.drawLinearGradient(
                    grad,
                    start: CGPoint(x: 6.5, y: 11.5),
                    end: CGPoint(x: 13.5, y: 3.2),
                    options: [.drawsAfterEndLocation]
                )
            }
            ctx.restoreGState()

            // Delicate wing rim so light species stay crisp on light & dark menu bars
            ctx.setStrokeColor(cBase.withAlphaComponent(0.55).cgColor)
            ctx.setLineWidth(0.75)
            ctx.setLineJoin(.round)
            ctx.addPath(frontWing)
            ctx.strokePath()
        }

        // 3. Slender tilted side-profile body & graceful antennae facing upper-left
        ctx.setStrokeColor(cBody.cgColor)
        ctx.setLineCap(.round)
        ctx.setLineWidth(1.5)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 5.7, y: 10.2))
        ctx.addLine(to: CGPoint(x: 8.3, y: 14.8))
        ctx.strokePath()

        // Tiny head dot
        ctx.setFillColor(cBody.cgColor)
        ctx.fillEllipse(in: CGRect(x: 4.7, y: 8.8, width: 1.8, height: 1.8))

        // Two delicate curved antennae
        ctx.setLineWidth(0.75)
        ctx.beginPath()
        ctx.move(to: CGPoint(x: 5.3, y: 9.4))
        ctx.addQuadCurve(to: CGPoint(x: 2.6, y: 6.6), control: CGPoint(x: 4.0, y: 7.4))
        ctx.move(to: CGPoint(x: 5.8, y: 9.1))
        ctx.addQuadCurve(to: CGPoint(x: 4.1, y: 5.8), control: CGPoint(x: 5.1, y: 7.0))
        ctx.strokePath()

        img.unlockFocus()
        return img
    }

    private func rebuildMenu() {
        let menu = NSMenu()

        let prefsItem = NSMenuItem(title: "偏好设置…", action: #selector(openSettingsWindow), keyEquivalent: ",")
        prefsItem.target = self
        menu.addItem(prefsItem)

        let pauseItem = NSMenuItem(title: isPaused ? "恢复" : "暂停", action: #selector(togglePause), keyEquivalent: "p")
        pauseItem.target = self
        menu.addItem(pauseItem)

        menu.addItem(.separator())

        let quitItem = NSMenuItem(title: "退出 Papillon", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    @objc private func openSettingsWindow() {
        // Show Papillon icon in the macOS Dock while Preferences is open so user can easily Cmd+Tab or click Dock to bring it back!
        if NSApp.activationPolicy() != .regular {
            NSApp.setActivationPolicy(.regular)
            if let iconURL = Bundle.main.url(forResource: "AppIcon", withExtension: "icns"),
               let appIcon = NSImage(contentsOf: iconURL) {
                NSApp.applicationIconImage = appIcon
            }
        }
        if let win = settingsWindow {
            NSApp.activate(ignoringOtherApps: true)
            win.makeKeyAndOrderFront(nil)
            pushStateToSettingsWindow()
            return
        }

        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 446, height: 820),
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "Papillon 偏好设置"
        win.isReleasedWhenClosed = false
        win.delegate = self
        win.center()

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalAssetSchemeHandler(webRoot: bundledWebRoot), forURLScheme: "papillon")
        config.userContentController.add(self, name: "papillonSettings")

        let swv = WKWebView(frame: win.contentView!.bounds, configuration: config)
        swv.autoresizingMask = [.width, .height]
        swv.navigationDelegate = self
        win.contentView?.addSubview(swv)

        settingsWindow = win
        settingsWebView = swv

        if let url = URL(string: "papillon://app/settings.html") {
            swv.load(URLRequest(url: url))
        }
        NSApp.activate(ignoringOtherApps: true)
        win.makeKeyAndOrderFront(nil)
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if let win = settingsWindow, win.isVisible {
            NSApp.activate(ignoringOtherApps: true)
            win.makeKeyAndOrderFront(nil)
        }
        return true
    }

    func windowWillClose(_ notification: Notification) {
        if let win = notification.object as? NSWindow, win === settingsWindow {
            // Return to clean menu-bar-only mode (hide Dock icon) once Preferences closes!
            DispatchQueue.main.async { [weak self] in
                NSApp.setActivationPolicy(.accessory)
                self?.overlayWindow.orderFrontRegardless()
            }
        }
    }

    private func pushStateToSettingsWindow() {
        guard let swv = settingsWebView else { return }
        let payload: [String: Any] = [
            "platform": "macos",
            "accent": currentAccentHex,
            "speciesFull": speciesList.map { $0.jsonObj },
            "currentSpeciesId": currentSpeciesId,
            "artStyle": currentArtStyle,
            "scale": currentScale,
            "followSpeed": currentFollowSpeed,
            "dotScale": currentDotScale,
            "ibeamScale": currentIBeamScale,
            "utilScale": currentUtilScale,
            "restDelay": currentRestDelay,
            "softCapeEnabled": softCapeEnabled,
            "pollenEnabled": pollenEnabled,
            "isPaused": isPaused,
            "launchAtLogin": isLaunchAtLoginEnabled(),
            "appVersion": currentAppVersion(),
        ]
        if let data = try? JSONSerialization.data(withJSONObject: payload),
           let json = String(data: data, encoding: .utf8) {
            swv.evaluateJavaScript("window.SettingsBridge?.setState(\(json));", completionHandler: nil)
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "papillonOverlayReady" {
            webLoaded = true
            syncOverlayBridgeState()
            return
        }
        if message.name == "papillonRestState",
           let body = message.body as? [String: Any],
           let resting = body["resting"] as? Bool {
            if softCapeEnabled && !isPaused {
                let isTrueFS = activeScreen.map { isFrontmostAppTrueFullscreen(on: $0) } ?? false
                capeManager.setIdleDotHidden(resting && !isTrueFS)
            }
            return
        }
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }

        switch action {
        case "settingsReady":
            pushStateToSettingsWindow()
        case "setSpecies":
            if let id = body["value"] as? String {
                applySpecies(id)
            }
        case "setArtStyle":
            if let st = body["value"] as? String {
                currentArtStyle = st
                evalJS("window.PapillonBridge?.setArtStyle(\(jsString(st)));")
                savePrefs()
            }
        case "setScale":
            if let v = body["value"] as? Double {
                currentScale = v
                evalJS("window.PapillonBridge?.setScale(\(v));")
                savePrefs()
            }
        case "setFollowSpeed":
            if let v = body["value"] as? Double {
                currentFollowSpeed = v
                evalJS("window.PapillonBridge?.setFollowSpeed(\(v));")
                savePrefs()
            }
        case "setDotScale":
            if let v = body["value"] as? Double {
                currentDotScale = v
                evalJS("window.PapillonBridge?.setDotScale(\(v));")
                savePrefs()
                dotUpdateWorkItem?.cancel()
                let work = DispatchWorkItem { [weak self] in
                    self?.syncSoftCapeState()
                }
                dotUpdateWorkItem = work
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.05, execute: work)
            }
        case "setIBeamScale":
            if let v = body["value"] as? Double {
                currentIBeamScale = v
                evalJS("window.PapillonBridge?.setIBeamScale(\(v));")
                savePrefs()
                dotUpdateWorkItem?.cancel()
                let work = DispatchWorkItem { [weak self] in
                    self?.syncSoftCapeState()
                }
                dotUpdateWorkItem = work
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.05, execute: work)
            }
        case "setUtilScale":
            if let v = body["value"] as? Double {
                currentUtilScale = v
                savePrefs()
                dotUpdateWorkItem?.cancel()
                let work = DispatchWorkItem { [weak self] in
                    self?.syncSoftCapeState()
                }
                dotUpdateWorkItem = work
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.05, execute: work)
            }
        case "setRestDelay":
            if let v = body["value"] as? Double {
                currentRestDelay = v
                evalJS("window.PapillonBridge?.setRestDelay(\(v));")
                if v <= 0 {
                    capeManager.setIdleDotHidden(false)
                }
                savePrefs()
            }
        case "setSoftCape":
            if let v = body["value"] as? Bool {
                softCapeEnabled = v
                syncSoftCapeState()
                savePrefs()
            }
        case "setPollen":
            if let v = body["value"] as? Bool {
                pollenEnabled = v
                evalJS("window.PapillonBridge?.setPollen(\(v ? "true" : "false"));")
                savePrefs()
            }
        case "setPaused":
            if let v = body["value"] as? Bool {
                isPaused = v
                evalJS("window.PapillonBridge?.setPaused(\(v ? "true" : "false"));")
                syncSoftCapeState()
                updateStatusBarIcon()
                rebuildMenu()
            }
        case "setLaunchAtLogin":
            if let v = body["value"] as? Bool {
                setLaunchAtLogin(v)
            }
        case "checkUpdates":
            checkForUpdates(interactive: true)
        case "openFolder":
            openSpeciesFolder()
        case "reloadSpecies":
            reloadSpecies()
        case "resetDefaults":
            currentArtStyle = "natural"
            currentScale = 1.05
            currentFollowSpeed = 1.0
            currentDotScale = 1.0
            currentIBeamScale = 1.0
            currentUtilScale = 1.0
            currentRestDelay = 5.0
            pollenEnabled = true
            softCapeEnabled = true
            isPaused = false
            evalJS("window.PapillonBridge?.setArtStyle(\(jsString(currentArtStyle)));")
            evalJS("window.PapillonBridge?.setScale(\(currentScale));")
            evalJS("window.PapillonBridge?.setFollowSpeed(\(currentFollowSpeed));")
            evalJS("window.PapillonBridge?.setDotScale(\(currentDotScale));")
            evalJS("window.PapillonBridge?.setIBeamScale(\(currentIBeamScale));")
            evalJS("window.PapillonBridge?.setRestDelay(\(currentRestDelay));")
            evalJS("window.PapillonBridge?.setPollen(true);")
            evalJS("window.PapillonBridge?.setPaused(false);")
            syncSoftCapeState()
            updateStatusBarIcon()
            savePrefs()
            rebuildMenu()
            pushStateToSettingsWindow()
        default:
            break
        }
    }

    private func applySpecies(_ id: String) {
        currentSpeciesId = id
        evalJS("window.PapillonBridge?.setSpecies(\(jsString(id)));")
        if softCapeEnabled && !isPaused {
            _ = capeManager.applySoftCursors(hexColor: currentAccentHex, dotScale: currentDotScale, ibeamScale: currentIBeamScale, utilScale: currentUtilScale)
        }
        savePrefs()
        updateStatusBarIcon()
        rebuildMenu()
        pushStateToSettingsWindow()
    }

    @objc private func selectSpecies(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String else { return }
        applySpecies(id)
    }

    @objc private func togglePause() {
        isPaused.toggle()
        evalJS("window.PapillonBridge?.setPaused(\(isPaused ? "true" : "false"));")
        syncSoftCapeState()
        updateStatusBarIcon()
        rebuildMenu()
        pushStateToSettingsWindow()
    }

    @objc private func openSpeciesFolder() {
        NSWorkspace.shared.open(userSpeciesDir)
    }

    @objc private func reloadSpecies() {
        loadAllSpecies()
        pushSpeciesToWeb()
        evalJS("window.PapillonBridge?.setSpecies(\(jsString(currentSpeciesId)));")
        if softCapeEnabled && !isPaused {
            _ = capeManager.applySoftCursors(hexColor: currentAccentHex, dotScale: currentDotScale, ibeamScale: currentIBeamScale, utilScale: currentUtilScale)
        }
        updateStatusBarIcon()
        rebuildMenu()
        pushStateToSettingsWindow()
    }

    @objc private func quitApp() {
        capeManager.restoreDefaults()
        NSApp.terminate(nil)
    }

    private var cursorHiddenByOS = false
    private var visibilityTickCount = 0
    private var lastMouseLoc: NSPoint = .zero
    private var mouseIdleSince: TimeInterval = ProcessInfo.processInfo.systemUptime

    private typealias CGCursorIsVisibleFn = @convention(c) () -> Int32
    private lazy var cgCursorIsVisibleFn: CGCursorIsVisibleFn? = {
        guard let sym = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGCursorIsVisible") else { return nil }
        return unsafeBitCast(sym, to: CGCursorIsVisibleFn.self)
    }()

    private func isFrontmostAppTrueFullscreen(on screen: NSScreen) -> Bool {
        guard let frontApp = NSWorkspace.shared.frontmostApplication else { return false }
        let pid = frontApp.processIdentifier
        guard let winList = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else {
            return false
        }
        let sW = screen.frame.width
        let sH = screen.frame.height
        // Support Notch MacBooks where fullscreen windows may start right below the notch (safeAreaInsets.top ~ 32–38pt)
        let topInset: CGFloat
        if #available(macOS 12.0, *) {
            topInset = max(0, screen.safeAreaInsets.top)
        } else {
            topInset = 0
        }
        for info in winList {
            guard let ownerPid = info[kCGWindowOwnerPID as String] as? pid_t, ownerPid == pid else { continue }
            guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0 else { continue }
            guard let b = info[kCGWindowBounds as String] as? [String: CGFloat] else { continue }
            let y = b["Y"] ?? 999
            let w = b["Width"] ?? 0
            let h = b["Height"] ?? 0
            if w >= sW - 2 {
                // Standard fullscreen covering menu bar OR Notch-MacBook fullscreen filling screen below notch
                if y <= 1.0 && h >= sH - 2 {
                    return true
                }
                if topInset > 0 && y <= topInset + 2.0 && h >= sH - topInset - 4.0 {
                    return true
                }
            }
        }
        return false
    }

    /// Checks whether the FRONTMOST fullscreen app (or its browser media/WebKit helper) currently holds
    /// a macOS `PreventUserIdleDisplaySleep` assertion (i.e. actively playing video, even if muted!).
    /// Strictly ignores background keep-awake utilities like Caffeine / Amphetamine / KeepingYouAwake!
    private func isFrontmostPlayingVideo() -> Bool {
        guard let frontApp = NSWorkspace.shared.frontmostApplication else { return false }
        let frontPid = frontApp.processIdentifier
        let frontName = (frontApp.localizedName ?? "").lowercased()
        let frontBundle = (frontApp.bundleIdentifier ?? "").lowercased()

        let isSafari = frontBundle.contains("safari")
        let isChromium = frontBundle.contains("chrome") || frontBundle.contains("edgemac")
            || frontBundle.contains("brave") || frontBundle.contains("arc")
            || frontBundle.contains("vivaldi") || frontBundle.contains("opera")
        let isFirefox = frontBundle.contains("firefox")

        var unmanagedDict: Unmanaged<CFDictionary>?
        guard IOPMCopyAssertionsByProcess(&unmanagedDict) == kIOReturnSuccess,
              let dict = unmanagedDict?.takeRetainedValue() as? [NSNumber: [[String: Any]]] else {
            return false
        }

        let displaySleepTypes: Set<String> = [
            "PreventUserIdleDisplaySleep",
            "NoDisplaySleepAssertion",
            "PreventDisplaySleep",
        ]
        let ignoredKeepAwake = ["caffeine", "amphetamine", "keepingyouawake", "caffeinate", "lungo", "owly"]

        for (pidNum, assertions) in dict {
            let pid = pid_t(pidNum.int32Value)
            var matched = (pid == frontPid)

            if !matched && (isSafari || isChromium || isFirefox) {
                if let appForPid = NSRunningApplication(processIdentifier: pid) {
                    let pName = (appForPid.localizedName ?? "").lowercased()
                    let pBundle = (appForPid.bundleIdentifier ?? "").lowercased()
                    if ignoredKeepAwake.contains(where: { pName.contains($0) || pBundle.contains($0) }) {
                        continue
                    }
                    if isSafari && (pBundle.contains("webkit") || pName.contains("safari") || pName.contains("webkit")) {
                        matched = true
                    } else if isChromium && (!frontName.isEmpty && (pName.contains(frontName) || pBundle.contains(frontBundle))) {
                        matched = true
                    } else if isFirefox && (pName.contains("firefox") || pName.contains("plugin-container")) {
                        matched = true
                    }
                } else {
                    // XPC / headless helper processes (e.g. WebKit.GPU, Chrome Helper) may not appear in NSRunningApplication;
                    // check ProcessName inside their assertion dictionary!
                    for a in assertions {
                        let pName = ((a["Process Name"] as? String) ?? (a["AssertName"] as? String) ?? "").lowercased()
                        if ignoredKeepAwake.contains(where: { pName.contains($0) }) { continue }
                        if isSafari && (pName.contains("webkit") || pName.contains("safari") || pName.contains("coremedia")) {
                            matched = true; break
                        }
                        if isChromium && (pName.contains("chrome") || pName.contains("edge") || pName.contains("brave") || pName.contains("arc") || (!frontName.isEmpty && pName.contains(frontName))) {
                            matched = true; break
                        }
                        if isFirefox && pName.contains("firefox") {
                            matched = true; break
                        }
                    }
                }
            }

            guard matched else { continue }
            for a in assertions {
                if let typeStr = a[kIOPMAssertionTypeKey as String] as? String,
                   displaySleepTypes.contains(typeStr) {
                    return true
                }
            }
        }
        return false
    }

    private func startEventTracking() {
        mouseTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] _ in
            guard let self = self, self.webLoaded, !self.isPaused else { return }
            let loc = NSEvent.mouseLocation
            let nowUptime = ProcessInfo.processInfo.systemUptime
            if hypot(loc.x - self.lastMouseLoc.x, loc.y - self.lastMouseLoc.y) > 1.5 {
                self.lastMouseLoc = loc
                self.mouseIdleSince = nowUptime
                self.capeManager.setIdleDotHidden(false)
                if self.cursorHiddenByOS {
                    self.cursorHiddenByOS = false
                    NSAnimationContext.runAnimationGroup { ctx in
                        ctx.duration = 0.18
                        self.overlayWindow.animator().alphaValue = 1.0
                    }
                }
            }

            // Auto-hide in true fullscreen when EITHER OS hides cursor (native players)
            // OR frontmost fullscreen app holds a PreventUserIdleDisplaySleep assertion (web videos, even muted!) after 2.5s idle!
            self.visibilityTickCount += 1
            if self.visibilityTickCount >= 15 {
                self.visibilityTickCount = 0
                let osVisible = self.cgCursorIsVisibleFn.map { $0() != 0 } ?? true
                let isTrueFS = self.activeScreen.map { self.isFrontmostAppTrueFullscreen(on: $0) } ?? false
                let idleSec = nowUptime - self.mouseIdleSince
                let playingVideo = isTrueFS && idleSec >= 2.5 && self.isFrontmostPlayingVideo()
                let shouldHide = isTrueFS && (!osVisible || playingVideo)
                if shouldHide && !self.cursorHiddenByOS {
                    self.cursorHiddenByOS = true
                    NSAnimationContext.runAnimationGroup { ctx in
                        ctx.duration = 0.28
                        self.overlayWindow.animator().alphaValue = 0.0
                    }
                } else if !shouldHide && self.cursorHiddenByOS {
                    self.cursorHiddenByOS = false
                    NSAnimationContext.runAnimationGroup { ctx in
                        ctx.duration = 0.18
                        self.overlayWindow.animator().alphaValue = 1.0
                    }
                }
            }
            if self.cursorHiddenByOS { return }

            if let screen = NSScreen.screens.first(where: { NSMouseInRect(loc, $0.frame, false) }) {
                if self.activeScreen !== screen {
                    self.activeScreen = screen
                    self.overlayWindow.setFrame(screen.frame, display: false)
                    self.overlayWindow.orderFrontRegardless()
                }
                let localX = loc.x - screen.frame.origin.x
                let localY = screen.frame.size.height - (loc.y - screen.frame.origin.y)
                let isDragging = (NSEvent.pressedMouseButtons & 1) != 0
                self.evalJS(String(format: "window.PapillonBridge?.setMouse(%.1f,%.1f,%@);", localX, localY, isDragging ? "true" : "false"))
            }
        }
        RunLoop.main.add(mouseTimer!, forMode: .common)

        if let m1 = NSEvent.addGlobalMonitorForEvents(matching: .leftMouseDown, handler: { [weak self] _ in
            self?.capeManager.setIdleDotHidden(false)
            self?.evalJS("window.PapillonBridge?.leftClick();")
        }) { globalMonitors.append(m1) }

        if let m2 = NSEvent.addGlobalMonitorForEvents(matching: .rightMouseDown, handler: { [weak self] _ in
            self?.capeManager.setIdleDotHidden(false)
            self?.evalJS("window.PapillonBridge?.rightClick();")
        }) { globalMonitors.append(m2) }

        if let m3 = NSEvent.addGlobalMonitorForEvents(matching: .scrollWheel, handler: { [weak self] event in
            let dy = -event.scrollingDeltaY
            if abs(dy) > 0.5 {
                self?.capeManager.setIdleDotHidden(false)
                self?.evalJS(String(format: "window.PapillonBridge?.scroll(%.2f);", dy))
            }
        }) { globalMonitors.append(m3) }
    }

    private func evalJS(_ script: String) {
        guard webLoaded else { return }
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    private func jsString(_ str: String) -> String {
        let escaped = str.replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
        return "\"\(escaped)\""
    }

    // MARK: - Launch at Login (macOS LaunchAgent)
    private var launchAgentURL: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/LaunchAgents/com.papillon.cursor.plist")
    }

    private func isLaunchAtLoginEnabled() -> Bool {
        FileManager.default.fileExists(atPath: launchAgentURL.path)
    }

    private func setLaunchAtLogin(_ enabled: Bool) {
        let fm = FileManager.default
        if enabled {
            let dir = launchAgentURL.deletingLastPathComponent()
            try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
            let appPath = Bundle.main.bundlePath
            let plist: [String: Any] = [
                "Label": "com.papillon.cursor",
                "ProgramArguments": ["/usr/bin/open", "-a", appPath],
                "RunAtLoad": true,
                "KeepAlive": false,
            ]
            if let data = try? PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0) {
                try? data.write(to: launchAgentURL)
            }
        } else {
            try? fm.removeItem(at: launchAgentURL)
        }
    }

    // MARK: - Check for Updates & One-Click Auto-Update (GitHub Releases)
    private func currentAppVersion() -> String {
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "1.3.2"
    }

    private func isVersionNewer(_ remote: String, than local: String) -> Bool {
        let rParts = remote.trimmingCharacters(in: CharacterSet(charactersIn: "vV ")).split(separator: ".").compactMap { Int($0) }
        let lParts = local.trimmingCharacters(in: CharacterSet(charactersIn: "vV ")).split(separator: ".").compactMap { Int($0) }
        let count = max(rParts.count, lParts.count)
        for i in 0..<count {
            let r = i < rParts.count ? rParts[i] : 0
            let l = i < lParts.count ? lParts[i] : 0
            if r != l { return r > l }
        }
        return false
    }

    private func checkForUpdates(interactive: Bool) {
        guard let url = URL(string: "https://api.github.com/repos/ElsieHu/papillon-cursor/releases/latest") else { return }
        var req = URLRequest(url: url)
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("Papillon-macOS/\(currentAppVersion())", forHTTPHeaderField: "User-Agent")
        req.timeoutInterval = 10

        URLSession.shared.dataTask(with: req) { [weak self] data, _, err in
            guard let self = self else { return }
            DispatchQueue.main.async {
                guard err == nil,
                      let data = data,
                      let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let tag = json["tag_name"] as? String else {
                    if interactive {
                        let alert = NSAlert()
                        alert.messageText = "暂时无法连接更新服务器"
                        alert.informativeText = "请检查网络连接，或直接前往 GitHub Releases 页面查看最新版本。"
                        alert.addButton(withTitle: "好")
                        alert.addButton(withTitle: "打开 Releases 页面")
                        NSApp.activate(ignoringOtherApps: true)
                        if alert.runModal() == .alertSecondButtonReturn,
                           let relURL = URL(string: "https://github.com/ElsieHu/papillon-cursor/releases") {
                            NSWorkspace.shared.open(relURL)
                        }
                    }
                    return
                }

                let localVer = self.currentAppVersion()
                if !self.isVersionNewer(tag, than: localVer) {
                    if interactive {
                        let alert = NSAlert()
                        alert.messageText = "已是最新版本"
                        alert.informativeText = "当前版本 v\(localVer) 已是最新。"
                        alert.addButton(withTitle: "好")
                        NSApp.activate(ignoringOtherApps: true)
                        alert.runModal()
                    }
                    return
                }

                let htmlUrl = (json["html_url"] as? String) ?? "https://github.com/ElsieHu/papillon-cursor/releases"
                var macZipUrl: String? = nil
                if let assets = json["assets"] as? [[String: Any]] {
                    for a in assets {
                        if let name = a["name"] as? String, name.lowercased().hasSuffix(".zip"),
                           let dl = a["browser_download_url"] as? String {
                            macZipUrl = dl
                            break
                        }
                    }
                }

                let alert = NSAlert()
                alert.messageText = "发现新版本 \(tag)"
                alert.informativeText = "当前版本：v\(localVer)\n最新版本：\(tag)\n\n是否立即自动下载更新并重启 Papillon？"
                if macZipUrl != nil {
                    alert.addButton(withTitle: "自动更新并重启")
                    alert.addButton(withTitle: "前往发布页")
                    alert.addButton(withTitle: "稍后")
                } else {
                    alert.addButton(withTitle: "前往发布页")
                    alert.addButton(withTitle: "稍后")
                }
                NSApp.activate(ignoringOtherApps: true)
                let resp = alert.runModal()
                if let dlStr = macZipUrl, resp == .alertFirstButtonReturn, let dlURL = URL(string: dlStr) {
                    self.performAutoUpdate(from: dlURL)
                } else if (macZipUrl != nil && resp == .alertSecondButtonReturn) || (macZipUrl == nil && resp == .alertFirstButtonReturn) {
                    if let u = URL(string: htmlUrl) { NSWorkspace.shared.open(u) }
                }
            }
        }.resume()
    }

    private func performAutoUpdate(from zipURL: URL) {
        URLSession.shared.downloadTask(with: zipURL) { [weak self] tmpFile, _, err in
            guard let self = self, err == nil, let tmpFile = tmpFile else {
                DispatchQueue.main.async {
                    let alert = NSAlert()
                    alert.messageText = "下载更新失败"
                    alert.informativeText = "请稍后重试或前往 GitHub Releases 手动下载。"
                    alert.addButton(withTitle: "好")
                    NSApp.activate(ignoringOtherApps: true)
                    alert.runModal()
                }
                return
            }

            let stageDir = FileManager.default.temporaryDirectory.appendingPathComponent("papillon-update-\(UUID().uuidString)")
            let zipCopy = stageDir.appendingPathComponent("Papillon-macOS.zip")
            try? FileManager.default.createDirectory(at: stageDir, withIntermediateDirectories: true)
            try? FileManager.default.copyItem(at: tmpFile, to: zipCopy)

            let unzip = Process()
            unzip.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
            unzip.arguments = ["-xk", zipCopy.path, stageDir.path]
            try? unzip.run()
            unzip.waitUntilExit()

            let newApp = stageDir.appendingPathComponent("Papillon.app")
            guard FileManager.default.fileExists(atPath: newApp.path) else { return }

            let currentAppPath = Bundle.main.bundlePath
            let pid = ProcessInfo.processInfo.processIdentifier
            let script = """
            while kill -0 \(pid) 2>/dev/null; do sleep 0.2; done
            rm -rf "\(currentAppPath)"
            mv "\(newApp.path)" "\(currentAppPath)"
            rm -rf "\(stageDir.path)"
            open "\(currentAppPath)"
            """
            DispatchQueue.main.async {
                self.capeManager.restoreDefaults()
                let helper = Process()
                helper.executableURL = URL(fileURLWithPath: "/bin/sh")
                helper.arguments = ["-c", script]
                try? helper.run()
                NSApp.terminate(nil)
            }
        }.resume()
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
