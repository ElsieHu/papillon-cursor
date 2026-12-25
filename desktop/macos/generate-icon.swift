import Cocoa
import Foundation

/// Converts a square source PNG (e.g. papillon-icon.png) into a multi-resolution
/// Apple HIG macOS squircle AppIcon.icns (16px to 1024px Retina).

guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: swift generate-icon.swift <source.png> <output.icns>\n", stderr)
    exit(1)
}

let srcURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outURL = URL(fileURLWithPath: CommandLine.arguments[2])

guard let srcImage = NSImage(contentsOf: srcURL) else {
    fputs("Failed to load source icon: \(srcURL.path)\n", stderr)
    exit(1)
}

func renderSquircleIcon(size: Int) -> Data? {
    let s = CGFloat(size)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bitmapInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
    guard let ctx = CGContext(
        data: nil, width: size, height: size, bitsPerComponent: 8,
        bytesPerRow: size * 4, space: colorSpace, bitmapInfo: bitmapInfo.rawValue
    ) else { return nil }

    ctx.interpolationQuality = .high

    // Standard macOS icon squircle inset (~9.5%) + soft drop shadow
    let pad = s * 0.095
    let rect = CGRect(x: pad, y: pad, width: s - pad * 2, height: s - pad * 2)
    let cornerR = rect.width * 0.225
    let squircle = CGPath(roundedRect: rect, cornerWidth: cornerR, cornerHeight: cornerR, transform: nil)

    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.018), blur: s * 0.038, color: CGColor(gray: 0, alpha: 0.28))
    ctx.setFillColor(CGColor(red: 0.08, green: 0.11, blue: 0.18, alpha: 1.0))
    ctx.addPath(squircle)
    ctx.fillPath()
    ctx.restoreGState()

    ctx.saveGState()
    ctx.addPath(squircle)
    ctx.clip()

    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
    srcImage.draw(in: rect, from: .zero, operation: .sourceOver, fraction: 1.0)
    NSGraphicsContext.restoreGraphicsState()

    // Subtle crisp glass rim
    ctx.setStrokeColor(CGColor(gray: 1.0, alpha: 0.12))
    ctx.setLineWidth(max(1.0, s * 0.008))
    ctx.addPath(squircle)
    ctx.strokePath()
    ctx.restoreGState()

    guard let cg = ctx.makeImage() else { return nil }
    return NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:])
}

let specs: [(String, Int)] = [
    ("icp4", 16),
    ("ic11", 32),
    ("icp5", 32),
    ("ic12", 64),
    ("ic07", 128),
    ("ic13", 256),
    ("ic08", 256),
    ("ic14", 512),
    ("ic09", 512),
    ("ic10", 1024),
]

var body = Data()
for (tag, px) in specs {
    if let png = renderSquircleIcon(size: px) {
        body.append(contentsOf: tag.utf8)
        var chunkLen = UInt32(8 + png.count).bigEndian
        body.append(Data(bytes: &chunkLen, count: 4))
        body.append(png)
    }
}

var icns = Data("icns".utf8)
var totalLen = UInt32(8 + body.count).bigEndian
icns.append(Data(bytes: &totalLen, count: 4))
icns.append(body)

try icns.write(to: outURL)
print("Generated \(outURL.path) (\(icns.count) bytes) from \(srcURL.lastPathComponent)")
