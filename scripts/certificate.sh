#!/bin/zsh
set -eu
umask 077
cd "$1"
cat > localhost.cnf <<'CONF'
[req]
distinguished_name = dn
prompt = no
x509_extensions = localhost
[dn]
CN = SlideMath Editor Localhost
O = SlideMath Editor
[localhost]
subjectAltName = DNS:localhost
basicConstraints = critical,CA:FALSE
extendedKeyUsage = serverAuth
keyUsage = critical,digitalSignature,keyEncipherment
subjectKeyIdentifier = hash
CONF
/usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 180 -sha256 -keyout localhost.key -out localhost.pem -config localhost.cnf
