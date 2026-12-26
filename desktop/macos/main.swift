import Cocoa
import WebKit
import Darwin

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

    private let managedCursorKeys: [String] = [
        "com.apple.coregraphics.Arrow",
        "com.apple.coregraphics.ArrowS",
        "com.apple.coregraphics.PointingHand",
        "com.apple.cursor.13",
        "com.apple.coregraphics.IBeam",
        "com.apple.coregraphics.IBeamS",
        "com.apple.coregraphics.IBeamXOR",
        "com.apple.coregraphics.IBeamXORS",
        "com.apple.cursor.26",
        "com.apple.cursor.11",
        "com.apple.cursor.12",
    ]

    private(set) var isApplied = false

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
    /// with independent scaling for `dotScale` (0.7..5.0) and `ibeamScale` (0.7..2.5).
    @discardableResult
    func applySoftCursors(hexColor: String, dotScale: Double = 1.0, ibeamScale: Double = 1.0) -> Bool {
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
        let (cr, cg, cb) = parseHexColor(hexColor)

        let arrowImgs = makeRetinaPair(pts: dotPts) { x, y, s in
            let cx = s * 0.5
            let d = hypot(x - cx, y - cx) / (s / dotPtsD)
            let rMax = min(dotPtsD * 0.48, 9.5 * ds)
            if d >= rMax { return (0, 0, 0, 0) }
            let t = d / rMax
            var a = pow(1.0 - t, 2.25) * 0.85
            let coreR = min(rMax * 0.4, 3.2 * ds)
            if d < coreR {
                let u = d / coreR
                a = min(0.95, a + (1.0 - u * u) * 0.30)
            }
            return (cr, cg, cb, a)
        }

        let pointingImgs = makeRetinaPair(pts: dotPts) { x, y, s in
            let cx = s * 0.5
            let d = hypot(x - cx, y - cx) / (s / dotPtsD)
            let ringR = min(dotPtsD * 0.36, 7.2 * ds)
            let ringA = pow(max(0.0, 1.0 - abs(d - ringR) / (1.5 * sqrt(ds))), 1.6) * 0.88
            let auraA = pow(max(0.0, 1.0 - d / min(dotPtsD * 0.49, 11.2 * ds)), 2.6) * 0.24
            let dotA  = pow(max(0.0, 1.0 - d / min(dotPtsD * 0.2, 2.7 * ds)), 1.8) * 0.85
            let a = min(0.96, ringA + auraA + dotA)
            return a > 0.002 ? (cr, cg, cb, a) : (0, 0, 0, 0)
        }

        let ibeamImgs = makeRetinaPair(pts: ibPts) { x, y, s in
            let cx = s * 0.5
            let dx = abs(x - cx) / (s / ibPtsD)
            let dy = abs(y - cx) / (s / ibPtsD)
            let halfH = min(ibPtsD * 0.46, 9.2 * ibs)
            let halfW = 1.2 * sqrt(ibs)
            if dy > halfH || dx > halfW * 2.0 { return (0, 0, 0, 0) }
            let hx = pow(max(0.0, 1.0 - dx / halfW), 1.5)
            let vy = dy < (halfH - 2.6 * ibs) ? 1.0 : max(0.0, (halfH - dy) / (2.6 * ibs))
            return (cr, cg, cb, hx * vy * 0.94)
        }

        let handImgs = makeRetinaPair(pts: dotPts) { x, y, s in
            let cx = s * 0.5
            let d = hypot(x - cx, y - cx) / (s / dotPtsD)
            let rMax = min(dotPtsD * 0.48, 11.0 * ds)
            if d >= rMax { return (0, 0, 0, 0) }
            let t = d / rMax
            var a = pow(1.0 - t, 2.15) * 0.88
            let coreR = min(rMax * 0.4, 3.6 * ds)
            if d < coreR {
                let u = d / coreR
                a = min(0.95, a + (1.0 - u * u) * 0.30)
            }
            return (cr, cg, cb, a)
        }

        let mapping: [(String, [CGImage], Int)] = [
            ("com.apple.coregraphics.Arrow", arrowImgs, dotPts),
            ("com.apple.coregraphics.ArrowS", arrowImgs, dotPts),
            ("com.apple.coregraphics.PointingHand", pointingImgs, dotPts),
            ("com.apple.cursor.13", pointingImgs, dotPts),
            ("com.apple.coregraphics.IBeam", ibeamImgs, ibPts),
            ("com.apple.coregraphics.IBeamS", ibeamImgs, ibPts),
            ("com.apple.coregraphics.IBeamXOR", ibeamImgs, ibPts),
            ("com.apple.coregraphics.IBeamXORS", ibeamImgs, ibPts),
            ("com.apple.cursor.26", ibeamImgs, ibPts),
            ("com.apple.cursor.11", handImgs, dotPts),
            ("com.apple.cursor.12", handImgs, dotPts),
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

    /// Loads a genuine immutable macOS built-in cursor PDF from HIServices.framework.
    private func loadSystemPDFCursor(folder: String) -> ([CGImage], CGSize, CGPoint)? {
        let base = "/System/Library/Frameworks/ApplicationServices.framework/Versions/A/Frameworks/HIServices.framework/Versions/A/Resources/cursors/\(folder)"
        let pdfURL = URL(fileURLWithPath: "\(base)/cursor.pdf")
        let plistURL = URL(fileURLWithPath: "\(base)/info.plist")
        guard let img = NSImage(contentsOf: pdfURL) else { return nil }

        let size = img.size
        var hot = CGPoint(x: size.width * 0.5, y: size.height * 0.5)
        if let data = try? Data(contentsOf: plistURL),
           let info = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any] {
            let hx = (info["hotx"] as? Double) ?? Double(hot.x)
            let hy = (info["hoty"] as? Double) ?? Double(hot.y)
            hot = CGPoint(x: hx, y: hy)
        }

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
        return out.isEmpty ? nil : (out, size, hot)
    }

    /// Renders a crisp Retina macOS classic black arrow with white outline (never polluted by WindowServer cache).
    private func makeClassicMacArrow() -> ([CGImage], CGSize, CGPoint) {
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
            path.move(to: CGPoint(x: 4.0, y: 3.0))
            path.addLine(to: CGPoint(x: 4.0, y: 18.8))
            path.addLine(to: CGPoint(x: 7.7, y: 15.2))
            path.addLine(to: CGPoint(x: 10.3, y: 20.6))
            path.addLine(to: CGPoint(x: 12.6, y: 19.5))
            path.addLine(to: CGPoint(x: 10.0, y: 14.1))
            path.addLine(to: CGPoint(x: 15.2, y: 14.1))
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
        return (out, size, hot)
    }

    /// Restores genuine macOS system cursors by removing all custom global registrations
    /// from WindowServer (falling back to framework PDFs only if removal API is unavailable).
    func restoreDefaults() {
        guard let getMainConn = loadSymbol("CGSMainConnectionID", as: CGSMainConnectionIDFn.self) else {
            return
        }
        let cid = getMainConn()

        if let removeFn = loadSymbol("CGSRemoveRegisteredCursor", as: CGSRemoveRegisteredCursorFn.self) {
            for key in managedCursorKeys {
                _ = key.withCString { cName in
                    removeFn(cid, cName, true)
                }
            }
            if let unregisterAll = loadSymbol("CoreCursorUnregisterAll", as: CoreCursorUnregisterAllFn.self) {
                unregisterAll(cid)
            }
            if let setCursor = loadSymbol("CoreCursorSet", as: CoreCursorSetFn.self) {
                _ = setCursor(cid, 0)
            }
            NSCursor.arrow.set()
            isApplied = false
            return
        }

        guard let registerFn = loadSymbol("CGSRegisterCursorWithImages", as: CGSRegisterCursorWithImagesFn.self) else {
            return
        }

        let arrow = makeClassicMacArrow()
        let pointing = loadSystemPDFCursor(folder: "macos27/pointinghand") ?? loadSystemPDFCursor(folder: "pointinghand") ?? arrow
        let ibeam = loadSystemPDFCursor(folder: "ibeamhorizontal") ?? arrow
        let ibeamVertLayout = loadSystemPDFCursor(folder: "ibeamvertical") ?? ibeam
        let closedHand = loadSystemPDFCursor(folder: "macos27/closedhand") ?? loadSystemPDFCursor(folder: "closedhand") ?? arrow
        let openHand = loadSystemPDFCursor(folder: "macos27/openhand") ?? loadSystemPDFCursor(folder: "openhand") ?? arrow

        let defaults: [(String, ([CGImage], CGSize, CGPoint))] = [
            ("com.apple.coregraphics.Arrow", arrow),
            ("com.apple.coregraphics.ArrowS", arrow),
            ("com.apple.coregraphics.PointingHand", pointing),
            ("com.apple.cursor.13", pointing),
            ("com.apple.coregraphics.IBeam", ibeam),
            ("com.apple.coregraphics.IBeamS", ibeam),
            ("com.apple.coregraphics.IBeamXOR", ibeam),
            ("com.apple.coregraphics.IBeamXORS", ibeam),
            ("com.apple.cursor.26", ibeamVertLayout),
            ("com.apple.cursor.11", closedHand),
            ("com.apple.cursor.12", openHand),
        ]

        for (key, (imgs, size, hot)) in defaults {
            guard !imgs.isEmpty else { continue }
            var seed: Int32 = 0
            let bounds = CGRect(x: hot.x, y: hot.y, width: size.width, height: size.height)
            _ = key.withCString { cName in
                registerFn(cid, cName, true, true, 1, imgs as CFArray, size, hot, &seed, bounds, 1.0, 0)
            }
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

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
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
            selector: #selector(handleActiveAppChange),
            name: NSWorkspace.activeSpaceDidChangeNotification,
            object: nil
        )
    }

    private func loadSavedPrefs() {
        let d = UserDefaults.standard
        if let sp = d.string(forKey: "species") { currentSpeciesId = sp }
        if let st = d.string(forKey: "artStyle") { currentArtStyle = st }
        if d.object(forKey: "scale") != nil { currentScale = d.double(forKey: "scale") }
        if d.object(forKey: "followSpeed") != nil { currentFollowSpeed = d.double(forKey: "followSpeed") }
        if d.object(forKey: "dotScale") != nil { currentDotScale = d.double(forKey: "dotScale") }
        if d.object(forKey: "ibeamScale") != nil { currentIBeamScale = d.double(forKey: "ibeamScale") }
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
        d.set(pollenEnabled, forKey: "pollen")
        d.set(softCapeEnabled, forKey: "softCape")
    }

    func applicationWillTerminate(_ notification: Notification) {
        capeManager.restoreDefaults()
    }

    @objc private func handleActiveAppChange() {
        overlayWindow.orderFrontRegardless()
    }

    private func syncSoftCapeState() {
        if softCapeEnabled && !isPaused {
            _ = capeManager.applySoftCursors(hexColor: currentAccentHex, dotScale: currentDotScale, ibeamScale: currentIBeamScale)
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
            pollenEnabled = true
            softCapeEnabled = true
            isPaused = false
            evalJS("window.PapillonBridge?.setArtStyle(\(jsString(currentArtStyle)));")
            evalJS("window.PapillonBridge?.setScale(\(currentScale));")
            evalJS("window.PapillonBridge?.setFollowSpeed(\(currentFollowSpeed));")
            evalJS("window.PapillonBridge?.setDotScale(\(currentDotScale));")
            evalJS("window.PapillonBridge?.setIBeamScale(\(currentIBeamScale));")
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
            _ = capeManager.applySoftCursors(hexColor: currentAccentHex, dotScale: currentDotScale, ibeamScale: currentIBeamScale)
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
            _ = capeManager.applySoftCursors(hexColor: currentAccentHex, dotScale: currentDotScale, ibeamScale: currentIBeamScale)
        }
        updateStatusBarIcon()
        rebuildMenu()
        pushStateToSettingsWindow()
    }

    @objc private func quitApp() {
        capeManager.restoreDefaults()
        NSApp.terminate(nil)
    }

    private func startEventTracking() {
        mouseTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60.0, repeats: true) { [weak self] _ in
            guard let self = self, self.webLoaded, !self.isPaused else { return }
            let loc = NSEvent.mouseLocation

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
            self?.evalJS("window.PapillonBridge?.leftClick();")
        }) { globalMonitors.append(m1) }

        if let m2 = NSEvent.addGlobalMonitorForEvents(matching: .rightMouseDown, handler: { [weak self] _ in
            self?.evalJS("window.PapillonBridge?.rightClick();")
        }) { globalMonitors.append(m2) }

        if let m3 = NSEvent.addGlobalMonitorForEvents(matching: .scrollWheel, handler: { [weak self] event in
            let dy = -event.scrollingDeltaY
            if abs(dy) > 0.5 {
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
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "1.2.0"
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
