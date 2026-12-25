#!/usr/bin/env python3
"""
Generate `dist/Papillon-Soft.cape` — a Retina-ready (1x & 2x) Mousecape cursor theme
designed specifically to pair with Papillon.app:
  - Arrow:         Ultra-soft monochrome watercolor mist dot (no white core, no hard edge)
  - Pointing Hand: Soft translucent halo ring + delicate center pinpoint
  - I-Beam:        Gossamer-thin vertical light thread fading smoothly at both ends
  - Open/Closed:   Gentle denser mist dot for dragging
"""

import math
import os
import plistlib
import struct
import zlib


def encode_png_rgba(width, height, rgba_bytes):
    """Pure-Python RGBA PNG encoder (zero external dependencies)."""
    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # Filter type 0 (None)
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )


def render_canvas(size, pixel_fn):
    """Evaluate pixel_fn(x, y, size) -> (r, g, b, a) in 0..255 for every pixel."""
    buf = bytearray(size * size * 4)
    idx = 0
    for y in range(size):
        for x in range(size):
            r, g, b, a = pixel_fn(x + 0.5, y + 0.5, size)
            buf[idx] = max(0, min(255, int(r)))
            buf[idx + 1] = max(0, min(255, int(g)))
            buf[idx + 2] = max(0, min(255, int(b)))
            buf[idx + 3] = max(0, min(255, int(a)))
            idx += 4
    return encode_png_rgba(size, size, buf)


# Harmonious muted sapphire-periwinkle tint (legible on both light & dark macOS themes)
BASE_RGB = (76, 126, 204)


def mist_dot_pixel(x, y, size, core_scale=1.0):
    cx = cy = size * 0.5
    scale = size / 24.0
    d = math.hypot(x - cx, y - cy) / scale

    # Pure feathered radial mist — zero white plastic center, zero hard border
    r_max = 9.5 * core_scale
    if d >= r_max:
        return (0, 0, 0, 0)
    t = d / r_max
    # Smooth bell-curve feathering
    alpha = (1.0 - t) ** 2.35 * 0.82
    # Slightly richer center for crisp visual anchor
    if d < 3.0 * core_scale:
        u = d / (3.0 * core_scale)
        alpha = min(0.92, alpha + (1.0 - u * u) * 0.28)
    return (*BASE_RGB, alpha * 255.0)


def pointing_ring_pixel(x, y, size):
    cx = cy = size * 0.5
    scale = size / 24.0
    d = math.hypot(x - cx, y - cy) / scale

    # Soft luminous ring at r = 7.2 + tiny subtle center dot
    ring_dist = abs(d - 7.2)
    ring_alpha = max(0.0, 1.0 - ring_dist / 1.45) ** 1.6 * 0.85

    # Soft ambient aura around ring
    aura_alpha = max(0.0, 1.0 - d / 11.2) ** 2.6 * 0.22

    # Tiny pinpoint center
    dot_alpha = max(0.0, 1.0 - d / 2.6) ** 1.8 * 0.82

    alpha = min(0.95, ring_alpha + aura_alpha + dot_alpha)
    if alpha <= 0.002:
        return (0, 0, 0, 0)
    return (*BASE_RGB, alpha * 255.0)


def ibeam_thread_pixel(x, y, size):
    cx = cy = size * 0.5
    scale = size / 24.0
    dx = abs(x - cx) / scale
    dy = abs(y - cy) / scale

    half_h = 9.2
    if dy > half_h or dx > 2.2:
        return (0, 0, 0, 0)

    # Smooth horizontal anti-aliasing (gossamer 1.4pt line)
    hx = max(0.0, 1.0 - dx / 1.15) ** 1.5
    # Smooth vertical fade at top & bottom tips
    vy = 1.0 if dy < half_h - 2.6 else max(0.0, (half_h - dy) / 2.6)
    alpha = hx * vy * 0.92
    return (*BASE_RGB, alpha * 255.0)


def make_cursor_entry(pixel_fn, pts=24.0):
    png_1x = render_canvas(int(pts), pixel_fn)
    png_2x = render_canvas(int(pts * 2), pixel_fn)
    return {
        "FrameCount": 1,
        "FrameDuration": 1.0,
        "HotSpotX": pts * 0.5,
        "HotSpotY": pts * 0.5,
        "PointsHigh": pts,
        "PointsWide": pts,
        "Representations": [png_1x, png_2x],
    }


def main():
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
    out_dir = os.path.join(root, "dist")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "Papillon-Soft.cape")

    arrow = make_cursor_entry(lambda x, y, s: mist_dot_pixel(x, y, s, 1.0))
    pointing = make_cursor_entry(pointing_ring_pixel)
    ibeam = make_cursor_entry(ibeam_thread_pixel)
    hand = make_cursor_entry(lambda x, y, s: mist_dot_pixel(x, y, s, 1.18))

    cape = {
        "Author": "Papillon Cursor",
        "CapeName": "Papillon Soft Mist",
        "CapeVersion": 1.0,
        "Cloud": False,
        "HiDPI": True,
        "Identifier": "com.papillon.cursor.softmist",
        "MinimumVersion": 2.0,
        "Version": 2.0,
        "Cursors": {
            "com.apple.coregraphics.Arrow": arrow,
            "com.apple.coregraphics.ArrowS": arrow,
            "com.apple.coregraphics.PointingHand": pointing,
            "com.apple.cursor.13": pointing,
            "com.apple.coregraphics.IBeam": ibeam,
            "com.apple.coregraphics.IBeamS": ibeam,
            "com.apple.coregraphics.IBeamXOR": ibeam,
            "com.apple.coregraphics.IBeamXORS": ibeam,
            "com.apple.cursor.26": ibeam,
            "com.apple.cursor.11": hand,
            "com.apple.cursor.12": hand,
        },
    }

    with open(out_path, "wb") as f:
        plistlib.dump(cape, f, fmt=plistlib.FMT_XML)

    print(f"Generated: {out_path} ({os.path.getsize(out_path)} bytes)")


if __name__ == "__main__":
    main()
