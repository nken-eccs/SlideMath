#!/bin/zsh
set -eu
umask 077
cd "${0:A:h}"
source scripts/messages.zsh
[[ $# == 0 || ( $# == 1 && $1 == --check ) ]] || exit 2
check="${1:-}"
app="$PWD/SlideMath Editor.app"
scratch=""
staging=""
cleanup() {
  if [[ -n "$scratch" ]]; then /bin/rm -rf "$scratch"; fi
  if [[ -n "$staging" && ! -d "$staging/previous.app" ]]; then /bin/rm -rf "$staging"; fi
}
trap cleanup EXIT
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 20 ? 1 : 0)'; then
  fail 'Node.js 20 以降を nodejs.org からインストールして、もう一度お試しください。' 'Install Node.js 20 or later from nodejs.org and try again.'
fi
# A downloaded installer is read-only. Build only in a fresh temporary directory.
if [[ -d "../Helpers/SlideMath Editor.app" ]]; then
  app="${PWD:h}/Helpers/SlideMath Editor.app"
  command -v npm >/dev/null || fail 'npm が見つかりません。Node.js をインストールし直してください。' 'npm was not found. Reinstall Node.js with npm.'
  scratch=$(mktemp -d "${TMPDIR:-/tmp}/slidemath.XXXXXXXX")
  cp -R src public scripts manifest.xml package*.json server.mjs local-tex.mjs "$scratch/"
  cd "$scratch"
  message '数式エディターを準備しています…' 'Preparing the equation editor…'
  npm ci --ignore-scripts --no-audit --no-fund --include=optional --fetch-retries=1
  node scripts/build.mjs
fi
[[ -s dist/office.html && -s dist/app.js && -s dist/ui.css && -s manifest.xml && -d "$app" ]] ||
  fail '先にエディターと Mac アプリをビルドしてください。' 'Build the editor and Mac app first.'
/usr/bin/codesign --verify --strict -R='identifier "local.slidemath.launcher"' "$app"
if [[ "$check" == --check ]]; then
  message 'インストールの準備が整いました。設定は変更していません。' 'Preflight passed. No settings were changed.'
  exit 0
fi
if [[ -e "$installed" || -L "$installed" ]] && ! managed_app; then
  fail 'ホームフォルダの「アプリケーション」に同名のアプリがあります。移動してからもう一度お試しください。' 'Move the existing SlideMath Editor.app out of ~/Applications and try again.'
fi
mkdir -p "$HOME/Applications"
staging=$(mktemp -d "$HOME/Applications/.slidemath.XXXXXXXX")
/usr/bin/ditto "$app" "$staging/new.app"
/usr/bin/codesign --verify --strict "$staging/new.app"
/bin/zsh -f scripts/setup.zsh
if [[ -d "$installed" ]]; then mv "$installed" "$staging/previous.app"; fi
if ! mv "$staging/new.app" "$installed"; then
  if [[ -d "$staging/previous.app" ]]; then mv "$staging/previous.app" "$installed"; fi
  exit 1
fi
touch "$base/.installed-app"
if [[ -d "$staging/previous.app" ]]; then /bin/rm -rf "$staging/previous.app"; fi
message 'SlideMath をインストールしました。' 'SlideMath is installed.'
/usr/bin/open "$installed"
