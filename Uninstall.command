#!/bin/zsh
set -eu
cd "${0:A:h}"
source scripts/messages.zsh
xml="$HOME/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef/SlideMath.xml"
keychain="$HOME/Library/Keychains/login.keychain-db"
if [[ -L "$base" || -L "$base/dist" || -L "$base/src" || -L "$xml" ]] ||
   { [[ -e "$base" ]] && ! grep -Fq '"name": "slidemath-editor"' "$base/package.json" 2>/dev/null; }; then
  fail 'インストール先を確認できないため、削除を中止しました。' 'Cannot verify the installation. No files were removed.'
fi
message 'PowerPoint と SlideMath Editor を終了してください。' 'Quit PowerPoint and SlideMath Editor.'
message 'SlideMath のアプリ、アドイン、専用の証明書を削除します。スライドの数式は残ります。' 'This removes the app, add-in and its local certificate. Equations on slides remain.'
message '削除するには YES と入力して Return キーを押してください。' 'Type YES and press Return to uninstall.'
read -r confirm
[[ "$confirm" == YES ]] || exit 0
if [[ -f "$base/localhost.pem" && ! -L "$base/localhost.pem" ]]; then
  fingerprint=$(/usr/bin/openssl x509 -in "$base/localhost.pem" -noout -fingerprint -sha256 | cut -d= -f2 | tr -d :)
  [[ ${#fingerprint} -eq 64 ]] || exit 1
  if /usr/bin/security find-certificate -a -Z "$keychain" | grep -F "$fingerprint" >/dev/null; then
    /usr/bin/security delete-certificate -t -Z "$fingerprint" "$keychain"
  fi
fi
if [[ -f "$xml" ]] && grep -q '58116fd2-8d8c-4ea9-aa99-5e8ee345a24b' "$xml"; then /bin/rm -f "$xml"; fi
if managed_app; then /bin/rm -rf "$installed"; fi
if [[ -d "$base" ]]; then
  /bin/rm -f "$base"/{.installed-app,localhost.cnf,localhost.key,localhost.pem,local-tex.mjs,server.mjs,package.json,src/model.js} "$base"/dist/{office.html,index.html,app.js,ui.css,icon-16.png,icon-32.png,icon-64.png,icon-80.png}
  /bin/rmdir "$base/dist" "$base/src" "$base" 2>/dev/null || true
fi
message 'SlideMath をアンインストールしました。' 'SlideMath was uninstalled.'
