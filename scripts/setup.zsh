#!/bin/zsh
set -eu
umask 077
cd "${0:A:h}/.."
source scripts/messages.zsh
wef="$HOME/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef"
keychain="$HOME/Library/Keychains/login.keychain-db"
command -v node >/dev/null || { message 'Node.js 20 以降をインストールしてください。' 'Install Node.js 20 or later.'; exit 1; }
test -e "dist/office.html" || { message '先にエディターをビルドしてください。' 'Build the editor first.'; exit 1; }
addin_id='58116fd2-8d8c-4ea9-aa99-5e8ee345a24b'
old="$HOME/Library/Application Support/TeXPane"
legacy="$wef/TeXPane.xml"
current="$wef/SlideMath.xml"
if [[ -L "$current" || -L "$base" || -L "$base/src" || -L "$base/dist" ]] || { [[ -e "$current" ]] && ! grep -Fq "<Id>$addin_id</Id>" "$current"; }; then
  message '同名の別のアドインがあります。上書きしません。' 'A different add-in has the same name. Setup stopped.'; exit 1
fi
if [[ -e "$base" ]] && ! grep -Fq '"name": "slidemath-editor"' "$base/package.json" 2>/dev/null; then
  message '同名の別のフォルダがあります。上書きしません。' 'A different folder has the same name. Setup stopped.'; exit 1
fi
# Keep the existing localhost leaf certificate and its key in the same directory.
if [[ -f "$legacy" && ! -L "$legacy" ]] && grep -Fq "<Id>$addin_id</Id>" "$legacy"; then
  if [[ -e "$current" ]]; then
    message '旧版と新版の両方の登録があるため中断しました。' 'Both legacy and current add-in registrations exist. Setup stopped.'; exit 1
  fi
  if [[ -d "$old" && ! -L "$old" && ! -e "$base" ]] && grep -Fq '"name": "texpane"' "$old/package.json"; then
    mv "$old" "$base"
  fi
  mv "$legacy" "$current"
fi
mkdir -p "$base" "$base/src" "$base/dist" "$wef"
if [[ -s "$base/localhost.pem" && -s "$base/localhost.key" ]] && /usr/bin/openssl x509 -checkend 86400 -in "$base/localhost.pem" -noout >/dev/null; then
  message '既存の localhost 用証明書を使用します。' 'Reusing the existing localhost certificate.'
else
  if [[ -s "$base/localhost.pem" ]]; then
    fingerprint=$(/usr/bin/openssl x509 -in "$base/localhost.pem" -noout -fingerprint -sha256 | cut -d= -f2 | tr -d :)
    /usr/bin/security delete-certificate -t -Z "$fingerprint" "$keychain" || true
  fi
  /bin/zsh scripts/certificate.sh "$base"
fi
if ! /usr/bin/security verify-cert -c "$base/localhost.pem" -p ssl -s localhost -L >/dev/null 2>&1; then
  message 'localhost への接続に限り、専用の証明書を信頼するように設定します。macOS が確認を求める場合があります。' 'Trusting the certificate for localhost SSL only. macOS may ask for confirmation.'
  /usr/bin/security add-trusted-cert -r trustRoot -p ssl -s localhost -k "$keychain" "$base/localhost.pem"
fi
/usr/bin/security verify-cert -c "$base/localhost.pem" -p ssl -s localhost -L
cp src/text-box.js src/model.js "$base/src/"
cp server.mjs local-tex.mjs package.json "$base/"
cp dist/*.png dist/*.html dist/app.js dist/ui.css "$base/dist/"
cp manifest.xml "$current"
message 'PowerPoint に SlideMath Editor を登録しました。' 'SlideMath is registered in PowerPoint.'
