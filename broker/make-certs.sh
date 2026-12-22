#!/bin/sh
set -eu
HOST="${1:?usage: sh make-certs.sh <broker host name>}"
cd "$(dirname "$0")"
mkdir -p certs
cd certs
umask 077
if [ ! -f ca-key.pem ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -keyout ca-key.pem -out ca.pem -days 3650 \
    -subj "/CN=Domisen CA" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign"
fi
printf 'subjectAltName=DNS:%s\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n' "$HOST" > server.ext
openssl req -newkey rsa:2048 -nodes -keyout server-key.pem -out server.csr -subj "/CN=$HOST"
openssl x509 -req -in server.csr -CA ca.pem -CAkey ca-key.pem -CAcreateserial -out server.pem -days 3650 -extfile server.ext
rm server.csr server.ext
openssl verify -CAfile ca.pem server.pem
