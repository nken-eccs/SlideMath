#!/bin/zsh
set -eu
cd "${0:A:h}/.."
out="${1:-releases}"
mkdir -p "$out" build
out="${out:A}"
/bin/zsh -f scripts/build-mac.zsh
release=$(mktemp -d build/release-XXXXXXXX)
name="SlideMath Installer.app"
app="$release/$name/Contents"
payload="$app/Resources"
mkdir -p "$app/MacOS" "$app/Helpers" "$payload"/{public,src,scripts}
# Only the launcher is prebuilt. npm restores locked dependencies on the target Mac.
ditto "SlideMath Editor.app" "$app/Helpers/SlideMath Editor.app"
cp "SlideMath Editor.app/Contents/Resources/SlideMath.icns" "$payload/"
cp public/{index.html,mark.svg,mark-small.svg} "$payload/public/"
cp src/*.js src/ui.css "$payload/src/"
cp scripts/{messages.zsh,certificate.sh,setup.zsh,marks.mjs,build.mjs,bundle.mjs} "$payload/scripts/"
cp manifest.xml package.json package-lock.json local-tex.mjs server.mjs Install.command Uninstall.command LICENSE THIRD-PARTY.txt "$payload/"
plist="$app/Info.plist"
cp mac/Info.plist "$plist"
plutil -replace CFBundleIdentifier -string local.slidemath.installer "$plist"
plutil -replace CFBundleExecutable -string Installer "$plist"
plutil -replace CFBundleName -string "SlideMath Installer" "$plist"
plutil -replace CFBundleDisplayName -string "SlideMath Installer" "$plist"
plutil -remove LSUIElement "$plist"
plutil -remove NSAppTransportSecurity "$plist"
xcrun clang -Wall -O2 -mmacosx-version-min=13.0 -arch arm64 -arch x86_64 -fobjc-arc -framework Cocoa mac/Installer.m -o "$app/MacOS/Installer"
codesign --force --sign - "$release/$name"
codesign --verify --deep --strict "$release/$name"
zip="$out/SlideMath-macOS.zip"
ditto -c -k --norsrc --noextattr --keepParent "$release/$name" "$zip"
unzip -tq "$zip"
mkdir "$release/check"
ditto -x -k "$zip" "$release/check"
codesign --verify --deep --strict "$release/check/$name"
/bin/zsh -f "$release/check/$name/Contents/Resources/Install.command" --check
(cd "$out" && shasum -a 256 SlideMath-macOS.zip > SlideMath-macOS.zip.sha256 && cat SlideMath-macOS.zip.sha256)
