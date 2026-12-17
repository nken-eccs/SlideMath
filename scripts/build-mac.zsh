#!/bin/zsh
set -eu
cd "${0:A:h}/.."
app="SlideMath Editor.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
cp mac/Info.plist "$app/"
node scripts/icons.mjs
iconutil -c icns mac/SlideMath.iconset -o "$app/Resources/SlideMath.icns"
xcrun clang -O2 -mmacosx-version-min=13.0 -arch arm64 -arch x86_64 -fobjc-arc -framework Cocoa -framework UniformTypeIdentifiers -framework CoreText mac/SlideMath.m mac/FontTool.m mac/ReflowBadge.m -o "$app/MacOS/SlideMath"
codesign --force --sign - "SlideMath Editor.app"
codesign --verify --strict "SlideMath Editor.app"
