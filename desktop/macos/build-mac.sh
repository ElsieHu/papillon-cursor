#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
APP_DIR="$ROOT_DIR/dist/Papillon.app"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RES_DIR="$CONTENTS_DIR/Resources"
WEB_DIR="$RES_DIR/web"

echo "Building Papillon.app for macOS..."
rm -rf "$APP_DIR"
mkdir -p "$MACOS_DIR" "$WEB_DIR/src" "$WEB_DIR/species"

# Compile native Swift menu-bar overlay binary
swiftc -O \
  -module-cache-path /tmp/papillon-swift-cache \
  -framework Cocoa \
  -framework WebKit \
  -framework IOKit \
  "$ROOT_DIR/desktop/macos/main.swift" \
  -o "$MACOS_DIR/Papillon"

# Bundle shared butterfly engine, settings window, extensible species JSONs
cp "$ROOT_DIR/overlay.html" "$WEB_DIR/"
cp "$ROOT_DIR/settings.html" "$WEB_DIR/"
cp "$ROOT_DIR/src/"*.js "$WEB_DIR/src/"
cp "$ROOT_DIR/species/"* "$WEB_DIR/species/"

# Generate native macOS AppIcon.icns directly from user's papillon-icon.png
swift -module-cache-path /tmp/papillon-swift-cache \
  "$ROOT_DIR/desktop/macos/generate-icon.swift" \
  "$ROOT_DIR/papillon-icon/papillon-icon.png" \
  "$RES_DIR/AppIcon.icns"

# Write Info.plist (LSUIElement = true -> clean menu-bar app)
cat > "$CONTENTS_DIR/Info.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>Papillon</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon.icns</string>
  <key>CFBundleIdentifier</key>
  <string>com.papillon.cursor</string>
  <key>CFBundleName</key>
  <string>Papillon</string>
  <key>CFBundleDisplayName</key>
  <string>Papillon</string>
  <key>CFBundleVersion</key>
  <string>1.3.2</string>
  <key>CFBundleShortVersionString</key>
  <string>1.3.2</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
EOF

# Refresh Finder / LaunchServices icon metadata so the custom icon always shows immediately
touch "$APP_DIR"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$APP_DIR" >/dev/null 2>&1 || true

echo "Done! Built: $APP_DIR"
