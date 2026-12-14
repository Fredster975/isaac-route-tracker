#!/bin/bash
# Builds "beta.app" with SwiftPM (no Xcode project) and installs it in ~/Applications.
set -euo pipefail
cd "$(dirname "$0")"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
swift build -c release
# Assemble outside iCloud Drive: its extended attributes make codesign refuse the bundle.
OUT="${TMPDIR:-/tmp}/walltime-stats-build"
APP="$OUT/beta.app"
rm -rf "$OUT"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$OUT/icon.iconset"
cp .build/release/WallTimeStats "$APP/Contents/MacOS/WallTimeStats"
SRC=../ios/WallTime/Assets.xcassets/AppIcon.appiconset/icon-1024.png
for s in 16 32 128 256 512; do
  sips -z $s $s "$SRC" --out "$OUT/icon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$SRC" --out "$OUT/icon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$OUT/icon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>beta</string>
  <key>CFBundleDisplayName</key><string>beta</string>
  <key>CFBundleIdentifier</key><string>com.rileyherz.walltime.stats</string>
  <key>CFBundleExecutable</key><string>WallTimeStats</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>15.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>LSApplicationCategoryType</key><string>public.app-category.healthcare-fitness</string>
</dict></plist>
PLIST
xattr -cr "$APP"
codesign --force --sign - "$APP"
mkdir -p ~/Applications
rm -rf ~/Applications/"beta.app"
cp -R "$APP" ~/Applications/
echo "Installed ~/Applications/beta.app"
