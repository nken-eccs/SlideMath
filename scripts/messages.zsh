# Shared by the source checkout and the macOS installer's embedded scripts.
export PATH="/opt/homebrew/bin:/usr/local/bin:/opt/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
lang="${SLIDEMATH_LANGUAGE:-${LC_ALL:-${LC_MESSAGES:-${LANG:-en}}}}"
message() {
  if [[ "$lang" == ja* ]]; then print -r -- "$1"; else print -r -- "$2"; fi
}
fail() { message "$1" "$2" >&2; exit 1; }
base="$HOME/Library/Application Support/SlideMath Editor"
installed="$HOME/Applications/SlideMath Editor.app"
managed_app() {
  [[ -f "$base/.installed-app" && ! -L "$installed" && -d "$installed" ]] &&
    /usr/bin/codesign --verify --strict -R='identifier "local.slidemath.launcher"' "$installed" 2>/dev/null
}
