#!/bin/zsh
set -eu
source "${0:A:h}/messages.zsh"
[[ -f "$base/server.mjs" ]] || fail '先に SlideMath をインストールしてください。' 'Install SlideMath first.'
if ! /usr/bin/openssl x509 -in "$base/localhost.pem" -checkend 0 -noout >/dev/null; then
  fail '証明書を更新するには、SlideMath を再インストールしてください。' 'Reinstall SlideMath to renew the local certificate.'
fi
if [[ "$(/usr/bin/curl --noproxy '*' --cacert "$base/localhost.pem" -fsS --max-time 2 https://localhost:47831/health 2>/dev/null || true)" == "SlideMath/2" ]]; then
  message 'SlideMath Editor はすでに起動しています。' 'SlideMath Editor is already running.'
  exit 0
fi
message 'PowerPoint の［ホーム］から SlideMath を開きます。終了するには、このウインドウで Control + C を押してください。' 'Open Home → SlideMath in PowerPoint. Press Control + C here to stop.'
exec node "$base/server.mjs"
