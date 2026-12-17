#!/bin/zsh
set -eu
cd "${0:A:h}"
source scripts/messages.zsh
message 'プレビューを終了するには、このウインドウで Control + C を押してください。' 'Press Control + C in this window to stop the preview.'
(sleep 1; /usr/bin/open http://localhost:47832/) &
exec node server.mjs --preview
